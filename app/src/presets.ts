import * as S from "./stack";
import type { Params } from "./types";

/**
 * Custom user presets: saved locally in localStorage and portable via JSON import/export.
 * Pure apart from the thin localStorage wrappers so every rule is validated against the catalog.
 */

export const PRESETS_STORAGE_KEY = "vhs-presets-v1";
const MAX_NAME_LENGTH = 48;

export type SavedPreset = {
  id: string;
  name: string;
  ids: string[];
  params: Record<string, Params>;
  disabled?: string[];
  createdAt: number;
  updatedAt: number;
};

export type CuratedPreset = {
  id: string;
  names: Record<"zh" | "en" | "ja" | "ko", string>;
  notes: Record<"zh" | "en" | "ja" | "ko", string>;
  ids: string[];
  params: Record<string, Params>;
};

export const CURATED_PRESETS: readonly CuratedPreset[] = [
  {
    id: "curated-home-vhs-94",
    names: { zh: "1994 家用 VHS", en: "1994 Home VHS", ja: "1994 ホームVHS", ko: "1994 홈 VHS" },
    notes: {
      zh: "磨损磁带 + 轻黑柔红晕 + 4:3 手持微抖",
      en: "Worn tape · soft halation · 4:3 handheld",
      ja: "摩耗テープ・柔光ハレーション・4:3手持ち",
      ko: "낡은 테이프 · 소프트 할레이션 · 4:3 핸드헬드",
    },
    ids: ["A13", "C12", "C13"],
    params: {
      A13: { tape: 0.72, track: 0.25, step: 2, view: "fill" },
      C12: { mist: 0.5, radius: 32, halation: 0.35, haze: 0.04, softness: 0.5 },
      C13: { bars: "1.33", handheld: 0.4, speed: 0.9, roll: 0.3 },
    },
  },
  {
    id: "curated-kodak-halation",
    names: { zh: "柯达 2383 黑柔红晕", en: "Kodak 2383 Halation", ja: "コダック2383赤ハレーション", ko: "코닥 2383 할레이션" },
    notes: {
      zh: "35mm 电影胶片 LUT + 黑柔红光晕 + 胶片划痕",
      en: "Kodak 2383 LUT · Pro-Mist halation · film print",
      ja: "2383 LUT・ブラックミスト赤暈・フィルム粒子",
      ko: "2383 LUT · 블랙 미스트 할레이션 · 필름 그레인",
    },
    ids: ["B19", "C12", "C08"],
    params: {
      B19: { lut: "kodak2383", strength: 0.9 },
      C12: { mist: 0.75, radius: 44, halation: 0.85, haze: 0.05, softness: 0.6 },
      C08: { grain: 0.75, dust: 0.45, sheet: 0.35, vignette: 0.45, flicker: 0.25 },
    },
  },
  {
    id: "curated-cyber-crt",
    names: { zh: "赛博霓虹 CRT 显像管", en: "Cyber Neon CRT", ja: "サイバーネオンCRT", ko: "사이버 네온 CRT" },
    notes: {
      zh: "条状荫罩 + 青橙 LUT + 高光黑柔 + 广角暗角",
      en: "Aperture grille · Teal & Orange · neon bloom",
      ja: "アパーチャーグリル・青橙LUT・ネオン発光",
      ko: "애퍼처 그릴 · 틸&오렌지 · 네온 블룸",
    },
    ids: ["E02", "B19", "C12", "C03"],
    params: {
      E02: { closer: 0, scale: 2.2, depth: 1.35 },
      B19: { lut: "tealorange", strength: 0.85 },
      C12: { mist: 0.95, radius: 52, halation: 0.7, haze: 0.03, softness: 0.3 },
      C03: { distort: 0.16, ca: 0.025, vignette: 1.25, grain: 0.08 },
    },
  },
  {
    id: "curated-wkw-neon",
    names: { zh: "王家卫港风霓虹", en: "Hong Kong Neon 1995", ja: "香港ネオン1995", ko: "홍콩 네온 1995" },
    notes: {
      zh: "富士翠绿暗部 + 强红光晕 + 2.39 宽银幕手持",
      en: "Fuji 3513 emerald shadows · deep halation · 2.39",
      ja: "富士3513緑陰影・強赤ハレーション・2.39シネスコ",
      ko: "후지 3513 에메랄드 섀도 · 강한 할레이션 · 2.39",
    },
    ids: ["B18", "B19", "C12", "C13"],
    params: {
      B18: { exposure: -0.1, contrast: 0.18, highlights: -0.1, shadows: 0.1, warmth: 0.12, tint: -0.16, sat: 1.18, fade: 0.04 },
      B19: { lut: "fuji3513", strength: 0.88 },
      C12: { mist: 0.9, radius: 56, halation: 1.1, haze: 0.07, softness: 1.0 },
      C13: { bars: "2.39", handheld: 0.65, speed: 0.8, roll: 0.55 },
    },
  },
  {
    id: "curated-iwai-dream",
    names: { zh: "岩井俊二逆光柔雾", en: "Backlit Dream Mist", ja: "逆光ソフトミスト", ko: "역광 드림 미스트" },
    notes: {
      zh: "通透微过曝 + 强黑柔柔焦 + 轻冷调雾感",
      en: "Airy overexposure · heavy Pro-Mist · cool haze",
      ja: "透き通るハイキー・強ミスト柔焦・淡青ヘイズ",
      ko: "맑은 하이키 · 강한 프로미스트 · 쿨 헤이즈",
    },
    ids: ["B18", "C12", "C03"],
    params: {
      B18: { exposure: 0.35, contrast: -0.22, highlights: 0.25, shadows: 0.28, warmth: -0.18, tint: -0.05, sat: 0.88, fade: 0.09 },
      C12: { mist: 1.35, radius: 68, halation: 0.22, haze: 0.12, softness: 1.6 },
      C03: { distort: 0.04, ca: 0.012, vignette: 0.55, grain: 0.06 },
    },
  },
  {
    id: "curated-y2k-dv",
    names: { zh: "千禧 DV 纪实手持", en: "Y2K Camcorder DV", ja: "2000年代DV手持ち", ko: "Y2K 캠코더 DV" },
    notes: {
      zh: "带宽涂抹 + 细雪花 + 4:3 手持纪实感",
      en: "Signal smear · fine snow · 4:3 handheld camcorder",
      ja: "帯域にじみ・細スノー・4:3手持ち記録映像",
      ko: "대역폭 번짐 · 잔설 노이즈 · 4:3 캠코더",
    },
    ids: ["A01", "A08", "B18", "C13"],
    params: {
      A01: { soft: 2.8 },
      A08: { snow: 0.18 },
      B18: { exposure: 0.05, contrast: 0.12, highlights: 0.1, shadows: -0.08, warmth: -0.12, tint: 0.04, sat: 0.92, fade: 0.03 },
      C13: { bars: "1.33", handheld: 0.75, speed: 1.25, roll: 0.65 },
    },
  },
  {
    id: "curated-glitch-art",
    names: { zh: "失真故障信号", en: "Signal Glitch Lab", ja: "グリッチ信号破壊", ko: "시그널 글리치 랩" },
    notes: {
      zh: "数字切片故障 + 色度滞后 + 深扫描线 + 横带撕裂",
      en: "Digital glitch · colour lag · deep scanlines · tear",
      ja: "デジタルグリッチ・色遅延・深走査線・帯裂け",
      ko: "디지털 글리치 · 크로마 지연 · 깊은 주사선 · 찢김",
    },
    ids: ["A16", "A02", "E04", "C06"],
    params: {
      A16: { glitch: 0.48, step: 2 },
      A02: { chroma: 8.5 },
      E04: { closer: 0, scale: 2.4, depth: 1.6 },
      C06: { amount: 24, bands: 7, rhythm: "hits" },
    },
  },
  {
    id: "curated-bleach-cinema",
    names: { zh: "银留漂白电影黑白", en: "Bleach Bypass Scope", ja: "銀残しシネスコ", ko: "블리치 바이패스 시네마" },
    notes: {
      zh: "高反差冷调漂白 LUT + 2.39 电影宽幅 + 银盐颗粒",
      en: "Bleach Bypass LUT · 2.39 Scope · gritty film grain",
      ja: "ブリーチバイパス・2.39遮幅・硬調フィルム粒子",
      ko: "블리치 바이패스 · 2.39 스코프 · 거친 필름 입자",
    },
    ids: ["B18", "B19", "C13", "C08"],
    params: {
      B18: { exposure: 0, contrast: 0.24, highlights: 0.12, shadows: -0.18, warmth: -0.1, tint: 0, sat: 0.72, fade: 0.02 },
      B19: { lut: "bleach", strength: 0.92 },
      C13: { bars: "2.39", handheld: 0.25, speed: 0.7, roll: 0.2 },
      C08: { grain: 1.15, dust: 0.65, sheet: 0.4, vignette: 0.6, flicker: 0.3 },
    },
  },
  {
    id: "curated-70s-warm",
    names: { zh: "1970s 暖阳漏光胶片", en: "1970s Warm Sun Print", ja: "1970年代サンフェード", ko: "1970년대 웜 선 필름" },
    notes: {
      zh: "70年代琥珀褪色 LUT + 柔和红晕 + 胶片漏光",
      en: "1970s Warm LUT · soft halation · daylight light leak",
      ja: "70年代暖色LUT・柔ハレーション・ライトリーク",
      ko: "70년대 웜 LUT · 소프트 할레이션 · 빛샘 효과",
    },
    ids: ["B19", "C12", "C03", "C10"],
    params: {
      B19: { lut: "vintage70s", strength: 0.9 },
      C12: { mist: 0.65, radius: 46, halation: 0.5, haze: 0.07, softness: 0.7 },
      C03: { distort: 0.08, ca: 0.015, vignette: 0.95, grain: 0.12 },
      C10: { amount: 0.55, rhythm: "flash" },
    },
  },
  {
    id: "curated-cctv-wall",
    names: { zh: "监控室复古显像墙", en: "CCTV Monitor Wall", ja: "監視モニターウォール", ko: "CCTV 모니터 월" },
    notes: {
      zh: "16 格监控电视墙 + 信号雪花 + VHS 磁带",
      en: "16 security monitors · snow · worn VHS feed",
      ja: "16画面監視ウォール・スノー・VHSフィード",
      ko: "16분할 보안 모니터 · 스노우 · VHS 피드",
    },
    ids: ["E07", "A08", "A13", "B18"],
    params: {
      E07: { place: "wall", across: false },
      A08: { snow: 0.22 },
      A13: { tape: 0.55, track: 0.2, step: 2, view: "fill" },
      B18: { exposure: 0.05, contrast: 0.2, highlights: 0, shadows: -0.1, warmth: -0.22, tint: -0.12, sat: 0.78, fade: 0.03 },
    },
  },
];

export type PresetBundle = {
  app: "vhs-studio" | "vhs.productions";
  version: 1;
  exportedAt: string;
  presets: SavedPreset[];
};

export const normalizePresetName = (raw: string): string => raw.trim().replace(/\s+/g, " ").slice(0, MAX_NAME_LENGTH);

export const defaultPresetName = (ids: readonly string[]): string => {
  if (!ids.length) return "VHS";
  const head = ids.slice(0, 3).join(" + ");
  return ids.length > 3 ? `${head} +${ids.length - 3}` : head;
};

const makePresetId = (now: number) => `p-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** Snapshot sanitized settings only for the effects present in `ids`. */
export const snapshotParams = (cat: S.Catalog, ids: readonly string[], params: Record<string, Params> | undefined): Record<string, Params> => {
  const out: Record<string, Params> = {};
  for (const id of ids) {
    const e = cat.byId.get(id);
    if (!e) continue;
    const raw = params?.[id] ?? params?.[e.id];
    out[e.id] = S.settingsOf(e, raw && typeof raw === "object" ? raw : undefined);
  }
  return out;
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const parseParamsRecord = (raw: unknown): Record<string, Params> => {
  if (!isRecord(raw)) return {};
  const out: Record<string, Params> = {};
  for (const [k, val] of Object.entries(raw)) {
    if (!isRecord(val)) continue;
    const cleaned: Params = {};
    for (const [pk, pv] of Object.entries(val)) {
      if (typeof pv === "number" || typeof pv === "string" || typeof pv === "boolean") cleaned[pk] = pv;
    }
    out[k] = cleaned;
  }
  return out;
};

const sanitizePreset = (cat: S.Catalog, raw: unknown, now: number): SavedPreset | null => {
  if (!isRecord(raw)) return null;
  const rawIds = Array.isArray(raw.ids) ? raw.ids.filter((x): x is string => typeof x === "string") : [];
  const { ids } = S.arrange(cat, rawIds);
  if (!ids.length) return null;
  const name = normalizePresetName(typeof raw.name === "string" ? raw.name : "") || defaultPresetName(ids);
  const rawParams = parseParamsRecord(raw.params);
  // allow case-insensitive effect keys inside imported params
  const byCanonical: Record<string, Params> = {};
  for (const [k, v] of Object.entries(rawParams)) {
    const e = S.effectOf(cat, k);
    if (e) byCanonical[e.id] = v;
  }
  const params = snapshotParams(cat, ids, byCanonical);
  const idSet = new Set(ids);
  const disabled = Array.isArray(raw.disabled)
    ? [...new Set(raw.disabled.filter((x): x is string => typeof x === "string").map((x) => S.effectOf(cat, x)?.id).filter((x): x is string => Boolean(x && idSet.has(x))))]
    : undefined;
  const createdAt = typeof raw.createdAt === "number" && Number.isFinite(raw.createdAt) ? raw.createdAt : now;
  const updatedAt = typeof raw.updatedAt === "number" && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;
  const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : makePresetId(now);
  return { id, name, ids, params, ...(disabled?.length ? { disabled } : {}), createdAt, updatedAt };
};

export const loadPresets = (cat: S.Catalog): SavedPreset[] => {
  try {
    const raw = window.localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    const arr = Array.isArray(parsed) ? parsed : isRecord(parsed) && Array.isArray(parsed.presets) ? parsed.presets : [];
    const now = Date.now();
    const seen = new Set<string>();
    const out: SavedPreset[] = [];
    for (const item of arr) {
      const clean = sanitizePreset(cat, item, now);
      if (!clean || seen.has(clean.id)) continue;
      seen.add(clean.id);
      out.push(clean);
    }
    return out;
  } catch {
    return [];
  }
};

export const savePresetsStorage = (presets: readonly SavedPreset[]): boolean => {
  try {
    window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets));
    return true;
  } catch {
    return false;
  }
};

export const findPresetByName = (list: readonly SavedPreset[], rawName: string): SavedPreset | undefined => {
  const key = normalizePresetName(rawName).toLowerCase();
  if (!key) return undefined;
  return list.find((p) => p.name.toLowerCase() === key);
};

export const upsertPreset = (
  cat: S.Catalog,
  list: readonly SavedPreset[],
  input: { id?: string; name: string; ids: readonly string[]; params: Record<string, Params>; disabled?: readonly string[] },
): { presets: SavedPreset[]; saved: SavedPreset; replaced: boolean } | null => {
  const { ids } = S.arrange(cat, input.ids);
  if (!ids.length) return null;
  const now = Date.now();
  const name = normalizePresetName(input.name) || defaultPresetName(ids);
  const params = snapshotParams(cat, ids, input.params);
  const idSet = new Set(ids);
  const disabled = input.disabled?.filter((x) => idSet.has(x));

  const byIdIndex = input.id ? list.findIndex((p) => p.id === input.id) : -1;
  const byNameIndex = byIdIndex >= 0 ? byIdIndex : list.findIndex((p) => p.name.toLowerCase() === name.toLowerCase());

  if (byNameIndex >= 0) {
    const prev = list[byNameIndex];
    const saved: SavedPreset = { ...prev, name, ids, params, ...(disabled?.length ? { disabled: [...disabled] } : { disabled: undefined }), updatedAt: now };
    const presets = list.map((p, i) => (i === byNameIndex ? saved : p));
    return { presets, saved, replaced: true };
  }

  const saved: SavedPreset = { id: makePresetId(now), name, ids, params, ...(disabled?.length ? { disabled: [...disabled] } : {}), createdAt: now, updatedAt: now };
  return { presets: [saved, ...list], saved, replaced: false };
};

export const deletePreset = (list: readonly SavedPreset[], id: string): SavedPreset[] => list.filter((p) => p.id !== id);

export const resolvePreset = (cat: S.Catalog, preset: Pick<SavedPreset, "ids" | "params" | "disabled">): { ids: string[]; params: Record<string, Params>; disabled: string[]; whys: S.Why[] } => {
  const { ids, whys } = S.arrange(cat, preset.ids);
  const params = snapshotParams(cat, ids, preset.params);
  const idSet = new Set(ids);
  const disabled = (preset.disabled ?? []).filter((id) => idSet.has(id));
  return { ids, params, disabled, whys };
};

/** Whether the current screen stack and every parameter of its layers match this preset. */
export const matchesPreset = (cat: S.Catalog, preset: Pick<SavedPreset, "ids" | "params" | "disabled">, ids: readonly string[], params: Record<string, Params>, disabled?: ReadonlySet<string>): boolean => {
  if (preset.ids.length !== ids.length) return false;
  if (disabled) {
    const wantDisabled = new Set(preset.disabled ?? []);
    if (wantDisabled.size !== disabled.size) return false;
    for (const id of wantDisabled) if (!disabled.has(id)) return false;
  }
  for (let i = 0; i < ids.length; i++) {
    if (preset.ids[i] !== ids[i]) return false;
    const e = cat.byId.get(ids[i]);
    if (!e) return false;
    const cur = S.settingsOf(e, params[e.id]);
    const saved = S.settingsOf(e, preset.params[e.id]);
    if (!e.params.every((p) => S.sameValue(p, cur[p.key], saved[p.key]))) return false;
  }
  return true;
};

export const serializePresetsBundle = (presets: readonly SavedPreset[], now = new Date()): string => {
  const bundle: PresetBundle = {
    app: "vhs-studio",
    version: 1,
    exportedAt: now.toISOString(),
    presets: [...presets],
  };
  return JSON.stringify(bundle, null, 2);
};

export const presetsExportFilename = (now = new Date()): string => {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `vhs-studio-presets-${y}-${m}-${d}.json`;
};

export const parsePresetImport = (
  cat: S.Catalog,
  rawText: string,
): { items: SavedPreset[]; skipped: number } | { error: "invalid-json" | "empty" } => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { error: "invalid-json" };
  }

  let candidates: unknown[];
  if (Array.isArray(parsed)) candidates = parsed;
  else if (isRecord(parsed) && Array.isArray(parsed.presets)) candidates = parsed.presets;
  else if (isRecord(parsed) && Array.isArray(parsed.ids)) candidates = [parsed];
  else return { error: "empty" };

  const now = Date.now();
  const items: SavedPreset[] = [];
  let skipped = 0;
  for (const cand of candidates) {
    const clean = sanitizePreset(cat, cand, now);
    if (clean) items.push(clean);
    else skipped++;
  }
  if (!items.length) return { error: "empty" };
  return { items, skipped };
};

export const mergeImportedPresets = (
  existing: readonly SavedPreset[],
  imported: readonly SavedPreset[],
): { presets: SavedPreset[]; added: number; updated: number } => {
  const next = [...existing];
  const prepended: SavedPreset[] = [];
  let added = 0;
  let updated = 0;
  const now = Date.now();

  for (const item of imported) {
    const key = item.name.toLowerCase();
    const idx = next.findIndex((p) => p.id === item.id || p.name.toLowerCase() === key);
    if (idx >= 0) {
      next[idx] = { ...next[idx], name: item.name, ids: item.ids, params: item.params, updatedAt: now };
      updated++;
    } else {
      const dupNew = prepended.findIndex((p) => p.name.toLowerCase() === key);
      if (dupNew >= 0) {
        prepended[dupNew] = { ...prepended[dupNew], ids: item.ids, params: item.params, updatedAt: now };
      } else {
        const collision = next.some((p) => p.id === item.id) || prepended.some((p) => p.id === item.id);
        prepended.push(collision ? { ...item, id: makePresetId(now + added) } : item);
        added++;
      }
    }
  }

  return { presets: [...prepended, ...next], added, updated };
};
