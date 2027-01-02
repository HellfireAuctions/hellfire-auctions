import { useCallback, useEffect, useRef, useState } from "react";
import { useLoaderData } from "react-router";
import { verifyStudioToken } from "../studio-token.server";
import { goLiveEnabled } from "../go-live";
import { getShopPlan } from "../plans.server";
import { streamConfigured } from "../cloudflare-stream.server";
import { cameraRequest, clock, fitFor, holdColor, nextStep, pictureControls, sendingFor, soldTotal, STEPS, strongStart } from "../live-picture";

// The Live Studio: the host's camera fills the screen, with one big button and the item controls on top. It opens from the
// app in its own tab because cameras can't run inside Shopify's admin frame. The signed link in the address is its key.

export const meta = () => [{ title: "Live Studio" }, { name: "robots", content: "noindex" }, { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" }];

export const loader = async ({ request }) => {
  const token = new URL(request.url).searchParams.get("t") || "";
  const verdict = verifyStudioToken(token, process.env.SHOPIFY_API_SECRET);
  if (!verdict.ok) return { state: "expired" };
  if (!goLiveEnabled((await getShopPlan(verdict.shop)).key) || !streamConfigured()) return { state: "off" };
  return { state: "ok", token };
};

const page = { fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif", maxWidth: 760, margin: "0 auto", padding: "16px 14px 60px", color: "#202223" };
const GOLD = "#ffb020", RED = "#d72c0d";
const DIM = "rgba(0,0,0,.62)";
const pill = { background: DIM, color: "#fff", borderRadius: 22, padding: "7px 12px", fontSize: 14, fontWeight: 600, lineHeight: 1.2, whiteSpace: "nowrap" };
const round = (on) => ({ width: 52, height: 52, borderRadius: "50%", border: 0, background: on ? "#fff" : DIM, color: on ? "#111" : "#fff", font: "inherit", fontSize: 11, fontWeight: 700, cursor: "pointer", padding: 0 });
const big = (color) => ({ display: "block", width: "100%", minHeight: 60, border: 0, borderRadius: 14, background: color, color: color === GOLD ? "#231400" : "#fff", font: "inherit", fontSize: 20, fontWeight: 800, cursor: "pointer" });
const small = { minHeight: 44, padding: "0 14px", borderRadius: 12, border: "1px solid rgba(255,255,255,.45)", background: "transparent", color: "#fff", font: "inherit", fontSize: 15, fontWeight: 700, cursor: "pointer" };
const money = (v) => `$${Number(v || 0).toFixed(2)}`;

function waitForIce(pc, ms = 2500) {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === "complete") return resolve();
    const done = () => {
      pc.removeEventListener("icegatheringstatechange", check);
      resolve();
    };
    const check = () => pc.iceGatheringState === "complete" && done();
    pc.addEventListener("icegatheringstatechange", check);
    setTimeout(done, ms);
  });
}

// WHIP: send the camera to the video service and get its answer.
async function publishTo(pc, url) {
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  await waitForIce(pc);
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/sdp" }, body: pc.localDescription.sdp });
  if (!response.ok) throw new Error(`The video service refused the stream (${response.status}).`);
  await pc.setRemoteDescription({ type: "answer", sdp: strongStart(await response.text()) });
}

function Studio({ token }) {
  const [show, setShow] = useState(null);
  const [camera, setCamera] = useState("off");
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [facing, setFacing] = useState("environment"); // the back camera: it is the good one, and it points at the item
  const [sheet, setSheet] = useState("");
  const [signal, setSignal] = useState(0);
  const [picture, setPicture] = useState({ ranges: [], holdColor: false, light: false });
  const [held, setHeld] = useState(false);
  const [light, setLight] = useState(false);
  const [fit, setFit] = useState("cover");
  const [stopping, setStopping] = useState(false);
  const [now, setNow] = useState(0);
  const stageRef = useRef(null);
  const startedRef = useRef(0);
  const meterRef = useRef(null);
  const stepRef = useRef({ step: 0, bad: 0, good: 0 });
  const [muted, setMuted] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const pcRef = useRef(null);
  const beatRef = useRef(null);

  const call = useCallback(async (intent, extra = {}) => {
    const body = new URLSearchParams({ t: token, intent, ...extra });
    const response = await fetch("/api/studio", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: body.toString() });
    return response.json().catch(() => ({ ok: false, message: "No answer from the server." }));
  }, [token]);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(`/api/studio?t=${encodeURIComponent(token)}`, { cache: "no-store" });
      const json = await response.json();
      if (json.ok) setShow(json);
      else setMessage(json.message || "");
    } catch {
      /* the next check will try again */
    }
  }, [token]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 2500);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => () => {
    clearInterval(beatRef.current);
    clearInterval(meterRef.current);
    pcRef.current?.close();
    streamRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  useEffect(() => {
    if (!live) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [live]);

  // A phone that dims, locks or switches apps pauses the camera, and the show quietly dies. While live, ask the screen to stay
  // on; and when the host comes back to this page, if the camera was paused, turn it on again without stopping the show.
  useEffect(() => {
    if (!live) return undefined;
    let lock = null;
    const hold = async () => {
      try {
        if (navigator.wakeLock && document.visibilityState === "visible") lock = await navigator.wakeLock.request("screen");
      } catch {
        /* not supported or refused: the notice still tells the host to keep the screen on */
      }
    };
    const back = async () => {
      if (document.visibilityState !== "visible") return;
      hold();
      const video = streamRef.current?.getVideoTracks()[0];
      if (!video || video.readyState === "ended") await openCamera(facing);
    };
    hold();
    document.addEventListener("visibilitychange", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      lock?.release?.().catch(() => {});
    };
  }, [live, facing]);

  const refit = useCallback(() => {
    const v = videoRef.current, box = stageRef.current;
    if (v && box) setFit(fitFor(v.videoWidth, v.videoHeight, box.clientWidth, box.clientHeight));
  }, []);
  useEffect(() => {
    window.addEventListener("resize", refit);
    return () => window.removeEventListener("resize", refit);
  }, [refit]);

  useEffect(() => {
    if (!live) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [live]);

  // Tell the connection how good a picture to send. "maintain-resolution" keeps the detail and lets the motion slow down a little
  // when the signal dips; the meter below picks a smaller picture when the dip lasts.
  async function applyQuality() {
    const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === "video");
    if (!sender) return;
    const size = sender.track.getSettings();
    const params = sender.getParameters();
    if (!params.encodings?.length) params.encodings = [{}];
    Object.assign(params.encodings[0], sendingFor(stepRef.current.step, size.width, size.height), { maxFramerate: 30 });
    params.degradationPreference = "maintain-resolution";
    try {
      await sender.setParameters(params);
    } catch {
      /* an older browser: it keeps its own automatic quality */
    }
  }

  function watchSignal() {
    clearInterval(meterRef.current);
    stepRef.current = { step: 0, bad: 0, good: 0 };
    setSignal(0);
    const settled = Date.now() + 15000; // every connection needs a few seconds to reach full speed: that isn't a weak signal
    meterRef.current = setInterval(async () => {
      const pc = pcRef.current;
      if (!pc || pc.connectionState !== "connected" || Date.now() < settled) return;
      let kbps = NaN;
      (await pc.getStats()).forEach((r) => {
        if (r.type === "candidate-pair" && r.nominated && r.availableOutgoingBitrate) kbps = r.availableOutgoingBitrate / 1000;
      });
      const before = stepRef.current.step;
      stepRef.current = nextStep(stepRef.current, kbps);
      if (stepRef.current.step !== before) {
        setSignal(stepRef.current.step);
        await applyQuality();
      }
    }, 2000);
  }

  // The phone's own picture settings, where it lets a web page use them.
  function readPicture() {
    const track = streamRef.current?.getVideoTracks()[0];
    setPicture(pictureControls(track?.getCapabilities?.() || {}, track?.getSettings?.() || {}));
  }
  async function tune(change) {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [change] });
    } catch {
      setNotice("Your phone didn't allow that picture setting.");
    }
  }
  async function moveSlider(range, value) {
    setPicture((p) => ({ ...p, ranges: p.ranges.map((r) => (r.key === range.key ? { ...r, value } : r)) }));
    if (range.key === "colorTemperature") setHeld(true);
    await tune({ ...(range.mode ? { [range.mode]: "manual" } : {}), [range.key]: value });
  }
  async function toggleHold() {
    const next = !held;
    setHeld(next);
    await tune(holdColor(next, streamRef.current?.getVideoTracks()[0]?.getSettings?.().colorTemperature));
    readPicture();
  }
  async function toggleLight() {
    setLight(!light);
    await tune({ torch: !light });
  }

  async function openCamera(nextFacing = facing) {
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      const stream = await navigator.mediaDevices.getUserMedia({
        video: cameraRequest(nextFacing),
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      stream.getAudioTracks().forEach((t) => { t.enabled = !muted; });
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCamera("on");
      setMessage("");
      setHeld(false);
      setLight(false);
      readPicture();
      if (pcRef.current) {
        // already live: switch the picture without stopping the show
        for (const sender of pcRef.current.getSenders()) {
          const track = stream.getTracks().find((t) => t.kind === sender.track?.kind);
          if (track) await sender.replaceTrack(track);
        }
        await applyQuality(); // the other camera can have another size
      }
      return true;
    } catch {
      setCamera("error");
      setMessage("The camera or microphone could not be turned on. Allow access in your browser (the camera icon near the address), then try again.");
      return false;
    }
  }

  // Open the camera by itself, so the first thing the host sees is their own picture.
  const openedRef = useRef(false);
  useEffect(() => {
    if (openedRef.current) return;
    openedRef.current = true;
    openCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Messages clear themselves, so nothing keeps covering the picture.
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(""), 9000);
    return () => clearTimeout(timer);
  }, [notice]);

  // Stopping by accident ends the video for everybody, so the first tap only asks.
  useEffect(() => {
    if (!stopping) return undefined;
    const timer = setTimeout(() => setStopping(false), 4000);
    return () => clearTimeout(timer);
  }, [stopping]);

  async function flip() {
    const next = facing === "user" ? "environment" : "user";
    setFacing(next);
    await openCamera(next);
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !next; });
  }

  async function goLive() {
    setBusy(true);
    setMessage("");
    try {
      if (!streamRef.current && !(await openCamera())) return;
      await ensureLive(); // going live also starts the show, so the item buttons work
      const started = await call("start");
      if (!started.ok) {
        setMessage(started.message || "Could not start the video.");
        return;
      }
      pcRef.current?.close();
      const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }], bundlePolicy: "max-bundle" });
      pcRef.current = pc;
      streamRef.current.getTracks().forEach((track) => pc.addTransceiver(track, { direction: "sendonly" }));
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed" || pc.connectionState === "closed") {
          if (pcRef.current === pc) {
            clearInterval(beatRef.current);
            clearInterval(meterRef.current);
            setLive(false);
            setMessage("The video connection was lost. Press Go live to start again.");
          }
        }
      };
      await publishTo(pc, started.publishUrl);
      watchSignal();
      await applyQuality();
      startedRef.current = Date.now();
      setNow(startedRef.current);
      setLive(true);
      setNotice("Keep this page open and your phone's screen on while you're live. Locking the phone or switching apps can pause your video.");
      clearInterval(beatRef.current);
      beatRef.current = setInterval(() => call("beat"), 5000);
    } catch (error) {
      setMessage(error?.message || "Could not start the video. Please try again.");
      pcRef.current?.close();
      pcRef.current = null;
      setLive(false);
    } finally {
      setBusy(false);
    }
  }

  async function stopLive() {
    setBusy(true);
    setStopping(false);
    clearInterval(beatRef.current);
    clearInterval(meterRef.current);
    pcRef.current?.close();
    pcRef.current = null;
    setLive(false);
    await call("stop");
    setBusy(false);
  }

  // A show that has not started cannot sell anything. The Studio starts it for you, so no button ever looks dead.
  async function ensureLive() {
    if (show?.status !== "DRAFT") return true;
    const started = await call("start-show");
    setNotice(started.ok ? "" : started.message || "The show could not be started.");
    await refresh();
    return Boolean(started.ok);
  }

  async function startShowNow() {
    setBusy(true);
    try {
      await ensureLive();
    } catch {
      setNotice("Connection problem. Check your signal and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resumeNow() {
    setBusy(true);
    try {
      const result = await call("resume");
      setNotice(result.ok ? "" : result.message || "Could not resume the show.");
      await refresh();
    } catch {
      setNotice("Connection problem. Check your signal and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function control(intent, extra) {
    setBusy(true);
    try {
      if (!(await ensureLive())) return;
      const result = await call(intent, extra);
      setNotice(result.ok ? result.message || "" : result.message || "That did not work.");
      await refresh();
    } catch {
      setNotice("Connection problem. Check your signal and try again.");
    } finally {
      setBusy(false); // a dropped connection can never leave the buttons stuck
    }
  }

  const open = show?.drops.find((d) => d.status === "OPEN");
  const ended = show?.status === "ENDED";
  const waiting = (show?.drops || []).filter((d) => d.status === "QUEUED" && d.claimed < d.quantity);
  const closeSheet = <button type="button" onClick={() => setSheet("")} style={{ ...small, minHeight: 40 }}>Done</button>;
  return (
    <div ref={stageRef} style={{ position: "fixed", inset: 0, height: "100dvh", background: "#000", color: "#fff", overflow: "hidden", fontFamily: page.fontFamily }}>
      <style>{`@media (min-width:900px),(orientation:landscape){.st-panel{left:auto!important;right:76px!important;bottom:16px!important;width:min(380px,46vw)}}`}</style>
      <video ref={videoRef} autoPlay playsInline muted onLoadedMetadata={refit} onResize={refit} data-testid="preview" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: fit, transform: facing === "user" ? "scaleX(-1)" : "none" }} />
      {camera !== "on" && (
        <div style={{ position: "absolute", inset: "0 0 240px", display: "grid", placeContent: "center", justifyItems: "center", gap: 14, padding: 24, textAlign: "center" }}>
          <div>{camera === "error" ? "Your camera is off" : "Turning on your camera..."}</div>
          {camera === "error" && <button type="button" style={{ ...big(GOLD), width: "auto", padding: "0 22px" }} onClick={() => openCamera()}>Turn on camera</button>}
        </div>
      )}

      <div style={{ position: "absolute", top: "max(12px, env(safe-area-inset-top))", left: 12, right: 12, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <span style={{ ...pill, background: live ? RED : DIM }}>{live ? `LIVE ${clock(now - startedRef.current)}` : "Not live"}</span>
          {live && <span style={pill}>{STEPS[signal].name}</span>}
          {show && soldTotal(show.drops) > 0 && <span style={pill}>{money(soldTotal(show.drops))} sold</span>}
          {show && show.buyers > 0 && <span style={pill}>{show.buyers} buying</span>}
        </div>
        {live && <button type="button" id="stop-live" disabled={busy} onClick={() => (stopping ? stopLive() : setStopping(true))} style={{ ...pill, border: 0, minHeight: 36, font: "inherit", fontSize: 14, fontWeight: 700, cursor: "pointer", background: stopping ? RED : DIM }}>{stopping ? "Tap again to stop" : "Stop"}</button>}
      </div>

      {camera === "on" && !sheet && (
        <div style={{ position: "absolute", right: 12, top: "max(64px, calc(env(safe-area-inset-top) + 52px))", display: "grid", gap: 10 }}>
          <button type="button" style={round(false)} onClick={flip} aria-label="Flip camera">Flip</button>
          <button type="button" style={round(muted)} onClick={toggleMute} aria-pressed={muted}>{muted ? "Muted" : "Mute"}</button>
          <button type="button" style={round(false)} onClick={() => { readPicture(); setSheet("picture"); }}>Picture</button>
        </div>
      )}

      {message && <div role="status" style={{ position: "absolute", left: 12, right: 76, top: "max(64px, calc(env(safe-area-inset-top) + 52px))", background: "#8e1f0b", borderRadius: 12, padding: "10px 12px", fontWeight: 600 }}>{message}</div>}

      <div className="st-panel" style={{ position: "absolute", left: 10, right: 10, bottom: "max(10px, env(safe-area-inset-bottom))", background: "rgba(0,0,0,.7)", borderRadius: 18, padding: 14, maxHeight: "62dvh", overflowY: "auto", boxSizing: "border-box" }}>
        {notice && <div role="status" style={{ color: "#ffd48a", fontWeight: 600, marginBottom: 10, fontSize: 14 }}>{notice}</div>}
        {sheet === "picture" ? (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}><strong style={{ fontSize: 18 }}>Picture</strong>{closeSheet}</div>
            {picture.ranges.map((r) => (
              <label key={r.key} style={{ display: "block", margin: "12px 0", fontWeight: 600 }}>{r.label}
                <input type="range" min={r.min} max={r.max} step={r.step} value={r.value} onChange={(e) => moveSlider(r, Number(e.target.value))} style={{ display: "block", width: "100%", height: 34, accentColor: GOLD }} />
              </label>
            ))}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {picture.holdColor && <button type="button" aria-pressed={held} style={{ ...small, ...(held ? { background: "#fff", color: "#111" } : {}) }} onClick={toggleHold}>{held ? "Color is held still" : "Hold the color still"}</button>}
              {picture.light && <button type="button" aria-pressed={light} style={{ ...small, ...(light ? { background: "#fff", color: "#111" } : {}) }} onClick={toggleLight}>{light ? "Light is on" : "Light"}</button>}
            </div>
            {!picture.ranges.length && !picture.holdColor && !picture.light && <p style={{ margin: 0 }}>This phone or browser doesn&rsquo;t let a web page change the picture. On Android, Chrome gives you the most control.</p>}
          </>
        ) : sheet === "items" && show ? (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}><strong style={{ fontSize: 18 }}>Items</strong>{closeSheet}</div>
            {show.status === "DRAFT" && (
              <div style={{ marginBottom: 10 }}>
                <strong>The show has not started yet.</strong> It starts by itself when you go live or open an item.
                <div style={{ marginTop: 8 }}><button type="button" style={small} disabled={busy} onClick={startShowNow}>Start the show</button></div>
              </div>
            )}
            {show.drops.map((d) => (
              <div key={d.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 0", borderTop: "1px solid rgba(255,255,255,.18)" }}>
                {d.imageUrl && <img src={d.imageUrl} alt="" style={{ width: 46, height: 46, objectFit: "cover", borderRadius: 8, flex: "none" }} />}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, overflowWrap: "anywhere" }}>{d.title}</div>
                  <div style={{ fontSize: 13, color: "#d0d0d0" }}>{money(d.price)} {"\u00B7"} {d.claimed} of {d.quantity} claimed{d.status === "OPEN" ? " \u00B7 up now" : d.status === "CLOSED" ? " \u00B7 closed" : ""}</div>
                </div>
                {!ended && d.status !== "OPEN" && d.claimed < d.quantity && <button type="button" style={small} disabled={busy} onClick={() => control("go", { dropId: d.id })}>Show it</button>}
              </div>
            ))}
            {show.room && <div style={{ fontSize: 13, marginTop: 12, overflowWrap: "anywhere" }}>Shoppers watch here: <a href={show.room} target="_blank" rel="noreferrer" style={{ color: "#9ecbff" }}>{show.room}</a></div>}
          </>
        ) : (
          <>
            {ended ? (
              <>
                <strong>This show has ended.</strong>
                <div style={{ margin: "4px 0 12px" }}>To keep selling, resume it.</div>
                <button type="button" style={big(GOLD)} disabled={busy} onClick={resumeNow}>Resume the show</button>
              </>
            ) : (
              <>
                {open ? (
                  <div style={{ marginBottom: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
                      <span style={{ fontWeight: 800, fontSize: 18, overflowWrap: "anywhere" }}>{open.title}</span>
                      <span style={{ fontWeight: 800, fontSize: 22 }}>{money(open.price)}</span>
                    </div>
                    <div style={{ color: open.claimed >= open.quantity ? "#ffd48a" : "#a8e6c4", fontWeight: 600 }}>{open.claimed >= open.quantity ? "Sold out!" : `Up now \u00B7 ${open.quantity - open.claimed} left`}{open.claimed > 0 && open.claimed < open.quantity ? ` \u00B7 ${open.claimed} claimed` : ""}</div>
                  </div>
                ) : (
                  <div style={{ marginBottom: 12, fontWeight: 600 }}>{!show ? "Loading your show..." : live ? "No item is up." : show.title}</div>
                )}
                {!live && <button type="button" id="go-live" style={big(RED)} disabled={busy || !show} onClick={goLive}>{busy ? "One moment..." : "Go live"}</button>}
                {live && waiting.length > 0 && <button type="button" style={big(GOLD)} disabled={busy} onClick={() => control("next")}>{open || show.drops.some((d) => d.status === "CLOSED") ? "Next item" : "Show the first item"}</button>}
                {live && !waiting.length && open && <button type="button" style={big(GOLD)} disabled={busy} onClick={() => control("close")}>Close the last item</button>}
                {live && !waiting.length && !open && <div style={{ color: "#d0d0d0" }}>That was the last item. Press Stop when you&rsquo;re done.</div>}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginTop: 10 }}>
                  <span style={{ fontSize: 14, color: "#d0d0d0", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{waiting[0] ? `Next: ${waiting[0].title}, ${money(waiting[0].price)}` : ""}</span>
                  <span style={{ display: "flex", gap: 8, flex: "none" }}>
                    {live && open && waiting.length > 0 && <button type="button" style={small} disabled={busy} onClick={() => control("close")}>Close it</button>}
                    <button type="button" style={small} disabled={!show} onClick={() => setSheet("items")}>Items ({show?.drops.length || 0})</button>
                  </span>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function LiveStudio() {
  const data = useLoaderData();
  if (data.state === "expired") {
    return <div style={page}><h1>This Studio link has expired</h1><p>Open Live Drops in your Shopify app and press <strong>Open Live Studio</strong> again.</p></div>;
  }
  if (data.state === "off") {
    return <div style={page}><h1>Built-in video is part of the Inferno plan</h1><p>Upgrade in the app under Plans, then open the Live Studio again.</p></div>;
  }
  return <Studio token={data.token} />;
}
