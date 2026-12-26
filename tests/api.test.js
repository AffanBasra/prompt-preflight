import test from "node:test";
import assert from "node:assert/strict";

process.env.GEMINI_API_KEY = "test-a";
process.env.GROQ_API_KEY = "test-b";
const { default: handler } = await import("../api/rewrite.js");

let n = 0;
async function run(prompt, replies) {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url.includes("groq") ? "groq" : "gemini");
    const r = replies.shift();
    if (r === "down") return { ok: false, status: 429 };
    const text = JSON.stringify({ prompt: r });
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }], choices: [{ message: { content: text } }] }) };
  };
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method: "POST", body: { prompt }, headers: { "x-forwarded-for": `ip${n++}` } }, res);
  return { ...res, calls };
}

const p = 'three cups, "Grand Opening"';
const good = 'Three cups on oak, morning light, "Grand Opening" above';

test("uses Gemini first", async () => {
  const r = await run(p, [good]);
  assert.equal(r.code, 200); assert.equal(r.body.by, "Gemini"); assert.deepEqual(r.calls, ["gemini"]);
});
test("falls back to Groq when Gemini is out of quota", async () => {
  const r = await run(p, ["down", good]);
  assert.equal(r.body.by, "Groq");
});
test("falls back when Gemini breaks the words", async () => {
  const r = await run(p, ['three cups "Grand Openning"', good]);
  assert.equal(r.body.by, "Groq");
});
test("refuses when both break the words", async () => {
  const r = await run(p, ["cups", "cups"]);
  assert.equal(r.code, 422); assert.ok(r.body.problems.length);
});
test("says so when both are down", async () => assert.equal((await run(p, ["down", "down"])).code, 502));
test("rejects empty and long prompts without calling anyone", async () => {
  assert.equal((await run("", [])).code, 400);
  assert.equal((await run({}, [])).code, 400);
  const r = await run("a".repeat(1001), []);
  assert.equal(r.code, 400); assert.deepEqual(r.calls, []);
});
test("limits a visitor to six a minute, and the block ends", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  n = 900;
  const same = async () => { n = 900; return (await run(p, [good])).code; };
  for (let i = 0; i < 6; i++) assert.equal(await same(), 200);
  assert.equal(await same(), 429);
  t.mock.timers.tick(61_000);
  assert.equal(await same(), 200);
});
test("keys never reach the log", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  globalThis.fetch = null;
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method: "POST", body: { prompt: p }, headers: {} }, res);
  assert.equal(res.code, 502);
  assert.ok(!JSON.stringify([log.mock.calls.map((c) => c.arguments), res.body]).includes("test-a"));
});
test("a rejected rewrite logs the reason, not the visitor's words", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  await run(p, ["cups", good]);
  const said = log.mock.calls.map((c) => c.arguments.join(" ")).join();
  assert.match(said, /Gemini rejected: It changed or dropped the words; It lost/);
  assert.ok(!said.includes("Grand") && !said.includes("cups"));
});
