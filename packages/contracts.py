from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from services.instruments import SYMBOLS


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Instrument(Contract):
    symbol: str

    @field_validator("symbol")
    @classmethod
    def known(cls, v):
        if v not in SYMBOLS:
            raise ValueError("Unknown instrument")
        return v


class Ticket(Instrument):
    id: str = Field(pattern=r"^[a-zA-Z0-9-]{8,64}$")
    side: Literal["Buy", "Sell"]
    qty: int = Field(gt=0, le=1000000)
    policy: Literal["Market", "GTC", "IOC", "FOK"] = "Market"
    price: int = Field(default=0, ge=0, le=100000000)
    mode: Literal["Quote", "Exchange"] = "Quote"
    note: str = Field(default="", max_length=240)

    @model_validator(mode="after")
    def check(self):
        if (self.policy == "Market") != (self.price == 0):
            raise ValueError("Limit price required only for limit policies")
        return self


class Limits(Contract):
    quantity: int = Field(default=500, ge=1, le=100000)
    value: int = Field(default=2500000, ge=100, le=100000000)
    position: int = Field(default=1000, ge=1, le=1000000)
    concentration: int = Field(default=40, ge=1, le=100)
    exposure: int = Field(default=90, ge=1, le=100)
    loss: int = Field(default=500000, ge=1, le=100000000)
    deviation: int = Field(default=5, ge=1, le=20)
    rate: int = Field(default=12, ge=1, le=100)


class Alert(Instrument):
    metric: Literal[
        "Price",
        "Change %",
        "Volume",
        "RSI",
        "Volatility",
        "Relative volume",
        "Breakout",
    ]
    direction: Literal["Above", "Below"]
    threshold: float = Field(ge=-1000000000, le=1000000000000)


class Login(Contract):
    name: str = Field(pattern=r"^[A-Za-z0-9_-]{3,30}$")
    password: str = Field(min_length=10, max_length=128)
    create: bool
    initial: int = Field(default=10000000, ge=10000, le=1000000000)
