import test from "node:test";
import assert from "node:assert/strict";
import { check, cost, applyAll, wantedRatio, quotedText, counts, verifyRewrite, MODELS, suggest, RATIOS, textPlace, wordChanges, sizeCostsMore, RESOLUTIONS } from "../public/engine.js";

const base = { model: "auto", ratio: "1:1", variations: 2, visibility: "public" };
const ids = (p, s = base) => check(p, s).map((f) => f.id);

test("the case seen live on ImagineArt: 9:16 typed, 1:1 set", () => {
  assert.ok(ids("9:16 poster").includes("ratio"));
  assert.ok(!ids("9:16 poster", { ...base, ratio: "9:16" }).includes("ratio"));
});
test("a clock time is not a shape", () => {
  assert.equal(wantedRatio("Open at 4:5 pm"), null);
  assert.equal(wantedRatio("Doors at 6:30"), null);
});
test("a portrait photo is not a vertical format", () => assert.equal(wantedRatio("portrait of a woman"), null));
test("formats imply a shape", () => {
  assert.equal(wantedRatio("Instagram story for a cafe").ratio, "9:16");
  assert.equal(wantedRatio("YouTube thumbnail about cars").ratio, "16:9");
});
test("exact words need a text model", () => {
  const p = 'poster with "Grand Opening"';
  assert.ok(ids(p, { ...base, model: "imagineart-2" }).includes("text-model"));
  assert.ok(!ids(p, { ...base, model: "gpt-25-sunburst" }).includes("text-model"));
});
test("curly and straight quotes both work", () => assert.deepEqual(quotedText('a "One" and “Two”'), ["One", "Two"]));
test("counts ignore numbers inside quoted words", () => {
  assert.deepEqual(counts('three cups, sign says "two eggs"').map((c) => c.n), [3]);
});
test("cost multiplies by images and tries", () => {
  assert.equal(cost({ ...base, model: "imagineart-2" }, 3), 1.5);
  assert.equal(cost(base, 3), null);
});
test("private work is flagged only when public", () => {
  assert.ok(ids("unreleased phone").includes("private"));
  assert.ok(!ids("unreleased phone", { ...base, visibility: "private" }).includes("private"));
});
test("apply all leaves nothing fixable, for every model and shape", () => {
  for (const p of ["a cat", 'Instagram story, unreleased, "Hello"', '5:4 "hello"', '21:9 "hello"', "9x16 poster"]) {
    for (const m of MODELS) for (const ratio of RATIOS) {
      const s = applyAll(p, { model: m.id, ratio, variations: 4, visibility: "public" });
      assert.deepEqual(check(p, s).filter((f) => f.fix), [], `${p} ${m.id} ${ratio}`);
      assert.equal(s.variations, 1);
    }
  }
});
test("a suggested model lists the shape and handles words", () => {
  assert.equal(suggest("5:4", true), undefined);
  for (const r of RATIOS) assert.ok(suggest(r, false).ratios.includes(r));
});
test("shapes written other ways", () => {
  for (const p of ["9x16 poster", "1080x1920 story", "story for instagram", "snapchat story", "iphone wallpaper"]) assert.equal(wantedRatio(p)?.ratio, "9:16", p);
  assert.equal(wantedRatio("thumbnail for my video").ratio, "16:9");
  assert.equal(wantedRatio("not 9:16, use 4:5").ratio, "4:5");
});
test("things that are not shapes", () => {
  for (const p of ["meet at 4:3 a.m.", "a film reel on a table", 'poster saying "9:16"', "a 2x3 grid of photos", "a 4x4 truck in the desert", "hands at 10:10", "Doors open 12:15"]) assert.equal(wantedRatio(p), null, p);
});
test("no false alarms", () => {
  for (const p of ["a secret garden", "a secret agent", '"midnight sale" in bright sunlight']) {
    assert.deepEqual(ids(p, { model: "gpt-25-sunburst", ratio: "1:1", variations: 1, visibility: "public" }), [], p);
  }
  assert.deepEqual(quotedText('a 6" ruler and a 12" pizza'), []);
});
test("empty prompt has no findings", () => assert.deepEqual(check("  ", base), []));
test("good rewrites are kept", () => {
  for (const [a, b] of [
    ["three cups", "Three steaming glass cups on oak"], ["three cups", "3 cups"], ["three cups", "three white, steaming ceramic cups"],
    ["two glass bottles", "two bottles made of glass"], ["two dogs", "two gorgeous dogs"], ["two men wearing hats", "two bearded men wearing hats"],
    ["a man, 85mm f/1.8 lens", "a man, 85mm lens at f/1.8, soft bokeh"], ["three cats", "three black and white cats"], ["three trees", "three Christmas trees"],
    ["Instagram story, 6 PM crowds", "Instagram story of evening crowds, 6 PM"],
  ]) assert.deepEqual(verifyRewrite(a, b), [], `${a} -> ${b}`);
});
test("bad rewrites are thrown away", () => {
  for (const [a, b] of [
    ["three people", "five people"], ["two men", "three women"], ["3 cups", "seven cups"], ["two cats", "two dogs chasing cats"], ["three cups", "some cups"],
    ['"Grand Opening"', '"Grand Openning"'], ["a cat", 'a cat, "MEOW"'], ["9:16 poster", "a tall poster"], ["9:16 poster", "16:9 poster"], ["a cup", "a cup, 9:16"],
    ["a cat", ""], ["a cat", undefined], ["a cat", "a".repeat(1001)],
  ]) assert.ok(verifyRewrite(a, b).length, `${a} -> ${b}`);
});
test("words are placed where the prompt says", () => {
  assert.equal(textPlace('The words "Grand Opening" at the top, three cups'), "top");
  assert.equal(textPlace('cups, text "SALE" at bottom'), "bottom");
  for (const p of ['a "SALE" sign', '"SALE" on top of a car', "a cat at the top", '"SALE" at the top of a mountain', '"A" at the top and "B" at the bottom']) assert.equal(textPlace(p), null, p);
});
test("a rewrite shows what it added and left out", () => {
  assert.deepEqual(wordChanges("a cat", "A cat, cosy room, soft light."), { added: ["cosy", "room", "soft", "light"], dropped: [] });
  assert.deepEqual(wordChanges("three cups, f/1.8, 9:16", "9:16, 3 cups at f/1.8"), { added: [], dropped: [] });
  for (const [a, b] of [["a man's hat", "A man’s hat"], ["کِتاب", "کِتاب"], ["हिन्दी", "हिन्दी"]]) assert.deepEqual(wordChanges(a, b), { added: [], dropped: [] }, a);
  assert.deepEqual(wordChanges("a", "constructor").added, ["constructor"]);
  assert.deepEqual(wordChanges("coffee shop with cups", "Cups"), { added: [], dropped: ["coffee", "shop"] });
});
test("resolution: unlisted is a stop, higher is a note, a single size is neither", () => {
  const at = (model, resolution) => ids("a cat", { model, ratio: "1:1", variations: 1, visibility: "public", resolution });
  assert.deepEqual(at("krea-3", "4K"), ["size-unsupported"]);
  assert.deepEqual(at("mj-7", "1K"), ["size-unsupported"]);
  assert.deepEqual(at("krea-3", "2K"), ["size-cost"]);
  for (const [m, r] of [["krea-3", "1K"], ["krea-3", "Default"], ["imagineart-2", "2K"]]) assert.deepEqual(at(m, r), [], `${m} ${r}`);
  for (const [m, r] of [["imagineart-2", "2K"], ["imagineart-2", "4K"], ["mj-7", "2K"], ["krea-3", "1K"]]) assert.ok(!sizeCostsMore({ model: m, resolution: r }), `${m} ${r}`);
  assert.equal(applyAll("a cat", { model: "krea-3", ratio: "1:1", variations: 1, visibility: "public", resolution: "2K" }).resolution, "1K");
});
test("apply all settles for every model and resolution", () => {
  for (const m of MODELS) for (const resolution of RESOLUTIONS) {
    const s = applyAll('9:16 "SALE"', { model: m.id, ratio: "1:1", variations: 4, visibility: "public", resolution });
    assert.deepEqual(check('9:16 "SALE"', s), [], `${m.id} ${resolution}`);
  }
});
test("saying no to a shape does not ask for it", () => {
  for (const p of ["poster, not an Instagram story", "I don't want a YouTube thumbnail", "without the Instagram story look", "not 9:16", "not in 9:16", "do not make it 9:16"]) assert.equal(wantedRatio(p), null, p);
  assert.equal(wantedRatio("not an Instagram story, a YouTube thumbnail").ratio, "16:9");
  assert.equal(wantedRatio("not 9:16 but 4:5").ratio, "4:5");
  for (const p of ["no text on a YouTube thumbnail", "no text YouTube thumbnail", "no people, YouTube thumbnail", "not only a YouTube thumbnail", "no one in a YouTube thumbnail"]) assert.equal(wantedRatio(p)?.ratio, "16:9", p);
});
test("saying no to a count or a clash, but never losing a warning", () => {
  assert.deepEqual(counts("a room without three chairs"), []);
  assert.deepEqual(counts("a room without three chairs", true), [{ n: 3, thing: "chairs" }]);
  assert.deepEqual(counts("no people, three cups"), [{ n: 3, thing: "cups" }]);
  assert.deepEqual(counts("no more than three cups"), [{ n: 3, thing: "cups" }]);
  assert.deepEqual(counts("not two but three cups"), [{ n: 3, thing: "cups" }]);
  assert.ok(!ids("street at night, no bright sunlight").some((i) => i.startsWith("clash")));
  assert.ok(ids("street at night, bright sunlight").some((i) => i.startsWith("clash")));
  for (const p of ["product not announced yet", "New speaker, do not show before launch", "do not make this unreleased speaker look cheap"]) assert.ok(ids(p).includes("private"), p);
  assert.deepEqual(counts("don't make the three cups overlap"), [{ n: 3, thing: "cups" }]);
  assert.equal(wantedRatio("do not make the Instagram story too busy").ratio, "9:16");
  assert.equal(wantedRatio('no "SALE" on the YouTube thumbnail').ratio, "16:9");
  assert.equal(wantedRatio("Text: no\nInstagram story").ratio, "9:16");
});
test("a rewrite may not turn a no into a yes", () => {
  assert.equal(verifyRewrite("a room without three chairs", "A room with three chairs").length, 1);
  assert.equal(verifyRewrite("poster, not an Instagram story", "An Instagram story poster").length, 1);
  assert.deepEqual(verifyRewrite("a room without three chairs", "A bright room without three chairs"), []);
});
