# VHS Productions

[简体中文](README.md) | **English** | [日本語](README.ja.md) | [한국어](README.ko.md)

69 analogue video filters for the browser, and the editor to try them in: worn VHS tape, picture tubes, video-synth instruments, lens and film faults, tape and glitch transitions. Each one is built as a model of the machine it imitates (a signal, a tube, a deck, a lens), not as an overlay.

**Try it: [observer-l.github.io/vhs-productions](https://observer-l.github.io/vhs-productions/)**. Upload a video, stack filters, save custom presets, and export an MP4. Everything runs locally in your browser — nothing is uploaded anywhere.

- **Maintained & enhanced by**: 观测者 ([@Observer-L](https://github.com/Observer-L)) · Website: [observer-l.github.io](https://observer-l.github.io)
- **Original creator**: [@dmitrykurash](https://x.com/dmitrykurash) · Upstream repo: [dmitrykurash/vhs-productions](https://github.com/dmitrykurash/vhs-productions) · Original site: [vhs.productions](https://www.vhs.productions)

![The editor: the stack of filters, custom presets panel and list of all 69 on the left, the picture in the middle, the sample footage and the chosen filter's settings on the right](docs/images/editor.jpg)

## What is new & improved in this fork

Built on top of all 69 upstream filters and the WebGL 2 / Remotion engine, this fork adds and improves:

- **Full 4-language internationalization (ZH / EN / JA / KO)**:
  - Instant top-bar language switcher for **简体中文, English, 日本語, and 한국어**, with automatic locale detection and persisted preference.
  - 100% localized UI labels, 6 filter groups, all 69 filter names & descriptions, 106 parameter labels, 49 option labels, 126 parameter hints, and 25 sample footage descriptions.
  - Multilingual keyword search across original & localized filter names, plus clean CJK monospace/sans-serif font fallbacks.
- **Custom Presets Manager (local persistence + JSON import/export)**:
  - Collapsible **Presets** panel directly beneath Layers in the left column — name and save the active filter stack and exact parameter values to `localStorage` (survives reloads).
  - One-click preset recall with live active-state highlighting when the current stack & parameters match, one-click in-place overwrite (`↻`) or overwrite-by-name, and safe two-click inline delete confirmation (no modal popups).
  - Full **JSON export** (`vhs-presets-YYYY-MM-DD.json`) and **JSON import** (supports full bundles, arrays, or single presets, validating against the catalogue and smart-merging by ID/name) for cross-device backup and sharing.
- **GitHub Pages CI/CD & static hosting optimizations**:
  - Automated GitHub Actions deployment workflow ([`.github/workflows/pages.yml`](.github/workflows/pages.yml)) running `npm run typecheck`, `app/.media` caching, static build, and GitHub Pages deploy on every push to `main`.
  - Relative asset/favicon paths and configurable `SITE_URL` support so the editor deploys cleanly under project subpaths (`/vhs-productions/`) without overwriting other Pages sites.
  - Updated `app/media.mjs` so `grain-1~4.png` are emitted as true PNG files (preventing Content-Type mismatch issues on strict static hosts) and added `.nojekyll`.
- **Long-session performance & GPU/memory optimizations**:
  - **Lazy WebGL allocations & texture reuse**: Lazily compile/allocate optional HDR targets (`focus`, `warp`, `room`, `bloom`, `pickup`), reuse matching texture storage via `texSubImage2D` while skipping identical frames and blank vector uploads, skip unneeded full-res float mipmaps & 13-pass bloom when unused, and untrack deleted GPU handles cleanly.
  - **Zero-idle pause & automatic cache eviction**: Stop `requestAnimationFrame` and pause Remotion `<Player>` when paused or hidden, replace the 2 ms `setTimeout` GPU fence polling storm with RAF-paced checks, tighten idle media cache limits with 30 s TTL eviction, and free offscreen 2D canvases on unmount.
  - **Reduced DOM/React churn**: Scope Remotion's `MutationObserver` only to `<feImage>` effects (eliminating observer storms over `C08`'s 300+ dust SVG nodes) and isolate sidebar panels with `React.memo` so slider drags no longer re-render the full filter list.

## Sample looks

One frame each on the sample footage that comes with the repository. Click any picture to open its stack in the editor:

| [![A hand as a relief of bent raster lines, glowing](docs/images/look-b12-hand.jpg)](https://observer-l.github.io/vhs-productions/#B12+C05?B12.copies=2&B12.haze=1&C05.bloom=1.3&C05.radius=40) | [![A head in profile drawn in bent vertical raster lines](docs/images/look-b12-profile.jpg)](https://observer-l.github.io/vhs-productions/#B12?footage=m-profile) | [![A silhouette in overdriven pink on blue, with scan lines and streaks](docs/images/look-b14.jpg)](https://observer-l.github.io/vhs-productions/#B14?state=pinklit) |
|:---:|:---:|:---:|
| **B12** scan processor, **C05** bloom | **B12** scan processor | **B14** overdriven studio chain |
| [![A skull in a helmet off a VHS tape: soft, colour lagging, a tracking band](docs/images/look-vhs-tape.jpg)](https://observer-l.github.io/vhs-productions/#A01+A02+A13+C05?A01.soft=1.5&A13.tape=0.6&A13.track=0.25&C05.radius=32&footage=socket) | [![A skull behind a visor, off a worn tape with a wide band of noise](docs/images/look-worn-tape.jpg)](https://observer-l.github.io/vhs-productions/#A02+A13?A02.chroma=12&A13.tape=1&A13.track=1&footage=visor) | [![A rider bowed over a motorcycle, off tape on an aperture-grille tube](docs/images/look-tape-on-a-grille.jpg)](https://observer-l.github.io/vhs-productions/#A13+E02+C05?A13.tape=0.5&A13.track=0.25&E02.closer=0.03&E02.scale=1.5&E02.depth=1.3&C05.bloom=1&C05.radius=30&footage=wait) |
| **A01** bandwidth smear, **A02** colour lag, **A13** VHS tape, **C05** bloom | **A02** colour lag, **A13** VHS tape, worn out | **A13** VHS tape, **E02** aperture grille, **C05** bloom |
| [![A skull from under the chin as halftone dots on an amber monitor](docs/images/look-amber-halftone.jpg)](https://observer-l.github.io/vhs-productions/#B07+E05+C05?B07.cell=6&B07.gain=1.5&E05.colour=amber&E05.closer=0&E05.scale=1.5&C05.radius=30&footage=chin) | [![A wall of flame as a thermal camera sees it, on deep scan lines](docs/images/look-thermal.jpg)](https://observer-l.github.io/vhs-productions/#B09+E04+C05?B09.gain=0.9&E04.closer=0&E04.scale=1.5&E04.depth=1.3&footage=burst) | [![Two hands about to touch, on a green monitor](docs/images/look-green-monitor.jpg)](https://observer-l.github.io/vhs-productions/#E05+C05?E05.closer=0&C05.bloom=1.2&C05.radius=36&footage=m-hands) |
| **B07** tube halftone, **E05** monochrome monitor, **C05** bloom | **B09** thermal camera, **E04** deep scan lines, **C05** bloom | **E05** monochrome monitor, **C05** bloom |

## What is in the box

| Group | What is in it | Filters |
|---|---|---|
| **A** | Signal and tape faults: bandwidth smear, colour lag, line jitter, tear, vertical roll, static and snow, ghosting, degauss, VHS tape, switch-on, dither, digital glitch | 18 |
| **B** | Footage treatments: dots, hard contrast, grit, thermal, mosaic, and the video instruments (a scan processor, a colourizer, an overdriven studio chain, stipple, colour-lock bands) | 17 |
| **C** | Lens, camera and print: RGB split, chromatic aberration, depth of field with bokeh, bloom, grain, dust and scratches, print wear, light leaks | 11 |
| **D** | Transitions: pull through, whip, paint drag, glitch, roll, scan, power, static cut, tape cut | 10 |
| **E** | Tubes and screens: slot mask, aperture grille, a portable set, deep scan lines, a monochrome monitor, a beam shutter, a wall of screens, a TV switching on | 8 |
| **F** | One-offs: thermal bars, a depth rig, time split, echo, rolling shutter | 5 |

Every filter, with what it does, each setting and its range: **[docs/filters.md](docs/filters.md)** (the same as data: [docs/filters.json](docs/filters.json)).

Two kinds of filter:

- **49 shader filters** are settings of one WebGL 2 engine (`engine/`): GLSL passes for the signal, the tape, the tube, the lens and the camera.
- **20 browser filters** are React components made of SVG and CSS filters (`app/src/reel/`), played with [Remotion](https://www.remotion.dev).

## Run the editor

You need Node 22 or later.

```bash
git clone https://github.com/Observer-L/vhs-productions.git
cd vhs-productions
npm install
npm start
```

Open http://127.0.0.1:5174. The first start takes about a minute: it makes lighter copies of the sample footage and thumbnails into `app/.media`. After that it takes a few seconds.

`npm run build` writes the whole site to `app/dist`, a static folder any file server or GitHub Pages can host.

## A look is one line

A stack of filters and all its settings fit in the page address, so a look can be saved, shared, or handed to an agent:

```
#A13                                   VHS tape at its defaults
#A13?track=0.6                         one setting changed
#A13+E03+C08?A13.track=0.6             tape, then a portable set, then film grain
```

Paste it after the site's address: [observer-l.github.io/vhs-productions/#A13+E03+C08](https://observer-l.github.io/vhs-productions/#A13+E03+C08), or save it in the **Presets** panel for one-click recall and JSON export. The grammar and stack rules are at the top of [docs/filters.md](docs/filters.md).

## Use it with a coding agent

The repository is written to be handed to an agent (Claude Code, Codex, Cursor, Antigravity, and the like). Clone it, open it with your agent, and say what you want:

> Read AGENTS.md. I want my clip to look like a worn VHS tape playing on a small portable TV. Start the editor and give me two or three looks to try, as addresses.

> Read AGENTS.md. I am cutting a video in Remotion in `../my-film`. Put filter A13 with tracking error 0.6 on scene 3.

> Read AGENTS.md. Add a new signal fault that drops every other field, with a slider for how often.

[AGENTS.md](AGENTS.md) is the agent's manual: the map of the code, how a filter is defined, how to draw a stack onto your own frames, and the checks to run. [llms.txt](llms.txt) is the short index.

## The layout

```
engine/             the WebGL 2 engine: shaders and the numbers that drive them
  crt/                the signal and the tube
  machina/            video instruments, tape decks, transitions, screens in rooms
app/                the editor
  src/engine/         the 49 shader filters and how a stack drives the engine
  src/reel/           the 20 browser filters (Remotion)
  src/export/         video files in and out, in the browser
  src/i18n/           4-language dictionaries & runtime (en / zh / ja / ko)
  src/presets.ts      custom preset persistence & JSON import/export logic
  src/shell/          the interface (including presets.tsx)
  tools/              the checks
.github/workflows/  automated GitHub Pages build & deployment workflow
public/             sample footage, frames and photographs
docs/               the catalogue of filters (generated from code), and README images
scripts/            small tools
```

## Checks

```bash
npm run check          # types, the catalogue, the rules of a stack, every number the engine is handed (no browser)
npm run check:page     # the editor driven end to end in an emulated DOM
npm run check:reel     # the browser filters, in an emulated DOM
npm run check:engine   # the engine's WebGL calls, in headless Chrome
```

## Good to know

- **Browsers.** The filters need WebGL 2. Export needs WebCodecs: a recent Chrome or Edge, or Safari 16.4 and later. A stack that holds browser filters cannot be exported in Safari yet.
- **Export.** 30 frames a second, up to 1920 px on the long side, up to 120 seconds a file.
- **Remotion.** The browser filters and the editor's player use Remotion, which has its own licence: free for individuals and small teams, paid for larger companies. See [CREDITS.md](CREDITS.md).
- **Typefaces.** The editor here is set in DM Mono and DM Sans, fetched by `npm install` (with native CJK fallbacks for Chinese, Japanese, and Korean).
- **Your own site.** `npm run build` output can go on any static host. Set `SITE_URL` when hosting under a custom domain or subpath, or use `app/deploy.mjs` for Vercel.

## Licence & Credits

- [MIT](LICENSE), © 2026 Dmitry Kurash. Third-party work and what is not included: [CREDITS.md](CREDITS.md).
- Original project by [@dmitrykurash](https://x.com/dmitrykurash) ([dmitrykurash/vhs-productions](https://github.com/dmitrykurash/vhs-productions)).
- Fork maintained & enhanced by **观测者 ([@Observer-L](https://github.com/Observer-L))** · [observer-l.github.io](https://observer-l.github.io).
