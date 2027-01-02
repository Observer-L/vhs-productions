import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, shell } from "electron";
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.join(HERE, "web-dist");
const BRIDGE_DIR = path.join(os.homedir(), ".vhs-studio");
const BRIDGE_FILE = path.join(BRIDGE_DIR, "bridge.json");
const PREFERRED_CONTROL_PORT = Number(process.env.VHS_STUDIO_CONTROL_PORT || 47821);
const COMMAND_TIMEOUT_MS = 180_000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".oga": "audio/ogg",
  ".flac": "audio/flac",
  ".opus": "audio/opus",
  ".cube": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

const mimeOf = (filePath) => MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream";

// -------------------------------------------------------------------------- embedded static server
const startStaticServer = (rootDir) =>
  new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const method = (req.method || "GET").toUpperCase();
      if (method !== "GET" && method !== "HEAD") {
        res.writeHead(405);
        res.end();
        return;
      }
      let urlPath = "/";
      try {
        urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      } catch {
        res.writeHead(400);
        res.end("Bad URL");
        return;
      }
      const clean = urlPath === "/" ? "/index.html" : urlPath;
      const target = path.resolve(rootDir, `.${clean}`);
      if (!target.startsWith(rootDir)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      let stat;
      try {
        stat = fs.statSync(target);
      } catch {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      if (!stat.isFile()) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const contentType = mimeOf(target);
      const size = stat.size;
      const range = req.headers.range;
      if (range) {
        const m = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!m) {
          res.writeHead(416, { "Content-Range": `bytes */${size}` });
          res.end();
          return;
        }
        const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2] || 0));
        const end = m[2] ? Math.min(size - 1, Number(m[2])) : size - 1;
        if (start > end || start >= size) {
          res.writeHead(416, { "Content-Range": `bytes */${size}` });
          res.end();
          return;
        }
        res.writeHead(206, {
          "Content-Type": contentType,
          "Accept-Ranges": "bytes",
          "Content-Range": `bytes ${start}-${end}/${size}`,
          "Content-Length": String(end - start + 1),
        });
        if (method === "HEAD") res.end();
        else fs.createReadStream(target, { start, end }).pipe(res);
        return;
      }
      res.writeHead(200, {
        "Content-Type": contentType,
        "Accept-Ranges": "bytes",
        "Content-Length": String(size),
      });
      if (method === "HEAD") res.end();
      else fs.createReadStream(target).pipe(res);
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port, url: `http://127.0.0.1:${addr.port}/` });
    });
  });

// -------------------------------------------------------------------------- optional ffmpeg helper
const findFfmpeg = () => {
  const candidates = [
    process.env.VHS_STUDIO_FFMPEG,
    "ffmpeg",
    "/opt/homebrew/bin/ffmpeg",
    "/usr/local/bin/ffmpeg",
  ].filter(Boolean);
  for (const bin of candidates) {
    if (bin === "ffmpeg" || fs.existsSync(bin)) return bin;
  }
  return null;
};

const transcodeWebmToMp4 = (inputPath, outputPath) =>
  new Promise((resolve, reject) => {
    const ffmpeg = findFfmpeg();
    if (!ffmpeg) return reject(new Error("ffmpeg not found"));
    execFile(
      ffmpeg,
      [
        "-y",
        "-i",
        inputPath,
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "fast",
        "-crf",
        "18",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        outputPath,
      ],
      { timeout: 180_000 },
      (err) => (err ? reject(err) : resolve()),
    );
  });

// -------------------------------------------------------------------------- control bridge & IPC
let mainWindow = null;
let rendererReady = false;
const readyWaiters = [];
const pendingCommands = new Map();
let controlServer = null;
let staticServer = null;
let controlPort = 0;
let webUrl = "";
const controlToken = crypto.randomBytes(32).toString("hex");

const resolveMcpScriptPath = () => {
  if (app.isPackaged) {
    const packaged = path.join(process.resourcesPath, "mcp-server.mjs");
    if (fs.existsSync(packaged)) return packaged;
  }
  return path.join(HERE, "mcp-server.mjs");
};

const waitRendererReady = (timeoutMs = 15_000) => {
  if (rendererReady && mainWindow && !mainWindow.isDestroyed()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const idx = readyWaiters.indexOf(onReady);
      if (idx >= 0) readyWaiters.splice(idx, 1);
      reject(new Error("Timed out waiting for VHS Studio window to finish loading."));
    }, timeoutMs);
    const onReady = () => {
      clearTimeout(timer);
      resolve();
    };
    readyWaiters.push(onReady);
  });
};

const dispatchToRenderer = async (method, params = {}) => {
  await waitRendererReady();
  if (!mainWindow || mainWindow.isDestroyed()) {
    throw new Error("VHS Studio window is closed.");
  }
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingCommands.delete(id);
      reject(new Error(`VHS Studio command "${method}" timed out after ${COMMAND_TIMEOUT_MS / 1000}s.`));
    }, COMMAND_TIMEOUT_MS);
    pendingCommands.set(id, {
      resolve: (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      reject: (err) => {
        clearTimeout(timer);
        reject(err);
      },
    });
    mainWindow.webContents.send("vhs:command", { id, method, params });
  });
};

const writeBridgeFile = () => {
  fs.mkdirSync(BRIDGE_DIR, { recursive: true, mode: 0o700 });
  const payload = {
    version: "1.0.0",
    pid: process.pid,
    port: controlPort,
    token: controlToken,
    webUrl,
    mcpScript: resolveMcpScriptPath(),
    startedAt: new Date().toISOString(),
  };
  fs.writeFileSync(BRIDGE_FILE, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
};

const removeBridgeFile = () => {
  try {
    if (!fs.existsSync(BRIDGE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(BRIDGE_FILE, "utf8"));
    if (raw.pid === process.pid) fs.unlinkSync(BRIDGE_FILE);
  } catch {
    // ignore cleanup error
  }
};

const startControlServer = () =>
  new Promise((resolve, reject) => {
    const readJsonBody = (req) =>
      new Promise((res, rej) => {
        const chunks = [];
        let total = 0;
        req.on("data", (c) => {
          total += c.length;
          if (total > 8 * 1024 * 1024) {
            rej(new Error("Request body too large."));
            req.destroy();
            return;
          }
          chunks.push(c);
        });
        req.on("end", () => {
          try {
            const text = Buffer.concat(chunks).toString("utf8");
            res(text ? JSON.parse(text) : {});
          } catch (e) {
            rej(new Error("Invalid JSON body."));
          }
        });
        req.on("error", rej);
      });

    const server = http.createServer(async (req, res) => {
      // Strict CSRF defense: reject cross-origin browser requests completely.
      if (req.headers.origin) {
        res.writeHead(403, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "Cross-origin requests are not allowed." }));
        return;
      }
      const auth = req.headers.authorization || "";
      if (auth !== `Bearer ${controlToken}`) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "Unauthorized." }));
        return;
      }
      const send = (status, body) => {
        res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify(body));
      };
      const urlPath = (req.url || "/").split("?")[0];
      if (req.method === "GET" && urlPath === "/health") {
        send(200, { ok: true, pid: process.pid, ready: rendererReady, webUrl, version: "1.0.0" });
        return;
      }
      if (req.method === "POST" && urlPath === "/rpc") {
        try {
          const body = await readJsonBody(req);
          const method = String(body.method || "").trim();
          const params = body.params && typeof body.params === "object" ? body.params : {};
          if (!method) {
            send(400, { ok: false, error: "Missing `method`." });
            return;
          }
          if (method === "focus") {
            if (mainWindow && !mainWindow.isDestroyed()) {
              if (mainWindow.isMinimized()) mainWindow.restore();
              mainWindow.show();
              mainWindow.focus();
            }
            send(200, { ok: true, result: { focused: true, pid: process.pid, ready: rendererReady } });
            return;
          }
          const result = await dispatchToRenderer(method, params);
          send(200, { ok: true, result });
        } catch (err) {
          send(500, { ok: false, error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }
      send(404, { ok: false, error: "Not found." });
    });

    const listenOn = (port, fallback) => {
      server.once("error", (err) => {
        if (fallback && (err.code === "EADDRINUSE" || err.code === "EACCES")) {
          listenOn(0, false);
        } else {
          reject(err);
        }
      });
      server.listen(port, "127.0.0.1", () => {
        const addr = server.address();
        resolve({ server, port: addr.port });
      });
    };
    listenOn(PREFERRED_CONTROL_PORT, true);
  });

// -------------------------------------------------------------------------- IPC handlers
ipcMain.on("vhs:ready", () => {
  rendererReady = true;
  while (readyWaiters.length) {
    const fn = readyWaiters.shift();
    fn?.();
  }
});

ipcMain.on("vhs:response", (_event, res) => {
  const entry = pendingCommands.get(res?.id);
  if (!entry) return;
  pendingCommands.delete(res.id);
  if (res.ok) entry.resolve(res.result);
  else entry.reject(new Error(res.error || "Unknown renderer error."));
});

ipcMain.handle("vhs:read-local-file", async (_event, rawPath) => {
  const filePath = path.resolve(String(rawPath || ""));
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    throw new Error(`File not found: ${filePath}`);
  }
  const bytes = fs.readFileSync(filePath);
  return { name: path.basename(filePath), mime: mimeOf(filePath), bytes };
});

ipcMain.handle("vhs:write-local-file", async (_event, rawPath, bytes) => {
  const filePath = path.resolve(String(rawPath || ""));
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const buf = Buffer.from(bytes);
  fs.writeFileSync(filePath, buf);
  return { path: filePath, bytes: buf.byteLength };
});

ipcMain.handle("vhs:save-video-file", async (_event, rawPath, bytes, sourceExt) => {
  const targetPath = path.resolve(String(rawPath || ""));
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const buf = Buffer.from(bytes);
  const srcExt = String(sourceExt || "mp4").replace(/^\./, "").toLowerCase();
  const wantExt = path.extname(targetPath).replace(/^\./, "").toLowerCase() || srcExt;

  if (srcExt === "webm" && wantExt === "mp4") {
    const tmpWebm = path.join(os.tmpdir(), `vhs-studio-${crypto.randomUUID()}.webm`);
    try {
      fs.writeFileSync(tmpWebm, buf);
      await transcodeWebmToMp4(tmpWebm, targetPath);
      const stat = fs.statSync(targetPath);
      return { path: targetPath, bytes: stat.size, transcoded: true };
    } catch {
      const fallbackPath = targetPath.replace(/\.mp4$/i, ".webm");
      fs.writeFileSync(fallbackPath, buf);
      return {
        path: fallbackPath,
        bytes: buf.byteLength,
        transcoded: false,
        note: "Saved as WebM because system ffmpeg was unavailable to transcode Electron WebM to H.264 MP4.",
      };
    } finally {
      try {
        if (fs.existsSync(tmpWebm)) fs.unlinkSync(tmpWebm);
      } catch {
        // ignore
      }
    }
  }

  fs.writeFileSync(targetPath, buf);
  return { path: targetPath, bytes: buf.byteLength, transcoded: false };
});

ipcMain.handle("vhs:capture-window-png", async (_event, rawOutputPath) => {
  if (!mainWindow || mainWindow.isDestroyed()) throw new Error("Window is not available.");
  const image = await mainWindow.webContents.capturePage();
  const size = image.getSize();
  const png = image.toPNG();
  let savedPath;
  if (rawOutputPath) {
    savedPath = path.resolve(String(rawOutputPath));
    fs.mkdirSync(path.dirname(savedPath), { recursive: true });
    fs.writeFileSync(savedPath, png);
  }
  return {
    ...(savedPath ? { path: savedPath } : {}),
    base64: png.toString("base64"),
    width: size.width,
    height: size.height,
  };
});

// -------------------------------------------------------------------------- application window & menu
const showMcpDialog = () => {
  const mcpScript = resolveMcpScriptPath();
  const snippet = JSON.stringify(
    {
      mcpServers: {
        "vhs-studio": {
          command: "node",
          args: [mcpScript],
        },
      },
    },
    null,
    2,
  );
  const res = dialog.showMessageBoxSync(mainWindow, {
    type: "info",
    title: "VHS Studio MCP Server",
    message: "Connect AI Agents via MCP (stdio)",
    detail: `Local Control Bridge: http://127.0.0.1:${controlPort}\nDiscovery file: ${BRIDGE_FILE}\n\nMCP Config Snippet:\n${snippet}`,
    buttons: ["Copy MCP JSON", "OK"],
    defaultId: 0,
  });
  if (res === 0) clipboard.writeText(snippet);
};

const buildMenu = () => {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" },
              { type: "separator" },
              { label: "MCP Agent Setup…", click: showMcpDialog },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ]
      : []),
    {
      label: "File",
      submenu: [
        { label: "MCP Agent Setup…", click: showMcpDialog },
        { type: "separator" },
        isMac ? { role: "close" } : { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "forceReload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Help",
      submenu: [
        {
          label: "GitHub Repository",
          click: () => shell.openExternal("https://github.com/Observer-L/vhs-studio"),
        },
        {
          label: "Online Web Studio",
          click: () => shell.openExternal("https://observer-l.github.io/vhs-studio/"),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
};

const createWindow = async () => {
  rendererReady = false;
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 620,
    title: "VHS Studio",
    backgroundColor: "#0a0a0a",
    show: false,
    webPreferences: {
      preload: path.join(HERE, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });
  mainWindow = win;
  win.once("ready-to-show", () => {
    if (!process.env.VHS_STUDIO_HIDDEN) win.show();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("http://")) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });
  win.on("closed", () => {
    if (mainWindow === win) {
      mainWindow = null;
      rendererReady = false;
    }
  });
  await win.loadURL(webUrl);
};

// -------------------------------------------------------------------------- lifecycle
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    if (!fs.existsSync(path.join(WEB_DIR, "index.html"))) {
      dialog.showErrorBox("VHS Studio", `Missing built web assets at ${WEB_DIR}.\nRun "npm run desktop:build" first.`);
      app.quit();
      return;
    }
    const st = await startStaticServer(WEB_DIR);
    staticServer = st.server;
    webUrl = st.url;

    const ctl = await startControlServer();
    controlServer = ctl.server;
    controlPort = ctl.port;
    writeBridgeFile();

    buildMenu();
    await createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) void createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.on("will-quit", () => {
    removeBridgeFile();
    controlServer?.close();
    staticServer?.close();
  });
}
