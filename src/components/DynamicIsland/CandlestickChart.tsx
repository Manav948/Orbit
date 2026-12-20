import type { StockCandle } from "../../services/dbService";

interface CandlestickChartProps {
  candles: StockCandle[];
  axisCurrency?: string | null;
}

export function CandlestickChart({ candles, axisCurrency = "USD" }: CandlestickChartProps) {
  if (!candles.length) return null;

  const width = 164;
  const height = 68;
  const plotTop = 6;
  const plotBottom = 47;
  const left = 5;
  const plotRight = 126;
  const plotWidth = plotRight - left;
  const min = Math.min(...candles.map((candle) => candle.low));
  const max = Math.max(...candles.map((candle) => candle.high));
  const range = max - min || Math.max(Math.abs(max) * 0.02, 1);
  const y = (price: number) => plotBottom - ((price - min) / range) * (plotBottom - plotTop);
  const step = plotWidth / candles.length;
  const bodyWidth = Math.min(8, step * 0.48);
  const gridLines = [plotTop, (plotTop + plotBottom) / 2, plotBottom];
  const priceLevels = [max, (max + min) / 2, min];
  const firstDate = new Date(candles[0].timestamp * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const lastDate = new Date(candles[candles.length - 1].timestamp * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const formatAxisPrice = (price: number) => {
    const compact = price >= 1_000_000
      ? `${(price / 1_000_000).toFixed(1)}M`
      : price >= 1000
      ? `${(price / 1000).toFixed(1)}k`
      : price.toFixed(price < 1 ? 3 : 2);
    const symbol = axisCurrency === "INR" ? "₹" : axisCurrency === "USD" ? "$" : "";
    return `${symbol}${compact}`;
  };

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`OHLC candlestick chart with ${candles.length} trading sessions`}
      className="shrink-0 overflow-visible"
    >
      <title>Daily open, high, low, and close prices</title>
      {gridLines.map((lineY) => (
        <line key={lineY} x1={left} y1={lineY} x2={plotRight} y2={lineY} stroke="var(--border)" strokeWidth="0.7" opacity="0.75" />
      ))}
      {priceLevels.map((price, index) => (
        <text key={index} x={plotRight + 5} y={gridLines[index] + 2.5} fontSize="7" fill="var(--muted-foreground)">
          {formatAxisPrice(price)}
        </text>
      ))}
      {candles.map((candle, index) => {
        const centerX = left + step * (index + 0.5);
        const openY = y(candle.open);
        const closeY = y(candle.close);
        const rising = candle.close > candle.open;
        const falling = candle.close < candle.open;
        const color = rising ? "var(--market-up)" : falling ? "var(--market-down)" : "var(--muted-foreground)";
        const bodyTop = Math.min(openY, closeY);
        const bodyHeight = Math.max(1.5, Math.abs(openY - closeY));

        return (
          <g key={candle.timestamp} aria-label={`Open ${candle.open}, high ${candle.high}, low ${candle.low}, close ${candle.close}`}>
            <line x1={centerX} y1={y(candle.high)} x2={centerX} y2={y(candle.low)} stroke={color} strokeWidth="1.2" strokeLinecap="round" />
            <rect x={centerX - bodyWidth / 2} y={bodyTop} width={bodyWidth} height={bodyHeight} fill={color} rx="0.6" />
            <title>{`${new Date(candle.timestamp * 1000).toLocaleDateString()}: O ${candle.open}, H ${candle.high}, L ${candle.low}, C ${candle.close}`}</title>
          </g>
        );
      })}
      <text x={left} y="62" fontSize="7" fill="var(--muted-foreground)">{firstDate}</text>
      <text x={plotRight} y="62" fontSize="7" fill="var(--muted-foreground)" textAnchor="end">{lastDate}</text>
    </svg>
  );
}
