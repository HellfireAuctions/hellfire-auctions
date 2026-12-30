/* Hellfire Rewards: the floating Rewards button and panel. Works on any theme: it reads the store's own fonts, colors
   and button shape from the page and dresses itself to match (the owner can override in the app). It lives in its own
   shadow DOM so the theme's CSS can't break it and it can't break the theme.
   Cost control: one request per visit at most; stores without rewards are remembered for 6 hours and never asked again. */
(function () {
  "use strict";
  if (window.__hellfireRewards) return;
  window.__hellfireRewards = true;

  var cfgEl = document.getElementById("hellfire-rewards-config");
  if (!cfgEl) return;
  var cfg = {};
  try { cfg = JSON.parse(cfgEl.textContent || "{}"); } catch (e) { return; }
  var ENDPOINT = cfg.endpoint || "/apps/hellfire-auctions/rewards";
  var OFF_KEY = "hf_rewards_off", LANG = String(cfg.locale || "").slice(0, 2).toLowerCase(),
    VIEW_KEY = "hf_rewards_view_" + (cfg.customer || "guest") + (LANG && LANG !== "en" ? "_" + LANG : "");
  // The app answers with the words for this language (nothing extra in English).
  var ASK = ENDPOINT + (LANG && LANG !== "en" ? (ENDPOINT.indexOf("?") < 0 ? "?" : "&") + "lang=" + encodeURIComponent(LANG) : "");

  function store(kind) { try { return window[kind]; } catch (e) { return null; } }
  var local = store("localStorage"), session = store("sessionStorage");
  function get(s, k) { try { return s ? JSON.parse(s.getItem(k) || "null") : null; } catch (e) { return null; } }
  function set(s, k, v) { try { if (s) s.setItem(k, JSON.stringify(v)); } catch (e) {} }

  // ---------- referral links ----------
  // A friend arrives with ?hfref=CODE. The code is kept for 30 days and put on their cart (hidden "_hf_ref"),
  // so it rides along to the order and the app can pay both people when that first order is paid.
  (function captureReferral() {
    try {
      var m = location.search.match(/[?&]hfref=([A-Za-z0-9]{4,12})/);
      if (m) set(local, "hf_ref", { c: m[1].toUpperCase(), t: Date.now() });
      var r = get(local, "hf_ref");
      if (!r || !r.c || Date.now() - r.t > 30 * 86400000) return;
      if (get(session, "hf_ref_set") === r.c) return; // once per visit
      var base = (window.Shopify && Shopify.routes && Shopify.routes.root) || "/";
      fetch(base + "cart/update.js", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ attributes: { _hf_ref: r.c } }),
      }).then(function (res) { if (res.ok) set(session, "hf_ref_set", r.c); }).catch(function () {});
    } catch (e) {}
  })();

  var off = get(local, OFF_KEY);
  if (off && Date.now() - off.t < 6 * 3600 * 1000 && !cfg.designMode && !document.getElementById("hellfire-rewards-page")) return;

  // ---------- read the store's look ----------
  // Read what shoppers actually SEE, not the page's base settings: many themes (Dawn and its family) leave the page
  // white and paint each section in its own color scheme, so the visible background, text and the store's brand color
  // are taken from the sections on screen, and the brand color is the most colorful one in use (links, buttons, prices).
  function visible(el) { var r = el.getBoundingClientRect(); return r.width > 40 && r.height > 14 && r.bottom > 0 && r.top < innerHeight * 2; }
  function rgb(c) { var m = String(c || "").match(/[\d.]+/g); if (!m || m.length < 3) return null; var a = m.length > 3 ? Number(m[3]) : 1; return a < 0.5 ? null : [Number(m[0]), Number(m[1]), Number(m[2])]; }
  function solid(c) { return Boolean(rgb(c)); }
  function lum(c) {
    var v = rgb(c); if (!v) return 1;
    v = v.map(function (x) { x = x / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function chroma(c) { var v = rgb(c); if (!v) return 0; return (Math.max(v[0], v[1], v[2]) - Math.min(v[0], v[1], v[2])) / 255; }
  function bgOf(el) {
    for (var e = el; e && e !== document.documentElement; e = e.parentElement) {
      var b = getComputedStyle(e).backgroundColor; if (solid(b)) return b;
    }
    var h = getComputedStyle(document.documentElement).backgroundColor;
    return solid(h) ? h : (solid(getComputedStyle(document.body).backgroundColor) ? getComputedStyle(document.body).backgroundColor : "rgb(255,255,255)");
  }
  function readLook() {
    var body = getComputedStyle(document.body);
    // 1) the background most of the screen really shows (sampled down the middle and sides)
    var votes = {}, best = null, bestN = 0;
    [[0.5, 0.25], [0.5, 0.5], [0.5, 0.75], [0.15, 0.4], [0.85, 0.6], [0.3, 0.9], [0.7, 0.15]].forEach(function (p) {
      var el = document.elementFromPoint(innerWidth * p[0], innerHeight * p[1]);
      if (!el || (el.id && /hellfire-rewards/.test(el.id))) return;
      var b = bgOf(el); votes[b] = (votes[b] || 0) + 1;
      if (votes[b] > bestN) { bestN = votes[b]; best = b; }
    });
    var bg = best || bgOf(document.querySelector("main") || document.body);
    // 2) text color: a paragraph or heading sitting on that background
    // Body text is the plainest readable color on that background (colorful text is the brand, not body text).
    var text = null, plainest = 9, ps = document.querySelectorAll("main p, main li, main span, footer p, footer li, p, li");
    for (var i = 0; i < ps.length && i < 200; i++) {
      if (!visible(ps[i]) || bgOf(ps[i]) !== bg) continue;
      var c0 = getComputedStyle(ps[i]).color;
      if (contrast(c0, bg) > 4.5 && chroma(c0) < plainest) { plainest = chroma(c0); text = c0; }
    }
    if (!text || plainest > 0.2) text = lum(bg) < 0.25 ? "rgb(243,236,232)" : "rgb(20,20,20)";
    var v = rgb(text); text = "rgb(" + v.join(",") + ")"; // drop any see-through, the panel needs crisp text
    // 3) brand color: the most colorful color the store uses that stands out on that background
    var cands = [], btn = null;
    var sel = "header a, nav a, .header a, .menu a, a.button, .button, .btn, button[type=submit], [name=add], .price, .price-item, .badge, .announcement-bar a, .announcement-bar, main a, h1, h2";
    var els = document.querySelectorAll(sel);
    for (var k = 0; k < els.length && k < 160; k++) {
      var el = els[k]; if (!visible(el) || (el.closest && el.closest("#hellfire-rewards"))) continue;
      var s = getComputedStyle(el), under = bgOf(el.parentElement || el);
      if (solid(s.backgroundColor) && s.backgroundColor !== under) {
        cands.push({ c: s.backgroundColor, on: s.color, btn: s, score: chroma(s.backgroundColor) * 2 + (contrast(s.backgroundColor, bg) > 1.6 ? 0.4 : 0) });
      }
      if (rgb(s.color) && contrast(s.color, bg) > 2.2) cands.push({ c: s.color, score: chroma(s.color) * 2 + 0.1 });
    }
    cands.sort(function (a, b) { return b.score - a.score; });
    var pick = cands[0] && chroma(cands[0].c) > 0.25 ? cands[0] : null;
    for (var j = 0; j < cands.length; j++) if (cands[j].btn) { btn = cands[j].btn; break; }
    var accent = pick ? pick.c : (btn ? btn.backgroundColor : text);
    var av = rgb(accent); accent = "rgb(" + av.join(",") + ")";
    var onAccent = lum(accent) > 0.35 ? "rgb(22,12,8)" : "rgb(255,255,255)";
    // 4) fonts and button shape
    var heading = document.querySelector("main h1, main h2, h1, h2, .h1, .h2");
    var hs = heading ? getComputedStyle(heading) : body;
    var btnEl = btn || null;
    return {
      font: body.fontFamily || "system-ui, sans-serif",
      headingFont: hs.fontFamily || body.fontFamily,
      headingWeight: Math.max(600, Number(hs.fontWeight) || 700),
      text: text,
      bg: "rgb(" + rgb(bg).join(",") + ")",
      dark: lum(bg) < 0.25,
      accent: accent,
      onAccent: onAccent,
      radius: btnEl ? btnEl.borderRadius : "10px",
      transform: btnEl ? btnEl.textTransform : "none",
      letter: btnEl ? btnEl.letterSpacing : "normal",
    };
  }

  function money(v) {
    try { return new Intl.NumberFormat(cfg.locale || undefined, { style: "currency", currency: cfg.currency || "USD" }).format(v); }
    catch (e) { return "$" + Number(v).toFixed(2); }
  }
  // Whole amounts without the cents: "$5", "5 €"
  function cash(v) {
    if (Number(v) % 1) return money(v);
    try { return new Intl.NumberFormat(cfg.locale || undefined, { style: "currency", currency: cfg.currency || "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(v); }
    catch (e) { return money(v).replace(/\.00$/, ""); }
  }
  // Words: English is written here; other languages come with the answer. T("{n} points", { n: 5 })
  function T(s, v) {
    var w = (data && data.words && data.words[s]) || s;
    return v ? w.replace(/\{(\w+)\}/g, function (m, k) { return v[k] == null ? m : v[k]; }) : w;
  }
  function label() { return cfg.label || T("Rewards"); }
  function n(v) { try { return Number(v).toLocaleString(cfg.locale || undefined); } catch (e) { return String(v); } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  // ---------- data ----------
  var view = get(session, VIEW_KEY);
  function load(force) {
    if (!force && view && Date.now() - view.t < 5 * 60 * 1000) return Promise.resolve(view.data);
    return fetch(ASK, { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d) return null;
        if (!d.enabled) { set(local, OFF_KEY, { t: Date.now() }); return d; }
        view = { t: Date.now(), data: d }; set(session, VIEW_KEY, view);
        return d;
      })
      .catch(function () { return null; });
  }

  // ---------- UI ----------
  // One set of pieces draws both the floating button + panel and the full Rewards page (/apps/.../my-rewards).
  // Every color is built from the store's own accent, background and text color, so it looks native on any theme.
  var host, root, open = false, data = null, look = null, pageMode = false, accentNow = "#111";
  var PAGE_URL = ENDPOINT.replace(/\/rewards\/?$/, "/my-rewards");

  function mix(a, b, pct) { return "color-mix(in srgb, " + a + " " + pct + "%, " + b + ")"; }
  function css(L, o) {
    var A = (o && o.accent) || L.accent, F = (o && o.font) || L.font, HF = (o && o.font) || L.headingFont;
    accentNow = A;
    var bg = L.bg, tx = L.text, side = cfg.position === "right" ? "right" : "left";
    var surf = mix(tx, bg, L.dark ? 6 : 4), line = mix(tx, bg, L.dark ? 16 : 12), muted = mix(tx, bg, 68);
    var soft = mix(A, bg, L.dark ? 18 : 10), glow = mix(A, bg, L.dark ? 34 : 18);
    // Soft, rounded shapes (like the design) on every theme; very round themes get a little rounder.
    var r = parseInt(L.radius, 10), R = isNaN(r) ? 12 : Math.min(r, 24), card = Math.max(14, Math.min(20, R + 6));
    var round = "999px", btnR = "max(" + (L.radius || "0px") + ", 12px)";
    return ":host{all:initial;display:block}*{box-sizing:border-box}" +
      ".wrap{position:fixed;z-index:2147482000;bottom:" + (cfg.offset || 20) + "px;" + side + ":20px;font-family:" + F + ";color:" + tx + "}" +
      ".pill{display:inline-flex;align-items:center;gap:10px;background:linear-gradient(135deg," + A + "," + mix(A, "#000", 80) + ");color:" + L.onAccent + ";border:0;border-radius:999px;padding:7px 18px 7px 7px;min-height:50px;font:700 15px " + F + ";text-transform:" + L.transform + ";letter-spacing:" + L.letter + ";cursor:pointer;box-shadow:0 10px 30px " + mix(A, "transparent", 45) + ",0 2px 6px rgba(0,0,0,.22);transition:transform .15s ease,box-shadow .15s ease}" +
      ".pill:hover{transform:translateY(-2px);box-shadow:0 14px 36px " + mix(A, "transparent", 55) + ",0 2px 6px rgba(0,0,0,.22)}" +
      ".pill:focus-visible,.go:focus-visible,.opt:focus-visible{outline:3px solid " + mix(A, tx, 60) + ";outline-offset:2px}" +
      ".ic{width:36px;height:36px;border-radius:" + round + ";background:" + mix(L.onAccent, "transparent", 20) + ";display:inline-flex;align-items:center;justify-content:center;flex:none}" +
      ".pts{font-variant-numeric:tabular-nums;opacity:.95}" +
      ".x2{background:" + L.onAccent + ";color:" + A + ";border-radius:999px;padding:2px 8px;font-size:12px;font-weight:800}" +
      ".panel{position:absolute;bottom:64px;" + side + ":0;width:min(390px,calc(100vw - 24px));max-height:min(78vh,700px);overflow:auto;background:" + bg + ";color:" + tx + ";border:1px solid " + line + ";border-radius:" + card + "px;box-shadow:0 28px 70px rgba(0,0,0,.38);padding:0 0 18px;display:flex;flex-direction:column;gap:16px}" +
      ".panel>.sec{margin:0 16px}" +
      ".hero{position:relative;background:linear-gradient(160deg," + glow + " 0%," + soft + " 48%," + bg + " 100%);border:1px solid " + mix(A, bg, 38) + ";border-radius:" + card + "px;padding:22px;display:flex;flex-direction:column;gap:12px}" +
      ".panel>.hero{border-radius:" + card + "px " + card + "px 0 0;border-width:0 0 1px 0;padding:24px 20px 18px}" +
      ".eyebrow{font-size:12px;letter-spacing:1.5px;text-transform:uppercase;font-weight:700;color:" + mix(A, tx, 72) + "}" +
      ".h{font-family:" + HF + ";font-weight:" + L.headingWeight + ";margin:0;line-height:1.08;color:" + tx + "}" +
      ".num{font-size:36px;letter-spacing:-.5px}.num small{font-size:15px;font-weight:500;color:" + muted + ";letter-spacing:0}" +
      ".acc{color:" + A + "}" +
      ".muted{color:" + muted + ";font-size:13px;line-height:1.45}" +
      ".row{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:14px}" +
      ".bar{height:10px;border-radius:999px;background:" + mix(tx, bg, 13) + ";overflow:hidden}" +
      ".bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg," + A + "," + mix(A, "#ffcf4a", 50) + ")}" +
      ".card{background:" + surf + ";border:1px solid " + line + ";border-radius:" + card + "px;padding:16px;display:flex;flex-direction:column;gap:10px}" +
      ".chip{display:inline-flex;align-items:center;gap:6px;background:" + soft + ";border:1px solid " + mix(A, bg, 45) + ";color:" + tx + ";border-radius:999px;padding:6px 12px;font-size:13px;font-weight:600}" +
      ".weeks{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:8px}" +
      ".wk{height:48px;border-radius:" + Math.min(card, 12) + "px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;border:1px dashed " + line + ";color:" + muted + "}" +
      ".wk.on{background:" + A + ";border:0;color:" + L.onAccent + "}" +
      ".earn{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}" +
      ".ec{background:" + surf + ";border:1px solid " + line + ";border-radius:" + card + "px;padding:14px;display:flex;flex-direction:column;gap:4px}" +
      ".ec b{font-family:" + HF + ";font-size:21px;color:" + A + ";line-height:1.1}.ec span{font-weight:600;font-size:14px}" +
      ".grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}" +
      ".opt{border:1px solid " + line + ";background:" + surf + ";color:inherit;border-radius:" + card + "px;padding:12px 14px;text-align:left;cursor:pointer;min-height:58px;font:inherit;font-size:13px}" +
      ".opt b{display:block;font-family:" + HF + ";font-size:22px;line-height:1.1}" +
      ".opt.best{background:" + A + ";color:" + L.onAccent + ";border-color:" + A + "}" +
      ".opt[disabled]{opacity:.5;cursor:default;border-style:dashed}" +
      "select.opt,input.opt{min-height:44px;width:100%}" +
      ".go{display:block;text-align:center;text-decoration:none;background:" + A + ";color:" + L.onAccent + ";border:0;border-radius:" + btnR + ";padding:13px 18px;min-height:46px;font:700 15px " + F + ";text-transform:" + L.transform + ";letter-spacing:" + L.letter + ";cursor:pointer;width:100%}" +
      ".go.ghost{background:transparent;color:" + tx + ";border:1px solid " + line + "}" +
      ".tier{display:flex;gap:12px;align-items:center;padding:14px 16px;border:1px solid " + line + ";border-radius:" + card + "px;background:" + surf + "}" +
      ".tier.me{border-color:" + A + ";background:" + soft + "}" +
      ".dot{width:12px;height:12px;border-radius:50%;flex:none}" +
      ".act{padding:4px 16px}.act .row{padding:11px 0;border-bottom:1px solid " + line + "}.act .row:last-child{border-bottom:0}" +
      ".plus{color:" + A + ";font-weight:700;white-space:nowrap}.minus{color:" + muted + ";font-weight:700;white-space:nowrap}" +
      ".x{position:absolute;top:12px;right:12px;width:36px;height:36px;border:0;border-radius:999px;background:" + mix(tx, "transparent", 12) + ";color:inherit;font-size:20px;line-height:1;cursor:pointer;z-index:2}" +
      "a{color:" + A + "}.st{font-size:18px;margin:0 0 10px}" +
      ".page{display:flex;flex-direction:column;gap:30px;font-family:" + F + ";color:" + tx + "}" +
      ".page h2.h{font-size:24px;margin:0 0 12px}" +
      ".top{display:flex;gap:20px;flex-wrap:wrap}.top>.hero{flex:999 1 520px;min-width:0;padding:32px;gap:16px}.top>.card{flex:1 1 280px;min-width:0;align-self:flex-start}" +
      ".page .num{font-size:clamp(30px,5vw,46px);letter-spacing:-1px}" +
      ".cols{display:flex;gap:20px;flex-wrap:wrap}.cols>div{flex:1 1 380px;min-width:0;display:flex;flex-direction:column;gap:10px}" +
      ".btns{display:flex;gap:10px;flex-wrap:wrap}.btns .go{width:auto}" +
      ".club{position:relative;overflow:hidden;display:flex;align-items:center;gap:22px;padding:22px 26px;border-radius:" + card + "px;color:#fff;text-decoration:none;" +
      "background:radial-gradient(120% 140% at 0% 100%,#ffb21a55 0%,transparent 45%),linear-gradient(120deg,#1a0703 0%,#4a0f05 45%,#c2200a 100%);border:1px solid #ff6a1a66;box-shadow:0 18px 48px #ff3b1a33}" +
      ".club img{width:150px;height:auto;flex:none;filter:drop-shadow(0 10px 18px rgba(0,0,0,.45))}" +
      ".club .ct{display:flex;flex-direction:column;gap:8px;min-width:0;flex:1}" +
      ".club .ey{font-size:12px;letter-spacing:1.6px;text-transform:uppercase;font-weight:800;color:#ffcf4a}" +
      ".club .tt{font-family:" + HF + ";font-weight:800;font-size:clamp(24px,3.4vw,34px);line-height:1.05;margin:0;color:#fff}" +
      ".club ul{margin:2px 0 4px;padding:0;list-style:none;display:flex;flex-direction:column;gap:5px;font-size:15px;color:#ffe9dc}" +
      ".club li::before{content:'\\2605';color:#ffcf4a;margin-right:8px}" +
      ".club .cb{align-self:flex-start;display:inline-flex;align-items:center;gap:8px;background:linear-gradient(90deg,#ff7a1a,#ffb21a);color:#1a0703;font:800 16px " + F + ";padding:12px 22px;border-radius:999px;box-shadow:0 8px 22px #ff7a1a66}" +
      ".club:hover .cb{filter:brightness(1.08)}" +
      ".club.sm{padding:14px 16px;gap:12px}.club.sm img{width:78px}.club.sm .tt{font-size:20px}.club.sm ul{font-size:13px}.club.sm .cb{font-size:14px;padding:10px 16px}" +
      "@media (max-width:560px){.club{flex-direction:column;text-align:center;align-items:center}.club .cb{align-self:center}.club ul{align-items:center}}" +
      "@media (prefers-reduced-motion:no-preference){.club img{animation:bob 3.2s ease-in-out infinite}}@keyframes bob{50%{transform:translateY(-6px) rotate(-2deg)}}" +
      "@media (prefers-reduced-motion:no-preference){.panel{animation:in .2s ease-out}}@keyframes in{from{opacity:0;transform:translateY(8px)}}";
  }

  var STAR = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17.1l-5.9 3.2 1.3-6.5L2.5 9.3l6.6-.8z"/></svg>';

  // A double-points event: "2x points: Black Friday, ends Fri 9:00 PM" (or "coming up" in the week before).
  function eventLine(e) {
    if (!e) return "";
    var when = function (iso) {
      try { return new Date(iso).toLocaleString(cfg.locale || undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
      catch (x) { return new Date(iso).toLocaleString(); }
    };
    return e.live ? T("{n}x points: {x} · ends {y}", { n: n(e.multiplier), x: e.name, y: when(e.end) })
      : T("Coming up: {n}x points, {x} · starts {y}", { n: n(e.multiplier), x: e.name, y: when(e.start) });
  }
  function rate(d) { return d.pointsPerCredit ? " (" + T("{n} points = {x}", { n: n(d.pointsPerCredit), x: cash(1) }) + ")" : ""; }

  function progress(d) {
    var t = d.tier, nx = d.next;
    var lo = t.minSpend != null ? t.minSpend : t.minPoints, hi = nx ? (nx.minSpend != null ? nx.minSpend : nx.minPoints) : 0;
    var pct = nx ? Math.max(4, Math.min(100, 100 - (d.toNext / Math.max(1, hi - lo)) * 100)) : 100;
    return '<div style="display:flex;flex-direction:column;gap:8px"><div class="row"><span><b>' + esc(t.name) + '</b> <span class="muted">' + T("tier") + '</span></span><span class="muted">' +
      (nx ? T("{n} points to {x}", { n: n(d.toNextPoints), x: "<b>" + esc(nx.name) + "</b>" }) : T("You're at the top tier")) + "</span></div>" +
      '<div class="bar" role="progressbar" aria-label="' + esc(T("Progress to the next tier")) + '" aria-valuenow="' + Math.round(pct) + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + pct + '%"></i></div>' +
      (t.perk ? '<div class="muted">' + esc(t.perk) + "</div>" : "") + "</div>";
  }

  function hero(d, page) {
    var h = '<div class="hero"><div class="eyebrow">' + (d.signedIn ? T("Your rewards") : esc(label())) + "</div>";
    if (d.event) h += '<div><span class="chip">★ ' + esc(eventLine(d.event)) + "</span></div>";
    if (!d.signedIn) {
      return h + '<p class="h num">' + T("Earn points on every order") + '</p><div class="muted" style="font-size:15px">' +
        T("Turn them into store credit{rate}. Win auctions for bonus points.", { rate: rate(d) }) + "</div>" +
        '<a class="go" href="/account/login" style="' + (page ? "width:auto;align-self:flex-start" : "") + '">' + T("Sign in or create an account") + "</a></div>";
    }
    var have = '<span class="acc">' + T("{n} points", { n: n(d.points) }) + "</span>", worth = { x: "<b>" + esc(money(d.value)) + "</b>", rate: rate(d) };
    h += '<p class="h num">' + (page
      ? (d.firstName ? T("Hey {x}, you have {n}", { x: esc(d.firstName), n: have }) : T("You have {n}", { n: have }))
      : n(d.points) + " <small>" + T("points") + "</small>") + "</p>" +
      '<div class="muted" style="font-size:' + (page ? 16 : 14) + 'px">' +
      (page ? T("Worth {x} in store credit{rate}. Use it on anything in the shop or an auction you win.", worth) : T("Worth {x} in store credit{rate}", worth)) + "</div>";
    if (d.held > 0) h += '<div class="muted">' + T("{n} points are held for points auctions you're winning.", { n: n(d.held) }) + "</div>";
    h += progress(d);
    if (page) h += '<div class="btns"><button class="go" data-act="goto" data-to="cash">' + T("Turn points into credit") + '</button><button class="go ghost" data-act="goto" data-to="earn">' + T("See how to earn") + "</button></div>";
    return h + "</div>";
  }

  // Buy something 5 days in a row, get $5 back
  function buyCard(d) {
    var b = d.buy; if (!b) return "";
    var back = cash(b.credit), min = cash(b.min), c = d.signedIn ? b.count : 0, left = b.days - c, cells = "", say;
    for (var i = 0; i < b.days; i++) cells += '<div class="wk' + (i < c || (d.signedIn && b.earned) ? " on" : "") + '">Day ' + (i + 1) + "</div>";
    if (!d.signedIn) say = "Sign in to see your days.";
    else if (b.earned) say = "You earned your " + back + " this month. You can earn it again next month.";
    else if (!c) say = "Buy something today to start.";
    else if (b.doneToday) say = "Today counts! " + left + (left === 1 ? " more day" : " more days") + " in a row for " + back + ". Come back tomorrow.";
    else say = "Don't lose it: spend " + min + " or more today to make day " + (c + 1) + ".";
    return '<div class="card sec"><p class="h st" style="margin:0">Buy ' + b.days + " days in a row, get " + '<span class="acc">' + back + '</span></p><div class="muted" style="font-size:14px">Spend ' + min + " or more each day. " + back +
      ' in store credit goes on your account automatically.</div><div class="weeks" style="--n:' + b.days + '">' + cells + '</div><div style="font-size:14px;font-weight:600">' + say + "</div></div>";
  }

  function streakCard(d) {
    if (!d.earn.streak || !d.signedIn) return "";
    var g = Math.max(1, Math.min(8, d.streak.goal || 4)), w = Math.min(g, d.streak.weeks || 0), cells = "";
    for (var i = 0; i < g; i++) cells += '<div class="wk' + (i < w ? " on" : "") + '">' + T("Wk {n}", { n: i + 1 }) + "</div>";
    return '<div class="card sec"><p class="h st">' + T("Auction streak") + '</p><div class="muted" style="font-size:14px">' +
      T("Bid {g} weeks in a row for {x}.", { g: g, x: '<b class="acc">' + T("+{n} bonus points", { n: n(d.earn.streak) }) + "</b>" }) + '</div><div class="weeks" style="--n:' + g + '">' + cells + "</div></div>";
  }

  function earnCards(d) {
    var e = d.earn, out = [], g = d.streak.goal;
    if (e.perDollar) out.push([T("{n} pt / {x}", { n: n(e.perDollar), x: cash(1) }), T("Any order"), T("Shop or auction, every dollar counts.")]);
    if (e.signup) out.push(["+" + n(e.signup), T("Join"), T("Just for creating an account.")]);
    if (e.win) out.push(["+" + n(e.win), T("Win an auction"), T("On top of the points for paying.")]);
    if (d.buy) out.push([cash(d.buy.credit), "Buy " + d.buy.days + " days in a row", "Spend " + cash(d.buy.min) + " or more each day. Store credit."]);
    if (e.streak) out.push(["+" + n(e.streak), T("{g}-week bid streak", { g: g }), T("Bid {g} weeks in a row.", { g: g })]);
    if (e.referral) out.push(["+" + n(e.referral), T("Refer a friend"), T("When their first order is paid.")]);
    if (e.birthday) out.push(["+" + n(e.birthday), T("Your birthday"), T("Every year, in your birthday month.")]);
    if (e.share) out.push(["+" + n(e.share), T("Share us"), T("Once a day.")]);
    return '<div class="earn">' + out.map(function (x) {
      return '<div class="ec"><b>' + esc(x[0]) + "</b><span>" + esc(x[1]) + '</span><div class="muted">' + esc(x[2]) + "</div></div>";
    }).join("") + "</div>";
  }

  function cashIn(d) {
    if (!d.signedIn || !d.options || !d.options.length) return "";
    var ops = d.options.slice(0, 4), best = -1;
    ops.forEach(function (op, i) { if (op.affordable) best = i; });
    return '<div class="sec" id="hf-cash"><p class="h st">' + T("Cash in points") + '</p><div class="grid">' + ops.map(function (op, i) {
      return '<button class="opt' + (i === best ? " best" : "") + '" data-act="redeem" data-d="' + op.dollars + '"' + (op.affordable ? "" : " disabled") + "><b>" +
        esc(cash(op.dollars)) + "</b>" + T("{n} points", { n: n(op.cost) }) + (op.affordable ? "" : " · " + T("{n} to go", { n: n(op.short) })) + "</button>";
    }).join("") + '</div><div class="muted" style="margin-top:8px">' + T("Credit lands in your account right away and comes off at checkout.") + "</div>" +
      '<div class="muted" id="msg" role="status" style="margin-top:6px"></div></div>';
  }

  function tiersList(d) {
    var list = d.tiers || [], per = (d.earn && d.earn.perDollar) || 1, me = d.signedIn && d.tier ? d.tier.name : null, last = list.length - 1;
    return list.map(function (t, i) {
      var dot = i === 0 ? mix("currentColor", "transparent", 45) : i === last ? "#f5c518" : accentNow;
      var what = t.perk || (Number(t.multiplier) > 1 ? T("{x}× points on every order.", { x: n(t.multiplier) }) : i === 0 ? T("Everyone starts here. Points on every order.") : T("Points on every order."));
      var at = i === 0 ? T("Start") : T("{n}+ pts", { n: n(Math.round((t.minSpend != null ? t.minSpend : t.minPoints) * per)) });
      return '<div class="tier' + (t.name === me ? " me" : "") + '"><div class="dot" style="background:' + dot + '"></div><div style="flex:1">' +
        "<div><b>" + esc(t.name) + "</b>" + (t.name === me ? ' <span class="muted">· ' + T("you are here") + "</span>" : "") + '</div><div class="muted">' + esc(what) + "</div></div>" +
        '<div class="muted">' + at + "</div></div>";
    }).join("");
  }

  function activity(d) {
    if (!d.signedIn) return "";
    if (!d.history || !d.history.length) return '<div class="card"><div class="muted">' + T("Nothing yet. Your points will show up here after your first order or bid.") + "</div></div>";
    return '<div class="card act">' + d.history.slice(0, pageMode ? 8 : 5).map(function (x) {
      return '<div class="row"><span>' + esc(x.note || x.kind) + '</span><span class="' + (x.delta > 0 ? "plus" : "minus") + '">' + (x.delta > 0 ? "+" : "") + n(x.delta) + "</span></div>";
    }).join("") + "</div>";
  }

  function referralCard(d) {
    if (!d.referral || !(d.referral.bonus || d.referral.friend)) return "";
    var link = location.origin + ((window.Shopify && Shopify.routes && Shopify.routes.root) || "/") + "?hfref=" + d.referral.code;
    return '<div class="card sec"><p class="h st" style="margin:0">' + T("Refer a friend") + "</p>" +
      '<div class="muted">' + (d.referral.friend
        ? T(d.referral.bonus ? "They get {n} points on their first order, you get {m}." : "They get {n} points on their first order.", { n: n(d.referral.friend), m: n(d.referral.bonus) })
        : T(d.referral.bonus ? "Share your link, you get {m}." : "Share your link.", { m: n(d.referral.bonus) })) + "</div>" +
      '<input class="opt" readonly value="' + esc(link) + '" aria-label="' + esc(T("Your referral link")) + '" style="font-size:13px">' +
      '<button class="go" data-act="copy" data-link="' + esc(link) + '">' + T("Copy my link") + "</button></div>";
  }

  function shareCard(d) {
    if (!d.earn.share) return "";
    var canShare = !!navigator.share;
    return '<div class="card sec"><p class="h st" style="margin:0">' + T("Share us, get {n} points", { n: n(d.earn.share) }) + "</p>" +
      '<div class="muted">' + T("Share the store on Instagram, TikTok, Facebook or by text. Once a day. If a friend buys through it, you get the referral bonus too.") + "</div>" +
      '<button class="go" data-act="share" data-via="' + (canShare ? "native" : "facebook") + '">' + (canShare ? T("Share") : T("Share on Facebook")) + "</button>" +
      '<div class="muted" id="smsg" role="status"></div></div>';
  }

  function birthdayCard(d) {
    if (!d.birthday || d.birthday.saved || !d.birthday.bonus) return "";
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map(function (m, i) {
      if (!d.words) return m;
      try { return new Date(2000, i, 15).toLocaleDateString(cfg.locale, { month: "long" }); } catch (e) { return m; }
    });
    return '<div class="card sec"><p class="h st" style="margin:0">' + T("Birthday bonus") + "</p>" +
      '<div class="muted">' + T("Get {n} points every year in your birthday month. You can set it once.", { n: n(d.birthday.bonus) }) + "</div>" +
      '<div class="grid"><select class="opt" id="bm" aria-label="' + esc(T("Month")) + '">' + months.map(function (m, i) { return '<option value="' + (i + 1) + '">' + m + "</option>"; }).join("") +
      '</select><select class="opt" id="bd" aria-label="' + esc(T("Day")) + '">' + Array.apply(null, Array(31)).map(function (_, i) { return "<option>" + (i + 1) + "</option>"; }).join("") +
      '</select></div><button class="go" data-act="birthday">' + T("Save my birthday") + '</button><div class="muted" id="bmsg" role="status"></div></div>';
  }

  function clubCard(d, small) {
    if (!d.club || !d.club.url) return "";
    var x = String(d.club.multiplier || 2).replace(/\.0+$/, "");
    return '<a class="club' + (small ? " sm" : "") + '" href="' + esc(d.club.url) + '" target="_blank" rel="noopener">' +
      (d.club.mascot ? '<img src="' + esc(d.club.mascot) + '" alt="" width="150" height="159" loading="lazy">' : "") +
      '<div class="ct"><div class="ey">Members only</div><p class="tt">Join The Hellfire Club</p><ul>' +
      "<li>Live coral deal drops you won't see anywhere else</li>" +
      "<li><b>" + x + "x points</b> on everything you buy in the Club</li>" +
      (small ? "" : "<li>Free to join. All payments are made through Cash App</li>") +
      '</ul><span class="cb">Join the Club \u2192</span></div></a>';
  }

  // An unused prize wheel spin (first order)
  function spinCard(d) {
    if (!d.spin || !d.spin.code) return "";
    return '<div class="card sec"><p class="h st" style="margin:0">' + T("You have a free spin") + '</p><div class="muted" style="font-size:14px">' + T("Your first order earned you a turn on the prize wheel. Every slice wins.") + "</div>" +
      '<a class="go" href="' + esc(PAGE_URL.replace(/my-rewards$/, "spin") + "?c=" + encodeURIComponent(d.spin.code)) + '">' + T("Spin the wheel") + "</a></div>";
  }

  function renderPage() {
    var d = data, o = d.look || null;
    var h = "<style>" + css(look, o) + '</style><div class="page"><div class="top">' + hero(d, true) +
      (d.signedIn && d.earn.streak ? streakCard(d) : "") + "</div>" + buyCard(d) + spinCard(d) + clubCard(d, false) +
      '<div id="hf-earn"><h2 class="h">' + T("Ways to earn") + '</h2>' + earnCards(d) + "</div>" +
      '<div class="cols"><div><h2 class="h">' + T("Tiers") + '</h2>' + tiersList(d) + "</div>" +
      (d.signedIn ? '<div><h2 class="h">' + T("Recent activity") + "</h2>" + activity(d) + "</div>" : "") + "</div>";
    if (d.signedIn) {
      h += '<div class="cols"><div>' + cashIn(d) + "</div><div>" + referralCard(d) + shareCard(d) + birthdayCard(d) + "</div></div>";
    }
    root.innerHTML = h + "</div>";
  }

  function render() {
    if (!data || !data.enabled) { if (host) host.remove(); host = null; return; }
    if (pageMode) return renderPage();
    var d = data, o = d.look || null, live = d.event && d.event.live;
    var h = "<style>" + css(look, o) + '</style><div class="wrap">';
    if (open) {
      h += '<div class="panel" role="dialog" aria-label="' + esc(T("Rewards")) + '"><button class="x" aria-label="' + esc(T("Close")) + '" data-act="close">&times;</button>' + hero(d, false);
      if (d.signedIn) h += spinCard(d) + buyCard(d) + cashIn(d) + streakCard(d) + referralCard(d) + shareCard(d) + birthdayCard(d);
      if (d.club) h += '<div class="sec">' + clubCard(d, true) + "</div>";
      h += '<div class="sec"><p class="h st">' + T("Ways to earn") + '</p>' + earnCards(d) + "</div>";
      if (d.signedIn && d.history && d.history.length) h += '<div class="sec"><p class="h st">' + T("Recent activity") + '</p>' + activity(d) + "</div>";
      h += '<div class="sec"><a class="go ghost" href="' + esc(PAGE_URL) + '">' + T("Open my rewards page") + "</a></div></div>";
    }
    h += '<button class="pill" data-act="toggle" aria-expanded="' + open + '" aria-label="' + esc(label() + (d.signedIn ? ", " + T("{n} points", { n: n(d.points) }) : "")) + '">' +
      '<span class="ic">' + STAR + "</span><span>" + esc(label()) + "</span>" +
      (d.signedIn ? '<span class="pts">· ' + n(d.points) + "</span>" : "") + (live ? '<span class="x2">' + n(d.event.multiplier) + "x</span>" : "") + "</button></div>";
    root.innerHTML = h;
  }

  function redeem(dollars, btn) {
    var msg = root.getElementById("msg");
    var all = root.querySelectorAll(".opt"); for (var i = 0; i < all.length; i++) all[i].disabled = true;
    if (msg) msg.textContent = T("Adding your credit…");
    var body = new URLSearchParams({ dollars: String(dollars), request_id: Date.now() + "-" + Math.random().toString(36).slice(2, 8) });
    fetch(ASK, { method: "POST", credentials: "same-origin", body: body, headers: { Accept: "application/json" } })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (r) {
        if (r && r.ok) {
          return load(true).then(function (d) { if (d) data = d; render(); var m = root.getElementById("msg"); if (m) m.textContent = T("{x} store credit added. It comes off at checkout.", { x: money(dollars) }); });
        }
        if (msg) msg.textContent = (r && r.error) || T("That didn't work. Your points are safe.");
        load(true).then(function (d) { if (d) data = d; setTimeout(render, 1800); });
      });
    void btn;
  }

  function copyLink(btn) {
    var link = btn.getAttribute("data-link");
    var done = function () { btn.textContent = T("Copied!"); setTimeout(function () { btn.textContent = T("Copy my link"); }, 2000); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, function () { btn.textContent = link; });
    else btn.textContent = link;
  }

  // Share the store (their referral link, so a friend's first order pays them too), then claim the share points.
  // Phones: the share menu (Instagram, TikTok, Facebook, texts). Computers: Facebook's share window.
  function shareStore(btn) {
    var root0 = (window.Shopify && Shopify.routes && Shopify.routes.root) || "/";
    var url = location.origin + root0 + (data.referral && data.referral.code ? "?hfref=" + data.referral.code : "");
    var title = document.title.split(/[–|-]/).pop().trim();
    var claim = function () {
      var msg = root.getElementById("smsg");
      fetch(ASK, { method: "POST", credentials: "same-origin", body: new URLSearchParams({ intent: "share" }), headers: { Accept: "application/json" } })
        .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
        .then(function (r) {
          if (r && r.ok) return load(true).then(function (d) { if (d) data = d; render(); var m = root.getElementById("smsg"); if (m) m.textContent = T("+{n} points. Thanks for sharing!", { n: n(r.earned) }); });
          if (msg) msg.textContent = (r && r.error) || T("Thanks for sharing!");
        });
    };
    if (btn.getAttribute("data-via") === "native" && navigator.share) {
      navigator.share({ title: title || T("Check out this store"), text: title ? T("Check out {x}", { x: title }) : T("Check out this store"), url: url }).then(claim, function () { /* closed without sharing */ });
    } else {
      var w = window.open("https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url), "hf_share", "width=600,height=520");
      if (w) claim();
    }
  }

  function saveBirthday(btn) {
    var msg = root.getElementById("bmsg");
    var body = new URLSearchParams({ intent: "birthday", month: root.getElementById("bm").value, day: root.getElementById("bd").value });
    btn.disabled = true;
    fetch(ASK, { method: "POST", credentials: "same-origin", body: body, headers: { Accept: "application/json" } })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (r) {
        if (r && r.ok) return load(true).then(function (d) { if (d) data = d; render(); });
        btn.disabled = false;
        if (msg) msg.textContent = (r && r.error) || T("That didn't save. Please try again.");
      });
  }

  // "Earn N points" on product pages (and the win bonus on auctions), in the theme's own text style.
  function showEarnHint(d) {
    if (cfg.productPrice == null || !d || !d.enabled || !d.earn) return;
    if (document.getElementById("hellfire-earn-hint")) return;
    var isAuction = Boolean(document.getElementById("hellfire-auction-root"));
    var ev = d.event && d.event.live ? d.event : null;
    var pts = Math.floor(Math.floor(Number(cfg.productPrice) || 0) * (d.earn.perDollar || 0) * (d.multiplier || 1) * (ev ? ev.multiplier : 1));
    var text = isAuction
      ? (d.earn.win ? T("Win this and earn +{n} bonus points, plus points on what you pay", { n: n(d.earn.win) }) + (ev ? " (" + T("{n}x during {x}", { n: n(ev.multiplier), x: ev.name }) + ")" : "") : "")
      : (pts > 0 ? T("Earn {n} reward points with this", { n: n(pts) }) + (ev ? " (" + n(ev.multiplier) + "x " + ev.name + ")" : "") : "");
    if (!text) return;
    // The real product form: visible and with an Add to cart button (themes also hide helper forms, e.g. payment terms).
    function productForm() {
      var forms = document.querySelectorAll('form[action*="/cart/add"]');
      for (var i = 0; i < forms.length; i++) {
        var f = forms[i], r = f.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && f.querySelector('[type=submit],[name=add],button')) return f;
      }
      return null;
    }
    var anchor = isAuction ? document.getElementById("hellfire-auction-root") : productForm();
    if (!anchor || !anchor.parentNode) return;
    var el = document.createElement("p");
    el.id = "hellfire-earn-hint";
    el.textContent = "★ " + text;
    el.style.cssText = "margin:8px 0;font-size:0.9em;opacity:.85";
    if (isAuction) anchor.parentNode.insertBefore(el, anchor.nextSibling); else anchor.parentNode.insertBefore(el, anchor);
  }

  function mount(d) {
    data = d;
    if (!data || !data.enabled) return;
    try { showEarnHint(data); } catch (e) {}
    look = readLook();
    var pageBox = document.getElementById("hellfire-rewards-page");
    pageMode = Boolean(pageBox);
    host = pageMode ? pageBox : document.createElement("div");
    if (pageMode) host.innerHTML = "";
    else host.id = "hellfire-rewards";
    // Many themes (Dawn and its family) hide empty divs with "div:empty { display: none }". Our box looks empty to
    // the theme because everything lives in its shadow DOM, so it's pinned visible here.
    host.style.setProperty("display", "block", "important");
    root = host.attachShadow({ mode: "open" });
    root.addEventListener("click", function (e) {
      var t = e.target.closest("[data-act]"); if (!t) return;
      var a = t.getAttribute("data-act");
      if (a === "toggle") { open = !open; render(); if (open) load(true).then(function (d2) { if (d2) { data = d2; render(); } }); }
      else if (a === "close") { open = false; render(); }
      else if (a === "redeem") redeem(Number(t.getAttribute("data-d")), t);
      else if (a === "copy") copyLink(t);
      else if (a === "birthday") saveBirthday(t);
      else if (a === "share") shareStore(t);
      else if (a === "goto") { var to = root.getElementById("hf-" + t.getAttribute("data-to")); if (to) to.scrollIntoView({ behavior: "smooth", block: "start" }); }
    });
    document.addEventListener("keydown", function (e) { if (open && e.key === "Escape") { open = false; render(); } });
    if (!pageMode) document.body.appendChild(host);
    render();
  }

  function start() { load(Boolean(document.getElementById("hellfire-rewards-page"))).then(mount); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
