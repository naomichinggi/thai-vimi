import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cloneDefaultState, handleApiRequest, sanitizeState } from "./lib/api.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = path.join(__dirname, "data");
const DEFAULT_STATE_FILE = path.join(DATA_DIR, "state.json");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

function createFileStorage(stateFile = DEFAULT_STATE_FILE) {
  let writeQueue = Promise.resolve();

  async function ensureStateFile() {
    await fs.mkdir(path.dirname(stateFile), { recursive: true });
    try {
      await fs.access(stateFile);
    } catch {
      await fs.writeFile(stateFile, JSON.stringify(cloneDefaultState(), null, 2), "utf8");
    }
  }

  return {
    async getState() {
      await ensureStateFile();
      try {
        const raw = await fs.readFile(stateFile, "utf8");
        return sanitizeState(JSON.parse(raw));
      } catch {
        return cloneDefaultState();
      }
    },
    async setState(nextState) {
      const clean = sanitizeState(nextState);
      writeQueue = writeQueue.then(async () => {
        await fs.mkdir(path.dirname(stateFile), { recursive: true });
        const tmp = `${stateFile}.tmp`;
        await fs.writeFile(tmp, JSON.stringify(clean, null, 2), "utf8");
        await fs.rename(tmp, stateFile);
      });
      await writeQueue;
    }
  };
}

async function readNodeRequest(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const host = req.headers.host || "localhost";
  const url = `http://${host}${req.url || "/"}`;
  const init = {
    method: req.method,
    headers: req.headers
  };
  if (body && req.method !== "GET" && req.method !== "HEAD") {
    init.body = body;
  }
  return new Request(url, init);
}

async function sendWebResponse(res, webRes) {
  const headers = {};
  webRes.headers.forEach((value, key) => {
    headers[key] = value;
  });
  res.writeHead(webRes.status, headers);
  const buf = Buffer.from(await webRes.arrayBuffer());
  res.end(buf);
}

async function serveStatic(reqPath, res) {
  const normalized = reqPath === "/" ? "/index.html" : reqPath;
  const resolved = path.resolve(PUBLIC_DIR, `.${normalized}`);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  try {
    const stat = await fs.stat(resolved);
    if (!stat.isFile()) throw new Error("Not a file");
    const ext = path.extname(resolved).toLowerCase();
    const content = await fs.readFile(resolved);
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600"
    });
    res.end(content);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
  }
}

export function createServer(options = {}) {
  const storage = createFileStorage(options.stateFile || DEFAULT_STATE_FILE);
  return http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      if (reqUrl.pathname.startsWith("/api/")) {
        const webReq = await readNodeRequest(req);
        const webRes = await handleApiRequest(webReq, storage, {
          ownerHash: options.ownerHash || process.env.OWNER_HASH,
          authSecret: options.authSecret || process.env.AUTH_SECRET
        });
        await sendWebResponse(res, webRes);
        return;
      }

      if (req.method === "GET" || req.method === "HEAD") {
        await serveStatic(reqUrl.pathname, res);
        return;
      }

      res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Method Not Allowed");
    } catch (err) {
      console.error("Server error:", err);
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: "Terjadi kesalahan server" }));
    }
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const storage = createFileStorage(DEFAULT_STATE_FILE);
  await storage.getState();
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || "0.0.0.0";
  const server = createServer();
  server.listen(port, host, () => {
    console.log(`Thai Vimi Tea berjalan di http://localhost:${port}`);
  });
}
