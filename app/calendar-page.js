// The calendar shoppers see at /apps/hellfire-auctions/calendar. Shopify wraps it in the store's own theme, and every
// color here is mixed from the theme's own text color, so it fits a light or a dark store. The owner's words are never put
// in the page as code: the data travels encoded and is written as plain text.
import { drawText, parseText, plainText } from "./calendar-text.js";
import { CALENDAR_WORDS } from "./calendar-i18n.js";
import { LIQUID_LANG, makeT } from "./liquid-i18n.js";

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
.hfc-video{display:block;width:100%;max-height:min(420px,44vh);object-fit:contain;background:#000;border-radius:12px;margin:0 0 14px}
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
.hfc-pop .hfc-row{display:grid;justify-content:stretch;padding:12px 14px}
.hfc-pop .hfc-x{position:sticky;top:12px;z-index:2;float:right;width:48px;height:48px;min-height:48px;padding:0;margin:12px 12px 0 8px;border:2px solid currentColor;border-radius:50%;background:var(--ground);font-size:26px;line-height:1;touch-action:manipulation}
.hfc-pop .hfc-x:hover{background:var(--ground);opacity:.85}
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
  // The shopper's language, with the store's own country for the date and clock style ("en" + GB = 16:30).
  const W = root.dataset.words ? JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(root.dataset.words), (c) => c.charCodeAt(0)))) : {};
  const T = (text, vars = {}) => Object.keys(vars).reduce((out, k) => out.split("{" + k + "}").join(vars[k]), W[text] || text);
  let lang = root.dataset.lang || document.documentElement.lang || "en";
  if (!lang.includes("-") && /^[A-Z]{2}$/.test(root.dataset.country || "")) lang += "-" + root.dataset.country;
  let firstDay = 0;
  try { const l = new Intl.Locale(lang); firstDay = ((l.getWeekInfo ? l.getWeekInfo() : l.weekInfo)?.firstDay || 7) % 7; } catch { lang = "en"; }
  const american = /^en(-US)?$/i.test(lang);
  const clock = (t) => new Date("2000-01-01T" + t + ":00Z").toLocaleTimeString(lang, { timeZone: "UTC", hour: "numeric", minute: "2-digit" });
  const start = (e) => (american ? e.time.split(" to ")[0] : clock(e.at));
  const hours = (e) => (!e.at ? T("All day") : american ? e.time : e.till ? T("{a} to {b}", { a: clock(e.at), b: clock(e.till) }) : clock(e.at));
  const at = (day) => new Date(day + "T12:00:00Z");
  const fmt = (day, o) => at(day).toLocaleDateString(lang, { timeZone: "UTC", ...o });
  const plus = (day, n) => new Date(at(day).getTime() + n * 864e5).toISOString().slice(0, 10);
  const kind = (e) => D.kinds[e.kind] || D.kinds.EVENT;
  const tagName = (e) => T(kind(e).label);
  for (const e of D.items) if (e.kind === "AUCTION") e.title = e.count === 1 ? T("1 auction ends") : T("{n} auctions end", { n: e.count });
  const when = (e) => {
    const o = { weekday: "long", month: "long", day: "numeric" };
    const days = e.start === e.end ? fmt(e.start, o) : T("{a} to {b}", { a: fmt(e.start, { month: "long", day: "numeric" }), b: fmt(e.end, { month: "long", day: "numeric" }) });
    return days + (e.from ? ", " + hours(e) + " " + D.zone : "");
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
    const x = el("button", "hfc-x", "✕"); // always in the corner, however long the list or tall the picture
    x.type = "button"; x.setAttribute("aria-label", T("Close")); x.onclick = () => pop.close();
    pop.style.setProperty("--ground", ground());
    pop.replaceChildren(x, box);
    if (!pop.open) pop.showModal();
    box.tabIndex = -1; box.style.outline = "none"; box.focus({ preventScroll: true }); pop.scrollTop = 0; // a long list opens at its top
  }
  const closer = () => { const b = el("button", "", T("Close")); b.type = "button"; b.onclick = () => pop.close(); return b; };
  // A shipping list holds other people's names, so it stays on this page and is not copied into calendars.
  const words = (e) => (e.kind === "SHIPPING" ? "" : plainText(e.notes).slice(0, 1500));
  const openGame = (e) => Boolean(e.closes) && Date.parse(e.closes) > Date.now();
  // The picture or short video on an announcement.
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const image = (src, cls, alt) => { const i = el("img", cls); i.src = src; i.alt = alt; i.loading = "lazy"; i.onerror = () => i.remove(); return i; };
  function film(e, cls, big) {
    const v = el("video", cls);
    v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = !calm; v.controls = big; v.preload = "metadata"; v.poster = e.media || ""; v.src = e.video;
    v.setAttribute("aria-label", e.title);
    v.onerror = () => v.replaceWith(...(e.media ? [image(e.media, cls, e.title)] : []));
    return v;
  }
  const picture = (e, cls) => { const i = el("img", cls); i.src = e.photo; i.alt = T("Win: {x}", { x: e.prize }); i.onerror = () => i.remove(); return i; };
  const stamp = (iso) => iso.replace(/[-:]|\.\d+/g, "");
  function detail(box, e) {
    const tag = el("span", "hfc-tag", tagName(e)); tag.style.background = kind(e).color;
    box.append(tag, el("h3", "", e.title), el("p", "", when(e)));
    if (e.photo) box.append(picture(e, "hfc-photo"));
    if (e.video) box.append(film(e, "hfc-video", true)); else if (e.media) box.append(image(e.media, "hfc-video", e.title));
    if (e.location) box.append(el("p", "", T("Where: {x}", { x: e.location })));
    if (e.notes) { const body = el("div", "hfc-body"); drawText(body, e.notes); box.append(body); }
    const act = el("div", "hfc-act");
    if (e.link) {
      const go = el("a", "hfc-go", T(e.kind === "AUCTION" ? "See the auctions" : openGame(e) ? "Enter free" : e.prize ? "Watch it live" : "More info"));
      go.href = e.link; go.style.background = kind(e).color; act.append(go);
    }
    if (!over(e) && e.kind !== "SHIPPING") {
      const s = e.from ? stamp(e.from) : e.start.replace(/-/g, ""), f = e.from ? stamp(e.to) : plus(e.end, 1).replace(/-/g, "");
      const page = e.link ? new URL(e.link, location.href).href : location.origin + location.pathname;
      const g = el("a", "", T("Add to Google Calendar"));
      g.href = "https://calendar.google.com/calendar/render?" + new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: s + "/" + f, details: (words(e) ? words(e) + "\n\n" : "") + page, location: e.location });
      g.target = "_blank"; g.rel = "noopener";
      const i = el("button", "", T("Apple or Outlook")); i.type = "button";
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
    const w = el("span"), tag = el("span", "hfc-tag", tagName(e)); tag.style.background = kind(e).color;
    w.append(tag, el("strong", "", e.title), el("span", "", e.start === e.end ? hours(e) : when(e)));
    b.append(d, w); if (e.thumb) { b.classList.add("pic"); b.append(image(e.thumb, "hfc-pic", "")); } b.onclick = () => show([e]);
    return b;
  }

  const top = el("div"), bar = el("div", "hfc-bar"), grid = el("div", "hfc-grid"), list = el("ul", "hfc-list");
  const win = D.items.find(openGame);
  if (win) {
    const a = el("a", "hfc-win"), w = el("span");
    a.href = win.link; a.target = "_blank"; a.rel = "noopener";
    if (win.photo) a.append(picture(win, ""));
    const closes = american ? win.closesText : new Date(win.closes).toLocaleString(lang, { timeZone: D.tz, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
    w.append(T("Free giveaway"), el("strong", "", win.prize ? T("Win: {x}", { x: win.prize }) : win.title), win.title.replace(/ giveaway$/, "") + ". " + T("Entries close {x}.", { x: closes + " " + D.zone }));
    a.append(w, el("em", "", T("Enter free"))); top.append(a);
  }
  // The soonest announcement with a picture or video gets a banner too.
  const hot = D.items.find((e) => (e.media || e.video) && !over(e) && (at(e.start) - at(D.today)) / 864e5 <= 21);
  if (hot) {
    const b = el("button", "hfc-win hfc-hot"), w = el("span"); b.type = "button"; b.style.setProperty("--hot", kind(hot).color);
    if (hot.video) b.append(film(hot, "", false)); else if (hot.thumb) b.append(image(hot.thumb, "", ""));
    w.append(tagName(hot), el("strong", "", hot.title), hot.start === D.today ? T("Today") + (hot.from ? ", " + hours(hot) + " " + D.zone : "") : when(hot));
    b.append(w, el("em", "", T("See details"))); b.onclick = () => show([hot]); top.append(b);
  }
  const next = D.items.find((e) => e !== win && e !== hot && !over(e) && (e.from ? Date.parse(e.to) > Date.now() : true));
  if (next) {
    const b = el("button", "hfc-next"); b.type = "button";
    const n = Math.round((at(next.start) - at(D.today)) / 864e5);
    b.append(el("span", "", (n < 0 ? T("Happening now") : n === 0 ? T("Today") : n === 1 ? T("Tomorrow") : T("Next up, in {n} days", { n })) + ":"), el("b", "", next.title));
    b.onclick = () => show([next]); top.append(b);
  }
  const h = el("h2"); h.setAttribute("aria-live", "polite");
  const btn = (label, name, fn) => { const b = el("button", "", label); b.type = "button"; b.setAttribute("aria-label", name); b.onclick = fn; return b; };
  const prev = btn("‹", T("Previous month"), () => { month = shift(-1); draw(); }), fwd = btn("›", T("Next month"), () => { month = shift(1); draw(); });
  bar.append(h, btn(T("Today"), T("Go to this month"), () => { month = D.today.slice(0, 7); draw(); }), prev, fwd);
  function draw() {
    const first = month + "-01", top0 = plus(first, -((at(first).getUTCDay() - firstDay + 7) % 7));
    h.textContent = fmt(first, { month: "long", year: "numeric" });
    prev.disabled = month <= lo; fwd.disabled = month >= hi;
    grid.replaceChildren(); list.replaceChildren();
    for (let i = 0; i < 7; i++) grid.append(el("div", "hfc-dow", fmt(plus(top0, i), { weekday: "short" })));
    for (let i = 0; i < 42; i++) {
      const day = plus(top0, i);
      if (i % 7 === 0 && i > 0 && day.slice(0, 7) !== month) break;
      const cell = el("div", "hfc-day" + (day.slice(0, 7) === month ? "" : " out") + (day === D.today ? " now" : ""));
      cell.append(el("span", "hfc-n", String(+day.slice(8))));
      const first3 = (e) => (e.kind === "SHIPPING" ? 0 : /^(GIVEAWAY|LAUNCH|DEAL)$/.test(e.kind) ? 1 : 2); // the ones people come for are never under "+2 more"
      const on = D.items.filter((e) => e.start <= day && e.end >= day).sort((a, b) => first3(a) - first3(b)), dots = el("span", "hfc-dots");
      const room = on.length > 3 ? 2 : 3;
      on.slice(0, room).forEach((e) => {
        if (e.thumb && e.start === day) { const t = image(e.thumb, "hfc-thumb", ""); t.onclick = (ev) => { ev.stopPropagation(); show([e]); }; cell.append(t); }
        const c = el("button", "hfc-chip" + (over(e) ? " past" : ""), (e.from && e.start === day && e.kind !== "SHIPPING" ? start(e) + " " : "") + e.title);
        c.type = "button"; c.style.background = kind(e).color; c.title = e.title; c.onclick = () => show([e]); cell.append(c);
      });
      on.slice(0, 4).forEach((e) => { const d = el("i"); d.style.background = kind(e).color; dots.append(d); });
      if (on.length > room) { const m = el("button", "hfc-more", T("+{n} more", { n: on.length - room })); m.type = "button"; m.onclick = () => show(on, fmt(day, { weekday: "long", month: "long", day: "numeric" })); cell.append(m); }
      cell.append(dots);
      // On a phone the day itself is the button.
      if (on.length) cell.onclick = (ev) => { if (!ev.target.closest("button")) show(on, fmt(day, { weekday: "long", month: "long", day: "numeric" })); };
      grid.append(cell);
    }
    const end = plus(shift(1) + "-01", -1);
    const mine = D.items.filter((e) => e.start <= end && e.end >= first && (month !== D.today.slice(0, 7) || !over(e)));
    for (const e of mine) { const li = el("li"); li.append(row(e)); list.append(li); }
    if (!mine.length) list.append(el("li", "hfc-none", T("Nothing on the calendar for the rest of {x} yet.", { x: fmt(first, { month: "long" }) })));
  }
  root.replaceChildren(top, bar, grid, list, el("p", "hfc-zone", T("Times are {x}.", { x: D.zone })));
  draw();
}

// Only the shopper's own language travels with the page. The store itself knows which one that is.
const T = makeT(CALENDAR_WORDS);
const WORDS = Object.entries(CALENDAR_WORDS).map(([lang, words], i) => `{% ${i ? "elsif" : "if"} hf_lang == '${lang}' %}${Buffer.from(JSON.stringify(words)).toString("base64")}`).join("") + "{% endif %}";
export const calendarOff = () => `{% layout 'theme' %}${LIQUID_LANG}<div class="page-width" style="padding:40px 20px"><p>${T("The calendar isn't available right now.")}</p></div>`;

export function calendarPage({ settings, view, preview = false }) {
  const data = Buffer.from(JSON.stringify(view)).toString("base64");
  return `{% layout 'theme' %}${LIQUID_LANG}
<style>${CSS}</style>
<div class="hfc page-width">
  ${preview ? `<p style="border:2px dashed;padding:10px 14px;border-radius:10px">Private preview: this is your view, with hidden events included. Customers don't see those${settings.enabled ? "" : ", or this page until you turn the calendar on"}.</p>` : ""}
  <h1>${settings.heading === "Calendar" ? T("Calendar") : esc(settings.heading)}</h1>
  ${settings.intro ? `<p class="hfc-intro">${esc(settings.intro)}</p>` : ""}
  <div id="hf-calendar" data-lang="{{ request.locale.iso_code | escape }}" data-country="{{ shop.address.country_code | escape }}" data-words="${WORDS}" data-cal="${data}"><p>${T("Loading the calendar")}&hellip;</p></div>
  <noscript>${T("Please turn on JavaScript to see the calendar.")}</noscript>
</div>
{% raw %}<script>${[parseText, plainText, drawText].map(String).join("\n")}
(${client.toString()})();</script>{% endraw %}`;
}
