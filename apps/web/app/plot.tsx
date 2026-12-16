import { useEffect, useRef, useState } from "react";
import {
  createChart,
  CandlestickSeries,
  AreaSeries,
  LineSeries,
  BarSeries,
  HistogramSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  UTCTimestamp,
  ISeriesApi,
  SeriesType,
} from "lightweight-charts";
import { ChartData, Candle } from "./types";
import { compact, num, price, tone } from "./atoms";
const palette = [
  "#609eff",
  "#efad4e",
  "#bf8aff",
  "#2ad6a2",
  "#f4cc60",
  "#fc768f",
];
const overlays = [
  "SMA",
  "EMA",
  "Supertrend",
  "Upper band",
  "Lower band",
  "VWAP",
  "EMA 50",
];
export function Plot({
  data,
  style,
  interval,
  active,
  period,
  quote,
  draw,
  reset,
  contrast,
}: {
  data: ChartData;
  style: string;
  interval: string;
  active: string[];
  period: number;
  quote: number;
  draw: boolean;
  reset: number;
  contrast: boolean;
}) {
  const range = useRef<{ from: number; to: number } | null>(null);
  const box = useRef<HTMLDivElement>(null),
    latest = useRef<(n: number) => void>(() => {}),
    drawing = useRef(draw);
  const [focus, over] = useState<number | null>(null);
  const [lines, setLines] = useState<number[]>([]);
  drawing.current = draw;
  const bars = data.bars;
  const values = { ...data.series };
  let ema = bars[0].close / 100;
  values["EMA 50"] = bars.map((v, i) => {
    ema += ((v.close / 100 - ema) * 2) / 51;
    return i >= 49 ? ema : null;
  });
  useEffect(() => {
    setLines([]);
  }, [reset]);
  useEffect(() => {
    const node = box.current!;
    const green = contrast ? "#63baff" : "#1dcf9c",
      red = contrast ? "#f5a83f" : "#f3566b";
    const chart = createChart(node, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#939ca9",
        fontFamily: "Inter Variable, sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "#1d232b" },
        horzLines: { color: "#1d232b" },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.16, bottom: 0.22 },
        minimumWidth: 65,
      },
      timeScale: {
        timeVisible: !["1D", "1W"].includes(interval),
        secondsVisible: false,
        borderVisible: false,
        rightOffset: 4,
        barSpacing: 7,
      },
    });
    const options = {
      upColor: green,
      downColor: red,
      borderVisible: false,
      wickUpColor: green,
      wickDownColor: red,
      priceLineStyle: LineStyle.Dashed,
    };
    const main: ISeriesApi<SeriesType> =
      style === "Candles"
        ? chart.addSeries(CandlestickSeries, options)
        : style === "OHLC"
          ? chart.addSeries(BarSeries, options)
          : style === "Line"
            ? chart.addSeries(LineSeries, { color: green, lineWidth: 2 })
            : chart.addSeries(AreaSeries, {
                lineColor: green,
                topColor: green + "45",
                bottomColor: green + "00",
                lineWidth: 2,
              });
    const point = (b: Candle, n: number) => ({
      time: b.time as UTCTimestamp,
      open: b.open / 100,
      close: n / 100,
      value: n / 100,
      high: Math.max(b.high, n) / 100,
      low: Math.min(b.low, n) / 100,
    });
    main.setData(bars.map((b) => point(b, b.close)));
    const volume = chart.addSeries(HistogramSeries, {
      priceScaleId: "volume",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volume
      .priceScale()
      .applyOptions({ scaleMargins: { top: 0.83, bottom: 0 } });
    volume.setData(
      bars.map((b) => ({
        time: b.time as UTCTimestamp,
        value: b.volume,
        color: (b.close >= b.open ? green : red) + "74",
      })),
    );
    let pane = 0;
    active.forEach((key, i) => {
      const layer = overlays.includes(key) ? 0 : ++pane;
      const line = chart.addSeries(
        LineSeries,
        {
          color: palette[i],
          lineWidth: 1,
          lastValueVisible: false,
          priceLineVisible: false,
          crosshairMarkerVisible: false,
        },
        layer,
      );
      line.setData(
        values[key].flatMap((v, k) =>
          v === null ? [] : [{ time: bars[k].time as UTCTimestamp, value: v }],
        ),
      );
      if (layer) chart.panes()[layer].setHeight(88);
    });
    lines.forEach((price) =>
      main.createPriceLine({
        price,
        color: "#ecb052",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
      }),
    );
    chart.subscribeClick((e) => {
      if (e.point && drawing.current) {
        const v = main.coordinateToPrice(e.point.y);
        if (v !== null) setLines((old) => [...old, Number(v)]);
      }
    });
    chart.subscribeCrosshairMove((e) => {
      over(e.time ? bars.findIndex((b) => b.time === e.time) : null);
    });
    chart
      .timeScale()
      .setVisibleLogicalRange(
        range.current ?? {
          from: Math.max(
            0,
            bars.length - Math.max(48, Math.floor(node.clientWidth / 7.2)),
          ),
          to: bars.length + 3,
        },
      );
    latest.current = (n) => {
      const b = bars.at(-1)!;
      main.update(point(b, n));
      main.applyOptions({ priceLineColor: n >= b.open ? green : red });
    };
    return () => {
      range.current = chart.timeScale().getVisibleLogicalRange();
      latest.current = () => {};
      chart.remove();
    };
  }, [data, style, interval, active, lines, contrast]);
  useEffect(() => {
    latest.current(quote);
  }, [quote, data, style, lines, active, contrast]);
  const index = focus !== null && focus >= 0 ? focus : bars.length - 1,
    b = bars[index] || bars.at(-1)!;
  return (
    <div className={"plot " + (draw ? "drawing" : "")}>
      <div ref={box} className="canvas" />
      <div className="studies">
        {active.map((key, i) => (
          <span key={key} style={{ color: palette[i] }}>
            {key}
            {["EMA", "SMA", "RSI", "ATR", "ADX"].includes(key)
              ? " " + period
              : ""}{" "}
            <b>{values[key][index] == null ? "—" : num(values[key][index]!)}</b>
          </span>
        ))}
        <span>
          Vol <b>{compact(b.volume)}</b>
        </span>
      </div>
      {focus !== null && (
        <div className={"ohlc " + tone(b.close - b.open)}>
          O {price(b.open)}　H {price(b.high)}　L {price(b.low)}　C{" "}
          {price(b.close)}
        </div>
      )}
    </div>
  );
}
