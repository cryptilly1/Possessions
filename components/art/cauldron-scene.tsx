import * as React from "react";

/**
 * The underground dungeon used by the Cauldron Rite.
 * viewBox is 1000x640. The pot's mouth is at (500, 396), which the overlay uses to aim the falling
 * document and the flying gems (see POT below). Everything animates with transforms and opacity only.
 */
export const SCENE_W = 1000;
export const SCENE_H = 640;
/** Where the brew surface is, as fractions of the scene box. */
export const POT = { x: 500 / SCENE_W, y: 396 / SCENE_H };

export type SceneMood = "idle" | "ready" | "absorb" | "stir" | "emit" | "error" | "calm";

// Fixed layouts, not random, so the scene renders identically on every load.
const BUBBLES = [
  { x: 440, y: 396, r: 6, d: 2.6, delay: 0 },
  { x: 470, y: 400, r: 9, d: 3.4, delay: -1.2 },
  { x: 505, y: 394, r: 5, d: 2.2, delay: -0.6 },
  { x: 535, y: 399, r: 8, d: 3.1, delay: -2.0 },
  { x: 560, y: 395, r: 5, d: 2.5, delay: -1.6 },
  { x: 488, y: 402, r: 4, d: 1.9, delay: -0.3 },
  { x: 520, y: 391, r: 7, d: 2.9, delay: -2.4 },
  { x: 455, y: 391, r: 4, d: 2.0, delay: -1.0 },
];

const FLAMES = [
  { x: 455, s: 0.9, d: 0.9 },
  { x: 500, s: 1.15, d: 1.2 },
  { x: 548, s: 0.85, d: 1.05 },
];

function Torch({ x, y, delay = 0 }: { x: number; y: number; delay?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="150" fill="url(#torchGlow)" className="animate-flicker" style={{ animationDelay: `${delay}s` }} />
      <rect x="-5" y="0" width="10" height="60" rx="2" fill="#2a2018" />
      <path d="M-14 0h28l-4 14h-20z" fill="#3a2e22" stroke="#120d09" strokeWidth="1.5" />
      <g className="animate-flicker" style={{ animationDelay: `${delay}s`, transformBox: "fill-box", transformOrigin: "50% 100%" }}>
        <path d="M0 -44C-14 -26 -16 -14 -8 -4 -4 0 4 0 8 -4 16 -14 12 -28 0 -44Z" fill="url(#flame)" />
        <path d="M0 -26C-6 -16 -6 -10 -2 -5 2 -3 5 -6 4 -12 3 -18 2 -22 0 -26Z" fill="#fff2b0" opacity=".9" />
      </g>
    </g>
  );
}

export function CauldronScene({ mood = "idle", className }: { mood?: SceneMood; className?: string }) {
  const stirring = mood === "stir" || mood === "emit";
  const hot = mood === "ready" || mood === "absorb" || stirring;
  const failed = mood === "error";

  return (
    <svg
      viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
      className={className}
      role="img"
      aria-label="An underground dungeon. An exorcist stirs a large cauldron of bubbling green liquid over a fire."
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1d1724" />
          <stop offset="1" stopColor="#0c0a10" />
        </linearGradient>
        <pattern id="bricks" width="90" height="46" patternUnits="userSpaceOnUse">
          <rect width="90" height="46" fill="#15101c" />
          <path d="M0 .5H90M0 23.5H90M.5 0V23M45.5 23V46" stroke="#0a0710" strokeWidth="2" fill="none" />
          <path d="M3 3h38M49 26h38" stroke="#241b2e" strokeWidth="1" opacity=".6" />
        </pattern>
        <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a141f" />
          <stop offset="1" stopColor="#07050a" />
        </linearGradient>
        <radialGradient id="vignette" cx="50%" cy="58%" r="75%">
          <stop offset="0.45" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".85" />
        </radialGradient>
        <radialGradient id="torchGlow">
          <stop offset="0" stopColor="#ff9a3c" stopOpacity=".38" />
          <stop offset="1" stopColor="#ff6a1a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="potGlow">
          <stop offset="0" stopColor="#6dff5a" stopOpacity=".5" />
          <stop offset="1" stopColor="#1f8a2e" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="brew" cx="50%" cy="45%" r="60%">
          <stop offset="0" stopColor="#9bff7a" />
          <stop offset=".55" stopColor="#35b53f" />
          <stop offset="1" stopColor="#14641f" />
        </radialGradient>
        <radialGradient id="brewBad" cx="50%" cy="45%" r="60%">
          <stop offset="0" stopColor="#8a8f5a" />
          <stop offset=".6" stopColor="#4a4a2a" />
          <stop offset="1" stopColor="#25200f" />
        </radialGradient>
        <linearGradient id="iron" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#0c0b10" />
          <stop offset=".3" stopColor="#3b3742" />
          <stop offset=".55" stopColor="#1c1a22" />
          <stop offset="1" stopColor="#08070b" />
        </linearGradient>
        <linearGradient id="flame" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#c1260f" />
          <stop offset=".5" stopColor="#ff6a1a" />
          <stop offset="1" stopColor="#ffd24a" />
        </linearGradient>
        <linearGradient id="robe" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1b2a1d" />
          <stop offset=".35" stopColor="#0d0b12" />
          <stop offset="1" stopColor="#050408" />
        </linearGradient>
        <clipPath id="brewClip">
          <ellipse cx="500" cy="397" rx="134" ry="21" />
        </clipPath>
      </defs>

      {/* ---- Walls, arch, floor ---- */}
      <rect width="1000" height="430" fill="url(#wall)" />
      <rect width="1000" height="430" fill="url(#bricks)" opacity=".75" />
      <path d="M330 430V180C330 112 400 78 500 78S670 112 670 180V430Z" fill="#050308" stroke="#2b2236" strokeWidth="6" />
      <path d="M352 430V186C352 128 410 98 500 98S648 128 648 186V430" fill="none" stroke="#120d19" strokeWidth="3" />
      <g stroke="#1b1424" strokeWidth="5" opacity=".9">
        {[400, 450, 500, 550, 600].map((x) => (
          <path key={x} d={`M${x} 110V430`} />
        ))}
        <path d="M352 220H648M352 320H648" />
      </g>
      <rect x="40" y="0" width="70" height="430" fill="#110c18" opacity=".8" />
      <rect x="890" y="0" width="70" height="430" fill="#110c18" opacity=".8" />

      <path d="M0 430H1000V640H0Z" fill="url(#floor)" />
      <g stroke="#0a0710" strokeWidth="2.5" fill="none" opacity=".9">
        <path d="M0 470H1000M0 520H1000M0 590H1000" />
        <path d="M500 430 80 640M500 430 280 640M500 430 500 640M500 430 720 640M500 430 920 640" />
      </g>
      <ellipse cx="500" cy="568" rx="300" ry="54" fill="url(#potGlow)" opacity={hot ? 0.95 : 0.55} className={hot ? "animate-pulse-slow" : undefined} />

      {/* ---- Torches ---- */}
      <Torch x={170} y={236} />
      <Torch x={830} y={236} delay={-1.3} />

      {/* ---- Shelf: jars, a skull, a candle ---- */}
      <g transform="translate(110 350)">
        <rect x="0" y="40" width="210" height="10" rx="2" fill="#2a2018" />
        <rect x="10" y="4" width="26" height="36" rx="5" fill="#173a1c" stroke="#0a1c0d" strokeWidth="2" />
        <rect x="14" y="14" width="18" height="22" rx="3" fill="#47d654" opacity=".35" />
        <rect x="48" y="12" width="22" height="28" rx="4" fill="#3a1d3f" stroke="#1a0c1d" strokeWidth="2" />
        <g transform="translate(100 6)">
          <ellipse cx="14" cy="14" rx="14" ry="13" fill="#b9ad98" />
          <rect x="6" y="22" width="16" height="10" rx="2" fill="#a29683" />
          <ellipse cx="9" cy="14" rx="3.5" ry="4.5" fill="#0b090e" />
          <ellipse cx="19" cy="14" rx="3.5" ry="4.5" fill="#0b090e" />
          <path d="M14 20l-2 4h4z" fill="#0b090e" />
        </g>
        <g transform="translate(165 14)">
          <rect x="0" y="0" width="10" height="26" rx="2" fill="#e8dfc8" />
          <g className="animate-flicker" style={{ transformBox: "fill-box", transformOrigin: "50% 100%" }}>
            <path d="M5 -14C0 -8 0 -4 3 -1 5 0 7 0 8 -1 10 -4 9 -9 5 -14Z" fill="url(#flame)" />
          </g>
        </g>
      </g>

      {/* ---- Cauldron ---- */}
      <g>
        {/* legs */}
        <path d="M392 536 380 582h26l8-30zM608 536l12 46h-26l-8-30z" fill="#0b0a0e" />
        {/* body */}
        <path d="M349 396C336 470 356 540 430 562H570C644 540 664 470 651 396Z" fill="url(#iron)" stroke="#050408" strokeWidth="3" />
        <path d="M368 440C366 490 384 530 430 546" fill="none" stroke="#6b6674" strokeOpacity=".35" strokeWidth="5" strokeLinecap="round" />
        {/* handles */}
        <path d="M349 420a22 22 0 1 0-6 36" fill="none" stroke="#1d1b24" strokeWidth="9" />
        <path d="M651 420a22 22 0 1 1 6 36" fill="none" stroke="#1d1b24" strokeWidth="9" />
        {/* glowing runes */}
        <g stroke="#7dff6a" strokeWidth="3" strokeLinecap="round" fill="none" opacity={hot ? 0.95 : 0.35} style={{ transition: "opacity .6s", filter: "drop-shadow(0 0 4px #7dff6a)" }}>
          <path d="M440 470l12 22-12 22M486 468v50M486 486l16-10M486 500l16 10M540 470l22 12-22 12 22 12M590 474v38" />
        </g>
        {/* rivets */}
        <g fill="#2c2a33">
          {[372, 400, 430, 470, 530, 570, 600, 628].map((x) => (
            <circle key={x} cx={x} cy={414 + Math.abs(500 - x) * 0.04} r="3.2" />
          ))}
        </g>
        {/* rim */}
        <ellipse cx="500" cy="396" rx="153" ry="31" fill="#26232d" stroke="#050408" strokeWidth="3" />
        <ellipse cx="500" cy="396" rx="141" ry="25" fill="#09080c" />
        <ellipse cx="500" cy="396" rx="153" ry="31" fill="none" stroke="#7b7585" strokeOpacity=".35" strokeWidth="2" strokeDasharray="60 300" strokeDashoffset="-20" />
        {/* brew */}
        <ellipse cx="500" cy="397" rx="134" ry="21" fill={failed ? "url(#brewBad)" : "url(#brew)"} style={{ transition: "fill .4s" }} />
        <g clipPath="url(#brewClip)">
          <ellipse cx="470" cy="391" rx="70" ry="7" fill="#d6ffb8" opacity={failed ? 0.1 : 0.28} />
          {/* surface swirl, stirred by the Exorcist */}
          <g transform="translate(500 397) scale(1 .16)">
            <g className={stirring ? "swirl" : "swirl-slow"} style={{ transformBox: "fill-box", transformOrigin: "50% 50%" }}>
              <path d="M0 0C20 -10 36 4 28 24 18 44 -26 44 -40 18 -54 -10 -20 -50 20 -48 62 -46 100 -10 92 30" fill="none" stroke="#e6ffd0" strokeOpacity={failed ? 0.1 : 0.45} strokeWidth="9" strokeLinecap="round" />
            </g>
          </g>
        </g>
        {/* bubbles that rise out of the brew */}
        <g>
          {BUBBLES.map((b, i) => (
            <circle
              key={i}
              cx={b.x}
              cy={b.y}
              r={b.r}
              fill={failed ? "#7a7a4a" : "#b8ff9a"}
              fillOpacity=".55"
              stroke={failed ? "#c0c07a" : "#eaffd8"}
              strokeOpacity=".7"
              strokeWidth="1.2"
              className="bubble"
              style={{ animationDuration: `${(stirring ? b.d * 0.6 : b.d)}s`, animationDelay: `${b.delay}s`, transformBox: "fill-box", transformOrigin: "50% 100%" }}
            />
          ))}
        </g>
      </g>

      {/* ---- Fire under the pot ---- */}
      <g transform="translate(0 0)">
        <rect x="415" y="598" width="170" height="14" rx="6" fill="#1b120c" transform="rotate(-3 500 605)" />
        <rect x="440" y="592" width="130" height="12" rx="5" fill="#2a1b10" transform="rotate(4 500 598)" />
        {FLAMES.map((f, i) => (
          <g
            key={i}
            className="animate-flicker"
            style={{ animationDuration: `${f.d}s`, animationDelay: `${-i * 0.35}s`, transformBox: "fill-box", transformOrigin: "50% 100%" }}
            transform={`translate(${f.x} 606) scale(${f.s * (hot ? 1.1 : 0.85)})`}
          >
            <path d="M0 -74C-22 -46 -26 -24 -12 -6 -6 2 8 2 14 -6 28 -24 22 -50 0 -74Z" fill="url(#flame)" />
            <path d="M0 -40C-8 -26 -8 -16 -2 -8 3 -4 8 -10 6 -20 5 -28 2 -34 0 -40Z" fill="#fff2b0" opacity=".85" />
          </g>
        ))}
      </g>

      {/* ---- Steam, or black smoke when the reading fails ---- */}
      <g fill="none" strokeLinecap="round" opacity={failed ? 0 : 1}>
        {[0, 1, 2].map((i) => (
          <path
            key={i}
            d={`M${470 + i * 30} 376C${450 + i * 30} 340 ${505 + i * 24} 318 ${482 + i * 30} 262`}
            stroke="#a8ffa0"
            strokeOpacity={hot ? 0.38 : 0.2}
            strokeWidth={hot ? 12 : 8}
            className="animate-pulse-slow"
            style={{ animationDelay: `${-i * 0.9}s`, animationDuration: `${3 + i * 0.6}s` }}
          />
        ))}
      </g>
      {failed && (
        <g>
          {[
            { x: 470, d: 0 },
            { x: 520, d: 0.25 },
            { x: 495, d: 0.5 },
            { x: 450, d: 0.75 },
            { x: 545, d: 1 },
          ].map((s, i) => (
            <circle key={i} cx={s.x} cy={370} r="26" fill="#1a1a1a" className="smoke" style={{ animationDelay: `${s.d}s`, transformBox: "fill-box", transformOrigin: "50% 100%" }} />
          ))}
        </g>
      )}

      {/* ---- The Exorcist ---- */}
      <g transform="translate(0 0)">
        <ellipse cx="790" cy="618" rx="95" ry="14" fill="#000" opacity=".5" />
        {/* cassock */}
        <path d="M730 360C715 430 705 520 690 616H890C874 520 866 430 850 360C830 342 750 342 730 360Z" fill="url(#robe)" stroke="#030206" strokeWidth="2" />
        <path d="M770 400 750 616M800 396V616M830 400 846 616" stroke="#000" strokeOpacity=".55" strokeWidth="2.2" fill="none" />
        {/* purple stole with gold trim and cross */}
        <path d="M772 356 756 560 780 566 794 392ZM828 356 844 560 820 566 806 392Z" fill="#5d2a8c" stroke="#d9b24c" strokeWidth="2" />
        <g fill="#e1bf5c">
          <rect x="761" y="470" width="14" height="3.6" />
          <rect x="766" y="464" width="3.6" height="16" />
          <rect x="825" y="470" width="14" height="3.6" />
          <rect x="830" y="464" width="3.6" height="16" />
        </g>
        {/* collar and head */}
        <path d="M776 346h48l-6 16h-36z" fill="#e8e2d2" />
        <ellipse cx="800" cy="318" rx="31" ry="36" fill="#bda58c" />
        <path d="M770 312C770 286 784 278 800 278S830 286 830 312C822 298 812 294 800 294S778 298 770 312Z" fill="#241d1c" />
        <path d="M800 280C820 282 832 296 830 316 826 300 814 292 800 292Z" fill="#6dff5a" opacity={hot ? 0.18 : 0.08} />
        <path d="M776 318C776 330 784 350 800 354 780 346 772 332 776 318Z" fill="#2c2420" opacity=".55" />
        <g fill={failed ? "#b4a58a" : "#0b090e"}>
          <ellipse cx="788" cy="318" rx="3.4" ry="4.4" />
          <ellipse cx="812" cy="318" rx="3.4" ry="4.4" />
        </g>
        <path d="M790 336c6 4 14 4 20 0" stroke="#3a2a22" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M783 306l10 3M817 306l-10 3" stroke="#241d1c" strokeWidth="3" strokeLinecap="round" />
        {/* pectoral crucifix */}
        <path d="M800 372v34M788 384h24" stroke="#e1bf5c" strokeWidth="4" strokeLinecap="round" />
        {/* left arm raised with a book of rites */}
        <path d="M846 372C880 396 884 430 868 452" stroke="#0d0b12" strokeWidth="26" strokeLinecap="round" fill="none" />
        <g transform="translate(850 428) rotate(-12)">
          <rect x="0" y="0" width="36" height="46" rx="3" fill="#3a1218" stroke="#e1bf5c" strokeWidth="1.5" />
          <path d="M18 8v30M10 18h16" stroke="#e1bf5c" strokeWidth="2" />
        </g>
        {/* right arm and the long ladle: swings about the shoulder */}
        <g
          className={stirring ? "stir" : "stir-idle"}
          style={{ transformOrigin: "742px 380px", transformBox: "view-box" }}
        >
          <path d="M744 380C722 400 704 418 682 424" stroke="#0d0b12" strokeWidth="24" strokeLinecap="round" fill="none" />
          <circle cx="680" cy="426" r="10" fill="#bda58c" />
          <path d="M690 424 520 410" stroke="#7a5a36" strokeWidth="7" strokeLinecap="round" />
          <path d="M690 424 520 410" stroke="#a7814f" strokeWidth="2" strokeLinecap="round" transform="translate(0 -2)" />
          <ellipse cx="516" cy="410" rx="13" ry="8" fill="#5b4326" stroke="#2b1f10" strokeWidth="2" />
        </g>
      </g>

      {/* ---- Dim everything outside the light ---- */}
      <rect width="1000" height="640" fill="url(#vignette)" pointerEvents="none" />
    </svg>
  );
}
