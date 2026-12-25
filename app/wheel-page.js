// The prize wheel page (drawn inside the store's own theme). Slices are as wide as their real chances.
const R = 184;
const pt = (deg, r) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(200 + r * Math.cos(a)).toFixed(2)} ${(200 + r * Math.sin(a)).toFixed(2)}`;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function wheelSvg(slices) {
  const wedges = slices.map((s) => {
    if (s.size >= 359.9) return `<circle cx="200" cy="200" r="${R}" fill="${s.color}"/>`;
    return `<path d="M200 200L${pt(s.from, R)}A${R} ${R} 0 ${s.size > 180 ? 1 : 0} 1 ${pt(s.from + s.size, R)}Z" fill="${s.color}" stroke="#0b2a30" stroke-width="2" stroke-linejoin="round"/>`;
  }).join("");
  // Words run from the rim toward the middle, so even the thin grand prize slice can be read.
  const words = slices.map((s) => {
    const mid = s.from + s.size / 2, big = s.size > 24;
    return `<text transform="rotate(${(mid - 90).toFixed(2)} 200 200)" x="${200 + R - 17}" y="200" dy=".35em" text-anchor="end" fill="${s.ink}" font-size="${big ? 19 : Math.max(6, Math.min(13, s.size * 1.7)).toFixed(1)}" font-weight="800">${esc(s.label)}</text>`;
  }).join("");
  return `<svg viewBox="0 0 400 400" role="img" aria-label="Prize wheel: ${esc(slices.map((s) => s.label).join(", "))}"><circle cx="200" cy="200" r="198" fill="#0b2a30"/><g id="hfw-g">${wedges}${words}</g><circle cx="200" cy="200" r="191" fill="none" stroke="#ffd23f" stroke-width="7"/></svg>`;
}

export function wheelPage({ slices, result, found, demo }) {
  const state = JSON.stringify({ slices: slices.map(({ key, win, from, size }) => ({ key, win, from, size })), result, found, demo }).replace(/</g, "\\u003c");
  return `<style>
  .hfw{--deep:#07343d;background:radial-gradient(90% 70% at 50% 34%,#0f6a78 0%,#07343d 72%);color:#fff;border-radius:22px;padding:30px 18px 28px;text-align:center;overflow:hidden;position:relative}
  .hfw *{box-sizing:border-box}
  .hfw h1{margin:0;color:#fff;font-size:clamp(30px,7vw,52px);line-height:1.04;font-weight:800;letter-spacing:-.02em;text-wrap:balance}
  .hfw p{margin:10px auto 0;max-width:36em;color:#d3e9ea;font-size:17px;line-height:1.45}
  .hfw .box{position:relative;width:min(440px,100%);margin:26px auto 0}
  .hfw svg{display:block;width:100%;height:auto;filter:drop-shadow(0 18px 30px rgba(0,0,0,.35))}
  .hfw svg text{font-family:inherit}
  .hfw #hfw-g{transform-origin:200px 200px}
  .hfw .pin,.hfw .out{display:block!important} /* themes often hide empty boxes */
  .hfw .pin{position:absolute;left:50%;top:-16px;width:32px;height:38px;margin-left:-16px;z-index:2;background:#e8432e;clip-path:polygon(0 0,100% 0,50% 100%)}
  .hfw .go{position:absolute;left:50%;top:50%;width:25%;aspect-ratio:1;transform:translate(-50%,-50%);border:5px solid #0b2a30;border-radius:50%;background:#ffd23f;color:#3a2500;font-family:inherit;font-weight:800;font-size:clamp(20px,5.4vw,27px);line-height:1;letter-spacing:0;text-transform:none;cursor:pointer;padding:0}
  .hfw .go:hover{background:#ffdf73}.hfw .go:disabled{cursor:default;background:#ffd23f;color:#3a2500}
  .hfw .go:focus-visible,.hfw a:focus-visible,.hfw .cp:focus-visible{outline:4px solid #fff;outline-offset:3px}
  .hfw .out{min-height:84px;margin-top:22px}
  .hfw .out h2{margin:0;color:#ffd23f;font-size:clamp(26px,6vw,38px);line-height:1.1;font-weight:800;text-wrap:balance}
  .hfw .code{display:inline-block;margin:14px 0 0;padding:12px 20px;border:2px dashed #ffd23f;border-radius:12px;font-size:22px;font-weight:800;letter-spacing:.04em;user-select:all}
  .hfw .btns{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px}
  .hfw .btns a,.hfw .cp{display:inline-block;background:#ffd23f;color:#3a2500;border:0;border-radius:12px;padding:13px 22px;min-height:48px;font-family:inherit;font-weight:700;font-size:16px;line-height:1.35;letter-spacing:0;text-transform:none;text-decoration:none;cursor:pointer}
  .hfw .btns a.two{background:transparent;color:#fff;box-shadow:inset 0 0 0 2px rgba(255,255,255,.45)}
  .hfw .tiny{font-size:14px;color:#a9cdd0;margin-top:22px}
  .hfw i.cf{position:absolute;top:-20px;width:10px;height:16px;pointer-events:none;animation:hfwf 3.2s cubic-bezier(.2,.5,.6,1) forwards}
  @keyframes hfwf{to{transform:translate(var(--x),760px) rotate(var(--r));opacity:.2}}
  </style>
  <div class="hfw" id="hfw">
    <h1 id="hfw-h">${demo ? "Practice spin" : "Your first order earned you a spin"}</h1>
    <p id="hfw-p">${demo ? "This one is just for looks. Nothing is given away." : "Every slice wins. Tap the button and good luck!"}</p>
    <div class="box"><div class="pin" aria-hidden="true"></div>${wheelSvg(slices)}<button class="go" id="hfw-go" type="button">SPIN</button></div>
    <div class="out" id="hfw-out" role="status" aria-live="polite"></div>
    <p class="tiny">One spin per customer, on their first order. Each slice is as wide as its real chance. Prizes can't be traded for cash.</p>
  </div>
  <noscript>Please turn on JavaScript to spin the wheel.</noscript>
  <script>
  (function () {
    var S = ${state};
    var $ = function (id) { return document.getElementById(id); };
    var box = $("hfw"), go = $("hfw-go"), g = $("hfw-g"), out = $("hfw-out"), at = 0, busy = false, ac = null;
    var code = new URLSearchParams(location.search).get("c") || "";
    var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
    function tone(f, when, len, vol, type) {
      if (!ac) return;
      var o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + when;
      o.type = type || "triangle"; o.frequency.value = f; v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0001, t + len);
      o.connect(v); v.connect(ac.destination); o.start(t); o.stop(t + len + .02);
    }
    function wake() { try { var A = window.AudioContext || window.webkitAudioContext; if (A) { ac = ac || new A(); ac.resume(); } } catch (e) {} }
    function sliceAt(a) { var d = ((-a % 360) + 360) % 360; for (var i = 0; i < S.slices.length; i++) if (d >= S.slices[i].from && d < S.slices[i].from + S.slices[i].size) return i; return S.slices.length - 1; }
    function turn(a) { at = a; g.style.transform = "rotate(" + a + "deg)"; }
    function spinTo(key, done) {
      var s = S.slices.filter(function (x) { return x.key === key; })[0] || S.slices[0];
      var stop = s.from + s.size * (.18 + Math.random() * .64);
      var end = at + (calm ? 0 : 360 * 6) + ((((-stop - at) % 360) + 360) % 360), from = at, t0 = null, ms = calm ? 700 : 6200, last = Math.floor(at / 15);
      function step(t) {
        if (t0 === null) t0 = t;
        var k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3.4);
        turn(from + (end - from) * e);
        var n = Math.floor(at / 15); if (n !== last) { last = n; tone(1300, 0, .03, .16, "square"); }
        if (k < 1) requestAnimationFrame(step); else done();
      }
      requestAnimationFrame(step);
    }
    function party() {
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * .13, i === 3 ? .9 : .2, .22); tone(f * 1.5, i * .13, i === 3 ? .8 : .15, .08); });
      if (calm) return;
      var c = ["#ffd23f", "#e8432e", "#ffffff", "#ff8a2b", "#39c0c8"];
      for (var i = 0; i < 60; i++) {
        var f = el("i", "cf"); f.style.left = Math.random() * 100 + "%"; f.style.background = c[i % 5]; f.style.animationDelay = Math.random() * .7 + "s";
        f.style.setProperty("--x", (Math.random() * 160 - 80) + "px"); f.style.setProperty("--r", (Math.random() * 900 - 450) + "deg"); box.appendChild(f);
        setTimeout(function (n) { n.remove(); }, 4200, f);
      }
    }
    function link(href, text, two) { var a = el("a", two ? "two" : "", text); a.href = href; return a; }
    function show(r) {
      var s = S.slices.filter(function (x) { return x.key === r.prize; })[0];
      out.textContent = ""; out.appendChild(el("h2", "", "You won " + (s ? s.win : "a prize") + "!"));
      out.appendChild(el("p", "", r.text));
      var b = el("div", "btns");
      if (r.code) {
        out.appendChild(el("div", "code", r.code));
        var c = el("button", "cp", "Copy my code"); c.type = "button";
        c.onclick = function () { if (navigator.clipboard) navigator.clipboard.writeText(r.code).then(function () { c.textContent = "Copied"; }, function () {}); };
        b.appendChild(c);
      }
      b.appendChild(link("/", "Back to the shop", Boolean(r.code))); b.appendChild(link("/apps/hellfire-auctions/my-rewards", "See my rewards", true));
      out.appendChild(b); go.disabled = true; go.textContent = "WON";
    }
    function fail(m) { out.textContent = ""; out.appendChild(el("p", "", m)); busy = false; go.disabled = false; }
    function land(r) {
      spinTo(r.prize, function () {
        busy = false;
        if (r.prize === "again") {
          tone(660, 0, .15, .2); tone(880, .15, .3, .2);
          out.textContent = ""; out.appendChild(el("h2", "", "Spin again!")); out.appendChild(el("p", "", "You landed on another spin. Tap the button and go again."));
          go.disabled = false; go.focus({ preventScroll: true }); return;
        }
        party(); show(r.result);
        if (S.demo) { go.disabled = false; go.textContent = "SPIN"; }
      });
    }
    go.addEventListener("click", function () {
      if (busy) return; busy = true; go.disabled = true; out.textContent = ""; wake();
      if (S.demo) {
        var x = Math.random() * 360, k = S.slices[sliceAt(-x)].key;
        return land({ prize: k, result: { prize: k, text: "Practice only. A real winner gets told how their prize arrives right here.", code: k === "percent" ? "REEF10-SAMPLE" : null } });
      }
      fetch(location.pathname, { method: "POST", credentials: "same-origin", headers: { Accept: "application/json" }, body: new URLSearchParams({ c: code }) })
        .then(function (r) { return r.json(); })
        .then(function (r) { if (r && r.ok) land(r); else fail((r && r.error) || "The wheel got stuck. Please try again."); })
        .catch(function () { fail("We couldn't reach the store. Your spin is safe, please try again."); });
    });
    if (S.result) { var w = S.slices.filter(function (x) { return x.key === S.result.prize; })[0]; if (w) turn(-(w.from + w.size / 2)); $("hfw-h").textContent = "You already spun"; $("hfw-p").textContent = "Here's what you won."; show(S.result); }
    else if (!S.found && !S.demo) {
      // Straight from the thank-you page the order can take a few seconds to arrive.
      go.disabled = true; $("hfw-h").textContent = "Getting your wheel ready"; $("hfw-p").textContent = "This takes a few seconds.";
      var n = 0, ask = function () {
        fetch(location.pathname + "?json=1&c=" + encodeURIComponent(code), { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (r) {
          if (r.found) return location.reload(); again();
        }).catch(again);
      }, again = function () {
        if (++n < 15) return setTimeout(ask, 3000);
        $("hfw-h").textContent = "No spin found"; $("hfw-p").textContent = "Spins are for a customer's first paid order. If that's you, check your email: we send your spin link there as soon as your payment goes through.";
      };
      if (code) ask(); else { n = 99; again(); }
    }
  })();
  </script>`;
}
