// Prepares desktop/web-dist/ and desktop/build/icon.png for Electron dev & electron-builder packaging.
// Uses pre-built app/dist/ when available (e.g. after `npm run build` in CI); otherwise bundles
// app/src/main.tsx directly with esbuild + reelPlugin and copies all required static media so
// desktop builds work out of the box even on hosts where Remotion's bundled ffmpeg cannot run.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import zlib from "node:zlib";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(HERE);
const DEMO = path.join(ROOT, "app");
const APP_DIST = path.join(DEMO, "dist");
const OUT = path.join(HERE, "web-dist");
const BUILD_RES = path.join(HERE, "build");

const copyDir = (src, dst) => {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else if (entry.isFile()) fs.copyFileSync(s, d);
  }
};

const encodePngRgba = (rgba, w, h) => {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const x of buf) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const len = Buffer.alloc(4);
    const crc = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

const ensureIcon = async () => {
  fs.mkdirSync(BUILD_RES, { recursive: true });
  const iconDst = path.join(BUILD_RES, "icon.png");
  if (fs.existsSync(iconDst)) return;
  const iconsMod = await import(pathToFileURL(path.join(DEMO, "icons.mjs")).href);
  const rgba = iconsMod.draw(512, { round: true });
  fs.writeFileSync(iconDst, encodePngRgba(rgba, 512, 512));
  console.log("desktop/build-web: rendered 512x512 desktop/build/icon.png");
};

const buildFromSource = async () => {
  const esbuild = await import(path.join(ROOT, "node_modules/esbuild/lib/main.js"));
  const { reelPlugin } = await import(path.join(DEMO, "src/reel/esbuild-plugin.mjs"));

  fs.rmSync(OUT, { recursive: true, force: true });
  const assets = path.join(OUT, "assets");
  fs.mkdirSync(assets, { recursive: true });

  const result = await esbuild.build({
    absWorkingDir: ROOT,
    entryPoints: { app: path.join(DEMO, "src/main.tsx") },
    bundle: true,
    format: "esm",
    splitting: true,
    minify: true,
    target: "es2022",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    loader: { ".json": "json" },
    entryNames: "app-[hash]",
    chunkNames: "[name]-[hash]",
    assetNames: "[name]-[hash]",
    outdir: assets,
    metafile: true,
    legalComments: "none",
    logLevel: "warning",
    plugins: [reelPlugin()],
  });

  const outputs = Object.keys(result.metafile.outputs).map((p) => path.resolve(ROOT, p));
  const mainEntry = path.join(DEMO, "src/main.tsx");
  const entryOut = Object.entries(result.metafile.outputs).find(
    ([p, o]) => p.endsWith(".js") && o.entryPoint && path.resolve(ROOT, o.entryPoint) === mainEntry,
  )?.[0];
  const js = entryOut ? path.resolve(ROOT, entryOut) : outputs.find((p) => p.endsWith(".js"));
  const css = outputs.find((p) => p.endsWith(".css"));
  const rel = (p) => path.relative(OUT, p).split(path.sep).join("/");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>VHS Studio</title>
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<style>
@font-face{font-family:"DM Mono";src:url("fonts/dm-mono-latin-400-normal.woff2") format("woff2");font-weight:400;font-style:normal;font-display:swap}
@font-face{font-family:"DM Sans";src:url("fonts/dm-sans-latin-400-normal.woff2") format("woff2");font-weight:400;font-style:normal;font-display:swap}
html,body{background:#0a0a0a;color:#efefef;margin:0}
body{font-family:"DM Mono",ui-monospace,Menlo,monospace}
</style>
${css ? `<link rel="stylesheet" href="${rel(css)}">\n` : ""}</head>
<body>
<div id="root"></div>
<script type="module" src="${rel(js)}"></script>
</body>
</html>
`;
  fs.writeFileSync(path.join(OUT, "index.html"), html);

  // Copy required runtime assets (public sample footage/textures, reel heat maps, fonts, icons)
  const copyMap = [
    [path.join(ROOT, "public/reel/clips"), path.join(OUT, "reel/clips")],
    [path.join(ROOT, "public/reel/img"), path.join(OUT, "reel/img")],
    [path.join(ROOT, "public/reel/tex"), path.join(OUT, "reel/tex")],
    [path.join(ROOT, "public/textures"), path.join(OUT, "textures")],
    [path.join(ROOT, "public/machina/clips"), path.join(OUT, "machina/clips")],
    [path.join(ROOT, "public/machina/places"), path.join(OUT, "machina/places")],
    [path.join(DEMO, "src/reel/heat"), path.join(OUT, "reel-heat")],
    [path.join(DEMO, "icons"), OUT],
  ];
  for (const [src, dst] of copyMap) {
    if (fs.existsSync(src)) copyDir(src, dst);
  }
  const mediaThumbs = path.join(DEMO, ".media/thumbs");
  if (fs.existsSync(mediaThumbs)) copyDir(mediaThumbs, path.join(OUT, "thumbs"));

  const fontsDir = path.join(OUT, "fonts");
  fs.mkdirSync(fontsDir, { recursive: true });
  for (const [src, name] of [
    [path.join(ROOT, "node_modules/@fontsource/dm-mono/files/dm-mono-latin-400-normal.woff2"), "dm-mono-latin-400-normal.woff2"],
    [path.join(ROOT, "node_modules/@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff2"), "dm-sans-latin-400-normal.woff2"],
  ]) {
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(fontsDir, name));
  }
  console.log(`desktop/build-web: built standalone web-dist (${rel(js)} + ${rel(css)})`);
};

await ensureIcon();
if (fs.existsSync(path.join(APP_DIST, "index.html")) && !process.argv.includes("--force-source")) {
  fs.rmSync(OUT, { recursive: true, force: true });
  copyDir(APP_DIST, OUT);
  console.log(`desktop/build-web: synced pre-built app/dist -> desktop/web-dist`);
} else {
  await buildFromSource();
}
