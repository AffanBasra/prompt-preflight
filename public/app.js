import { MODELS, RATIOS, RESOLUTIONS, FACTS_DATE, check, applyAll, cost, lookFor, modelById, quotedText, ratioValue, round, sizeCostsMore, textPlace, verifyRewrite, wantedRatio, wordChanges } from "./engine.js";

const $ = (id) => document.getElementById(id);

const EXAMPLES = [
  { prompt: 'Instagram story for a coffee shop opening. The words "Grand Opening, Friday 6 PM" at the top, three cups on a wooden table, morning light.', settings: { model: "imagineart-2", ratio: "1:1", variations: 2, resolution: "Default", visibility: "public" } },
  { prompt: 'YouTube thumbnail, a man looking shocked at a laptop at midnight, bright sunlight on his face, the words "I QUIT" in big letters.', settings: { model: "auto", ratio: "9:16", variations: 4, resolution: "Default", visibility: "public" } },
  { prompt: "Product photo of an unreleased wireless speaker on dark stone, soft side light, water drops.", settings: { model: "nano-3", ratio: "4:5", variations: 2, resolution: "Default", visibility: "public" } },
];

let settings = { ...EXAMPLES[0].settings };
let before = null; // the prompt as it was before an AI rewrite

const icon = (level) => level === "stop"
  ? '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 4l12 12M16 4L4 16"/></svg>'
  : '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="M10 6v5M10 13.8v.1"/></svg>';

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const credits = (n) => `${n.toFixed(2)} credits`;

MODELS.forEach((m) => $("model").append(el("option", { value: m.id, textContent: m.cost === null ? m.name : `${m.name}, ${m.cost.toFixed(2)}` })));
RATIOS.forEach((r) => $("ratio").append(el("option", { value: r, textContent: r })));
RESOLUTIONS.forEach((r) => $("resolution").append(el("option", { value: r, textContent: r })));
$("facts-date").textContent = FACTS_DATE;

function fit(ratio, w, h) {
  const v = ratioValue(ratio);
  const width = Math.min(w, h * v);
  return { width, height: width / v, left: 0, top: 0 };
}

// A rectangle with each corner a few pixels off, so it looks drawn by hand.
function pencil({ left: x, top: y, width: w, height: h }, off) {
  return `M${x - off} ${y - off * 2} L${x + off} ${y + h - off} L${x + w - off} ${y + h + off} L${x + w + off} ${y + off} L${x - off * 2} ${y - off}`;
}

function drawStage(prompt) {
  const box = $("table").getBoundingClientRect();
  const want = wantedRatio(prompt);
  const place = (r) => { const b = fit(r, box.width - 20, box.height - 20); b.left = (box.width - b.width) / 2; b.top = (box.height - b.height) / 2; return b; };
  const set = place(settings.ratio);
  const p = $("print");
  for (const k of ["left", "top", "width", "height"]) p.style[k] = `${set[k]}px`;
  const text = quotedText(prompt).join(" ");
  $("print-text").textContent = text;
  $("print-text").style.fontSize = `${Math.max(13, Math.min(40, set.width / 8, 640 / Math.max(text.length, 1)))}px`;
  p.style.alignItems = { top: "start", bottom: "end" }[textPlace(prompt)] ?? "center";
  const off = want && want.ratio !== settings.ratio;
  const [a, b] = $("pencil").children;
  a.setAttribute("d", off ? pencil(place(want.ratio), 2) : "");
  b.setAttribute("d", off ? pencil(place(want.ratio), 4) : "");
  $("caption").textContent = off
    ? `The paper is ${settings.ratio}, which is what you would get. The pencil line is ${want.ratio}, which is what you asked for.`
    : want ? `The paper is ${settings.ratio}, the shape you asked for.` : `The paper is ${settings.ratio}. Your prompt does not name a shape.`;
}

function render() {
  resetCopy();
  const prompt = $("prompt").value;
  const list = check(prompt, settings);
  for (const k of ["model", "ratio", "resolution", "variations", "visibility"]) {
    $(k).value = String(settings[k]);
    $(k).classList.toggle("bad", list.some((f) => f.level === "stop" && f.fix && k in f.fix.set));
  }

  const stops = list.filter((f) => f.level === "stop").length;
  $("verdict").textContent = !prompt.trim() ? "Write a prompt to start"
    : stops ? `${stops} ${stops === 1 ? "thing" : "things"} to fix first`
    : list.length ? "Good to go, with a note" : "Good to go";
  // With only notes left, each note keeps its own button and the prompt is ready to copy.
  $("fix-all").hidden = !stops || !list.some((f) => f.fix);
  $("copy").hidden = stops > 0 || !prompt.trim();

  $("findings").replaceChildren(...list.map((f) => {
    const li = el("li", { className: f.level === "stop" ? "stop" : "look-level" });
    li.innerHTML = icon(f.level);
    const body = el("div", { className: "body" }, el("h3", {}, el("span", { className: "hidden", textContent: f.level === "stop" ? "Fix: " : "Note: " }), f.title), el("p", { textContent: f.body }));
    if (f.fix) {
      const b = el("button", { type: "button", className: "fix", textContent: f.fix.label });
      b.onclick = () => { settings = { ...settings, ...f.fix.set }; render(); $("verdict").tabIndex = -1; $("verdict").focus({ preventScroll: true }); };
      body.append(b);
    }
    li.append(body);
    return li;
  }));

  const tries = +$("tries").value;
  const now = cost(settings, tries);
  const m = modelById(settings.model);
  $("tries").setAttribute("aria-valuetext", `${tries} ${tries === 1 ? "try" : "tries"}`);
  $("tries-out").textContent = `${tries} ${tries === 1 ? "try" : "tries"}`;
  $("bill-now").textContent = now === null ? "Not shown" : `${sizeCostsMore(settings) ? "At least " : ""}${credits(now)}`;
  const fixed = applyAll(prompt, settings);
  const after = cost(fixed, tries);
  $("bill-note").textContent = now === null
    ? "Auto does not tell you the price before you generate."
    : `${m.cost.toFixed(2)} a picture × ${settings.variations} × ${tries}.` + (after !== null && after !== now ? ` With every suggestion: ${credits(round(after))}.` : "");

  const look = lookFor(prompt);
  $("look").hidden = !look.length;
  $("look-list").replaceChildren(...look.map((t) => el("li", { textContent: t })));
  drawStage(prompt);
}

// "Added: cosy, light. Left out: shop."
function describeChanges(from, to) {
  const { added, dropped } = wordChanges(from, to);
  const line = (label, words) => (words.length ? ` ${label}: ${words.slice(0, 12).join(", ")}${words.length > 12 ? ` and ${words.length - 12} more` : ""}.` : "");
  return line("Added", added) + line("Left out", dropped) || " No main words added or left out.";
}

function note(text, bad = false) { $("rewrite-note").textContent = text; $("rewrite-note").className = bad ? "bad" : ""; }

function load(i) {
  $("prompt").value = EXAMPLES[i].prompt;
  settings = { ...EXAMPLES[i].settings };
  before = null; $("undo").hidden = true; note("");
  document.querySelectorAll("[data-example]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.example === i)));
  render();
}

document.querySelectorAll("[data-example]").forEach((b) => { b.onclick = () => load(+b.dataset.example); });
$("prompt").oninput = () => {
  before = null; $("undo").hidden = true; note("");
  document.querySelectorAll("[data-example]").forEach((b) => b.setAttribute("aria-pressed", "false"));
  render();
};
for (const k of ["model", "ratio", "resolution", "visibility"]) $(k).onchange = (e) => { settings = { ...settings, [k]: e.target.value }; render(); };
$("variations").onchange = (e) => { settings = { ...settings, variations: +e.target.value }; render(); };
$("tries").oninput = render;
$("fix-all").onclick = () => { settings = applyAll($("prompt").value, settings); render(); $("verdict").tabIndex = -1; $("verdict").focus({ preventScroll: true }); };
let copyTimer;
function resetCopy() { clearTimeout(copyTimer); $("copy").textContent = "Copy the prompt"; }
$("copy").onclick = async (e) => {
  if (e.detail > 1) return; // the second half of a double click on "Fix the settings"
  resetCopy();
  try {
    await navigator.clipboard.writeText($("prompt").value.trim());
    $("copy").textContent = "Copied";
  } catch { // the browser said no, so select it for a manual copy
    $("prompt").select();
    $("copy").textContent = "Press Ctrl+C";
  }
  copyTimer = setTimeout(resetCopy, 2000);
};
$("undo").onclick = () => { $("prompt").value = before; before = null; $("undo").hidden = true; note("Your own prompt is back."); render(); $("prompt").focus(); };

$("rewrite").onclick = async () => {
  const start = $("prompt").value.trim();
  if (!start) { note("Write a prompt first.", true); $("prompt").focus(); return; }
  const b = $("rewrite");
  b.disabled = true; b.textContent = "Rewriting"; $("prompt").readOnly = true; note("");
  try {
    const res = await fetch("api/rewrite", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt: start }) });
    const data = await res.json().catch(() => ({}));
    if ($("prompt").value.trim() !== start) return; // an example was picked while we waited
    if (!res.ok) { note([data.error ?? "The AI rewrite is not available here. The checks still work.", ...(data.problems ?? []).map((t) => `${t}.`)].join(" "), true); return; }
    const problems = verifyRewrite(start, data.prompt);
    if (problems.length) { note(`We threw the rewrite away. ${problems.join(". ")}.`, true); return; }
    before = start;
    $("prompt").value = data.prompt;
    $("undo").hidden = false;
    note(`Rewritten by ${data.by}. Quoted words, counts and shape are kept.${describeChanges(start, data.prompt)}`);
    render();
  } catch {
    note("The AI rewrite could not be reached. The checks still work.", true);
  } finally {
    b.disabled = false; b.textContent = "Rewrite the prompt with AI"; $("prompt").readOnly = false;
  }
};

// Page view counts. Vercel serves this script itself, so there is nothing to load anywhere else.
if (location.hostname.endsWith(".vercel.app")) {
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  document.head.append(el("script", { src: "/_vercel/insights/script.js", defer: true }));
}

new ResizeObserver(() => drawStage($("prompt").value)).observe($("table"));
load(0);
