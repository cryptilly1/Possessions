/**
 * Small, imperative effects applied to real elements just before the House changes them:
 * banished things burn, dismissed things blow away, snoozed things fall asleep, resolved things ascend.
 * Every effect resolves its promise when done, so the caller applies the change right after.
 * With reduced motion or Calm, effects resolve at once.
 */
import { cue } from "./audio";
import { handSvg } from "./hand";
import { useHaunt } from "./store";

const SVG_NS = "http://www.w3.org/2000/svg";
let seq = 0;

export function motionAllowed(): boolean {
  if (typeof window === "undefined") return false;
  const s = useHaunt.getState();
  // Automated test browsers get no effects unless the URL asks for the haunting (?haunt=1).
  if (s.level === "calm" || s.automated) return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

/** Particles drawn over the page at an element's position. */
function particles(rect: DOMRect, opts: { count: number; className: string; spread?: "full" | "top" | "right"; rise: [number, number]; drift: number; duration: [number, number]; text?: string }) {
  const layer = document.createElement("div");
  layer.className = "fx-layer";
  layer.setAttribute("aria-hidden", "true");
  document.body.appendChild(layer);
  for (let i = 0; i < opts.count; i++) {
    const p = document.createElement("span");
    p.className = opts.className;
    if (opts.text) p.textContent = opts.text;
    const x = opts.spread === "right" ? rect.right - 30 + Math.random() * 20 : rect.left + Math.random() * rect.width;
    const y = opts.spread === "top" ? rect.top + Math.random() * 12 : rect.top + Math.random() * rect.height;
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    layer.appendChild(p);
    const rise = opts.rise[0] + Math.random() * (opts.rise[1] - opts.rise[0]);
    const dur = opts.duration[0] + Math.random() * (opts.duration[1] - opts.duration[0]);
    p.animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 0 },
        { opacity: 1, offset: 0.12 },
        { transform: `translate(${(Math.random() - 0.5) * opts.drift}px, ${-rise}px) scale(${0.3 + Math.random() * 0.5})`, opacity: 0 },
      ],
      { duration: dur, delay: Math.random() * 380, easing: "cubic-bezier(.2,.6,.3,1)", fill: "both" },
    );
  }
  window.setTimeout(() => layer.remove(), 2600);
}

/**
 * Burn an element away like paper: holes open in a noise pattern, spreading from one corner,
 * with a glowing ember edge, sparks rising and ash falling.
 */
export async function burnAway(el: HTMLElement | null): Promise<void> {
  if (!el || !motionAllowed()) return;
  const id = `fx-burn-${++seq}`;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.setAttribute("aria-hidden", "true");
  svg.style.position = "absolute";
  // The gradient makes the fire start at the lower left and eat its way across.
  const grad = encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' preserveAspectRatio='none'><defs><linearGradient id='g' x1='0' y1='1' x2='1' y2='0'><stop offset='0' stop-color='black'/><stop offset='1' stop-color='white'/></linearGradient></defs><rect width='100' height='100' fill='url(#g)'/></svg>`,
  );
  svg.innerHTML = `
    <filter id="${id}" x="-5%" y="-20%" width="110%" height="140%" color-interpolation-filters="sRGB" primitiveUnits="userSpaceOnUse">
      <feTurbulence type="fractalNoise" baseFrequency="0.028 0.06" numOctaves="3" seed="${seq * 7}" result="noise"/>
      <feImage href="data:image/svg+xml,${grad}" x="0" y="0" width="${el.offsetWidth}" height="${el.offsetHeight}" preserveAspectRatio="none" result="ramp"/>
      <feComposite in="noise" in2="ramp" operator="arithmetic" k1="0" k2="0.55" k3="0.45" k4="0" result="field"/>
      <feColorMatrix in="field" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="fa"/>
      <feComponentTransfer in="fa" result="mask"><feFuncA id="${id}-m" type="linear" slope="16" intercept="0"/></feComponentTransfer>
      <feComponentTransfer in="fa" result="edge"><feFuncA id="${id}-e" type="linear" slope="16" intercept="0.7"/></feComponentTransfer>
      <feComponentTransfer in="fa" result="charline"><feFuncA id="${id}-c" type="linear" slope="16" intercept="-2"/></feComponentTransfer>
      <feComposite in="edge" in2="mask" operator="out" result="band"/>
      <feComposite in="mask" in2="charline" operator="out" result="charband"/>
      <feFlood flood-color="#ff8a24" result="fire"/>
      <feComposite in="fire" in2="band" operator="in" result="flame"/>
      <feGaussianBlur in="flame" stdDeviation="2.2" result="glow"/>
      <feFlood flood-color="#1c0d05" flood-opacity="0.85" result="soot"/>
      <feComposite in="soot" in2="charband" operator="in" result="char"/>
      <feComposite in="SourceGraphic" in2="mask" operator="in" result="left"/>
      <feMerge><feMergeNode in="glow"/><feMergeNode in="left"/><feMergeNode in="char"/><feMergeNode in="flame"/></feMerge>
    </filter>`;
  document.body.appendChild(svg);
  const m = svg.querySelector(`#${id}-m`) as SVGElement;
  const e = svg.querySelector(`#${id}-e`) as SVGElement;
  const c = svg.querySelector(`#${id}-c`) as SVGElement;
  const rect = el.getBoundingClientRect();
  el.style.filter = `url(#${id})`;
  el.style.pointerEvents = "none";
  cue.burn();
  particles(rect, { count: 26, className: "fx-ember", rise: [60, 160], drift: 80, duration: [900, 1600] });
  window.setTimeout(() => particles(rect, { count: 18, className: "fx-ash", rise: [-40, -10], drift: 60, duration: [1100, 1700] }), 500);
  const total = 1350;
  const start = performance.now();
  await new Promise<void>((done) => {
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / total);
      const ease = t * t * (3 - 2 * t);
      const i = -0.5 - ease * 14.5; // from untouched (field >= .1) to gone (field <= .94)
      m.setAttribute("intercept", String(i));
      e.setAttribute("intercept", String(i + 0.75));
      c.setAttribute("intercept", String(i - 2.2));
      if (t < 1) requestAnimationFrame(frame);
      else done();
    };
    requestAnimationFrame(frame);
  });
  el.style.visibility = "hidden";
  svg.remove();
}

/** A gust takes it: the card skews, tears loose and blows off to the right in a puff of dust. */
export async function blowAway(el: HTMLElement | null): Promise<void> {
  if (!el || !motionAllowed()) return;
  const rect = el.getBoundingClientRect();
  cue.gust();
  particles(rect, { count: 22, className: "fx-dust", rise: [-10, 40], drift: 260, duration: [600, 1000] });
  const a = el.animate(
    [
      { transform: "none", opacity: 1, filter: "none" },
      { transform: "skewX(-6deg) translateX(-10px)", offset: 0.18 },
      { transform: "skewX(10deg) translateX(30px) rotate(1deg)", opacity: 0.9, offset: 0.4 },
      { transform: "skewX(14deg) translateX(120%) rotate(5deg)", opacity: 0, filter: "blur(3px)" },
    ],
    { duration: 720, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" },
  );
  await a.finished.catch(() => undefined);
}

/** Snoozed: the card yawns, greys over, and sinks out of sight while the Zs drift up. */
export async function fallAsleep(el: HTMLElement | null): Promise<void> {
  if (!el || !motionAllowed()) return;
  const rect = el.getBoundingClientRect();
  cue.yawn();
  particles(rect, { count: 3, className: "fx-z", spread: "right", rise: [50, 90], drift: 40, duration: [1100, 1300], text: "z" });
  const a = el.animate(
    [
      { transform: "none", opacity: 1, filter: "none" },
      { transform: "scaleY(1.03)", offset: 0.15 },
      { transform: "translateY(4px) scale(0.99)", filter: "grayscale(1) brightness(0.6)", opacity: 0.8, offset: 0.55 },
      { transform: "translateY(26px) scale(0.96)", filter: "grayscale(1) brightness(0.3) blur(2px)", opacity: 0 },
    ],
    { duration: 1000, easing: "ease-in", fill: "forwards" },
  );
  await a.finished.catch(() => undefined);
}

/** Resolved: laid to rest. A green spirit flame rises out of it and it fades upward. */
export async function ascend(el: HTMLElement | null): Promise<void> {
  if (!el || !motionAllowed()) return;
  const rect = el.getBoundingClientRect();
  cue.rest();
  particles(rect, { count: 30, className: "fx-wisp", spread: "top", rise: [80, 200], drift: 50, duration: [900, 1500] });
  const a = el.animate(
    [
      { transform: "none", opacity: 1, boxShadow: "0 0 0 0 transparent", filter: "none" },
      { boxShadow: "0 0 40px 6px color-mix(in oklch, var(--ecto) 60%, transparent)", offset: 0.3 },
      { transform: "translateY(-14px)", opacity: 0, filter: "blur(4px) brightness(1.6)", boxShadow: "0 0 60px 10px transparent" },
    ],
    { duration: 950, easing: "ease-out", fill: "forwards" },
  );
  await a.finished.catch(() => undefined);
}

/**
 * Taken under: the card shudders, a pale hand closes over its lower edge, and it is pulled down into the
 * floor as if the page were earth. Dirt kicks up where it goes.
 */
export async function dragUnder(el: HTMLElement | null): Promise<void> {
  if (!el || !motionAllowed()) return;
  const rect = el.getBoundingClientRect();
  cue.claw();
  const hand = document.createElement("div");
  hand.className = "fx-grip";
  hand.setAttribute("aria-hidden", "true");
  hand.innerHTML = handSvg();
  hand.style.left = `${rect.left + rect.width * 0.18}px`;
  hand.style.top = `${rect.bottom - 34}px`;
  document.body.appendChild(hand);
  const shudder = el.animate(
    [{ transform: "none" }, { transform: "translateX(-3px)" }, { transform: "translateX(3px)" }, { transform: "translateX(-2px)" }, { transform: "none" }],
    { duration: 320, iterations: 2 },
  );
  await shudder.finished.catch(() => undefined);
  particles(new DOMRect(rect.left, rect.bottom - 6, rect.width, 6), { count: 28, className: "fx-dirt", spread: "top", rise: [10, 50], drift: 90, duration: [500, 900] });
  const sink = el.animate(
    [
      { transform: "translateY(0)", clipPath: "inset(0 0 0 0)" },
      { transform: "translateY(18%)", clipPath: "inset(0 0 18% 0)", offset: 0.3 },
      { transform: "translateY(100%)", clipPath: "inset(0 0 100% 0)" },
    ],
    { duration: 820, easing: "cubic-bezier(.6,0,.9,.6)", fill: "forwards" },
  );
  hand.animate([{ transform: "translateY(0)" }, { transform: `translateY(${rect.height}px)`, opacity: 0.4 }], { duration: 820, delay: 120, easing: "cubic-bezier(.6,0,.9,.6)", fill: "forwards" });
  await sink.finished.catch(() => undefined);
  hand.remove();
  el.style.visibility = "hidden";
}

/** Run an effect on the closest matching ancestor of the clicked element, then the change. */
export async function withEffect(
  from: Element | null,
  selector: string,
  effect: (el: HTMLElement | null) => Promise<void>,
  change: () => unknown,
): Promise<void> {
  const target = (from?.closest(selector) as HTMLElement | null) ?? null;
  await effect(target);
  await change();
  // If the element survives the change (e.g. the change failed), bring it back.
  if (target && target.isConnected) {
    target.style.filter = "";
    target.style.visibility = "";
    target.style.pointerEvents = "";
    target.getAnimations().forEach((a) => a.cancel());
  }
  await sleep(0);
}
