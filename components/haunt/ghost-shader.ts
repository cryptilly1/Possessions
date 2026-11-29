/**
 * A raymarched apparition: a gaunt face with sunken sockets and a mouth stretched open, lit from below.
 * Signed distance fields give it real depth and shadow, which is what keeps it from reading as a cartoon.
 */
export const GHOST_VERT = `
attribute vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`;

export const GHOST_FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uDist;   // camera distance: far is invisible in the dark, near fills the screen
uniform float uMouth;  // 0 closed-ish, 1 screaming
uniform vec2 uShake;
uniform float uFade;   // 0 visible, 1 black

float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
float sdEll(vec3 p, vec3 r) { float k0 = length(p / r); float k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / k1; }
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }

float head(vec3 p) {
  // A twitch: the head jerks a few degrees, never smoothly.
  float tw = 0.10 * sin(uTime * 11.0) * step(0.6, fract(uTime * 1.7));
  p.xy = mat2(cos(tw), -sin(tw), sin(tw), cos(tw)) * p.xy;
  vec3 q = p; q.x = abs(q.x);
  float d = sdEll(p - vec3(0.0, 0.22, 0.0), vec3(0.70, 0.90, 0.80));
  d = smin(d, sdEll(p - vec3(0.0, -0.52, 0.12), vec3(0.42, 0.66, 0.54)), 0.30);
  d = smin(d, sdEll(q - vec3(0.34, -0.10, 0.44), vec3(0.18, 0.14, 0.18)), 0.10);
  d = smin(d, sdEll(p - vec3(0.0, 0.30, 0.50), vec3(0.50, 0.24, 0.30)), 0.18); // brow ridge
  d = smax(d, -sdEll(q - vec3(0.40, -0.42, 0.52), vec3(0.15, 0.24, 0.15)), 0.12); // hollow cheeks
  d = smax(d, -sdEll(q - vec3(0.24, 0.06, 0.60), vec3(0.16, 0.15, 0.34)), 0.05);  // eye sockets, deep
  d = smax(d, -sdEll(p - vec3(0.0, -0.20, 0.80), vec3(0.06, 0.11, 0.12)), 0.04);  // nose cavity
  d = smax(d, -sdEll(p - vec3(0.0, -0.70, 0.58), vec3(0.13 + 0.05 * uMouth, 0.14 + 0.30 * uMouth, 0.26)), 0.05); // mouth
  return d;
}

float map(vec3 p) {
  float d = head(p);
  // Skin detail only near the surface, so empty space stays cheap.
  if (d < 0.12) d += (fbm(p * 7.0 + vec3(0.0, uTime * 0.3, 0.0)) - 0.5) * 0.04;
  return d;
}

vec3 normalAt(vec3 p) {
  vec2 e = vec2(0.003, 0.0);
  return normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx)));
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 ro = vec3(uShake, uDist);
  vec3 rd = normalize(vec3(uv * 0.95, -1.5));

  float t = 0.0; float hit = -1.0;
  for (int i = 0; i < 90; i++) {
    vec3 p = ro + rd * t;
    float d = map(p);
    if (d < 0.0015) { hit = t; break; }
    t += d * 0.85;
    if (t > 20.0) break;
  }

  // Background: drifting smoke in near darkness.
  float smoke = fbm(vec3(uv * 2.6, uTime * 0.35));
  vec3 col = vec3(0.05, 0.06, 0.07) * smoke * smoke;

  if (hit > 0.0) {
    vec3 p = ro + rd * hit;
    vec3 n = normalAt(p);
    vec3 L = normalize(vec3(0.25, -0.75, 0.75));           // uplight, the horror key light
    float diff = max(dot(n, L), 0.0);
    float back = pow(max(dot(n, normalize(vec3(-0.5, 0.6, -0.3))), 0.0), 2.0) * 0.25;
    float ao = clamp(head(p + n * 0.09) / 0.09, 0.0, 1.0) * clamp(head(p + n * 0.22) / 0.22, 0.0, 1.0);
    ao = ao * ao;
    // Hollows stay black: anything recessed behind the face plane loses the light.
    float recess = smoothstep(0.62, 0.42, p.z) * smoothstep(0.40, 0.30, abs(p.x)) * smoothstep(-1.0, -0.9, p.y) * smoothstep(0.3, 0.2, p.y);
    ao *= 1.0 - 0.85 * recess;
    float rim = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
    float mottle = fbm(p * 3.2);
    vec3 skin = mix(vec3(0.46, 0.50, 0.44), vec3(0.86, 0.86, 0.80), mottle);
    skin = mix(skin, vec3(0.25, 0.16, 0.15), smoothstep(0.55, 0.85, fbm(p * 5.0 + 3.0)) * 0.6); // bruising
    col = skin * (0.03 + 1.25 * diff + back) * ao + rim * vec3(0.45, 0.55, 0.65) * 0.55 * ao;
    col *= exp(-0.11 * hit * hit * 0.08);
  }

  // Pinpoints deep in the sockets.
  for (int k = 0; k < 2; k++) {
    vec3 e = vec3(k == 0 ? -0.24 : 0.24, 0.05, 0.42);
    float dd = length(cross(rd, e - ro));
    float depth = clamp(1.0 - (ro.z - e.z) / 8.0, 0.0, 1.0);
    col += vec3(1.0, 0.92, 0.85) * 0.00012 / (dd * dd + 0.00006) * depth;
  }

  // Fog swallows the face when it is far away.
  col *= smoothstep(12.0, 5.0, uDist);
  // Vignette, grain and a cold, desaturated grade.
  col *= 1.0 - 0.55 * dot(uv, uv);
  float g = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(g), col, 0.55) * vec3(0.92, 0.98, 1.04);
  col += (hash(vec3(gl_FragCoord.xy, floor(uTime * 24.0))) - 0.5) * 0.07;
  col = pow(max(col, 0.0), vec3(0.85));
  col *= 1.0 - uFade;
  gl_FragColor = vec4(col, 1.0);
}
`;
