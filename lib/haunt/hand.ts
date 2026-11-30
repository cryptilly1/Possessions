/**
 * One hand for every place a hand appears: reaching over the edge of the screen, or gripping a card to drag
 * it under. Drawn mostly in shadow, as a hand in a dark room is: tapering, knuckled fingers that spread and
 * curl, lit only towards the tips. The palm points left; rotate or mirror it with CSS.
 */
interface Finger {
  y: number;
  angle: number;
  length: number;
  width: number;
  curl: number;
}

const FINGERS: Finger[] = [
  { y: 34, angle: -13, length: 104, width: 10.5, curl: 16 },
  { y: 50, angle: -4, length: 118, width: 11, curl: 20 },
  { y: 66, angle: 4, length: 112, width: 10.5, curl: 18 },
  { y: 81, angle: 12, length: 92, width: 9.5, curl: 14 },
];

function fingerPath(f: Finger, x0: number): string {
  // A finger is a tapered tube along a gently curling spine, with two knuckle swellings.
  const steps = 14;
  const spine: [number, number][] = [];
  const rad = (f.angle * Math.PI) / 180;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const along = u * f.length;
    const bend = Math.pow(u, 2.4) * f.curl;
    spine.push([x0 + along * Math.cos(rad) - bend * Math.sin(rad) * 0.2, f.y + along * Math.sin(rad) + bend]);
  }
  const top: string[] = [];
  const bottom: string[] = [];
  spine.forEach(([x, y], i) => {
    const u = i / steps;
    const knuckle = Math.exp(-Math.pow((u - 0.38) / 0.06, 2)) * 1.6 + Math.exp(-Math.pow((u - 0.68) / 0.05, 2)) * 1.2;
    const w = (f.width * (1 - u * 0.48) + knuckle) / 2;
    const [nx, ny] = i < steps ? [spine[i + 1][1] - y, -(spine[i + 1][0] - x)] : [spine[i][1] - spine[i - 1][1], -(spine[i][0] - spine[i - 1][0])];
    const len = Math.hypot(nx, ny) || 1;
    top.push(`${(x + (nx / len) * w).toFixed(1)} ${(y + (ny / len) * w).toFixed(1)}`);
    bottom.unshift(`${(x - (nx / len) * w).toFixed(1)} ${(y - (ny / len) * w).toFixed(1)}`);
  });
  const tip = spine[steps];
  return `M${top.join(" L")} Q${(tip[0] + 6).toFixed(1)} ${(tip[1] + 2).toFixed(1)} ${bottom[0]} L${bottom.join(" L")} Z`;
}

function nail(f: Finger, x0: number): string {
  const rad = (f.angle * Math.PI) / 180;
  const along = f.length - 5;
  const bend = Math.pow((f.length - 5) / f.length, 2.4) * f.curl;
  const x = x0 + along * Math.cos(rad);
  const y = f.y + along * Math.sin(rad) + bend;
  return `<ellipse cx="${x.toFixed(1)}" cy="${(y - 1).toFixed(1)}" rx="5" ry="3" transform="rotate(${f.angle + 30} ${x.toFixed(1)} ${y.toFixed(1)})" fill="#1c1416" opacity="0.9"/>`;
}

let idSeq = 0;

/** The hand as SVG markup, so it can be used from React or placed straight into the page. */
export function handSvg(): string {
  const id = `hand${++idSeq}`;
  const x0 = 46;
  const fingers = FINGERS.map(
    (f, i) =>
      `<g class="hand-finger hand-finger-${i}" style="transform-origin:${x0}px ${f.y}px"><path d="${fingerPath(f, x0)}" fill="url(#${id}-skin)"/><path d="${fingerPath({ ...f, width: f.width * 0.35, y: f.y - f.width * 0.18 }, x0 + 4)}" fill="url(#${id}-light)" opacity="0.5"/>${nail(f, x0)}</g>`,
  ).join("");
  return `<svg viewBox="0 0 180 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs>
  <linearGradient id="${id}-skin" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#0c0a0e"/>
    <stop offset="0.35" stop-color="#2b2730"/>
    <stop offset="0.75" stop-color="#6a645f"/>
    <stop offset="1" stop-color="#8d857c"/>
  </linearGradient>
  <linearGradient id="${id}-light" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0.3" stop-color="#ffffff" stop-opacity="0"/>
    <stop offset="1" stop-color="#d8d0c4" stop-opacity="0.55"/>
  </linearGradient>
  <filter id="${id}-soft" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="0.9"/></filter>
</defs>
<g filter="url(#${id}-soft)">
  <path d="M-10 24 C14 20 34 22 52 32 C58 50 58 78 52 96 C34 104 12 104 -10 100 Z" fill="url(#${id}-skin)"/>
  <path d="M30 92 C44 98 58 104 72 112 C70 116 62 118 52 114 C42 110 34 104 28 98 Z" fill="url(#${id}-skin)"/>
  ${fingers}
</g>
</svg>`;
}
