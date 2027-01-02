#!/usr/bin/env node
/**
 * VHS Studio MCP Server (stdio JSON-RPC 2.0, zero external dependencies).
 *
 * Connects any MCP-compatible AI agent (Antigravity, Claude Desktop, Cursor, Codex, etc.)
 * to a running VHS Studio Electron desktop application via its loopback control bridge
 * (`~/.vhs-studio/bridge.json`, authenticated with a per-launch random bearer token).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BRIDGE_FILE = path.join(os.homedir(), ".vhs-studio", "bridge.json");
const SERVER_INFO = { name: "vhs-studio", version: "1.0.0" };
const DEFAULT_PROTOCOL = "2025-03-26";

const INSTRUCTIONS =
  "Control the VHS Studio Electron desktop app live: browse/search 73 analogue video & photo filters (VHS, CRT, Black Pro-Mist & halation, color grading, 3D LUT .cube, cinema bars & handheld), apply curated or saved presets, load local videos/photos/LUTs/music, configure 5 synthesized tape ambiences, scrub/compare frames, capture visual previews, and export graded video files directly to disk. Call `vhs_launch_or_focus` first if VHS Studio is not already running.";

// -------------------------------------------------------------------------- bridge discovery & HTTP
const readBridge = () => {
  if (process.env.VHS_STUDIO_BRIDGE_PORT && process.env.VHS_STUDIO_BRIDGE_TOKEN) {
    return {
      port: Number(process.env.VHS_STUDIO_BRIDGE_PORT),
      token: process.env.VHS_STUDIO_BRIDGE_TOKEN,
    };
  }
  if (!fs.existsSync(BRIDGE_FILE)) return null;
  try {
    const data = JSON.parse(fs.readFileSync(BRIDGE_FILE, "utf8"));
    if (typeof data.port === "number" && typeof data.token === "string") return data;
  } catch {
    // ignore corrupt/partial file
  }
  return null;
};

const httpJson = (port, token, method, urlPath, body, timeoutMs = 185_000) =>
  new Promise((resolve, reject) => {
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: urlPath,
        method,
        timeout: timeoutMs,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(payload !== null
            ? {
                "Content-Type": "application/json; charset=utf-8",
                "Content-Length": Buffer.byteLength(payload),
              }
            : {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let parsed;
          try {
            parsed = text ? JSON.parse(text) : {};
          } catch {
            reject(new Error(`Invalid JSON from VHS Studio bridge (HTTP ${res.statusCode}).`));
            return;
          }
          if (res.statusCode >= 200 && res.statusCode < 300 && parsed.ok !== false) {
            resolve(parsed);
          } else {
            reject(new Error(parsed.error || `VHS Studio bridge HTTP ${res.statusCode}`));
          }
        });
      },
    );
    req.on("timeout", () => {
      req.destroy(new Error("Timed out communicating with VHS Studio desktop app."));
    });
    req.on("error", reject);
    if (payload !== null) req.write(payload);
    req.end();
  });

const checkHealth = async () => {
  const b = readBridge();
  if (!b) return null;
  try {
    const h = await httpJson(b.port, b.token, "GET", "/health", undefined, 2500);
    return { ...b, health: h };
  } catch {
    return null;
  }
};

const callBridge = async (method, params = {}) => {
  const b = readBridge();
  if (!b) {
    throw new Error("VHS Studio desktop app is not running. Launch it first (or call `vhs_launch_or_focus`).");
  }
  try {
    const res = await httpJson(b.port, b.token, "POST", "/rpc", { method, params });
    return res.result;
  } catch (err) {
    if (err && (err.code === "ECONNREFUSED" || err.code === "ECONNRESET")) {
      throw new Error("Could not connect to VHS Studio desktop app. Call `vhs_launch_or_focus` to start it.");
    }
    throw err;
  }
};

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const findLaunchTarget = () => {
  if (process.env.VHS_STUDIO_APP_BIN && fs.existsSync(process.env.VHS_STUDIO_APP_BIN)) {
    return { cmd: process.env.VHS_STUDIO_APP_BIN, args: [], cwd: HERE };
  }
  // 1. Dev Electron checkout right beside mcp-server.mjs
  const localElectron = path.join(HERE, "node_modules", ".bin", process.platform === "win32" ? "electron.cmd" : "electron");
  if (fs.existsSync(localElectron) && fs.existsSync(path.join(HERE, "main.mjs"))) {
    return { cmd: localElectron, args: [HERE], cwd: HERE };
  }
  // 2. Packaged macOS .app bundle
  if (process.platform === "darwin") {
    const appCandidates = [
      path.join(HERE, "release", "mac-arm64", "VHS Studio.app"),
      path.join(HERE, "release", "mac", "VHS Studio.app"),
      "/Applications/VHS Studio.app",
      path.join(os.homedir(), "Applications", "VHS Studio.app"),
    ];
    for (const appBundle of appCandidates) {
      if (fs.existsSync(appBundle)) {
        return { cmd: "open", args: ["-a", appBundle], cwd: HERE };
      }
    }
  }
  // 3. Packaged Windows .exe
  if (process.platform === "win32") {
    const winCandidates = [
      path.join(HERE, "release", "win-unpacked", "VHS Studio.exe"),
      path.join(process.env.LOCALAPPDATA || "", "Programs", "VHS Studio", "VHS Studio.exe"),
    ];
    for (const exe of winCandidates) {
      if (exe && fs.existsSync(exe)) return { cmd: exe, args: [], cwd: path.dirname(exe) };
    }
  }
  return null;
};

const launchOrFocus = async (waitMs = 20_000) => {
  const existing = await checkHealth();
  if (existing?.health?.ready) {
    await callBridge("focus");
    return { status: "already_running", pid: existing.health.pid, port: existing.port, webUrl: existing.health.webUrl };
  }
  if (!existing) {
    const target = findLaunchTarget();
    if (!target) {
      throw new Error(
        "VHS Studio desktop app is not running and no local installation was found. Install dependencies (`npm run desktop:install`) or launch VHS Studio.app manually.",
      );
    }
    const child = spawn(target.cmd, target.args, {
      cwd: target.cwd,
      detached: true,
      stdio: "ignore",
      env: { ...process.env },
    });
    child.unref();
  }
  const deadline = Date.now() + Math.max(3000, waitMs);
  while (Date.now() < deadline) {
    const live = await checkHealth();
    if (live?.health?.ready) {
      await callBridge("focus").catch(() => undefined);
      return { status: "launched", pid: live.health.pid, port: live.port, webUrl: live.health.webUrl };
    }
    await delay(300);
  }
  throw new Error("Launched VHS Studio desktop app, but it did not report ready before timeout.");
};

// -------------------------------------------------------------------------- MCP tools registry
const TOOLS = [
  {
    name: "vhs_launch_or_focus",
    description: "Launch the VHS Studio Electron desktop application if not running, or bring its window to the front and verify the local MCP bridge is ready.",
    inputSchema: {
      type: "object",
      properties: {
        waitMs: { type: "number", description: "Max milliseconds to wait for app startup (default 20000)." },
      },
    },
  },
  {
    name: "vhs_get_state",
    description: "Read the full live state of VHS Studio: active filter stack & parameters, current footage/upload metadata, playback & compare state, audio/ambience/music state, custom LUT, and URL hash.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "vhs_list_filters",
    description: "Search or list VHS Studio's 73 filters (53 WebGL 2 shader filters + 20 browser SVG/CSS filters) along with each filter's parameter keys, types, ranges, options, and defaults.",
    inputSchema: {
      type: "object",
      properties: {
        group: { type: "string", enum: ["A", "B", "C", "D", "E", "F"], description: "Filter by group letter (A=Signal/Tape, B=Treatments/Grade/LUT, C=Lens/Pro-Mist/Cinema, D=Transitions, E=CRT Tubes, F=One-offs)." },
        kind: { type: "string", enum: ["shader", "browser"], description: "Filter by renderer kind." },
        query: { type: "string", description: "Case-insensitive keyword search across IDs, localized names (EN/ZH/JA/KO), and descriptions." },
        includeParams: { type: "boolean", description: "Include full parameter definitions (default true; set false for compact listing)." },
      },
    },
  },
  {
    name: "vhs_list_presets",
    description: "List all 10 built-in curated film/VHS presets and all user-saved custom presets.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "vhs_apply_preset",
    description: "Apply a built-in curated preset or a saved custom preset by its ID (e.g. 'curated-kodak-halation', 'curated-wkw-neon') or localized name (e.g. '柯达 2383 黑柔红晕').",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Preset ID." },
        name: { type: "string", description: "Preset name (any supported language)." },
      },
    },
  },
  {
    name: "vhs_set_stack",
    description: "Atomically set the entire filter stack and parameter overrides in one call (enforces shader-before-browser ordering automatically).",
    inputSchema: {
      type: "object",
      properties: {
        ids: { type: "array", items: { type: "string" }, description: "Ordered list of filter IDs, e.g. ['B19', 'C12', 'C08']." },
        params: { type: "object", description: "Map of filter ID -> parameter key/value overrides, e.g. { B19: { lut: 'kodak2383', strength: 0.9 }, C12: { mist: 0.8, halation: 0.9 } }." },
        disabled: { type: "array", items: { type: "string" }, description: "Optional filter IDs to keep muted (eye bypassed)." },
        selected: { type: "string", description: "Optional filter ID to select in the controls sidebar." },
        footage: { type: "string", description: "Optional built-in footage ID to switch to." },
      },
      required: ["ids"],
    },
  },
  {
    name: "vhs_edit_layer",
    description: "Add, remove, select, reorder, mute/unmute a single filter layer, or clear/reset the stack.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["add", "remove", "select", "move", "mute", "unmute", "toggle_mute", "clear", "reset"] },
        id: { type: "string", description: "Filter ID (required for all actions except clear/reset)." },
        at: { type: "number", description: "Target stack index for `add` or `move`." },
      },
      required: ["action"],
    },
  },
  {
    name: "vhs_set_param",
    description: "Set one or more parameter values on a filter (automatically adds the filter to the stack unless `addIfMissing` is false).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Filter ID, e.g. 'C12', 'B18', 'A13'." },
        key: { type: "string", description: "Single parameter key to set." },
        value: { description: "Single parameter value (number, string, or boolean)." },
        values: { type: "object", description: "Multiple parameter key/value pairs to set at once." },
        addIfMissing: { type: "boolean", description: "Add the filter automatically if not yet in stack (default true)." },
      },
      required: ["id"],
    },
  },
  {
    name: "vhs_set_footage",
    description: "Switch to a built-in sample clip (`id`), load any local video or photo directly from disk (`filePath`), or remove the uploaded file (`removeUpload: true`).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Built-in footage ID (e.g. 'look', 'chase', 'burst', 'wait', 'm-hand')." },
        filePath: { type: "string", description: "Absolute local file path to a video (MP4/MOV/WebM/MKV) or photo (JPG/PNG/WebP)." },
        removeUpload: { type: "boolean", description: "Remove the currently uploaded local file and return to sample footage." },
      },
    },
  },
  {
    name: "vhs_load_lut",
    description: "Load a local standard 3D `.cube` LUT file from disk directly into filter `B19` (auto-adding `B19` if absent), or clear the custom LUT.",
    inputSchema: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Absolute path to a local `.cube` 3D LUT file." },
        strength: { type: "number", minimum: 0, maximum: 1, description: "Optional LUT blend intensity (0..1)." },
        clear: { type: "boolean", description: "Clear the loaded custom `.cube` LUT." },
      },
    },
  },
  {
    name: "vhs_set_audio",
    description: "Control preview sound mute/unmute, original video volume, 5 synthesized vintage tape ambiences, and local soundtrack music (all automatically mixed into video export).",
    inputSchema: {
      type: "object",
      properties: {
        muted: { type: "boolean", description: "Mute or unmute live preview sound." },
        sourceVolume: { type: "number", minimum: 0, maximum: 1, description: "Original uploaded video audio level (0..1)." },
        ambience: {
          type: "string",
          enum: ["off", "vhs-hiss", "crt-hum", "projector", "vinyl-rain", "camcorder"],
          description: "Vintage tape / analogue ambience mode.",
        },
        ambienceVolume: { type: "number", minimum: 0, maximum: 1, description: "Tape ambience level (0..1)." },
        musicPath: { type: "string", description: "Absolute local path to a music file (MP3/WAV/M4A/AAC/OGG/FLAC) to loop as soundtrack." },
        musicVolume: { type: "number", minimum: 0, maximum: 1, description: "Local music level (0..1)." },
        removeMusic: { type: "boolean", description: "Remove the currently loaded local music track." },
      },
    },
  },
  {
    name: "vhs_playback",
    description: "Control playback (play/pause, seek 0..1, frame stepping), Before/After split compare, fit/fill view, preview quality, UI language, and undo/redo.",
    inputSchema: {
      type: "object",
      properties: {
        playing: { type: "boolean", description: "Play (true) or pause (false)." },
        seek: { type: "number", minimum: 0, maximum: 1, description: "Jump timeline to normalized fraction 0..1." },
        step: { type: "integer", description: "Step forward (>0) or backward (<0) by N frames (auto-pauses)." },
        compareMode: { type: "string", enum: ["off", "wipe", "before"], description: "Before/After comparison mode." },
        compareSplit: { type: "number", minimum: 0.02, maximum: 0.98, description: "Split curtain X position (0.02..0.98)." },
        view: { type: "string", enum: ["fit", "fill"], description: "Stage frame fit or fill mode." },
        quality: { type: "string", enum: ["fast", "standard", "sharp"], description: "Live preview resolution tier." },
        lang: { type: "string", enum: ["zh", "en", "ja", "ko"], description: "Editor UI language." },
        undo: { type: "boolean", description: "Undo last filter/parameter edit." },
        redo: { type: "boolean", description: "Redo last undone edit." },
      },
    },
  },
  {
    name: "vhs_save_preset",
    description: "Save the current filter stack and parameters as a named custom preset inside VHS Studio.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Name for the custom preset." },
      },
      required: ["name"],
    },
  },
  {
    name: "vhs_capture_image",
    description: "Capture either the clean rendered graded frame (`kind: 'frame'`) or the full desktop window (`kind: 'window'`), optionally save to `outputPath`, and optionally return the image inline for visual inspection.",
    inputSchema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["frame", "window"], description: "'frame' captures the clean graded video/photo frame; 'window' captures the whole editor UI (default 'frame')." },
        format: { type: "string", enum: ["png", "jpeg"], description: "Image format for 'frame' capture (default 'png')." },
        outputPath: { type: "string", description: "Optional local file path to save the captured image." },
        includeImage: { type: "boolean", description: "Return inline image content block for multimodal inspection (default true)." },
      },
    },
  },
  {
    name: "vhs_export_video",
    description: "Render and export the current graded video (with active filter stack and multi-track audio mix) directly to a local file path on disk.",
    inputSchema: {
      type: "object",
      properties: {
        outputPath: { type: "string", description: "Destination local file path (e.g. '/Users/me/Desktop/graded.mp4')." },
        size: { type: "number", enum: [640, 960, 1280, 1920], description: "Long-side export resolution in pixels (default current quality)." },
        from: { type: "number", minimum: 0, description: "Start time in seconds (default 0)." },
        to: { type: "number", minimum: 0.2, description: "End time in seconds (default full clip up to 120s)." },
        sound: { type: "boolean", description: "Include original sound / tape ambience / music mix (default true)." },
      },
      required: ["outputPath"],
    },
  },
];

// -------------------------------------------------------------------------- tool execution
const TOOL_TO_METHOD = {
  vhs_get_state: "get_state",
  vhs_list_filters: "list_filters",
  vhs_list_presets: "list_presets",
  vhs_apply_preset: "apply_preset",
  vhs_set_stack: "set_stack",
  vhs_edit_layer: "edit_layer",
  vhs_set_param: "set_param",
  vhs_set_footage: "set_footage",
  vhs_load_lut: "load_lut",
  vhs_set_audio: "set_audio",
  vhs_playback: "playback",
  vhs_save_preset: "save_preset",
  vhs_capture_image: "capture_image",
  vhs_export_video: "export_video",
};

const runTool = async (name, args = {}) => {
  if (name === "vhs_launch_or_focus") {
    const res = await launchOrFocus(typeof args.waitMs === "number" ? args.waitMs : 20_000);
    return { content: [{ type: "text", text: JSON.stringify(res, null, 2) }] };
  }
  const method = TOOL_TO_METHOD[name];
  if (!method) {
    throw new Error(`Unknown tool: "${name}"`);
  }
  const result = await callBridge(method, args);
  if (name === "vhs_capture_image" && result && typeof result === "object") {
    const { base64, ...meta } = result;
    const content = [{ type: "text", text: JSON.stringify(meta, null, 2) }];
    if (typeof base64 === "string" && base64.length > 0) {
      content.push({ type: "image", data: base64, mimeType: meta.mime || "image/png" });
    }
    return { content };
  }
  return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
};

// -------------------------------------------------------------------------- stdio JSON-RPC 2.0 loop
const send = (msg) => {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
};

const handleMessage = async (msg) => {
  if (!msg || typeof msg !== "object") return;
  const { id, method, params } = msg;
  const isNotification = id === undefined || id === null;

  try {
    if (method === "initialize") {
      const protocolVersion = typeof params?.protocolVersion === "string" ? params.protocolVersion : DEFAULT_PROTOCOL;
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion,
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
          instructions: INSTRUCTIONS,
        },
      });
      return;
    }
    if (method === "notifications/initialized" || method === "notifications/cancelled") {
      return;
    }
    if (method === "ping") {
      if (!isNotification) send({ jsonrpc: "2.0", id, result: {} });
      return;
    }
    if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
      return;
    }
    if (method === "tools/call") {
      const toolName = String(params?.name || "");
      const toolArgs = params?.arguments && typeof params.arguments === "object" ? params.arguments : {};
      try {
        const out = await runTool(toolName, toolArgs);
        send({ jsonrpc: "2.0", id, result: out });
      } catch (toolErr) {
        send({
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [{ type: "text", text: toolErr instanceof Error ? toolErr.message : String(toolErr) }],
          },
        });
      }
      return;
    }
    if (!isNotification) {
      send({
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      });
    }
  } catch (err) {
    if (!isNotification) {
      send({
        jsonrpc: "2.0",
        id,
        error: { code: -32603, message: err instanceof Error ? err.message : String(err) },
      });
    }
  }
};

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch (e) {
    send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    return;
  }
  void handleMessage(parsed);
});
