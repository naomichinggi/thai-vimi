export const DEFAULT_OWNER_HASH =
  "8f6c647691192d972796d1721c3d1c82c4b4e728862673f42b8157725b739349";

export const DEFAULT_STATE = {
  open: true,
  events: [
    { id: "mp1", name: "Mask Party", place: "SBH", date: "2026-12-07", start: "15:00", end: "21:30", note: "" },
    { id: "mp2", name: "Mask Party", place: "SBH", date: "2026-12-08", start: "15:00", end: "21:30", note: "" },
    { id: "az1", name: "Bazaar Al Azhar Cikarang", place: "Al Azhar Cikarang", date: "2026-11-25", start: "06:30", end: "15:30", note: "Bazaar 25–28 November" },
    { id: "az2", name: "Bazaar Al Azhar Cikarang", place: "Al Azhar Cikarang", date: "2026-11-26", start: "06:30", end: "15:30", note: "Bazaar 25–28 November" },
    { id: "az3", name: "Bazaar Al Azhar Cikarang", place: "Al Azhar Cikarang", date: "2026-11-27", start: "06:30", end: "15:30", note: "Bazaar 25–28 November" },
    { id: "az4", name: "Bazaar Al Azhar Cikarang", place: "Al Azhar Cikarang", date: "2026-11-28", start: "06:30", end: "15:30", note: "Bazaar 25–28 November" }
  ]
};

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const encoder = new TextEncoder();

export function cloneDefaultState() {
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

export async function sha256Hex(input) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(String(input ?? "")));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function importHmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

function toBase64Url(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function signPayload(payloadB64, secret) {
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payloadB64));
  return toBase64Url(new Uint8Array(sig));
}

export async function createAuthToken(secret) {
  const payload = JSON.stringify({ role: "owner", exp: Date.now() + TOKEN_TTL_MS });
  const payloadB64 = toBase64Url(encoder.encode(payload));
  const sig = await signPayload(payloadB64, secret);
  return `${payloadB64}.${sig}`;
}

export async function verifyAuthToken(token, secret) {
  if (typeof token !== "string" || !token.includes(".")) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payloadB64, sig] = parts;
  const expectedSig = await signPayload(payloadB64, secret);
  if (!safeEqual(sig, expectedSig)) return false;
  try {
    const padded = payloadB64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((payloadB64.length + 3) % 4);
    const parsed = JSON.parse(atob(padded));
    return parsed?.role === "owner" && typeof parsed.exp === "number" && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export function sanitizeState(raw) {
  if (!raw || typeof raw !== "object") return cloneDefaultState();
  const open = typeof raw.open === "boolean" ? raw.open : true;
  const events = Array.isArray(raw.events) ? raw.events.filter(isValidStoredEvent).map(normalizeEvent) : [];
  return { open, events };
}

function isValidStoredEvent(ev) {
  return (
    ev &&
    typeof ev === "object" &&
    typeof ev.name === "string" &&
    typeof ev.place === "string" &&
    typeof ev.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(ev.date)
  );
}

function normalizeEvent(ev) {
  return {
    id: String(ev.id || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`).slice(0, 64),
    name: String(ev.name).trim().slice(0, 120),
    place: String(ev.place).trim().slice(0, 140),
    date: String(ev.date).trim(),
    start: /^\d{2}:\d{2}$/.test(String(ev.start || "")) ? String(ev.start) : "10:00",
    end: /^\d{2}:\d{2}$/.test(String(ev.end || "")) ? String(ev.end) : "16:00",
    note: typeof ev.note === "string" ? ev.note.trim().slice(0, 240) : "",
    ...(ev.demo ? { demo: true } : {})
  };
}

function validateNewEvent(body) {
  if (!body || typeof body !== "object") return { error: "Data jadwal tidak valid" };
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const place = typeof body.place === "string" ? body.place.trim() : "";
  const date = typeof body.date === "string" ? body.date.trim() : "";
  const start = typeof body.start === "string" ? body.start.trim() : "";
  const end = typeof body.end === "string" ? body.end.trim() : "";
  const note = typeof body.note === "string" ? body.note.trim() : "";

  if (!name || !place || !date) {
    return { error: "Isi nama acara, lokasi, dan tanggal dulu" };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { error: "Format tanggal tidak valid" };
  }
  if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) {
    return { error: "Format jam tidak valid" };
  }
  if (end <= start) {
    return { error: "Jam selesai harus setelah jam mulai" };
  }

  return {
    event: normalizeEvent({
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      name,
      place,
      date,
      start,
      end,
      note
    })
  };
}

export function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

async function readJsonBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function isAuthorized(request, authSecret) {
  const header = request.headers.get("Authorization") || "";
  if (!header.startsWith("Bearer ")) return false;
  const token = header.slice(7).trim();
  return verifyAuthToken(token, authSecret);
}

/**
 * Shared Web-Standard API router for Node.js dev server and Vercel serverless functions.
 */
export async function handleApiRequest(request, storage, options = {}) {
  const ownerHash = (options.ownerHash || DEFAULT_OWNER_HASH).toLowerCase();
  const authSecret = options.authSecret || `thai-vimi-hmac:${ownerHash}`;
  const persistent = storage.persistent !== false;
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (method === "GET" && path === "/api/health") {
    return jsonResponse({ ok: true, persistent });
  }

  if (method === "GET" && path === "/api/state") {
    const state = sanitizeState(await storage.getState());
    return jsonResponse({ ...state, persistent });
  }

  if (method === "POST" && path === "/api/login") {
    const body = await readJsonBody(request);
    const password = typeof body?.password === "string" ? body.password : "";
    if (!password) {
      return jsonResponse({ ok: false, error: "Password harus diisi" }, 400);
    }
    const candidateHash = await sha256Hex(password);
    if (!safeEqual(candidateHash, ownerHash)) {
      return jsonResponse({ ok: false, error: "Password salah. Coba lagi" }, 401);
    }
    const token = await createAuthToken(authSecret);
    return jsonResponse({ ok: true, token });
  }

  if (method === "GET" && path === "/api/session") {
    const ok = await isAuthorized(request, authSecret);
    return jsonResponse({ authenticated: ok });
  }

  // All routes below modify state and require owner authentication
  if (!(await isAuthorized(request, authSecret))) {
    return jsonResponse({ ok: false, error: "Sesi pemilik tidak valid atau sudah berakhir" }, 401);
  }

  if (method === "POST" && path === "/api/events") {
    const body = await readJsonBody(request);
    const { event, error } = validateNewEvent(body);
    if (error) return jsonResponse({ ok: false, error }, 400);

    const current = sanitizeState(await storage.getState());
    const next = { ...current, events: [...current.events, event] };
    await storage.setState(next);
    return jsonResponse({ ok: true, event, state: next, persistent }, 201);
  }

  if (method === "DELETE" && path.startsWith("/api/events/")) {
    const id = decodeURIComponent(path.slice("/api/events/".length));
    if (!id) return jsonResponse({ ok: false, error: "ID jadwal tidak ditemukan" }, 400);

    const current = sanitizeState(await storage.getState());
    const filtered = current.events.filter((e) => e.id !== id);
    if (filtered.length === current.events.length) {
      return jsonResponse({ ok: false, error: "Jadwal tidak ditemukan" }, 404);
    }
    const next = { ...current, events: filtered };
    await storage.setState(next);
    return jsonResponse({ ok: true, state: next, persistent });
  }

  if (method === "POST" && path === "/api/status") {
    const body = await readJsonBody(request);
    const current = sanitizeState(await storage.getState());
    const nextOpen = typeof body?.open === "boolean" ? body.open : !current.open;
    const next = { ...current, open: nextOpen };
    await storage.setState(next);
    return jsonResponse({ ok: true, state: next, persistent });
  }

  return jsonResponse({ ok: false, error: "Endpoint tidak ditemukan" }, 404);
}
