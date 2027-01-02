# VHS Studio Desktop (Electron) & MCP Agent Control

VHS Studio ships with an **Electron desktop client** (`desktop/`) and a **zero-dependency MCP Server** (`desktop/mcp-server.mjs`) so AI coding/creative agents (Antigravity, Claude Desktop, Cursor, Codex, etc.) can directly control a live VHS Studio window over `stdio`.

## 1. Run & Package the Desktop App

Desktop dependencies (`electron` and `electron-builder`) are isolated inside `desktop/package.json` so web builds stay fast.

```bash
# 1. Install web + desktop dependencies
npm install
npm run desktop:install

# 2. Launch VHS Studio desktop app locally
npm run desktop

# 3. Package macOS (.dmg / .zip) or Windows (.exe NSIS / portable)
npm run desktop:build:mac
npm run desktop:build:win
```

### Automated Cross-Platform Releases
Pushing a version tag (e.g. `git tag v1.0.0 && git push origin v1.0.0`) or manually triggering **Actions → Build Desktop Releases** runs [`.github/workflows/desktop-release.yml`](../.github/workflows/desktop-release.yml) to build and publish **macOS (arm64 + x64)** and **Windows (x64)** installers automatically.

### MP4 Export Note in Electron
- Open-source Electron uses Chromium without proprietary H.264/AAC encoders, so WebCodecs defaults to **WebM (VP9 + Opus)** while still supporting **all 73 filters** (53 WebGL + 20 browser filters).
- When exporting to an `.mp4` path via MCP (or when `ffmpeg` is available on `PATH` / `/opt/homebrew/bin/ffmpeg`), Electron automatically transcodes WebM to **H.264 / AAC `.mp4` (`+faststart`)**.

---

## 2. Connect AI Agents via MCP (`vhs-studio`)

When VHS Studio Desktop launches, it starts a loopback-only control RPC server (`127.0.0.1`, random 32-byte bearer token, CSRF Origin-header blocked) and writes its discovery metadata to `~/.vhs-studio/bridge.json` (mode `0600`, automatically removed on quit).

You can also view and copy the exact JSON config anytime from the desktop menu bar: **VHS Studio → MCP Agent Setup…**

### MCP Client Configuration (Antigravity / Claude Desktop / Cursor)

```json
{
  "mcpServers": {
    "vhs-studio": {
      "command": "node",
      "args": ["/absolute/path/to/vhs-studio/desktop/mcp-server.mjs"]
    }
  }
}
```

If you installed the packaged macOS app (`VHS Studio.app`), you can point `args` directly at:
`/Applications/VHS Studio.app/Contents/Resources/mcp-server.mjs`

### Available MCP Tools (15 Tools)

| Tool | Description |
| :--- | :--- |
| `vhs_launch_or_focus` | Launch VHS Studio desktop app if closed, or focus its window and verify bridge readiness |
| `vhs_get_state` | Read full live state (layers, params, footage, playback, compare, audio/ambience/music, LUT, hash) |
| `vhs_list_filters` | Search/list all 73 filters by group (`A`–`F`), kind (`shader`/`browser`), or multilingual keyword + param schemas |
| `vhs_list_presets` | List all 10 curated film/VHS presets and saved custom presets |
| `vhs_apply_preset` | Apply any curated or custom preset by ID or localized name (e.g. `柯达 2383 黑柔红晕`, `curated-wkw-neon`) |
| `vhs_set_stack` | Atomically set the full filter stack, parameter overrides, muted layers, and footage |
| `vhs_edit_layer` | Add, remove, select, reorder, mute/unmute individual layers, or clear/reset the stack |
| `vhs_set_param` | Tune one or multiple parameters on a filter (auto-adds the filter if missing) |
| `vhs_set_footage` | Switch sample clips or load any local video/photo file directly from disk (`filePath`) |
| `vhs_load_lut` | Load a local 3D `.cube` LUT file from disk directly into `B19` |
| `vhs_set_audio` | Control mute, original volume, 5 synthesized tape ambiences (`vhs-hiss`, `crt-hum`, `projector`, `vinyl-rain`, `camcorder`), and local music path/volume |
| `vhs_playback` | Play/pause, seek (`0..1`), frame-step, toggle split compare (`wipe`/`before`), fit/fill, quality, language, undo/redo |
| `vhs_save_preset` | Save the current filter stack as a named custom preset |
| `vhs_capture_image` | Capture clean full-res graded frame or full editor window screenshot (saves to disk and/or returns inline image for vision agents) |
| `vhs_export_video` | Render and export graded video (with active multi-track audio mix) directly to a local file path |

### Example Agent Prompts
- *"Open VHS Studio, load `/Users/me/Movies/night-walk.mp4`, apply the Hong Kong Neon 1995 preset, add Vinyl & Rain ambience at 35%, capture a frame so we can check the halation, and export 1080p MP4 to `/Users/me/Desktop/night-walk-vhs.mp4`."*
- *"Load `/Users/me/Pictures/portrait.jpg`, build a Kodak 2383 + Black Pro-Mist stack with subtle grain, enable split-screen compare at 50%, and save a full-res PNG."*
