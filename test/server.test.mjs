import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createServer } from "../scripts/dev-server.js";

test("Thai Vimi Tea API, owner login, schedule persistence, and public HTML", async (t) => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "thai-vimi-test-"));
  const stateFile = path.join(tmpDir, "state.json");
  const server = createServer({ stateFile });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  // 1. Public HTML loads cleanly without Claude-artifact dependency
  const htmlRes = await fetch(`${baseUrl}/`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.match(html, /Thai Vimi Tea/);
  assert.match(html, /Login pemilik/);
  assert.doesNotMatch(html, /claude\.use\(/);

  // 2. Public state returns initial schedule
  const stateRes1 = await fetch(`${baseUrl}/api/state`);
  assert.equal(stateRes1.status, 200);
  const state1 = await stateRes1.json();
  assert.equal(state1.open, true);
  assert.equal(state1.events.length, 6);

  // 3. Unauthenticated mutation is rejected
  const unauthRes = await fetch(`${baseUrl}/api/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Bazaar Test",
      place: "PU Hall",
      date: "2026-12-20",
      start: "10:00",
      end: "16:00"
    })
  });
  assert.equal(unauthRes.status, 401);

  // 4. Wrong owner password is rejected
  const badLoginRes = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "wrong-password" })
  });
  assert.equal(badLoginRes.status, 401);

  // 5. Valid owner login returns token and authenticates session
  const loginRes = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: "ThaiVimi2026" })
  });
  assert.equal(loginRes.status, 200);
  const loginData = await loginRes.json();
  assert.equal(loginData.ok, true);
  assert.ok(loginData.token);

  const sessionRes = await fetch(`${baseUrl}/api/session`, {
    headers: { Authorization: `Bearer ${loginData.token}` }
  });
  assert.equal(sessionRes.status, 200);
  assert.deepEqual(await sessionRes.json(), { authenticated: true });

  // 6. Owner adds a new bazaar schedule and public GET /api/state immediately reflects it
  const addRes = await fetch(`${baseUrl}/api/events`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${loginData.token}`
    },
    body: JSON.stringify({
      name: "Bazaar Dorm Hall A",
      place: "Lobi Dorm Putra",
      date: "2026-12-20",
      start: "10:00",
      end: "16:00",
      note: "Gratis topping boba"
    })
  });
  assert.equal(addRes.status, 201);
  const addData = await addRes.json();
  assert.equal(addData.ok, true);
  assert.equal(addData.event.name, "Bazaar Dorm Hall A");

  const stateRes2 = await fetch(`${baseUrl}/api/state`);
  const state2 = await stateRes2.json();
  assert.equal(state2.events.length, 7);
  assert.ok(state2.events.some((e) => e.id === addData.event.id && e.place === "Lobi Dorm Putra"));

  // 7. Persisted to disk
  const persisted = JSON.parse(await fs.readFile(stateFile, "utf8"));
  assert.equal(persisted.events.length, 7);

  // 8. Owner toggles store status and deletes test event
  const statusRes = await fetch(`${baseUrl}/api/status`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${loginData.token}`
    },
    body: JSON.stringify({ open: false })
  });
  assert.equal(statusRes.status, 200);
  const statusData = await statusRes.json();
  assert.equal(statusData.state.open, false);

  const delRes = await fetch(`${baseUrl}/api/events/${encodeURIComponent(addData.event.id)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${loginData.token}` }
  });
  assert.equal(delRes.status, 200);
  const delData = await delRes.json();
  assert.equal(delData.state.events.length, 6);
});
