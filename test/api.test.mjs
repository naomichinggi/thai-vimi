import test from "node:test";
import assert from "node:assert/strict";
import { cloneDefaultState, handleApiRequest } from "../lib/api.js";
import worker from "../worker.js";

function createMemoryKv(initial = null) {
  const store = new Map();
  if (initial) store.set("thai_vimi_state", JSON.stringify(initial));
  return {
    async get(key, type) {
      const val = store.get(key);
      if (!val) return null;
      return type === "json" ? JSON.parse(val) : val;
    },
    async put(key, value) {
      store.set(key, String(value));
    }
  };
}

test("Cloudflare Worker API and KV storage handle login and bazaar schedules", async () => {
  const env = {
    VIMI_KV: createMemoryKv(),
    ASSETS: {
      fetch: async () => new Response("<html>Thai Vimi Tea</html>", { status: 200 })
    }
  };

  // Initial state seeded into KV
  const res1 = await worker.fetch(new Request("https://example.com/api/state"), env);
  assert.equal(res1.status, 200);
  const s1 = await res1.json();
  assert.equal(s1.open, true);
  assert.equal(s1.events.length, 6);

  // Wrong password fails
  const badLogin = await worker.fetch(
    new Request("https://example.com/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "bad" })
    }),
    env
  );
  assert.equal(badLogin.status, 401);

  // Correct owner password succeeds
  const okLogin = await worker.fetch(
    new Request("https://example.com/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "ThaiVimi2026" })
    }),
    env
  );
  assert.equal(okLogin.status, 200);
  const { token } = await okLogin.json();
  assert.ok(token);

  // Add event with invalid time rejected
  const badEv = await worker.fetch(
    new Request("https://example.com/api/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        name: "Bazaar Pagi",
        place: "SBH",
        date: "2026-12-15",
        start: "15:00",
        end: "12:00"
      })
    }),
    env
  );
  assert.equal(badEv.status, 400);

  // Add valid event persists to KV and is returned publicly
  const addEv = await worker.fetch(
    new Request("https://example.com/api/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        name: "Bazaar Kampus",
        place: "Kantin PU",
        date: "2026-12-15",
        start: "09:00",
        end: "17:00",
        note: "Promo Opening"
      })
    }),
    env
  );
  assert.equal(addEv.status, 201);
  const created = await addEv.json();
  assert.equal(created.state.events.length, 7);

  const res2 = await worker.fetch(new Request("https://example.com/api/state"), env);
  const s2 = await res2.json();
  assert.equal(s2.events.length, 7);
  assert.ok(s2.events.some((e) => e.id === created.event.id));

  // Static fallback forwards to ASSETS
  const assetRes = await worker.fetch(new Request("https://example.com/"), env);
  assert.equal(assetRes.status, 200);
  assert.match(await assetRes.text(), /Thai Vimi Tea/);

  // Direct handleApiRequest check for DELETE
  let memState = cloneDefaultState();
  const memStorage = {
    getState: async () => memState,
    setState: async (next) => { memState = next; }
  };
  const delRes = await handleApiRequest(
    new Request("https://example.com/api/events/mp1", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` }
    }),
    memStorage
  );
  assert.equal(delRes.status, 200);
  assert.equal(memState.events.length, 5);
});
