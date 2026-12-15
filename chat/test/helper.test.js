import test from "node:test";
import assert from "node:assert/strict";
import { makeHandler, scrub, buildMessages } from "../src/index.js";

const env = { ANTHROPIC_API_KEY: "test", ALLOWED_ORIGINS: "http://localhost:8790" };
const req = (body, origin = "http://localhost:8790") => new Request("http://x/v1/customize", { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });

test("scrub hides emails, links and phone numbers", () => {
  assert.equal(scrub("mail a@b.com or 617-555-0101 or https://x.y"), "mail [hidden] or [hidden] or [hidden]");
});
test("only the request, field names and theme reach the model", () => {
  const m = buildMessages({ request: "beach look", fields: [{ key: "door", label: "The door" }], theme: { bg: "#ffffff" }, rooms: [{ name: "Secret" }] });
  assert.match(m[0].content, /beach look/); assert.doesNotMatch(m[0].content, /Secret/);
});
test("returns the model's changes", async () => {
  const h = makeHandler(async () => ({ reply: "Done.", theme: { bg: "#EAF7FB" } }));
  const r = await h.fetch(req({ request: "beach" }), env);
  assert.equal(r.status, 200); assert.equal((await r.json()).theme.bg, "#EAF7FB");
});
test("blocks other websites", async () => {
  const h = makeHandler(async () => ({ reply: "x" }));
  assert.equal((await h.fetch(req({ request: "x" }, "https://evil.example"), env)).status, 403);
});
test("rejects an empty request", async () => {
  const h = makeHandler(async () => ({ reply: "x" }));
  assert.equal((await h.fetch(req({ request: "  " }), env)).status, 400);
});
