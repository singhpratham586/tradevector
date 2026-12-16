from engines.statistics import drawdown, metrics
from engines.strategies import signals
from services.listings import INDIA


def run(bars, bench, c, start=0):
    if len(bars) - start < 20:
        raise ValueError("Insufficient sample")
    actions = signals(bars, bench, c)
    cash = c.capital
    qty = cost = entry = 0
    curve = []
    trades = []
    baseline = []
    profits = []

    def fee(total):
        return (total * c.fee + 9999) // 10000

    for i in range(start, len(bars)):
        bar = bars[i]
        last = bars[i - 1]["close"] if i else 0
        action = actions[i - 1] if i else 0
        if qty and (
            last * 100 <= entry * (100 - c.stop)
            or last * 100 >= entry * (100 + c.target)
        ):
            action = -1
        impact = (bar["open"] * (2 * c.slip + c.spread) + 19999) // 20000
        capacity = bars[i - 1]["volume"] // 100 if i else 0
        if action > 0 and not qty:
            price = bar["open"] + impact
            size = min(capacity, (cash * c.size * 100) // (price * (10000 + c.fee)))
            if size:
                qty = size
                entry = price
                cost = price * qty + fee(price * qty)
                cash -= cost
                trades.append(
                    dict(
                        time=bar["time"],
                        side="Buy",
                        qty=qty,
                        price=price,
                        fee=fee(price * qty),
                        pnl=None,
                    )
                )
        elif action < 0 and qty and capacity:
            size = min(qty, capacity)
            price = max(1, bar["open"] - impact)
            net = size * price - fee(size * price)
            basis = cost * size // qty
            profits.append(net - basis)
            qty -= size
            cash += net
            cost -= basis
            trades.append(
                dict(
                    time=bar["time"],
                    side="Sell",
                    qty=size,
                    price=price,
                    fee=fee(size * price),
                    pnl=net - basis,
                )
            )
        curve.append(cash + qty * bar["close"])
        baseline.append(c.capital * bench[i]["close"] // bench[start]["open"])
    data = metrics([c.capital] + curve, [c.capital] + baseline, profits)
    if c.symbol in INDIA:
        data["Expectancy INR"] = data.pop("Expectancy $")
    return dict(
        metrics=data,
        equity=curve,
        benchmark=baseline,
        drawdown=list(drawdown([c.capital] + curve))[1:],
        trades=trades,
        times=[b["time"] for b in bars[start:]],
        signal=actions[-1],
    )


def walk(bars, bench, c):
    folds = []
    for pct in (60, 80):
        split = len(bars) * pct // 100
        end = len(bars) * (pct + 20) // 100
        candidates = sorted(
            {max(3, min(c.long - 1, 40, c.short + i)) for i in (-3, 0, 3)}
        )
        trials = [c.model_copy(update={"short": n}) for n in candidates]
        winner = max(
            trials,
            key=lambda t: run(bars[:split], bench[:split], t)["metrics"]["Return %"],
        )
        test = run(bars[:end], bench[:end], winner, split)
        folds.append(
            dict(
                training=split,
                short=winner.short,
                bars=end - split,
                result=test["metrics"]["Return %"],
            )
        )
    return folds
