// Runs on the wheel page in the shopper's browser (sent as plain text by wheel-page.js). Everything is painted here:
// the reef, the gold wheel, the prize art and the sounds. No pictures or audio files to download.
(function () {
  var S = window.HFW, $ = function (id) { return document.getElementById(id); };
  var stage = $("hfw"), cv = $("hfw-c"), x = cv.getContext("2d"), go = $("hfw-go"), card = $("hfw-card"), say = $("hfw-say");
  var code = new URLSearchParams(location.search).get("c") || "";
  var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var TAU = Math.PI * 2, FONT = '"Bowlby One",Impact,"Arial Black",sans-serif';
  var W = 0, H = 0, D = 1, cx = 0, cy = 0, R = 0, art = null, rim = null, back = null, gloss = null;
  var at = 0, spinning = false, busy = false, winner = null, winAt = 0, pin = 0, bits = [], colonies = [], dust = [], ac = null, seen = true;

  var LOOK = {
    points: { a: "#04123f", b: "#0b4fd6", c: "#38c6ff", m: "#0a7dff", big: "250", small: "POINTS", win: "250 bonus points" },
    percent: { a: "#33002c", b: "#c4097f", c: "#ff5cc0", m: "#ff1493", big: "%10", small: "OFF", win: "%10 off your next order" },
    frag: { a: "#00281f", b: "#04925c", c: "#3dffa0", m: "#00c46a", big: "FREE", small: "FRAG", win: "a free frag" },
    again: { a: "#0c0b1c", b: "#34307a", c: "#9d95ff", m: "#5b46e8", big: "SPIN", small: "AGAIN", win: "another spin" },
    credit: { a: "#3a0a00", b: "#e04a00", c: "#ffb02e", m: "#ff6a00", big: "$5", small: "CREDIT", win: "$5 store credit" },
    grand: { a: "#5a3200", b: "#f7b500", c: "#fff3b0", m: "#ffcf2e", big: "EUPHYLLIA", small: "", win: "a Euphyllia" }
  };

  function make(w, h) { var c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  var seed = 7; function sr() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  function dot(g, X, Y, r, f) { g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fillStyle = f; g.fill(); }
  function lin(g, y0, y1, stops) { var l = g.createLinearGradient(0, y0, 0, y1); stops.forEach(function (s, i) { l.addColorStop(s[1] != null && s.length > 1 ? s[0] : i / (stops.length - 1), s.length > 1 ? s[1] : s[0]); }); return l; }
  var GOLD = [[0, "#fff6c9"], [0.22, "#ffd45a"], [0.48, "#b56a08"], [0.56, "#ffe48a"], [0.8, "#d98e12"], [1, "#6b3a02"]];

  // soft light, painted once per color
  var glows = {};
  function glow(color) {
    if (glows[color]) return glows[color];
    var c = make(64, 64), g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "#fff"); r.addColorStop(0.16, color); r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return (glows[color] = c);
  }
  function light(g, X, Y, r, color, a) { g.globalAlpha = a; g.drawImage(glow(color), X - r, Y - r, r * 2, r * 2); g.globalAlpha = 1; }

  // ---------- prize art (each one drawn in a box from -50 to 50) ----------
  function star(g, X, Y, r, f) { g.beginPath(); for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; g[i ? "lineTo" : "moveTo"](X + Math.cos(a) * q, Y + Math.sin(a) * q); } g.closePath(); g.fillStyle = f; g.fill(); }
  function coin(g, X, Y, r) {
    g.save(); g.translate(X, Y);
    dot(g, 0, r * 0.13, r, "#6b3a02"); dot(g, 0, 0, r, lin(g, -r, r, GOLD)); dot(g, 0, 0, r * 0.8, lin(g, -r, r, [["#c67d0c"], ["#ffd758"], ["#fff2b0"]]));
    star(g, 0, r * 0.03, r * 0.56, "#a65f04"); star(g, 0, -r * 0.03, r * 0.54, "#fffbe0"); g.restore();
  }
  function torch(g, n, len, root, body, t, lean, sway, tint) { // a Euphyllia head: long soft tentacles, each ending in a glowing ball
    var i, a, L, list = [], f = g.createRadialGradient(0, 0, len * 0.08, 0, 0, len * 1.02); f.addColorStop(0, root); f.addColorStop(0.55, body); f.addColorStop(1, tint || body);
    for (i = 0; i < n; i++) {
      var u = ((i + 0.5) / n - 0.5) * 2, bend = Math.sin(t + i * 0.8) * (sway == null ? 0.13 : sway) + (lean || 0);
      a = -Math.PI / 2 + u * 1.62; L = len * (0.74 + 0.26 * Math.abs(Math.sin(i * 2.3 + 0.7)));
      var ex = Math.cos(a) * L + bend * L * 0.75, ey = Math.sin(a) * L + u * u * len * 0.2;
      list.push([Math.cos(a * 0.55 - 0.45 * Math.PI / 2) * L * 0.42, -L * (0.62 - 0.24 * u * u), ex, ey]);
    }
    g.lineCap = "round";
    [[0.12, "rgba(0,8,20,.55)"], [0.085, f], [0.022, "rgba(255,255,255,.28)"]].forEach(function (p) { g.strokeStyle = p[1]; g.lineWidth = Math.max(0.8, len * p[0]); g.beginPath(); list.forEach(function (q, k) { g.moveTo(((k + 0.5) / n - 0.5) * len * 0.34, 0); g.quadraticCurveTo(q[0], q[1], q[2], q[3]); }); g.stroke(); });
    return list.map(function (q) { return [q[2], q[3]]; });
  }
  function euphyllia(g, t) {
    g.fillStyle = lin(g, 14, 50, [["#d9a4c4"], ["#7a3f78"], ["#22102e"]]); g.beginPath(); g.moveTo(-17, 16); g.quadraticCurveTo(-9, 30, -11, 49); g.lineTo(11, 49); g.quadraticCurveTo(9, 30, 17, 16); g.closePath(); g.fill();
    g.save(); g.translate(0, 20);
    [[15, 60, "#053d5a", "#0fb6a0"], [12, 49, "#07604f", "#22e3a0"], [8, 34, "#0b8a5e", "#8bffb8"]].forEach(function (r, k) {
      torch(g, r[0], r[1], r[2], r[3], t + k, 0, 0.05, "#eafff6").forEach(function (p) { var q = 4.6 - k * 0.3, f = g.createRadialGradient(p[0] - 1.4, p[1] - 1.6, 0.3, p[0], p[1], q); f.addColorStop(0, "#fff"); f.addColorStop(0.35, k === 1 ? "#ffc4fb" : "#fff08a"); f.addColorStop(1, k === 1 ? "#c42cff" : "#ff9a14"); dot(g, p[0], p[1], q, f); });
    });
    g.restore();
  }
  function polyp(g, X, Y, r, skirt, face, eye) {
    g.save(); g.translate(X, Y); g.strokeStyle = skirt; g.lineCap = "round"; g.lineWidth = r * 0.17;
    for (var i = 0; i < 22; i++) { var a = i / 22 * TAU, q = i % 2 ? 1.12 : 0.98; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6); g.lineTo(Math.cos(a) * r * q, Math.sin(a) * r * q); g.stroke(); }
    var f = g.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 0.72); f.addColorStop(0, eye); f.addColorStop(0.42, face); f.addColorStop(1, "#1b0530");
    dot(g, 0, 0, r * 0.72, f); g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = r * 0.06; g.beginPath(); g.arc(0, 0, r * 0.52, 0, TAU); g.stroke();
    g.fillStyle = "#160322"; g.beginPath(); g.ellipse(0, 0, r * 0.2, r * 0.07, 0.4, 0, TAU); g.fill(); g.restore();
  }
  var ICON = {
    points: function (g) { coin(g, -22, 20, 21); coin(g, 22, 20, 21); coin(g, 0, -10, 28); },
    percent: function (g) {
      g.save(); g.rotate(-0.16); g.beginPath(); g.moveTo(-46, -28); g.lineTo(46, -28); g.lineTo(46, -9); g.arc(46, 0, 9, -Math.PI / 2, Math.PI / 2, true); g.lineTo(46, 28); g.lineTo(-46, 28); g.lineTo(-46, 9); g.arc(-46, 0, 9, Math.PI / 2, -Math.PI / 2, true); g.closePath();
      g.save(); g.translate(0, 4); g.fillStyle = "rgba(0,0,0,.45)"; g.fill(); g.restore(); g.fillStyle = lin(g, -28, 28, GOLD); g.fill();
      g.strokeStyle = "#fff8d6"; g.lineWidth = 2; g.stroke(); g.setLineDash([4, 4]); g.strokeStyle = "#7a3b00"; g.beginPath(); g.moveTo(-27, -24); g.lineTo(-27, 24); g.moveTo(27, -24); g.lineTo(27, 24); g.stroke(); g.setLineDash([]);
      g.fillStyle = "#8e0458"; g.font = "42px " + FONT; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("%", 0, 3); g.restore();
    },
    frag: function (g) {
      g.fillStyle = "rgba(0,0,0,.4)"; g.beginPath(); g.ellipse(0, 40, 36, 8, 0, 0, TAU); g.fill();
      g.fillStyle = lin(g, 22, 48, [["#f4eadb"], ["#a08f86"], ["#4b3f48"]]); g.beginPath(); g.ellipse(0, 26, 38, 11, 0, 0, TAU); g.fill(); g.fillRect(-9, 30, 18, 18);
      polyp(g, -24, 6, 19, "#ffb52e", "#ff3d6e", "#fff36b"); polyp(g, 24, 7, 19, "#ff62d0", "#2ad4ff", "#f4ff7a"); polyp(g, 0, -17, 23, "#b9ff3c", "#ff7a1a", "#7dffe0"); polyp(g, 1, 18, 14, "#4dffd2", "#a54bff", "#ffe14d");
    },
    again: function (g) {
      [["rgba(0,0,0,.45)", 4], [null, 0]].forEach(function (p) {
        g.save(); g.translate(0, p[1]); g.strokeStyle = g.fillStyle = p[0] || lin(g, -44, 44, [["#ffffff"], ["#bdb6ff"], ["#6b5cff"]]); g.lineWidth = 12;
        for (var i = 0; i < 2; i++) { g.save(); g.rotate(i * Math.PI + 0.25); g.beginPath(); g.arc(0, 0, 30, -2.75, -0.55); g.stroke(); g.translate(Math.cos(-0.42) * 30, Math.sin(-0.42) * 30); g.rotate(1.2); g.beginPath(); g.moveTo(-1, -17); g.lineTo(19, 0); g.lineTo(-1, 17); g.closePath(); g.fill(); g.restore(); }
        g.restore();
      });
    },
    credit: function (g) { // a pearl in a glowing clam
      function shell(y, s, c1, c2) { g.save(); g.translate(0, y); g.scale(1, s); g.beginPath(); g.moveTo(-46, 0); for (var i = 0; i < 6; i++) { var a = Math.PI + (i + 0.5) * Math.PI / 6, b = Math.PI + (i + 1) * Math.PI / 6; g.quadraticCurveTo(Math.cos(a) * 56, Math.sin(a) * 54, Math.cos(b) * 46, Math.sin(b) * 44); } g.quadraticCurveTo(0, 14, -46, 0); g.fillStyle = lin(g, -48, 8, [[c1], [c2]]); g.fill(); g.strokeStyle = "rgba(255,255,255,.4)"; g.lineWidth = 2; for (i = 1; i < 6; i++) { var q = Math.PI + i * Math.PI / 6; g.beginPath(); g.moveTo(0, 2); g.lineTo(Math.cos(q) * 43, Math.sin(q) * 41); g.stroke(); } g.restore(); }
      shell(6, 1, "#2be0ff", "#5a21c9"); shell(12, -0.72, "#1a8fd0", "#3a1590");
      g.fillStyle = "#1c0638"; g.beginPath(); g.ellipse(0, 9, 39, 9, 0, 0, TAU); g.fill();
      var p = g.createRadialGradient(-7, -10, 2, 0, -1, 23); p.addColorStop(0, "#fff"); p.addColorStop(0.5, "#ffe9f6"); p.addColorStop(0.85, "#d9b6ff"); p.addColorStop(1, "#8bdcff"); dot(g, 0, -1, 21, p);
      g.fillStyle = "#8a2c00"; g.font = "22px " + FONT; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("$5", 0, 1);
    },
    grand: function (g) { euphyllia(g, 0.6); }
  };
  function icon(g, key, X, Y, size) { g.save(); g.translate(X, Y); g.scale(size / 100, size / 100); ICON[key](g); g.restore(); }

  // ---------- the wheel ----------
  function words(g, t, X, Y, max, px, fill, ink) {
    g.font = px + "px " + FONT; var w = g.measureText(t).width; if (w > max) { px *= max / w; g.font = px + "px " + FONT; }
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = px * 0.17; g.strokeStyle = ink; g.strokeText(t, X, Y + px * 0.05); g.fillStyle = fill; g.fillText(t, X, Y);
  }
  function paintWheel() {
    var z = R * 2.04 * D; art = make(z, z); var g = art.getContext("2d"); g.translate(z / 2, z / 2); g.scale(D, D);
    S.slices.forEach(function (s) {
      var L = LOOK[s.key], a0 = s.from / 360 * TAU - Math.PI / 2, a1 = a0 + s.size / 360 * TAU;
      function wedge() { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, a0, a1); g.closePath(); }
      var f = g.createRadialGradient(0, 0, R * 0.12, 0, 0, R); f.addColorStop(0, L.a); f.addColorStop(0.36, L.b); f.addColorStop(0.7, L.m); f.addColorStop(1, L.c);
      wedge(); g.fillStyle = f; g.fill(); g.save(); wedge(); g.clip();
      // light rippling through water
      g.globalCompositeOperation = "soft-light"; g.strokeStyle = "rgba(255,255,255,.42)"; g.lineWidth = R * 0.012;
      for (var k = 0; k < 9; k++) { g.beginPath(); for (var q = 0; q <= 14; q++) { var an = a0 + (a1 - a0) * q / 14, rr = R * (0.3 + k * 0.08) + Math.sin(q * 1.3 + k * 2.1) * R * 0.025; g[q ? "lineTo" : "moveTo"](Math.cos(an) * rr, Math.sin(an) * rr); } g.stroke(); }
      g.globalCompositeOperation = "source-over";
      [a0, a1].forEach(function (e, i) { var m = e + (i ? -1 : 1) * Math.min(0.1, (a1 - a0) / 3), l = g.createLinearGradient(Math.cos(e) * R * 0.7, Math.sin(e) * R * 0.7, Math.cos(m) * R * 0.7, Math.sin(m) * R * 0.7); l.addColorStop(0, "rgba(0,0,10,.3)"); l.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = l; g.fillRect(-R, -R, 2 * R, 2 * R); });
      g.restore();
    });
    S.slices.forEach(function (s) { // gold bars between slices
      g.save(); g.rotate(s.from / 360 * TAU); var l = g.createLinearGradient(-R * 0.012, 0, R * 0.012, 0); l.addColorStop(0, "#7a4300"); l.addColorStop(0.45, "#fff2b8"); l.addColorStop(1, "#a8650a"); g.fillStyle = l; g.fillRect(-R * 0.0095, -R, R * 0.019, R); g.restore();
    });
    S.slices.forEach(function (s) {
      var L = LOOK[s.key], arc = s.size / 360 * TAU; g.save(); g.rotate((s.from + s.size / 2) / 360 * TAU);
      if (s.key === "grand") {
        g.save(); g.translate(0, -R * 0.745); g.rotate(-Math.PI / 2); words(g, L.big, 0, 0, R * 0.37, Math.min(R * 0.1, arc * R * 0.56), "#5a0a86", "#fff3b8"); g.restore();
        var r = R * 0.105, y = -R * 0.42; g.shadowColor = "#ffd84a"; g.shadowBlur = R * 0.09 * D; dot(g, 0, y, r, "#ffd84a"); g.shadowBlur = 0;
        g.save(); g.translate(0, y); dot(g, 0, 0, r, lin(g, -r, r, GOLD)); var b = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.86); b.addColorStop(0, "#5a1aa8"); b.addColorStop(1, "#12022e"); dot(g, 0, 0, r * 0.86, b); g.restore(); icon(g, "grand", 0, y + r * 0.1, r * 1.32);
      } else {
        var wide = 2 * Math.sin(Math.min(arc, 0.9) / 2) * R; g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = R * 0.014 * D;
        words(g, L.big, 0, -R * 0.855, wide * 0.66, R * 0.15, "#ffffff", L.a); words(g, L.small, 0, -R * 0.735, wide * 0.6, R * 0.078, "#fff3c4", L.a);
        icon(g, s.key, 0, -R * 0.555, Math.min(R * 0.27, wide * 0.46)); g.shadowBlur = 0;
      }
      g.restore();
    });
    // fixed parts: the gold rim and the shine on the glass
    z = R * 2.5 * D; rim = make(z, z); g = rim.getContext("2d"); g.translate(z / 2, z / 2); g.scale(D, D);
    function ring(r, w, f) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.strokeStyle = f; g.lineWidth = w; g.stroke(); }
    ring(R * 1.075, R * 0.19, "#2a1300"); ring(R * 1.075, R * 0.17, lin(g, -R * 1.16, R * 1.16, GOLD)); ring(R * 1.075, R * 0.105, lin(g, -R * 1.1, R * 1.1, [["#1a0208"], ["#6d0713"], ["#1c0209"]]));
    ring(R * 1.128, R * 0.012, "rgba(255,250,214,.9)"); ring(R * 1.02, R * 0.012, "rgba(255,240,170,.85)");
    var sh = g.createRadialGradient(0, 0, R * 0.86, 0, 0, R); sh.addColorStop(0, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.34)"); dot(g, 0, 0, R * 0.995, sh);
    g.save(); g.beginPath(); g.arc(0, 0, R * 0.985, 0, TAU); g.clip(); g.beginPath(); g.ellipse(-R * 0.1, -R * 0.78, R * 1.05, R * 0.72, -0.18, 0, TAU); g.fillStyle = lin(g, -R, 0, [["rgba(255,255,255,.11)"], ["rgba(255,255,255,0)"]]); g.fill(); g.restore();
    // hub collar (the button itself sits on top)
    g.shadowColor = "rgba(0,0,0,.8)"; g.shadowBlur = R * 0.1 * D; dot(g, 0, 0, R * 0.3, "#2a1300"); g.shadowBlur = 0; dot(g, 0, 0, R * 0.29, lin(g, -R * 0.29, R * 0.29, GOLD)); dot(g, 0, 0, R * 0.25, "#1a0208");
    for (var i = 0; i < 16; i++) { var a = i / 16 * TAU; dot(g, Math.cos(a) * R * 0.27, Math.sin(a) * R * 0.27, R * 0.011, "#fffbe0"); }
  }
  function paintPin(g) {
    g.save(); g.translate(cx, cy - R * 1.13); g.rotate(pin); var u = R / 100;
    g.shadowColor = "rgba(0,0,0,.7)"; g.shadowBlur = 14 * D; g.shadowOffsetY = 4 * D; g.beginPath(); g.moveTo(0, 25 * u); g.bezierCurveTo(-5 * u, 12 * u, -16 * u, 6 * u, -14 * u, -7 * u); g.bezierCurveTo(-13 * u, -15 * u, -6 * u, -16 * u, -7 * u, -25 * u); g.bezierCurveTo(-1 * u, -22 * u, 0, -20 * u, 1 * u, -17 * u); g.bezierCurveTo(3 * u, -21 * u, 4 * u, -23 * u, 8 * u, -24 * u); g.bezierCurveTo(6 * u, -16 * u, 14 * u, -14 * u, 14 * u, -5 * u); g.bezierCurveTo(14 * u, 6 * u, 5 * u, 12 * u, 0, 25 * u); g.closePath();
    g.fillStyle = lin(g, -25 * u, 25 * u, GOLD); g.fill(); g.shadowColor = "transparent"; g.lineWidth = 1.2 * u; g.strokeStyle = "#fff8d6"; g.stroke();
    var r = g.createRadialGradient(-2 * u, -6 * u, u, 0, -3 * u, 8 * u); r.addColorStop(0, "#fff"); r.addColorStop(0.25, "#ff6b4a"); r.addColorStop(1, "#8f0014"); dot(g, 0, -3 * u, 7.6 * u, r); g.restore();
  }

  // ---------- the reef ----------
  var TIPS = [["#0b8f6d", "#ffd84a"], ["#7a1fd0", "#5dffb0"], ["#0a7fb8", "#ff8df0"], ["#1c9e3a", "#b8ff5c"], ["#a01760", "#ffb04a"], ["#2a49d8", "#7df6ff"]];
  function paintReef() {
    seed = 7; back = make(W * D, H * D); var g = back.getContext("2d"); g.scale(D, D);
    g.fillStyle = lin(g, 0, H, [[0, "#000000"], [0.14, "#020617"], [0.42, "#04145a"], [0.72, "#07104a"], [1, "#000000"]]); g.fillRect(0, 0, W, H);
    var h = g.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 2.6); h.addColorStop(0, "rgba(58,92,255,.75)"); h.addColorStop(0.35, "rgba(72,34,214,.38)"); h.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = h; g.fillRect(0, 0, W, H);
    var base = H - 64, i, k, y;
    // far rocks, near rocks
    [["#0a0e3c", 150, 0.007], ["#070724", 92, 0.012], ["#030310", 48, 0.019]].forEach(function (l, n) { g.beginPath(); g.moveTo(0, H); for (i = 0; i <= W + 8; i += 8) { var e = Math.min(1, Math.abs(i - cx) / (W * 0.5)); y = base + 34 - l[1] * (0.35 + 0.95 * e * e) - Math.sin(i * l[2] + n * 2) * 16 - Math.sin(i * l[2] * 2.7 + n) * 8; g.lineTo(i, y); } g.lineTo(W, H); g.closePath(); g.fillStyle = l[0]; g.fill(); });
    // branching corals (still), glowing at the tips
    function branch(X, Y, a, L, w, d, col, tip) { var X2 = X + Math.cos(a) * L, Y2 = Y + Math.sin(a) * L; g.strokeStyle = col; g.lineWidth = w; g.lineCap = "round"; g.beginPath(); g.moveTo(X, Y); g.lineTo(X2, Y2); g.stroke(); if (!d) { g.globalCompositeOperation = "lighter"; light(g, X2, Y2, w * 2.6, tip, 0.85); g.globalCompositeOperation = "source-over"; return; } var n = 2 + (sr() > 0.6 ? 1 : 0); for (var j = 0; j < n; j++) branch(X2, Y2, a + (j - (n - 1) / 2) * 0.62 + (sr() - 0.5) * 0.3, L * (0.66 + sr() * 0.2), w * 0.74, d - 1, col, tip); }
    var u = Math.max(0.62, Math.min(1, W / 1000));
    [[0.055, "#5a1fb0", "#c58bff"], [0.945, "#0f6fa8", "#6ff0ff"], [0.2, "#a0245c", "#ff9ac8"], [0.8, "#2f7d2c", "#c8ff70"]].forEach(function (b, n) { if (W < 700 && n > 1) return; branch(W * b[0], base - (n < 2 ? 40 : 6) * u, -Math.PI / 2 + (b[0] < 0.5 ? 0.12 : -0.12), 44 * u, 11 * u, 4, b[1], b[2]); });
    // zoanthid gardens along the bottom
    var Z = [["#b9ff3c", "#ff7a1a", "#7dffe0"], ["#ff62d0", "#2ad4ff", "#f4ff7a"], ["#ffb52e", "#ff3d6e", "#fff36b"], ["#4dffd2", "#a54bff", "#ffe14d"]];
    var many = Math.round(W / 17); for (i = 0; i < many; i++) { var px = (i + 0.5) / many * W + (sr() - 0.5) * 14, row = i % 3; polyp(g, px, H - 14 - row * 12 - sr() * 8, 8 + sr() * 5, Z[(i * 7 + (i >> 2)) % 4][0], Z[(i * 7 + (i >> 2)) % 4][1], Z[(i * 7 + (i >> 2)) % 4][2]); }
    g.fillStyle = lin(g, H - 70, H, [[0, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.92)"]]); g.fillRect(0, H - 70, W, 70);
    colonies = []; var spots = W < 700 ? [[0.07, 74, 62], [0.28, 40, 40], [0.74, 42, 42], [0.94, 80, 64]] : [[0.1, 66, 88], [0.245, 44, 72], [0.36, 28, 46], [0.64, 28, 46], [0.76, 46, 74], [0.9, 70, 92]];
    spots.forEach(function (s, n) { colonies.push({ x: W * s[0], y: H - s[1], len: s[2], c: TIPS[n % 6], ph: n * 1.7 }); });
    dust = []; for (k = 0; k < (W < 700 ? 26 : 54); k++) dust.push({ x: rnd(0, W), y: rnd(0, H), r: rnd(1, 3.4), v: rnd(6, 22), p: rnd(0, 6), c: Math.random() < 0.3 ? "#ff8a3a" : "#7fd0ff" });
  }
  function colony(c, t) {
    x.save(); x.translate(c.x, c.y); [[15, 1], [12, 0.8], [8, 0.55]].forEach(function (q, k) {
      var tips = torch(x, q[0], c.len * q[1], "#03122e", c.c[0], t * 0.9 + c.ph + k, Math.sin(t * 0.5 + c.ph) * 0.1);
      x.globalCompositeOperation = "lighter"; tips.forEach(function (p) { light(x, p[0], p[1], c.len * 0.24, c.c[1], 0.8); }); x.globalCompositeOperation = "source-over"; tips.forEach(function (p) { dot(x, p[0], p[1], c.len * 0.058, c.c[1]); dot(x, p[0] - c.len * 0.014, p[1] - c.len * 0.018, c.len * 0.022, "#fff"); }); x.globalCompositeOperation = "source-over";
    }); x.restore();
  }

  // ---------- every frame ----------
  var last = 0;
  function frame(ms) {
    if (seen) { var t = ms / 1000, dt = Math.min(0.05, t - last); last = t; paint(t, dt); }
    if (!calm || spinning) requestAnimationFrame(frame);
  }
  function paint(t, dt) {
    x.setTransform(D, 0, 0, D, 0, 0); x.drawImage(back, 0, 0, W, H); var i, since = winner ? t - winAt : 0;
    x.globalCompositeOperation = "lighter"; // sunbeams
    for (i = 0; i < 6; i++) { var bx = W * (0.08 + i * 0.17) + Math.sin(t * 0.25 + i) * 30, l = x.createLinearGradient(0, 0, 0, H * 0.8), al = 0.07 + 0.05 * Math.sin(t * 0.6 + i * 1.9); l.addColorStop(0, "rgba(90,150,255," + al + ")"); l.addColorStop(1, "rgba(40,80,255,0)"); x.fillStyle = l; x.beginPath(); x.moveTo(bx - 14, 0); x.lineTo(bx + 26, 0); x.lineTo(bx + 120 - i * 40, H * 0.8); x.lineTo(bx - 80 - i * 40, H * 0.8); x.closePath(); x.fill(); }
    if (winner && !calm) { // rays behind the wheel after a win
      x.save(); x.translate(cx, cy); x.rotate(t * 0.22); var ray = x.createRadialGradient(0, 0, R, 0, 0, R * 2.3), str = Math.min(1, since * 1.6); ray.addColorStop(0, "rgba(255,200,70," + 0.62 * str + ")"); ray.addColorStop(1, "rgba(255,90,0,0)"); x.fillStyle = ray;
      for (i = 0; i < 18; i++) { x.rotate(TAU / 18); x.beginPath(); x.moveTo(0, 0); x.lineTo(-R * 0.2, -R * 2.3); x.lineTo(R * 0.2, -R * 2.3); x.closePath(); x.fill(); } x.restore();
    }
    dust.forEach(function (d) { d.y -= d.v * dt; if (d.y < -8) { d.y = H + 8; d.x = rnd(0, W); } light(x, d.x + Math.sin(t + d.p) * 9, d.y, d.r * 3, d.c, 0.5 + 0.3 * Math.sin(t * 2 + d.p)); });
    light(x, cx, cy, R * 1.72, spinning ? "#ff5a1f" : "#4a62ff", 0.34 + 0.05 * Math.sin(t * 2)); x.globalCompositeOperation = "source-over";
    x.save(); x.translate(cx, cy); x.rotate(at / 360 * TAU); x.drawImage(art, -R * 1.02, -R * 1.02, R * 2.04, R * 2.04);
    if (winner) { // the winning slice stays lit
      var a0 = winner.from / 360 * TAU - Math.PI / 2, a1 = a0 + winner.size / 360 * TAU; x.fillStyle = "rgba(2,2,20," + Math.min(0.62, since * 1.4) + ")"; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R, a1, a0 + TAU); x.closePath(); x.fill();
      x.globalCompositeOperation = "lighter"; x.fillStyle = "rgba(255,240,190," + (0.12 + 0.12 * Math.sin(t * 9)) + ")"; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R, a0, a1); x.closePath(); x.fill(); x.globalCompositeOperation = "source-over";
    }
    x.restore(); x.drawImage(rim, cx - R * 1.25, cy - R * 1.25, R * 2.5, R * 2.5);
    for (i = 0; i < 30; i++) { // chasing bulbs
      var a = i / 30 * TAU - Math.PI / 2, on = winner ? (Math.floor(t * 6) + i) % 2 === 0 : spinning ? (i - Math.floor(t * 24) % 30 + 60) % 5 < 2 : (i - Math.floor(t * 5) % 30 + 60) % 3 === 0; if (calm) on = true;
      var X = cx + Math.cos(a) * R * 1.075, Y = cy + Math.sin(a) * R * 1.075; dot(x, X, Y, R * 0.027, on ? "#fff9dc" : "#a8621a"); if (on) { x.globalCompositeOperation = "lighter"; light(x, X, Y, R * 0.1, "#ffb63d", 0.95); x.globalCompositeOperation = "source-over"; }
    }
    pin *= Math.pow(0.0008, dt); paintPin(x); colonies.forEach(function (c) { colony(c, calm ? 0 : t); });
    x.globalCompositeOperation = "lighter"; // embers and bubbles from a win
    bits = bits.filter(function (b) { b.life -= dt; b.vy += b.g * dt; b.vx *= 0.985; b.x += b.vx * dt; b.y += b.vy * dt; if (b.life <= 0) return false; light(x, b.x, b.y, b.r * (0.6 + 0.4 * Math.sin(b.life * 18)), b.c, Math.min(1, b.life)); return true; }); x.globalCompositeOperation = "source-over";
  }
  function burst(n, grand) { if (calm) return; var c = grand ? ["#ffd84a", "#ff8df0", "#5dffb0", "#fff"] : ["#ffd84a", "#ff6a1a", "#ff2d55", "#7fd0ff"]; for (var i = 0; i < n; i++) { var a = rnd(0, TAU), v = rnd(120, 640); bits.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160, g: 420, r: rnd(5, 15), life: rnd(1, 2.8), c: c[i % 4] }); } }

  // ---------- size ----------
  function fit() {
    var w = stage.clientWidth, top = $("hfw-top").offsetHeight, phone = w < 700;
    R = Math.min(w * 0.405, 262); W = w; cx = w / 2; cy = top + R * 1.4 + 4; H = Math.round(cy + R * 1.16 + (phone ? 118 : 104)); D = Math.min(2, window.devicePixelRatio || 1);
    stage.style.height = H + "px"; cv.width = W * D; cv.height = H * D; go.style.left = cx + "px"; go.style.top = cy + "px"; go.style.width = go.style.height = R * 0.47 + "px"; go.style.fontSize = R * 0.118 + "px";
    paintReef(); paintWheel(); if (calm) paint(1, 0);
  }

  // ---------- sound ----------
  function wake() { try { var A = window.AudioContext || window.webkitAudioContext; if (A) { ac = ac || new A(); ac.resume(); } } catch (e) {} }
  function tone(f, when, len, vol, type, to) { if (!ac) return; var o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + when; o.type = type || "triangle"; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + 0.008); v.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(v); v.connect(ac.destination); o.start(t); o.stop(t + len + 0.03); }
  function click(v) { tone(1900, 0, 0.035, v, "square", 700); tone(320, 0, 0.05, v * 1.2, "triangle", 160); }
  function fanfare(grand) { [[392, 0], [523, 0.14], [659, 0.28], [784, 0.42], [1047, 0.6]].forEach(function (n, i) { var L = i === 4 ? 1.5 : 0.24; tone(n[0], n[1], L, 0.2, "sawtooth"); tone(n[0] * 1.005, n[1], L, 0.14, "square"); tone(n[0] / 2, n[1], L, 0.2); }); for (var i = 0; i < (grand ? 26 : 12); i++) tone(1400 + Math.random() * 2200, 0.7 + i * 0.07, 0.5, 0.05, "sine"); if (grand) [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 2.1 + i * 0.05, 2, 0.14, "sawtooth"); }); }

  // ---------- spinning ----------
  function segAt(a) { var d = ((-a % 360) + 360) % 360; for (var i = 0; i < S.slices.length; i++) if (d >= S.slices[i].from && d < S.slices[i].from + S.slices[i].size) return i; return S.slices.length - 1; }
  function spinTo(key, done) {
    var all = S.slices.filter(function (s) { return s.key === key; }), s = all[Math.floor(Math.random() * all.length)] || S.slices[0];
    var stop = s.from + s.size * rnd(0.14, 0.86), from = at, end = at + (calm ? 0 : 360 * 8) + ((((-stop - at) % 360) + 360) % 360), t0 = null, dur = calm ? 500 : 7800, peg = Math.floor(at / 12), idle = Date.now();
    winner = null; spinning = true; go.classList.add("on"); if (calm) requestAnimationFrame(frame); tone(90, 0, 0.9, 0.25, "sawtooth", 340);
    (function step(ms) {
      if (ms == null) return requestAnimationFrame(step); if (t0 === null) t0 = ms; var k = Math.min(1, (ms - t0) / dur), e = 1 - Math.pow(1 - k, 4.2); at = from + (end - from) * e;
      var n = Math.floor(at / 12); if (n !== peg) { peg = n; pin = -0.34; if (Date.now() - idle > 34) { idle = Date.now(); click(0.09 + 0.1 * k); } }
      if (k < 1) return requestAnimationFrame(step); at = ((end % 360) + 360) % 360; winner = s; winAt = ms / 1000; spinning = false; go.classList.remove("on"); done(); if (calm) paint(ms / 1000 + 1, 0);
    })(null);
  }
  function el(t, c, txt) { var e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; }
  function link(href, text, two) { var a = el("a", two ? "two" : "", text); a.href = href; return a; }
  function reveal(r, title) {
    card.textContent = ""; card.className = r.prize === "grand" ? "grand" : ""; var pic = el("canvas", "pic"), q = 190, g; pic.width = pic.height = q * 2; pic.setAttribute("aria-hidden", "true"); g = pic.getContext("2d"); g.scale(2, 2); g.shadowColor = LOOK[r.prize].c; g.shadowBlur = 34; icon(g, r.prize, q / 2, q / 2, q * 0.72);
    card.appendChild(pic); card.appendChild(el("h2", "", title || (r.prize === "grand" ? "Grand prize!" : "You won"))); card.appendChild(el("strong", "", r.prize === "grand" ? "Euphyllia" : LOOK[r.prize].win.replace(/^a /, ""))); card.appendChild(el("p", "", r.text));
    var b = el("div", "btns"); if (r.code) { card.appendChild(el("div", "code", r.code)); var c = el("button", "", "Copy my code"); c.type = "button"; c.onclick = function () { if (navigator.clipboard) navigator.clipboard.writeText(r.code).then(function () { c.textContent = "Copied"; }, function () {}); }; b.appendChild(c); }
    if (S.demo) { var m = el("button", r.code ? "two" : "", "Practice again"); m.type = "button"; m.onclick = function () { card.hidden = true; stage.classList.remove("won"); winner = null; busy = false; go.disabled = false; go.focus({ preventScroll: true }); if (calm) paint(1, 0); }; b.appendChild(m); }
    else { b.appendChild(link("/", "Back to the shop", Boolean(r.code))); if (!r.code) b.appendChild(link("/apps/hellfire-auctions/my-rewards", "See my rewards", true)); }
    stage.classList.add("won"); card.style.top = cy + "px"; card.appendChild(b); card.hidden = false; var over = card.offsetHeight / 2 + 14; card.style.top = Math.max(over, Math.min(cy, H - over)) + "px"; card.focus({ preventScroll: true });
  }
  function tell(m, sub) { say.textContent = ""; if (m) say.appendChild(el("b", "", m)); if (sub) say.appendChild(el("span", "", sub)); say.className = m || sub ? "show" : ""; }
  function fail(m) { tell("", m); busy = false; go.disabled = false; }
  function land(r) {
    spinTo(r.prize, function () {
      if (r.prize === "again") { busy = false; go.disabled = false; tone(660, 0, 0.18, 0.2); tone(880, 0.16, 0.4, 0.2); burst(40); tell("Spin again!", "You landed on a free spin. Hit the button."); go.focus({ preventScroll: true }); return; }
      fanfare(r.prize === "grand"); burst(r.prize === "grand" ? 260 : 120, r.prize === "grand"); if (r.prize === "grand") { setTimeout(burst, 700, 160, true); setTimeout(burst, 1500, 160, true); }
      setTimeout(reveal, calm ? 0 : 1500, r.result);
    });
  }
  go.addEventListener("click", function () {
    if (busy) return; busy = true; go.disabled = true; tell(""); wake();
    if (S.demo) { var k = S.slices[segAt(-Math.random() * 360)].key; return land({ prize: k, result: { prize: k, text: "Practice only. A real winner sees how their prize gets to them right here.", code: k === "percent" ? "REEF10-SAMPLE" : null } }); }
    fetch(location.pathname, { method: "POST", credentials: "same-origin", headers: { Accept: "application/json" }, body: new URLSearchParams({ c: code }) })
      .then(function (r) { return r.json(); }).then(function (r) { if (r && r.ok) land(r); else fail((r && r.error) || "The wheel got stuck. Please try again."); })
      .catch(function () { fail("We couldn't reach the store. Your spin is safe, please try again."); });
  });

  fit(); requestAnimationFrame(frame);
  if (document.fonts && document.fonts.load) document.fonts.load('40px "Bowlby One"').then(function () { fit(); }, function () {});
  var wide = stage.clientWidth, wait; window.addEventListener("resize", function () { clearTimeout(wait); wait = setTimeout(function () { if (stage.clientWidth !== wide) { wide = stage.clientWidth; fit(); } }, 150); });
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; }).observe(stage);
  if (S.result) { var w = S.slices.filter(function (s) { return s.key === S.result.prize; })[0]; if (w) { at = -(w.from + w.size / 2); winner = w; winAt = 0; } go.disabled = true; if (calm) paint(1, 0); reveal(S.result, "Your prize"); }
  else if (!S.found && !S.demo) {
    // Straight from the thank-you page the order can take a few seconds to arrive.
    var h = $("hfw-h"), p = $("hfw-p"), n = 0; go.disabled = true; h.textContent = "Getting your wheel ready"; p.textContent = "This takes a few seconds.";
    var ask = function () { fetch(location.pathname + "?json=1&c=" + encodeURIComponent(code), { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (r) { if (r.found) return location.reload(); again(); }).catch(again); };
    var again = function () { if (++n < 15) return setTimeout(ask, 3000); h.textContent = "No spin found"; p.textContent = "Spins are for a customer's first paid order. If that's you, check your email: we send your spin link there as soon as your payment goes through."; fit(); };
    if (code) ask(); else { n = 99; again(); }
  }
})();
