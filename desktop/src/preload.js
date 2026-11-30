// Exposes a small, explicit API to the web app (window.nossopdf).
const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("nossopdf", {
  getBackendInfo: () => ipcRenderer.invoke("backend-info"),
  openPdfDialog: (multiple) => ipcRenderer.invoke("open-pdf-dialog", Boolean(multiple)),
  savePdfDialog: (defaultName) => ipcRenderer.invoke("save-pdf-dialog", defaultName),
  selectFolderDialog: () => ipcRenderer.invoke("select-folder-dialog"),
  showItemInFolder: (filePath) => ipcRenderer.send("show-item-in-folder", filePath),
  takePendingFiles: () => ipcRenderer.invoke("take-pending-files"),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  setTitle: (title) => ipcRenderer.send("set-title", title),
  getVersion: () => ipcRenderer.invoke("app-version"),
  getUpdateStatus: () => ipcRenderer.invoke("update-status"),
  checkForUpdates: () => ipcRenderer.invoke("check-for-updates"),
  installUpdate: () => ipcRenderer.send("install-update"),
  onUpdateStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on("update-status", listener);
    return () => ipcRenderer.removeListener("update-status", listener);
  },
  onOpenFiles: (callback) => {
    const listener = (_event, paths) => callback(paths);
    ipcRenderer.on("open-files", listener);
    return () => ipcRenderer.removeListener("open-files", listener);
  },
});
