import { useRef, useState } from "react";
import { checkUpload } from "./calendar-media";

// The "Add a picture or video" box, used by the calendar and by giveaways.
// Phone photos can be larger than Shopify takes, so a picture is made at most 2000 pixels wide first.
async function smaller(file) {
  try {
    const pic = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, 2000 / Math.max(pic.width, pic.height));
    if (file.type === "image/gif" || (k === 1 && file.size < 3e6)) return file;
    const c = Object.assign(document.createElement("canvas"), { width: Math.round(pic.width * k), height: Math.round(pic.height * k) });
    c.getContext("2d").drawImage(pic, 0, 0, c.width, c.height);
    const blob = await new Promise((done) => c.toBlob(done, "image/jpeg", 0.9));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file; // a kind this browser can't open (HEIC): Shopify can
  }
}

async function step(fields) {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.append(k, v);
  const res = await fetch("/app/calendar-upload", { method: "POST", body });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.error) throw new Error(json?.error || "The upload didn't go through. Please try again.");
  return json;
}

function send(target, file, onPart) {
  return new Promise((done, fail) => {
    const body = new FormData();
    for (const p of target.parameters) body.append(p.name, p.value);
    body.append("file", file, file.name);
    const x = new XMLHttpRequest();
    x.open("POST", target.url);
    x.upload.onprogress = (e) => e.lengthComputable && onPart(Math.round((e.loaded / e.total) * 100));
    x.onload = () => (x.status >= 200 && x.status < 300 ? done() : fail(new Error("The upload was refused. Please try again.")));
    x.onerror = () => fail(new Error("The upload stopped. Check your internet and try again."));
    x.send(body);
  });
}

export function MediaBox({ event, canUpload, scopes, onBusy, label = "Picture or short video (optional)" }) {
  const [id, setId] = useState(event?.mediaId || "");
  const [seen, setSeen] = useState(event?.media ? { url: event.media.video || event.media.media, video: Boolean(event.media.video) } : null);
  const [allowed, setAllowed] = useState(canUpload);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [part, setPart] = useState(null);
  const file = useRef(null);
  async function press() {
    setError("");
    if (allowed) return file.current?.click();
    try {
      // eslint-disable-next-line no-undef
      const r = await shopify.scopes.request(scopes);
      if (r?.result !== "granted-all") return setError("Without that permission a picture or video can't be added. Everything else works.");
      setAllowed(true);
      setNote("All set. Press the button again to choose your picture or video.");
    } catch (e) {
      setError("Shopify couldn't show the permission request: " + (e?.message || e));
    }
  }
  async function chosen(e) {
    let f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setError("");
    setNote("");
    if (f.type.startsWith("image/")) f = await smaller(f);
    const check = checkUpload({ type: f.type, size: f.size });
    if (check.error) return setError(check.error);
    const before = { id, seen };
    const video = check.resource === "VIDEO";
    setSeen({ url: URL.createObjectURL(f), video });
    setPart(0);
    onBusy(true);
    try {
      const { target, resource } = await step({ step: "start", name: f.name, type: f.type, size: f.size });
      await send(target, f, setPart);
      const made = await step({ step: "finish", source: target.resourceUrl, resource, alt: document.querySelector("input[name=title]")?.value || "" });
      setId(made.id);
      setNote(video ? "Video added. Shopify needs a minute or two to get it ready for customers." : "Picture added.");
    } catch (err) {
      setSeen(before.seen);
      setId(before.id);
      setError(err?.message || "The upload didn't go through. Please try again.");
    } finally {
      setPart(null);
      onBusy(false);
    }
  }
  const look = { width: 200, maxWidth: "100%", maxHeight: 240, objectFit: "contain", borderRadius: 8, background: "#000" };
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <span style={{ fontSize: 14, color: "#4a5560" }}>{label}</span>
      <input type="hidden" name="mediaId" value={id} />
      <input ref={file} type="file" accept="image/*,video/mp4,video/quicktime" onChange={chosen} style={{ display: "none" }} aria-label="Choose a picture or video" />
      {seen?.url ? (seen.video ? <video src={seen.url} style={look} controls muted playsInline /> : <img src={seen.url} alt="" style={look} />) : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <s-button onClick={press} disabled={part != null || undefined}>{seen || id ? "Change it" : "Add a picture or video"}</s-button>
        {(seen || id) && part == null ? <s-button onClick={() => { setId(""); setSeen(null); setNote(""); }}>Remove</s-button> : null}
        {part != null ? <span role="status" style={{ fontSize: 14 }}>{part < 100 ? `Uploading ${part}%` : "Almost done"}</span> : null}
      </div>
      {note ? <span role="status" style={{ fontSize: 14, color: "#15803d" }}>{note}</span> : null}
      {error ? <span role="alert" style={{ fontSize: 14, color: "#b3261e" }}>{error}</span> : null}
    </div>
  );
}
