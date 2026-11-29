import type { DrainPoint } from "@/lib/engine";
import { formatMoney } from "@/lib/engine";

/** Monthly drain over the last year. The last point is today, drawn in blood. */
export function DrainChart({ points, currency }: { points: DrainPoint[]; currency: string }) {
  const W = 320;
  const H = 96;
  const pad = { l: 4, r: 4, t: 10, b: 18 };
  const max = Math.max(1, ...points.map((p) => p.totalMinor));
  const x = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, points.length - 1);
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.totalMinor).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1)} ${H - pad.b} L${x(0)} ${H - pad.b} Z`;
  const last = points[points.length - 1];
  const first = points[0];
  const summary = `Monthly drain went from ${formatMoney(first.totalMinor, currency)} to ${formatMoney(last.totalMinor, currency)} over ${points.length} months.`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="h-24 w-full">
      <defs>
        <linearGradient id="drain-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--blood)" stopOpacity="0.45" />
          <stop offset="100%" stopColor="var(--blood)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#drain-fill)" />
      <path d={line} fill="none" stroke="var(--blood)" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(points.length - 1)} cy={y(last.totalMinor)} r="3.2" fill="var(--blood)" />
      <text x={pad.l} y={H - 4} className="fill-muted-foreground" fontSize="9">
        {first.label}
      </text>
      <text x={W - pad.r} y={H - 4} textAnchor="end" className="fill-muted-foreground" fontSize="9">
        {last.label}
      </text>
    </svg>
  );
}
