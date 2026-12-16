from statistics import pstdev
from typing import Literal

from pydantic import Field, model_validator

from engines.indicators import rolling, rsi, smooth
from packages.contracts import Contract
from services.instruments import SYMBOLS
from services.listings import INDIA, US

registry = {}


def strategy(name):
    def add(fn):
        registry[name] = fn
        return fn

    return add


class Study(Contract):
    symbol: str
    name: str = "Moving average"
    second: str = ""
    short: int = Field(default=10, ge=3, le=40)
    long: int = Field(default=30, ge=6, le=80)
    capital: int = Field(default=10000000, ge=10000, le=1000000000)
    size: int = Field(default=70, ge=1, le=100)
    fee: int = Field(default=2, ge=0, le=100)
    spread: int = Field(default=4, ge=0, le=200)
    slip: int = Field(default=2, ge=0, le=100)
    stop: int = Field(default=6, ge=1, le=100)
    target: int = Field(default=12, ge=1, le=200)
    entry: int = Field(default=30, ge=1, le=49)
    exit: int = Field(default=65, ge=51, le=99)
    source: Literal["Synthetic", "Historical"] = "Synthetic"
    version: Literal[1] = 1

    @model_validator(mode="after")
    def valid(self):
        if self.source == "Synthetic" and self.symbol not in SYMBOLS:
            raise ValueError("Unknown paper instrument")
        if (
            self.source == "Historical"
            and self.symbol not in US
            and self.symbol not in INDIA
        ):
            raise ValueError("Unknown daily instrument")
        if self.symbol in INDIA and {self.name, self.second} & {
            "Pairs ratio",
            "Statistical spread",
        }:
            raise ValueError("This strategy requires an independent benchmark")
        if (
            self.long <= self.short
            or self.name not in registry
            or self.second
            and self.second not in registry
        ):
            raise ValueError("Check strategy names and lookback periods")
        return self


def compare(a, b):
    return [
        0 if x is None or y is None else int(x > y) - int(x < y) for x, y in zip(a, b)
    ]


@strategy("Moving average")
def average(x, v, benchmark, c):
    return compare(rolling(x, c.short), rolling(x, c.long))


@strategy("RSI reversion")
def reversal(x, v, benchmark, c):
    return [
        0 if s is None else int(s < c.entry) - int(s > c.exit) for s in rsi(x, c.short)
    ]


@strategy("Momentum")
def momentum(x, v, benchmark, c):
    return compare(x, [None] * c.long + x)


@strategy("MACD crossover")
def macd(x, v, benchmark, c):
    line = [
        a - b if b is not None else None
        for a, b in zip(smooth(x, c.short), smooth(x, c.long))
    ]
    return compare(line, smooth(line, 9))


@strategy("Breakout")
def breakout(x, v, benchmark, c):
    return [
        0
        if i < c.long
        else int(p > max(x[i - c.long : i])) - int(p < min(x[i - c.short : i]))
        for i, p in enumerate(x)
    ]


def bands(x, n, width):
    return [
        0 if i < n else int(p < m - width * d) - int(p > m)
        for i, (p, m, d) in enumerate(zip(x, rolling(x, n), rolling(x, n, pstdev)))
    ]


@strategy("Bollinger reversion")
def bollinger(x, v, benchmark, c):
    return bands(x, c.long, 2)


@strategy("Pairs ratio")
def pairs(x, v, benchmark, c):
    return bands([a / b for a, b in zip(x, benchmark)], c.long, 1.5)


@strategy("Statistical spread")
def spread(x, v, benchmark, c):
    return bands(
        [a / x[0] - b / benchmark[0] for a, b in zip(x, benchmark)], c.long, 1.8
    )


@strategy("Market making")
def inventory(x, v, benchmark, c):
    return bands(x, c.short, 0.7)


@strategy("VWAP")
def vwap(x, v, benchmark, c):
    notionals = rolling([a * b for a, b in zip(x, v)], c.short, sum)
    return compare(
        x, [a / b if b else None for a, b in zip(notionals, rolling(v, c.short, sum))]
    )


@strategy("Volatility filter")
def volatility(x, v, benchmark, c):
    returns = [0] + [b / a - 1 for a, b in zip(x, x[1:])]
    return compare(rolling(returns, c.long, pstdev), rolling(returns, c.short, pstdev))


def signals(bars, bench, c):
    if [b["time"] for b in bars] != [b["time"] for b in bench]:
        raise ValueError("Misaligned benchmark")
    args = (
        [b["close"] for b in bars],
        [b["volume"] for b in bars],
        [b["close"] for b in bench],
        c,
    )
    primary = registry[c.name](*args)
    if not c.second:
        return primary
    return [a if a == b else 0 for a, b in zip(primary, registry[c.second](*args))]
