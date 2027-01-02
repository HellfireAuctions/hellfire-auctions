// Draws the wheel and the duck race on a canvas. One self-contained function (no outside names), because the store page
// carries it as text and the admin page runs it directly. Everything is worked out from the clock and one shared number
// (the seed), so everybody watching sees the same spin or the same race at the same moment, even someone who joins late.
export function drawPlayer(canvas, first = {}) {
  const TAU = Math.PI * 2, INK = "#1c1630";
  const HUES = ["#ff7a68", "#ffc94d", "#57cfa0", "#63aeff", "#b39bff", "#ff9ecb", "#4fd3d8", "#ff9f4f"];
  const ctx = canvas.getContext("2d");
  const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let o = { game: "WHEEL", names: [], me: -1, order: null, winners: 1, seed: 1, startsAt: 0, timing: null, clock: () => Date.now(), words: {}, onPhase: null };
  let W = 0, H = 0, dpr = 1, raf = 0, dead = false, told = "", face = null, sound = null, kick = 0, lastSlice = -1, heard = new Set(), sprites = {}, racers = null, shown = true;
  const font = (px, weight = 800) => `${weight} ${px}px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif`;
  const word = (k, en) => o.words[k] || en;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const box = (x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
  const fit = (c, text, width) => { let t = text; if (c.measureText(t).width <= width) return t; while (t.length > 1 && c.measureText(t + "…").width > width) t = [...t].slice(0, -1).join(""); return t.trim() + "…"; };

  // ---------- sound (off until somebody turns it on) ----------
  function beep(freq, ms, level = 0.05, type = "triangle", to = freq) {
    if (!sound) return;
    const t = sound.currentTime, a = sound.createOscillator(), g = sound.createGain();
    a.type = type; a.frequency.setValueAtTime(freq, t); a.frequency.exponentialRampToValueAtTime(to, t + ms / 1000);
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    a.connect(g).connect(sound.destination); a.start(t); a.stop(t + ms / 1000);
  }
  const once = (key, fn) => { if (!heard.has(key)) { heard.add(key); fn(); } }; // each sound plays one time in a game
  const cheer = () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 260, 0.07), i * 110));

  // ---------- the wheel ----------
  // Every name gets the same slice. A prize wheel passes `sizes` instead, so each slice is as wide as its real chance.
  function cuts(list) {
    if (!o.sizes) { const step = TAU / Math.max(1, list.length); return { from: (i) => i * step, size: () => step, at: (a) => Math.floor(a / step) % list.length }; }
    const all = list.reduce((n, i) => n + o.sizes[i], 0) || 1, edges = [0];
    for (const i of list) edges.push(edges[edges.length - 1] + (o.sizes[i] / all) * TAU);
    return { from: (i) => edges[i], size: (i) => edges[i + 1] - edges[i], at: (a) => { const k = edges.findIndex((e) => e > a); return k < 1 ? list.length - 1 : k - 1; } };
  }
  function wheelFace(list, size) {
    const key = list.length + "|" + size + "|" + (list[0] ?? "") + "|" + (list[list.length - 1] ?? "") + "|" + o.names.length;
    if (face?.key === key) return face.c;
    const c = document.createElement("canvas"), g = c.getContext("2d"), R = size / 2, n = Math.max(1, list.length), cut = cuts(list);
    c.width = c.height = Math.ceil(size * dpr); g.scale(dpr, dpr); g.translate(R, R);
    for (let i = 0; i < n; i++) {
      const color = HUES[o.hues ? o.hues[list[i]] % HUES.length : n % HUES.length === 1 && n > 1 && i === n - 1 ? 3 : i % HUES.length], a = cut.from(i), b = list.length ? a + cut.size(i) : TAU;
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R - 9, a, b + (n > 1 && i < n - 1 ? 0.002 : 0)); g.closePath();
      g.fillStyle = color; g.fill();
      if (n > 1 && n <= 180) { g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = n > 60 ? 0.6 : 2; g.stroke(); }
    }
    if (o.sizes || TAU / n * R * 0.62 >= 6.5) {
      g.fillStyle = INK; g.textAlign = "right"; g.textBaseline = "middle";
      for (let i = 0; i < list.length; i++) {
        const px = clamp(Math.min(R * 0.13, cut.size(i) * R * 0.62), 0, 30);
        if (px < 6.5) continue;
        const text = o.names[list[i]], room = R * 0.68;
        g.font = font(px, 700); const wide = g.measureText(text).width; if (wide > room) g.font = font(Math.max(px * 0.62, (px * room) / wide), 700);
        g.save(); g.rotate(cut.from(i) + cut.size(i) / 2);
        g.fillText(fit(g, text, room + 1), R - 9 - Math.max(8, px * 0.55), 0); g.restore();
      }
    }
    const shade = g.createRadialGradient(0, 0, R * 0.2, 0, 0, R - 9);
    shade.addColorStop(0, "rgba(255,255,255,.22)"); shade.addColorStop(0.6, "rgba(255,255,255,0)"); shade.addColorStop(1, "rgba(28,22,48,.16)");
    g.fillStyle = shade; g.beginPath(); g.arc(0, 0, R - 9, 0, TAU); g.fill();
    g.lineWidth = 9; g.strokeStyle = INK; g.beginPath(); g.arc(0, 0, R - 5, 0, TAU); g.stroke();
    const pins = 24;
    for (let i = 0; i < pins; i++) { g.fillStyle = "#ffe9b0"; g.beginPath(); g.arc(Math.cos((i / pins) * TAU) * (R - 5), Math.sin((i / pins) * TAU) * (R - 5), 2.4, 0, TAU); g.fill(); }
    face = { key, c };
    return c;
  }
  const spinTo = (round, list, winner) => { // where the wheel stops: somewhere inside the winner's own slice
    const r = rng(o.seed + round * 7919), cut = cuts(list), i = list.indexOf(winner);
    return { turn: TAU * (6 + Math.floor(r() * 3)) - cut.from(i) - (0.12 + r() * 0.76) * cut.size(i) - Math.PI / 2, from: r() * TAU };
  };
  function drawWheel(now) {
    const size = Math.min(W - 12, H - 92), R = size / 2, cx = W / 2, lift = Math.max(0, (H - size - 92) / 2), cy = 34 + R + lift, low = H - 26 - lift;
    let list = o.names.map((_, i) => i), angle = 0, round = 0, landed = false, moving = false;
    if (!o.order) angle = calm ? 0 : (now / 1000) * 0.12;
    else {
      const t = now - o.startsAt, one = o.timing.run + o.timing.gap;
      round = clamp(Math.floor(t / one), 0, o.winners - 1);
      const gone = new Set(o.order.slice(0, round));
      list = list.filter((i) => !gone.has(i));
      const { turn, from } = spinTo(round, list, o.order[round]), u = clamp((t - round * one) / o.timing.run, 0, 1);
      const eased = 1 - Math.pow(1 - u, 3.6);
      angle = from + (turn - from) * eased;
      landed = t >= 0 && u >= 1; moving = t >= 0 && u < 1;
    }
    const under = list.length ? cuts(list).at((((-Math.PI / 2 - angle) % TAU) + TAU) % TAU) : -1;
    if (under !== lastSlice) { if (lastSlice >= 0 && moving) { kick = now; beep(1500, 28, 0.035, "square"); } lastSlice = under; }
    ctx.save(); ctx.translate(cx, cy + 5); ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.arc(0, 0, R - 1, 0, TAU); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle); ctx.drawImage(wheelFace(list, size), -R, -R, size, size); ctx.restore();
    // the middle
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(cx, cy, R * 0.15, 0, TAU); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(cx, cy, R * 0.115, 0, TAU); ctx.fill();
    star(cx, cy, R * 0.07, "#ffb520");
    // the pointer, flicked by every slice that goes past
    const flick = moving ? Math.max(0, 1 - (now - kick) / 110) * 0.34 : 0;
    ctx.save(); ctx.translate(cx, 16 + lift); ctx.rotate(flick);
    ctx.beginPath(); ctx.moveTo(0, 46); ctx.quadraticCurveTo(-19, 12, -15, 0); ctx.arc(0, 0, 15, Math.PI, 0); ctx.quadraticCurveTo(19, 12, 0, 46); ctx.closePath();
    ctx.fillStyle = "#ff4b3e"; ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineJoin = "round"; ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 1, 5, 0, TAU); ctx.fill(); ctx.restore();
    // the name at the pointer: with hundreds of names the slices are too thin to read
    if (list.length && o.order && under >= 0) pill(cx, low, o.names[list[under]], landed ? "#ffc94d" : "#fff", 21, W - 24);
    else if (o.hint != null) { if (o.hint) pill(cx, low, o.hint, "#fff", 17, W - 24); }
    else if (list.length) pill(cx, low, word("inIt", "{n} in the draw").replace("{n}", list.length.toLocaleString()), "#fff", 17, W - 24);
    else pill(cx, low, word("first", "Be the first to enter"), "#fff", 17, W - 24);
    if (o.order && landed) {
      const since = now - o.startsAt - round * (o.timing.run + o.timing.gap) - o.timing.run;
      if (!o.dull) { once("w" + round, cheer); confetti(since, o.seed + round); }
      const last = round === o.winners - 1;
      if (since > 700 && !o.noCard) card(last && o.winners > 1 && since > 3200 ? o.order.slice(0, o.winners) : [o.order[round]], clamp((since - 700) / 350, 0, 1), o.winners > 1 && !(last && since > 3200) ? round + 1 : 0);
    }
  }
  function star(x, y, r, color) { ctx.fillStyle = color; ctx.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + (i * Math.PI) / 5; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.closePath(); ctx.fill(); }
  function pill(x, y, text, color, px, max) {
    ctx.font = font(px); ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const t = fit(ctx, text, max - px * 2), w = ctx.measureText(t).width + px * 1.8, h = px * 1.9;
    box(x - w / 2, y - h / 2, w, h, h / 2); ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = INK; ctx.fillText(t, x, y + 1);
  }

  // ---------- the ducks ----------
  const COATS = [["#ffd23c", "#e59a00"], ["#ff8a7a", "#d2473a"], ["#7cc6ff", "#2f7fce"], ["#8be0a6", "#2f9d5c"], ["#c9b2ff", "#7d5bd6"], ["#ffb3d9", "#d95f9f"], ["#ffb066", "#d96c12"], ["#7fe3e0", "#1f9b9b"], ["#ffffff", "#9aa6bd"], ["#ffe98a", "#c9a200"]];
  function duckArt(coat, px) {
    const key = coat + "|" + Math.round(px);
    if (sprites[key]) return sprites[key];
    const c = document.createElement("canvas"), k = (px * dpr) / 100, g = c.getContext("2d"), [light, dark] = COATS[coat];
    c.width = Math.ceil(116 * k); c.height = Math.ceil(104 * k); g.scale(k, k); g.translate(6, 4);
    g.lineJoin = g.lineCap = "round"; g.strokeStyle = INK; g.lineWidth = 4;
    const body = new Path2D("M4 40 C8 52 16 55 26 52 C36 49 44 50 52 52 C58 53 60 50 61 46 L88 46 C97 58 96 78 82 87 C66 96 34 96 19 87 C5 78 -2 58 4 40 Z");
    const fill = g.createLinearGradient(0, 40, 0, 94); fill.addColorStop(0, light); fill.addColorStop(0.62, light); fill.addColorStop(1, dark);
    g.fillStyle = fill; g.fill(body); g.stroke(body);
    // the bill, behind the head
    const bill = new Path2D("M86 24 C94 21 103 24 107 29 C109 33 104 37 97 37 C92 38 87 37 84 35 Z");
    g.fillStyle = "#ff8a1f"; g.fill(bill); g.stroke(bill);
    g.lineWidth = 2.6; g.beginPath(); g.moveTo(88, 31); g.quadraticCurveTo(97, 32, 105, 30); g.stroke(); g.lineWidth = 4;
    const head = g.createRadialGradient(64, 16, 3, 71, 27, 28); head.addColorStop(0, "#fff"); head.addColorStop(0.28, light); head.addColorStop(1, light);
    g.beginPath(); g.arc(71, 27, 22, 0.9, Math.PI - 0.62 + Math.PI * 0, true); g.fillStyle = head; g.fill(); g.stroke();
    g.fillStyle = light; g.fillRect(60, 40, 25, 14); // the neck runs into the body
    const curl = new Path2D("M66 7 C62 1 66 -2 70 0 C69 2 70 4 73 5"); g.stroke(curl);
    const wing = new Path2D("M24 62 C32 56 50 57 57 63 C60 68 54 78 43 79 C31 80 22 72 24 62 Z");
    g.fillStyle = light; g.fill(wing); g.lineWidth = 3.4; g.strokeStyle = dark; g.stroke(wing);
    g.beginPath(); g.moveTo(35, 71); g.quadraticCurveTo(43, 74, 50, 69); g.stroke();
    g.fillStyle = "#fff"; g.beginPath(); g.ellipse(78, 22, 6.4, 7.6, 0, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 2.4; g.stroke();
    g.fillStyle = INK; g.beginPath(); g.arc(80, 23, 3.6, 0, TAU); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(81.3, 21.4, 1.4, 0, TAU); g.fill();
    g.fillStyle = "rgba(255,90,80,.35)"; g.beginPath(); g.ellipse(70, 33, 4.6, 3, 0, 0, TAU); g.fill();
    return (sprites[key] = { c, w: (116 * px) / 100, h: (104 * px) / 100 });
  }
  const MOST = 300; // ducks drawn at once; every name still races, and the winners and your own duck are always drawn
  function field() {
    const key = (o.order ? "r" : "i") + o.names.length + "|" + o.seed + "|" + o.me + "|" + (o.names[o.names.length - 1] ?? "");
    if (racers?.key === key) return racers;
    const r = rng(o.order ? o.seed : 12345), n = o.names.length, rank = new Array(n).fill(0);
    (o.order || []).forEach((i, k) => { rank[i] = k; });
    let ids = o.names.map((_, i) => i);
    if (n > MOST) { const keep = new Set([...(o.order || []).slice(0, Math.max(o.winners, 40)), ...(o.me >= 0 ? [o.me] : [])]); for (let i = 0; keep.size < MOST; i++) keep.add(Math.floor(r() * n)); ids = ids.filter((i) => keep.has(i)); }
    const lanes = ids.map((_, i) => (i + 0.5) / ids.length);
    for (let i = lanes.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [lanes[i], lanes[j]] = [lanes[j], lanes[i]]; }
    const ducks = ids.map((id, i) => {
      const k = rank[id], late = k === 0 ? 0 : 0.2 + 2.5 * Math.pow(k / Math.max(1, n - 1), 0.9) + (n > 2 ? 0 : 0.3);
      return { id, y: lanes[i], drift: r(), late, coat: id % COATS.length, bob: r() * TAU, waves: [1, 2, 3, 5].map((m) => ({ m, a: (r() * 2 - 1) / m })) };
    }).sort((a, b) => a.y - b.y);
    return (racers = { key, ducks });
  }
  // How far a duck is, as a share of the course. The ups and downs fade out exactly at its own finish time.
  function along(d, t, run) {
    const home = run + d.late * 1000, u = t / home;
    if (u <= 0) return 0;
    if (u >= 1) return 1 + (1 - Math.exp(-(t - home) / 900)) * (0.02 + d.drift * 0.075) * (15000 / run);
    let w = 0;
    for (const s of d.waves) w += s.a * Math.sin(s.m * Math.PI * u);
    return u + (w * 0.055 * Math.sqrt(15000 / run));
  }
  function drawRace(now) {
    const { ducks } = field(), n = ducks.length, bank = Math.round(clamp(H * 0.13, 40, 74)), top = bank, water = H - bank * 1.75, run = o.timing?.run || 30000;
    const t = o.order ? now - o.startsAt : -1, racing = t >= 0, L = W * (1.7 + run / 11000);
    const px = clamp((water * 0.5) / Math.max(1, Math.sqrt(n) * 0.62), 26, Math.min(104, water * 0.42));
    const all = water / n >= 33, off = racing ? clamp(t / 1400, 0, 1) : 0; // off: how far the names have slid from behind the ducks to under them
    // A big crowd waits in neat rows behind the line and closes up to it as the race starts, so nobody has a head start.
    const rows = Math.ceil(n / Math.max(1, Math.floor(water / (px * 0.3)))), closing = racing ? Math.pow(Math.max(0, 1 - t / 1500), 2) : 1;
    const dock = Math.max(px * 1.5, rows * px * 0.62 + px * 0.5, all || rows === 1 ? Math.min(W * 0.42, 128 + px * 0.6) : W * 0.16);
    let lead = 0;
    for (const d of ducks) { d.p = racing ? along(d, t, run) : 0; if (d.p > lead) lead = d.p; }
    const cam = clamp(dock + lead * L - W * 0.7, 0, dock + L - W * 0.72), tm = calm ? 0 : now / 1000;
    // water
    const g = ctx.createLinearGradient(0, top, 0, H); g.addColorStop(0, "#2aa6cf"); g.addColorStop(1, "#1577b0"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.lineCap = "round";
    for (let row = 0; row < 9; row++) {
      const y = top + ((row + 0.5) / 9) * water, gap = 150 + row * 17, off = (cam * 1 + tm * (16 + row * 3) + row * 61) % gap;
      ctx.strokeStyle = `rgba(255,255,255,${row % 2 ? 0.2 : 0.32})`; ctx.lineWidth = 3;
      for (let x = -off - gap; x < W + gap; x += gap) { ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 13, y - 7, x + 26, y); ctx.quadraticCurveTo(x + 39, y + 7, x + 52, y); ctx.stroke(); }
    }
    banks(cam, bank, top + water, tm);
    startLine(dock + px * 0.5 - cam, top, water, px);
    finishLine(dock + px * 0.5 + L - cam, top, water, px);
    // ducks, the far ones first
    const place = (d) => (racing && t >= run + d.late * 1000 ? 1e6 - d.late : d.p), back = [...ducks].sort((a, b) => place(b) - place(a)), leaders = new Set(back.slice(0, all || (off < 0.3 && water / n >= 20) ? n : racing ? 3 : 0).map((d) => d.id));
    const names = [];
    for (const [at, d] of ducks.entries()) {
      const bobbing = calm ? 0 : Math.sin(tm * 4.2 + d.bob), x = dock + d.p * L - cam - (at % rows) * px * 0.62 * closing, y = top + px * 0.38 + d.y * (water - px * 0.86);
      if (x < -px * 1.4 || x > W + px * 1.4) continue;
      const art = duckArt(d.coat, px), s = px / 100;
      ctx.fillStyle = "rgba(8,58,96,.28)"; ctx.beginPath(); ctx.ellipse(x - px * 0.04, y + px * 0.4, px * 0.52, px * 0.13, 0, 0, TAU); ctx.fill();
      if (racing && d.p < 1) { ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = Math.max(1.5, 3.4 * s); for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(x - px * (0.6 + i * 0.2), y + px * (0.3 + i * 0.1)); ctx.lineTo(x - px * (0.86 + i * 0.22 + 0.07 * bobbing), y + px * (0.3 + i * 0.1)); ctx.stroke(); } }
      ctx.save(); ctx.translate(x, y + bobbing * px * 0.03); ctx.rotate(bobbing * 0.045 + (racing && d.p < 1 ? -0.04 : 0)); ctx.drawImage(art.c, -art.w / 2, -art.h / 2, art.w, art.h); ctx.restore();
      ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = Math.max(1.5, 4 * s); ctx.beginPath(); ctx.moveTo(x - px * 0.42, y + px * 0.4); ctx.quadraticCurveTo(x, y + px * (0.5 + bobbing * 0.02), x + px * 0.4, y + px * 0.39); ctx.stroke();
      if (d.id === o.me || leaders.has(d.id)) names.push([d, x, y]);
    }
    names.sort((a, b) => (a[0].id === o.me) - (b[0].id === o.me));
    for (const [d, x, y] of names) tag(x, y, px, off, d.id === o.me ? `${o.names[d.id]} (${word("you", "you")})` : o.names[d.id], d.id === o.me, clamp(px * 0.17, 12, 17));
    board(back, racing && t < run + 400);
    if (!o.order) pill(W / 2, H - bank * 0.4, o.names.length ? word("inIt", "{n} in the draw").replace("{n}", o.names.length.toLocaleString()) : word("first", "Be the first to enter"), "#fff", 16, W - 20);
    if (racing) {
      once("go", () => beep(784, 320, 0.07));
      if (t >= run) {
        once("home", cheer); confetti(t - run, o.seed);
        const wait = o.winners > 1 ? 3000 : 1300;
        if (t > run + wait) card(o.order.slice(0, o.winners), clamp((t - run - wait) / 350, 0, 1), 0);
      }
    }
  }
  function tag(x, y, duck, off, text, mine, px) { // at the line the names stand behind the ducks, so no face is covered
    ctx.font = font(px, 700); ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const t = fit(ctx, text, 170), w = ctx.measureText(t).width + px * 1.1, h = px * 1.6, e = off * off * (3 - 2 * off);
    x = clamp(x - (1 - e) * (duck * 0.56 + w / 2), w / 2 + 3, W - w / 2 - 3); y += duck * (0.16 + 0.46 * e);
    box(x - w / 2, y - h / 2, w, h, h / 2); ctx.fillStyle = mine ? "#ffd23c" : "rgba(255,255,255,.94)"; ctx.fill(); if (mine) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = INK; ctx.fillText(t, x, y + 0.5);
  }
  function board(back, on) {
    if (!on || back.length < 4) return;
    const rows = back.slice(0, 3), px = clamp(W * 0.022, 12, 16), h = px * 1.55, w = clamp(W * 0.34, 128, 220);
    box(10, 10, w, h * 3 + 10, 10); ctx.fillStyle = "rgba(28,22,48,.82)"; ctx.fill();
    ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.font = font(px, 700);
    rows.forEach((d, i) => { ctx.fillStyle = "#ffd23c"; ctx.fillText(i + 1, 20, 15 + h * (i + 0.5)); ctx.fillStyle = "#fff"; ctx.fillText(fit(ctx, o.names[d.id], w - 42), 38, 15 + h * (i + 0.5)); });
  }
  function startLine(x, top, water, px) {
    if (x < -80 || x > W + 80) return;
    ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.fillRect(x - 3, top, 7, water);
    ctx.fillStyle = "#2f9d5c"; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    for (const y of [top - 34, top + water - 8]) { box(x - 4.5, y, 10, 40, 5); ctx.fill(); ctx.stroke(); }
    pill(x, top - 36 < 14 ? 16 : top - 34, word("start", "START"), "#8be0a6", clamp(px * 0.2, 12, 16), 160);
  }
  function finishLine(x, top, water, px) {
    if (x < -80 || x > W + 80) return;
    const s = Math.max(10, water / 22), cols = 2;
    ctx.save(); ctx.globalAlpha = 0.92;
    for (let r = 0; r * s < water; r++) for (let c = 0; c < cols; c++) { ctx.fillStyle = (r + c) % 2 ? "#fff" : INK; ctx.fillRect(x + c * s, top + r * s, s, Math.min(s, water - r * s)); }
    ctx.restore();
    ctx.fillStyle = "#ff4b3e"; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    for (const y of [top - 34, top + water - 8]) { box(x + s - 5, y, 10, 40, 5); ctx.fill(); ctx.stroke(); }
    pill(x + s, top - 36 < 14 ? 16 : top - 34, word("finish", "FINISH"), "#ffd23c", clamp(px * 0.2, 12, 16), 160);
  }
  function banks(cam, bank, low, tm) {
    const wave = (base, dir, c1, c2) => {
      ctx.beginPath(); ctx.moveTo(-10, dir < 0 ? -10 : H + 10);
      for (let x = -10; x <= W + 20; x += 14) { const q = (x + cam) / 90; ctx.lineTo(x, base + (Math.sin(q) + Math.sin(q * 2.3) * 0.5) * 5); }
      ctx.lineTo(W + 20, dir < 0 ? -10 : H + 10); ctx.closePath(); ctx.fillStyle = c1; ctx.fill(); ctx.strokeStyle = c2; ctx.lineWidth = 6; ctx.stroke();
    };
    wave(bank - 6, -1, "#6cc04a", "#e9d08c"); wave(low + 8, 1, "#5fb53f", "#e9d08c");
    const every = 118, from = Math.floor(cam / every) - 1;
    for (let i = from; i * every < cam + W + every; i++) {
      const r = rng(i * 977 + 5), x = i * every + r() * 80 - cam, kind = r(), sway = calm ? 0 : Math.sin(tm * 1.4 + i) * 2;
      if (kind < 0.55) { for (const [dx, q] of [[-13, 12], [12, 13], [0, 17]]) { ctx.fillStyle = dx ? "#3f9a35" : "#4dab3e"; ctx.beginPath(); ctx.arc(x + dx + sway * 0.4, bank * 0.42 + (dx ? 6 : 0), q, 0, TAU); ctx.fill(); } }
      else flower(x, bank * 0.4, HUES[Math.floor(r() * 8)]);
      const x2 = i * every + 40 + r() * 60 - cam, y2 = low + bank * 0.55;
      if (kind < 0.4) { ctx.fillStyle = "#a7adb8"; ctx.beginPath(); ctx.ellipse(x2, y2, 15, 9, 0, 0, TAU); ctx.fill(); ctx.fillStyle = "#c7ccd4"; ctx.beginPath(); ctx.ellipse(x2 - 3, y2 - 3, 9, 4.5, 0, 0, TAU); ctx.fill(); }
      else if (kind < 0.75) { ctx.lineWidth = 3; for (const dx of [-7, 0, 7]) { ctx.strokeStyle = "#2f7d2b"; ctx.beginPath(); ctx.moveTo(x2 + dx, y2 + 8); ctx.quadraticCurveTo(x2 + dx, y2 - 8, x2 + dx + sway * 1.5, y2 - 20 - (dx ? 0 : 7)); ctx.stroke(); ctx.fillStyle = "#8a5a2b"; ctx.beginPath(); ctx.ellipse(x2 + dx + sway * 1.5, y2 - 22 - (dx ? 0 : 7), 3, 7, 0, 0, TAU); ctx.fill(); } }
      else flower(x2, y2, HUES[Math.floor(r() * 8)]);
    }
  }
  function flower(x, y, color) { ctx.fillStyle = color; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x + Math.cos((i / 5) * TAU) * 5, y + Math.sin((i / 5) * TAU) * 5, 4, 0, TAU); ctx.fill(); } ctx.fillStyle = "#fff3c4"; ctx.beginPath(); ctx.arc(x, y, 3.4, 0, TAU); ctx.fill(); }

  // ---------- the end ----------
  function confetti(since, seed) {
    if (calm || since < 0 || since > 5200) return;
    const r = rng(seed + 99), t = since / 1000;
    for (let i = 0; i < 110; i++) {
      const side = i % 2, vx = (side ? -1 : 1) * (0.12 + r() * 0.62) * W, vy = -(0.75 + r() * 0.65) * H, spin = r() * 9, w = 6 + r() * 6, hue = HUES[i % 8];
      const x = (side ? W + 10 : -10) + vx * (1 - Math.exp(-t * 1.5)) / 1.1, y = H * 0.9 + vy * (1 - Math.exp(-t * 2.2)) / 1.4 + 95 * t * t * 0.6;
      if (y > H + 20) continue;
      ctx.save(); ctx.translate(x, y); ctx.rotate(spin * t); ctx.scale(1, Math.cos(spin * t * 1.7)); ctx.fillStyle = hue; ctx.globalAlpha = clamp(5.2 - t, 0, 1); ctx.fillRect(-w / 2, -w / 3, w, w * 0.66); ctx.restore();
    }
  }
  function card(ids, k, number) {
    const many = ids.length > 1, w = Math.min(W - 24, 430), rowH = clamp((H - 150) / Math.max(5, ids.length), 21, 34), h = many ? 74 + ids.length * rowH : 172, x = (W - w) / 2, y = (H - h) / 2;
    const mine = o.me >= 0 && ids.includes(o.me);
    ctx.save(); ctx.globalAlpha = k * 0.35; ctx.fillStyle = "#0d0a1c"; if (o.game === "DUCK") ctx.fillRect(0, 0, W, H); ctx.globalAlpha = k;
    ctx.translate(W / 2, H / 2); const z = calm ? 1 : 0.86 + 0.14 * (1 - Math.pow(1 - k, 3)); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
    box(x, y, w, h, 22); ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#c22f24"; ctx.font = font(19);
    ctx.fillText(mine ? word("youWon", "You won!") : many ? word("winners", "The winners") : number ? word("winnerN", "Winner {n}").replace("{n}", number) : word("winner", "The winner"), W / 2, y + 34);
    if (many) ids.forEach((id, i) => {
      const yy = y + 62 + (i + 0.5) * rowH; ctx.font = font(Math.min(21, rowH * 0.66), id === o.me ? 900 : 700); ctx.fillStyle = INK; ctx.textAlign = "center";
      ctx.fillText(fit(ctx, `${i + 1}. ${o.names[id]}`, w - 44), W / 2, yy);
    });
    else {
      ctx.fillStyle = INK; let px = 44; ctx.font = font(px, 900); while (px > 20 && ctx.measureText(o.names[ids[0]]).width > w - 44) { px -= 2; ctx.font = font(px, 900); }
      ctx.fillText(fit(ctx, o.names[ids[0]], w - 40), W / 2, y + 84);
      if (o.prize) { ctx.font = font(17, 600); ctx.fillText(fit(ctx, o.prize, w - 44), W / 2, y + 130); }
    }
    ctx.restore();
  }
  function countdown(ms) {
    const s = Math.ceil(ms / 1000), k = 1 - (ms % 1000) / 1000, text = s > 5 ? word("ready", "Get ready") : String(s);
    if (s <= 5) once("c" + s, () => beep(620, 130, 0.07));
    ctx.save(); ctx.translate(W / 2, o.game === "WHEEL" ? H / 2 - 12 : H * 0.46); if (s <= 5 && !calm) ctx.scale(1.25 - 0.25 * Math.min(1, k * 3), 1.25 - 0.25 * Math.min(1, k * 3));
    ctx.font = font(s > 5 ? 34 : 84, 900); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.lineWidth = s > 5 ? 9 : 16; ctx.strokeStyle = INK; ctx.strokeText(text, 0, 0); ctx.fillStyle = "#ffd23c"; ctx.fillText(text, 0, 0); ctx.restore();
  }

  // ---------- running it ----------
  const phase = (now) => (!o.order ? "idle" : now < o.startsAt ? "count" : now < o.startsAt + o.timing.total ? "run" : "done");
  function size() {
    const w = Math.max(240, canvas.clientWidth || canvas.parentElement?.clientWidth || 600), full = canvas.dataset.full === "1";
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = w; H = full ? canvas.clientHeight : o.game === "WHEEL" ? Math.min(w, 560) + 92 : clamp(w * (w < 560 ? 1.02 : 0.56), 330, 620);
    if (!full) canvas.style.height = H + "px";
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); face = null; sprites = {};
  }
  function frame() {
    raf = 0;
    if (dead) return;
    const now = o.clock(), p = phase(now);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    if (o.game === "WHEEL") drawWheel(now); else drawRace(now);
    if (p === "count") countdown(o.startsAt - now);
    if (p !== told) { told = p; o.onPhase?.(p); }
    if (shown && !(calm && p === "idle") && !(p === "done" && now > o.startsAt + o.timing.total + 6000)) raf = requestAnimationFrame(frame);
  }
  const go = () => { if (!raf && !dead) raf = requestAnimationFrame(frame); };
  const watch = typeof ResizeObserver === "function" ? new ResizeObserver(() => { if (Math.abs((canvas.clientWidth || 0) - W) > 1 || canvas.dataset.full === "1") { size(); go(); } }) : null;
  watch?.observe(canvas);
  const eye = typeof IntersectionObserver === "function" ? new IntersectionObserver((e) => { shown = e[e.length - 1].isIntersecting; if (shown) go(); }) : null;
  eye?.observe(canvas);
  function update(next) {
    const game = o.game;
    o = { ...o, ...next, words: { ...o.words, ...(next.words || {}) } };
    if (next.startsAt || next.order) { heard = new Set(); lastSlice = -1; }
    if (game !== o.game || next.names || next.sizes) face = null;
    if (game !== o.game || !W) size();
    told = next.order !== undefined ? "" : told;
    go();
  }
  // Fills the screen, for a tablet, a TV or a live video. Where a browser can't (iPhone, inside Shopify), it covers the page instead.
  const stage = canvas.parentElement;
  let exit = null;
  function full(on = canvas.dataset.full !== "1") {
    if (on === (canvas.dataset.full === "1")) return;
    if (on) {
      canvas.dataset.full = "1";
      stage.dataset.was = stage.getAttribute("style") || "";
      stage.style.cssText += ";position:fixed;inset:0;z-index:2147483000;margin:0;max-width:none;width:100vw;height:100dvh;background:#181330;border-radius:0;display:block";
      canvas.style.height = "100%";
      exit = document.createElement("button"); exit.type = "button"; exit.textContent = "✕"; exit.setAttribute("aria-label", word("close", "Close full screen"));
      exit.style.cssText = "position:absolute;top:12px;right:12px;width:48px;height:48px;border-radius:50%;border:2px solid #fff;background:#181330;color:#fff;font-size:22px;line-height:1;cursor:pointer;padding:0";
      exit.onclick = () => full(false); stage.append(exit); exit.focus({ preventScroll: true });
      stage.requestFullscreen?.().catch(() => {});
    } else {
      delete canvas.dataset.full; stage.setAttribute("style", stage.dataset.was); exit?.remove(); exit = null;
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    }
    size(); go();
  }
  const left = () => { if (!document.fullscreenElement && canvas.dataset.full === "1") full(false); };
  const esc = (e) => { if (e.key === "Escape" && canvas.dataset.full === "1") full(false); };
  document.addEventListener("fullscreenchange", left); document.addEventListener("keydown", esc);
  update(first);
  size();
  return {
    full,
    update,
    resize: () => { size(); go(); },
    sound: (on) => {
      if (on && !sound) { const A = window.AudioContext || window.webkitAudioContext; if (A) sound = new A(); sound?.resume?.(); }
      if (!on && sound) { sound.close?.(); sound = null; }
      return Boolean(sound);
    },
    destroy: () => { dead = true; cancelAnimationFrame(raf); watch?.disconnect(); eye?.disconnect(); document.removeEventListener("fullscreenchange", left); document.removeEventListener("keydown", esc); sound?.close?.(); },
  };
}
