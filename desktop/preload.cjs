"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("vhsDesktop", {
  isDesktop: true,
  platform: process.platform,
  version: "1.0.0",
  onCommand(handler) {
    const listener = (_event, req) => handler(req);
    ipcRenderer.on("vhs:command", listener);
    return () => ipcRenderer.removeListener("vhs:command", listener);
  },
  sendResponse(res) {
    ipcRenderer.send("vhs:response", res);
  },
  notifyReady() {
    ipcRenderer.send("vhs:ready");
  },
  readLocalFile(filePath) {
    return ipcRenderer.invoke("vhs:read-local-file", filePath);
  },
  writeLocalFile(filePath, bytes) {
    return ipcRenderer.invoke("vhs:write-local-file", filePath, bytes);
  },
  saveVideoFile(filePath, bytes, sourceExt) {
    return ipcRenderer.invoke("vhs:save-video-file", filePath, bytes, sourceExt);
  },
  captureWindowPng(outputPath) {
    return ipcRenderer.invoke("vhs:capture-window-png", outputPath);
  },
});
