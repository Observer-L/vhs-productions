import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { effectOf, fitFootage, readers, type Catalog, type QualityDef, type Why } from "../stack";
import type { EffectMeta } from "../types";
import { EN_UI } from "./en";
import { JA } from "./ja";
import { KO } from "./ko";
import { LANGS, type Lang, type LocalePack, type UiStrings } from "./types";
import { ZH } from "./zh";

export { LANGS, type Lang, type UiStrings };

const STORAGE_KEY = "vhs-lang";

const PACKS: Record<Exclude<Lang, "en">, LocalePack> = {
  zh: ZH,
  ja: JA,
  ko: KO,
};

const isLang = (v: string | null | undefined): v is Lang => v === "en" || v === "zh" || v === "ja" || v === "ko";

const detectLang = (): Lang => {
  if (typeof window !== "undefined") {
    try {
      const q = new URLSearchParams(window.location.search).get("lang")?.toLowerCase();
      if (isLang(q)) return q;
    } catch {
      /* ignore */
    }
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (isLang(saved)) return saved;
    } catch {
      /* ignore */
    }
    const langs = [...(navigator.languages ?? []), navigator.language].filter(Boolean);
    for (const raw of langs) {
      const l = raw.toLowerCase();
      if (l.startsWith("zh")) return "zh";
      if (l.startsWith("ja")) return "ja";
      if (l.startsWith("ko")) return "ko";
      if (l.startsWith("en")) return "en";
    }
  }
  return "en";
};

export type I18n = {
  lang: Lang;
  setLang: (l: Lang) => void;
  ui: UiStrings;
  groupName: (letter: string, fallback: string) => string;
  filterName: (id: string, fallback: string) => string;
  filterAbout: (id: string, fallback: string) => string;
  filterNote: (id: string, fallback?: string) => string | undefined;
  footageLabel: (id: string, fallback: string) => string;
  paramLabel: (label: string) => string;
  optionLabel: (label: string) => string;
  paramHint: (hint?: string) => string | undefined;
  qualityLabel: (q: QualityDef) => string;
  lengthWords: (seconds: number) => string;
  effectDisplayName: (cat: Catalog, id: string) => string;
  explainWhy: (cat: Catalog, why: Why, ids?: readonly string[]) => string;
  standInWhyText: (cat: Catalog, ids: readonly string[], want: string | null | undefined) => string | null;
  translateRuntime: (msg: string) => string;
};

const makeI18n = (lang: Lang, setLang: (l: Lang) => void): I18n => {
  const pack = lang === "en" ? null : PACKS[lang];
  const ui = pack ? pack.ui : EN_UI;

  const groupName = (letter: string, fallback: string) => pack?.groups[letter] ?? fallback;
  const filterName = (id: string, fallback: string) => pack?.filters[id]?.name ?? fallback;
  const filterAbout = (id: string, fallback: string) => pack?.filters[id]?.about ?? fallback;
  const filterNote = (id: string, fallback?: string) => (fallback ? (pack?.filters[id]?.note ?? fallback) : undefined);
  const footageLabel = (id: string, fallback: string) => (id === "upload" ? ui.yourVideo : (pack?.footage[id] ?? fallback));
  const paramLabel = (label: string) => pack?.paramLabels[label] ?? label;
  const optionLabel = (label: string) => pack?.optionLabels[label] ?? label;
  const paramHint = (hint?: string) => (hint ? (pack?.paramHints[hint] ?? hint) : undefined);
  const qualityLabel = (q: QualityDef) => `${ui.qualityNames[q.id] ?? q.name} · ${q.width} × ${q.height}`;

  const lengthWords = (s: number) => {
    const m = Math.floor(s / 60),
      r = Math.round(s - m * 60);
    return m && r ? ui.durationMinSec(m, r) : m ? ui.durationMin(m) : ui.durationSec(r);
  };

  const effectDisplayName = (cat: Catalog, id: string) => {
    const e = effectOf(cat, id);
    return e ? `${e.id} ${filterName(e.id, e.name)}` : id;
  };

  const subjectOf = (e: EffectMeta | undefined) => (e && !e.footageKinds.length ? ui.subjectOwn : ui.subjectFootage);

  const explainWhy = (cat: Catalog, why: Why, ids: readonly string[] = []): string => {
    const e = effectOf(cat, why.id);
    const of = (renderer: EffectMeta["renderer"]) => ids.filter((id) => id !== why.id && cat.byId.get(id)?.renderer === renderer);
    switch (why.code) {
      case "after-shaders": {
        const before = of("engine");
        return before.length ? ui.whyAfterShaders(before, why.id) : ui.whyAfterShadersGeneric(why.id);
      }
      case "before-filters": {
        const after = of("reel");
        return after.length ? ui.whyBeforeFilters(why.id, after) : ui.whyBeforeFiltersGeneric(why.id);
      }
      case "after-first":
        return ui.whyAfterFirst(effectDisplayName(cat, why.first), subjectOf(effectOf(cat, why.first)), why.id);
      case "to-start":
        return ui.whyToStart(effectDisplayName(cat, why.id), subjectOf(e));
      case "first-refused":
        return ui.whyFirstRefused(effectDisplayName(cat, why.id), subjectOf(e));
      case "shader-refused":
        return ui.whyShaderRefused(effectDisplayName(cat, why.first), subjectOf(effectOf(cat, why.first)), why.id);
      case "unknown":
        return ui.whyUnknown(why.id);
    }
  };

  const standInWhyText = (cat: Catalog, ids: readonly string[], want: string | null | undefined): string | null => {
    const f = want ? cat.footageById.get(want) : undefined;
    if (!f || fitFootage(cat, ids, f.id) === f.id) return null;
    const isUpload = f.kind === "upload";
    const rs = readers(cat, ids);
    if (!rs[0].footageKinds.length) return ui.standInOwn(effectDisplayName(cat, rs[0].id), isUpload);
    const r = rs.find((x) => (isUpload ? !x.footageKinds.length : !x.footageKinds.includes(f.kind as "reel" | "clip"))) ?? rs[0];
    return ui.standInCannot(effectDisplayName(cat, r.id), isUpload);
  };

  const translateRuntime = (raw: string): string => {
    if (lang === "en" || !raw) return raw;
    const rt = ui.runtime;
    if (raw.includes("did not let the video play")) return rt.autoplayBlocked;
    const safariMatch = /^(.+?) can be rendered to a file in Chrome, Edge or Firefox, not yet in Safari\.$/.exec(raw);
    if (safariMatch) return rt.safariExport(safariMatch[1]);
    if (raw.includes("opened over https")) return rt.needsHttps;
    if (raw.includes("no WebCodecs video encoder")) return rt.noWebCodecsEncoder;
    if (raw.includes("no WebCodecs video decoder")) return rt.noWebCodecsDecoder;
    if (raw.includes("browser is too old to make video files")) return rt.browserTooOld;
    if (raw.includes("no canvas to draw the file's frames")) return rt.noCanvas;
    if (raw.includes("it is HEVC (H.265)")) return rt.hevcDecode;
    if (raw.includes("is ProRes, which browsers cannot decode")) return rt.proresDecode;
    if (raw.includes("needs WebGL 2") || raw.includes("no WebGL 2")) return rt.noWebGL2;
    if (raw.includes("WebGL context") && raw.includes("lost")) return rt.contextLost;
    if (raw.includes("EXT_color_buffer_float") || raw.includes("float buffer")) return rt.noFloatBuffers;
    return raw;
  };

  return {
    lang,
    setLang,
    ui,
    groupName,
    filterName,
    filterAbout,
    filterNote,
    footageLabel,
    paramLabel,
    optionLabel,
    paramHint,
    qualityLabel,
    lengthWords,
    effectDisplayName,
    explainWhy,
    standInWhyText,
    translateRuntime,
  };
};

const I18nContext = createContext<I18n>(makeI18n("en", () => undefined));

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Lang>(detectLang);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(() => makeI18n(lang, setLang), [lang, setLang]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang;
      document.title = value.ui.pageTitle;
    }
  }, [lang, value.ui.pageTitle]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export const useI18n = () => useContext(I18nContext);
