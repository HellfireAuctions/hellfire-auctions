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
  var OFF_KEY = "hf_rewards_off", VIEW_KEY = "hf_rewards_view_" + (cfg.customer || "guest");

  function store(kind) { try { return window[kind]; } catch (e) { return null; } }
  var local = store("localStorage"), session = store("sessionStorage");
  function get(s, k) { try { return s ? JSON.parse(s.getItem(k) || "null") : null; } catch (e) { return null; } }
  function set(s, k, v) { try { if (s) s.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var off = get(local, OFF_KEY);
  if (off && Date.now() - off.t < 6 * 3600 * 1000 && !cfg.designMode) return;

  // ---------- read the store's look ----------
  function visible(el) { var r = el.getBoundingClientRect(); return r.width > 40 && r.height > 20; }
  function solid(c) { return c && c !== "transparent" && !/rgba\(\s*\d+,\s*\d+,\s*\d+,\s*0\s*\)/.test(c); }
  function lum(c) {
    var m = String(c).match(/\d+(\.\d+)?/g); if (!m) return 1;
    var v = m.slice(0, 3).map(function (x) { x = x / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  function readLook() {
    var body = getComputedStyle(document.body);
    var heading = document.querySelector("h1,h2,.h1,.h2");
    var hs = heading ? getComputedStyle(heading) : body;
    var btn = null, cands = document.querySelectorAll("button[type=submit], .button--primary, .btn--primary, .button, .btn, a.button, [name=add]");
    for (var i = 0; i < cands.length && i < 60; i++) {
      var s = getComputedStyle(cands[i]);
      if (visible(cands[i]) && solid(s.backgroundColor) && Math.abs(lum(s.backgroundColor) - lum(body.backgroundColor || "#fff")) > 0.08) { btn = s; break; }
    }
    var bg = solid(body.backgroundColor) ? body.backgroundColor : "#ffffff";
    var link = document.querySelector("main a, a");
    var accent = btn ? btn.backgroundColor : (link ? getComputedStyle(link).color : "#111111");
    return {
      font: body.fontFamily || "system-ui, sans-serif",
      headingFont: hs.fontFamily || body.fontFamily,
      headingWeight: hs.fontWeight || "700",
      text: body.color || "#111",
      bg: bg,
      dark: lum(bg) < 0.25,
      accent: accent,
      onAccent: btn ? btn.color : (lum(accent) < 0.4 ? "#fff" : "#111"),
      radius: btn ? btn.borderRadius : "8px",
      transform: btn ? btn.textTransform : "none",
      letter: btn ? btn.letterSpacing : "normal",
    };
  }

  function money(v) {
    try { return new Intl.NumberFormat(cfg.locale || undefined, { style: "currency", currency: cfg.currency || "USD" }).format(v); }
    catch (e) { return "$" + Number(v).toFixed(2); }
  }
  function n(v) { try { return Number(v).toLocaleString(cfg.locale || undefined); } catch (e) { return String(v); } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  // ---------- data ----------
  var view = get(session, VIEW_KEY);
  function load(force) {
    if (!force && view && Date.now() - view.t < 5 * 60 * 1000) return Promise.resolve(view.data);
    return fetch(ENDPOINT, { credentials: "same-origin", headers: { Accept: "application/json" } })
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
  var host, root, open = false, data = null, look = null;

  function css(L, o) {
    var accent = (o && o.accent) || L.accent, font = (o && o.font) || L.font;
    var panelBg = L.dark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.035)";
    var line = L.dark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.1)";
    var muted = L.dark ? "rgba(255,255,255,0.65)" : "rgba(0,0,0,0.6)";
    return ":host{all:initial}" +
      "*{box-sizing:border-box}" +
      ".wrap{position:fixed;z-index:2147482000;bottom:" + (cfg.offset || 20) + "px;" + (cfg.position === "right" ? "right" : "left") + ":20px;font-family:" + font + ";color:" + L.text + "}" +
      ".pill{background:" + accent + ";color:" + L.onAccent + ";border:0;border-radius:" + L.radius + ";padding:12px 18px;min-height:44px;font:600 14px " + font + ";text-transform:" + L.transform + ";letter-spacing:" + L.letter + ";cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.18)}" +
      ".panel{position:absolute;bottom:56px;" + (cfg.position === "right" ? "right" : "left") + ":0;width:min(360px,calc(100vw - 32px));max-height:min(72vh,640px);overflow:auto;background:" + L.bg + ";color:" + L.text + ";border:1px solid " + line + ";border-radius:" + (parseInt(L.radius, 10) > 0 ? "14px" : "0") + ";box-shadow:0 18px 50px rgba(0,0,0,.25);padding:18px;display:flex;flex-direction:column;gap:14px}" +
      ".h{font-family:" + L.headingFont + ";font-weight:" + L.headingWeight + ";margin:0}" +
      ".big{font-size:30px;line-height:1.1}.muted{color:" + muted + ";font-size:13px}" +
      ".bar{height:8px;border-radius:" + L.radius + ";background:" + panelBg + ";overflow:hidden}.bar i{display:block;height:100%;background:" + accent + "}" +
      ".card{background:" + panelBg + ";border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:6px}" +
      ".row{display:flex;justify-content:space-between;gap:10px;font-size:14px}" +
      ".grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}" +
      ".opt{border:1px solid " + line + ";background:transparent;color:inherit;border-radius:" + L.radius + ";padding:10px;text-align:left;cursor:pointer;min-height:44px;font:inherit}" +
      ".opt[disabled]{opacity:.45;cursor:default}.opt b{display:block;font-size:18px}" +
      ".go{background:" + accent + ";color:" + L.onAccent + ";border:0;border-radius:" + L.radius + ";padding:12px;min-height:44px;font:600 15px " + font + ";cursor:pointer;width:100%}" +
      ".x{position:absolute;top:10px;right:10px;width:36px;height:36px;border:0;background:transparent;color:inherit;font-size:22px;cursor:pointer}" +
      "a{color:" + accent + "}" +
      "@media (prefers-reduced-motion:no-preference){.panel{animation:in .18s ease-out}}@keyframes in{from{opacity:0;transform:translateY(6px)}}";
  }

  function earnList(d) {
    var e = d.earn, out = [];
    if (e.perDollar) out.push([n(e.perDollar) + " pt / " + money(1).replace(/\.00$/, ""), "Every order"]);
    if (e.win) out.push(["+" + n(e.win), "Win an auction (paid)"]);
    if (e.streak) out.push(["+" + n(e.streak), "Bid " + d.streak.goal + " weeks in a row"]);
    return out.map(function (x) { return '<div class="row"><span>' + esc(x[1]) + "</span><b>" + esc(x[0]) + "</b></div>"; }).join("");
  }

  function render() {
    if (!data || !data.enabled) { if (host) host.remove(); host = null; return; }
    var o = data.look || null;
    var label = (cfg.label || "Rewards") + (data.signedIn ? " · " + n(data.points) : "");
    var h = '<style>' + css(look, o) + '</style><div class="wrap">';
    if (open) {
      h += '<div class="panel" role="dialog" aria-label="Rewards"><button class="x" aria-label="Close" data-act="close">&times;</button>';
      if (!data.signedIn) {
        h += '<p class="h big">Earn rewards</p><p class="muted">Get points on every order, turn them into store credit.</p>' +
          '<div class="card">' + earnList(data) + '</div>' +
          '<a class="go" style="text-align:center;text-decoration:none;display:block" href="/account/login">Sign in or create an account</a>';
      } else {
        var t = data.tier, nx = data.next;
        var pct = nx ? Math.max(4, Math.min(100, 100 - (data.toNext / Math.max(1, nx.minPoints - t.minPoints)) * 100)) : 100;
        h += '<div><div class="muted">Your rewards</div><p class="h big">' + n(data.points) + ' <span class="muted">points</span></p>' +
          '<div class="muted">Worth ' + esc(money(data.value)) + " in store credit</div></div>" +
          '<div><div class="row"><span><b>' + esc(t.name) + "</b></span><span class=\"muted\">" + (nx ? n(data.toNext) + " to " + esc(nx.name) : "Top tier") + "</span></div>" +
          '<div class="bar"><i style="width:' + pct + '%"></i></div>' + (t.perk ? '<div class="muted">' + esc(t.perk) + "</div>" : "") + "</div>";
        if (data.earn.streak) {
          h += '<div class="card"><div class="row"><span>Bid streak</span><b>' + data.streak.weeks + " / " + data.streak.goal + " weeks</b></div></div>";
        }
        h += '<div><p class="h" style="font-size:16px;margin-bottom:8px">Cash in</p><div class="grid">' +
          data.options.slice(0, 4).map(function (op) {
            return '<button class="opt" data-act="redeem" data-d="' + op.dollars + '"' + (op.affordable ? "" : " disabled") + "><b>" +
              esc(money(op.dollars).replace(/\.00$/, "")) + "</b>" + (op.affordable ? n(op.cost) + " points" : n(op.short) + " more") + "</button>";
          }).join("") + '</div><div class="muted" id="msg" role="status" style="margin-top:8px"></div></div>' +
          '<div class="card">' + earnList(data) + "</div>";
        if (data.history && data.history.length) {
          h += '<div><p class="h" style="font-size:16px;margin-bottom:6px">Recent</p>' + data.history.slice(0, 5).map(function (x) {
            return '<div class="row"><span>' + esc(x.note || x.kind) + "</span><b>" + (x.delta > 0 ? "+" : "") + n(x.delta) + "</b></div>";
          }).join("") + "</div>";
        }
      }
      h += "</div>";
    }
    h += '<button class="pill" data-act="toggle" aria-expanded="' + open + '">' + esc(label) + "</button></div>";
    root.innerHTML = h;
  }

  function redeem(dollars, btn) {
    var msg = root.getElementById("msg");
    var all = root.querySelectorAll(".opt"); for (var i = 0; i < all.length; i++) all[i].disabled = true;
    if (msg) msg.textContent = "Adding your credit…";
    var body = new URLSearchParams({ dollars: String(dollars), request_id: Date.now() + "-" + Math.random().toString(36).slice(2, 8) });
    fetch(ENDPOINT, { method: "POST", credentials: "same-origin", body: body, headers: { Accept: "application/json" } })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (r) {
        if (r && r.ok) {
          return load(true).then(function (d) { if (d) data = d; render(); var m = root.getElementById("msg"); if (m) m.textContent = money(dollars) + " store credit added. It comes off at checkout."; });
        }
        if (msg) msg.textContent = (r && r.error) || "That didn't work. Your points are safe.";
        load(true).then(function (d) { if (d) data = d; setTimeout(render, 1800); });
      });
    void btn;
  }

  function mount(d) {
    data = d;
    if (!data || !data.enabled) return;
    look = readLook();
    host = document.createElement("div");
    host.id = "hellfire-rewards";
    root = host.attachShadow({ mode: "open" });
    root.addEventListener("click", function (e) {
      var t = e.target.closest("[data-act]"); if (!t) return;
      var a = t.getAttribute("data-act");
      if (a === "toggle") { open = !open; render(); if (open) load(true).then(function (d2) { if (d2) { data = d2; render(); } }); }
      else if (a === "close") { open = false; render(); }
      else if (a === "redeem") redeem(Number(t.getAttribute("data-d")), t);
    });
    document.addEventListener("keydown", function (e) { if (open && e.key === "Escape") { open = false; render(); } });
    document.body.appendChild(host);
    render();
  }

  function start() { load(false).then(mount); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
