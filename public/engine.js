// The checks. No AI and no network here: same input, same answer, every time.
// Model facts come from ImagineArt's help center, read on 26 December 2026:
// https://docs.imagine.art/image-tools/image-credits
// https://docs.imagine.art/ai-models/image-models

export const FACTS_DATE = "26 December 2026";

const R = {
  gpt: ["1:1", "4:3", "3:4", "2:3", "3:2", "9:16", "16:9", "4:5", "21:9"],
  five: ["1:1", "4:3", "3:4", "9:16", "16:9"],
};

// cost = base credits for one image. Their page does not say which quality that assumes.
// sizes = the resolutions their page lists. Empty means the model has no resolution setting.
export const MODELS = [
  { id: "auto", name: "Auto", cost: null, text: null, sizes: ["1K", "2K", "4K"], ratios: null },
  { id: "imagineart-2", name: "ImagineArt 2.0", cost: 0.25, text: false, sizes: ["2K"], ratios: ["1:1", "9:16", "16:9", "3:2", "2:3", "4:3", "3:4", "21:9", "4:5", "5:4"] },
  { id: "gpt-25-sunburst", name: "GPT Image 2.5 Sunburst", cost: 0.06, text: true, sizes: ["1K", "2K", "4K"], ratios: R.gpt },
  { id: "gpt-26-flare", name: "GPT Image 2.6 Flare", cost: 0.06, text: true, sizes: ["1K", "2K", "4K"], ratios: R.gpt },
  { id: "ideogram-4", name: "Ideogram v4", cost: 0.36, text: true, sizes: [], ratios: R.five },
  { id: "nano-3", name: "Nano Banana 3", cost: 0.32, text: false, sizes: ["1K", "2K", "4K", "8K"], ratios: ["1:1", "4:3", "3:4", "3:2", "2:3", "5:4", "4:5", "9:16", "16:9", "21:9"] },
  { id: "nano-21", name: "Nano Banana 2.1", cost: 0.27, text: false, sizes: ["1K", "2K", "4K"], ratios: ["1:1", "4:3", "3:4", "3:2", "2:3", "5:4", "4:5", "9:16", "16:9"] },
  { id: "mj-7", name: "Midjourney V7", cost: 0.6, text: false, sizes: [], ratios: ["1:1", "4:3", "3:4", "2:3", "3:2", "9:16", "16:9", "21:9"] },
  { id: "krea-3", name: "Krea 3", cost: 0.15, text: false, sizes: ["1K", "2K"], ratios: R.five },
  { id: "z-turbo", name: "Z Image Turbo", cost: 0.05, text: false, sizes: [], ratios: ["1:1", "4:3", "3:4", "2:3", "3:2", "9:16", "16:9"] },
];

export const RATIOS = ["9:16", "2:3", "3:4", "4:5", "1:1", "5:4", "4:3", "3:2", "16:9", "21:9"];
export const RESOLUTIONS = ["Default", "1K", "2K", "4K", "8K"];
export const modelById = (id) => MODELS.find((m) => m.id === id) ?? MODELS[0];
export const MAX_PROMPT = 1000;
export const ratioValue = (r) => { const [w, h] = r.split(":").map(Number); return w / h; };

// The first model that lists this shape, and handles words if we need them.
export const suggest = (ratio, needsText) => MODELS.find((m) => m.ratios?.includes(ratio) && (m.text || !needsText));

// Words the image must show, taken from double quotes.
// The (?<!\w) skips inch marks, as in: a 6" ruler.
const QUOTED = /(?<!\w)["“]([^"“”]{1,200})["”]/g;
export const quotedText = (prompt) => [...prompt.matchAll(QUOTED)].map((m) => m[1].trim()).filter(Boolean);

// Where the prompt puts its words: "Grand Opening" at the top. Null if it does not say, or has several.
export function textPlace(prompt) {
  if (quotedText(prompt).length !== 1) return null;
  const said = prompt.match(/["”]\s+(?:text\s+)?(?:at|across|near|along)\s+(?:the\s+)?(top|bottom)\b(?!\s+of\b)/i); // not "at the top of a mountain"
  return said ? said[1].toLowerCase() : null;
}

// A sign that says "midnight sale" is not a night scene, so most checks skip quoted words.
const withoutQuotes = (prompt) => prompt.replace(QUOTED, " , "); // the comma keeps the words on each side apart

// True when the words just before position i say no: "not an Instagram story", "without the three chairs".
// Only small words may sit in between, so "no text on a YouTube thumbnail" still asks for a thumbnail.
// "Do not make the story too busy" still wants the story, and a "no" does not carry over to the next line.
const SAYS_NO = /\b(?:not|no|without|never|avoid|exclude|excluding|except|(?:don|doesn|isn|shouldn)['’]t)[^\S\n]+(?:(?:want|make(?!\s+(?:the|this)\b)|include|show|add|use|have|be|like|it|this|as|in|for|at|on|a|an|the|any|of)[^\S\n]+){0,4}$/i;
const saidNoTo = (text, i) => SAYS_NO.test(text.slice(0, i));
const asksFor = (re, text) => [...text.matchAll(new RegExp(re.source, "gi"))].some((m) => !saidNoTo(text, m.index));

const FORMATS = [
  [/\b(instagram|insta|ig|facebook|whatsapp|snapchat) (story|stories|status)\b|\bstory (poster|ad|post|for (instagram|facebook|whatsapp|snapchat))\b/i, "9:16", "a story"],
  [/\b(instagram|insta|ig|facebook) reels?\b|\breels? cover\b|\btiktok\b|\byoutube shorts?\b/i, "9:16", "a vertical video cover"],
  [/\b(youtube|video) thumbnail\b|\bthumbnail for (a|my|the|our) (youtube )?video\b/i, "16:9", "a video thumbnail"],
  [/\b(desktop wallpaper|widescreen)\b/i, "16:9", "a wide screen"],
  [/\b(phone|iphone|android) wallpaper\b|\bwallpaper for (a|my) (phone|iphone)\b/i, "9:16", "a phone wallpaper"],
];

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

// What shape does the prompt itself ask for?
export function wantedRatio(prompt) {
  const text = withoutQuotes(prompt);
  // 9:16, 9x16 or 1080x1920, but not "4:3 pm" or "2x3 grid"
  const typed = /\b(\d{1,4})\s*[:x]\s*(\d{1,4})\b(?!\s*(am|pm|a\.m|p\.m|grid)\b)/gi;
  for (const match of text.matchAll(typed)) {
    if (saidNoTo(text, match.index)) continue;
    const [, w, h] = match;
    const d = +w >= 100 ? gcd(+w, +h) || 1 : 1; // only pixel sizes are reduced, so "4x4 truck" is not 1:1
    const ratio = `${w / d}:${h / d}`;
    if (RATIOS.includes(ratio)) return { ratio, why: `Your prompt says ${w}:${h}` };
  }
  for (const [re, ratio, label] of FORMATS) if (asksFor(re, text)) return { ratio, why: `Your prompt asks for ${label}, which is ${ratio}` };
  return null;
}

const NUMBERS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const PLURALS = ["people", "men", "women", "children"];
const STOP_WORDS = ["of", "with", "on", "in", "at", "or", "to", "for", "the", "a", "an", "am", "pm"];
const NOT_PLURAL = ["christmas", "canvas", "tennis", "lens"];
const isPlural = (word) => PLURALS.includes(word) || (/[^su]s$/.test(word) && !NOT_PLURAL.includes(word)); // cups, but not glass or cactus

// Finds "three white cups" as { n: 3, thing: "cups" }.
// From each number it reads up to five words ahead, to the first plural.
// With saidNo = true it returns the ones the prompt says no to, like "without three chairs".
export function counts(prompt, saidNo = false) {
  const scene = withoutQuotes(prompt).toLowerCase().replace(/\bf\/[\d.]+|\d+\.\d+/g, " "); // drop lens settings like f/1.8
  const matches = [...scene.matchAll(/[a-z0-9:'-]+/g)];
  const words = matches.map((m) => m[0]);
  const found = [];
  words.forEach((word, i) => {
    const n = Object.hasOwn(NUMBERS, word) ? NUMBERS[word] : /^([2-9]|10)$/.test(word) ? Number(word) : 0;
    if (!n || saidNoTo(scene, matches[i].index) !== saidNo) return;
    for (const next of words.slice(i + 1, i + 6)) {
      if (STOP_WORDS.includes(next) || Object.hasOwn(NUMBERS, next)) return;
      if (isPlural(next)) { found.push({ n, thing: next }); return; }
    }
  });
  return found;
}

const CLASHES = [
  [/\b(black and white|monochrome)\b/i, /\b(vibrant|colou?rful|neon colou?rs?)\b/i, "black and white", "strong colour"],
  [/\bminimal(ist|istic)?\b/i, /\b(cluttered|busy|crowded|maximalist)\b/i, "minimal", "busy"],
  [/\b(night|midnight)\b/i, /\b(midday|noon|bright sunlight)\b/i, "night", "daylight"],
  [/\b(photorealistic|photo-realistic|realistic photo)\b/i, /\b(cartoon|anime|line drawing)\b/i, "a photo", "a drawing"],
];

const PRIVATE = /\b(unreleased|confidential|not announced|unannounced|before launch|top secret|secret (launch|product|project)|internal only)\b/i;

export const round = (n) => Math.round(n * 100) / 100;

// ImagineArt says 2K and 4K cost more than 1K, but not how much, and that higher sizes can cost more.
// So this is true only when the model lists both the chosen size and 1K.
export const sizeCostsMore = ({ model, resolution }) => {
  const { sizes } = modelById(model);
  return ["2K", "4K", "8K"].includes(resolution) && sizes.includes(resolution) && sizes.includes("1K");
};

export function cost(settings, tries = 1) {
  const m = modelById(settings.model);
  return m.cost === null ? null : round(m.cost * settings.variations * tries);
}

// Returns findings, worst first. Each fix is a plain settings change.
export function check(prompt, settings) {
  const p = prompt.trim();
  if (!p) return [];
  const m = modelById(settings.model);
  const out = [];
  const want = wantedRatio(p);
  const text = quotedText(p);
  const scene = withoutQuotes(p);
  const pick = suggest(settings.ratio, text.length > 0); // may be undefined: no text model lists 5:4
  const usePick = pick && { label: `Use ${pick.name}`, set: { model: pick.id } };

  if (want && want.ratio !== settings.ratio) {
    out.push({ id: "ratio", level: "stop", title: `Wrong shape: set to ${settings.ratio}`, body: `${want.why}. Change the setting before you pay.`, fix: { label: `Set ${want.ratio}`, set: { ratio: want.ratio } } });
  }
  if (m.ratios && !m.ratios.includes(settings.ratio)) {
    out.push({ id: "unsupported", level: "stop", title: `${m.name} does not list ${settings.ratio}`, body: "ImagineArt's help center does not list this shape for this model.", fix: usePick });
  }
  if (text.length && m.text === false) {
    out.push({ id: "text-model", level: "stop", title: `${m.name} is not the pick for words`, body: "Your image must show exact words. ImagineArt's own guide suggests other models for text and posters." + (pick ? "" : ` None of the ones here list ${settings.ratio}, so try another shape.`), fix: usePick });
  }
  for (const [a, b, x, y] of CLASHES) {
    if (asksFor(a, scene) && asksFor(b, scene)) out.push({ id: `clash-${x}`, level: "look", title: `${x[0].toUpperCase()}${x.slice(1)} or ${y}?`, body: "Your prompt mentions both. If you did not mean to, keep one. This is our own rule, not ImagineArt's.", fix: null });
  }
  // This one ignores "not" on purpose: a false warning is safer than a leak.
  if (PRIVATE.test(scene) && settings.visibility === "public") {
    out.push({ id: "private", level: "stop", title: "This would be public", body: "Your prompt sounds private, and visibility is set to Public. Private images need a paid plan. Spotting private words is our own rule.", fix: { label: "Set to Private", set: { visibility: "private" } } });
  }
  if (settings.model === "auto") {
    out.push({ id: "auto-cost", level: "look", title: "Auto hides the cost", body: "With Auto on, the Generate button names no price. Pick a model to see it first.", fix: usePick });
  }
  const size = settings.resolution ?? "Default";
  if (size !== "Default" && !m.sizes.includes(size)) {
    out.push({ id: "size-unsupported", level: "stop", title: `${m.name} does not list ${size}`, body: m.sizes.length ? `ImagineArt's model page lists ${m.sizes.join(", ")} for it.` : "ImagineArt's model page lists no resolution setting for it.", fix: { label: "Set Default", set: { resolution: "Default" } } });
  } else if (sizeCostsMore(settings)) {
    out.push({ id: "size-cost", level: "look", title: size === "8K" ? "8K can cost more than 1K" : `${size} costs more than 1K`, body: "ImagineArt does not list how much more. Test at 1K first, then raise it.", fix: { label: "Set 1K", set: { resolution: "1K" } } });
  }
  if (settings.variations > 1) {
    out.push({ id: "variations", level: "look", title: `You pay for ${settings.variations} images each time`, body: "Use 1 while you are still testing the prompt. Raise it once the prompt works.", fix: { label: "Set 1 image", set: { variations: 1 } } });
  }
  const words = text.join(" ").split(/\s+/).filter(Boolean).length;
  if (words > 12) {
    out.push({ id: "long-text", level: "look", title: `${words} words is a lot of text`, body: "Rule of thumb from this tool, not from ImagineArt: keep it under 12 words, or add the text afterwards.", fix: null });
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === "stop" ? -1 : 1));
}

// Applies one fix at a time, because one fix can reveal another:
// a new shape may need a new model. The tests prove it always settles.
export function applyAll(prompt, settings) {
  let s = { ...settings };
  for (let i = 0; i < 10; i++) {
    const next = check(prompt, s).find((f) => f.fix);
    if (!next) break;
    s = { ...s, ...next.fix.set };
  }
  return s;
}

// Things a person should look at once the image arrives.
export function lookFor(prompt) {
  const list = quotedText(prompt).map((t) => `The words read exactly: ${t}`);
  for (const c of counts(prompt)) list.push(`There are ${c.n} ${c.thing}, not more or fewer`);
  const want = wantedRatio(prompt);
  if (want) list.push(`The image is ${want.ratio}`);
  return list;
}

// Which main words did the rewrite add or leave out? Shown to the person, who can undo it.
const SMALL_WORDS = [...STOP_WORDS, "and", "is", "by", "from", "his", "her", "its", "text", "words"];
export function wordChanges(before, after) {
  const words = (s) => [...new Set((s.normalize("NFC").toLowerCase().replace(/[‘’]/g, "'").match(/[\p{L}\p{M}\p{N}:/.'%-]+/gu) ?? [])
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}%]+$/gu, ""))
    .map((w) => String(Object.hasOwn(NUMBERS, w) ? NUMBERS[w] : w)) // "three" and "3" are the same word here
    .filter((w) => w && !SMALL_WORDS.includes(w)))];
  const a = words(before), b = words(after);
  return { added: b.filter((w) => !a.includes(w)), dropped: a.filter((w) => !b.includes(w)) };
}

// The AI rewrite is never trusted on its own. Words, counts and shape must survive it.
// Returns a list of problems. An empty list means the rewrite is safe to use.
export function verifyRewrite(before, after) {
  if (!after?.trim()) return ["The rewrite came back empty"];
  const problems = [];
  const oldText = quotedText(before), newText = quotedText(after);
  for (const t of oldText) if (!newText.includes(t)) problems.push(`It changed or dropped the words "${t}"`);
  for (const t of newText) if (!oldText.includes(t)) problems.push(`It added words you did not ask for: "${t}"`);
  const newCounts = counts(after);
  for (const c of counts(before)) {
    if (!newCounts.some((d) => d.n === c.n && d.thing === c.thing)) problems.push(`It lost "${c.n} ${c.thing}"`);
  }
  const oldCounts = counts(before);
  for (const c of counts(before, true)) {
    const same = (d) => d.n === c.n && d.thing === c.thing;
    if (newCounts.some(same) && !oldCounts.some(same)) problems.push(`It now asks for "${c.n} ${c.thing}", which you said no to`);
  }
  if (wantedRatio(before)?.ratio !== wantedRatio(after)?.ratio) problems.push("It changed the shape you asked for");
  if (after.length > MAX_PROMPT) problems.push("It is too long");
  return problems;
}
