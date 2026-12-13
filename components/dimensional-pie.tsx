"use client";
import { useId, useState } from "react";
import { useChartEntrance } from "./motion";

export type PieSlice = { name: string; value: number; color: string };
const cx = 160,
  cy = 140,
  outer = 108,
  inner = 76;
const point = (angle: number, radius: number) => {
  const radians = (angle * Math.PI) / 180;
  return [cx + radius * Math.cos(radians), cy + radius * Math.sin(radians)];
};
function ringSlice(start: number, end: number) {
  if (end - start >= 359.999) {
    return `M ${cx - outer},${cy} a ${outer},${outer} 0 1,0 ${outer * 2},0 a ${outer},${outer} 0 1,0 ${-outer * 2},0 M ${cx - inner},${cy} a ${inner},${inner} 0 1,1 ${inner * 2},0 a ${inner},${inner} 0 1,1 ${-inner * 2},0 Z`;
  }
  const gap = Math.min(1.2, (end - start) / 5);
  const a = start + gap,
    b = end - gap,
    large = b - a > 180 ? 1 : 0;
  return `M ${point(a, outer)} A ${outer},${outer} 0 ${large},1 ${point(b, outer)} L ${point(b, inner)} A ${inner},${inner} 0 ${large},0 ${point(a, inner)} Z`;
}

export function DimensionalPie({
  data,
  label,
  emptyLabel,
  currency,
  centerLabel,
  centerValue,
}: {
  data: PieSlice[];
  label: string;
  emptyLabel: string;
  currency: string;
  centerLabel: string;
  centerValue: string;
}) {
  const { ref, visible, motion } = useChartEntrance();
  const id = useId().replace(/:/g, "");
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const activeName = hovered ?? focused;
  const total = data.reduce((sum, item) => sum + item.value, 0);
  let angle = -90;
  const slices = data
    .filter((item) => item.value > 0)
    .map((item) => {
      const start = angle;
      angle += (item.value / total) * 360;
      return {
        ...item,
        start,
        end: angle,
        percentage: (item.value / total) * 100,
      };
    });
  const active = slices.find((item) => item.name === activeName);
  const format = (value: number) =>
    new Intl.NumberFormat(undefined, { style: "currency", currency }).format(
      value,
    );
  return (
    <div ref={ref} className="dimensional-pie" data-motion={motion}>
      {visible && (
        <>
          <svg
            viewBox="0 0 320 280"
            role="group"
            aria-label={total ? label : emptyLabel}
          >
            <defs>
              <mask id={`${id}-reveal`}>
                <circle
                  cx={cx}
                  cy={cy}
                  r="92"
                  fill="none"
                  stroke="white"
                  strokeWidth="36"
                  pathLength="100"
                  strokeDasharray="100 100"
                  transform={`rotate(-90 ${cx} ${cy})`}
                  className="cash-ring-draw"
                />
              </mask>
            </defs>
            <circle
              cx={cx}
              cy={cy}
              r="92"
              fill="none"
              stroke="var(--line)"
              strokeWidth={total ? 30 : 16}
              opacity={total ? 0.45 : 0.7}
            />
            <g mask={`url(#${id}-reveal)`}>
              {slices.map((item) => (
                <path
                  key={item.name}
                  d={ringSlice(item.start, item.end)}
                  fill={item.color}
                  fillRule="evenodd"
                  className="cash-ring-slice"
                  data-muted={Boolean(active) && active?.name !== item.name}
                  data-active={activeName === item.name}
                  tabIndex={0}
                  role="img"
                  aria-label={`${item.name}: ${format(item.value)}, ${item.percentage.toFixed(1)}%`}
                  aria-describedby={
                    activeName === item.name ? `${id}-tooltip` : undefined
                  }
                  onPointerEnter={() => setHovered(item.name)}
                  onPointerLeave={() => setHovered(null)}
                  onFocus={() => setFocused(item.name)}
                  onBlur={() => setFocused(null)}
                  onClick={() => setFocused(item.name)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setHovered(null);
                      setFocused(null);
                    }
                  }}
                />
              ))}
            </g>
          </svg>
          <div className="cash-ring-center" aria-hidden="true">
            <strong title={centerValue}>{centerValue}</strong>
            <span>{total ? centerLabel : "No activity yet"}</span>
          </div>
          {active && (
            <div
              className="cash-chart-tooltip"
              role="tooltip"
              id={`${id}-tooltip`}
            >
              <span className="cash-tooltip-category">
                <i style={{ background: active.color }} />
                {active.name}
              </span>
              <strong>{format(active.value)}</strong>
              <span>{active.percentage.toFixed(1)}%</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
