import { useEffect, useRef, useState } from "react";
import { Form, useActionData, useLoaderData, useNavigation, useSubmit } from "react-router";
import { authenticate } from "../shopify.server";
import { calendarAllowed, calendarRules, deleteCalendarEvent, getCalendar, previewKey, saveCalendarEvent, saveCalendarSettings, showCalendarEvent } from "../calendar.server";
import { drawText, readText } from "../calendar-text";
import { MEDIA_SCOPES, mediaAllowed, mediaFor } from "../calendar-media.server";
import { checkUpload } from "../calendar-media";
import { giveawayPage } from "../giveaways.server";
import { addToMainMenu, findInMenus } from "../store-menu.server";
import { KINDS, MAX_NOTES, REPEATS, dayIn, occurrences, addDays, timeLabel, validZone, kindAllowed, eventsForPlan } from "../calendar-core";

async function storeZone(admin) {
  try {
    const res = await admin.graphql(`#graphql
      query CalendarZone { shop { ianaTimezone } }`);
    return validZone((await res.json())?.data?.shop?.ianaTimezone);
  } catch (error) {
    console.error("[calendar] time zone lookup failed:", error?.message || error);
    return null;
  }
}

const PATH = "/apps/hellfire-auctions/calendar";

export const loader = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  if (!calendarAllowed(shop)) throw new Response("Not found", { status: 404 });
  const [{ settings, events }, rules, zone, menu, canUpload] = await Promise.all([getCalendar(shop), calendarRules(shop), storeZone(admin), findInMenus(admin, PATH), mediaAllowed(admin).catch(() => false)]);
  if (zone && zone !== settings.timezone) {
    await saveCalendarSettings(shop, { timezone: zone });
    settings.timezone = zone;
  }
  const today = dayIn(new Date(), settings.timezone);
  const media = await mediaFor(shop, events.map((e) => e.mediaId));
  // On a smaller plan than before, some saved events wait until the store moves back up.
  const shown = new Set(eventsForPlan(events.map((e) => ({ ...e, hidden: false })), rules).map((e) => e.id));
  const rows = events.map((e) => ({ ...e, waiting: !shown.has(e.id), media: media.get(e.mediaId) || null, next: occurrences(e, today, addDays(today, 800))[0] || null }));
  const upcoming = rows.filter((e) => e.next).sort((a, b) => (a.next + (a.startTime || "") < b.next + (b.startTime || "") ? -1 : 1));
  const past = rows.filter((e) => !e.next).reverse();
  const page = `https://${shop}${PATH}`;
  return { rules, menu, canUpload, scopes: MEDIA_SCOPES, giveaways: giveawayPage(shop), settings, upcoming, past, today, page, preview: `${page}?preview=${previewKey(shop)}` };
};

export const action = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  if (!calendarAllowed(shop)) throw new Response("Not found", { status: 404 });
  const form = await request.formData();
  const intent = String(form.get("intent") || "");
  if (intent === "event") {
    const id = String(form.get("id") || "");
    const r = await saveCalendarEvent(shop, id, Object.fromEntries(form));
    return r.error ? { error: r.error } : { message: `"${r.event.title}" is ${r.event.hidden ? "saved and hidden. Only you can see it" : id ? "updated" : "on the calendar"}.`, saved: Date.now() };
  }
  if (intent === "delete") {
    await deleteCalendarEvent(shop, String(form.get("id") || ""));
    return { message: "Event deleted.", saved: Date.now() };
  }
  if (intent === "show") {
    const show = form.get("show") === "1";
    await showCalendarEvent(shop, String(form.get("id") || ""), show);
    return { message: show ? "That event is showing on the calendar now." : "That event is hidden. Only you can see it." };
  }
  if (intent === "power") {
    const enabled = form.get("enabled") === "1";
    await saveCalendarSettings(shop, { enabled });
    return { message: enabled ? "The calendar is on. Customers can open it now." : "The calendar is off. Your events are kept." };
  }
  if (intent === "menu") {
    const { settings } = await getCalendar(shop);
    return addToMainMenu(admin, { title: settings.heading, path: PATH });
  }
  if (intent === "settings") {
    await saveCalendarSettings(shop, { heading: form.get("heading"), intro: form.get("intro"), ...((await calendarRules(shop)).extras ? { showAuctions: form.get("showAuctions") === "1" } : {}) });
    return { message: "Saved." };
  }
  return { error: "Unknown action." };
};

const field = { display: "grid", gap: 6, fontSize: 14, color: "#4a5560" };
const input = { font: "inherit", fontSize: 16, color: "#1f2a33", padding: "11px 12px", border: "1px solid #b5bfc7", borderRadius: 6, background: "#fff", width: "100%", boxSizing: "border-box", minHeight: 46 };
const pair = { display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" };
const kindOf = (key) => KINDS.find((k) => k.key === key) || KINDS[0];
const dayText = (day) => new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });

const TOOLS = [
  ["undo", "Undo", "↶"], ["redo", "Redo", "↷"], ["bold", "Bold", <b key="b">B</b>], ["italic", "Italic", <i key="i">I</i>],
  ["justifyLeft", "Align left", "Left"], ["justifyCenter", "Center", "Center"],
];

// The description box: type or paste names one per line, with bold, italic and centering.
export function DescriptionBox({ value }) {
  const box = useRef(null);
  const [text, setText] = useState(value || "");
  useEffect(() => {
    drawText(box.current, value || "");
  }, [value]);
  const read = () => setText(readText(box.current));
  const press = (command) => {
    box.current.focus();
    document.execCommand("defaultParagraphSeparator", false, "div");
    document.execCommand(command, false, null);
    read();
  };
  return (
    <div style={field}>
      <span id="cal-desc">Event description</span>
      <div style={{ border: "1px solid #b5bfc7", borderRadius: 6, background: "#fff", overflow: "hidden" }}>
        <div role="toolbar" aria-label="Text style" style={{ display: "flex", flexWrap: "wrap", borderBottom: "1px solid #b5bfc7" }}>
          {TOOLS.map(([command, name, face]) => (
            <button key={command} type="button" aria-label={name} title={name} onMouseDown={(e) => e.preventDefault()} onClick={() => press(command)}
              style={{ font: "inherit", fontSize: 16, color: "#1f2a33", minWidth: 44, height: 44, padding: "0 10px", border: 0, background: "transparent", cursor: "pointer" }}>{face}</button>
          ))}
        </div>
        <div ref={box} contentEditable spellCheck={false} suppressContentEditableWarning role="textbox" aria-multiline="true" aria-labelledby="cal-desc" tabIndex={0}
          onInput={read} onBlur={read}
          onPaste={(e) => {
            e.preventDefault();
            document.execCommand("insertText", false, e.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n"));
            read();
          }}
          style={{ minHeight: 260, maxHeight: 520, overflowY: "auto", padding: 14, fontSize: 16, lineHeight: 1.5, color: "#1f2a33", overflowWrap: "anywhere" }} />
      </div>
      <input type="hidden" name="notes" value={text} />
      {text.length > MAX_NOTES ? <span style={{ color: "#b3261e" }}>This is too long to save. Split it into two events.</span> : null}
    </div>
  );
}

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

function MediaBox({ event, canUpload, scopes, onBusy }) {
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
      <span style={{ fontSize: 14, color: "#4a5560" }}>Picture or short video (optional)</span>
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

const PlansLink = ({ children }) => <s-link href="/app/plans">{children}</s-link>;

export function EventForm({ event, today, busy, onCancel, canUpload, scopes, rules }) {
  const isEdit = Boolean(event?.id);
  const [allDay, setAllDay] = useState(event ? !event.startTime : false);
  const [start, setStart] = useState(event?.startDay || today);
  const [end, setEnd] = useState(event?.endDay || today);
  const [repeat, setRepeat] = useState(event?.repeat || "NONE");
  const [kind, setKind] = useState(event?.kind || "EVENT");
  const [picked, setPicked] = useState(Boolean(event));
  const [uploading, setUploading] = useState(false);
  const title = (e) => {
    if (!picked) setKind(/\bship/i.test(e.target.value) ? "SHIPPING" : "EVENT"); // "Shipping OUT Monday" gets the shipping color by itself
  };
  const moveStart = (day) => {
    if (end === start || end < day) setEnd(day);
    setStart(day);
  };
  return (
    <Form method="post" style={{ display: "grid", gap: 20, maxWidth: 640 }}>
      <input type="hidden" name="intent" value="event" />
      <input type="hidden" name="id" value={event?.id || ""} />
      <label style={field}>Event title<input style={input} name="title" maxLength={100} required defaultValue={event?.title || ""} onInput={title} placeholder="Weekend sale, shipping day, live show" /></label>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", justifyContent: "space-between" }}>
        <strong style={{ fontSize: 16 }}>Event Duration</strong>
        <label style={{ fontSize: 15, display: "flex", gap: 8, alignItems: "center", minHeight: 44 }}>
          <input style={{ width: 20, height: 20 }} type="checkbox" name="allDay" value="1" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> All day / no time
        </label>
      </div>
      <div style={pair}>
        <label style={field}>Start date<input style={input} type="date" name="startDay" required value={start} onChange={(e) => moveStart(e.target.value)} /></label>
        {allDay ? null : <label style={field}>Start time<input style={input} type="time" name="startTime" required defaultValue={event?.startTime || "08:30"} /></label>}
      </div>
      <div style={pair}>
        <label style={field}>End date<input style={input} type="date" name="endDay" required value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        {allDay ? null : <label style={field}>End time<input style={input} type="time" name="endTime" defaultValue={event ? event.endTime || "" : "16:30"} /></label>}
      </div>
      {rules.extras ? <details open={repeat !== "NONE" || undefined}>
        <summary style={{ cursor: "pointer", fontSize: 16, padding: "8px 0" }}>Is this a recurring event?</summary>
        <div style={{ ...pair, marginTop: 10 }}>
          <label style={field}>Repeats
            <select style={input} name="repeat" value={repeat} onChange={(e) => setRepeat(e.target.value)}>{REPEATS.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select>
          </label>
          {repeat === "NONE" ? null : <label style={field}>Stop repeating after (optional)<input style={input} type="date" name="repeatUntil" defaultValue={event?.repeatUntil || ""} /></label>}
        </div>
      </details> : null}

      <strong style={{ fontSize: 16, borderTop: "1px solid #dfe3e8", paddingTop: 20 }}>Event Details</strong>
      <label style={field}>Event location<input style={input} name="location" maxLength={200} defaultValue={event?.location || ""} placeholder="Enter an event location (optional)" /></label>
      <DescriptionBox value={event?.notes || ""} />

      {rules.extras
        ? <MediaBox event={event} canUpload={canUpload} scopes={scopes} onBusy={setUploading} />
        : <s-paragraph>Pictures, videos, links and repeating events come with the paid plans. <PlansLink>See plans</PlansLink></s-paragraph>}
      <div style={pair}>
        <label style={field}>Tag color
          <select style={input} name="kind" value={kind} onChange={(e) => { setPicked(true); setKind(e.target.value); }}>{KINDS.map((k) => <option key={k.key} value={k.key} disabled={!kindAllowed(k.key, rules) && k.key !== event?.kind}>{k.label}{kindAllowed(k.key, rules) ? "" : " (Inferno plan)"}</option>)}</select>
        </label>
        {rules.extras ? <label style={field}>Link (optional)<input style={input} name="link" maxLength={500} defaultValue={event?.link || ""} placeholder="A page to send people to" /></label> : null}
      </div>
      <label style={field}>On the calendar
        <select style={input} name="hidden" defaultValue={event?.hidden ? "1" : "0"}><option value="0">Show: customers can see it</option><option value="1">Hide: only I can see it</option></select>
      </label>
      <div style={{ display: "flex", gap: 8 }}>
        <s-button type="submit" variant="primary" disabled={busy || uploading || undefined}>{isEdit ? "Save event" : "Create event"}</s-button>
        <s-button onClick={onCancel}>Cancel</s-button>
      </div>
    </Form>
  );
}

function Switch({ on, name, busy, onFlip }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={`Show ${name} on the calendar`} disabled={busy} onClick={onFlip}
      style={{ font: "inherit", fontSize: 14, display: "flex", alignItems: "center", gap: 8, minHeight: 44, minWidth: 96, padding: 0, border: 0, background: "none", color: "#1f2a33", cursor: "pointer" }}>
      <span style={{ width: 40, height: 24, borderRadius: 12, padding: 3, boxSizing: "border-box", background: on ? "#15803d" : "#7a858e", display: "flex", justifyContent: on ? "flex-end" : "flex-start" }}>
        <span style={{ width: 18, height: 18, borderRadius: "50%", background: "#fff" }} />
      </span>
      {on ? "Showing" : "Hidden"}
    </button>
  );
}

export function EventRow({ e, busy, onEdit, onCopy }) {
  const submit = useSubmit();
  const [sure, setSure] = useState(false);
  const span = e.startDay === e.endDay ? "" : ` (${Math.round((Date.parse(e.endDay) - Date.parse(e.startDay)) / 86400000) + 1} days)`;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", padding: "12px 0", borderTop: "1px solid #e3e3e3" }}>
      <Switch on={!e.hidden} name={e.title} busy={busy} onFlip={() => submit({ intent: "show", id: e.id, show: e.hidden ? "1" : "0" }, { method: "post" })} />
      <span style={{ background: kindOf(e.kind).color, color: "#fff", borderRadius: 6, padding: "3px 8px", fontSize: 12, fontWeight: 600 }}>{kindOf(e.kind).label}</span>
      <div style={{ flex: "1 1 220px", minWidth: 0 }}>
        <div style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{e.title}{e.hidden ? " (hidden)" : ""}{e.waiting ? " (saved, but not part of your plan)" : ""}</div>
        <div style={{ fontSize: 14 }}>{dayText(e.next || e.startDay)}{span}, {timeLabel(e)}{e.media && !e.media.ready ? (e.media.failed ? ". Shopify couldn't use that file: edit this event and add another" : ". Shopify is getting the video ready") : ""}{e.repeat === "NONE" ? "" : `. ${REPEATS.find((r) => r.key === e.repeat)?.label}`}</div>
      </div>
      {e.media?.thumb ? <img src={e.media.thumb} alt="" style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 6 }} /> : null}
      <s-button onClick={() => onEdit(e)}>Edit</s-button>
      <s-button onClick={() => onCopy(e)}>Copy</s-button>
      {sure
        ? <><s-button tone="critical" disabled={busy || undefined} onClick={() => submit({ intent: "delete", id: e.id }, { method: "post" })}>Yes, delete it</s-button><s-button onClick={() => setSure(false)}>Keep it</s-button></>
        : <s-button onClick={() => setSure(true)}>Delete</s-button>}
    </div>
  );
}

export default function Calendar() {
  const { rules, menu, canUpload, scopes, giveaways, settings, upcoming, past, today, page, preview } = useLoaderData();
  const result = useActionData();
  const submit = useSubmit();
  const busy = useNavigation().state !== "idle";
  const [form, setForm] = useState(null); // null = the list; { event } = the form (event is null for a new one)
  const saved = result?.saved;
  useEffect(() => {
    if (saved) setForm(null);
  }, [saved]);
  const open = (event) => {
    setForm({ event, key: Date.now() });
    window.scrollTo?.({ top: 0 });
  };
  // The same event again, a week later: new dates, same title, times and description, ready to change.
  const copy = (e) => open({ ...e, id: null, startDay: addDays(e.startDay, 7), endDay: addDays(e.endDay, 7), repeat: "NONE", repeatUntil: null });
  const banners = (
    <>
      {result?.message ? <s-banner tone="success">{result.message}</s-banner> : null}
      {result?.error ? <s-banner tone="critical">{result.error}</s-banner> : null}
    </>
  );

  if (form) {
    return (
      <s-page heading={form.event?.id ? `Edit Event - ${form.event.title}` : "Create Event"}>
        {result?.error ? <s-banner tone="critical">{result.error}</s-banner> : null}
        <s-section>
          <EventForm rules={rules} canUpload={canUpload} scopes={scopes} key={form.key} event={form.event} today={today} busy={busy} onCancel={() => setForm(null)} />
          <s-paragraph>Times are your store&rsquo;s time ({settings.timezone}).</s-paragraph>
        </s-section>
      </s-page>
    );
  }

  const row = (e) => <EventRow key={e.id} e={e} busy={busy} onEdit={open} onCopy={copy} />;
  return (
    <s-page heading="Calendar (beta)">
      {banners}
      <s-section heading="Events">
        <div style={{ margin: "4px 0 14px" }}><s-button variant="primary" onClick={() => open(null)}>Create event</s-button></div>
        {rules.perMonth ? <s-paragraph>The free plan holds {rules.perMonth} events in each month. Paid plans hold as many as you like. <PlansLink>See plans</PlansLink></s-paragraph> : null}
        {giveaways ? <s-paragraph>Giveaways you set up on your <s-link href={giveaways} target="_blank">games page</s-link> go on the calendar by themselves. No need to add them here.</s-paragraph> : null}
        {upcoming.length ? upcoming.map(row) : <s-paragraph>Nothing coming up yet.</s-paragraph>}
      </s-section>

      {past.length ? <s-section heading="Past events">{past.slice(0, 30).map(row)}</s-section> : null}

      <s-section heading={settings.enabled ? "The calendar is ON" : "The calendar is off"}>
        <s-paragraph>{settings.enabled ? menu?.found ? `Customers can open it from your store's menu, or at this address:` : "Customers can open it at this address. Put it in your store's menu so they can find it:" : "Only you can see it, with the preview button. Turn it on when you like how it looks."}</s-paragraph>
        {settings.enabled ? <s-paragraph>{page}</s-paragraph> : null}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
          {settings.enabled && menu && !menu.found ? <s-button variant="primary" disabled={busy || undefined} onClick={() => submit({ intent: "menu" }, { method: "post" })}>Add it to my store&rsquo;s menu</s-button> : null}
          <s-button href={settings.enabled ? page : preview} target="_blank">{settings.enabled ? "Open the calendar" : "Preview the calendar"}</s-button>
          {settings.enabled ? <s-button href={preview} target="_blank">Preview with hidden events</s-button> : null}
          <s-button variant={settings.enabled ? undefined : "primary"} disabled={busy || undefined} onClick={() => submit({ intent: "power", enabled: settings.enabled ? "0" : "1" }, { method: "post" })}>
            {settings.enabled ? "Turn the calendar off" : "Turn the calendar on"}
          </s-button>
        </div>
      </s-section>

      <s-section heading="How the page looks">
        <Form method="post" style={{ display: "grid", gap: 14, maxWidth: 640 }}>
          <input type="hidden" name="intent" value="settings" />
          <label style={field}>Page title<input style={input} name="heading" maxLength={80} defaultValue={settings.heading} /></label>
          <label style={field}>Words under the title (optional)<textarea style={{ ...input, minHeight: 70 }} name="intro" maxLength={600} defaultValue={settings.intro} /></label>
          {rules.extras ? <label style={{ fontSize: 15, display: "flex", gap: 8, alignItems: "center" }}>
            <input style={{ width: 20, height: 20 }} type="checkbox" name="showAuctions" value="1" defaultChecked={settings.showAuctions} /> Show the days my auctions end, by itself
          </label> : <s-paragraph>Paid plans can also show the days your auctions end, by itself.</s-paragraph>}
          <div><s-button type="submit" disabled={busy || undefined}>Save</s-button></div>
        </Form>
      </s-section>
    </s-page>
  );
}
