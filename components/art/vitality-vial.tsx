import { cn } from "@/lib/utils";

/**
 * The Blood meter. A glass vial whose fill and colour follow the House's vitality.
 * Low vitality means feeders are winning or wards are failing.
 */
export function VitalityVial({
  score,
  className,
  title,
}: {
  score: number;
  className?: string;
  title?: string;
}) {
  const clamped = Math.max(0, Math.min(100, score));
  // Vial interior spans y=8..40 (32 units). Liquid rises with the score.
  const h = (32 * clamped) / 100;
  const y = 40 - h;
  const tone = clamped >= 75 ? "var(--ecto)" : clamped >= 50 ? "var(--ember)" : "var(--blood)";
  return (
    <svg
      viewBox="0 0 24 48"
      role="img"
      aria-label={title ?? `Vitality ${clamped} out of 100`}
      className={cn("shrink-0", className)}
    >
      <defs>
        <clipPath id="vial-inside">
          <path d="M8 8h8v6.5l3.2 5.4c.5.9.8 1.9.8 2.9V38a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V22.8c0-1 .3-2 .8-2.9L8 14.5z" />
        </clipPath>
      </defs>
      <g clipPath="url(#vial-inside)">
        <rect x="0" y="0" width="24" height="48" fill="color-mix(in oklch, var(--foreground) 6%, transparent)" />
        <rect x="0" y={y} width="24" height={h + 8} fill={tone} opacity="0.92" style={{ transition: "y 0.8s ease, height 0.8s ease" }} />
        <rect x="0" y={y} width="24" height="1.4" fill="white" opacity="0.35" style={{ transition: "y 0.8s ease" }} />
      </g>
      <path
        d="M8 8h8v6.5l3.2 5.4c.5.9.8 1.9.8 2.9V38a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V22.8c0-1 .3-2 .8-2.9L8 14.5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        opacity="0.7"
      />
      <rect x="7" y="4" width="10" height="4" rx="1" fill="currentColor" opacity="0.55" />
    </svg>
  );
}
