import { cn } from "@/lib/utils";

/** Possession's mark: a keyhole, and something inside looking out. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 30" aria-hidden className={cn("inline-block h-[1.15em] w-auto shrink-0", className)} focusable="false">
      <defs>
        <linearGradient id="bm-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f3dc96" />
          <stop offset="0.5" stopColor="#b88b34" />
          <stop offset="1" stopColor="#6e4c18" />
        </linearGradient>
        <radialGradient id="bm-eye" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffe9a8" />
          <stop offset="0.45" stopColor="#e0473a" />
          <stop offset="1" stopColor="#3a0806" />
        </radialGradient>
      </defs>
      <path d="M12 1.6a8 8 0 0 0-4.9 14.3L5.2 28h13.6l-1.9-12.1A8 8 0 0 0 12 1.6z" fill="var(--blood)" stroke="url(#bm-gold)" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M12 3.6a6 6 0 0 0-3.7 10.7l-1.5 11.9h10.4l-1.5-11.9A6 6 0 0 0 12 3.6z" fill="#0b0810" />
      <path d="M7.6 9.6Q12 5.8 16.4 9.6Q12 13.4 7.6 9.6z" fill="url(#bm-eye)" />
      <circle cx="12" cy="9.6" r="1.25" fill="#0b0810" />
      <circle cx="12.5" cy="9.1" r="0.4" fill="#fff6d8" />
    </svg>
  );
}
