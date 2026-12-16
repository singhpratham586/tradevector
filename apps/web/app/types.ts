export type Quote = {
  symbol: string;
  name: string;
  price: number;
  previous: number;
  volume: number;
  sector: string;
  line: number[];
  step: number;
  change: number;
};
export type Frame = {
  seq: number;
  time: number;
  quotes: Record<string, Quote>;
};
export type Boot = {
  frame: Frame;
  native: boolean;
  private?: boolean;
  provider: boolean;
  model: boolean;
  strategies: string[];
};
export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};
export type ChartData = {
  bars: Candle[];
  series: Record<string, (number | null)[]>;
  source: string;
};
export type RecordRow = Record<string, string | number | null>;
export type Study = {
  symbol: string;
  name: string;
  second: string;
  short: number;
  long: number;
  fee: number;
  spread: number;
  slip: number;
  stop: number;
  target: number;
  size: number;
  entry: number;
  exit: number;
  capital: number;
  source: string;
};
export type Measures = Record<string, number | null>;
export type Result = {
  metrics: Measures;
  equity: number[];
  benchmark: number[];
  drawdown: number[];
  times: number[];
  signal: number;
  trades: RecordRow[];
  folds: RecordRow[];
};
export type Account = {
  name: string | null;
  initial: number;
  cash: number;
  equity: number;
  invested: number;
  realized: number;
  daily: number;
  halted: boolean;
  positions: {
    symbol: string;
    qty: number;
    cost: number;
    value: number;
    pnl: number;
    sector: string;
  }[];
  orders: RecordRow[];
  fills: RecordRow[];
  events: RecordRow[];
  marks: { ts: number; equity: number }[];
  limits: Record<string, number>;
  alerts: RecordRow[];
  runs: { id: number; ts: number; config: Study; metrics: Measures }[];
};
export type DailyQuote = Quote & {
  asOf: number;
  fetched: number;
  sessions: number;
};
export type DailyMarket = {
  catalog: Record<string, [string, string]>;
  currency: "INR" | "USD";
  quotes: Record<string, DailyQuote>;
  signals: Record<string, Record<string, number>>;
  source: string;
};
export type Desk = {
  daily?: DailyMarket;
  boot: Boot;
  frame: Frame;
  q: Quote;
  a: Account;
  pick: (s: string) => void;
  go: (s: string) => void;
  show: (s: string) => void;
  watch: string[];
  star: (s: string) => void;
  notify: (msg: string) => void;
  refresh: () => Promise<void>;
  trade: (price?: number, side?: string, note?: string) => void;
};
export type Depth = { asks: [number, number][]; bids: [number, number][] };
