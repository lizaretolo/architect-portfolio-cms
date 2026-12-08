import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { BucketKind, SeriesPoint } from "../api/analytics";
import { T, formatBucketFull, formatBucketShort, formatNumber } from "./analyticsText";

// ==========================================================================
// График динамики: чистый SVG, без библиотек.
// Область + линия = визиты людей, пунктир = уникальные, тонкая серая = боты (по желанию).
// ==========================================================================

const HEIGHT = 250;
const MARGIN = { top: 16, right: 14, bottom: 28, left: 40 };
const Y_TICKS = 4;

/** 1, 2, 5, 10, 20, 50 ... : шаг сетки, при котором подписи оси получаются «круглыми». */
function niceStep(raw: number): number {
  if (raw <= 1) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / pow;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * pow;
}

interface TrendChartProps {
  series: SeriesPoint[];
  bucket: BucketKind;
  showBots: boolean;
}

export function TrendChart({ series, bucket, showBots }: TrendChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    const update = () => setWidth(Math.max(280, Math.floor(el.clientWidth)));
    update();

    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const n = series.length;
  const innerW = width - MARGIN.left - MARGIN.right;
  const innerH = HEIGHT - MARGIN.top - MARGIN.bottom;

  const maxValue = Math.max(
    1,
    ...series.map((p) => Math.max(p.humans, p.uniqueVisitors, showBots ? p.bots : 0)),
  );
  const step = niceStep(maxValue / Y_TICKS);
  const yMax = step * Y_TICKS;

  const x = (i: number) => MARGIN.left + (n <= 1 ? innerW / 2 : (i * innerW) / (n - 1));
  const y = (v: number) => MARGIN.top + innerH - (v / yMax) * innerH;

  const linePath = (values: number[]) =>
    values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");

  const areaPath = (values: number[]) =>
    `${linePath(values)} L${x(n - 1).toFixed(1)} ${y(0).toFixed(1)} L${x(0).toFixed(1)} ${y(0).toFixed(1)} Z`;

  const humans = series.map((p) => p.humans);
  const unique = series.map((p) => p.uniqueVisitors);
  const bots = series.map((p) => p.bots);

  const peakValue = Math.max(0, ...humans);
  const peakIndex = peakValue > 0 ? humans.indexOf(peakValue) : -1;

  const maxLabels = Math.max(2, Math.floor(innerW / 78));
  const labelEvery = Math.max(1, Math.ceil(n / maxLabels));

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    if (n === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = Math.min(Math.max(e.clientX - rect.left, 0), rect.width);
    setHover(n <= 1 ? 0 : Math.round((rel / rect.width) * (n - 1)));
  };

  const hovered = hover !== null && hover < n ? series[hover] : undefined;
  const hoverX = hover !== null ? x(hover) : 0;

  const summary = `${T.trend.chartLabel}: ${series.length} ${bucket}, max ${peakValue}`;

  return (
    <div className="an-chart" ref={wrapRef}>
      {/* style обязателен: глобальное правило svg { width: 1.25rem; height: 1.25rem } иначе сожмёт график в иконку */}
      <svg
        width={width}
        height={HEIGHT}
        viewBox={`0 0 ${width} ${HEIGHT}`}
        style={{ width, height: HEIGHT }}
        role="img"
        aria-label={summary}
      >
        {/* Сетка и подписи оси Y */}
        {Array.from({ length: Y_TICKS + 1 }, (_, i) => {
          const value = i * step;
          return (
            <g key={i}>
              <line className="an-grid" x1={MARGIN.left} x2={width - MARGIN.right} y1={y(value)} y2={y(value)} />
              <text className="an-axis" x={MARGIN.left - 8} y={y(value)} textAnchor="end" dominantBaseline="middle">
                {formatNumber(value)}
              </text>
            </g>
          );
        })}

        {/* Подписи оси X */}
        {series.map((p, i) =>
          i % labelEvery === 0 ? (
            <text
              key={p.bucket}
              className="an-axis"
              x={x(i)}
              y={HEIGHT - 8}
              textAnchor={i === 0 && n > 1 ? "start" : "middle"}
            >
              {formatBucketShort(p.bucket, bucket)}
            </text>
          ) : null,
        )}

        {n > 0 && (
          <>
            {showBots && <path className="an-line an-line--bots" d={linePath(bots)} />}
            <path className="an-area" d={areaPath(humans)} />
            <path className="an-line an-line--humans" d={linePath(humans)} />
            <path className="an-line an-line--unique" d={linePath(unique)} />

            {/* Пик посещаемости */}
            {peakIndex >= 0 && (
              <g>
                <circle className="an-peak-ring" cx={x(peakIndex)} cy={y(peakValue)} r={7} />
                <circle className="an-dot" cx={x(peakIndex)} cy={y(peakValue)} r={3.5} />
              </g>
            )}

            {/* Наведение */}
            {hovered && (
              <g pointerEvents="none">
                <line className="an-cross" x1={hoverX} x2={hoverX} y1={MARGIN.top} y2={MARGIN.top + innerH} />
                <circle className="an-dot" cx={hoverX} cy={y(hovered.humans)} r={4} />
                <circle className="an-dot an-dot--unique" cx={hoverX} cy={y(hovered.uniqueVisitors)} r={3.5} />
              </g>
            )}

            <rect
              x={MARGIN.left}
              y={MARGIN.top}
              width={innerW}
              height={innerH}
              fill="transparent"
              onPointerMove={onMove}
              onPointerLeave={() => setHover(null)}
            />
          </>
        )}
      </svg>

      {hovered && (
        <div className="an-tooltip" style={{ left: Math.min(Math.max(hoverX, 90), width - 90) }}>
          <b>{formatBucketFull(hovered.bucket, bucket)}</b>
          <span>
            {T.trend.visits}: {formatNumber(hovered.humans)}
            {hover === peakIndex ? ` · ${T.trend.tooltipPeak}` : ""}
          </span>
          <span>
            {T.trend.unique}: {formatNumber(hovered.uniqueVisitors)}
          </span>
          {showBots && (
            <span>
              {T.trend.bots}: {formatNumber(hovered.bots)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// ==========================================================================
// Горизонтальные столбики-рейтинг (проекты, контакты, страны, языки)
// ==========================================================================

export interface BarItem {
  key: string;
  label: string;
  value: number;
  /** Вторая строка мелким текстом */
  note?: string;
}

interface HBarsProps {
  items: BarItem[];
  formatValue?: (value: number) => string;
  empty: string;
}

export function HBars({ items, formatValue = formatNumber, empty }: HBarsProps) {
  if (items.length === 0) return <p className="an-empty">{empty}</p>;

  const max = Math.max(1, ...items.map((item) => item.value));

  return (
    <ul className="an-bars">
      {items.map((item) => (
        <li key={item.key}>
          <div className="an-bar-row">
            <span className="an-bar-label" title={item.label}>
              {item.label}
            </span>
            <b className="an-bar-value">{formatValue(item.value)}</b>
          </div>
          <div className="an-bar-track" aria-hidden="true">
            <div className="an-bar-fill" style={{ width: `${Math.max(2, (item.value / max) * 100)}%` }} />
          </div>
          {item.note && <span className="an-bar-note">{item.note}</span>}
        </li>
      ))}
    </ul>
  );
}

// ==========================================================================
// Полоса «люди / боты»
// ==========================================================================

export function SplitBar({ humans, bots }: { humans: number; bots: number }) {
  const total = humans + bots;
  const humanShare = total === 0 ? 0 : (humans / total) * 100;

  return (
    <div
      className="an-split"
      role="img"
      aria-label={`${T.kpi.humansShort}: ${formatNumber(humans)}, ${T.kpi.botsShort}: ${formatNumber(bots)}`}
    >
      <div className="an-split-humans" style={{ width: `${humanShare}%` }} />
      <div className="an-split-bots" style={{ width: `${total === 0 ? 0 : 100 - humanShare}%` }} />
    </div>
  );
}
