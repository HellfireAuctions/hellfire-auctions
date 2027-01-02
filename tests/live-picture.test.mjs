import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { cameraRequest, clock, fitFor, holdColor, nextStep, pictureControls, sendingFor, soldTotal, strongStart } from "../app/live-picture.js";
const read = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the camera: the back one, in full HD, and never a hard demand", () => {
  const c = cameraRequest();
  assert.equal(c.facingMode, "environment"); assert.deepEqual([c.width, c.height], [{ ideal: 1920 }, { ideal: 1080 }]);
  assert.ok(!JSON.stringify(c).includes("exact") && !JSON.stringify(c).includes('"min"'));
});

test("what is sent fits the step, whichever way the phone is held", () => {
  assert.deepEqual(sendingFor(0, 1080, 1920), { maxBitrate: 6000000, scaleResolutionDownBy: 1 });
  assert.deepEqual(sendingFor(1, 1920, 1080), { maxBitrate: 3000000, scaleResolutionDownBy: 1.5 });
  assert.equal(sendingFor(1, 1280, 720).scaleResolutionDownBy, 1); assert.equal(sendingFor(0, 640, 480).scaleResolutionDownBy, 1, "never made bigger");
  assert.equal(sendingFor(9, undefined, undefined).maxBitrate, 1200000);
});

test("a weak signal steps down after 6 seconds and back up only after 20", () => {
  let s = { step: 0, bad: 0, good: 0 };
  s = nextStep(s, 1500); s = nextStep(s, 1500); assert.equal(s.step, 0); s = nextStep(s, 1500); assert.equal(s.step, 1);
  for (let i = 0; i < 9; i++) s = nextStep(s, 8000); assert.equal(s.step, 1); s = nextStep(s, 8000); assert.equal(s.step, 0);
  s = nextStep({ step: 0, bad: 2, good: 0 }, 5000); assert.equal(s.bad, 0, "one good reading clears it");
  assert.deepEqual(nextStep({ step: 1, bad: 1, good: 0 }, NaN), { step: 1, bad: 1, good: 0 }, "no reading, no change");
  s = { step: 2, bad: 5, good: 0 }; assert.equal(nextStep(s, 10).step, 2);
});

test("the video fills the screen unless that would cut the item off", () => {
  assert.equal(fitFor(1080, 1920, 390, 844), "cover"); assert.equal(fitFor(1920, 1080, 390, 844), "contain");
  assert.equal(fitFor(1920, 1080, 1440, 900), "cover"); assert.equal(fitFor(1080, 1920, 1440, 900), "contain"); assert.equal(fitFor(0, 0, 390, 844), "cover");
});

test("only the picture settings the phone allows are shown", () => {
  assert.deepEqual(pictureControls({}, {}), { ranges: [], holdColor: false, light: false });
  const p = pictureControls({ zoom: { min: 1, max: 8, step: 0.1 }, colorTemperature: { min: 2850, max: 7000, step: 50 }, whiteBalanceMode: ["continuous", "manual"], focusDistance: { min: 0, max: 1 }, focusMode: ["continuous"], torch: true }, { zoom: 2 });
  assert.deepEqual(p.ranges.map((r) => r.key), ["zoom", "colorTemperature"], "focus needs manual focus"); assert.equal(p.ranges[0].value, 2); assert.equal(p.holdColor, true); assert.equal(p.light, true);
  assert.deepEqual(holdColor(true, 4000), { whiteBalanceMode: "manual", colorTemperature: 4000 }); assert.deepEqual(holdColor(false), { whiteBalanceMode: "continuous" });
});

test("the clock and the money", () => {
  assert.equal(clock(0), "0:00"); assert.equal(clock(1450000), "24:10"); assert.equal(clock(3661000), "1:01:01");
  assert.equal(soldTotal([{ price: 45, claimed: 1 }, { price: "20", claimed: 3 }]), 105);
});

test("the shopper's page is valid, and shows the video full screen", () => {
  const s = read("app/routes/api.proxy.live.jsx");
  for (const t of ['document.body.appendChild(stage.box)', "Yes, claim it", "Tap for sound", "if (now === stage.drawn) return;", 'e.key === "Escape"']) assert.ok(s.includes(t), t);
  assert.ok(!/innerHTML/.test(s), "titles are only ever written as text");
});

test("the stream asks for a strong start, and only for video", () => {
  const sdp = "v=0\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10\r\na=rtpmap:96 VP8/90000\r\na=rtpmap:98 VP9/90000\r\na=fmtp:98 profile-id=0\r\n";
  assert.equal(strongStart(sdp), "v=0\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10\r\na=rtpmap:96 VP8/90000\r\na=fmtp:96 x-google-start-bitrate=2500\r\na=rtpmap:98 VP9/90000\r\na=fmtp:98 profile-id=0;x-google-start-bitrate=2500\r\n");
  assert.equal(strongStart("v=0\r\n"), "v=0\r\n");
});
