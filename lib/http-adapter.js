/**
 * Converts a Node.js IncomingMessage (including Vercel pre-parsed req.body and
 * rewrite query `__path`) into a Web Standard Request, and writes a Web
 * Standard Response back to ServerResponse.
 */
export async function toWebRequest(req) {
  const proto = req.headers["x-forwarded-proto"] || "http";
  const host = req.headers.host || "localhost";
  const parsed = new URL(req.url || "/", `${proto}://${host}`);

  const rewrittenPath = parsed.searchParams.get("__path");
  if (rewrittenPath !== null) {
    parsed.searchParams.delete("__path");
    const cleanSub = rewrittenPath.replace(/^\/+/, "");
    parsed.pathname = cleanSub ? `/api/${cleanSub}` : "/api";
  }

  const method = (req.method || "GET").toUpperCase();
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers || {})) {
    if (v === undefined) continue;
    headers.set(k, Array.isArray(v) ? v.join(", ") : String(v));
  }

  const init = { method, headers };
  if (method !== "GET" && method !== "HEAD") {
    if (req.body !== undefined && req.body !== null) {
      if (typeof req.body === "string" || Buffer.isBuffer(req.body)) {
        init.body = req.body;
      } else {
        init.body = JSON.stringify(req.body);
      }
    } else {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      if (chunks.length) init.body = Buffer.concat(chunks);
    }
  }

  return new Request(parsed.toString(), init);
}

export async function sendWebResponse(res, webRes) {
  const headers = {};
  webRes.headers.forEach((value, key) => {
    headers[key] = value;
  });
  res.writeHead(webRes.status, headers);
  const buf = Buffer.from(await webRes.arrayBuffer());
  res.end(buf);
}
