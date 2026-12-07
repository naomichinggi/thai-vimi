import { cloneDefaultState, handleApiRequest, sanitizeState } from "./lib/api.js";

const KV_KEY = "thai_vimi_state";

function createKvStorage(env) {
  return {
    async getState() {
      if (!env.VIMI_KV) return cloneDefaultState();
      const raw = await env.VIMI_KV.get(KV_KEY, "json");
      if (!raw) {
        const initial = cloneDefaultState();
        await env.VIMI_KV.put(KV_KEY, JSON.stringify(initial));
        return initial;
      }
      return sanitizeState(raw);
    },
    async setState(nextState) {
      if (!env.VIMI_KV) {
        throw new Error("KV namespace VIMI_KV belum dikonfigurasi");
      }
      const clean = sanitizeState(nextState);
      await env.VIMI_KV.put(KV_KEY, JSON.stringify(clean));
    }
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      return handleApiRequest(request, createKvStorage(env), {
        ownerHash: env.OWNER_HASH,
        authSecret: env.AUTH_SECRET
      });
    }
    return env.ASSETS.fetch(request);
  }
};
