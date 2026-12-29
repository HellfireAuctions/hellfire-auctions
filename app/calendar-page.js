// The calendar shoppers see at /apps/hellfire-auctions/calendar. Shopify wraps it in the store's own theme, and every
// color here is mixed from the theme's own text color, so it fits a light or a dark store. The owner's words are never put
// in the page as code: the data travels encoded and is written as plain text.
import { drawText, parseText, plainText } from "./calendar-text.js";

const esc = (s) => String(s ?? "").replace(/[&<>"'{}%]/g, (c) => `&#${c.charCodeAt(0)};`);

const CSS = `
.hfc{max-width:1100px;margin:0 auto;padding:32px 20px 64px;color:inherit;--line:color-mix(in srgb,currentColor 38%,transparent);--soft:color-mix(in srgb,currentColor 7%,transparent)}
.hfc *{box-sizing:border-box}
.hfc h1,.hfc h2,.hfc-pop h3{color:inherit!important}
.hfc h1{margin:0 0 8px}.hfc-intro{margin:0 0 20px;max-width:65ch;white-space:pre-line}
.hfc-next{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;width:100%;text-align:left;font:inherit;color:inherit;background:var(--soft);border:1px solid var(--line);border-radius:12px;padding:14px 18px;margin:0 0 20px;cursor:pointer}
.hfc-next b{font-size:1.15em}
.hfc-win{display:flex;flex-wrap:wrap;gap:14px 18px;align-items:center;border:2px solid #15803d;border-radius:14px;padding:14px 18px;margin:0 0 14px;background:color-mix(in srgb,#15803d 16%,transparent);color:inherit;text-decoration:none}
.hfc-win img{width:84px;height:84px;object-fit:cover;border-radius:10px;flex:none}
.hfc-win>span{flex:1 1 220px;min-width:0;line-height:1.4;overflow-wrap:anywhere}.hfc-win strong{display:block;font-size:1.3em;line-height:1.25}
.hfc-win em{font-style:normal;font-weight:700;background:#15803d;color:#fff;border-radius:10px;padding:0 20px;min-height:46px;display:inline-flex;align-items:center;justify-content:center;flex:0 1 auto}
@media(max-width:749px){.hfc-win>span{flex-basis:160px}.hfc-win em{flex:1 1 100%}}
.hfc-hot{border-color:var(--hot);background:color-mix(in srgb,var(--hot) 18%,transparent);width:100%;font:inherit;text-align:left;cursor:pointer}
.hfc-hot em{background:var(--hot)}.hfc-hot video{width:84px;height:84px;object-fit:cover;border-radius:10px;flex:none}
.hfc-video{display:block;width:100%;max-height:min(420px,52vh);object-fit:contain;background:#000;border-radius:12px;margin:0 0 14px}
.hfc-price{font-size:1.35em;font-weight:700}.hfc-price s{font-weight:400;opacity:.75;margin-left:8px;font-size:.8em}
.hfc-deal{font-size:1.15em;font-weight:700}
.hfc-count{font-variant-numeric:tabular-nums;font-weight:700}
.hfc-thumb{display:block;width:100%;height:72px;object-fit:cover;border-radius:6px;cursor:pointer}
.hfc-row .hfc-pic{width:64px;height:64px;object-fit:cover;border-radius:8px}
.hfc-row.pic{grid-template-columns:56px 1fr 64px}
@media(max-width:749px){.hfc-thumb{display:none}}
.hfc-photo{display:block;width:100%;max-height:260px;object-fit:cover;border-radius:12px;margin:0 0 14px}
.hfc-bar{display:flex;align-items:center;gap:8px;margin:0 0 12px}
.hfc-bar h2{margin:0;flex:1;font-size:1.6em;line-height:1.2}
.hfc-bar button,.hfc-pop button,.hfc-pop a{font:inherit;color:inherit;background:transparent;border:1px solid var(--line);border-radius:10px;min-height:44px;min-width:44px;padding:0 14px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
.hfc-bar button:hover,.hfc-pop button:hover,.hfc-pop a:hover{background:var(--soft)}
.hfc-bar button:disabled{opacity:.35;cursor:default}
.hfc :focus-visible{outline:3px solid currentColor;outline-offset:2px}
.hfc-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));border:1px solid var(--line);border-width:1px 0 0 1px;border-radius:12px;overflow:hidden}
.hfc-grid>*{border:1px solid var(--line);border-width:0 1px 1px 0}
.hfc-dow{padding:8px;font-size:.85em;font-weight:600;text-align:center}
.hfc-day{min-height:112px;padding:6px;display:flex;flex-direction:column;gap:4px;min-width:0}
.hfc-day.out{background:var(--soft)}.hfc-day.out .hfc-n{opacity:.45}
.hfc-n{font-size:.9em;width:28px;height:28px;display:flex;align-items:center;justify-content:center;border-radius:50%}
.hfc-day.now .hfc-n{border:2px solid currentColor;font-weight:700}
.hfc-chip{font:inherit;font-size:13px;line-height:1.3;text-align:left;border:0;border-radius:6px;border-style:solid;border-width:4px 0;border-color:transparent;padding:0 7px;color:#fff;cursor:pointer;width:100%;flex:none;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.hfc-chip.past{opacity:.75}
.hfc-more{font:inherit;font-size:13px;background:none;border:0;color:inherit;text-decoration:underline;text-align:left;padding:4px 7px;cursor:pointer}
.hfc-list{list-style:none;margin:20px 0 0;padding:0;display:none}
.hfc-list li{margin:0 0 10px}
.hfc-row{font:inherit;color:inherit;width:100%;display:grid;grid-template-columns:56px 1fr;gap:14px;align-items:center;text-align:left;background:var(--soft);border:1px solid var(--line);border-radius:12px;padding:12px 14px;cursor:pointer}
.hfc-date{text-align:center;line-height:1.1}.hfc-date b{display:block;font-size:1.6em}
.hfc-tag{display:inline-block;font-size:12px;font-weight:600;border-radius:6px;padding:3px 8px;color:#fff;margin-bottom:4px}
.hfc-row strong{display:block;line-height:1.3;overflow-wrap:anywhere}
.hfc-none{padding:24px 0;margin:0}
.hfc-zone{font-size:.9em;opacity:.8;margin:14px 0 0}
.hfc-pop{border:1px solid var(--line);border-radius:16px;padding:0;width:min(480px,calc(100vw - 32px));max-height:80vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.45);--line:color-mix(in srgb,currentColor 40%,transparent);--soft:color-mix(in srgb,currentColor 8%,transparent)}
.hfc-pop::backdrop{background:rgba(0,0,0,.6)}
.hfc-pop>div{padding:24px}.hfc-pop h3{margin:6px 0 6px;font-size:1.5em;line-height:1.25;overflow-wrap:anywhere}
.hfc-pop p{margin:0 0 14px;white-space:pre-line;overflow-wrap:anywhere}
.hfc-body{margin:0 0 14px;line-height:1.5;overflow-wrap:anywhere}
.hfc-act{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0 0}
.hfc-pop .hfc-go{color:#fff;border:0;font-weight:700}
@media(max-width:749px){.hfc{padding:24px 14px 88px}.hfc-day{min-height:52px;align-items:center;gap:3px;padding:4px 2px}.hfc-chip,.hfc-more{display:none}.hfc-day:has(.hfc-chip){cursor:pointer}.hfc-dots{display:flex!important}.hfc-dow{padding:6px 0;font-size:.75em}.hfc-list{display:block}.hfc-bar h2{font-size:1.35em}.hfc-bar button{padding:0 10px}}
.hfc-dots{display:none;gap:3px;flex-wrap:wrap;justify-content:center}.hfc-dots i{width:8px;height:8px;border-radius:50%;box-shadow:0 0 0 1px color-mix(in srgb,currentColor 55%,transparent)}
`;

function client() {
  const root = document.getElementById("hf-calendar");
  if (!root || root.dataset.ready) return;
  root.dataset.ready = "1";
  const D = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(root.dataset.cal), (c) => c.charCodeAt(0))));
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const lang = document.documentElement.lang || undefined;
  const at = (day) => new Date(day + "T12:00:00Z");
  const fmt = (day, o) => at(day).toLocaleDateString(lang, { timeZone: "UTC", ...o });
  const plus = (day, n) => new Date(at(day).getTime() + n * 864e5).toISOString().slice(0, 10);
  const kind = (e) => D.kinds[e.kind] || D.kinds.EVENT;
  const when = (e) => {
    const o = { weekday: "long", month: "long", day: "numeric" };
    const days = e.start === e.end ? fmt(e.start, o) : fmt(e.start, { month: "long", day: "numeric" }) + " to " + fmt(e.end, { month: "long", day: "numeric" });
    return days + (e.from ? ", " + e.time + " " + D.zone : "");
  };
  let month = D.today.slice(0, 7);
  const lo = D.from.slice(0, 7), hi = D.to.slice(0, 7);
  const shift = (n) => { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
  const over = (e) => e.end < D.today;

  const pop = el("dialog", "hfc-pop");
  document.body.append(pop);
  pop.addEventListener("click", (ev) => { if (ev.target === pop) pop.close(); });
  pop.addEventListener("close", () => pop.replaceChildren()); // also stops a playing video
  function ground() {
    for (let n = root; n; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor;
      if (c && !/^rgba\(.*, 0\)$|transparent/.test(c)) return c;
    }
    return "rgb(255, 255, 255)";
  }
  // Some themes set a text color that can't be read on this page's background: then plain white or near-black is used.
  const light = (c) => {
    const [r, g, b] = (c.match(/[\d.]+/g) || []).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const wrap = root.closest(".hfc") || root, under = ground(), ink = getComputedStyle(wrap).color;
  if (/^rgb/.test(under) && /^rgb/.test(ink)) {
    const a = light(under), b = light(ink);
    if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 4.5) wrap.style.color = a > 0.18 ? "#1a1a1a" : "#fff";
  }
  function show(list, title) {
    const css = getComputedStyle(root);
    Object.assign(pop.style, { background: ground(), color: css.color, fontFamily: css.fontFamily, fontSize: css.fontSize });
    const box = el("div");
    if (list.length === 1) detail(box, list[0]);
    else {
      box.append(el("h3", "", title));
      for (const e of list) { const b = row(e); b.style.marginBottom = "8px"; box.append(b); }
      const act = el("div", "hfc-act"); act.append(closer()); box.append(act);
    }
    pop.replaceChildren(box);
    if (!pop.open) pop.showModal();
    box.tabIndex = -1; box.style.outline = "none"; box.focus({ preventScroll: true }); pop.scrollTop = 0; // a long list opens at its top
  }
  const closer = () => { const b = el("button", "", "Close"); b.type = "button"; b.onclick = () => pop.close(); return b; };
  // A shipping list holds other people's names, so it stays on this page and is not copied into calendars.
  const words = (e) => (e.kind === "SHIPPING" ? "" : plainText(e.notes).slice(0, 1500));
  const openGame = (e) => Boolean(e.closes) && Date.parse(e.closes) > Date.now();
  // A product launching or on deal that day.
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const image = (src, cls, alt) => { const i = el("img", cls); i.src = src; i.alt = alt; i.loading = "lazy"; i.onerror = () => i.remove(); return i; };
  function film(e, cls, big) {
    const v = el("video", cls);
    v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = !calm; v.controls = big; v.preload = "metadata"; v.poster = e.poster || ""; v.src = e.video;
    v.setAttribute("aria-label", "Video of " + e.product);
    v.onerror = () => v.replaceWith(...(e.media ? [image(e.media, cls, e.product)] : []));
    return v;
  }
  const money = (n, e) => new Intl.NumberFormat(lang, { style: "currency", currency: e.currency }).format(n);
  const left = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, p = (n, w) => n + " " + w + (n === 1 ? "" : "s");
    return d ? p(d, "day") + " " + p(h, "hour") : h ? p(h, "hour") + " " + p(m, "minute") : m + ":" + String(s % 60).padStart(2, "0");
  };
  // Counts down to the launch (or to the end of a deal). At zero the page fetches the price and the buy button.
  function countdown(e) {
    const n = el("p", "hfc-count");
    const target = Date.parse(e.live ? e.dealEnds || "" : e.launch);
    if (e.ended) { n.textContent = "This deal has ended."; return n; }
    if (e.live && !target) return null;
    const tick = () => {
      const ms = target - Date.now();
      if (ms <= 0) {
        const b = el("button", "", e.live ? "This deal has ended" : "It's live! Show me"); b.type = "button"; b.onclick = () => location.reload();
        n.replaceChildren(b); return false;
      }
      n.textContent = (e.live ? "Deal ends in " : e.kind === "DEAL" ? "Deal starts in " : "Launches in ") + left(ms);
      return true;
    };
    if (tick()) { const t = setInterval(() => { if ((n.isConnected || !n.dataset.seen) && tick()) n.dataset.seen = "1"; else clearInterval(t); }, 1000); }
    return n;
  }
  const picture = (e, cls) => { const i = el("img", cls); i.src = e.photo; i.alt = "Prize: " + e.prize; i.onerror = () => i.remove(); return i; };
  const stamp = (iso) => iso.replace(/[-:]|\.\d+/g, "");
  function detail(box, e) {
    const tag = el("span", "hfc-tag", kind(e).label); tag.style.background = kind(e).color;
    box.append(tag, el("h3", "", e.title), el("p", "", when(e)));
    if (e.photo) box.append(picture(e, "hfc-photo"));
    if (e.product) {
      const c = countdown(e); if (c) box.append(c);
      if (e.video) box.append(film(e, "hfc-video", true)); else if (e.media) box.append(image(e.media, "hfc-video", e.product));
      if (e.product !== e.title && !e.title.includes(e.product)) box.append(el("p", "", e.product));
    }
    if (e.deal) box.append(el("p", "hfc-deal", e.deal));
    if (e.price != null) {
      const p = el("p", "hfc-price", (e.from ? "From " : "") + money(e.price, e)); if (e.was) p.append(el("s", "", money(e.was, e)));
      if (e.soldOut) p.append(" Sold out"); box.append(p);
    }
    if (e.location) box.append(el("p", "", "Where: " + e.location));
    if (e.notes) { const body = el("div", "hfc-body"); drawText(body, e.notes); box.append(body); }
    const act = el("div", "hfc-act");
    if (e.link) {
      const go = el("a", "hfc-go", e.kind === "AUCTION" ? "See the auctions" : openGame(e) ? "Enter free" : e.product && e.live && !e.ended && e.price != null ? (e.soldOut ? "See it" : "Shop it now") : e.prize ? "Watch it live" : "Take me there");
      go.href = e.link; go.style.background = kind(e).color; act.append(go);
    }
    if (!over(e) && e.kind !== "SHIPPING") {
      const s = e.from ? stamp(e.from) : e.start.replace(/-/g, ""), f = e.from ? stamp(e.to) : plus(e.end, 1).replace(/-/g, "");
      const page = e.link ? new URL(e.link, location.href).href : location.origin + location.pathname;
      const g = el("a", "", "Add to Google Calendar");
      g.href = "https://calendar.google.com/calendar/render?" + new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: s + "/" + f, details: (words(e) ? words(e) + "\n\n" : "") + page, location: e.location });
      g.target = "_blank"; g.rel = "noopener";
      const i = el("button", "", "Apple or Outlook"); i.type = "button";
      i.onclick = () => {
        const t = (v) => v.replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n");
        const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Store calendar//EN", "BEGIN:VEVENT", "UID:" + e.id + "@" + location.hostname, "DTSTAMP:" + stamp(new Date().toISOString()),
          e.from ? "DTSTART:" + s : "DTSTART;VALUE=DATE:" + s, e.from ? "DTEND:" + f : "DTEND;VALUE=DATE:" + f, "SUMMARY:" + t(e.title), "DESCRIPTION:" + t(words(e)), "URL:" + page, "END:VEVENT", "END:VCALENDAR"];
        const a = el("a"); a.href = URL.createObjectURL(new Blob([lines.join("\r\n") + "\r\n"], { type: "text/calendar" })); a.download = "event.ics";
        document.body.append(a); a.click(); a.remove();
      };
      act.append(g, i);
    }
    act.append(closer()); box.append(act);
  }
  function row(e) {
    const b = el("button", "hfc-row"); b.type = "button";
    const d = el("span", "hfc-date", fmt(e.start, { weekday: "short" })); d.append(el("b", "", String(+e.start.slice(8))));
    const w = el("span"), tag = el("span", "hfc-tag", kind(e).label); tag.style.background = kind(e).color;
    w.append(tag, el("strong", "", e.title), el("span", "", e.start === e.end ? e.time : when(e)));
    b.append(d, w); if (e.thumb) { b.classList.add("pic"); b.append(image(e.thumb, "hfc-pic", "")); } b.onclick = () => show([e]);
    return b;
  }

  const top = el("div"), bar = el("div", "hfc-bar"), grid = el("div", "hfc-grid"), list = el("ul", "hfc-list");
  const win = D.items.find(openGame);
  if (win) {
    const a = el("a", "hfc-win"), w = el("span");
    a.href = win.link; a.target = "_blank"; a.rel = "noopener";
    if (win.photo) a.append(picture(win, ""));
    w.append("Free giveaway", el("strong", "", win.prize ? "Win: " + win.prize : win.title), win.title.replace(/ giveaway$/, "") + ". Entries close " + win.closesText + " " + D.zone + ".");
    a.append(w, el("em", "", "Enter free")); top.append(a);
  }
  const hot = D.items.find((e) => e.product && !e.ended && (over(e) ? false : (at(e.start) - at(D.today)) / 864e5 <= 21));
  if (hot) {
    const b = el("button", "hfc-win hfc-hot"), w = el("span"); b.type = "button"; b.style.setProperty("--hot", kind(hot).color);
    if (hot.video) b.append(film(hot, "", false)); else if (hot.thumb) b.append(image(hot.thumb, "", ""));
    w.append(kind(hot).label, el("strong", "", hot.title), [hot.deal, hot.live ? (hot.start === hot.end ? "Out now" : "On now") : when(hot)].filter(Boolean).join(". ") + ".");
    b.append(w, el("em", "", hot.live ? "See it" : "Take a look")); b.onclick = () => show([hot]); top.append(b);
  }
  const next = D.items.find((e) => e !== win && e !== hot && !over(e) && (e.from ? Date.parse(e.to) > Date.now() : true));
  if (next) {
    const b = el("button", "hfc-next"); b.type = "button";
    const n = Math.round((at(next.start) - at(D.today)) / 864e5);
    b.append(el("span", "", n < 0 ? "Happening now:" : n === 0 ? "Today:" : n === 1 ? "Tomorrow:" : "Next up, in " + n + " days:"), el("b", "", next.title));
    b.onclick = () => show([next]); top.append(b);
  }
  const h = el("h2"); h.setAttribute("aria-live", "polite");
  const btn = (label, name, fn) => { const b = el("button", "", label); b.type = "button"; b.setAttribute("aria-label", name); b.onclick = fn; return b; };
  const prev = btn("‹", "Previous month", () => { month = shift(-1); draw(); }), fwd = btn("›", "Next month", () => { month = shift(1); draw(); });
  bar.append(h, btn("Today", "Go to this month", () => { month = D.today.slice(0, 7); draw(); }), prev, fwd);
  function draw() {
    const first = month + "-01", start = plus(first, -at(first).getUTCDay());
    h.textContent = fmt(first, { month: "long", year: "numeric" });
    prev.disabled = month <= lo; fwd.disabled = month >= hi;
    grid.replaceChildren(); list.replaceChildren();
    for (let i = 0; i < 7; i++) grid.append(el("div", "hfc-dow", fmt(plus(start, i), { weekday: "short" })));
    for (let i = 0; i < 42; i++) {
      const day = plus(start, i);
      if (i % 7 === 0 && i > 0 && day.slice(0, 7) !== month) break;
      const cell = el("div", "hfc-day" + (day.slice(0, 7) === month ? "" : " out") + (day === D.today ? " now" : ""));
      cell.append(el("span", "hfc-n", String(+day.slice(8))));
      const first3 = (e) => (e.kind === "SHIPPING" ? 0 : /^(GIVEAWAY|LAUNCH|DEAL)$/.test(e.kind) ? 1 : 2); // the ones people come for are never under "+2 more"
      const on = D.items.filter((e) => e.start <= day && e.end >= day).sort((a, b) => first3(a) - first3(b)), dots = el("span", "hfc-dots");
      const room = on.length > 3 ? 2 : 3;
      on.slice(0, room).forEach((e) => {
        if (e.thumb && e.start === day) { const t = image(e.thumb, "hfc-thumb", ""); t.onclick = (ev) => { ev.stopPropagation(); show([e]); }; cell.append(t); }
        const c = el("button", "hfc-chip" + (over(e) ? " past" : ""), (e.from && e.start === day && e.kind !== "SHIPPING" ? e.time.split(" to ")[0] + " " : "") + e.title);
        c.type = "button"; c.style.background = kind(e).color; c.title = e.title; c.onclick = () => show([e]); cell.append(c);
      });
      on.slice(0, 4).forEach((e) => { const d = el("i"); d.style.background = kind(e).color; dots.append(d); });
      if (on.length > room) { const m = el("button", "hfc-more", "+" + (on.length - room) + " more"); m.type = "button"; m.onclick = () => show(on, fmt(day, { weekday: "long", month: "long", day: "numeric" })); cell.append(m); }
      cell.append(dots);
      // On a phone the day itself is the button.
      if (on.length) cell.onclick = (ev) => { if (!ev.target.closest("button")) show(on, fmt(day, { weekday: "long", month: "long", day: "numeric" })); };
      grid.append(cell);
    }
    const end = plus(shift(1) + "-01", -1);
    const mine = D.items.filter((e) => e.start <= end && e.end >= first && (month !== D.today.slice(0, 7) || !over(e)));
    for (const e of mine) { const li = el("li"); li.append(row(e)); list.append(li); }
    if (!mine.length) list.append(el("li", "hfc-none", "Nothing on the calendar for the rest of " + fmt(first, { month: "long" }) + " yet."));
  }
  root.replaceChildren(top, bar, grid, list, el("p", "hfc-zone", "Times are " + D.zone + "."));
  draw();
}

export function calendarPage({ settings, view, preview = false }) {
  const data = Buffer.from(JSON.stringify(view)).toString("base64");
  return `{% layout 'theme' %}
<style>${CSS}</style>
<div class="hfc page-width">
  ${preview ? `<p style="border:2px dashed;padding:10px 14px;border-radius:10px">Private preview: this is your view, with hidden events included. Customers don't see those${settings.enabled ? "" : ", or this page until you turn the calendar on"}.</p>` : ""}
  <h1>${esc(settings.heading)}</h1>
  ${settings.intro ? `<p class="hfc-intro">${esc(settings.intro)}</p>` : ""}
  <div id="hf-calendar" data-cal="${data}"><p>Loading the calendar&hellip;</p></div>
  <noscript>Please turn on JavaScript to see the calendar.</noscript>
</div>
{% raw %}<script>${[parseText, plainText, drawText].map(String).join("\n")}
(${client.toString()})();</script>{% endraw %}`;
}
