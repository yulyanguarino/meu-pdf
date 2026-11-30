// Starts and stops the Python backend that ships with the app.
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitForHealth(baseUrl, child, timeoutMs = 45_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (child.exitCode !== null) throw new Error(`O serviço encerrou (código ${child.exitCode})`);
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("O serviço do NossoPDF não respondeu a tempo");
}

/**
 * Production: runs the bundled backend executable, serving the built frontend.
 * Returns { baseUrl, token, stop }.
 */
async function startBundledBackend({ resourcesPath, logDir }) {
  const exe = path.join(resourcesPath, "backend", "nossopdf-backend.exe");
  const staticDir = path.join(resourcesPath, "frontend");
  if (!fs.existsSync(exe)) throw new Error(`Serviço não encontrado: ${exe}`);

  const port = await freePort();
  const token = crypto.randomBytes(24).toString("hex");
  fs.mkdirSync(logDir, { recursive: true });
  const log = fs.openSync(path.join(logDir, "backend.log"), "w");

  const child = spawn(exe, ["--port", String(port), "--token", token, "--static-dir", staticDir], {
    windowsHide: true,
    stdio: ["ignore", log, log],
  });
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await waitForHealth(baseUrl, child);
  } catch (err) {
    child.kill();
    throw err;
  }
  return {
    baseUrl,
    token,
    stop: () => {
      if (child.exitCode === null) child.kill();
    },
  };
}

module.exports = { startBundledBackend };
