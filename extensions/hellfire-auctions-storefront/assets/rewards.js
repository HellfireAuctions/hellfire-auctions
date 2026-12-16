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
    if (e.signup) out.push(["+" + n(e.signup), "Join (create an account)"]);
    if (e.perDollar) out.push([n(e.perDollar) + " pt / " + money(1).replace(/\.00$/, ""), "Every order"]);
    if (e.win) out.push(["+" + n(e.win), "Win an auction (paid)"]);
    if (e.streak) out.push(["+" + n(e.streak), "Bid " + d.streak.goal + " weeks in a row"]);
    if (e.referral) out.push(["+" + n(e.referral), "Refer a friend (their first order)"]);
    if (e.birthday) out.push(["+" + n(e.birthday), "Your birthday"]);
    if (e.share) out.push(["+" + n(e.share), "Share us (once a day)"]);
    return out.map(function (x) { return '<div class="row"><span>' + esc(x[1]) + "</span><b>" + esc(x[0]) + "</b></div>"; }).join("");
  }

  // A double-points event: "2x points: Black Friday, ends Fri 9:00 PM" (or "coming up" in the week before).
  function eventLine(e) {
    if (!e) return "";
    var when = function (iso) {
      try { return new Date(iso).toLocaleString(cfg.locale || undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
      catch (x) { return new Date(iso).toLocaleString(); }
    };
    return e.live ? n(e.multiplier) + "x points: " + e.name + " · ends " + when(e.end)
      : "Coming up: " + n(e.multiplier) + "x points, " + e.name + " · starts " + when(e.start);
  }

  function render() {
    if (!data || !data.enabled) { if (host) host.remove(); host = null; return; }
    var o = data.look || null;
    var live = data.event && data.event.live;
    var label = (cfg.label || "Rewards") + (data.signedIn ? " · " + n(data.points) : "") + (live ? " · " + n(data.event.multiplier) + "x" : "");
    var h = '<style>' + css(look, o) + '</style><div class="wrap">';
    if (open) {
      h += '<div class="panel" role="dialog" aria-label="Rewards"><button class="x" aria-label="Close" data-act="close">&times;</button>';
      if (data.event) h += '<div class="card" style="font-weight:600">★ ' + esc(eventLine(data.event)) + "</div>";
      if (!data.signedIn) {
        h += '<p class="h big">Earn rewards</p><p class="muted">Get points on every order, turn them into store credit.</p>' +
          '<div class="card">' + earnList(data) + '</div>' +
          '<a class="go" style="text-align:center;text-decoration:none;display:block" href="/account/login">Sign in or create an account</a>';
      } else {
        var t = data.tier, nx = data.next;
        // Tiers go by money spent: the bar shows how far into this tier's dollars the shopper is.
        var lo = t.minSpend != null ? t.minSpend : t.minPoints, hi = nx ? (nx.minSpend != null ? nx.minSpend : nx.minPoints) : 0;
        var pct = nx ? Math.max(4, Math.min(100, 100 - (data.toNext / Math.max(1, hi - lo)) * 100)) : 100;
        h += '<div><div class="muted">Your rewards</div><p class="h big">' + n(data.points) + ' <span class="muted">points</span></p>' +
          '<div class="muted">Worth ' + esc(money(data.value)) + " in store credit</div></div>" +
          '<div><div class="row"><span><b>' + esc(t.name) + "</b></span><span class=\"muted\">" + (nx ? (data.toNextPoints != null ? n(data.toNextPoints) + " more points to " : esc(money(data.toNext).replace(/\.00$/, "")) + " more to ") + esc(nx.name) : "Top tier") + "</span></div>" +
          '<div class="bar"><i style="width:' + pct + '%"></i></div>' + (t.perk ? '<div class="muted">' + esc(t.perk) + "</div>" : "") + "</div>";
        if (data.earn.streak) {
          h += '<div class="card"><div class="row"><span>Bid streak</span><b>' + data.streak.weeks + " / " + data.streak.goal + " weeks</b></div></div>";
        }
        h += '<div><p class="h" style="font-size:16px;margin-bottom:8px">Cash in</p><div class="grid">' +
          data.options.slice(0, 4).map(function (op) {
            return '<button class="opt" data-act="redeem" data-d="' + op.dollars + '"' + (op.affordable ? "" : " disabled") + "><b>" +
              esc(money(op.dollars).replace(/\.00$/, "")) + "</b>" + (op.affordable ? n(op.cost) + " points" : n(op.short) + " more") + "</button>";
          }).join("") + '</div><div class="muted" id="msg" role="status" style="margin-top:8px"></div></div>';
        if (data.referral && (data.referral.bonus || data.referral.friend)) {
          var link = location.origin + ((window.Shopify && Shopify.routes && Shopify.routes.root) || "/") + "?hfref=" + data.referral.code;
          h += '<div class="card"><p class="h" style="font-size:16px">Refer a friend</p>' +
            '<div class="muted">' + (data.referral.friend ? "They get " + n(data.referral.friend) + " points on their first order" : "Share your link") +
            (data.referral.bonus ? ", you get " + n(data.referral.bonus) + "." : ".") + "</div>" +
            '<input class="opt" readonly value="' + esc(link) + '" aria-label="Your referral link" style="width:100%;font-size:13px">' +
            '<button class="go" data-act="copy" data-link="' + esc(link) + '">Copy my link</button></div>';
        }
        if (data.earn.share) {
          var canShare = !!navigator.share;
          h += '<div class="card"><p class="h" style="font-size:16px">Share us, get ' + n(data.earn.share) + " points</p>" +
            '<div class="muted">Share the store on Instagram, TikTok, Facebook or by text. Once a day. If a friend buys through it, you get the referral bonus too.</div>' +
            '<button class="go" data-act="share" data-via="' + (canShare ? "native" : "facebook") + '">' + (canShare ? "Share" : "Share on Facebook") + "</button>" +
            '<div class="muted" id="smsg" role="status"></div></div>';
        }
        if (data.birthday && !data.birthday.saved && data.birthday.bonus) {
          var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
          h += '<div class="card"><p class="h" style="font-size:16px">Birthday bonus</p>' +
            '<div class="muted">Get ' + n(data.birthday.bonus) + " points every year in your birthday month. You can set it once.</div>" +
            '<div class="grid"><select class="opt" id="bm" aria-label="Month">' + months.map(function (m, i) { return '<option value="' + (i + 1) + '">' + m + "</option>"; }).join("") +
            '</select><select class="opt" id="bd" aria-label="Day">' + Array.apply(null, Array(31)).map(function (_, i) { return "<option>" + (i + 1) + "</option>"; }).join("") +
            '</select></div><button class="go" data-act="birthday">Save my birthday</button><div class="muted" id="bmsg" role="status"></div></div>';
        }
        h += '<div class="card">' + earnList(data) + "</div>";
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

  function copyLink(btn) {
    var link = btn.getAttribute("data-link");
    var done = function () { btn.textContent = "Copied!"; setTimeout(function () { btn.textContent = "Copy my link"; }, 2000); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, function () { btn.textContent = link; });
    else btn.textContent = link;
  }

  // Share the store (their referral link, so a friend's first order pays them too), then claim the share points.
  // Phones: the share menu (Instagram, TikTok, Facebook, texts). Computers: Facebook's share window.
  function shareStore(btn) {
    var root0 = (window.Shopify && Shopify.routes && Shopify.routes.root) || "/";
    var url = location.origin + root0 + (data.referral && data.referral.code ? "?hfref=" + data.referral.code : "");
    var title = document.title.split(/[–|-]/).pop().trim() || "Check out this store";
    var claim = function () {
      var msg = root.getElementById("smsg");
      fetch(ENDPOINT, { method: "POST", credentials: "same-origin", body: new URLSearchParams({ intent: "share" }), headers: { Accept: "application/json" } })
        .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
        .then(function (r) {
          if (r && r.ok) return load(true).then(function (d) { if (d) data = d; render(); var m = root.getElementById("smsg"); if (m) m.textContent = "+" + n(r.earned) + " points. Thanks for sharing!"; });
          if (msg) msg.textContent = (r && r.error) || "Thanks for sharing!";
        });
    };
    if (btn.getAttribute("data-via") === "native" && navigator.share) {
      navigator.share({ title: title, text: "Check out " + title, url: url }).then(claim, function () { /* closed without sharing */ });
    } else {
      var w = window.open("https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url), "hf_share", "width=600,height=520");
      if (w) claim();
    }
  }

  function saveBirthday(btn) {
    var msg = root.getElementById("bmsg");
    var body = new URLSearchParams({ intent: "birthday", month: root.getElementById("bm").value, day: root.getElementById("bd").value });
    btn.disabled = true;
    fetch(ENDPOINT, { method: "POST", credentials: "same-origin", body: body, headers: { Accept: "application/json" } })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (r) {
        if (r && r.ok) return load(true).then(function (d) { if (d) data = d; render(); });
        btn.disabled = false;
        if (msg) msg.textContent = (r && r.error) || "That didn't save. Please try again.";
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
      ? (d.earn.win ? "Win this and earn +" + n(d.earn.win) + " bonus points, plus points on what you pay" + (ev ? " (" + n(ev.multiplier) + "x during " + ev.name + ")" : "") : "")
      : (pts > 0 ? "Earn " + n(pts) + " reward points with this" + (ev ? " (" + n(ev.multiplier) + "x " + ev.name + ")" : "") : "");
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
    host = document.createElement("div");
    host.id = "hellfire-rewards";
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
    });
    document.addEventListener("keydown", function (e) { if (open && e.key === "Escape") { open = false; render(); } });
    document.body.appendChild(host);
    render();
  }

  function start() { load(false).then(mount); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
