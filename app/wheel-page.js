import client from "./wheel-client.js?raw";

// The prize wheel page (drawn inside the store's own theme). The painting and spinning live in wheel-client.js.
// Every prize's slices add up to exactly its real chance.
export function wheelPage({ slices, result, found, demo }) {
  const state = JSON.stringify({ slices, result, found, demo }).replace(/</g, "\\u003c");
  return `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bowlby+One&display=swap">
  <style>
  html{overflow-x:clip}
  #hfw{position:relative;width:100vw;margin-left:calc(50% - 50vw);background:#000;color:#fff;overflow:hidden;text-align:center;min-height:640px;line-height:1.4}
  #hfw *{box-sizing:border-box;text-transform:none;letter-spacing:0}
  #hfw-c{position:absolute;inset:0;width:100%;height:100%;display:block}
  #hfw-top{position:relative;padding:30px 18px 0;z-index:1;transition:opacity .4s}
  #hfw.won #hfw-top{opacity:0}
  #hfw h1{margin:0;font:400 clamp(31px,8.6vw,66px)/1.02 "Bowlby One",Impact,"Arial Black",sans-serif;text-wrap:balance;background:linear-gradient(180deg,#fffbe0 0%,#ffd84a 38%,#ff8a1a 62%,#ff3b1a 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 2px 0 #5a0f00) drop-shadow(0 0 22px rgba(255,90,20,.55))}
  #hfw-p{margin:12px auto 0;max-width:34em;font-size:clamp(17px,4.4vw,21px);color:#cfe0ff}
  #hfw-go{position:absolute;z-index:2;transform:translate(-50%,-50%);border:0;border-radius:50%;padding:0;cursor:pointer;color:#fff7d1;font-family:"Bowlby One",Impact,"Arial Black",sans-serif;font-weight:400;line-height:1;text-shadow:0 2px 0 #6d0700,0 0 12px rgba(255,220,120,.8);background:radial-gradient(circle at 36% 26%,#ffe9a8 0%,#ff9a2a 20%,#f0340c 52%,#7a0410 100%);box-shadow:inset 0 -6px 14px rgba(60,0,10,.75),inset 0 3px 6px rgba(255,255,255,.55),0 0 26px 6px rgba(255,80,20,.65)}
  #hfw-go:hover:not(:disabled){filter:brightness(1.14)}
  #hfw-go:active:not(:disabled){transform:translate(-50%,-50%) scale(.95)}
  #hfw-go:disabled{cursor:default}
  #hfw-go:focus-visible,#hfw-card a:focus-visible,#hfw-card button:focus-visible{outline:4px solid #7df6ff;outline-offset:4px}
  #hfw-say{display:none!important}
  #hfw-say.show{display:block!important;position:absolute;z-index:3;left:50%;bottom:22px;transform:translateX(-50%);width:min(440px,calc(100% - 28px));padding:16px 20px;border-radius:18px;background:rgba(5,6,34,.94);box-shadow:0 0 0 2px #ffd84a,0 0 40px rgba(255,170,40,.5)}
  #hfw-say b{display:block;font:400 28px/1.1 "Bowlby One",Impact,sans-serif;color:#ffd84a}
  #hfw-say span{display:block;margin-top:4px;font-size:17px}
  #hfw-card{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);width:min(440px,calc(100% - 28px));padding:14px 22px 24px;border-radius:28px;outline:0;background:radial-gradient(110% 80% at 50% 0%,#2a2fb8 0%,#0c0d52 48%,#04041f 100%);box-shadow:0 0 0 3px #ffd84a,0 0 0 8px #6b3a02,0 0 0 10px #ffe48a,0 0 90px rgba(255,150,30,.6),0 30px 60px rgba(0,0,0,.7)}
  #hfw-card.grand{background:radial-gradient(110% 80% at 50% 0%,#a32bd6 0%,#48107c 45%,#12022e 100%);box-shadow:0 0 0 3px #fff3b0,0 0 0 9px #b56a08,0 0 0 12px #ffe48a,0 0 140px 20px rgba(255,200,60,.75)}
  #hfw-card[hidden]{display:none!important}
  #hfw-card .pic{display:block;width:180px;height:180px;margin:-6px auto -10px}
  #hfw-card h2{margin:0;font-size:20px;line-height:1.2;font-weight:700;color:#cfe0ff}
  #hfw-card strong{display:block;margin-top:4px;font:400 clamp(28px,8vw,40px)/1.05 "Bowlby One",Impact,"Arial Black",sans-serif;text-wrap:balance;background:linear-gradient(180deg,#fffbe0,#ffd84a 45%,#ff9a1a);-webkit-background-clip:text;background-clip:text;color:transparent}
  #hfw-card p{margin:12px auto 0;font-size:17px;line-height:1.45;color:#e6ecff;max-width:26em}
  #hfw-card .code{display:inline-block;margin-top:14px;padding:11px 18px;border:2px dashed #ffd84a;border-radius:12px;font-size:21px;font-weight:800;color:#fff;user-select:all}
  #hfw-card .btns{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px}
  #hfw-card .btns a,#hfw-card .btns button{border:0;border-radius:999px;padding:13px 16px;min-height:48px;font-family:inherit;font-size:16px;font-weight:800;line-height:1.35;text-decoration:none;cursor:pointer;color:#3a1500;background:linear-gradient(180deg,#fff0a8,#ffc42e 55%,#f08a0c);box-shadow:0 4px 0 #7a3b00}
  #hfw-card .btns .two{color:#fff;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 2px rgba(255,255,255,.4)}
  #hfw-tiny{max-width:46em;margin:16px auto 0;padding:0 16px;text-align:center;font-size:14px;line-height:1.5;opacity:.75}
  @media (prefers-reduced-motion:no-preference){
    #hfw-go:not(:disabled){animation:hfw-beat 1.5s ease-in-out infinite}
    #hfw-card:not([hidden]){animation:hfw-in .6s cubic-bezier(.16,1,.3,1)}
    @keyframes hfw-beat{50%{box-shadow:inset 0 -6px 14px rgba(60,0,10,.75),inset 0 3px 6px rgba(255,255,255,.55),0 0 44px 16px rgba(255,110,20,.9)}}
    @keyframes hfw-in{from{transform:translate(-50%,-38%) scale(.6) rotate(-5deg);opacity:0}}
  }
  </style>
  <div id="hfw">
    <canvas id="hfw-c" role="img" aria-label="Prize wheel on a glowing reef. Prizes: 250 points, %10 off, free frag, $5 credit, spin again, and a Euphyllia as the grand prize."></canvas>
    <div id="hfw-top"><h1 id="hfw-h">${demo ? "Practice spin" : "You earned a spin!"}</h1><p id="hfw-p">${demo ? "Just for looks. Nothing is given away." : "Every slice wins. Good luck!"}</p></div>
    <button id="hfw-go" type="button">SPIN</button>
    <div id="hfw-say" role="status" aria-live="polite"></div>
    <div id="hfw-card" role="group" aria-label="Your prize" aria-live="polite" tabindex="-1" hidden></div>
  </div>
  <p id="hfw-tiny">One spin per customer, on their first order. The bigger a prize's share of the wheel, the better its chance. Prizes can't be traded for cash.</p>
  <noscript>Please turn on JavaScript to spin the wheel.</noscript>
  <script>window.HFW = ${state};
${client}</script>`;
}
