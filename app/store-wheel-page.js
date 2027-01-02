// The first-order prize wheel page for every store, in the store's own theme and the shopper's language.
import { drawPlayer } from "./draw-player.js";
import { prizeLabel, prizeNote } from "./store-wheel-core.js";
import { WHEEL_WORDS } from "./store-wheel-i18n.js";
import { LIQUID_LANG, makeT } from "./liquid-i18n.js";

const CSS = `
.hfs{max-width:640px;margin:0 auto;padding:28px 16px 64px;text-align:center;color:inherit;--line:color-mix(in srgb,currentColor 38%,transparent)}
.hfs *{box-sizing:border-box}.hfs p{margin:0 auto;max-width:34em}
.hfs h1{margin:0 0 6px;color:inherit;font-size:clamp(28px,7vw,42px);line-height:1.12;text-wrap:balance}
.hfs-stage{position:relative;margin:14px 0 6px}.hfs canvas{display:block;width:100%}
.hfs button,.hfs a.hfs-b{font:inherit;color:inherit;background:transparent;border:1px solid var(--line);border-radius:10px;min-height:46px;padding:9px 18px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;line-height:1.25}
.hfs button[aria-pressed=true]{font-weight:700;background:color-mix(in srgb,currentColor 10%,transparent)}
.hfs :focus-visible{outline:3px solid currentColor;outline-offset:2px}
.hfs .hfs-go{background:#c22f24!important;color:#fff!important;border:0;font-size:21px;font-weight:800;min-height:60px;padding:14px 38px;border-radius:14px}
.hfs .hfs-go:hover{background:#a3241a!important}.hfs-go:disabled{opacity:.6;cursor:default}
.hfs-row{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;align-items:center;margin:12px 0}
.hfs-win{border:3px solid #15803d;border-radius:18px;padding:22px 18px;margin:14px 0;display:grid;gap:10px;justify-items:center}
.hfs-win b{display:block;font-size:clamp(28px,8vw,44px);line-height:1.1;text-wrap:balance;overflow-wrap:anywhere}
.hfs-code{font-size:23px;font-weight:800;border:2px dashed currentColor;border-radius:10px;padding:10px 18px;user-select:all;overflow-wrap:anywhere}
.hfs-say{font-weight:700;font-size:19px;min-height:1.5em}.hfs-tiny{font-size:.87em;opacity:.85;margin-top:22px!important}
`;

function client() {
  const root = document.getElementById("hf-wheel");
  if (!root || root.dataset.ready) return;
  root.dataset.ready = "1";
  const read = (v) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(v), (c) => c.charCodeAt(0))));
  const W = root.dataset.words ? read(root.dataset.words) : {}, S = read(root.dataset.state);
  const T = (text, vars = {}) => Object.keys(vars).reduce((out, k) => out.split("{" + k + "}").join(vars[k]), W[text] || text);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  let lang = root.dataset.lang || "en";
  if (!lang.includes("-") && /^[A-Z]{2}$/.test(root.dataset.country || "")) lang += "-" + root.dataset.country;
  try { new Intl.Locale(lang); } catch { lang = "en"; }
  const wrap = root.closest(".hfs");
  // Some themes set a text color that can't be read on this page's background: then plain white or near-black is used.
  (() => {
    let under = "rgb(255, 255, 255)";
    for (let n = root; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (c && !/^rgba\(.*, 0\)$|transparent/.test(c)) { under = c; break; } }
    const light = (c) => { const [r, g, b] = (c.match(/[\d.]+/g) || []).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ink = getComputedStyle(wrap).color;
    if (/^rgb/.test(under) && /^rgb/.test(ink)) { const a = light(under), b = light(ink); if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 4.5) wrap.style.color = a > 0.18 ? "#1a1a1a" : "#fff"; }
  })();
  const name = (p) => prizeLabel(p, T, lang, S.currency); // eslint-disable-line no-undef
  const day = (ms) => new Date(ms).toLocaleDateString(lang, { month: "long", day: "numeric", year: "numeric" });

  const title = el("h1", "", T(S.demo ? "Practice spin" : "You earned a free spin!")), sub = el("p", "", T(S.demo ? "Just for a look. Nothing is given away." : "Thank you for your first order. Every slice wins."));
  const stage = el("div", "hfs-stage"), canvas = el("canvas"), row = el("div", "hfs-row"), say = el("p", "hfs-say"), out = el("div");
  canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", S.prizes.map(name).join(", ")); say.setAttribute("role", "status");
  const go = el("button", "hfs-go", T("Spin the wheel")), loud = el("button", "", T("Sound")); go.type = loud.type = "button"; loud.setAttribute("aria-pressed", "false");
  stage.append(canvas); row.append(go, loud);
  root.replaceChildren(title, sub, stage, row, say, out, el("p", "hfs-tiny", T("One spin for each new customer, on their first order. The wider a slice, the better its chance. Prizes can't be traded for cash.")));
  let landed = null;
  // eslint-disable-next-line no-undef
  const player = drawPlayer(canvas, { game: "WHEEL", names: S.slices.map((s) => name(S.prizes[s.prize])), sizes: S.slices.map((s) => s.size), hues: S.slices.map((s) => s.prize), noCard: true, hint: "", onPhase: (p) => { if (p === "done" && landed) { const f = landed; landed = null; f(); } } });
  loud.onclick = () => loud.setAttribute("aria-pressed", String(player.sound(loud.getAttribute("aria-pressed") !== "true")));

  function show(info) {
    row.replaceChildren(); say.textContent = "";
    if (info.again) return;
    const card = el("div", "hfs-win"); card.setAttribute("role", "status"); card.tabIndex = -1;
    card.append(el("p", "", T("You won")), el("b", "", name(info)));
    if (info.code) {
      const copy = el("button", "", T("Copy code")); copy.type = "button";
      copy.onclick = () => navigator.clipboard?.writeText(info.code).then(() => { copy.textContent = T("Copied"); }).catch(() => {});
      card.append(el("span", "hfs-code", info.code), copy);
    }
    if (!S.demo) card.append(el("p", "", prizeNote(info, T, day))); // eslint-disable-line no-undef
    const shop = el("a", "hfs-b", T("Back to the shop")); shop.href = root.dataset.home || "/"; card.append(shop);
    out.replaceChildren(card); title.hidden = sub.hidden = !S.demo;
    card.focus({ preventScroll: true }); card.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (S.demo) { row.append(go, loud); go.disabled = false; }
  }
  function spinTo(id, then) {
    const mine = S.slices.map((s, i) => (S.prizes[s.prize].id === id ? i : -1)).filter((i) => i >= 0), at = mine[Math.floor(Math.random() * mine.length)];
    if (at == null) return then(); // the owner changed the wheel in the meantime
    landed = then;
    player.update({ order: [at, ...S.slices.map((_, i) => i).filter((i) => i !== at)], winners: 1, seed: 1 + Math.floor(Math.random() * 2e9), startsAt: Date.now() + 60, timing: { run: 8000, gap: 1300, total: 9300 } });
  }
  go.onclick = async () => {
    if (go.disabled) return;
    go.disabled = true; say.textContent = T("Good luck!"); out.replaceChildren();
    let r;
    if (S.demo) {
      let roll = Math.random(), p = S.prizes[S.prizes.length - 1];
      for (const s of S.slices) { roll -= s.size; if (roll < 0) { p = S.prizes[s.prize]; break; } }
      r = { ok: true, info: { ...p, again: p.type === "again", delivered: true } };
    } else {
      try { r = await (await fetch(location.pathname, { method: "POST", credentials: "same-origin", headers: { Accept: "application/json" }, body: new URLSearchParams({ c: S.code }) })).json(); } catch { r = null; }
    }
    if (!r?.ok) { say.textContent = T(r?.error || "The wheel got stuck. Your spin is safe, please try again."); go.disabled = false; return; }
    spinTo(r.info.id, () => {
      if (r.info.again) { say.textContent = T("You get another spin. Go again!"); go.disabled = false; go.focus({ preventScroll: true }); } else show(r.info);
    });
  };
  if (S.info) { show(S.info); stage.hidden = true; } // already spun: just the prize
}

const T = makeT(WHEEL_WORDS);
const WORDS = Object.entries(WHEEL_WORDS).map(([lang, words], i) => `{% ${i ? "elsif" : "if"} hf_lang == '${lang}' %}${Buffer.from(JSON.stringify(words)).toString("base64")}`).join("") + "{% endif %}";
export const wheelNotice = (text) => `{% layout 'theme' %}${LIQUID_LANG}<div class="page-width" style="padding:40px 20px;max-width:640px;margin:0 auto;text-align:center"><p>${T(text)}</p></div>`;

export function storeWheelPage(state) {
  return `{% layout 'theme' %}${LIQUID_LANG}
<style>${CSS}</style>
<div class="hfs page-width">
  <div id="hf-wheel" data-home="{{ routes.root_url | escape }}" data-lang="{{ request.locale.iso_code | escape }}" data-country="{{ shop.address.country_code | escape }}" data-words="${WORDS}" data-state="${Buffer.from(JSON.stringify(state)).toString("base64")}"></div>
  <noscript>${T("Please turn on JavaScript to spin the wheel.")}</noscript>
</div>
{% raw %}<script>${[prizeLabel, prizeNote, drawPlayer].map(String).join("\n")}
(${client.toString()})();</script>{% endraw %}`;
}
