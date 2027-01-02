import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
// @ts-expect-error -- @types/react-dom is not installed; createRoot is used as React 19 documents it
import { createRoot } from "react-dom/client";
import { getCustomLut, parseCubeLut, setCustomLut, subscribeCustomLut } from "../../engine/machina/gl/lut";
import { AMBIENCE_IDS, LiveAudioController, looksLikeAudio, probeAudioFile } from "./audio";
import { attachVhsBridge } from "./bridge";
import * as engineSide from "./engine";
import { FOOTAGE, footageById } from "./footage";
import { I18nProvider, LANGS, useI18n, type I18n, type Lang } from "./i18n";
import {
  CURATED_PRESETS,
  defaultPresetName,
  deletePreset,
  loadPresets,
  matchesPreset,
  mergeImportedPresets,
  parsePresetImport,
  presetsExportFilename,
  resolvePreset,
  savePresetsStorage,
  serializePresetsBundle,
  upsertPreset,
  type CuratedPreset,
  type SavedPreset,
} from "./presets";
import * as reelSide from "./reel";
import { Cassette } from "./shell/cassette";
import { BarButton, cls, Dropdown, ParamRow, Slider, Switch, keyboardFocus } from "./shell/controls";
import { ExportPanel, ExportRunning, lengthOf as footageLengthOf, useExport } from "./shell/exporter";
import { FootagePicker } from "./shell/footage";
import { EffectList } from "./shell/list";
import { loadExport, PHONE, TOUCH, useMedia } from "./shell/media";
import { LayersPanel, ROW_TYPE, type Drag } from "./shell/layers";
import { PresetsPanel } from "./shell/presets";
import { Stage, type ViewMode } from "./shell/stage";
import { DropOverlay, useUpload, type Said } from "./shell/upload";
import * as S from "./stack";
import { EXPORT_MAX_SECONDS, EXPORT_SIZES, FPS_OUT, GROUPS, type AmbienceId, type CompareState, type EffectMeta, type ExportAudioMix, type ExportProgress, type FootageDef, type Layer, type MusicTrack, type Params, type Side, type StageController } from "./types";
import "./style.css";

/**
 * The shell of the filters tool: an editor. A top bar on the bare ground (the name, Quality, Upload
 * video, Export); at the left the layers (the stack of applied filters, with Reset and Clear) above
 * the library of filters, and under it one line saying who made the site; in the middle only the picture, the whole cell, filling it or fitted inside
 * it, with Play/Pause and the fit/fill button on it; at the right the footage (the visitor's video and
 * the site's own, as thumbnails) and the settings of the selected layer, or, while it is open, the
 * export. On a phone: one column, the picture kept in view at the top in its own shape, and three
 * tabs under it (footage, filters with the layers above them, settings). It knows the two sides only by the contract
 * (types.ts); the logic that is not drawing (the rules of a stack, the footage it allows, the
 * address) is in stack.ts.
 *
 * The address of what is on screen is the hash (stack.ts, writeAddress): `#A13`,
 * `#A13?track=0.6&footage=chase`, `#A13+C02?A13.track=0.6&sel=A13`. Opening such a link restores it
 * (the visitor's video excepted: it is not kept after a reload). The bare address is the first
 * screen (stack.ts, HOME), and the first screen, untouched, writes the bare address.
 */

const SIDES: Record<EffectMeta["renderer"], Side> = { engine: engineSide, reel: reelSide };
const ORDER: string[] = GROUPS.map((g) => g[0]);
const idNumber = (id: string) => Number(id.slice(1).replace(/\D.*$/, "")) || 0;
const groupOrder = (id: string) => {
  const i = ORDER.indexOf(id[0]);
  return i < 0 ? ORDER.length : i;
};

const EFFECTS: EffectMeta[] = (() => {
  const seen = new Set<string>();
  const all: EffectMeta[] = [];
  for (const side of [SIDES.engine, SIDES.reel]) {
    for (const e of side.EFFECTS ?? []) {
      if (seen.has(e.id)) {
        console.error(`Two effects have the id ${e.id}; the second (${e.name}, ${e.renderer}) is left out.`);
        continue;
      }
      seen.add(e.id);
      all.push(e);
    }
  }
  return all.sort((a, b) => groupOrder(a.id) - groupOrder(b.id) || idNumber(a.id) - idNumber(b.id) || a.id.localeCompare(b.id));
})();
/** The catalog of the site's own footage; CAT is it with the visitor's video in it, while there is one. */
const BASE = S.makeCatalog(EFFECTS, FOOTAGE);
let CAT = BASE;

/**
 * What an address that names nothing the page has opens: this filter alone, on its own footage. (A
 * stranger sees the first screen, stack.ts HOME, at the bare address; this, only if it cannot be shown.)
 */
const FIRST = "A13";
/** From this many layers on, a click on a row adds it (as "+" does) rather than showing it in their place. */
const CLICK_ADDS = 2;

/** Text fields and the like: the page's keys leave them alone. */
const typing = (el: Element | null) => Boolean(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || (el as HTMLElement).isContentEditable));

/** The address put in place (no new entry in the history); "" is the bare address, with no "#" left at its end. */
const writeHash = (h: string) => {
  try {
    if (window.location.hash !== h || (!h && window.location.href.endsWith("#"))) window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${h}`);
  } catch {
    // too many in a short time (Safari refuses past about a hundred): the next write puts it right
  }
};

/** Whether an address asks for the visitor's video (which a new page does not have). */
const asksForUpload = (hash: string) => /[?&]footage=upload(&|$)/.test(hash);

const firstScreen = (i18n: I18n): { screen: S.Screen; said: Said } => {
  const hash = window.location.hash;
  const parsed = S.parseAddress(CAT, hash);
  const lost: Said | null = asksForUpload(hash) ? { head: i18n.ui.notKeptHead, text: i18n.ui.notKeptText } : null;
  if (parsed) {
    const why = parsed.whys.map((w) => i18n.explainWhy(CAT, w, parsed.screen.ids)).join(" ");
    return { screen: parsed.screen, said: lost ?? (why ? { text: why } : {}) };
  }
  const empty: S.Screen = { ids: [], selected: null, params: {}, footage: S.fitFootage(CAT, [], FOOTAGE[0]?.id) };
  // an address that names nothing that can be shown (or no address, where there is no first screen): the first filter alone
  const first = EFFECTS.find((e) => e.id === FIRST) ?? EFFECTS[0];
  const named = hash.replace(/^#/, "").trim() !== "";
  return {
    screen: first ? { ...empty, ids: [first.id], selected: first.id, footage: S.fitFootage(CAT, [first.id], first.footage) } : empty,
    said: named && first ? { text: i18n.ui.unknownAddress(first.id) } : {},
  };
};

/** The line under the layers: says something for a few seconds (or until the next thing, when held). */
const useMessage = (first: Said): [Said, (s: Said | string, hold?: boolean) => void] => {
  const [said, setSaid] = useState<Said>(first);
  const timer = useRef(0);
  const say = useCallback((s: Said | string, hold = false) => {
    window.clearTimeout(timer.current);
    const next = typeof s === "string" ? (s ? { text: s } : {}) : s;
    setSaid(next);
    if ((next.head || next.text) && !hold) timer.current = window.setTimeout(() => setSaid({}), 6000);
  }, []);
  useEffect(() => {
    if (first.head || first.text) timer.current = window.setTimeout(() => setSaid({}), 8000);
    return () => window.clearTimeout(timer.current);
  }, []);
  return [said, say];
};

/** The layers of one side, the same array as long as their effects and settings are the same. */
const useLayers = (ids: string[], params: Record<string, Params>, renderer: EffectMeta["renderer"]): Layer[] => {
  const layers = S.sideIds(CAT, ids, renderer).map((id) => {
    const effect = CAT.byId.get(id)!;
    return { effect, params: S.settingsOf(effect, params[id]) };
  });
  const key = JSON.stringify(layers.map((l) => [l.effect.id, l.params]));
  return useMemo(() => layers, [key]);
};

type Tab = "footage" | "filters" | "settings";

/** Fill or fit, as the visitor last chose (this browser); fill when never chosen. */
const VIEW_KEY = "vhs-view";
const storedView = (): ViewMode => {
  try {
    return window.localStorage.getItem(VIEW_KEY) === "fit" ? "fit" : "fill";
  } catch {
    return "fill";
  }
};

const MAX_HISTORY = 50;
type HistEntry = { screen: S.Screen; disabled: string[] };

const cloneEntry = (screen: S.Screen, disabled: readonly string[]): HistEntry => ({
  screen: {
    ids: [...screen.ids],
    selected: screen.selected,
    footage: screen.footage,
    params: Object.fromEntries(Object.entries(screen.params).map(([k, v]) => [k, { ...v }])),
  },
  disabled: [...disabled],
});

const stillFilename = (format: "png" | "jpeg", now = new Date()) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `vhs-still-${stamp}.${format === "jpeg" ? "jpg" : "png"}`;
};

const App: React.FC = () => {
  const i18n = useI18n();
  const i18nRef = useRef(i18n);
  i18nRef.current = i18n;
  const { ui, lang, setLang, filterName, filterAbout, filterNote, groupName, paramLabel, optionLabel, paramHint } = i18n;
  const [boot] = useState(() => firstScreen(i18n));
  const [screen, setScreen] = useState<S.Screen>(boot.screen);
  const [disabledIds, setDisabledIds] = useState<string[]>([]);
  const disabledRef = useRef<string[]>(disabledIds);
  disabledRef.current = disabledIds;
  /** What is on screen, known at once (before React has drawn it): a key pressed again moves on from here. */
  const cur = useRef(screen);
  const historyRef = useRef<{ past: HistEntry[]; future: HistEntry[]; lastKey: string; lastAt: number }>({ past: [], future: [], lastKey: "", lastAt: 0 });
  const [histMeta, setHistMeta] = useState({ undo: 0, redo: 0 });
  const syncHistMeta = useCallback(() => {
    setHistMeta({ undo: historyRef.current.past.length, redo: historyRef.current.future.length });
  }, []);
  const recordHistory = useCallback(
    (coalesceKey = "") => {
      const h = historyRef.current;
      const now = performance.now();
      if (coalesceKey && h.lastKey === coalesceKey && now - h.lastAt < 400 && h.past.length > 0) {
        h.lastAt = now;
        return;
      }
      h.past.push(cloneEntry(cur.current, disabledRef.current));
      if (h.past.length > MAX_HISTORY) h.past.shift();
      h.future.length = 0;
      h.lastKey = coalesceKey;
      h.lastAt = now;
      syncHistMeta();
    },
    [syncHistMeta],
  );
  const commit = useCallback((next: S.Screen, nextDisabled?: string[]) => {
    cur.current = next;
    setScreen(next);
    if (nextDisabled !== undefined) {
      const idSet = new Set(next.ids);
      const cleaned = nextDisabled.filter((id) => idSet.has(id));
      disabledRef.current = cleaned;
      setDisabledIds(cleaned);
    } else if (disabledRef.current.length) {
      const idSet = new Set(next.ids);
      const cleaned = disabledRef.current.filter((id) => idSet.has(id));
      if (cleaned.length !== disabledRef.current.length) {
        disabledRef.current = cleaned;
        setDisabledIds(cleaned);
      }
    }
  }, []);
  const undo = useCallback(() => {
    const h = historyRef.current;
    const prev = h.past.pop();
    if (!prev) return;
    h.future.push(cloneEntry(cur.current, disabledRef.current));
    if (h.future.length > MAX_HISTORY) h.future.shift();
    h.lastKey = "";
    commit(prev.screen, prev.disabled);
    syncHistMeta();
  }, [commit, syncHistMeta]);
  const redo = useCallback(() => {
    const h = historyRef.current;
    const next = h.future.pop();
    if (!next) return;
    h.past.push(cloneEntry(cur.current, disabledRef.current));
    if (h.past.length > MAX_HISTORY) h.past.shift();
    h.lastKey = "";
    commit(next.screen, next.disabled);
    syncHistMeta();
  }, [commit, syncHistMeta]);
  /**
   * The footage the visitor has (stack.ts, standInWhy): the tile they clicked, their video, or, until
   * they choose, what the first screen showed. A change of the filters never changes it: every stack
   * is shown on it, or, if it cannot use it, on its own until one can. Null until something has been
   * shown on footage (a first screen with a picture of its own). In state too, for the page to show.
   */
  const chosen = useRef<string | null>(S.footageKinds(CAT, boot.screen.ids) ? boot.screen.footage : null);
  const [chosenId, setChosenId] = useState(chosen.current);
  /** The last of the site's footage chosen, to go back to when the visitor's video is taken off. */
  const lastSample = useRef<string | null>(chosen.current);
  const choose = (fid: string | null) => {
    chosen.current = fid;
    if (fid && fid !== S.UPLOAD) lastSample.current = fid;
    setChosenId(fid);
  };
  /** The line under the layers says why the picture is away from that footage (`land` says it). */
  const standing = useRef(false);
  /** Why the picture is away from it now (null: it is on it), so that the same reason is not said again on every change. */
  const away = useRef<string | null>(null);
  const [playing, setPlaying] = useState(true);
  const [mount, setMount] = useState(0);
  const [filter, setFilter] = useState("");
  const [drag, setDrag] = useState<Drag | null>(null);
  const [overPicture, setOverPicture] = useState(false);
  const [presets, setPresets] = useState<SavedPreset[]>(() => loadPresets(CAT));
  const presetsRef = useRef(presets);
  presetsRef.current = presets;
  const [message, sayRaw] = useMessage(boot.said);
  /** Anything said takes the place of the footage's reason on the line. */
  const say = useCallback((s: Said | string, hold?: boolean) => {
    standing.current = false;
    sayRaw(s, hold);
  }, []);
  const phone = useMedia(PHONE);
  const phoneRef = useRef(phone);
  phoneRef.current = phone;
  const touch = useMedia(TOUCH);
  const [tab, setTab] = useState<Tab>("filters");
  const [exportOpen, setExportOpen] = useState(false);
  // folded by default where the window is short, so that the settings stay in view under the footage
  const [folded, setFolded] = useState(() => typeof window !== "undefined" && window.innerHeight < 900);
  /** The click rule has been told once. */
  const toldClick = useRef(false);
  /** The quality the sides draw at, from the address (stack.ts: QUALITIES); changed in place, no reload. */
  const [quality, setQuality] = useState<S.QualityId | "custom">(() => S.qualityOf(window.location.search));
  /** How the picture takes the centre: fill (cut where it overflows) or fit; remembered, not in the address. */
  const [view, setView] = useState<ViewMode>(storedView);
  /** The centre cuts the picture now (fill, in a cell of another shape): the export says the file holds it whole. */
  const [cut, setCut] = useState(false);
  const [compare, setCompare] = useState<CompareState>({ mode: "off", split: 0.5 });
  const [capturing, setCapturing] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [sourceVolume, setSourceVolume] = useState(1);
  const [ambience, setAmbience] = useState<AmbienceId>("off");
  const [ambienceVolume, setAmbienceVolume] = useState(0.45);
  const [music, setMusic] = useState<MusicTrack | null>(null);
  const [musicVolume, setMusicVolume] = useState(0.7);
  const [loadingMusic, setLoadingMusic] = useState(false);
  const audioCtlRef = useRef<LiveAudioController | null>(null);
  const musicReads = useRef(0);
  const [customLutInfo, setCustomLutInfo] = useState(() => getCustomLut());
  const lutInputRef = useRef<HTMLInputElement>(null);
  const engineCtlRef = useRef<StageController | null>(null);
  const reelCtlRef = useRef<StageController | null>(null);
  const untreatedCtlRef = useRef<StageController | null>(null);
  useEffect(() => subscribeCustomLut(() => setCustomLutInfo(getCustomLut())), []);
  useEffect(() => {
    const ctl = new LiveAudioController();
    audioCtlRef.current = ctl;
    const unlockOnGesture = () => ctl.unlock();
    document.addEventListener("pointerdown", unlockOnGesture, { capture: true, passive: true });
    document.addEventListener("keydown", unlockOnGesture, { capture: true, passive: true });
    return () => {
      document.removeEventListener("pointerdown", unlockOnGesture, true);
      document.removeEventListener("keydown", unlockOnGesture, true);
      ctl.dispose();
      if (audioCtlRef.current === ctl) audioCtlRef.current = null;
    };
  }, []);
  useEffect(() => {
    const u = music?.url;
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [music]);
  const chooseView = (v: ViewMode) => {
    setView(v);
    try {
      window.localStorage.setItem(VIEW_KEY, v);
    } catch {
      // no storage: the choice holds until the page is left
    }
  };

  const exp = useExport({ sides: SIDES, say });
  const [bridgeExport, setBridgeExport] = useState<{ progress: ExportProgress; ctl: AbortController } | null>(null);
  const running = exp.state.phase === "running" || Boolean(bridgeExport);

  useEffect(() => {
    const sync = () => {
      audioCtlRef.current?.sync({
        playing,
        muted: audioMuted,
        exporting: running,
        hidden: typeof document !== "undefined" ? document.hidden : false,
        ambience,
        ambienceVolume,
        music,
        musicVolume,
      });
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [playing, audioMuted, running, ambience, ambienceVolume, music, musicVolume]);

  const toggleAudioMute = useCallback(() => {
    audioCtlRef.current?.unlock();
    setAudioMuted((m) => !m);
  }, []);
  const selectAmbience = useCallback((next: AmbienceId) => {
    setAmbience(next);
    if (next !== "off") {
      setAudioMuted(false);
      audioCtlRef.current?.unlock();
    }
  }, []);
  const pickMusicFile = useCallback(
    async (file: File) => {
      const { ui: curUi } = i18nRef.current;
      if (!looksLikeAudio(file)) {
        say({ head: curUi.audioMusicFailedHead, text: curUi.audioMusicNotAudioText });
        return;
      }
      const id = ++musicReads.current;
      setLoadingMusic(true);
      try {
        const track = await probeAudioFile(file);
        if (id !== musicReads.current) {
          URL.revokeObjectURL(track.url);
          return;
        }
        setMusic(track);
        setAudioMuted(false);
        audioCtlRef.current?.unlock();
        say({ head: i18nRef.current.ui.audioMusicLoadedHead(track.name, S.clock(track.duration).replace(/\.\d$/, "")) });
      } catch (e) {
        if (id !== musicReads.current) return;
        say({ head: i18nRef.current.ui.audioMusicFailedHead, text: e instanceof Error ? e.message : undefined });
      } finally {
        if (id === musicReads.current) setLoadingMusic(false);
      }
    },
    [say],
  );
  const removeMusic = useCallback(() => {
    musicReads.current++;
    setLoadingMusic(false);
    setMusic(null);
    say({ head: i18nRef.current.ui.audioMusicRemovedHead });
  }, [say]);

  /**
   * A stack on screen (with its selection): on the footage the visitor has if it can use it, else on
   * its own, the reason said on the line under the layers after any other (`said`) when the picture
   * leaves their footage or the reason changes (not again on every change while it holds); the
   * reason goes when the picture is back on their footage. `tell` false: nothing said, the reason
   * returned for the caller to say. (Always a fresh screen object: the picture is drawn again even
   * when the address does not change, as it must be for a new video.)
   */
  const land = (next: S.Screen, said: string[] = [], tell = true, nextDisabled?: string[]): string | null => {
    const why = i18nRef.current.standInWhyText(CAT, next.ids, chosen.current);
    const fresh = why !== null && why !== away.current;
    away.current = why;
    if (tell) {
      const words = fresh ? [...said, why] : said;
      if (words.length) {
        say(words.join(" "));
        standing.current = fresh;
      } else if (!why && standing.current) say("");
    }
    commit({ ...next, footage: S.fitFootage(CAT, next.ids, chosen.current) }, nextDisabled);
    return why;
  };

  const up = useUpload({
    say,
    blocked: running,
    onReady: (f: FootageDef) => {
      CAT = S.withUpload(BASE, f);
      choose(S.UPLOAD);
      return land(cur.current, [], false) ?? undefined;
    },
    onRemoved: () => {
      CAT = S.withUpload(BASE, null);
      choose(lastSample.current);
      return land(cur.current, [], false) ?? undefined;
    },
  });

  // the address follows what is on screen: written a moment after the last change, so that a
  // slider dragged does not rewrite it on every move (browsers throttle that, Safari with an error)
  const hashTimer = useRef(0);
  useEffect(() => {
    // nothing shown on footage before (the first screen drew a picture of its own): the first footage shown is the visitor's
    if (chosen.current === null && S.footageKinds(CAT, screen.ids)) choose(screen.footage);
    window.clearTimeout(hashTimer.current);
    hashTimer.current = window.setTimeout(() => writeHash(S.writeAddress(CAT, cur.current)), 150);
  }, [screen]);
  useEffect(() => {
    writeHash(S.writeAddress(CAT, cur.current));
    // leaving the page with a write still waiting: it is made now
    const flush = () => writeHash(S.writeAddress(CAT, cur.current));
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);
  // a link pasted into the address bar is followed; one that names nothing is put back to what is on screen
  useEffect(() => {
    const on = () => {
      // a link pasted over a write still waiting: the link wins
      window.clearTimeout(hashTimer.current);
      const hash = window.location.hash;
      const parsed = S.parseAddress(CAT, hash);
      const now = S.writeAddress(CAT, cur.current);
      if (!parsed) return writeHash(now);
      const next: S.Screen = { ...parsed.screen, params: { ...cur.current.params, ...parsed.screen.params } };
      if (asksForUpload(hash) && !CAT.footageById.has(S.UPLOAD)) say({ head: i18nRef.current.ui.notKeptHead, text: i18nRef.current.ui.notKeptText });
      else if (parsed.whys.length) say(parsed.whys.map((w) => i18nRef.current.explainWhy(CAT, w, next.ids)).join(" "));
      // the same thing written another way (#a13 for #A13): only the address is put right
      if (S.writeAddress(CAT, next) === now) return writeHash(now);
      // a link opens as it always did, on the footage it names (or its stack's own): that is the
      // visitor's footage from now on, unless the stack has a picture of its own
      if (S.footageKinds(CAT, next.ids)) choose(next.footage);
      // (a link to a picture of its own says nothing of the visitor's footage: they followed it)
      away.current = i18nRef.current.standInWhyText(CAT, next.ids, chosen.current);
      if (standing.current) say("");
      commit(next);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  // a drag that ends anywhere (dropped outside the page, Escape) is forgotten
  useEffect(() => {
    const end = () => setDrag(null);
    window.addEventListener("dragend", end);
    window.addEventListener("drop", end);
    return () => {
      window.removeEventListener("dragend", end);
      window.removeEventListener("drop", end);
    };
  }, []);

  // ------------------------------------------------------------------------------ what can be done
  /** One filter alone (`land` puts it on the visitor's footage). */
  const alone = (c: S.Screen, e: EffectMeta): S.Screen => ({ ...c, ids: [e.id], selected: e.id });
  const add = useCallback((id: string, at?: number, byClick = false) => {
    const c = cur.current;
    const r = S.insert(CAT, c.ids, id, at);
    if (r.at < 0) {
      if (r.why) say(i18nRef.current.explainWhy(CAT, r.why, r.ids));
      return;
    }
    if (r.changed) recordHistory();
    land({ ...c, ids: r.ids, selected: r.id }, r.why ? [i18nRef.current.explainWhy(CAT, r.why, r.ids)] : []);
    // told once, the first time a click adds rather than shows
    if (byClick && r.changed && !r.why && !toldClick.current) {
      toldClick.current = true;
      say({ head: i18nRef.current.ui.addedToLayersHead, text: i18nRef.current.ui.addedToLayersText(CLICK_ADDS) });
    }
  }, [recordHistory]);
  /**
   * A row clicked: an applied filter has its layer selected; with fewer than CLICK_ADDS layers the
   * filter is shown in their place (the way to look through the library); with more it is added.
   */
  const show = useCallback((id: string) => {
    const e = S.effectOf(CAT, id);
    const c = cur.current;
    if (!e) return;
    if (c.ids.includes(e.id)) {
      if (c.selected !== e.id) commit({ ...c, selected: e.id });
      return;
    }
    if (c.ids.length >= CLICK_ADDS) return add(e.id, undefined, true);
    recordHistory();
    land(alone(c, e), [], true, []);
  }, [add, commit, recordHistory]);
  const moveLayer = useCallback((id: string, at: number) => {
    const c = cur.current;
    const r = S.move(CAT, c.ids, id, at);
    const said = r.why ? [i18nRef.current.explainWhy(CAT, r.why, r.ids)] : [];
    if (r.changed) recordHistory();
    if (r.changed || c.selected !== r.id) land({ ...c, ids: r.ids, selected: r.id }, said);
    else if (said.length) say(said[0]);
  }, [recordHistory]);
  /** A layer one place earlier or later in the order of application. */
  const nudge = (id: string, by: -1 | 1) => {
    const c = cur.current;
    const v = S.visualOrder(c.ids).indexOf(id);
    if (v < 0) return;
    const rest = c.ids.filter((x) => x !== id);
    moveLayer(id, S.stackPlace(Math.max(0, Math.min(rest.length, v + by)), rest.length));
  };
  const removeLayer = useCallback((id: string) => {
    const c = cur.current;
    const ids = S.remove(c.ids, id);
    recordHistory();
    land({ ...c, ids, selected: S.selectedAfterRemoving(c.ids, id, c.selected) });
  }, [recordHistory]);
  const toggleMuteLayer = useCallback((id: string) => {
    const c = cur.current;
    if (!c.ids.includes(id)) return;
    recordHistory();
    const prev = disabledRef.current;
    const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    commit(c, next);
  }, [commit, recordHistory]);
  const clear = useCallback(() => {
    const c = cur.current;
    if (c.ids.length) {
      recordHistory();
      setCompare((prev) => ({ ...prev, mode: "off" }));
      land({ ...c, ids: [], selected: null }, [], true, []);
    }
  }, [recordHistory]);
  const selectLayer = useCallback((id: string) => {
    const c = cur.current;
    if (c.selected !== id && c.ids.includes(id)) commit({ ...c, selected: id });
  }, []);
  const setParam = (id: string, key: string, v: Params[string]) => {
    const c = cur.current;
    const e = CAT.byId.get(id);
    if (!e) return;
    recordHistory(`param:${id}:${key}`);
    commit({ ...c, params: { ...c.params, [id]: { ...S.settingsOf(e, c.params[id]), [key]: v } } });
  };
  /** A tile clicked: that is the visitor's footage now. */
  const landRef = useRef(land);
  landRef.current = land;
  const setFootage = useCallback((fid: string) => {
    choose(fid);
    landRef.current(cur.current);
  }, []);
  const persistPresets = useCallback((next: SavedPreset[]) => {
    presetsRef.current = next;
    setPresets(next);
    return savePresetsStorage(next);
  }, []);
  const applyPreset = useCallback((preset: SavedPreset) => {
    const c = cur.current;
    const { ids, params, disabled, whys } = resolvePreset(CAT, preset);
    if (!ids.length) return;
    recordHistory();
    const nextParams: Record<string, Params> = { ...c.params, ...params };
    const why = landRef.current({ ...c, ids, selected: ids[ids.length - 1] ?? null, params: nextParams }, [], false, disabled);
    const notes = [...whys.map((w) => i18nRef.current.explainWhy(CAT, w, ids)), ...(why ? [why] : [])];
    say({ head: i18nRef.current.ui.presetAppliedHead(preset.name), text: notes.length ? notes.join(" ") : undefined });
    setPlaying(true);
  }, [recordHistory, say]);
  const applyCurated = useCallback((preset: CuratedPreset) => {
    const c = cur.current;
    const { ids, params, whys } = resolvePreset(CAT, preset);
    if (!ids.length) return;
    recordHistory();
    const nextParams: Record<string, Params> = { ...c.params, ...params };
    const why = landRef.current({ ...c, ids, selected: ids[ids.length - 1] ?? null, params: nextParams }, [], false, []);
    const notes = [...whys.map((w) => i18nRef.current.explainWhy(CAT, w, ids)), ...(why ? [why] : [])];
    const title = preset.names[i18nRef.current.lang] ?? preset.names.en;
    say({ head: i18nRef.current.ui.presetAppliedHead(title), text: notes.length ? notes.join(" ") : undefined });
    setPlaying(true);
  }, [recordHistory, say]);
  const savePresetNew = useCallback((name: string): boolean => {
    const c = cur.current;
    const res = upsertPreset(CAT, presetsRef.current, { name, ids: c.ids, params: c.params, disabled: disabledRef.current });
    if (!res) return false;
    const ok = persistPresets(res.presets);
    if (!ok) {
      say({ head: i18nRef.current.ui.presetStorageFailedHead, text: i18nRef.current.ui.presetStorageFailedText });
    } else {
      say({ head: res.replaced ? i18nRef.current.ui.presetUpdatedHead(res.saved.name) : i18nRef.current.ui.presetSavedHead(res.saved.name) });
    }
    return true;
  }, [persistPresets, say]);
  const overwritePreset = useCallback((preset: SavedPreset) => {
    const c = cur.current;
    const res = upsertPreset(CAT, presetsRef.current, { id: preset.id, name: preset.name, ids: c.ids, params: c.params, disabled: disabledRef.current });
    if (!res) return;
    const ok = persistPresets(res.presets);
    if (!ok) say({ head: i18nRef.current.ui.presetStorageFailedHead, text: i18nRef.current.ui.presetStorageFailedText });
    else say({ head: i18nRef.current.ui.presetUpdatedHead(res.saved.name) });
  }, [persistPresets, say]);
  const removePreset = useCallback((preset: SavedPreset) => {
    const next = deletePreset(presetsRef.current, preset.id);
    persistPresets(next);
    say({ head: i18nRef.current.ui.presetDeletedHead(preset.name) });
  }, [persistPresets, say]);
  const exportPresets = useCallback(() => {
    const list = presetsRef.current;
    if (!list.length) return;
    const json = serializePresetsBundle(list);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = presetsExportFilename();
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    say({ head: i18nRef.current.ui.presetExportedHead(list.length) });
  }, [say]);
  const importPresets = useCallback((file: File) => {
    file
      .text()
      .then((raw) => {
        const parsed = parsePresetImport(CAT, raw);
        if ("error" in parsed) {
          say({
            head: i18nRef.current.ui.presetImportFailedHead,
            text: parsed.error === "invalid-json" ? i18nRef.current.ui.presetImportInvalidJson : i18nRef.current.ui.presetImportEmpty,
          });
          return;
        }
        const merged = mergeImportedPresets(presetsRef.current, parsed.items);
        const ok = persistPresets(merged.presets);
        if (!ok) {
          say({ head: i18nRef.current.ui.presetStorageFailedHead, text: i18nRef.current.ui.presetStorageFailedText });
          return;
        }
        say({ head: i18nRef.current.ui.presetImportedHead(merged.added, merged.updated) });
      })
      .catch(() => {
        say({ head: i18nRef.current.ui.presetImportFailedHead, text: i18nRef.current.ui.presetImportInvalidJson });
      });
  }, [persistPresets, say]);
  const disabledSet = useMemo(() => new Set(disabledIds), [disabledIds]);
  const activePresetId = useMemo(
    () => (presets.length ? presets.find((pr) => matchesPreset(CAT, pr, screen.ids, screen.params, disabledSet))?.id ?? null : null),
    [presets, screen.ids, screen.params, disabledSet],
  );
  const activeCuratedId = useMemo(
    () => CURATED_PRESETS.find((pr) => matchesPreset(CAT, pr, screen.ids, screen.params, disabledSet))?.id ?? null,
    [screen.ids, screen.params, disabledSet],
  );
  const reset = useCallback(() => {
    const c = cur.current;
    recordHistory();
    // every layer at its defaults; the first screen's layers at the first screen's settings
    commit({ ...c, params: { ...c.params, ...S.resetParams(CAT, c.ids) } }, []);
    setMount((m) => m + 1);
    setPlaying(true);
    audioCtlRef.current?.seekMusic(0);
  }, [commit, recordHistory]);
  const selectLayerForPanel = useCallback((id: string) => {
    selectLayer(id);
    if (phoneRef.current) setTab("settings");
  }, [selectLayer]);
  const addFromList = useCallback((id: string) => add(id), [add]);
  const upRef = useRef(up);
  upRef.current = up;
  const pickUpload = useCallback(() => upRef.current.pick(), []);
  const removeUpload = useCallback(() => upRef.current.remove(), []);
  const closeExport = () => {
    if (running) return;
    exp.back();
    setExportOpen(false);
  };
  const toggleExport = () => {
    if (exportOpen) return closeExport();
    exp.prepare();
    setExportOpen(true);
  };

  // ------------------------------------------------------------------------------------ the list
  const q = filter.trim().toLowerCase();
  // (what a visitor can read of a filter: its id, original & localized name, group and description)
  const visible = useMemo(
    () =>
      q
        ? EFFECTS.filter((e) => `${e.id} ${e.name} ${e.group} ${e.about} ${filterName(e.id, e.name)} ${groupName(e.id[0], e.group)} ${filterAbout(e.id, e.about)}`.toLowerCase().includes(q))
        : EFFECTS,
    [q, lang],
  );

  const stepFrame = useCallback((delta: -1 | 1) => {
    setPlaying(false);
    if (engineCtlRef.current?.step) engineCtlRef.current.step(delta);
    if (reelCtlRef.current?.step) reelCtlRef.current.step(delta);
    if (untreatedCtlRef.current?.step) untreatedCtlRef.current.step(delta);
  }, []);
  const seekFrame = useCallback((frac: number) => {
    if (engineCtlRef.current?.seek) engineCtlRef.current.seek(frac);
    if (reelCtlRef.current?.seek) reelCtlRef.current.seek(frac);
    if (untreatedCtlRef.current?.seek) untreatedCtlRef.current.seek(frac);
    const f = CAT.footageById.get(cur.current.footage);
    if (f) {
      const len = footageLengthOf(f);
      if (len > 0) audioCtlRef.current?.seekMusic(frac * len);
    }
  }, []);

  const loadCubeFile = useCallback((file: File) => {
    file
      .text()
      .then((text) => {
        const parsed = parseCubeLut(text, file.name);
        if ("error" in parsed) {
          say({ head: i18nRef.current.ui.lutLoadFailedHead, text: parsed.error });
          return;
        }
        setCustomLut(parsed.lut);
        setParam("B19", "lut", "custom");
        say({ head: i18nRef.current.ui.lutLoadedHead(parsed.lut.title, parsed.lut.size) });
      })
      .catch(() => {
        say({ head: i18nRef.current.ui.lutLoadFailedHead });
      });
  }, [say]);

  // Up and down move through the list (as a click on a row does, while fewer than CLICK_ADDS layers
  // are applied; with more they only move the focus, since a click there would add) while the focus
  // is in the list or nowhere. Space plays and pauses unless the focus is in a text field or is
  // keyboard focus on a control (there Space keeps its own meaning); preventing it here also stops a
  // button that the mouse left focused from being pressed again by it.
  // Cmd/Ctrl+Z & Cmd/Ctrl+Shift+Z / Ctrl+Y undo and redo; B toggles Before/After compare; [ and ] step one frame.
  const tookSpace = useRef(false);
  useEffect(() => {
    const on = (ev: KeyboardEvent) => {
      const el = document.activeElement;
      if (ev.defaultPrevented || typing(el) || running) return;
      if ((ev.metaKey || ev.ctrlKey) && !ev.altKey) {
        const k = ev.key.toLowerCase();
        if (k === "z" && !ev.shiftKey) {
          ev.preventDefault();
          undo();
        } else if ((k === "z" && ev.shiftKey) || k === "y") {
          ev.preventDefault();
          redo();
        }
        return;
      }
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const nowhere = !el || el === document.body || el === document.documentElement;
      if ((ev.key === "ArrowDown" || ev.key === "ArrowUp") && (nowhere || Boolean(el?.closest?.(".list")))) {
        if (!visible.length) return;
        ev.preventDefault();
        // from the row that has the focus (its main part or its "+"), else from the selected filter
        const inRow = el?.closest?.(".row")?.querySelector<HTMLElement>("[data-row]")?.dataset.row;
        const from = inRow ?? cur.current.selected;
        const i = visible.findIndex((e) => e.id === from);
        const j = i < 0 ? 0 : Math.max(0, Math.min(visible.length - 1, i + (ev.key === "ArrowDown" ? 1 : -1)));
        const browsing = cur.current.ids.length < CLICK_ADDS;
        if (browsing) show(visible[j].id);
        // the focus moves with it when it was in the list (and always when the arrows only move it)
        if (inRow || !browsing) window.requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row="${CSS.escape(visible[j].id)}"]`)?.focus({ preventScroll: true }));
      } else if (ev.key === " " && (nowhere || !keyboardFocus(el))) {
        ev.preventDefault();
        tookSpace.current = true;
        // a held key repeats: it plays or pauses once
        if (!ev.repeat) setPlaying((p) => !p);
      } else if ((ev.key === "b" || ev.key === "B") && !ev.repeat) {
        if (cur.current.ids.some((id) => !disabledRef.current.includes(id))) {
          ev.preventDefault();
          setCompare((prev) => ({ ...prev, mode: prev.mode === "off" ? "before" : "off" }));
        }
      } else if ((ev.key === "m" || ev.key === "M") && !ev.repeat) {
        ev.preventDefault();
        toggleAudioMute();
      } else if (ev.key === "[") {
        ev.preventDefault();
        stepFrame(-1);
      } else if (ev.key === "]") {
        ev.preventDefault();
        stepFrame(1);
      }
    };
    // the Space taken: its release does not press the button the mouse left focused either
    const off = (ev: KeyboardEvent) => {
      if (ev.key !== " " || !tookSpace.current) return;
      tookSpace.current = false;
      ev.preventDefault();
    };
    window.addEventListener("keydown", on);
    window.addEventListener("keyup", off);
    return () => {
      window.removeEventListener("keydown", on);
      window.removeEventListener("keyup", off);
    };
  }, [visible, show, running, undo, redo, stepFrame, toggleAudioMute]);

  // ------------------------------------------------------------------------------- the picture
  const activeIds = useMemo(() => screen.ids.filter((id) => !disabledSet.has(id)), [screen.ids, disabledSet]);
  const engineLayers = useLayers(activeIds, screen.params, "engine");
  const reelLayers = useLayers(activeIds, screen.params, "reel");
  const footage = CAT.footageById.get(screen.footage) ?? footageById(S.fitFootage(CAT, screen.ids, null)) ?? FOOTAGE[0];
  const idlePrev = useRef<{ key: string; set: Set<string> }>({ key: "", set: new Set() });
  const idle = useMemo(() => {
    const out = new Set<string>();
    for (const [side, layers] of [
      [SIDES.engine, engineLayers],
      [SIDES.reel, reelLayers],
    ] as const) {
      if (!layers.length || !side.idle) continue;
      try {
        for (const id of side.idle(layers) ?? []) out.add(id);
      } catch (e) {
        console.error(e);
      }
    }
    const k = [...out].sort().join(",");
    if (k === idlePrev.current.key) return idlePrev.current.set;
    idlePrev.current = { key: k, set: out };
    return out;
  }, [engineLayers, reelLayers]);
  const idsKey = screen.ids.join(",");
  const stableIds = useMemo(() => screen.ids, [idsKey]);
  const applied = useMemo(() => new Set(stableIds), [stableIds]);
  const defaultPresetLabel = useMemo(() => defaultPresetName(stableIds), [stableIds]);
  // the picture's shape: the side that draws it says (with engine layers the engine, else the reel
  // side); with no layers, the visitor's video in its own shape, the site's footage 16:9
  const aspect = engineLayers.length
    ? aspectOf(SIDES.engine, engineLayers, footage)
    : reelLayers.length
      ? aspectOf(SIDES.reel, reelLayers, footage)
      : footage.kind === "upload"
        ? footage.aspect
        : 16 / 9;

  const renderStillFrame = useCallback(
    async (format: "png" | "jpeg" = "png"): Promise<{ blob: Blob; width: number; height: number; mime: string }> => {
      let canvas: HTMLCanvasElement | OffscreenCanvas | null = null;
      if (!reelLayers.length) {
        canvas = engineLayers.length ? engineCtlRef.current?.snapshot?.() ?? null : untreatedCtlRef.current?.snapshot?.() ?? null;
      } else if (SIDES.reel.offline) {
        const underSnap = engineLayers.length ? engineCtlRef.current?.snapshot?.() ?? null : null;
        let pic: HTMLCanvasElement | HTMLImageElement | null = underSnap;
        if (!pic) {
          const stageEl = document.querySelector<HTMLElement>("[data-reel-view]");
          const v = stageEl?.querySelector("video");
          const img = stageEl?.querySelector("img");
          if (v && v.readyState >= 2 && v.videoWidth > 0) {
            const c = document.createElement("canvas");
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            c.getContext("2d")!.drawImage(v, 0, 0);
            pic = c;
          } else if (img && img.complete && img.naturalWidth > 0) {
            const c = document.createElement("canvas");
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            c.getContext("2d")!.drawImage(img, 0, 0);
            pic = c;
          }
        }
        const dim = S.exportSize(S.qualityLong(quality), aspect);
        if (!pic) {
          const blank = document.createElement("canvas");
          blank.width = dim.width;
          blank.height = dim.height;
          pic = blank;
        }
        const off = await SIDES.reel.offline({
          layers: reelLayers,
          footage,
          width: dim.width,
          height: dim.height,
          frames: 1,
          from: 0,
          under: engineLayers.length > 0,
          footageAt: async () => pic!,
        });
        try {
          const frameIdx = reelCtlRef.current?.currentFrame?.() ?? 0;
          const rendered = await off.frame(frameIdx, pic, null);
          const copy = document.createElement("canvas");
          copy.width = rendered.width;
          copy.height = rendered.height;
          copy.getContext("2d")!.drawImage(rendered as CanvasImageSource, 0, 0);
          canvas = copy;
        } finally {
          off.dispose();
        }
      }
      if (!canvas || !(canvas instanceof HTMLCanvasElement)) throw new Error("No frame available.");
      const mime = format === "jpeg" ? "image/jpeg" : "image/png";
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.94));
      if (!blob) throw new Error("Could not encode image.");
      return { blob, width: canvas.width, height: canvas.height, mime };
    },
    [aspect, engineLayers.length, footage, quality, reelLayers],
  );

  const captureStill = useCallback(
    async (format: "png" | "jpeg" = "png") => {
      if (capturing || running) return;
      setCapturing(true);
      try {
        const { blob } = await renderStillFrame(format);
        const name = stillFilename(format);
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        say({ head: i18nRef.current.ui.snapshotSavedHead(name) });
      } catch (e) {
        say({ head: i18nRef.current.ui.snapshotFailedHead, text: e instanceof Error ? e.message : undefined });
      } finally {
        setCapturing(false);
      }
    },
    [capturing, renderStillFrame, running, say],
  );

  const fromDrop = useCallback((e: React.DragEvent) => {
    const id = e.dataTransfer.getData(ROW_TYPE) || e.dataTransfer.getData("text/plain").trim();
    return CAT.byId.has(id) ? id : null;
  }, []);
  const rowDragged = (e: React.DragEvent) => drag?.kind === "row" || Array.from(e.dataTransfer?.types ?? []).includes(ROW_TYPE);

  // ------------------------------------------------------------------------------ the right side
  const selected = screen.selected ? CAT.byId.get(screen.selected) : undefined;
  const choices = S.footageChoices(CAT, screen.ids);
  const allowedKey = choices.map((f) => f.id).join();
  const allowed = useMemo(() => new Set(choices.map((f) => f.id)), [allowedKey]);
  const noFootage = choices.length ? "" : S.noFootageWhy(CAT, screen.ids) === "own" ? ui.noFootageOwn : ui.noFootageNone;
  const settings = selected ? S.settingsOf(selected, screen.params[selected.id]) : {};
  const order = S.visualOrder(screen.ids);
  const at = selected ? order.indexOf(selected.id) : -1;

  const currentLang = LANGS.find((l) => l.id === lang) ?? LANGS[0];
  const langPicker = (
    <Dropdown
      className="lang-dropdown"
      label={ui.language}
      value={lang}
      displayValue={phone ? currentLang.short : currentLang.label}
      choices={LANGS.map((l) => ({ value: l.id, label: l.label }))}
      onChange={(v) => setLang(v as Lang)}
      title={ui.languageTitle}
      data={{ "data-lang-picker": lang }}
    />
  );

  const qualityPicker = (
    <Dropdown
      label={ui.quality}
      value={quality}
      choices={[
        ...S.QUALITIES.map((q) => ({ value: q.id, label: i18n.qualityLabel(q) })),
        ...(quality === "custom" ? [{ value: "custom", label: ui.qualityCustom(window.location.search.slice(1)), disabled: true }] : []),
      ]}
      onChange={(v) => setQuality(applyQuality(v as S.QualityId))}
      title={ui.qualityTitle}
      disabled={running}
      data={{ "data-quality": quality }}
    />
  );

  /** Who made the site: one line at the foot of the left column (on a phone, the foot of the page). */
  const credit = (
    <div className="panel panel-credit" data-credit="">
      <span className="credit-by">{ui.createdBy}</span>{" "}
      <a className="credit-link" href="https://github.com/Observer-L" target="_blank" rel="noopener noreferrer" aria-label="Observer-L on GitHub">
        @Observer-L
      </a>
    </div>
  );

  const selectedName = selected ? filterName(selected.id, selected.name) : "";
  const selectedAbout = selected ? filterAbout(selected.id, selected.about) : "";
  const selectedNote = selected ? filterNote(selected.id, selected.note) : undefined;

  const settingsPart = selected ? (
    <section className="settings" data-controls={selected.id}>
      {/* two rows: the id and the name on one line (cut with an ellipsis if ever too long, the whole name in its title), then the arrows at the left and Remove at the right */}
      <header className="settings-head">
        <h2 className="settings-title">
          <span className="settings-id">{selected.id}</span>
          <span className="settings-name" title={selectedName}>
            {selectedName}
          </span>
        </h2>
        <div className="settings-actions">
          <button type="button" className="icon-button" aria-label={ui.applyEarlierAria} title={ui.applyEarlierTitle} data-nudge="-1" disabled={at <= 0} onClick={() => nudge(selected.id, -1)}>
            <Arrow left />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={ui.applyLaterAria}
            title={ui.applyLaterTitle}
            data-nudge="1"
            disabled={at < 0 || at >= order.length - 1}
            onClick={() => nudge(selected.id, 1)}
          >
            <Arrow />
          </button>
          <button type="button" className="text-button settings-remove" data-settings-remove="" onClick={() => removeLayer(selected.id)}>
            {ui.remove}
          </button>
        </div>
      </header>
      {selected.params.map((p) => {
        const val = settings[p.key] ?? p.value;
        const isModified = !S.sameValue(p, val, p.value);
        const lbl = paramLabel(p.label);
        return (
          <ParamRow key={`${selected.id}:${p.key}`} label={lbl} paramKey={p.key} modified={isModified} onReset={() => setParam(selected.id, p.key, p.value)}>
            <Control p={p} label={lbl} hint={paramHint(p.hint)} optionLabel={optionLabel} value={val} modified={isModified} onChange={(v) => setParam(selected.id, p.key, v)} />
          </ParamRow>
        );
      })}
      {selected.id === "B19" ? (
        <div className="lut-box" data-lut-box="">
          <div className="lut-box-head">
            <span className="lut-box-name" data-lut-name="">
              {customLutInfo ? `${customLutInfo.title} (${customLutInfo.size}³)` : ui.lutCustomEmpty}
            </span>
            {customLutInfo ? (
              <button
                type="button"
                className="text-button"
                data-lut-clear=""
                onClick={() => {
                  setCustomLut(null);
                  if (String(settings.lut) === "custom") setParam("B19", "lut", "kodak2383");
                  say({ head: ui.lutClearedHead });
                }}
              >
                {ui.lutClearButton}
              </button>
            ) : null}
          </div>
          <BarButton onClick={() => lutInputRef.current?.click()} data={{ "data-lut-upload": "" }}>
            {ui.lutLoadButton}
          </BarButton>
          <input
            ref={lutInputRef}
            type="file"
            className="upload-input"
            accept=".cube,.CUBE,text/plain"
            data-lut-input=""
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) loadCubeFile(f);
            }}
          />
          <p className="lut-box-note">{ui.lutPrivacyNote}</p>
        </div>
      ) : null}
      {selected.params.length ? null : <p className="settings-none">{ui.nothingToSet}</p>}
      <div className="about" data-about={selected.id}>
        <p className="about-text">{selectedAbout}</p>
        {selectedNote ? <p className="about-note">{selectedNote}</p> : null}
      </div>
    </section>
  ) : (
    <section className="settings settings-empty" data-controls="">
      <h2 className="settings-title">{ui.noFiltersTitle}</h2>
      <p className="about-text">{touch ? ui.noFiltersTouch : ui.noFiltersDesktop}</p>
    </section>
  );

  const exportAudioMix = useMemo<ExportAudioMix>(
    () => ({
      includeSource: Boolean(footage.upload?.audio),
      sourceVolume,
      ambience,
      ambienceVolume,
      musicFile: music?.file ?? null,
      musicVolume,
    }),
    [footage.upload?.audio, sourceVolume, ambience, ambienceVolume, music?.file, musicVolume],
  );

  // Live desktop & MCP control bridge: exposes safe structured operations over `window.__vhsBridge` and Electron IPC.
  const bridgeRef = useRef<{
    footage: FootageDef;
    engineLayers: Layer[];
    reelLayers: Layer[];
    aspect: number;
    playing: boolean;
    compare: CompareState;
    view: ViewMode;
    quality: S.QualityId | "custom";
    lang: Lang;
    audioMuted: boolean;
    sourceVolume: number;
    ambience: AmbienceId;
    ambienceVolume: number;
    music: MusicTrack | null;
    musicVolume: number;
    exportAudioMix: ExportAudioMix;
    customLutInfo: ReturnType<typeof getCustomLut>;
    running: boolean;
    renderStillFrame: (format?: "png" | "jpeg") => Promise<{ blob: Blob; width: number; height: number; mime: string }>;
    actions: {
      add: (id: string, at?: number) => void;
      removeLayer: (id: string) => void;
      selectLayer: (id: string) => void;
      moveLayer: (id: string, at: number) => void;
      toggleMuteLayer: (id: string) => void;
      clear: () => void;
      reset: () => void;
      setParam: (id: string, key: string, v: Params[string]) => void;
      setFootage: (fid: string) => void;
      applyPreset: (p: SavedPreset) => void;
      applyCurated: (p: CuratedPreset) => void;
      savePresetNew: (name: string) => boolean;
      removePreset: (p: SavedPreset) => void;
      selectAmbience: (id: AmbienceId) => void;
      pickMusicFile: (f: File) => Promise<void>;
      removeMusic: () => void;
      loadCubeFile: (f: File) => void;
      stepFrame: (d: -1 | 1) => void;
      seekFrame: (frac: number) => void;
      setLang: (l: Lang) => void;
      chooseView: (v: ViewMode) => void;
      undo: () => void;
      redo: () => void;
      land: typeof land;
      commit: typeof commit;
      recordHistory: typeof recordHistory;
    };
  } | null>(null);
  bridgeRef.current = {
    footage,
    engineLayers,
    reelLayers,
    aspect,
    playing,
    compare,
    view,
    quality,
    lang,
    audioMuted,
    sourceVolume,
    ambience,
    ambienceVolume,
    music,
    musicVolume,
    exportAudioMix,
    customLutInfo,
    running,
    renderStillFrame,
    actions: {
      add,
      removeLayer,
      selectLayer,
      moveLayer,
      toggleMuteLayer,
      clear,
      reset,
      setParam,
      setFootage,
      applyPreset,
      applyCurated,
      savePresetNew,
      removePreset,
      selectAmbience,
      pickMusicFile,
      removeMusic,
      loadCubeFile,
      stepFrame,
      seekFrame,
      setLang,
      chooseView,
      undo,
      redo,
      land,
      commit,
      recordHistory,
    },
  };

  useEffect(() => {
    const bytesToBase64 = (bytes: Uint8Array) => {
      let binary = "";
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      return btoa(binary);
    };
    const nextFrames = (n = 2) =>
      new Promise<void>((resolve) => {
        const step = (k: number) => (k <= 0 ? resolve() : requestAnimationFrame(() => step(k - 1)));
        step(n);
      });
    const makeState = () => {
      const b = bridgeRef.current!;
      const c = cur.current;
      const dis = new Set(disabledRef.current);
      const layers = c.ids.map((id) => {
        const e = CAT.byId.get(id);
        return {
          id,
          name: e ? i18nRef.current.filterName(e.id, e.name) : id,
          englishName: e?.name ?? id,
          kind: e?.renderer === "engine" ? "shader" : "browser",
          muted: dis.has(id),
          params: e ? S.settingsOf(e, c.params[id]) : c.params[id] ?? {},
        };
      });
      const progress = engineCtlRef.current?.currentProgress?.() ?? reelCtlRef.current?.currentProgress?.() ?? untreatedCtlRef.current?.currentProgress?.() ?? null;
      return {
        hash: S.writeAddress(CAT, c),
        selected: c.selected,
        layers,
        footage: {
          id: b.footage.id,
          label: b.footage.label,
          kind: b.footage.kind,
          aspect: Number(b.aspect.toFixed(4)),
          duration: footageLengthOf(b.footage),
          upload: b.footage.upload
            ? {
                name: b.footage.upload.file.name,
                media: b.footage.upload.media ?? "video",
                width: b.footage.upload.width,
                height: b.footage.upload.height,
                duration: b.footage.upload.duration,
                audio: b.footage.upload.audio,
              }
            : null,
        },
        playback: {
          playing: b.playing,
          progress,
          compare: b.compare,
          view: b.view,
          quality: b.quality,
          lang: b.lang,
        },
        audio: {
          muted: b.audioMuted,
          sourceVolume: b.sourceVolume,
          hasSourceAudio: Boolean(b.footage.upload?.audio),
          ambience: b.ambience,
          ambienceVolume: b.ambienceVolume,
          music: b.music ? { name: b.music.name, duration: b.music.duration } : null,
          musicVolume: b.musicVolume,
        },
        customLut: b.customLutInfo ? { title: b.customLutInfo.title, size: b.customLutInfo.size } : null,
        presetsCount: { curated: CURATED_PRESETS.length, saved: presetsRef.current.length },
      };
    };

    return attachVhsBridge(async (method, params) => {
      const b = bridgeRef.current;
      if (!b) throw new Error("VHS Studio UI is not mounted.");
      const act = b.actions;

      if (method === "get_state") return makeState();

      if (method === "list_filters") {
        const group = typeof params.group === "string" ? params.group.trim().toUpperCase() : "";
        const kind = typeof params.kind === "string" ? params.kind.trim().toLowerCase() : "";
        const query = typeof params.query === "string" ? params.query.trim().toLowerCase() : "";
        const includeParams = params.includeParams !== false;
        const curI18n = i18nRef.current;
        const items = EFFECTS.filter((e) => {
          if (group && e.id[0] !== group) return false;
          if (kind === "shader" && e.renderer !== "engine") return false;
          if (kind === "browser" && e.renderer !== "reel") return false;
          if (query) {
            const hay = `${e.id} ${e.name} ${e.group} ${e.about} ${curI18n.filterName(e.id, e.name)} ${curI18n.filterAbout(e.id, e.about)}`.toLowerCase();
            if (!hay.includes(query)) return false;
          }
          return true;
        }).map((e) => ({
          id: e.id,
          name: curI18n.filterName(e.id, e.name),
          englishName: e.name,
          group: e.id[0],
          kind: e.renderer === "engine" ? "shader" : "browser",
          about: curI18n.filterAbout(e.id, e.about),
          ...(includeParams ? { params: e.params } : {}),
        }));
        return { total: items.length, filters: items };
      }

      if (method === "list_presets") {
        return {
          curated: CURATED_PRESETS.map((p) => ({
            id: p.id,
            name: p.names[b.lang] ?? p.names.en,
            names: p.names,
            note: p.notes[b.lang] ?? p.notes.en,
            ids: p.ids,
            params: p.params,
          })),
          saved: presetsRef.current.map((p) => ({
            id: p.id,
            name: p.name,
            ids: p.ids,
            params: p.params,
            disabled: p.disabled ?? [],
          })),
        };
      }

      if (method === "apply_preset") {
        const key = String(params.id ?? params.name ?? "").trim();
        if (!key) throw new Error("Provide preset `id` or `name`.");
        const low = key.toLowerCase();
        const curated = CURATED_PRESETS.find((p) => p.id.toLowerCase() === low || Object.values(p.names).some((n) => n.toLowerCase() === low));
        if (curated) {
          act.applyCurated(curated);
          await nextFrames(2);
          return makeState();
        }
        const saved = presetsRef.current.find((p) => p.id.toLowerCase() === low || p.name.toLowerCase() === low);
        if (saved) {
          act.applyPreset(saved);
          await nextFrames(2);
          return makeState();
        }
        throw new Error(`Preset not found: "${key}". Call list_presets to inspect available presets.`);
      }

      if (method === "set_stack") {
        const rawIds = Array.isArray(params.ids) ? params.ids.map((x) => String(x).trim().toUpperCase()).filter(Boolean) : [];
        let ids: string[] = [];
        const notes: string[] = [];
        for (const id of rawIds) {
          const r = S.insert(CAT, ids, id);
          if (r.why) notes.push(i18nRef.current.explainWhy(CAT, r.why, r.ids));
          if (r.at >= 0) ids = r.ids;
        }
        const c = cur.current;
        const nextParams: Record<string, Params> = { ...c.params };
        if (params.params && typeof params.params === "object") {
          for (const [rawId, vals] of Object.entries(params.params as Record<string, unknown>)) {
            const id = rawId.toUpperCase();
            const e = CAT.byId.get(id);
            if (!e || !vals || typeof vals !== "object") continue;
            nextParams[id] = { ...S.settingsOf(e, nextParams[id]), ...(vals as Params) };
          }
        }
        const nextDisabled = Array.isArray(params.disabled)
          ? params.disabled.map((x) => String(x).trim().toUpperCase()).filter((id) => ids.includes(id))
          : [];
        const selRaw = typeof params.selected === "string" ? params.selected.trim().toUpperCase() : "";
        const selected = selRaw && ids.includes(selRaw) ? selRaw : ids[ids.length - 1] ?? null;
        if (typeof params.footage === "string" && CAT.footageById.has(params.footage)) {
          choose(params.footage);
        }
        act.recordHistory();
        act.land({ ...c, ids, selected, params: nextParams }, notes, true, nextDisabled);
        await nextFrames(2);
        return { ...makeState(), notes };
      }

      if (method === "edit_layer") {
        const action = String(params.action ?? "").trim().toLowerCase();
        const id = typeof params.id === "string" ? params.id.trim().toUpperCase() : "";
        if (action === "clear") {
          act.clear();
        } else if (action === "reset") {
          act.reset();
        } else if (action === "add") {
          if (!id || !CAT.byId.has(id)) throw new Error(`Unknown filter id: "${id}".`);
          act.add(id, typeof params.at === "number" ? params.at : undefined);
        } else if (action === "remove") {
          if (!id) throw new Error("Provide filter `id` to remove.");
          act.removeLayer(id);
        } else if (action === "select") {
          if (!id || !cur.current.ids.includes(id)) throw new Error(`Filter "${id}" is not in the current stack.`);
          act.selectLayer(id);
        } else if (action === "move") {
          if (!id || typeof params.at !== "number") throw new Error("Provide `id` and numeric `at` index.");
          act.moveLayer(id, params.at);
        } else if (action === "toggle_mute") {
          if (!id) throw new Error("Provide filter `id`.");
          act.toggleMuteLayer(id);
        } else if (action === "mute" || action === "unmute") {
          if (!id || !cur.current.ids.includes(id)) throw new Error(`Filter "${id}" is not in the current stack.`);
          const muted = disabledRef.current.includes(id);
          if ((action === "mute" && !muted) || (action === "unmute" && muted)) act.toggleMuteLayer(id);
        } else {
          throw new Error(`Unsupported edit_layer action: "${action}".`);
        }
        await nextFrames(2);
        return makeState();
      }

      if (method === "set_param") {
        const id = String(params.id ?? "").trim().toUpperCase();
        const e = CAT.byId.get(id);
        if (!e) throw new Error(`Unknown filter id: "${id}".`);
        if (!cur.current.ids.includes(id)) {
          if (params.addIfMissing === false) throw new Error(`Filter "${id}" is not in the current stack.`);
          act.add(id);
        }
        const updates: Record<string, Params[string]> = {};
        if (typeof params.key === "string" && params.key) {
          updates[params.key] = params.value as Params[string];
        }
        if (params.values && typeof params.values === "object") {
          Object.assign(updates, params.values as Record<string, Params[string]>);
        }
        const keys = Object.keys(updates);
        if (!keys.length) throw new Error("Provide `key` + `value` or `values` object.");
        for (const k of keys) {
          const def = e.params.find((p) => p.key === k);
          if (!def) throw new Error(`Filter ${id} has no parameter "${k}". Valid keys: ${e.params.map((p) => p.key).join(", ") || "none"}`);
          let v = updates[k];
          if (def.type === "range") {
            const n = Number(v);
            if (!Number.isFinite(n)) throw new Error(`Parameter ${id}.${k} expects a number.`);
            v = Math.max(def.min, Math.min(def.max, n));
          } else if (def.type === "toggle") {
            v = Boolean(v);
          } else if (def.type === "select") {
            const sv = String(v);
            if (!def.options.some((o) => o.value === sv)) {
              throw new Error(`Invalid option "${sv}" for ${id}.${k}. Choices: ${def.options.map((o) => o.value).join(", ")}`);
            }
            v = sv;
          }
          act.setParam(id, k, v);
        }
        await nextFrames(2);
        return makeState();
      }

      if (method === "set_footage") {
        if (params.removeUpload) {
          upRef.current.remove();
          await nextFrames(2);
          return makeState();
        }
        if (typeof params.filePath === "string" && params.filePath.trim()) {
          const host = window.vhsDesktop;
          if (!host) throw new Error("Loading local file paths requires the VHS Studio desktop app.");
          const loaded = await host.readLocalFile(params.filePath.trim());
          const copy = new Uint8Array(loaded.bytes.byteLength);
          copy.set(loaded.bytes);
          const file = new File([copy.buffer], loaded.name, { type: loaded.mime });
          await upRef.current.take([file]);
          await nextFrames(3);
          return makeState();
        }
        const fid = String(params.id ?? "").trim();
        if (!fid || !CAT.footageById.has(fid)) {
          throw new Error(`Unknown footage id: "${fid}". Available: ${CAT.footage.map((f) => f.id).join(", ")}`);
        }
        act.setFootage(fid);
        await nextFrames(2);
        return makeState();
      }

      if (method === "load_lut") {
        if (params.clear) {
          setCustomLut(null);
          if (cur.current.ids.includes("B19") && String(cur.current.params.B19?.lut) === "custom") {
            act.setParam("B19", "lut", "kodak2383");
          }
          await nextFrames(2);
          return makeState();
        }
        const filePath = String(params.filePath ?? "").trim();
        if (!filePath) throw new Error("Provide `.cube` `filePath` or `clear: true`.");
        const host = window.vhsDesktop;
        if (!host) throw new Error("Loading local .cube files by path requires the VHS Studio desktop app.");
        const loaded = await host.readLocalFile(filePath);
        const text = new TextDecoder().decode(loaded.bytes);
        const parsed = parseCubeLut(text, loaded.name);
        if ("error" in parsed) throw new Error(parsed.error);
        setCustomLut(parsed.lut);
        if (!cur.current.ids.includes("B19")) act.add("B19");
        act.setParam("B19", "lut", "custom");
        if (typeof params.strength === "number") {
          act.setParam("B19", "strength", Math.max(0, Math.min(1, params.strength)));
        }
        await nextFrames(2);
        return makeState();
      }

      if (method === "set_audio") {
        if (typeof params.muted === "boolean") {
          setAudioMuted(params.muted);
          if (!params.muted) audioCtlRef.current?.unlock();
        }
        if (typeof params.sourceVolume === "number") {
          setSourceVolume(Math.max(0, Math.min(1, params.sourceVolume)));
        }
        if (typeof params.ambience === "string") {
          const amb = params.ambience.trim() as AmbienceId;
          if (!AMBIENCE_IDS.includes(amb)) {
            throw new Error(`Unknown ambience "${amb}". Valid: ${AMBIENCE_IDS.join(", ")}`);
          }
          act.selectAmbience(amb);
        }
        if (typeof params.ambienceVolume === "number") {
          setAmbienceVolume(Math.max(0, Math.min(1, params.ambienceVolume)));
        }
        if (typeof params.musicVolume === "number") {
          setMusicVolume(Math.max(0, Math.min(1, params.musicVolume)));
        }
        if (params.removeMusic) {
          act.removeMusic();
        }
        if (typeof params.musicPath === "string" && params.musicPath.trim()) {
          const host = window.vhsDesktop;
          if (!host) throw new Error("Loading local music files by path requires the VHS Studio desktop app.");
          const loaded = await host.readLocalFile(params.musicPath.trim());
          const copy = new Uint8Array(loaded.bytes.byteLength);
          copy.set(loaded.bytes);
          const file = new File([copy.buffer], loaded.name, { type: loaded.mime });
          await act.pickMusicFile(file);
        }
        await nextFrames(2);
        return makeState();
      }

      if (method === "playback") {
        if (params.undo) act.undo();
        if (params.redo) act.redo();
        if (typeof params.playing === "boolean") setPlaying(params.playing);
        if (typeof params.seek === "number") act.seekFrame(Math.max(0, Math.min(1, params.seek)));
        if (typeof params.step === "number" && params.step !== 0) {
          const dir: -1 | 1 = params.step > 0 ? 1 : -1;
          const count = Math.min(60, Math.abs(Math.round(params.step)));
          for (let i = 0; i < count; i++) act.stepFrame(dir);
        }
        if (typeof params.compareMode === "string" || typeof params.compareSplit === "number") {
          setCompare((prev) => ({
            mode: params.compareMode === "off" || params.compareMode === "wipe" || params.compareMode === "before" ? params.compareMode : prev.mode,
            split: typeof params.compareSplit === "number" ? Math.max(0.02, Math.min(0.98, params.compareSplit)) : prev.split,
          }));
        }
        if (params.view === "fit" || params.view === "fill") act.chooseView(params.view);
        if (params.quality === "fast" || params.quality === "standard" || params.quality === "sharp") {
          setQuality(applyQuality(params.quality));
        }
        if (params.lang === "zh" || params.lang === "en" || params.lang === "ja" || params.lang === "ko") {
          act.setLang(params.lang);
        }
        await nextFrames(3);
        return makeState();
      }

      if (method === "save_preset") {
        const name = String(params.name ?? "").trim();
        if (!name) throw new Error("Provide preset `name`.");
        const ok = act.savePresetNew(name);
        if (!ok) throw new Error("Cannot save preset: no filters in stack.");
        await nextFrames(1);
        return makeState();
      }

      if (method === "capture_image") {
        const kind = params.kind === "window" ? "window" : "frame";
        const format = params.format === "jpeg" || params.format === "jpg" ? "jpeg" : "png";
        const outputPath = typeof params.outputPath === "string" && params.outputPath.trim() ? params.outputPath.trim() : undefined;
        const includeImage = params.includeImage !== false;
        if (kind === "window") {
          const host = window.vhsDesktop;
          if (!host) throw new Error("Window screenshot capture requires the VHS Studio desktop app.");
          const shot = await host.captureWindowPng(outputPath);
          return {
            kind: "window",
            mime: "image/png",
            width: shot.width,
            height: shot.height,
            ...(shot.path ? { path: shot.path } : {}),
            ...(includeImage ? { base64: shot.base64 } : {}),
          };
        }
        const { blob, width, height, mime } = await b.renderStillFrame(format);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let savedPath: string | undefined;
        if (outputPath) {
          const host = window.vhsDesktop;
          if (!host) throw new Error("Saving to a local path requires the VHS Studio desktop app.");
          const written = await host.writeLocalFile(outputPath, bytes);
          savedPath = written.path;
        }
        return {
          kind: "frame",
          mime,
          width,
          height,
          bytes: bytes.byteLength,
          ...(savedPath ? { path: savedPath } : {}),
          ...(includeImage ? { base64: bytesToBase64(bytes) } : {}),
        };
      }

      if (method === "export_video") {
        if (b.running) throw new Error("An export is already in progress.");
        const host = window.vhsDesktop;
        const outputPath = typeof params.outputPath === "string" && params.outputPath.trim() ? params.outputPath.trim() : "";
        if (!outputPath) throw new Error("Provide `outputPath` for the exported video file.");
        if (!host) throw new Error("Direct export to local file path requires the VHS Studio desktop app.");
        const m = await loadExport();
        const ability = m.canExport();
        if (!ability.ok) throw new Error(ability.why);
        const requestedLong = Number(params.size ?? S.qualityLong(b.quality));
        const long = (EXPORT_SIZES as readonly number[]).includes(requestedLong) ? requestedLong : 1280;
        const dim = S.exportSize(long, b.aspect);
        const clipLen = footageLengthOf(b.footage) || 5;
        const from = Math.max(0, Number(params.from ?? 0));
        const defaultTo = Math.min(clipLen, from + EXPORT_MAX_SECONDS);
        const to = Math.max(from + 0.2, Math.min(clipLen, from + EXPORT_MAX_SECONDS, Number(params.to ?? defaultTo)));
        const wantSound = params.sound !== false;
        const hasSourceSound = Boolean(b.footage.upload?.audio);
        const hasAmb = b.exportAudioMix.ambience !== "off" && b.exportAudioMix.ambienceVolume > 0.001;
        const hasMusic = Boolean(b.exportAudioMix.musicFile && b.exportAudioMix.musicVolume > 0.001);
        const hasAnySound = hasSourceSound || hasAmb || hasMusic;
        const resolvedMix =
          wantSound && hasAnySound && (hasAmb || hasMusic || (hasSourceSound && b.exportAudioMix.sourceVolume < 0.995))
            ? { ...b.exportAudioMix, includeSource: hasSourceSound }
            : undefined;
        const frames = Math.max(1, Math.round((to - from) * FPS_OUT));
        const ctl = new AbortController();
        setBridgeExport({ progress: { stage: "preparing", frame: 0, frames }, ctl });
        await nextFrames(3);
        try {
          const result = await m.exportVideo(
            {
              footage: b.footage,
              engine: b.engineLayers,
              reel: b.reelLayers,
              width: dim.width,
              height: dim.height,
              from,
              to,
              sound: wantSound && hasAnySound,
              audioMix: resolvedMix,
              signal: ctl.signal,
              onProgress: (p) => setBridgeExport((prev) => (prev && prev.ctl === ctl ? { ...prev, progress: p } : prev)),
            },
            SIDES,
          );
          const bytes = new Uint8Array(await result.blob.arrayBuffer());
          const ext = result.name.split(".").pop()?.toLowerCase() || (result.mime.includes("webm") ? "webm" : "mp4");
          const saved = await host.saveVideoFile(outputPath, bytes, ext);
          return {
            path: saved.path,
            bytes: saved.bytes,
            width: result.width,
            height: result.height,
            frames: result.frames,
            seconds: Number((result.frames / FPS_OUT).toFixed(2)),
            sound: result.sound,
            transcoded: Boolean(saved.transcoded),
            note: [result.note, saved.note].filter(Boolean).join(" ") || undefined,
          };
        } finally {
          setBridgeExport(null);
        }
      }

      throw new Error(`Unknown VHS Studio bridge method: "${method}".`);
    });
  }, []);

  return (
    <div className={cls("app", phone && "is-phone", exportOpen && "is-exporting")} data-tab={tab}>
      <header className="top" data-top="">
        <div className="brand">
          <Cassette />
          <div className="wordmark">VHS.STUDIO</div>
        </div>
        <div className="top-actions">
          <div className="top-history" role="group" aria-label={`${ui.undo} / ${ui.redo}`}>
            <button type="button" className="bar top-icon-btn" data-undo="" disabled={running || histMeta.undo === 0} aria-label={ui.undo} title={ui.undoTitle} onClick={undo}>
              <HistoryIcon dir="undo" />
            </button>
            <button type="button" className="bar top-icon-btn" data-redo="" disabled={running || histMeta.redo === 0} aria-label={ui.redo} title={ui.redoTitle} onClick={redo}>
              <HistoryIcon dir="redo" />
            </button>
          </div>
          {langPicker}
          {phone ? null : qualityPicker}
          <BarButton onClick={up.pick} disabled={running || up.reading} data={{ "data-upload": "" }} label={ui.uploadLabel} title={ui.uploadTitle}>
            {ui.upload}
          </BarButton>
          <BarButton primary pressed={exportOpen} onClick={toggleExport} disabled={running} data={{ "data-export-open": "" }}>
            {ui.export}
          </BarButton>
        </div>
      </header>

      <div className="left" data-left="" inert={running}>
        <LayersPanel
          cat={CAT}
          ids={stableIds}
          selected={screen.selected}
          idle={idle}
          disabled={disabledSet}
          drag={drag}
          overPicture={overPicture}
          message={message}
          touch={touch}
          onSelect={selectLayerForPanel}
          onToggleMute={toggleMuteLayer}
          onRemove={removeLayer}
          onClear={clear}
          onReset={reset}
          onAdd={add}
          onMove={moveLayer}
          onDrag={setDrag}
        />
        <PresetsPanel
          presets={presets}
          curated={CURATED_PRESETS}
          activeId={activePresetId}
          activeCuratedId={activeCuratedId}
          canSave={stableIds.length > 0}
          defaultName={defaultPresetLabel}
          onApply={applyPreset}
          onApplyCurated={applyCurated}
          onSaveNew={savePresetNew}
          onOverwrite={overwritePreset}
          onDelete={removePreset}
          onExport={exportPresets}
          onImport={importPresets}
        />
        <aside className="panel panel-list">
          <EffectList
            groups={GROUPS}
            all={EFFECTS.length}
            visible={visible}
            applied={applied}
            selected={screen.selected}
            filter={filter}
            onFilter={setFilter}
            onShow={show}
            onAdd={addFromList}
            onDrag={setDrag}
          />
        </aside>
        {phone ? null : credit}
      </div>

      <main className="centre">
        <Stage
          engine={SIDES.engine}
          reel={SIDES.reel}
          engineLayers={engineLayers}
          reelLayers={reelLayers}
          footage={footage}
          playing={playing}
          onPlay={() => setPlaying((p) => !p)}
          mount={mount}
          taking={drag?.kind === "row"}
          onOver={setOverPicture}
          onDrop={(id) => {
            setDrag(null);
            add(id);
          }}
          dropped={fromDrop}
          accepts={rowDragged}
          aspect={aspect}
          exporting={
            exp.state.phase === "running" ? (
              <ExportRunning state={exp.state} onCancel={exp.cancel} />
            ) : bridgeExport ? (
              <ExportRunning
                state={{
                  phase: "running",
                  run: 0,
                  job: { footage, engine: engineLayers, reel: reelLayers, width: 1280, height: 720, from: 0, to: 1, sound: false },
                  progress: bridgeExport.progress,
                  left: null,
                }}
                onCancel={() => bridgeExport.ctl.abort()}
              />
            ) : null
          }
          view={view}
          onView={phone ? undefined : chooseView}
          onCropped={setCut}
          reading={up.reading}
          compare={compare}
          onCompareChange={setCompare}
          onStep={stepFrame}
          onSeek={seekFrame}
          onSnapshot={() => void captureStill("png")}
          capturing={capturing}
          audio={{
            muted: audioMuted,
            onToggleMute: toggleAudioMute,
            sourceVolume,
            onSourceVolume: (v) => {
              setSourceVolume(v);
              if (v > 0.001 && audioMuted) {
                setAudioMuted(false);
                audioCtlRef.current?.unlock();
              }
            },
            hasSourceAudio: Boolean(footage.upload?.audio),
            ambience,
            onAmbience: selectAmbience,
            ambienceVolume,
            onAmbienceVolume: (v) => {
              setAmbienceVolume(v);
              if (v > 0.001 && audioMuted) {
                setAudioMuted(false);
                audioCtlRef.current?.unlock();
              }
            },
            music,
            onPickMusic: (f) => void pickMusicFile(f),
            onRemoveMusic: removeMusic,
            musicVolume,
            onMusicVolume: (v) => {
              setMusicVolume(v);
              if (v > 0.001 && audioMuted) {
                setAudioMuted(false);
                audioCtlRef.current?.unlock();
              }
            },
            loadingMusic,
          }}
          engineCtlRef={engineCtlRef}
          reelCtlRef={reelCtlRef}
          untreatedCtlRef={untreatedCtlRef}
        />
      </main>

      {phone && !exportOpen ? (
        <nav className="tabs" role="tablist" aria-label={ui.panelsLabel} data-tabs="">
          {(["footage", "filters", "settings"] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} className={cls("tab", tab === t && "is-on")} data-tab-button={t} onClick={() => setTab(t)}>
              {ui.tabs[t]}
            </button>
          ))}
        </nav>
      ) : null}

      <aside className="panel panel-side">
        {exportOpen ? (
          <ExportPanel
            state={exp.state}
            ability={exp.ability}
            footage={footage}
            engine={engineLayers}
            reel={reelLayers}
            long={S.qualityLong(quality)}
            aspect={aspect}
            cropped={cut}
            audioMix={exportAudioMix}
            onStart={exp.start}
            onExportStill={(fmt) => void captureStill(fmt)}
            capturingStill={capturing}
            onBack={closeExport}
            onRetry={exp.retry}
            onClose={closeExport}
          />
        ) : (
          <>
            <section className="side-footage" data-chosen={chosenId ?? ""}>
              <FootagePicker
                all={CAT.footage}
                allowed={allowed}
                why={noFootage}
                value={footage.id}
                onChange={setFootage}
                reading={up.reading}
                onUpload={pickUpload}
                onRemove={removeUpload}
                folded={folded && !phone}
                onFold={setFolded}
                blocked={running}
              />
              {phone ? qualityPicker : null}
            </section>
            <section className="side-settings">{settingsPart}</section>
          </>
        )}
      </aside>

      {phone ? credit : null}
      {up.picker}
      <DropOverlay on={up.over} blocked={running} />
    </div>
  );
};

const Arrow: React.FC<{ left?: boolean }> = ({ left }) => (
  <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden="true" focusable="false">
    <path d={left ? "M11 5H1.5M5 1L1 5l4 4" : "M1 5h9.5M7 1l4 4-4 4"} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const HistoryIcon: React.FC<{ dir: "undo" | "redo" }> = ({ dir }) => (
  <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
    {dir === "undo" ? (
      <path d="M4.8 4.2L2.2 6.8l2.6 2.6M2.6 6.8H8.5a3.3 3.3 0 0 1 0 6.6H6.5" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
    ) : (
      <path d="M9.2 4.2l2.6 2.6-2.6 2.6M11.4 6.8H5.5a3.3 3.3 0 0 0 0 6.6h2" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
    )}
  </svg>
);

/** One parameter of the selected filter: a slider, a dropdown or a switch. */
const Control: React.FC<{
  p: EffectMeta["params"][number];
  label: string;
  hint?: string;
  optionLabel: (label: string) => string;
  value: Params[string];
  modified?: boolean;
  onChange: (v: Params[string]) => void;
}> = ({ p, label, hint, optionLabel, value, modified, onChange }) => {
  if (p.type === "toggle") return <Switch label={label} on={Boolean(value)} onChange={onChange} title={hint} modified={modified} data={{ "data-param": p.key, "data-kind": "toggle" }} />;
  if (p.type === "select")
    return (
      <Dropdown
        label={label}
        value={String(value)}
        choices={p.options.map((o) => ({ value: o.value, label: optionLabel(o.label) }))}
        onChange={onChange}
        title={hint}
        modified={modified}
        data={{ "data-param": p.key, "data-kind": "select" }}
      />
    );
  return <Slider p={p} label={label} hint={hint} value={Number(value)} modified={modified} onChange={onChange} />;
};

/**
 * Another quality, in place: its query is written into the address (everything else in it kept)
 * with history.replaceState, and the caller renders again; the sides read the address on every render
 * or frame (types.ts, ViewProps), so nothing reloads and the visitor's video stays. The choice is
 * noted for this tab, so that index.html's first script leaves a phone at what was chosen after a
 * reload. Returns the quality now in the address.
 */
const applyQuality = (v: S.QualityId): S.QualityId | "custom" => {
  try {
    window.sessionStorage.setItem("vhs-quality", v);
  } catch {
    // no storage: a phone may start at Fast again after a reload
  }
  const search = S.withQuality(window.location.search, v);
  try {
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${search}${window.location.hash}`);
  } catch {
    // refused (too many writes in a short time): the address keeps the quality it had
  }
  return S.qualityOf(window.location.search);
};

/** Width over height of what a side draws for these layers on this footage; 16:9 when it does not say. */
const aspectOf = (side: Side, layers: Layer[], footage: FootageDef) => {
  try {
    const a = side.aspect?.(layers, footage);
    return typeof a === "number" && Number.isFinite(a) && a > 0 ? a : 16 / 9;
  } catch (e) {
    console.error(e);
    return 16 / 9;
  }
};

const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <I18nProvider>
      <App />
    </I18nProvider>,
  );
