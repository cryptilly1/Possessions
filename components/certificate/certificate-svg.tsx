import * as React from "react";
import type { Certificate } from "@/lib/engine/certificate";

const INK = "#2a170b";
const FADED = "#6b4a2f";
const BLOOD = "#7a1410";
/** System serif fonts only: the exported image is drawn from this SVG, and web fonts do not travel with it. */
const SERIF = "Georgia, 'Times New Roman', serif";
const SCRIPT = "'Snell Roundhand', 'Apple Chancery', 'Brush Script MT', 'Segoe Script', cursive";

function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of text.split(/\s+/)) {
    if ((line + " " + w).trim().length > max && line) {
      out.push(line);
      line = w;
    } else line = (line + " " + w).trim();
  }
  if (line) out.push(line);
  return out;
}

function Skull({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={INK} opacity={0.8}>
      <path d="M0-16c-9 0-15 6-15 14 0 5 2 8 5 10v6h20v-6c3-2 5-5 5-10 0-8-6-14-15-14z" />
      <circle cx={-5.5} cy={-2} r={3.6} fill="#ead9b4" />
      <circle cx={5.5} cy={-2} r={3.6} fill="#ead9b4" />
      <path d="M-1.5 4l1.5-3 1.5 3z" fill="#ead9b4" />
      <path d="M-6 14v-4M-2 14v-4M2 14v-4M6 14v-4" stroke="#ead9b4" strokeWidth={1.2} />
    </g>
  );
}

function Field({ x, y, label, value }: { x: number; y: number; label: string; value: string }) {
  return (
    <g>
      <text x={x} y={y} fontFamily={SERIF} fontSize={15} letterSpacing={3} fill={FADED}>
        {label.toUpperCase()}
      </text>
      <text x={x} y={y + 32} fontFamily={SERIF} fontSize={26} fill={INK}>
        {value}
      </text>
      <line x1={x} x2={x + 400} y1={y + 42} y2={y + 42} stroke={FADED} strokeWidth={0.8} strokeDasharray="2 4" />
    </g>
  );
}

/** 1200 × 800, sized for a social preview. */
export const CertificateSvg = React.forwardRef<SVGSVGElement, { c: Certificate; className?: string }>(function CertificateSvg({ c, className }, ref) {
  const nameSize = c.name.length > 30 ? 40 : c.name.length > 20 ? 48 : 58;
  const tricks = c.tricks.length ? wrap(`Tricks it tried on the way out: ${c.tricks.join(" · ")}.`, 60).slice(0, 4) : [];
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width={1200} height={800} className={className} role="img" aria-label={`Death certificate for ${c.name}`} data-testid="certificate-svg">
      <defs>
        <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f1e5c8" />
          <stop offset="0.55" stopColor="#e6d4ab" />
          <stop offset="1" stopColor="#d3bb8a" />
        </linearGradient>
        <radialGradient id="age" cx="0.5" cy="0.45" r="0.75">
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#3b1d08" stopOpacity="0.45" />
        </radialGradient>
        <filter id="grain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" />
          <feColorMatrix values="0 0 0 0 0.25  0 0 0 0 0.15  0 0 0 0 0.05  0 0 0 0.09 0" />
        </filter>
        <radialGradient id="wax" cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#b42a1f" />
          <stop offset="0.7" stopColor="#7d1610" />
          <stop offset="1" stopColor="#4d0b07" />
        </radialGradient>
        <path id="seal-ring" d="M 1010 640 m -48 0 a 48 48 0 1 1 96 0 a 48 48 0 1 1 -96 0" />
      </defs>

      <rect width="1200" height="800" fill="url(#paper)" />
      <rect width="1200" height="800" filter="url(#grain)" />
      <rect width="1200" height="800" fill="url(#age)" />

      <rect x="28" y="28" width="1144" height="744" fill="none" stroke={INK} strokeWidth={3} />
      <rect x="42" y="42" width="1116" height="716" fill="none" stroke={INK} strokeWidth={1} />
      <rect x="50" y="50" width="1100" height="700" fill="none" stroke={FADED} strokeWidth={0.6} strokeDasharray="1 5" />
      <Skull x={78} y={84} s={0.9} />
      <Skull x={1122} y={84} s={0.9} />
      <Skull x={78} y={722} s={0.9} />
      <Skull x={1122} y={722} s={0.9} />

      <text x="600" y="98" textAnchor="middle" fontFamily={SERIF} fontSize={15} letterSpacing={7} fill={FADED}>
        THE GRAVEYARD OF POSSESSION
      </text>
      <text x="600" y="162" textAnchor="middle" fontFamily={SERIF} fontSize={62} letterSpacing={4} fill={INK}>
        Certificate of Death
      </text>
      <line x1="330" x2="870" y1="184" y2="184" stroke={INK} strokeWidth={1.2} />
      <text x="600" y="186" textAnchor="middle" fontFamily={SERIF} fontSize={14} fill={BLOOD} dy={4}>
        ✝
      </text>

      <text x="600" y="232" textAnchor="middle" fontFamily={SERIF} fontStyle="italic" fontSize={22} fill={FADED}>
        This certifies that
      </text>
      <text x="600" y="296" textAnchor="middle" fontFamily={SERIF} fontSize={nameSize} fill={BLOOD} data-testid="certificate-name">
        {c.name}
      </text>
      <text x="600" y="338" textAnchor="middle" fontFamily={SERIF} fontStyle="italic" fontSize={21} fill={FADED}>
        {`a ${c.kind.toLowerCase()}, has departed this world of recurring charges.`}
      </text>

      <Field x={150} y={396} label="Born (first charge)" value={c.born} />
      <Field x={150} y={474} label="Died (exorcised)" value={c.died} />
      <Field x={650} y={396} label="Fed upon its host" value={`${c.months} month${c.months === 1 ? "" : "s"}, ${c.consumed}`} />
      <Field x={650} y={474} label="Returned to the living" value={`${c.saved} a year`} />

      <text x="150" y="568" fontFamily={SERIF} fontSize={15} letterSpacing={3} fill={FADED}>
        CAUSE OF DEATH
      </text>
      <text x="150" y="600" fontFamily={SERIF} fontSize={26} fill={INK} data-testid="certificate-cause">
        {c.cause}
      </text>
      {tricks.map((t, i) => (
        <text key={t} x="150" y={630 + i * 20} fontFamily={SERIF} fontSize={16} fill={BLOOD}>
          {t}
        </text>
      ))}
      <text x="150" y={tricks.length ? 630 + tricks.length * 20 + 10 : 652} fontFamily={SERIF} fontStyle="italic" fontSize={tricks.length ? 18 : 21} fill={FADED}>
        {`“${c.epitaph}”`}
      </text>

      <text x="760" y="684" textAnchor="middle" fontFamily={SCRIPT} fontSize={34} fill={INK} opacity={0.85}>
        The Exorcist
      </text>
      <line x1="660" x2="860" y1="694" y2="694" stroke={INK} strokeWidth={0.8} />
      <text x="760" y="712" textAnchor="middle" fontFamily={SERIF} fontSize={12} letterSpacing={2} fill={FADED}>
        OFFICIATING
      </text>

      <g>
        <circle cx="1010" cy="640" r="74" fill="#4d0b07" opacity={0.35} transform="translate(3 4)" />
        <path d="M1010 562c18 4 24-6 38 6 12 10 26 8 30 26 6 18 18 22 12 40 6 18-4 26-12 40-4 18-20 18-30 28-14 12-22 2-38 6-18-4-24 6-38-6-12-10-26-8-30-26-6-18-18-22-12-40-6-18 4-26 12-40 4-18 20-18 30-28 14-12 22-2 38-6z" fill="url(#wax)" />
        <circle cx="1010" cy="640" r="56" fill="none" stroke="#e7b4a6" strokeOpacity={0.35} strokeWidth={1.5} />
        <text fontFamily={SERIF} fontSize={12.5} letterSpacing={3.2} fill="#f2cbbf" fillOpacity={0.85}>
          <textPath href="#seal-ring" startOffset="0">
            EXORCISED · NEVER TO RENEW ·
          </textPath>
        </text>
        <text x="1010" y="656" textAnchor="middle" fontFamily={SERIF} fontSize={44} fill="#f2cbbf" fillOpacity={0.9}>
          ✝
        </text>
      </g>

      <text x="600" y="738" textAnchor="middle" fontFamily={SERIF} fontSize={12} letterSpacing={3} fill={FADED}>
        {`POSSESSION · ${c.number} · AS RECORDED BY ITS FORMER HOST`}
      </text>
    </svg>
  );
});
