/**
 * 3D LUT generation and standard `.cube` file parser for hardware-accelerated WebGL 2 TEXTURE_3D grading.
 * Includes 5 built-in procedural film LUTs plus a runtime store for user-loaded `.cube` files.
 */

export type BuiltinLutId = "none" | "kodak2383" | "fuji3513" | "bleach" | "tealorange" | "vintage70s";
export type LutId = BuiltinLutId | "custom";

export type LutData = {
  id: string;
  title: string;
  size: number;
  /** Packed RGBA8 bytes (size^3 * 4) ordered R fastest, then G, then B (WebGL 2 TEXTURE_3D / .cube native order). */
  data: Uint8Array;
};

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const scurve = (x: number, k: number) => {
  const s = x * x * (3 - 2 * x);
  return mix(x, s, k);
};
const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

type Transform = (r: number, g: number, b: number) => [number, number, number];

const TRANSFORMS: Record<Exclude<BuiltinLutId, "none">, { title: string; fn: Transform }> = {
  kodak2383: {
    title: "Kodak 2383",
    fn: (r, g, b) => {
      // Classic print-film S-curve: cool cyan-teal deep shadows, rich neutral-warm skin mids, golden highlights
      let cr = scurve(r, 0.42);
      let cg = scurve(g, 0.38);
      let cb = scurve(b, 0.35);
      const l = lum(cr, cg, cb);
      const sh = 1 - smooth(0.05, 0.48, l);
      const hi = smooth(0.45, 0.95, l);
      // teal shadows, warm gold highlights
      cr = cr - 0.045 * sh + 0.055 * hi;
      cg = cg + 0.012 * sh + 0.018 * hi;
      cb = cb + 0.065 * sh - 0.055 * hi;
      // gentle film toe lift + highlight compression
      cr = 0.018 + cr * 0.965;
      cg = 0.02 + cg * 0.96;
      cb = 0.026 + cb * 0.95;
      // slight saturation push in mids
      const l2 = lum(cr, cg, cb);
      const sat = 1.12;
      return [l2 + (cr - l2) * sat, l2 + (cg - l2) * sat, l2 + (cb - l2) * sat];
    },
  },
  fuji3513: {
    title: "Fuji 3513DI",
    fn: (r, g, b) => {
      // Lush emerald-cyan shadows, airy pastel greens, soft magenta-tinted skin rolloff
      let cr = scurve(r, 0.32);
      let cg = scurve(g, 0.35);
      let cb = scurve(b, 0.3);
      const l = lum(cr, cg, cb);
      const sh = 1 - smooth(0.05, 0.55, l);
      const hi = smooth(0.5, 0.98, l);
      cr = cr - 0.035 * sh + 0.03 * hi;
      cg = cg + 0.042 * sh + 0.02 * hi;
      cb = cb + 0.045 * sh - 0.015 * hi;
      // cool cyan cast in greens
      const greenness = Math.max(0, cg - Math.max(cr, cb));
      cb += greenness * 0.14;
      cr -= greenness * 0.06;
      return [0.022 + cr * 0.96, 0.026 + cg * 0.96, 0.03 + cb * 0.955];
    },
  },
  bleach: {
    title: "Bleach Bypass",
    fn: (r, g, b) => {
      // Silver-retention look: high contrast, deeply desaturated, metallic highlights, cool steel shadows
      const l = lum(r, g, b);
      let cr = mix(l, r, 0.48);
      let cg = mix(l, g, 0.48);
      let cb = mix(l, b, 0.52);
      cr = scurve(cr, 0.72);
      cg = scurve(cg, 0.72);
      cb = scurve(cb, 0.68);
      const sh = 1 - smooth(0.0, 0.45, l);
      cr -= 0.02 * sh;
      cb += 0.025 * sh;
      return [cr, cg, cb];
    },
  },
  tealorange: {
    title: "Teal & Orange",
    fn: (r, g, b) => {
      const l = lum(r, g, b);
      const sh = 1 - smooth(0.08, 0.52, l);
      const hi = smooth(0.38, 0.9, l);
      let cr = scurve(r, 0.35) - 0.075 * sh + 0.095 * hi;
      let cg = scurve(g, 0.3) + 0.015 * sh + 0.02 * hi;
      let cb = scurve(b, 0.32) + 0.095 * sh - 0.09 * hi;
      const l2 = lum(cr, cg, cb);
      return [l2 + (cr - l2) * 1.16, l2 + (cg - l2) * 1.12, l2 + (cb - l2) * 1.16];
    },
  },
  vintage70s: {
    title: "1970s Warm Print",
    fn: (r, g, b) => {
      // Sun-faded amber highlights, warm olive-brown lifted shadows, gentle vintage rolloff
      let cr = Math.pow(clamp01(r), 0.95);
      let cg = Math.pow(clamp01(g), 1.0);
      let cb = Math.pow(clamp01(b), 1.08);
      const l = lum(cr, cg, cb);
      const sh = 1 - smooth(0.0, 0.55, l);
      const hi = smooth(0.42, 0.95, l);
      cr = 0.055 + cr * 0.89 + 0.05 * hi;
      cg = 0.048 + cg * 0.87 + 0.025 * hi - 0.01 * sh;
      cb = 0.032 + cb * 0.81 - 0.045 * hi;
      const l2 = lum(cr, cg, cb);
      return [l2 + (cr - l2) * 0.88, l2 + (cg - l2) * 0.88, l2 + (cb - l2) * 0.84];
    },
  },
};

const BUILTIN_SIZE = 17;
const builtinCache = new Map<string, LutData>();

const buildProceduralLut = (id: Exclude<BuiltinLutId, "none">): LutData => {
  const hit = builtinCache.get(id);
  if (hit) return hit;
  const { title, fn } = TRANSFORMS[id];
  const n = BUILTIN_SIZE;
  const data = new Uint8Array(n * n * n * 4);
  let ptr = 0;
  const inv = 1 / (n - 1);
  for (let bi = 0; bi < n; bi++) {
    const b = bi * inv;
    for (let gi = 0; gi < n; gi++) {
      const g = gi * inv;
      for (let ri = 0; ri < n; ri++) {
        const r = ri * inv;
        const [or, og, ob] = fn(r, g, b);
        data[ptr++] = Math.round(clamp01(or) * 255);
        data[ptr++] = Math.round(clamp01(og) * 255);
        data[ptr++] = Math.round(clamp01(ob) * 255);
        data[ptr++] = 255;
      }
    }
  }
  const lut: LutData = { id, title, size: n, data };
  builtinCache.set(id, lut);
  return lut;
};

let identityCache: LutData | null = null;
export const identityLut = (): LutData => {
  if (identityCache) return identityCache;
  const data = new Uint8Array(2 * 2 * 2 * 4);
  let ptr = 0;
  for (let b = 0; b < 2; b++) {
    for (let g = 0; g < 2; g++) {
      for (let r = 0; r < 2; r++) {
        data[ptr++] = r * 255;
        data[ptr++] = g * 255;
        data[ptr++] = b * 255;
        data[ptr++] = 255;
      }
    }
  }
  identityCache = { id: "none", title: "Identity", size: 2, data };
  return identityCache;
};

/** Parse an Adobe / DaVinci Resolve standard 3D `.cube` LUT file. */
export const parseCubeLut = (text: string, fallbackName = "Custom LUT"): { lut: LutData } | { error: string } => {
  const lines = text.split(/\r?\n/);
  let size = 0;
  let title = fallbackName.replace(/\.cube$/i, "").trim() || "Custom LUT";
  let domMin: [number, number, number] = [0, 0, 0];
  let domMax: [number, number, number] = [1, 1, 1];
  const values: number[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    if (/^TITLE\b/i.test(line)) {
      const m = line.match(/^TITLE\s+"?([^"]+)"?/i);
      if (m?.[1]?.trim()) title = m[1].trim();
      continue;
    }
    if (/^LUT_3D_SIZE\b/i.test(line)) {
      const parts = line.split(/\s+/);
      size = Number(parts[1]);
      continue;
    }
    if (/^LUT_1D_SIZE\b/i.test(line)) {
      return { error: "1D LUTs are not supported yet; please use a 3D .cube LUT." };
    }
    if (/^DOMAIN_MIN\b/i.test(line)) {
      const p = line.split(/\s+/).slice(1).map(Number);
      if (p.length >= 3 && p.every(Number.isFinite)) domMin = [p[0], p[1], p[2]];
      continue;
    }
    if (/^DOMAIN_MAX\b/i.test(line)) {
      const p = line.split(/\s+/).slice(1).map(Number);
      if (p.length >= 3 && p.every(Number.isFinite)) domMax = [p[0], p[1], p[2]];
      continue;
    }
    const parts = line.split(/\s+/);
    if (parts.length >= 3) {
      const r = Number(parts[0]), g = Number(parts[1]), b = Number(parts[2]);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) values.push(r, g, b);
    }
  }

  if (!Number.isInteger(size) || size < 2 || size > 65) {
    return { error: "Invalid or missing LUT_3D_SIZE (expected an integer between 2 and 65)." };
  }
  const expected = size * size * size;
  if (values.length < expected * 3) {
    return { error: `Expected ${expected} RGB entries for a ${size}³ LUT, got ${Math.floor(values.length / 3)}.` };
  }

  const data = new Uint8Array(expected * 4);
  const spanR = domMax[0] - domMin[0] || 1;
  const spanG = domMax[1] - domMin[1] || 1;
  const spanB = domMax[2] - domMin[2] || 1;
  for (let i = 0; i < expected; i++) {
    const r = (values[i * 3] - domMin[0]) / spanR;
    const g = (values[i * 3 + 1] - domMin[1]) / spanG;
    const b = (values[i * 3 + 2] - domMin[2]) / spanB;
    data[i * 4] = Math.round(clamp01(r) * 255);
    data[i * 4 + 1] = Math.round(clamp01(g) * 255);
    data[i * 4 + 2] = Math.round(clamp01(b) * 255);
    data[i * 4 + 3] = 255;
  }
  return { lut: { id: `custom:${Date.now()}`, title, size, data } };
};

// Runtime store for the currently loaded user `.cube` LUT so both the B19 panel and WebGL engine stay in sync.
let customLut: LutData | null = null;
let customVersion = 0;
const lutListeners = new Set<() => void>();

export const setCustomLut = (lut: LutData | null) => {
  customLut = lut;
  customVersion++;
  for (const fn of lutListeners) fn();
};
export const getCustomLut = () => customLut;
export const customLutVersion = () => customVersion;
export const subscribeCustomLut = (fn: () => void) => {
  lutListeners.add(fn);
  return () => void lutListeners.delete(fn);
};

export const resolveLut = (id: string): LutData | null => {
  if (!id || id === "none") return null;
  if (id === "custom") return customLut;
  if (id in TRANSFORMS) return buildProceduralLut(id as Exclude<BuiltinLutId, "none">);
  return null;
};

export const LUT_CHOICES: readonly [BuiltinLutId | "custom", string][] = [
  ["kodak2383", "Kodak 2383"],
  ["fuji3513", "Fuji 3513DI"],
  ["bleach", "Bleach bypass"],
  ["tealorange", "Teal & orange"],
  ["vintage70s", "1970s warm print"],
  ["custom", "Custom .cube file"],
  ["none", "Off"],
];
