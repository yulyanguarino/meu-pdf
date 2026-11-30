// Electron main process: window, native dialogs and the backend lifecycle.
const { app, BrowserWindow, dialog, ipcMain, shell, Menu } = require("electron");
const path = require("node:path");
const { startBundledBackend } = require("./backend");
const updater = require("./updater");

const DEV = process.env.NOSSOPDF_DEV === "1";
const DEV_FRONTEND = "http://localhost:5173";
const DEV_BACKEND = "http://127.0.0.1:8765";

let mainWindow = null;
let backend = null;
let pendingFiles = pdfArgs(process.argv);

function pdfArgs(argv) {
  return argv.slice(1).filter((a) => /\.pdf$/i.test(a) && !a.startsWith("--"));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    const files = pdfArgs(argv);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      if (files.length) mainWindow.webContents.send("open-files", files);
    }
  });
  app.whenReady().then(start);
}

const LOADING_PAGE =
  "data:text/html;charset=utf-8," +
  encodeURIComponent(`<!doctype html><html><body style="margin:0;height:100vh;display:flex;align-items:center;
  justify-content:center;font-family:Segoe UI,sans-serif;background:#f4f5f8;color:#636a78">
  <div style="text-align:center"><div style="font-size:22px;font-weight:600;color:#171a21">Nosso<span style="color:#4f46e5">PDF</span></div>
  <div style="margin-top:8px;font-size:13px">Iniciando…</div></div></body></html>`);

async function start() {
  Menu.setApplicationMenu(null);
  registerIpc();

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: "NossoPDF",
    backgroundColor: "#f4f5f8",
    icon: path.join(__dirname, "..", "build", "icon.png"),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  mainWindow.once("ready-to-show", () => mainWindow.show());
  hardenWindow(mainWindow);
  await mainWindow.loadURL(LOADING_PAGE);

  try {
    backend = DEV
      ? { baseUrl: DEV_BACKEND, token: null, stop: () => {} }
      : await startBundledBackend({
          resourcesPath: process.resourcesPath,
          logDir: path.join(app.getPath("userData"), "logs"),
        });
  } catch (err) {
    dialog.showErrorBox("NossoPDF", `Não foi possível iniciar o NossoPDF.\n\n${err.message}`);
    app.quit();
    return;
  }

  await mainWindow.loadURL(DEV ? DEV_FRONTEND : `${backend.baseUrl}/`);
  updater.initUpdater((status) => mainWindow?.webContents.send("update-status", status));
  if (DEV) mainWindow.webContents.openDevTools({ mode: "detach" });
}

/** Blocks navigation away from the app and opens external links in the browser. */
function hardenWindow(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    const allowed = DEV ? DEV_FRONTEND : backend?.baseUrl;
    if (!allowed || !url.startsWith(allowed)) event.preventDefault();
  });
  // The page asks before closing with unsaved changes.
  win.webContents.on("will-prevent-unload", (event) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: "warning",
      buttons: ["Sair sem salvar", "Cancelar"],
      defaultId: 1,
      cancelId: 1,
      title: "Alterações não salvas",
      message: "Há alterações não salvas neste documento.",
      detail: "Se sair agora, as alterações serão perdidas.",
    });
    if (choice === 0) event.preventDefault(); // allow unload
  });
}

function registerIpc() {
  const pdfFilter = [{ name: "Documentos PDF", extensions: ["pdf"] }];

  ipcMain.handle("backend-info", () => ({ baseUrl: backend?.baseUrl ?? "", token: backend?.token ?? null }));

  ipcMain.handle("open-pdf-dialog", async (_e, multiple) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Abrir PDF",
      filters: pdfFilter,
      properties: multiple ? ["openFile", "multiSelections"] : ["openFile"],
    });
    return result.canceled ? [] : result.filePaths;
  });

  ipcMain.handle("save-pdf-dialog", async (_e, defaultName) => {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: "Salvar PDF",
      defaultPath: String(defaultName || "documento.pdf"),
      filters: pdfFilter,
    });
    if (result.canceled || !result.filePath) return null;
    return /\.pdf$/i.test(result.filePath) ? result.filePath : `${result.filePath}.pdf`;
  });

  ipcMain.handle("select-folder-dialog", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Escolha a pasta onde salvar os arquivos",
      properties: ["openDirectory", "createDirectory"],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.on("show-item-in-folder", (_e, filePath) => {
    if (typeof filePath === "string") shell.showItemInFolder(filePath);
  });

  ipcMain.handle("take-pending-files", () => {
    const files = pendingFiles;
    pendingFiles = [];
    return files;
  });

  ipcMain.handle("app-version", () => app.getVersion());
  ipcMain.handle("update-status", () => updater.getUpdateStatus());
  ipcMain.handle("check-for-updates", () => updater.checkForUpdates());
  ipcMain.on("install-update", () => updater.installUpdate());

  ipcMain.on("set-title", (_e, title) => {
    if (mainWindow && typeof title === "string") mainWindow.setTitle(title);
  });
}

app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => backend?.stop());
