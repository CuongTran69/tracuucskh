import { onRequestGet } from "./functions/api/qa.js";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") {
      return json({ ok: true });
    }
    if (url.pathname === "/api/qa") {
      if (request.method !== "GET") {
        return json({ error: "Method not allowed" }, 405);
      }
      return onRequestGet({ request });
    }
    if (url.pathname.startsWith("/api/")) {
      return json({ error: "Not found" }, 404);
    }
    if (env?.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return json({ error: "Not found" }, 404);
  },
};
