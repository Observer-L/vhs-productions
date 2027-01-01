import type { AmbienceId, MusicTrack } from "./types";

/**
 * Studio audio engine for VHS Studio:
 *   1. Five procedurally synthesized, seamlessly looping vintage tape / analogue ambiences
 *      (VHS tape hiss, CRT tube hum, Super 8 projector, Vinyl & midnight rain, MiniDV camcorder),
 *      rendered deterministically into stereo AudioBuffers and shared identically between live
 *      Web Audio playback and OfflineAudioContext video export mixing.
 *   2. Local soundtrack / music loading & synchronized preview playback.
 *   3. Click-free gain ramping, master soft-limiting, and browser autoplay unlock.
 */

export const AMBIENCE_IDS: readonly AmbienceId[] = ["off", "vhs-hiss", "crt-hum", "projector", "vinyl-rain", "camcorder"] as const;

export const AMBIENCE_ICONS: Record<AmbienceId, string> = {
  off: "🔇",
  "vhs-hiss": "📼",
  "crt-hum": "📺",
  projector: "🎞️",
  "vinyl-rain": "🌧️",
  camcorder: "📹",
};

const AUDIO_ENDINGS = /\.(mp3|wav|m4a|aac|ogg|oga|opus|flac|weba|webm|mp4)$/i;
export const looksLikeAudio = (f: File) =>
  f.type ? f.type.startsWith("audio/") || f.type === "video/mp4" || f.type === "video/webm" || (f.type === "application/octet-stream" && AUDIO_ENDINGS.test(f.name)) : AUDIO_ENDINGS.test(f.name);

const clamp01 = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

/** Fast deterministic PRNG so stereo ambience loops sound organic and stay reproducible across preview & export. */
const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** One-pole lowpass coefficient for cutoff frequency `fc` at sample rate `sr`. */
const lpCoeff = (fc: number, sr: number) => 1 - Math.exp((-2 * Math.PI * fc) / sr);

/** Render a single mono channel of a vintage tape / analogue ambience of length `total` samples. */
const synthAmbienceChannel = (id: Exclude<AmbienceId, "off">, total: number, sr: number, ch: number): Float32Array => {
  const out = new Float32Array(total);
  const rand = mulberry32((ch + 1) * 0x9e3779b1 ^ id.split("").reduce((acc, c) => (acc * 31 + c.charCodeAt(0)) | 0, 17));
  const white = () => rand() * 2 - 1;
  const twoPi = Math.PI * 2;
  const phaseOffset = ch * 1.17;

  // Paul Kellet pink-noise state
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  const pink = () => {
    const w = white();
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    const p = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
    return p;
  };

  if (id === "vhs-hiss") {
    const aLp = lpCoeff(6800, sr);
    const aHp = lpCoeff(170, sr);
    const aCrackle = lpCoeff(3600, sr);
    let lp = 0, hp = 0, crackleEnv = 0, crackleLp = 0;
    const crackleDecay = Math.exp(-1 / (0.0028 * sr));
    for (let i = 0; i < total; i++) {
      const t = i / sr;
      const raw = pink() * 0.72 + white() * 0.28;
      lp += aLp * (raw - lp);
      hp += aHp * (lp - hp);
      const hiss = lp - hp;
      // Gentle tape transport flutter + capstan hum
      const flutter = 1 + 0.08 * Math.sin(twoPi * 0.55 * t + phaseOffset) + 0.045 * Math.sin(twoPi * 1.42 * t + ch * 0.6);
      const hum = 0.022 * Math.sin(twoPi * 60 * t + ch * 0.12) + 0.011 * Math.sin(twoPi * 120 * t + 0.4) + 0.005 * Math.sin(twoPi * 180 * t);
      if (rand() < 3.4 / sr) crackleEnv = 0.18 + rand() * 0.28;
      crackleEnv *= crackleDecay;
      crackleLp += aCrackle * (white() * crackleEnv - crackleLp);
      out[i] = Math.tanh((hiss * 0.34 * flutter + hum + crackleLp * 0.42) * 1.15);
    }
    return out;
  }

  if (id === "crt-hum") {
    const aAir = lpCoeff(3200, sr);
    const aAirHp = lpCoeff(240, sr);
    let airLp = 0, airHp = 0, whinePhase = ch * 0.5;
    for (let i = 0; i < total; i++) {
      const t = i / sr;
      const p = pink();
      airLp += aAir * (p - airLp);
      airHp += aAirHp * (airLp - airHp);
      const chassisAir = (airLp - airHp) * 0.11;
      // Classic 60Hz mains + 120Hz rectifier + warm transformer harmonics
      const swell = 1 + 0.04 * Math.sin(twoPi * 0.25 * t + phaseOffset);
      const hum =
        (0.085 * Math.sin(twoPi * 60 * t + ch * 0.08) +
          0.052 * Math.sin(twoPi * 120 * t + 0.7 + ch * 0.15) +
          0.022 * Math.sin(twoPi * 180 * t + 1.3) +
          0.01 * Math.sin(twoPi * 240 * t + 0.3)) *
        swell;
      // Softened nostalgic flyback coil whine (tamed ~9.8kHz & very low level so it stays pleasant)
      const freq = 9850 + 4.5 * Math.sin(twoPi * 0.3 * t + ch * 0.4);
      whinePhase += (twoPi * freq) / sr;
      const whine = 0.0095 * Math.sin(whinePhase);
      out[i] = Math.tanh((hum + chassisAir + whine) * 1.2);
    }
    return out;
  }

  if (id === "projector") {
    // 18 fps Super 8 film shutter + claw click train + reel motor whirr
    const aHiss = lpCoeff(4500, sr);
    const aClickLp = lpCoeff(2900, sr);
    const aClickHp = lpCoeff(700, sr);
    const stepSamples = sr / 18;
    const clickDecay = Math.exp(-1 / (0.0042 * sr));
    const thumpDecay = Math.exp(-1 / (0.0095 * sr));
    let nextTick = Math.floor(stepSamples * 0.3);
    let clickEnv = 0, thumpEnv = 0, thumpPhase = 0, thumpFreq = 390;
    let hissLp = 0, cLp = 0, cHp = 0;
    for (let i = 0; i < total; i++) {
      const t = i / sr;
      if (i >= nextTick) {
        const jitter = (rand() - 0.5) * 0.0022 * sr;
        nextTick = Math.floor(i + stepSamples + jitter);
        const accent = 0.72 + rand() * 0.52;
        clickEnv = 0.52 * accent;
        thumpEnv = 0.14 * accent;
        thumpFreq = 340 + rand() * 140;
        thumpPhase = 0;
      }
      clickEnv *= clickDecay;
      thumpEnv *= thumpDecay;
      thumpPhase += (twoPi * thumpFreq) / sr;
      const clickNoise = white() * clickEnv;
      cLp += aClickLp * (clickNoise - cLp);
      cHp += aClickHp * (cLp - cHp);
      const click = (cLp - cHp) * 0.85 + Math.sin(thumpPhase) * thumpEnv;
      hissLp += aHiss * (pink() - hissLp);
      const motor =
        0.045 * Math.sin(twoPi * 90 * t + ch * 0.25) +
        0.024 * Math.sin(twoPi * 180 * t + 0.8) +
        0.014 * Math.sin(twoPi * 270 * t + 1.5);
      const wow = 1 + 0.06 * Math.sin(twoPi * 1.1 * t + phaseOffset);
      out[i] = Math.tanh((click + motor * wow + hissLp * 0.14) * 1.1);
    }
    return out;
  }

  if (id === "vinyl-rain") {
    // Cozy midnight rain bed + warm vinyl surface crackle & delicate dust pops
    const aRain = lpCoeff(1950, sr);
    const aDrop = lpCoeff(4200, sr);
    const aPop = lpCoeff(3100, sr);
    const aRumble = lpCoeff(95, sr);
    const crackleDecay = Math.exp(-1 / (0.0014 * sr));
    const popDecay = Math.exp(-1 / (0.0038 * sr));
    let rainLp = 0, dropLp = 0, popLp = 0, rumbleLp = 0;
    let crackleEnv = 0, popEnv = 0;
    for (let i = 0; i < total; i++) {
      const t = i / sr;
      const p = pink();
      rainLp += aRain * (p - rainLp);
      const breeze = 0.84 + 0.16 * Math.sin(twoPi * 0.11 * t + phaseOffset) + 0.08 * Math.sin(twoPi * 0.27 * t + ch);
      // Soft occasional raindrop shimmer
      const dropTrig = rand() < 16 / sr ? (0.05 + rand() * 0.1) * white() : 0;
      dropLp += aDrop * (dropTrig - dropLp);
      // Fine vinyl crackle + mellow warm pops
      if (rand() < 11 / sr) crackleEnv = Math.max(crackleEnv, 0.09 + rand() * 0.14);
      if (rand() < 1.8 / sr) popEnv = Math.max(popEnv, 0.28 + rand() * 0.36);
      crackleEnv *= crackleDecay;
      popEnv *= popDecay;
      const dust = white() * crackleEnv + (white() * 0.6 + 0.4) * popEnv;
      popLp += aPop * (dust - popLp);
      rumbleLp += aRumble * (p - rumbleLp);
      out[i] = Math.tanh((rainLp * 0.36 * breeze + dropLp * 0.55 + popLp * 0.32 + rumbleLp * 0.16) * 1.15);
    }
    return out;
  }

  // "camcorder": MiniDV pre-amp room tone + helical-scan drum whirr + handheld low rumble + micro servo ticks
  const aRoomLp = lpCoeff(4400, sr);
  const aRoomHp = lpCoeff(220, sr);
  const aWind = lpCoeff(115, sr);
  const servoDecay = Math.exp(-1 / (0.032 * sr));
  let roomLp = 0, roomHp = 0, windLp = 0;
  let servoEnv = 0, servoPhase = 0, servoFreq = 1650;
  for (let i = 0; i < total; i++) {
    const t = i / sr;
    const p = pink();
    roomLp += aRoomLp * (p - roomLp);
    roomHp += aRoomHp * (roomLp - roomHp);
    const room = (roomLp - roomHp) * 0.28;
    windLp += aWind * (p - windLp);
    const windSwell = 0.6 + 0.4 * Math.sin(twoPi * 0.19 * t + phaseOffset) + 0.2 * Math.sin(twoPi * 0.47 * t);
    const wind = windLp * 0.38 * windSwell;
    // MiniDV spinning head drum subtle hum
    const drum = 0.018 * Math.sin(twoPi * 240 * t + ch * 0.3) + 0.008 * Math.sin(twoPi * 720 * t + 0.9);
    // Occasional tiny autofocus micro-servo chirp
    if (rand() < 0.32 / sr) {
      servoEnv = 0.045 + rand() * 0.03;
      servoFreq = 1350 + rand() * 750;
      servoPhase = 0;
    }
    servoEnv *= servoDecay;
    servoPhase += (twoPi * (servoFreq + servoEnv * 600)) / sr;
    const servo = Math.sin(servoPhase) * servoEnv;
    out[i] = Math.tanh((room + wind + drum + servo) * 1.15);
  }
  return out;
};

/**
 * Create a seamlessly looping stereo AudioBuffer for the chosen tape ambience.
 * Crossfades an extra 0.6 s tail into the head using equal-power cosine/sine curves so looping is 100% click-free.
 */
export const renderAmbienceBuffer = (ctx: BaseAudioContext, id: Exclude<AmbienceId, "off">, loopSeconds = 10): AudioBuffer => {
  const sr = ctx.sampleRate || 48000;
  const fadeSec = Math.min(0.6, loopSeconds * 0.25);
  const loopSamples = Math.max(Math.round(sr * loopSeconds), 2048);
  const fadeSamples = Math.max(64, Math.min(Math.round(sr * fadeSec), Math.floor(loopSamples / 3)));
  const totalSamples = loopSamples + fadeSamples;
  const buf = ctx.createBuffer(2, loopSamples, sr);

  for (let ch = 0; ch < 2; ch++) {
    const raw = synthAmbienceChannel(id, totalSamples, sr, ch);
    const dst = buf.getChannelData(ch);
    dst.set(raw.subarray(0, loopSamples));
    for (let i = 0; i < fadeSamples; i++) {
      const k = i / fadeSamples;
      const gHead = Math.sin(k * Math.PI * 0.5);
      const gTail = Math.cos(k * Math.PI * 0.5);
      dst[i] = raw[i] * gHead + raw[loopSamples + i] * gTail;
    }
  }
  return buf;
};

/** Read duration & create an object URL for a local audio soundtrack file. */
export const probeAudioFile = async (file: File): Promise<MusicTrack> => {
  const url = URL.createObjectURL(file);
  const readViaElement = () =>
    new Promise<number>((resolve, reject) => {
      const el = document.createElement("audio");
      el.preload = "metadata";
      let done = false;
      const cleanup = () => {
        el.onloadedmetadata = null;
        el.onerror = null;
        el.removeAttribute("src");
        el.load();
      };
      const timer = window.setTimeout(() => {
        if (done) return;
        done = true;
        cleanup();
        reject(new Error("Timed out reading audio metadata."));
      }, 6000);
      el.onloadedmetadata = () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        const d = el.duration;
        cleanup();
        if (Number.isFinite(d) && d > 0) resolve(d);
        else reject(new Error("Audio file has no playable duration."));
      };
      el.onerror = () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        cleanup();
        reject(new Error("This browser cannot decode this audio file."));
      };
      el.src = url;
    });

  try {
    const duration = await readViaElement();
    return { file, url, name: file.name || "audio", duration };
  } catch (e) {
    // Fallback: try Web Audio decodeAudioData (handles some WAV/OGG/MP4 edge cases cleanly)
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      let ctx: AudioContext | null = null;
      try {
        ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
        if (decoded.duration > 0) {
          return { file, url, name: file.name || "audio", duration: decoded.duration };
        }
      } catch {
        // fall through to original error
      } finally {
        ctx?.close().catch(() => undefined);
      }
    }
    URL.revokeObjectURL(url);
    throw e instanceof Error ? e : new Error("This browser cannot decode this audio file.");
  }
};

export type LiveAudioSync = {
  playing: boolean;
  muted: boolean;
  exporting: boolean;
  hidden: boolean;
  ambience: AmbienceId;
  ambienceVolume: number;
  music: MusicTrack | null;
  musicVolume: number;
};

/**
 * Live Web Audio ambience + local soundtrack preview controller.
 * Lazily instantiates AudioContext only when sound is actually needed, caches synthesized 10 s
 * ambience loops per preset, and cleans up all handles on dispose().
 */
export class LiveAudioController {
  private ctx: AudioContext | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceSrc: AudioBufferSourceNode | null = null;
  private activeAmbience: AmbienceId = "off";
  private cache = new Map<string, AudioBuffer>();
  private musicEl: HTMLAudioElement | null = null;
  private musicUrl: string | null = null;
  private lastState: LiveAudioSync | null = null;
  private disposed = false;

  private ensureContext(): AudioContext | null {
    if (this.disposed) return null;
    if (this.ctx) return this.ctx;
    const Ctor = typeof window !== "undefined" ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext : undefined;
    if (!Ctor) return null;
    try {
      const ctx = new Ctor();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -4;
      comp.knee.value = 8;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.12;

      const master = ctx.createGain();
      master.gain.value = 1;

      const ambGain = ctx.createGain();
      ambGain.gain.value = 0;

      ambGain.connect(master);
      master.connect(comp);
      comp.connect(ctx.destination);

      this.ctx = ctx;
      this.ambienceGain = ambGain;
      return ctx;
    } catch {
      return null;
    }
  }

  private getAmbienceBuffer(ctx: AudioContext, id: Exclude<AmbienceId, "off">): AudioBuffer {
    const key = `${ctx.sampleRate}:${id}`;
    let buf = this.cache.get(key);
    if (!buf) {
      buf = renderAmbienceBuffer(ctx, id, 10);
      this.cache.set(key, buf);
    }
    return buf;
  }

  private stopAmbienceNode() {
    if (!this.ambienceSrc) return;
    try {
      this.ambienceSrc.stop();
    } catch {
      // already stopped
    }
    try {
      this.ambienceSrc.disconnect();
    } catch {
      // ignore
    }
    this.ambienceSrc = null;
    this.activeAmbience = "off";
  }

  /** Call directly inside a user gesture (click/key) so browsers unlock Web Audio playback immediately. */
  unlock() {
    if (this.disposed) return;
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => undefined);
    }
    if (this.lastState) this.sync(this.lastState);
  }

  sync(state: LiveAudioSync) {
    if (this.disposed) return;
    this.lastState = state;
    const audible = state.playing && !state.muted && !state.exporting && !state.hidden;

    // 1. Tape / analogue ambience via Web Audio API
    const wantAmbience = audible && state.ambience !== "off" && state.ambienceVolume > 0.001;
    if (wantAmbience && state.ambience !== "off") {
      const ctx = this.ensureContext();
      if (ctx && this.ambienceGain) {
        if (ctx.state === "suspended") ctx.resume().catch(() => undefined);
        if (this.activeAmbience !== state.ambience || !this.ambienceSrc) {
          this.stopAmbienceNode();
          const src = ctx.createBufferSource();
          src.buffer = this.getAmbienceBuffer(ctx, state.ambience);
          src.loop = true;
          src.connect(this.ambienceGain);
          src.start();
          this.ambienceSrc = src;
          this.activeAmbience = state.ambience;
        }
        this.ambienceGain.gain.setTargetAtTime(clamp01(state.ambienceVolume), ctx.currentTime, 0.04);
      }
    } else if (this.ctx && this.ambienceGain) {
      this.ambienceGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
      if (state.ambience === "off") this.stopAmbienceNode();
    }

    // 2. Local custom music track via streaming HTMLAudioElement
    if (!state.music) {
      if (this.musicEl) {
        this.musicEl.pause();
        this.musicEl.removeAttribute("src");
        this.musicEl.load();
        this.musicUrl = null;
      }
      return;
    }

    if (!this.musicEl && typeof document !== "undefined") {
      const el = document.createElement("audio");
      el.loop = true;
      el.preload = "auto";
      this.musicEl = el;
    }
    const el = this.musicEl;
    if (!el) return;

    if (this.musicUrl !== state.music.url) {
      this.musicUrl = state.music.url;
      el.src = state.music.url;
      el.currentTime = 0;
    }
    const vol = clamp01(state.musicVolume);
    el.volume = vol;
    el.muted = !audible || vol <= 0.001;
    if (audible && vol > 0.001) {
      if (el.paused) el.play().catch(() => undefined);
    } else if (!el.paused) {
      el.pause();
    }
  }

  /** Keep custom music aligned when the visitor scrubs or resets the timeline. */
  seekMusic(seconds: number) {
    const el = this.musicEl;
    const track = this.lastState?.music;
    if (!el || !track || !(track.duration > 0.1) || el.readyState < 1) return;
    const target = ((seconds % track.duration) + track.duration) % track.duration;
    if (Math.abs(el.currentTime - target) > 0.15) {
      try {
        el.currentTime = target;
      } catch {
        // ignore seek errors before metadata is ready
      }
    }
  }

  dispose() {
    this.disposed = true;
    this.stopAmbienceNode();
    this.cache.clear();
    if (this.musicEl) {
      this.musicEl.pause();
      this.musicEl.removeAttribute("src");
      this.musicEl.load();
      this.musicEl = null;
      this.musicUrl = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
      this.ctx = null;
      this.ambienceGain = null;
    }
  }
}
