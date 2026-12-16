from math import log,sqrt
from statistics import fmean,pstdev,stdev

def rolling(x,n,fn=fmean):
    return [fn(x[i-n+1:i+1]) if i>=n-1 else None for i in range(len(x))]

def smooth(x,n,wilder=False):
    alpha=1/n if wilder else 2/(n+1)
    out=[None]*len(x)
    start=next((i for i,v in enumerate(x) if v is not None),len(x))
    if start+n<=len(x):
        out[start+n-1]=fmean(x[start:start+n])
        for i in range(start+n,len(x)):
            out[i]=alpha*x[i]+(1-alpha)*out[i-1]
    return out

def relative(up,down):
    if up is None or down is None: return None
    return 100*up/(up+down) if up+down else 50

def rsi(x,n):
    diff=[b-a for a,b in zip(x,x[1:])]
    up=smooth([max(d,0) for d in diff],n,True)
    down=smooth([max(-d,0) for d in diff],n,True)
    return [None]+[relative(a,b) for a,b in zip(up,down)]
