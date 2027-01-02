// The giveaway page shoppers see at /apps/hellfire-auctions/giveaway. Shopify wraps it in the store's own theme, and its
// colors come from the theme's own text color, so it fits a light or a dark store. Everything the owner or a shopper typed
// travels encoded and is written as plain text, never as code.
import { drawPlayer } from "./draw-player.js";
import { DRAW_WORDS } from "./draws-i18n.js";
import { LIQUID_LANG, makeT } from "./liquid-i18n.js";

const CSS = `
.hfg{max-width:960px;margin:0 auto;padding:28px 16px 72px;color:inherit;--line:color-mix(in srgb,currentColor 38%,transparent);--soft:color-mix(in srgb,currentColor 7%,transparent)}
.hfg *{box-sizing:border-box}.hfg p{margin:0}#hf-giveaway{display:flex;flex-direction:column}
.hfg h1{margin:0;color:inherit;font-size:clamp(28px,6vw,46px);line-height:1.12;text-wrap:balance;overflow-wrap:anywhere}
.hfg-head{display:flex;flex-wrap:wrap;gap:16px 24px;align-items:center;margin:0 0 18px}
.hfg-head>div{flex:1 1 300px;min-width:0}.hfg-head img{width:132px;height:132px;object-fit:cover;border-radius:14px}
.hfg-kind{font-weight:700;margin:0 0 4px!important}
.hfg-stage{position:relative;border-radius:16px;overflow:hidden}.hfg-stage canvas{display:block;width:100%}
.hfg-tools{display:flex;gap:8px;justify-content:flex-end;margin:10px 0 18px}
.hfg button,.hfg a.hfg-b{font:inherit;color:inherit;background:transparent;border:1px solid var(--line);border-radius:10px;min-height:44px;padding:8px 16px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;line-height:1.25}
.hfg button:hover,.hfg a.hfg-b:hover{background:var(--soft)}
.hfg button[aria-pressed=true]{background:var(--soft);font-weight:700}
.hfg :focus-visible{outline:3px solid currentColor;outline-offset:2px}
.hfg-main{display:grid;gap:14px;justify-items:center;text-align:center;margin:0 0 26px}
.hfg-say{font-size:clamp(20px,4.6vw,27px);font-weight:700;line-height:1.3;text-wrap:balance;font-variant-numeric:tabular-nums}
.hfg-main .hfg-go{background:#c22f24!important;color:#fff!important;border:0;font-size:20px;font-weight:800;min-height:58px;padding:14px 34px;border-radius:14px}
.hfg-main .hfg-go:hover{background:#a3241a!important}.hfg-go:disabled{opacity:.6;cursor:default}
.hfg-in{border:2px solid #15803d;background:color-mix(in srgb,#15803d 16%,transparent);border-radius:14px;padding:14px 20px;font-size:18px;font-weight:700;max-width:34em}
.hfg-main .hfg-out{border:0;text-decoration:underline;min-height:44px}
.hfg-bad{color:inherit;border:2px solid #c22f24;border-radius:10px;padding:10px 16px}
.hfg-more{white-space:pre-line;margin:0 0 18px!important;max-width:65ch;overflow-wrap:anywhere}
.hfg-rules{font-size:.9em;max-width:65ch;opacity:.85}
.hfg h2{font-size:1.3em;margin:30px 0 10px;color:inherit}.hfg-list{display:grid;gap:8px}.hfg-list a.hfg-b{justify-content:space-between;gap:16px;text-align:left}
`;

function client() {
  const root = document.getElementById("hf-giveaway");
  if (!root || root.dataset.ready) return;
  root.dataset.ready = "1";
  const read = (v) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(v), (c) => c.charCodeAt(0))));
  const W = root.dataset.words ? read(root.dataset.words) : {}, base = location.pathname, signedIn = root.dataset.in === "1";
  const T = (text, vars = {}) => Object.keys(vars).reduce((out, k) => out.split("{" + k + "}").join(vars[k]), W[text] || text);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  let S = read(root.dataset.state), skew = S.now - Date.now(), phase = "", replay = 0, busy = false, bad = "", timer = 0, sound = false;
  let lang = root.dataset.lang || document.documentElement.lang || "en";
  if (!lang.includes("-") && /^[A-Z]{2}$/.test(root.dataset.country || "")) lang += "-" + root.dataset.country;
  try { new Intl.Locale(lang); } catch { lang = "en"; }
  const clock = () => Date.now() + skew;
  // In the shopper's own time zone.
  const when = (ms) => new Date(ms).toLocaleString(lang, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
  const left = (ms) => {
    const s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400), p = (n) => String(n).padStart(2, "0");
    const hms = `${Math.floor((s % 86400) / 3600)}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
    if (!d) return s < 3600 ? hms.slice(2) : hms;
    let days = d + " d"; try { days = new Intl.NumberFormat(lang, { style: "unit", unit: "day", unitDisplay: "long" }).format(d); } catch { /* an old browser */ }
    return `${days} ${hms}`;
  };
  const wrap = root.closest(".hfg") || root;
  // Some themes set a text color that can't be read on this page's background: then plain white or near-black is used.
  (() => {
    let under = "rgb(255, 255, 255)";
    for (let n = root; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (c && !/^rgba\(.*, 0\)$|transparent/.test(c)) { under = c; break; } }
    const light = (c) => { const [r, g, b] = (c.match(/[\d.]+/g) || []).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ink = getComputedStyle(wrap).color;
    if (/^rgb/.test(under) && /^rgb/.test(ink)) { const a = light(under), b = light(ink); if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 4.5) wrap.style.color = a > 0.18 ? "#1a1a1a" : "#fff"; }
  })();

  const head = el("div", "hfg-head"), words = el("div"), stage = el("div", "hfg-stage"), canvas = el("canvas"), tools = el("div", "hfg-tools"), main = el("div", "hfg-main"), more = el("div");
  canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", T("Win: {x}", { x: S.prize }));
  words.append(el("p", "hfg-kind", S.title || T("Free giveaway")), el("h1", "", T("Win: {x}", { x: S.prize })));
  if (S.picture) { const i = el("img"); i.src = S.picture; i.alt = ""; i.onerror = () => i.remove(); head.append(i); }
  head.append(words); stage.append(canvas);
  const button = (text, fn, cls = "") => { const b = el("button", cls, text); b.type = "button"; b.onclick = fn; return b; };
  const again = button(T("Watch it again"), () => { replay = clock() + 3000; player.update({ startsAt: replay, order: S.order }); stage.scrollIntoView({ block: "center", behavior: "smooth" }); });
  const loud = button(T("Sound"), () => { sound = player.sound(!sound); loud.setAttribute("aria-pressed", String(sound)); });
  loud.setAttribute("aria-pressed", "false");
  tools.append(again, loud, button(T("Full screen"), () => player.full()));
  const say = el("p", "hfg-say"), live = el("p"), act = el("div"); // `live` is for screen readers: the countdown isn't read out every second
  live.setAttribute("role", "status"); live.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)";
  act.style.cssText = "display:grid;gap:10px;justify-items:center";
  main.append(say, live, act);
  if (S.details) more.append(el("p", "hfg-more", S.details));
  more.append(el("p", "hfg-rules", T("Free to enter, one entry for each person, no purchase needed. The winner is picked at random and every name has the same chance.")));
  if (S.others?.length) {
    const list = el("div", "hfg-list"); more.append(el("h2", "", T("More giveaways")), list);
    for (const o of S.others) { const a = el("a", "hfg-b"); a.href = base + "?g=" + encodeURIComponent(o.id); a.append(el("span", "", T("Win: {x}", { x: o.prize })), el("span", "", when(o.closesAt))); list.append(a); }
  }
  root.replaceChildren(head, stage, tools, main, more);

  const feed = () => ({
    game: S.game, names: S.names, me: S.me, order: S.order?.length ? S.order : null, winners: S.count || 1, seed: S.seed || 1, startsAt: replay || S.startsAt || 0, timing: S.timing || null, prize: S.prize, clock,
    words: { inIt: T("{n} in the draw"), first: T("Be the first to enter"), winner: T("The winner"), winners: T("The winners"), winnerN: T("Winner {n}"), youWon: T("You won!"), you: T("you"), ready: T("Get ready"), start: T("START"), finish: T("FINISH"), close: T("Close full screen") },
    onPhase: (p) => { phase = p; paint(); },
  });
  // eslint-disable-next-line no-undef
  const player = drawPlayer(canvas, feed());

  async function send(intent) {
    if (busy) return;
    busy = true; bad = ""; paint();
    try {
      const res = await fetch(base, { method: "POST", credentials: "same-origin", headers: { Accept: "application/json" }, body: new URLSearchParams({ intent, g: S.id }) });
      const r = await res.json();
      if (r.error === "signin") { location.href = root.dataset.login; return; }
      if (r.error) bad = T({ closed: "Entries just closed.", full: "This giveaway is full.", blocked: "Your account can't enter this giveaway. Please contact the store." }[r.error] || "That didn't go through. Please try again.");
      if (r.state) take(r.state);
    } catch { bad = T("That didn't go through. Please try again."); }
    busy = false; paint();
  }
  function take(next) {
    skew = next.now - Date.now();
    const drawn = next.order && !S.order, crowd = next.names && (next.names.length !== S.names.length || next.me !== S.me);
    S = { ...S, ...next, names: next.names || S.names };
    if (drawn || crowd) player.update(feed());
    paint();
  }
  async function look() {
    clearTimeout(timer);
    if (S.order) return;
    try {
      const res = await fetch(`${base}?json=1&g=${encodeURIComponent(S.id)}&have=${S.names.length}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
      const r = await res.json();
      if (r.state) take(r.state); else if (r.gone) location.reload();
    } catch { /* offline for a moment: the next look catches up */ }
    if (!S.order) timer = setTimeout(look, (S.playsAt - clock() < 75_000 ? 2000 : 30_000) + Math.random() * 1200);
  }
  let told = "";
  function paint() {
    const now = clock(), playing = S.order?.length && (phase === "run" || phase === "count") && now < (replay || S.startsAt) + S.timing.total;
    const done = S.order && !playing, open = !S.order && now < S.closesAt;
    const won = done ? S.final.map((i) => S.names[i]) : [];
    const text = done ? (!won.length ? T("Nobody entered this time.") : S.me >= 0 && S.final.includes(S.me) ? T("You won! Check your email.") : T(won.length > 1 ? "Winners: {x}" : "Winner: {x}", { x: won.join(", ") }))
      : playing ? T("It's on! Good luck.") : open ? T("Entries close in {x}", { x: left(S.closesAt - now) })
        : S.playsAt - now > 1000 ? T("Entries are closed. The game starts in {x}", { x: left(S.playsAt - now) }) : T("Starting any second now");
    if (say.textContent !== text) say.textContent = text;
    if (done && live.textContent !== text) live.textContent = text;
    for (const n of [head, main]) n.style.order = open ? -1 : 0; // while it is open, the Enter button comes before the picture
    again.style.display = done && won.length ? "" : "none";
    const key = [done, playing, open, S.me >= 0, S.full, busy, bad].join("|");
    if (key === told) return;
    told = key;
    act.replaceChildren();
    if (open) {
      if (S.me >= 0) act.append(el("p", "hfg-in", T("You're in! Come back {x} to watch it live.", { x: when(S.playsAt) })), button(T("Take my name out"), () => send("leave"), "hfg-out"));
      else {
        act.append(el("p", "", T("The game plays live {x}.", { x: when(S.playsAt) })));
        if (S.full) act.append(el("p", "", T("This giveaway is full.")));
        else if (signedIn) { const b = button(T("Enter free"), () => send("enter"), "hfg-go"); b.disabled = busy; act.append(b, el("p", "", T("Your first name and last initial show in the game."))); }
        else { const a = el("a", "hfg-b hfg-go", T("Sign in to enter free")); a.href = root.dataset.login; act.append(a, el("p", "", T("Your first name and last initial show in the game."))); }
      }
    } else if (!S.order && S.me >= 0) act.append(el("p", "", T("It's on! Good luck.")));
    if (bad) { const p = el("p", "hfg-bad", bad); p.setAttribute("role", "alert"); act.append(p); }
  }
  paint();
  setInterval(paint, 500);
  if (!S.order) timer = setTimeout(look, S.playsAt - clock() < 75_000 ? 1500 : 30_000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) look(); });
}

const T = makeT(DRAW_WORDS);
const WORDS = Object.entries(DRAW_WORDS).map(([lang, words], i) => `{% ${i ? "elsif" : "if"} hf_lang == '${lang}' %}${Buffer.from(JSON.stringify(words)).toString("base64")}`).join("") + "{% endif %}";
export const noDraw = () => `{% layout 'theme' %}${LIQUID_LANG}<div class="page-width" style="padding:40px 20px;max-width:960px;margin:0 auto"><p>${T("There's no giveaway right now. Check back soon!")}</p></div>`;

export function drawPage({ state, signedIn }) {
  const data = Buffer.from(JSON.stringify(state)).toString("base64");
  const back = encodeURIComponent(`/apps/hellfire-auctions/giveaway?g=${state.id}`);
  return `{% layout 'theme' %}${LIQUID_LANG}
<style>${CSS}</style>
<div class="hfg page-width">
  <div id="hf-giveaway" data-in="${signedIn ? 1 : 0}" data-login="/account/login?return_url=${back}" data-lang="{{ request.locale.iso_code | escape }}" data-country="{{ shop.address.country_code | escape }}" data-words="${WORDS}" data-state="${data}"><p>${T("Loading the giveaway")}&hellip;</p></div>
  <noscript>${T("Please turn on JavaScript to see the giveaway.")}</noscript>
</div>
{% raw %}<script>${drawPlayer.toString()}
(${client.toString()})();</script>{% endraw %}`;
}
