import { unpackScan } from "../video/scan";
import { PICKUP_MODE } from "../video/treat";
import { customLutVersion, identityLut, resolveLut } from "./lut";
import { createScanner, type Scanner } from "./scan";
import { createPickup } from "./pickup-engine";
import { FOIL, PIC, SIGNAL, VERT, VIDEO, down, final, focus, room, tube, up, warp } from "./shaders";
import type { DubInput } from "./dub-deck";
import { createDubStage, type DubStage } from "./dub-stage";

/** Numbers for a shader. All of them; see `look.ts` for what they mean. */
export type Uniforms = Record<string, number | number[]>;

/** A place the tube is shown in: the name of its photograph, and the numbers of the pass that lays the tube into its screens. */
export type RoomInput = { photo: string; uniforms: Uniforms };

/** One shot's worth of a frame: what is drawn on the tube, what lies under it, and how it is filmed. */
export type SceneInput = {
  /** The vector layer: a 2D canvas the size of the signal, transparent where nothing is drawn. */
  vec: HTMLCanvasElement;
  /** One frame of footage, or null. */
  plate: TexImageSource | null;
  /** The frame of footage before it, for an instrument that does not let go of a picture at once (null: the same frame). */
  before?: TexImageSource | null;
  /** The flowing foil in place of footage: its numbers, or null. */
  fluid: Uniforms | null;
  /** The frame of footage is played through an instrument first (see ../video/treat.ts): its numbers, or null. */
  video?: Uniforms | null;
  signal: Uniforms;
  tube: Uniforms;
  focus: Uniforms;
  /** The tube is not filmed itself: it is shown in the screens of a photographed place. */
  room?: RoomInput | null;
  /** What lies under the vectors is first copied tape to tape (see dub-deck.ts), or null. */
  dub?: DubInput | null;
};

export type FrameInput = {
  a: SceneInput;
  /** The shot that is arriving, while a transition shows both. */
  b: SceneInput | null;
  /** What the lens does between them, or to `a` alone; null: nothing. */
  warp: Uniforms | null;
  /** Weight of each level of the bloom pyramid, finest first. */
  bloom: number[];
  final: Uniforms;
  /** Optional active 3D LUT id ("kodak2383", "fuji3513", ..., "custom", or "none"). */
  lutId?: string;
};

const LEVELS = 7;
const TAPS = 14;
const INTS = new Set(["uPlateFx", "uMaskType", "uKind", "uCount", "uMode", "uCompare"]);

type Target = { fbo: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number; mipFilter?: boolean };

export type Engine = {
  render: (input: FrameInput) => void;
  /** The foil of the artwork, which the flowing foil is made of. */
  setImage: (which: "holo", img: TexImageSource) => void;
  /** A photograph of a place, by name. */
  setPhoto: (name: string, img: TexImageSource) => void;
  /** GPU-native Before/After compare overlay: mode 0 = off, 1 = split wipe, 2 = full raw; split in 0..1. */
  setCompare: (mode: 0 | 1 | 2, split: number) => void;
  hdr: boolean;
};

/**
 * The WebGL side of the film. It is the engine of the CRT film (signal, tube, focus, bloom, final)
 * with four things added: the flowing foil can be drawn and fed to the tube in place of footage;
 * a frame of footage can be played through an instrument before the tube gets it; the tube can
 * be drawn square on into a buffer of its own and shown in the screens of a photographed place;
 * and two shots can be drawn for one frame and passed through the warp, which is how the film
 * gets from one to the other. Nothing is kept from one frame to the next.
 */
export const createEngine = (canvas: HTMLCanvasElement, W: number, H: number, SW: number, SH: number): Engine => {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  if (!gl) throw new Error("This film needs WebGL 2. Render with --gl=angle (or --gl=swangle on a machine without a GPU).");
  canvas.width = W;
  canvas.height = H;

  const hdr = Boolean(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
  gl.getExtension("OES_texture_float_linear");

  const compile = (type: number, src: string, name: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(`Shader "${name}" did not compile:\n${gl.getShaderInfoLog(sh)}`);
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT, "vertex");
  const program = (src: string, name: string) => {
    const p = gl.createProgram()!;
    gl.attachShader(p, vs);
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, src, name));
    gl.bindAttribLocation(p, 0, "aPos");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Shader "${name}" did not link:\n${gl.getProgramInfoLog(p)}`);
    const locs = new Map<string, WebGLUniformLocation | null>();
    const loc = (u: string) => {
      if (!locs.has(u)) locs.set(u, gl.getUniformLocation(p, u));
      return locs.get(u)!;
    };
    const set = (values: Uniforms) => {
      for (const k in values) {
        const l = loc(k);
        if (!l) continue;
        const v = values[k];
        if (typeof v === "number") {
          if (INTS.has(k)) gl.uniform1i(l, v);
          else gl.uniform1f(l, v);
        } else if (v.length === 2) gl.uniform2f(l, v[0], v[1]);
        else if (v.length === 3) gl.uniform3f(l, v[0], v[1], v[2]);
        else if (v.length === 4) gl.uniform4f(l, v[0], v[1], v[2], v[3]);
        // longer than that: a list of fours (the screens of a place)
        else gl.uniform4fv(l, v);
      }
    };
    const tex = (u: string, unit: number, t: WebGLTexture) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(loc(u), unit);
    };
    const tex3D = (u: string, unit: number, t: WebGLTexture) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_3D, t);
      gl.uniform1i(loc(u), unit);
    };
    return { p, set, tex, tex3D };
  };

  const pSignal = program(SIGNAL, "signal");
  const pTube = program(tube(hdr), "tube");
  const pFinal = program(final(hdr), "final");
  // optional shader programs compiled lazily on first use to cut startup cost and VRAM
  let pFoilCache: ReturnType<typeof program> | null = null;
  let pVideoCache: ReturnType<typeof program> | null = null;
  let pRoomCache: ReturnType<typeof program> | null = null;
  let pFocusCache: ReturnType<typeof program> | null = null;
  let pWarpCache: ReturnType<typeof program> | null = null;
  let pDownCache: ReturnType<typeof program> | null = null;
  let pUpCache: ReturnType<typeof program> | null = null;
  const getFoilProg = () => (pFoilCache ??= program(FOIL, "foil"));
  const getVideoProg = () => (pVideoCache ??= program(VIDEO, "video"));
  const getRoomProg = () => (pRoomCache ??= program(room(hdr), "room"));
  const getFocusProg = () => (pFocusCache ??= program(focus(hdr, 64), "focus"));
  const getWarpProg = () => (pWarpCache ??= program(warp(hdr, TAPS), "warp"));
  const getDownProg = () => (pDownCache ??= program(down(hdr), "bloom down"));
  const getUpProg = () => (pUpCache ??= program(up(hdr), "bloom up"));
  // the instrument `pickup` is a chain of passes on scan lines of its own (pickup-engine.ts), allocated lazily
  const isPickup = (video: Uniforms | null | undefined) => Boolean(video) && video!.uMode === PICKUP_MODE;
  let pickup: ReturnType<typeof createPickup> | null = null;
  const getPickup = () => (pickup ??= createPickup(gl));

  const quad = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);

  const texture = (min: number, wrap: number = gl.CLAMP_TO_EDGE) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  };
  const target = (w: number, h: number, float: boolean, mips: boolean, wrap: number = gl.CLAMP_TO_EDGE): Target => {
    const tex = texture(mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, wrap);
    const levels = mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    gl.texStorage2D(gl.TEXTURE_2D, levels, float ? gl.RGBA16F : gl.RGBA8, w, h);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) throw new Error(`A ${float ? "float" : "8-bit"} buffer of ${w}x${h} could not be made on this GPU.`);
    return { fbo, tex, w, h, mipFilter: mips };
  };

  // can this GPU build mip levels of a float buffer? (the focus pass and the warp read blurred levels)
  let floatMips = true;
  if (hdr) {
    const probe = target(8, 8, true, true);
    gl.bindTexture(gl.TEXTURE_2D, probe.tex);
    while (gl.getError() !== gl.NO_ERROR);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (gl.getError() !== gl.NO_ERROR) floatMips = false;
    gl.deleteFramebuffer(probe.fbo);
    gl.deleteTexture(probe.tex);
  }

  const tSignal = target(SW, SH, false, true);
  // optional HDR / instrument targets are allocated lazily on first use so simple filters stay light on VRAM
  let tFoilCache: Target | null = null;
  let tVideoCache: Target | null = null;
  let tPicCache: Target | null = null;
  let tMixCache: Target | null = null;
  const getFoil = () => (tFoilCache ??= target(Math.round(SW / 2), Math.round(SH / 2), false, true));
  const getVideo = () => (tVideoCache ??= target(SW, SH, false, true));
  const getPic = () => (tPicCache ??= target(Math.round(SW * PIC), Math.round(SH * PIC), hdr, floatMips));
  const getMix = () => (tMixCache ??= target(W, H, hdr, false));
  let dub: DubStage | null = null;
  // an instrument can ask for its picture larger than the signal (`uVideoScale`); the scan processor does, and draws
  // it in passes of its own (scan.ts). Both are made the first time a shot asks for them
  const larger = new Map<number, Target>();
  const videoAt = (scale: number) => {
    if (scale === 1) return getVideo();
    if (!larger.has(scale)) larger.set(scale, target(Math.round(SW * scale), Math.round(SH * scale), false, true));
    return larger.get(scale)!;
  };
  let scanner: Scanner | null = null;
  // two shots can be in one frame: slot 0 `seen` is always needed; slot 1 and both `sharp` buffers are lazy
  const seenSlots: (Target | null)[] = [target(W, H, hdr, floatMips, gl.MIRRORED_REPEAT), null];
  const sharpSlots: (Target | null)[] = [null, null];
  const getSeen = (slot: number) => (seenSlots[slot] ??= target(W, H, hdr, floatMips, gl.MIRRORED_REPEAT));
  const getSharp = (slot: number) => (sharpSlots[slot] ??= target(W, H, hdr, floatMips, gl.MIRRORED_REPEAT));
  let downs: Target[] | null = null;
  let ups: Target[] | null = null;
  const ensureBloom = () => {
    if (downs && ups) return { downs, ups };
    downs = [];
    ups = [];
    for (let i = 0; i < LEVELS; i++) {
      const w = Math.max(2, Math.round(W / 2 ** (i + 1))), h = Math.max(2, Math.round(H / 2 ** (i + 1)));
      downs.push(target(w, h, hdr, false));
      ups.push(target(w, h, hdr, false));
    }
    return { downs, ups };
  };

  const black = new Uint8Array([0, 0, 0, 255]);
  const tBlack = texture(gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, black);
  // 3D LUT texture (initialized with tiny 2x2x2 identity so sampler3D is always valid on every GPU)
  const tLut = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_3D, tLut);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
  const idLut = identityLut();
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, idLut.size, idLut.size, idLut.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, idLut.data);
  let activeLutKey = "none";
  let activeLutSize = idLut.size;
  const syncLut = (lutId: string | undefined): number => {
    const want = lutId || "none";
    const key = want === "custom" ? `custom:${customLutVersion()}` : want;
    if (key === activeLutKey) return activeLutSize;
    const data = resolveLut(want);
    activeLutKey = key;
    if (!data) {
      activeLutSize = 0;
      return 0;
    }
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_3D, tLut);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, data.size, data.size, data.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data.data);
    activeLutSize = data.size;
    return activeLutSize;
  };
  let compareMode: 0 | 1 | 2 = 0;
  let compareSplit = 0.5;
  let rawAspect = W / H;
  let rawAvailable = false;
  const setCompare = (mode: 0 | 1 | 2, split: number) => {
    compareMode = mode;
    compareSplit = Math.max(0, Math.min(1, split));
  };
  const tVec = texture(gl.LINEAR);
  const tPlate = texture(gl.LINEAR_MIPMAP_LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, black);
  gl.generateMipmap(gl.TEXTURE_2D);
  const tBefore = texture(gl.LINEAR_MIPMAP_LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, black);
  gl.generateMipmap(gl.TEXTURE_2D);
  // track allocated texture dimensions and last uploaded immutable/timed source to reuse storage via texSubImage2D
  let vecW = 0, vecH = 0;
  let lastEmptyVec: HTMLCanvasElement | null = null;
  let plateW = 1, plateH = 1;
  let lastPlateRef: TexImageSource | null = null;
  let lastPlateTime = NaN;
  let beforeW = 1, beforeH = 1;
  let lastBeforeRef: TexImageSource | null = null;
  let lastBeforeTime = NaN;
  const sourceDims = (img: TexImageSource): [number, number] => {
    const q = img as { naturalWidth?: number; videoWidth?: number; width?: number; naturalHeight?: number; videoHeight?: number; height?: number };
    return [q.videoWidth || q.naturalWidth || q.width || 0, q.videoHeight || q.naturalHeight || q.height || 0];
  };
  const uploadSource = (
    tex: WebGLTexture,
    img: TexImageSource,
    prevW: number,
    prevH: number,
    prevRef: TexImageSource | null,
    prevTime: number,
  ): [number, number, TexImageSource, number] => {
    const isVideo = typeof HTMLVideoElement !== "undefined" && img instanceof HTMLVideoElement;
    const isImg = typeof HTMLImageElement !== "undefined" && img instanceof HTMLImageElement;
    // Never cache currentTime while a <video> is mid-seek: currentTime updates synchronously before the new frame decodes.
    const seeking = isVideo && img.seeking;
    const t = isVideo && !seeking ? img.currentTime : NaN;
    if ((isImg && img === prevRef) || (isVideo && !seeking && img === prevRef && Number.isFinite(t) && t === prevTime)) {
      return [prevW, prevH, prevRef, prevTime];
    }
    const [w, h] = sourceDims(img);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (w > 0 && h > 0 && w === prevW && h === prevH) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, img);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    }
    gl.generateMipmap(gl.TEXTURE_2D);
    return [w > 0 && h > 0 ? w : 0, w > 0 && h > 0 ? h : 0, img, t];
  };
  // `set` is what the tube shader reads when it is told to sit in the CRT film's photographed set: this film never tells it to
  const images = { set: texture(gl.LINEAR), holo: texture(gl.LINEAR, gl.MIRRORED_REPEAT) };
  (["set", "holo"] as const).forEach((k) => {
    gl.bindTexture(gl.TEXTURE_2D, images[k]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([40, 40, 40, 255]));
  });
  const photos = new Map<string, { tex: WebGLTexture; w: number; h: number }>();

  const draw = (t: Target | null) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
    gl.viewport(0, 0, t ? t.w : W, t ? t.h : H);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const syncMips = (t: Target, want: boolean) => {
    const useMips = want && floatMips;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    if (t.mipFilter !== useMips) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, useMips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      t.mipFilter = useMips;
    }
    if (useMips) gl.generateMipmap(gl.TEXTURE_2D);
  };

  /** One shot, from its vectors to what the camera's focus leaves of it. */
  const scene = (input: SceneInput, slot: number, needWarpMips: boolean): Target => {
    const seen = getSeen(slot);
    // skip re-uploading the static 4x4 blank vector canvas used by the editor on every frame
    const isTinyStaticVec = input.vec.width <= 4 && input.vec.height <= 4 && input.vec === lastEmptyVec;
    if (!isTinyStaticVec) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tVec);
      if (input.vec.width > 0 && input.vec.height > 0 && input.vec.width === vecW && input.vec.height === vecH) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, input.vec);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, input.vec);
        vecW = input.vec.width;
        vecH = input.vec.height;
      }
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      lastEmptyVec = input.vec.width <= 4 && input.vec.height <= 4 ? input.vec : null;
    }

    // ---- what lies under the vectors: a frame of footage, or the foil, flowing
    let under = tPlate;
    // how many pixels across `under` has to a pixel of a 1600 x 1200 picture, for a tape that reads it: the foil is
    // drawn at half the signal's size, a plate is its own, an instrument's picture can be larger (the scan processor's
    // is 1.5 times). One scale for both axes: right for a 4:3 picture, as all of these are in this film
    let underScale = SW / 1600;
    if (input.fluid) {
      const pFoil = getFoilProg();
      const tFoil = getFoil();
      gl.useProgram(pFoil.p);
      pFoil.tex("uHolo", 0, images.holo);
      pFoil.set(input.fluid);
      draw(tFoil);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tFoil.tex);
      gl.generateMipmap(gl.TEXTURE_2D);
      under = tFoil.tex;
      underScale = tFoil.w / 1600;
    } else if (input.plate) {
      [plateW, plateH, lastPlateRef, lastPlateTime] = uploadSource(tPlate, input.plate, plateW, plateH, lastPlateRef, lastPlateTime);
      const [pw0, ph0] = sourceDims(input.plate);
      if (slot === 0 && pw0 > 0 && ph0 > 0) {
        rawAspect = pw0 / ph0;
        rawAvailable = true;
      }
      underScale = (pw0 || SW) / 1600;
      if (input.video) {
        // the frame is not shown: an instrument is played with it, and what it makes is the footage
        const made = videoAt(Number(input.video.uVideoScale ?? 1));
        const scan = input.video.uScan ? unpackScan(input.video.uScan as number[]) : null;
        const usesPickup = isPickup(input.video);
        const beforeImg = input.before ?? input.plate;
        if (scan || usesPickup) {
          // the scan processor and the camera tube of the pickup still hold some of the frame before
          [beforeW, beforeH, lastBeforeRef, lastBeforeTime] = uploadSource(tBefore, beforeImg, beforeW, beforeH, lastBeforeRef, lastBeforeTime);
        }
        const pw = pw0 || SW, ph = ph0 || SH;
        const [bw0, bh0] = sourceDims(beforeImg);
        const bw = bw0 || SW, bh = bh0 || SH;
        let src = tPlate, prev = tBefore;
        let srcSize = [pw, ph, 0], prevSize = [bw, bh, 0];
        if (input.dub?.at === "source") {
          dub ??= createDubStage(gl, SW, SH);
          const readsBefore = scan ? scan.persist > 0 : usesPickup;
          if (scan) {
            src = dub.run(tPlate, input.dub, pw / 1600, { w: 1600, h: 1200, slot: "luma", luma: true });
            srcSize = [1600, 1200, 1];
            if (readsBefore) [prev, prevSize] = [dub.run(tBefore, input.dub.before ?? input.dub, bw / 1600, { w: 1600, h: 1200, slot: "lumaBefore", luma: true }), [1600, 1200, 1]];
          } else {
            src = dub.run(tPlate, input.dub, [pw / 1600, ph / 1200], { w: pw, h: ph, slot: "source" });
            if (readsBefore) prev = dub.run(tBefore, input.dub.before ?? input.dub, [bw / 1600, bh / 1200], { w: bw, h: bh, slot: "before" });
          }
        }
        if (scan) {
          scanner ??= createScanner(gl);
          scanner.draw(scan, { tex: src, w: srcSize[0], h: srcSize[1], luma: srcSize[2] === 1 }, { tex: prev, w: prevSize[0], h: prevSize[1], luma: prevSize[2] === 1 }, made);
        } else if (usesPickup) {
          getPickup().play(input.video, src, prev, made);
        } else {
          const pVideo = getVideoProg();
          gl.useProgram(pVideo.p);
          pVideo.tex("uSrc", 0, src);
          pVideo.set(input.video);
          draw(made);
        }
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, made.tex);
        gl.generateMipmap(gl.TEXTURE_2D);
        under = made.tex;
        underScale = made.w / 1600;
      }
    }

    // ---- a tape on the picture: made when a shot first asks for one. A tape at the source has been played into the
    // instrument above; a shot with no instrument has only its picture to tape, wherever its look puts the tape
    if (input.dub && !(input.dub.at === "source" && input.plate && input.video && !input.fluid)) {
      dub ??= createDubStage(gl, SW, SH);
      under = dub.run(under, input.dub, underScale);
    }

    // ---- the signal, with its faults, and the tube
    gl.useProgram(pSignal.p);
    pSignal.tex("uVec", 0, tVec);
    pSignal.tex("uPlate", 1, under);
    pSignal.set({ uRes: [SW, SH], uPlateOn: input.plate || input.fluid ? 1 : 0, ...input.signal });
    draw(tSignal);
    gl.bindTexture(gl.TEXTURE_2D, tSignal.tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.useProgram(pTube.p);
    pTube.tex("uSig", 0, tSignal.tex);
    pTube.tex("uSet", 1, images.set);
    pTube.set({ uSigRes: [SW, SH], ...input.tube });
    if (input.room) {
      // the tube square on, and then the place with the tube in its screens
      const photo = photos.get(input.room.photo);
      if (!photo) throw new Error(`The photograph of the place "${input.room.photo}" was not loaded.`);
      const tPic = getPic();
      const pRoom = getRoomProg();
      draw(tPic);
      syncMips(tPic, true);
      gl.useProgram(pRoom.p);
      pRoom.tex("uPhoto", 0, photo.tex);
      pRoom.tex("uPic", 1, tPic.tex);
      pRoom.set({ uFrameW: W, uPhotoW: photo.w, uPhotoAspect: photo.h / photo.w, uPicW: tPic.w, ...input.room.uniforms });
    }
    draw(seen);

    // ---- focus
    const wide = (input.focus.uAperture as number) > 0.01 || (input.focus.uDefocus as number) > 0.01;
    // only generate full-res HDR mipmaps when focus or warp will sample lower mip levels
    syncMips(seen, wide || needWarpMips);
    if (!wide) return seen;
    const sharp = getSharp(slot);
    const pFocus = getFocusProg();
    gl.useProgram(pFocus.p);
    pFocus.tex("uT", 0, seen.tex);
    pFocus.set({ uPx: [1 / W, 1 / H], uMips: floatMips ? 1 : 0, ...input.tube, ...input.focus });
    draw(sharp);
    syncMips(sharp, needWarpMips);
    return sharp;
  };

  const render = (input: FrameInput) => {
    rawAvailable = false;
    const hasWarp = Boolean(input.warp);
    let src = scene(input.a, 0, hasWarp);
    if (input.warp) {
      // the warp reads both shots smeared and, the arriving one, small
      const other = input.b ? scene(input.b, 1, true) : src;
      const pWarp = getWarpProg();
      const tMix = getMix();
      gl.useProgram(pWarp.p);
      pWarp.tex("uA", 0, src.tex);
      pWarp.tex("uB", 1, other.tex);
      pWarp.set({ uPx: [1 / W, 1 / H], uMips: floatMips ? 1 : 0, ...input.warp });
      draw(tMix);
      src = tMix;
    }

    // ---- bloom: skip all 13 HDR pyramid passes when bloom and halation are both off
    const halation = Number(input.final.uHalation ?? 0);
    const bloomActive = input.bloom.some((w) => w > 1e-4);
    const hasBloom = bloomActive || halation > 1e-4;
    let bloomTex = tBlack;
    if (hasBloom) {
      const { downs: d, ups: u } = ensureBloom();
      const bWeights = bloomActive ? input.bloom : [0.03, 0.11, 0.24, 0.3, 0.19, 0.09, 0.04];
      const pDown = getDownProg();
      const pUp = getUpProg();
      gl.useProgram(pDown.p);
      let from = src;
      for (let i = 0; i < LEVELS; i++) {
        pDown.tex("uTex", 0, from.tex);
        pDown.set({ uPx: [1 / from.w, 1 / from.h] });
        draw(d[i]);
        from = d[i];
      }
      gl.useProgram(pUp.p);
      let coarse = d[LEVELS - 1];
      for (let i = LEVELS - 2; i >= 0; i--) {
        pUp.tex("uTex", 0, coarse.tex);
        pUp.tex("uBase", 1, d[i].tex);
        pUp.set({ uPx: [1 / coarse.w, 1 / coarse.h], uW: bWeights[i] ?? 0, uC: i === LEVELS - 2 ? (bWeights[LEVELS - 1] ?? 0) : 1 });
        draw(u[i]);
        coarse = u[i];
      }
      bloomTex = coarse.tex;
    }

    // ---- final
    const lutSize = input.lutId && Number(input.final.uLutStrength ?? 0) > 1e-4 ? syncLut(input.lutId) : 0;
    const frameA = W / Math.max(1, H);
    // cover-fit raw plate into the output frame for seamless Wipe / Before-After comparison
    const rawScale: [number, number] = rawAspect >= frameA ? [frameA / rawAspect, 1] : [1, rawAspect / frameA];
    // if input.b overwrote tPlate during a transition while comparing, re-bind input.a.plate cleanly
    if (compareMode > 0 && input.b && input.a.plate) {
      [plateW, plateH, lastPlateRef, lastPlateTime] = uploadSource(tPlate, input.a.plate, plateW, plateH, lastPlateRef, lastPlateTime);
    }
    gl.useProgram(pFinal.p);
    pFinal.tex("uD", 0, src.tex);
    pFinal.tex("uBloom", 1, bloomTex);
    pFinal.tex3D("uLut", 2, tLut);
    pFinal.tex("uRaw", 3, tPlate);
    pFinal.set({
      uPx: [1 / W, 1 / H],
      uLutSize: lutSize,
      uCompare: compareMode,
      uSplit: compareSplit,
      uRawOn: rawAvailable ? 1 : 0,
      uRawScale: rawScale,
      ...input.final,
      uFrameAspect: H / W,
      ...(!bloomActive && halation > 1e-4 ? { uBloomGain: 0 } : {}),
      ...(lutSize < 2 ? { uLutStrength: 0 } : {}),
    });
    draw(null);
    gl.flush();
  };

  const setPhoto = (name: string, img: TexImageSource) => {
    const tex = photos.get(name)?.tex ?? texture(gl.LINEAR_MIPMAP_LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    const size = img as { naturalWidth?: number; naturalHeight?: number; width: number; height: number };
    photos.set(name, { tex, w: size.naturalWidth ?? size.width, h: size.naturalHeight ?? size.height });
  };

  const setImage = (which: "holo", img: TexImageSource) => {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, images[which]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  };

  return { render, setImage, setPhoto, setCompare, hdr };
};
