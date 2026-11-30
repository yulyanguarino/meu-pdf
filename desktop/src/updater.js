// Automatic updates from GitHub Releases (electron-updater).
// The app checks on startup and every few hours, downloads in the background
// and installs when the user restarts (or when the app is closed).
const { app } = require("electron");
const { autoUpdater } = require("electron-updater");

const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

let status = { state: "idle", version: null, percent: 0, message: null };
let sendStatus = () => {};

function setStatus(patch) {
  status = { ...status, ...patch };
  sendStatus(status);
}

function check() {
  if (!app.isPackaged) return Promise.resolve();
  return autoUpdater.checkForUpdates().catch((err) => {
    // Offline or GitHub unreachable: try again later, silently.
    setStatus({ state: "error", message: err?.message ?? String(err) });
  });
}

/** `send(status)` forwards status changes to the window. */
function initUpdater(send) {
  sendStatus = send;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("checking-for-update", () => setStatus({ state: "checking", message: null }));
  autoUpdater.on("update-not-available", () => setStatus({ state: "up-to-date" }));
  autoUpdater.on("update-available", (info) =>
    setStatus({ state: "downloading", version: info.version, percent: 0 }),
  );
  autoUpdater.on("download-progress", (p) => setStatus({ state: "downloading", percent: Math.round(p.percent) }));
  autoUpdater.on("update-downloaded", (info) => setStatus({ state: "ready", version: info.version }));
  autoUpdater.on("error", (err) => setStatus({ state: "error", message: err?.message ?? String(err) }));

  if (app.isPackaged) {
    setTimeout(check, 5_000);
    setInterval(check, CHECK_EVERY_MS);
  } else {
    setStatus({ state: "disabled" });
  }
}

module.exports = {
  initUpdater,
  checkForUpdates: check,
  getUpdateStatus: () => status,
  installUpdate: () => autoUpdater.quitAndInstall(true, true),
};
