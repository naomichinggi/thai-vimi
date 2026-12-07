import { cloneDefaultState, handleApiRequest, sanitizeState } from "../lib/api.js";
import { sendWebResponse, toWebRequest } from "../lib/http-adapter.js";

const STATE_KEY = "thai_vimi_state";

function createRedisStorage(restUrl, restToken) {
  const baseUrl = restUrl.replace(/\/+$/, "");

  async function redisCommand(args) {
    const res = await fetch(baseUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${restToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(args)
    });
    if (!res.ok) {
      throw new Error(`Redis error (${res.status})`);
    }
    const payload = await res.json();
    return payload.result;
  }

  return {
    persistent: true,
    async getState() {
      const raw = await redisCommand(["GET", STATE_KEY]);
      if (!raw) {
        const initial = cloneDefaultState();
        await redisCommand(["SET", STATE_KEY, JSON.stringify(initial)]);
        return initial;
      }
      return sanitizeState(typeof raw === "string" ? JSON.parse(raw) : raw);
    },
    async setState(nextState) {
      const clean = sanitizeState(nextState);
      await redisCommand(["SET", STATE_KEY, JSON.stringify(clean)]);
    }
  };
}

function createMemoryStorage() {
  let state = cloneDefaultState();
  return {
    persistent: false,
    async getState() {
      return state;
    },
    async setState(nextState) {
      state = sanitizeState(nextState);
    }
  };
}

const memoryStorage = createMemoryStorage();

function resolveStorage() {
  const restUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const restToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (restUrl && restToken) {
    return createRedisStorage(restUrl, restToken);
  }
  return memoryStorage;
}

export function createVercelHandler(options = {}) {
  return async function handler(req, res) {
    try {
      const storage = options.storage || resolveStorage();
      const webReq = await toWebRequest(req);
      const webRes = await handleApiRequest(webReq, storage, {
        ownerHash: options.ownerHash || process.env.OWNER_HASH,
        authSecret: options.authSecret || process.env.AUTH_SECRET
      });
      await sendWebResponse(res, webRes);
    } catch (err) {
      console.error("Vercel API error:", err);
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ ok: false, error: "Terjadi kesalahan server" }));
    }
  };
}

export default createVercelHandler();
