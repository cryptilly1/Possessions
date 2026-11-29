import type { GemTone } from "@/lib/cauldron/gems";

const PALETTE: Record<GemTone, { base: string; light: string; dark: string; glow: string }> = {
  amethyst: { base: "#9b5de5", light: "#d6b4ff", dark: "#5a2a9c", glow: "#b583ff" },
  emerald: { base: "#2ecc71", light: "#a9ffcb", dark: "#12804a", glow: "#5dff9f" },
  topaz: { base: "#f5b942", light: "#ffe3a1", dark: "#a9741a", glow: "#ffcf6b" },
  ruby: { base: "#e63946", light: "#ff9aa2", dark: "#8a1420", glow: "#ff5d6a" },
  sapphire: { base: "#3a86ff", light: "#a8cdff", dark: "#1b4aa8", glow: "#6ba5ff" },
};

/** A faceted gem. Eight triangles are enough to read as cut stone at 32px. */
export function GemIcon({ tone, className }: { tone: GemTone; className?: string }) {
  const c = PALETTE[tone];
  return (
    <svg viewBox="0 0 32 28" className={className} aria-hidden style={{ filter: `drop-shadow(0 0 6px ${c.glow})` }}>
      <polygon points="8,2 24,2 31,10 16,27 1,10" fill={c.base} />
      <polygon points="8,2 16,10 1,10" fill={c.light} opacity=".85" />
      <polygon points="24,2 31,10 16,10" fill={c.light} opacity=".55" />
      <polygon points="8,2 24,2 16,10" fill="#fff" opacity=".6" />
      <polygon points="1,10 16,10 16,27" fill={c.dark} opacity=".35" />
      <polygon points="31,10 16,10 16,27" fill={c.dark} opacity=".7" />
      <polygon points="8,2 24,2 31,10 16,27 1,10" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth=".8" />
    </svg>
  );
}
