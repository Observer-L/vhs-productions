/**
 * Live desktop & MCP automation bridge contract between the VHS Studio renderer
 * (`app/src/main.tsx`) and the Electron preload/main process (`desktop/preload.cjs`).
 *
 * When running inside Electron, `window.vhsDesktop` is exposed via `contextBridge`.
 * Commands sent by external MCP agents over `stdio` -> `desktop/mcp-server.mjs` ->
 * Electron loopback RPC -> IPC arrive here and execute against live React state.
 */

export type BridgeRequest = {
  id: string;
  method: string;
  params?: Record<string, unknown>;
};

export type BridgeResponse = {
  id: string;
  ok: boolean;
  result?: unknown;
  error?: string;
};

export type LocalFileData = {
  name: string;
  mime: string;
  bytes: Uint8Array;
};

export type DesktopHostApi = {
  readonly isDesktop: true;
  readonly platform: string;
  readonly version: string;
  onCommand: (handler: (req: BridgeRequest) => void) => () => void;
  sendResponse: (res: BridgeResponse) => void;
  notifyReady: () => void;
  readLocalFile: (filePath: string) => Promise<LocalFileData>;
  writeLocalFile: (filePath: string, bytes: Uint8Array) => Promise<{ path: string; bytes: number }>;
  saveVideoFile: (
    filePath: string,
    bytes: Uint8Array,
    sourceExt: string,
  ) => Promise<{ path: string; bytes: number; transcoded?: boolean; note?: string }>;
  captureWindowPng: (outputPath?: string) => Promise<{ path?: string; base64: string; width: number; height: number }>;
};

export type BridgeHandler = (method: string, params: Record<string, unknown>) => Promise<unknown>;

declare global {
  interface Window {
    vhsDesktop?: DesktopHostApi;
    __vhsBridge?: {
      call: BridgeHandler;
      ready: boolean;
    };
  }
}

/** Attach a live command handler to both `window.__vhsBridge` and Electron IPC (if present). */
export const attachVhsBridge = (handler: BridgeHandler): (() => void) => {
  window.__vhsBridge = { call: handler, ready: true };
  const host = window.vhsDesktop;
  if (!host) {
    return () => {
      if (window.__vhsBridge?.call === handler) delete window.__vhsBridge;
    };
  }
  const off = host.onCommand((req) => {
    Promise.resolve()
      .then(() => handler(req.method, req.params ?? {}))
      .then(
        (result) => host.sendResponse({ id: req.id, ok: true, result }),
        (err) => {
          const message = err instanceof Error ? err.message : String(err);
          host.sendResponse({ id: req.id, ok: false, error: message });
        },
      );
  });
  host.notifyReady();
  return () => {
    off();
    if (window.__vhsBridge?.call === handler) delete window.__vhsBridge;
  };
};
