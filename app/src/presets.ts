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
  createdAt: number;
  updatedAt: number;
};

export type PresetBundle = {
  app: "vhs.productions";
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
  const createdAt = typeof raw.createdAt === "number" && Number.isFinite(raw.createdAt) ? raw.createdAt : now;
  const updatedAt = typeof raw.updatedAt === "number" && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;
  const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : makePresetId(now);
  return { id, name, ids, params, createdAt, updatedAt };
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
  input: { id?: string; name: string; ids: readonly string[]; params: Record<string, Params> },
): { presets: SavedPreset[]; saved: SavedPreset; replaced: boolean } | null => {
  const { ids } = S.arrange(cat, input.ids);
  if (!ids.length) return null;
  const now = Date.now();
  const name = normalizePresetName(input.name) || defaultPresetName(ids);
  const params = snapshotParams(cat, ids, input.params);

  const byIdIndex = input.id ? list.findIndex((p) => p.id === input.id) : -1;
  const byNameIndex = byIdIndex >= 0 ? byIdIndex : list.findIndex((p) => p.name.toLowerCase() === name.toLowerCase());

  if (byNameIndex >= 0) {
    const prev = list[byNameIndex];
    const saved: SavedPreset = { ...prev, name, ids, params, updatedAt: now };
    const presets = list.map((p, i) => (i === byNameIndex ? saved : p));
    return { presets, saved, replaced: true };
  }

  const saved: SavedPreset = { id: makePresetId(now), name, ids, params, createdAt: now, updatedAt: now };
  return { presets: [saved, ...list], saved, replaced: false };
};

export const deletePreset = (list: readonly SavedPreset[], id: string): SavedPreset[] => list.filter((p) => p.id !== id);

export const resolvePreset = (cat: S.Catalog, preset: SavedPreset): { ids: string[]; params: Record<string, Params>; whys: S.Why[] } => {
  const { ids, whys } = S.arrange(cat, preset.ids);
  const params = snapshotParams(cat, ids, preset.params);
  return { ids, params, whys };
};

/** Whether the current screen stack and every parameter of its layers match this preset. */
export const matchesPreset = (cat: S.Catalog, preset: SavedPreset, ids: readonly string[], params: Record<string, Params>): boolean => {
  if (preset.ids.length !== ids.length) return false;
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
    app: "vhs.productions",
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
  return `vhs-presets-${y}-${m}-${d}.json`;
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
