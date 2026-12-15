/* Heart Hotel "Make it yours" helper: one POST /v1/customize per request. Stateless: nothing is stored or logged.
   The page sends only the teacher's request, the names of the questions and the current colours, never rooms or people. */
import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM, OPS_SCHEMA } from "./prompt.js";

const MAX_TEXT = 300, MAX_BODY = 8000;
const RATE = { max: 40, windowMs: 10 * 60 * 1000 };
const buckets = new Map();   // best effort, per server instance

/* Take out things that could identify someone before the text goes anywhere. */
export function scrub(text){
  return String(text || "").slice(0, MAX_TEXT)
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[hidden]")
    .replace(/https?:\/\/\S+|www\.\S+/gi, "[hidden]")
    .replace(/\+?\d[\d\s().-]{5,}\d/g, "[hidden]");
}

function cors(origin, env){
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
  const ok = allowed.includes(origin);
  return { ok, headers: {
    "Access-Control-Allow-Origin": ok ? origin : "null",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  } };
}
const json = (obj, status, headers) => new Response(JSON.stringify(obj), { status, headers: { ...headers, "Content-Type": "application/json" } });

function limited(ip, now){
  const b = buckets.get(ip);
  if (!b || now - b.start > RATE.windowMs){ buckets.set(ip, { start: now, n: 1 }); return false; }
  b.n++;
  return b.n > RATE.max;
}

export function buildMessages(body){
  const fields = (Array.isArray(body.fields) ? body.fields : []).slice(0, 30)
    .filter(f => f && typeof f.key === "string" && typeof f.label === "string")
    .map(f => `- ${f.key}: ${f.label.slice(0, 60)}`).join("\n");
  const theme = body.theme && typeof body.theme === "object" ? JSON.stringify(body.theme).slice(0, 600) : "{}";
  return [{ role: "user", content:
    `Picture: ${String(body.picture || "Hotel").slice(0, 20)}\n\nField keys you may use:\n${fields}\n\nCurrent theme: ${theme}\n\nTeacher's request: ${scrub(body.request)}` }];
}

export function makeHandler(createMessage){
  return {
    async fetch(request, env){
      const url = new URL(request.url);
      const c = cors(request.headers.get("Origin") || "", env);
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: c.headers });
      if (url.pathname === "/v1/health") return json({ ok: true, ready: !!env.ANTHROPIC_API_KEY }, 200, c.headers);
      if (url.pathname !== "/v1/customize" || request.method !== "POST") return json({ error: "not found" }, 404, c.headers);
      if (!c.ok) return json({ error: "origin not allowed" }, 403, c.headers);
      if (!env.ANTHROPIC_API_KEY) return json({ error: "helper not configured" }, 503, c.headers);
      if (limited(request.headers.get("cf-connecting-ip") || "?", Date.now())) return json({ error: "slow down" }, 429, c.headers);

      const raw = await request.text();
      if (raw.length > MAX_BODY) return json({ error: "too big" }, 413, c.headers);
      let body; try { body = JSON.parse(raw); } catch(e){ return json({ error: "bad json" }, 400, c.headers); }
      if (!body || typeof body.request !== "string" || !body.request.trim()) return json({ error: "bad request" }, 400, c.headers);

      let out;
      try { out = await createMessage(env, { system: SYSTEM, messages: buildMessages(body) }); }
      catch(e){ return json({ error: "helper unavailable" }, 502, c.headers); }
      if (!out || typeof out.reply !== "string") return json({ error: "helper unavailable" }, 502, c.headers);
      out.reply = out.reply.slice(0, 400);
      return json(out, 200, c.headers);   // the page checks every value again before using it
    }
  };
}

export async function claudeMessage(env, { system, messages }){
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 25000 });
  const response = await client.beta.messages.create({
    model: env.MODEL || "claude-sonnet-5-5",
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system,
    messages,
    output_config: { effort: "low", format: { type: "json_schema", schema: OPS_SCHEMA } }
  });
  if (response.stop_reason === "refusal") return { reply: "I can't make that change, but I can help with the look, new choices or a new question." };
  const text = response.content.filter(b => b.type === "text").map(b => b.text).join("");
  return JSON.parse(text);
}

export default makeHandler(claudeMessage);
