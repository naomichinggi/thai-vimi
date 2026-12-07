import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { createVercelHandler } from "../api/index.js";

function runMockHandler(handler, { method = "GET", url = "/api/state", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = new Readable({
      read() {
        if (body !== undefined && typeof body !== "object") {
          this.push(String(body));
        }
        this.push(null);
      }
    });
    req.method = method;
    req.url = url;
    req.headers = { host: "thai-vimi.vercel.app", ...headers };
    if (body !== undefined && typeof body === "object") {
      req.body = body;
    }

    const resHeaders = {};
    const chunks = [];
    const res = {
      statusCode: 200,
      setHeader(k, v) {
        resHeaders[k.toLowerCase()] = v;
      },
      writeHead(status, hdrs = {}) {
        res.statusCode = status;
        for (const [k, v] of Object.entries(hdrs)) {
          resHeaders[k.toLowerCase()] = v;
        }
      },
      end(chunk) {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        const raw = Buffer.concat(chunks).toString("utf8");
        let json = null;
        try {
          json = JSON.parse(raw);
        } catch {}
        resolve({ status: res.statusCode, headers: resHeaders, text: raw, json });
      }
    };

    Promise.resolve(handler(req, res)).catch(reject);
  });
}

test("Vercel serverless handler handles __path rewrites, pre-parsed JSON body, auth, and bazaar CRUD", async () => {
  let mem = null;
  const mockKv = {
    persistent: true,
    async getState() {
      return mem;
    },
    async setState(next) {
      mem = next;
    }
  };
  const handler = createVercelHandler({ storage: mockKv });

  // 1. Initial GET via Vercel rewrite `?__path=state`
  const r1 = await runMockHandler(handler, { method: "GET", url: "/api/index.js?__path=state" });
  assert.equal(r1.status, 200);
  assert.equal(r1.json.open, true);
  assert.equal(r1.json.events.length, 6);
  assert.equal(r1.json.persistent, true);

  // 2. Wrong password rejected with pre-parsed Vercel req.body
  const badLogin = await runMockHandler(handler, {
    method: "POST",
    url: "/api/index.js?__path=login",
    headers: { "content-type": "application/json" },
    body: { password: "wrong" }
  });
  assert.equal(badLogin.status, 401);

  // 3. Valid owner login works
  const okLogin = await runMockHandler(handler, {
    method: "POST",
    url: "/api/index.js?__path=login",
    headers: { "content-type": "application/json" },
    body: { password: "ThaiVimi2026" }
  });
  assert.equal(okLogin.status, 200);
  assert.ok(okLogin.json.token);

  // 4. Add event works with `__path=events`
  const addEv = await runMockHandler(handler, {
    method: "POST",
    url: "/api/index.js?__path=events",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${okLogin.json.token}`
    },
    body: {
      name: "Bazaar Vercel Test",
      place: "Kantin PU",
      date: "2026-12-22",
      start: "09:00",
      end: "16:00",
      note: "Auto sync"
    }
  });
  assert.equal(addEv.status, 201);
  assert.equal(addEv.json.state.events.length, 7);

  // 5. Delete event works with `__path=events/<id>`
  const delEv = await runMockHandler(handler, {
    method: "DELETE",
    url: `/api/index.js?__path=${encodeURIComponent(`events/${addEv.json.event.id}`)}`,
    headers: { authorization: `Bearer ${okLogin.json.token}` }
  });
  assert.equal(delEv.status, 200);
  assert.equal(delEv.json.state.events.length, 6);
});
