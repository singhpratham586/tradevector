from math import sqrt
from statistics import covariance, fmean, stdev, variance


def returns(x):
    return [b / a - 1 for a, b in zip(x, x[1:])]


def drawdown(x):
    peak = x[0]
    for value in x:
        peak = max(peak, value)
        yield 100 * (value / peak - 1)


def metrics(curve, benchmark, profits):
    r = returns(curve)
    b = returns(benchmark)
    annual = 252 / len(r)
    vol = stdev(r)
    downside = sqrt(fmean(min(0, x) ** 2 for x in r))
    beta = covariance(r, b) / variance(b) if variance(b) else None
    cagr = 100 * ((curve[-1] / curve[0]) ** annual - 1)
    loss = abs(min(drawdown(curve)))
    wins = [p for p in profits if p > 0]
    losses = -sum(p for p in profits if p < 0)
    total = (curve[-1] / curve[0] - 1) * 100
    index = (benchmark[-1] / benchmark[0] - 1) * 100
    return {
        "Return %": total,
        "Benchmark %": index,
        "Excess %": total - index,
        "CAGR %": cagr,
        "Annualized %": fmean(r) * 25200,
        "Volatility %": vol * sqrt(252) * 100,
        "Sharpe": fmean(r) * sqrt(252) / vol if vol else None,
        "Sortino": fmean(r) * sqrt(252) / downside if downside else None,
        "Calmar": cagr / loss if loss else None,
        "Drawdown %": -loss,
        "Win rate %": len(wins) / len(profits) * 100 if profits else None,
        "Profit factor": sum(wins) / losses if losses else None,
        "Expectancy $": fmean(profits) / 100 if profits else None,
        "Beta": beta,
        "Alpha %": (fmean(r) - beta * fmean(b)) * 25200 if beta is not None else None,
    }
