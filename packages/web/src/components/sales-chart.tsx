'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { cn, formatCompactCurrency, formatCurrency, formatDate } from '@/lib/utils';

export interface DayValue {
  /** The day, or the first day of the month. */
  date: string;
  value: number;
}

const HEIGHT = 232;
const TOP = 12;
const BOTTOM = 28;
const LEFT = 52;

/** Round steps (1, 2, 2.5 or 5 times a power of ten), so the axis never shows odd amounts. */
function axisTicks(max: number) {
  if (max <= 0) return [0];
  const rough = max / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((value) => value >= rough) || rough;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, index) => index * step);
}

/** A bar with a rounded top that stays square on the baseline. */
function barPath(x: number, y: number, width: number, height: number) {
  const radius = Math.min(4, width / 2, height);
  return `M${x},${y + height}V${y + radius}Q${x},${y} ${x + radius},${y}H${x + width - radius}Q${x + width},${y} ${x + width},${y + radius}V${y + height}Z`;
}

/** Sales as bars, one for each day or month. Point at one, or focus the chart and use the arrow keys, to read its amount. */
export function SalesChart({ data, unit = 'day', dimmed = false }: { data: DayValue[]; unit?: 'day' | 'month'; dimmed?: boolean }) {
  const axisLabel: Intl.DateTimeFormatOptions = unit === 'day' ? { day: 'numeric', month: 'short' } : { month: 'short' };
  const fullLabel: Intl.DateTimeFormatOptions = unit === 'day' ? { weekday: 'short', day: 'numeric', month: 'short' } : { month: 'long', year: 'numeric' };
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => setActive(null), [data]);

  const ticks = useMemo(() => axisTicks(Math.max(...data.map((day) => day.value), 0)), [data]);
  const top = ticks[ticks.length - 1] || 1;
  const plotWidth = Math.max(0, width - LEFT);
  const slot = data.length ? plotWidth / data.length : 0;
  const barWidth = Math.max(2, Math.min(24, slot * 0.62));
  const y = (value: number) => TOP + (1 - value / top) * (HEIGHT - TOP - BOTTOM);
  const center = (index: number) => LEFT + slot * (index + 0.5);
  // Labels need about 52px each. Counting back from the last one keeps today labelled.
  const labelEvery = Math.max(1, Math.ceil(52 / Math.max(slot, 1)));
  const selected = active === null ? undefined : data[active];

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') setActive(null);
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    setActive((current) => {
      const next = current === null ? data.length - 1 : current + (event.key === 'ArrowRight' ? 1 : -1);
      return Math.min(data.length - 1, Math.max(0, next));
    });
  };

  return (
    <div
      ref={container}
      tabIndex={0}
      role="group"
      aria-label={`Sales for each ${unit}. Use the left and right arrow keys to read each amount.`}
      onKeyDown={onKeyDown}
      onBlur={() => setActive(null)}
      onPointerLeave={() => setActive(null)}
      className={cn('relative rounded-sm transition-opacity duration-150 focus-visible:outline-offset-4', dimmed && 'opacity-50')}
      style={{ height: HEIGHT }}
    >
      {width > 0 && (
        // Taken out of the flow: the drawing follows the width of the card and must never hold it open.
        <svg width={width} height={HEIGHT} className="absolute left-0 top-0 max-w-full" aria-hidden="true">
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={LEFT} x2={width} y1={y(tick)} y2={y(tick)} className={tick === 0 ? 'stroke-line-strong' : 'stroke-line'} shapeRendering="crispEdges" />
              <text x={LEFT - 10} y={y(tick) + 4} textAnchor="end" className="fill-ink-3 text-2xs tabular-nums">
                {formatCompactCurrency(tick)}
              </text>
            </g>
          ))}
          {active !== null && <rect x={center(active) - slot / 2} y={TOP} width={slot} height={HEIGHT - TOP - BOTTOM} className="fill-ink/[0.05]" />}
          {data.map((day, index) => (
            <g key={day.date}>
              {day.value > 0 && (
                <path d={barPath(center(index) - barWidth / 2, y(day.value), barWidth, HEIGHT - BOTTOM - y(day.value))} style={{ fill: 'rgb(var(--chart))' }} />
              )}
              {(data.length - 1 - index) % labelEvery === 0 && (
                <text x={Math.min(center(index), width - 18)} y={HEIGHT - 8} textAnchor="middle" className="fill-ink-3 text-2xs">
                  {formatDate(day.date, axisLabel)}
                </text>
              )}
              {/* The whole column reacts, so short bars are as easy to point at as tall ones. */}
              <rect x={center(index) - slot / 2} y={0} width={slot} height={HEIGHT} fill="transparent" onPointerEnter={() => setActive(index)} onPointerDown={() => setActive(index)} />
            </g>
          ))}
        </svg>
      )}
      {selected && active !== null && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 whitespace-nowrap rounded border border-line bg-surface px-3 py-2 shadow-pop"
          style={{ left: Math.min(width - 72, Math.max(72, center(active))), top: Math.max(0, y(selected.value) - 64) }}
        >
          <p className="text-sm font-semibold text-ink">{formatCurrency(selected.value)}</p>
          <p className="text-xs text-ink-3">{formatDate(selected.date, fullLabel)}</p>
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {selected && `${formatDate(selected.date, fullLabel)}: ${formatCurrency(selected.value)}`}
      </p>
    </div>
  );
}
