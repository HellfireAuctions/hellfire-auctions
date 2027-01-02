// The live picture: what the Studio asks the camera for, how much it sends, and what it does when the signal drops.
// Everything here is pure, so it can be tested without a camera.

// Full HD from the back camera. "ideal" means a camera that can't do it gives its best instead of failing.
export const cameraRequest = (facing = "environment", saved = {}) => ({
  facingMode: facing,
  width: { ideal: 1920 },
  height: { ideal: 1080 },
  frameRate: { ideal: 30, max: 30 },
  ...(saved.zoom ? { zoom: { ideal: saved.zoom } } : {}),
});

// Full HD first, then two smaller pictures for a weak signal. A smaller sharp picture looks better than a big blurry one.
export const STEPS = [
  { name: "Full HD", short: 1080, kbps: 6000 },
  { name: "HD", short: 720, kbps: 3000 },
  { name: "Weak signal", short: 480, kbps: 1200 },
];

// How the browser should send step `i`, given the camera's own size.
export function sendingFor(i, width, height) {
  const step = STEPS[Math.max(0, Math.min(STEPS.length - 1, i))];
  const short = Math.min(Number(width) || 0, Number(height) || 0) || step.short;
  return { maxBitrate: step.kbps * 1000, scaleResolutionDownBy: Math.max(1, Math.round((short / step.short) * 100) / 100) };
}

// Called every 2 seconds with what the connection can carry (kbps). Down after 6 seconds of trouble, up only after 20 good ones,
// so the picture never flickers between sizes.
export function nextStep({ step = 0, bad = 0, good = 0 }, kbps) {
  if (!Number.isFinite(kbps) || kbps <= 0) return { step, bad, good };
  const need = STEPS[step].kbps * 0.45, up = step > 0 ? STEPS[step - 1].kbps * 0.7 : Infinity;
  if (kbps < need) return bad + 1 >= 3 && step < STEPS.length - 1 ? { step: step + 1, bad: 0, good: 0 } : { step, bad: bad + 1, good: 0 };
  if (kbps > up) return good + 1 >= 10 ? { step: step - 1, bad: 0, good: 0 } : { step, bad: 0, good: good + 1 };
  return { step, bad: 0, good: 0 };
}

// Connections start tiny (about 300 kbps) and creep up. Asking for a stronger start makes the first seconds sharp too.
export function strongStart(sdp, kbps = 2500) {
  const video = [...String(sdp).matchAll(/^a=rtpmap:(\d+) (?:VP8|VP9|H264)\/90000/gim)].map((m) => m[1]);
  let out = String(sdp);
  for (const id of video) {
    const line = new RegExp(`^a=fmtp:${id} [^\\r\\n]*`, "m");
    out = line.test(out) ? out.replace(line, (l) => `${l};x-google-start-bitrate=${kbps}`) : out.replace(new RegExp(`^(a=rtpmap:${id} [^\\r\\n]*)(\\r?\\n)`, "m"), `$1$2a=fmtp:${id} x-google-start-bitrate=${kbps}$2`);
  }
  return out;
}

// Fill the screen when that only trims the edges; show the whole picture when filling would cut off a lot of the item.
export function fitFor(vw, vh, bw, bh) {
  if (!(vw > 0 && vh > 0 && bw > 0 && bh > 0)) return "cover";
  const v = vw / vh, b = bw / bh;
  return Math.min(v, b) / Math.max(v, b) >= 0.65 ? "cover" : "contain";
}

// The picture controls this phone lets a web page use (Chrome on Android offers most; iPhones offer few).
const RANGES = [["zoom", "Zoom", null], ["colorTemperature", "Color warmth", "whiteBalanceMode"], ["exposureCompensation", "Brightness", null], ["saturation", "Color strength", null], ["focusDistance", "Focus", "focusMode"]];
export function pictureControls(caps = {}, settings = {}) {
  const manual = (mode) => Array.isArray(caps[mode]) && caps[mode].includes("manual");
  const ranges = RANGES.filter(([key, , mode]) => caps[key] && Number(caps[key].max) > Number(caps[key].min) && (!mode || manual(mode)))
    .map(([key, label, mode]) => ({ key, label, mode, min: caps[key].min, max: caps[key].max, step: caps[key].step || (caps[key].max - caps[key].min) / 100, value: settings[key] ?? caps[key].min }));
  return { ranges, holdColor: manual("whiteBalanceMode"), light: Boolean(caps.torch) };
}

// Holding the color still stops the picture from drifting orange or blue while the host moves around.
export const holdColor = (on, temperature) => (on ? { whiteBalanceMode: "manual", ...(temperature ? { colorTemperature: temperature } : {}) } : { whiteBalanceMode: "continuous" });

export const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000)), two = (n) => String(n).padStart(2, "0");
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
};
export const soldTotal = (drops = []) => drops.reduce((sum, d) => sum + Number(d.price) * Number(d.claimed), 0);
