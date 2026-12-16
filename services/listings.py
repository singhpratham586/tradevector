"""Supported daily research instruments, independent of paper trade permissions."""

from services.instruments import SYMBOLS

US = {
    s: (name, sector)
    for s, (name, sector, *_) in SYMBOLS.items()
    if sector not in {"Index", "Crypto"}
}
INDIA = {
    "RELIANCE.BSE": ("Reliance Industries", "Energy"),
    "TCS.BSE": ("Tata Consultancy Services", "Technology"),
    "HDFCBANK.BSE": ("HDFC Bank", "Financials"),
    "INFY.BSE": ("Infosys", "Technology"),
    "ICICIBANK.BSE": ("ICICI Bank", "Financials"),
    "ITC.BSE": ("ITC Limited", "Consumer"),
    "SBIN.BSE": ("State Bank of India", "Financials"),
    "BHARTIARTL.BSE": ("Bharti Airtel", "Communication"),
    "HINDUNILVR.BSE": ("Hindustan Unilever", "Consumer"),
    "LT.BSE": ("Larsen & Toubro", "Industrials"),
    "AXISBANK.BSE": ("Axis Bank", "Financials"),
    "WIPRO.BSE": ("Wipro", "Technology"),
    "SUNPHARMA.BSE": ("Sun Pharmaceutical", "Healthcare"),
    "MARUTI.BSE": ("Maruti Suzuki", "Automotive"),
    "TITAN.BSE": ("Titan Company", "Consumer"),
    "BAJFINANCE.BSE": ("Bajaj Finance", "Financials"),
}
CATALOG = {"US": US, "IN": INDIA}
