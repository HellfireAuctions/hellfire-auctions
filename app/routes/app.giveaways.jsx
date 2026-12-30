import { useEffect, useRef, useState } from "react";
import { Form, useActionData, useFetcher, useLoaderData, useNavigation, useSubmit } from "react-router";
import { authenticate } from "../shopify.server";
import { MEDIA_SCOPES, mediaAllowed, mediaFor } from "../calendar-media.server";
import { deleteDraw, drawsAllowed, drawsPaid, entrantNames, listDraws, passOn, playNow, quickDraw, removeEntry, saveDraw } from "../draws.server";
import { addToMainMenu, findInMenus } from "../store-menu.server";
import { validZone } from "../calendar-core";
import { DRAW_GAMES, GAPS, MAX_WINNERS, RACE_SECONDS, firstTimes } from "../draws-core";
import { drawPlayer } from "../draw-player";
import { MediaBox } from "../media-box";

const PATH = "/apps/hellfire-auctions/giveaway";

async function storeZone(admin) {
  try {
    const res = await admin.graphql(`#graphql
      query GiveawayZone { shop { ianaTimezone } }`);
    return validZone((await res.json())?.data?.shop?.ianaTimezone);
  } catch (error) {
    console.error("[giveaways] time zone lookup failed:", error?.message || error);
    return validZone(null);
  }
}

export const loader = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  if (!drawsAllowed(shop)) throw new Response("Not found", { status: 404 });
  const names = new URL(request.url).searchParams.get("names");
  if (names) return { names: await entrantNames(shop, names) };
  const [paid, tz, list, menu, canUpload] = await Promise.all([drawsPaid(shop), storeZone(admin), listDraws(shop), findInMenus(admin, PATH).catch(() => null), mediaAllowed(admin).catch(() => false)]);
  const media = await mediaFor(shop, list.map((g) => g.mediaId)).catch(() => new Map());
  const page = `https://${shop}${PATH}`, now = Date.now();
  return { paid, tz, menu, canUpload, scopes: MEDIA_SCOPES, page, store: shop.replace(".myshopify.com", ""), first: firstTimes(tz), now, list: list.map((g) => ({ ...g, media: media.get(g.mediaId) || null })) };
};

export const action = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  if (!drawsAllowed(shop)) throw new Response("Not found", { status: 404 });
  const form = await request.formData(), intent = String(form.get("intent") || ""), id = String(form.get("id") || "");
  const said = (r, message) => (r.error ? { error: r.error } : { message, saved: Date.now() });
  if (intent === "save") return said(await saveDraw(shop, id, Object.fromEntries(form), await storeZone(admin)), id ? "Giveaway saved." : "Your giveaway is open. Shoppers can enter now.");
  if (intent === "quick") return quickDraw(shop, Object.fromEntries(form));
  if (intent === "play") return said(await playNow(shop, id), "It's playing now. Open the giveaway page to watch.");
  if (intent === "next") return said(await passOn(shop, id, String(form.get("key") || "")), "The prize goes to the next in line. If they entered on your store, they get the winner's email.");
  if (intent === "remove") { await removeEntry(shop, id, String(form.get("key") || "")); return { message: "Taken out of the draw." }; }
  if (intent === "delete") { await deleteDraw(shop, id); return { message: "Giveaway deleted.", saved: Date.now() }; }
  if (intent === "menu") return addToMainMenu(admin, { title: "Giveaway", path: PATH });
  return { error: "Unknown action." };
};

const field = { display: "grid", gap: 6, fontSize: 14, color: "#4a5560" };
const input = { font: "inherit", fontSize: 16, color: "#1f2a33", padding: "11px 12px", border: "1px solid #b5bfc7", borderRadius: 6, background: "#fff", width: "100%", boxSizing: "border-box", minHeight: 46 };
const pair = { display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" };
const gapText = (m) => (m === 0 ? "Right away" : m < 60 ? `${m} minutes later` : m === 60 ? "1 hour later" : m === 1440 ? "The next day, same time" : `${m / 60} hours later`);

// The wheel or the race itself, on the owner's own screen.
export function Stage({ state, sound, onDone }) {
  const canvas = useRef(null), player = useRef(null), done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const skew = state.now ? state.now - Date.now() : 0;
    const p = drawPlayer(canvas.current, { ...state, order: state.order?.length ? state.order : null, winners: state.count || 1, clock: () => Date.now() + skew, onPhase: (phase) => phase === "done" && done.current?.() });
    player.current = p;
    return () => p.destroy();
  }, [state]);
  useEffect(() => { player.current?.sound(sound); }, [sound, state]);
  return (
    <div>
      <div style={{ position: "relative", borderRadius: 14, overflow: "hidden", maxWidth: 900 }}>
        <canvas ref={canvas} style={{ display: "block", width: "100%" }} role="img" aria-label={DRAW_GAMES[state.game]} />
      </div>
      <div style={{ marginTop: 10 }}><s-button onClick={() => player.current?.full()}>Full screen</s-button></div>
    </div>
  );
}

function GameFields({ game, setGame, winners = 1, seconds = 30 }) {
  return (
    <div style={pair}>
      <label style={field}>Game
        <select style={input} name="game" value={game} onChange={(e) => setGame(e.target.value)}>{Object.entries(DRAW_GAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      </label>
      {game === "DUCK" ? <label style={field}>Length of the race
        <select style={input} name="seconds" defaultValue={RACE_SECONDS.includes(seconds) ? seconds : 30}>{RACE_SECONDS.map((s) => <option key={s} value={s}>{s === 60 ? "1 minute" : `${s} seconds`}</option>)}</select>
      </label> : null}
      <label style={field}>Winners
        <select style={input} name="winners" defaultValue={winners}>{Array.from({ length: MAX_WINNERS }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
      </label>
    </div>
  );
}

export function Quick({ busy }) {
  const run = useFetcher();
  const [game, setGame] = useState("WHEEL"), [text, setText] = useState(""), [sound, setSound] = useState(true), [over, setOver] = useState(false);
  const count = text.split(/\r?\n/).filter((l) => l.trim()).length, state = run.data?.state, playing = Boolean(state) && !over;
  const id = state?.id;
  useEffect(() => setOver(false), [id]);
  const without = () => { // take one line out for each winner, so somebody with two chances keeps the other one
    const gone = state.final.map((i) => state.names[i]);
    setText(text.split(/\r?\n/).filter((l) => { const at = gone.indexOf(l.trim()); if (at < 0) return true; gone.splice(at, 1); return false; }).join("\n"));
  };
  return (
    <run.Form method="post" action="/app/giveaways" style={{ display: "grid", gap: 16, maxWidth: 900 }}>
      <input type="hidden" name="intent" value="quick" />
      {state ? <Stage state={state} sound={sound} onDone={() => setOver(true)} /> : null}
      {run.data?.error ? <s-banner tone="critical">{run.data.error}</s-banner> : null}
      <GameFields game={game} setGame={setGame} />
      <label style={field}>Names, one on each line ({count.toLocaleString("en-US")})
        <textarea name="names" value={text} onChange={(e) => setText(e.target.value)} rows={8} style={{ ...input, minHeight: 170 }} placeholder={"Marcus T.\nJenny R.\nBig Mike"} />
      </label>
      <label style={field}>Prize (optional)<input style={input} name="prize" maxLength={100} placeholder="$50 gift card" /></label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        <s-button type="submit" variant="primary" disabled={busy || playing || run.state !== "idle" || undefined}>{game === "WHEEL" ? "Spin the wheel" : "Start the race"}</s-button>
        {state && over && state.final.length ? <s-button onClick={without}>Take the winner off the list</s-button> : null}
        <label style={{ fontSize: 15, display: "flex", gap: 8, alignItems: "center", minHeight: 44 }}><input style={{ width: 20, height: 20 }} type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /> Sound</label>
      </div>
    </run.Form>
  );
}

export function GiveawayForm({ g, first, tz, busy, onCancel, canUpload, scopes }) {
  const [game, setGame] = useState(g?.game || "DUCK"), [uploading, setUploading] = useState(false);
  const clock = (ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return { closeDay: `${p.year}-${p.month}-${p.day}`, closeTime: `${p.hour}:${p.minute}` }; };
  const times = g ? clock(g.closesAt) : first, gap = g ? Math.round((g.playsAt - g.closesAt) / 60000) : 5;
  return (
    <Form method="post" style={{ display: "grid", gap: 20, maxWidth: 640 }}>
      <input type="hidden" name="intent" value="save" />
      <input type="hidden" name="id" value={g?.id || ""} />
      <label style={field}>What can they win?<input style={input} name="prize" maxLength={100} required defaultValue={g?.prize || ""} placeholder="$50 gift card" /></label>
      <GameFields game={game} setGame={setGame} winners={g?.winners} seconds={g?.seconds} />
      <div style={pair}>
        <label style={field}>Entries close on<input style={input} type="date" name="closeDay" required defaultValue={times.closeDay} /></label>
        <label style={field}>At<input style={input} type="time" name="closeTime" required defaultValue={times.closeTime} /></label>
        <label style={field}>The game plays
          <select style={input} name="gap" defaultValue={GAPS.includes(gap) ? gap : 5}>{GAPS.map((m) => <option key={m} value={m}>{gapText(m)}</option>)}</select>
        </label>
      </div>
      <s-paragraph>Times are your store&rsquo;s time ({tz}). Shoppers see them in their own time.</s-paragraph>
      <MediaBox event={g} canUpload={canUpload} scopes={scopes} onBusy={setUploading} label="Picture of the prize (optional)" />
      <label style={field}>Anything to add? (optional)<textarea style={{ ...input, minHeight: 90 }} name="details" maxLength={1500} defaultValue={g?.details || ""} placeholder="Who can enter, how you'll send the prize" /></label>
      <details open={g?.names?.length ? true : undefined}>
        <summary style={{ cursor: "pointer", fontSize: 16, padding: "8px 0" }}>Add names from somewhere else</summary>
        <label style={{ ...field, marginTop: 8 }}>One on each line. These go in together with everyone who enters on your store.
          <textarea style={{ ...input, minHeight: 120 }} name="names" defaultValue={(g?.names || []).join("\n")} />
        </label>
      </details>
      <div style={{ display: "flex", gap: 8 }}>
        <s-button type="submit" variant="primary" disabled={busy || uploading || undefined}>{g ? "Save giveaway" : "Open the giveaway"}</s-button>
        <s-button onClick={onCancel}>Cancel</s-button>
      </div>
      <s-paragraph>Giveaway laws differ from place to place. You&rsquo;re the one running it, so check the rules where you and your customers live.</s-paragraph>
    </Form>
  );
}

function Names({ id, busy }) {
  const load = useFetcher(), submit = useSubmit();
  useEffect(() => { load.load(`/app/giveaways?names=${encodeURIComponent(id)}`); }, [id, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  const names = load.data?.names;
  if (!names) return <s-paragraph>Getting the names</s-paragraph>;
  return (
    <ul style={{ listStyle: "none", margin: "10px 0 0", padding: 0, maxHeight: 320, overflowY: "auto", border: "1px solid #dfe3e8", borderRadius: 8 }}>
      {names.length ? names.map((n) => (
        <li key={n.key} style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", padding: "6px 12px", borderBottom: "1px solid #eceff1" }}>
          <span style={{ overflowWrap: "anywhere" }}>{n.name}</span>
          {n.customerId ? <s-button variant="tertiary" disabled={busy || undefined} accessibilityLabel={`Take ${n.name} out`} onClick={() => submit({ intent: "remove", id, key: n.key }, { method: "post" })}>Take out</s-button> : null}
        </li>
      )) : <li style={{ padding: 12 }}>Nobody has entered yet.</li>}
    </ul>
  );
}

export function Row({ g, now, tz, page, store, busy, paid, onEdit }) {
  const submit = useSubmit();
  const [sure, setSure] = useState(""), [names, setNames] = useState(false);
  const day = (ms) => new Date(ms).toLocaleString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const act = (fields) => { setSure(""); submit({ id: g.id, ...fields }, { method: "post" }); };
  const playing = g.drawnAt && now < g.over;
  const line = !g.drawnAt ? (now < g.closesAt ? `Entries close ${day(g.closesAt)}. Plays ${day(g.playsAt)}.` : `Entries are closed. Plays ${day(g.playsAt)}.`) : playing ? "Playing right now." : `Played ${day(g.drawnAt)}.`;
  return (
    <div style={{ padding: "16px 0", borderTop: "1px solid #e3e3e3", display: "grid", gap: 8 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        {g.media?.thumb ? <img src={g.media.thumb} alt="" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 8 }} /> : null}
        <div style={{ flex: "1 1 240px", minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 16, overflowWrap: "anywhere" }}>{g.prize || "Quick draw"}</div>
          <div style={{ fontSize: 14 }}>{DRAW_GAMES[g.game]}{g.quick ? ", from a list" : ""}. {g.total.toLocaleString("en-US")} {g.total === 1 ? "name" : "names"}. {line}</div>
        </div>
      </div>
      {g.drawnAt && !playing ? g.won.length ? g.won.map((w) => (
        <div key={w.key} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", fontSize: 15 }}>
          <strong>Winner: {w.name}</strong>
          {w.customerId && /^\d+$/.test(w.customerId) ? <s-link href={`https://admin.shopify.com/store/${store}/customers/${w.customerId}`} target="_blank">See this customer</s-link> : null}
          {!g.quick && g.left > 0 ? sure === w.key
            ? <><s-button variant="primary" disabled={busy || undefined} onClick={() => act({ intent: "next", key: w.key })}>Yes, give it to the next in line</s-button><s-button onClick={() => setSure("")}>Never mind</s-button></>
            : <s-button variant="tertiary" onClick={() => setSure(w.key)}>Can&rsquo;t reach them?</s-button> : null}
        </div>
      )) : <div style={{ fontSize: 15 }}>Nobody entered.</div> : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {g.quick ? null : <s-button href={`${page}?g=${g.id}`} target="_blank">{g.drawnAt ? "See it" : "Open its page"}</s-button>}
        {!g.drawnAt && paid ? <s-button onClick={() => onEdit(g)}>Edit</s-button> : null}
        {!g.drawnAt ? <s-button onClick={() => setNames(!names)}>{names ? "Hide names" : "See who's in"}</s-button> : null}
        {!g.drawnAt ? sure === "play" ? <><s-button variant="primary" disabled={busy || undefined} onClick={() => act({ intent: "play" })}>Yes, close entries and play</s-button><s-button onClick={() => setSure("")}>Not yet</s-button></> : <s-button disabled={!g.total || undefined} onClick={() => setSure("play")}>Play it now</s-button> : null}
        {sure === "delete" ? <><s-button tone="critical" disabled={busy || undefined} onClick={() => act({ intent: "delete" })}>Yes, delete it</s-button><s-button onClick={() => setSure("")}>Keep it</s-button></> : <s-button onClick={() => setSure("delete")}>Delete</s-button>}
      </div>
      {names && !g.drawnAt ? <Names id={g.id} busy={busy} /> : null}
    </div>
  );
}

export default function Giveaways() {
  const { paid, tz, menu, canUpload, scopes, page, store, first, now, list } = useLoaderData();
  const result = useActionData(), submit = useSubmit(), busy = useNavigation().state !== "idle";
  const [form, setForm] = useState(null);
  const saved = result?.saved;
  useEffect(() => { if (saved) setForm(null); }, [saved]);
  const open = (g) => { setForm({ g, key: Date.now() }); window.scrollTo?.({ top: 0 }); };
  if (form) return (
    <s-page heading={form.g ? "Edit giveaway" : "New giveaway"}>
      {result?.error ? <s-banner tone="critical">{result.error}</s-banner> : null}
      <s-section><GiveawayForm key={form.key} g={form.g} first={first} tz={tz} busy={busy} canUpload={canUpload} scopes={scopes} onCancel={() => setForm(null)} /></s-section>
    </s-page>
  );
  const waiting = list.filter((g) => !g.drawnAt).sort((a, b) => a.playsAt - b.playsAt), played = list.filter((g) => g.drawnAt);
  const row = (g) => <Row key={g.id} g={g} now={now} tz={tz} page={page} store={store} busy={busy} paid={paid} onEdit={open} />;
  return (
    <s-page heading="Giveaways (beta)">
      {result?.message ? <s-banner tone="success">{result.message}</s-banner> : null}
      {result?.error ? <s-banner tone="critical">{result.error}</s-banner> : null}
      {paid ? <s-section heading="Give something away on your store">
        <s-paragraph>Shoppers sign in and enter free, one entry each. Then everyone watches the wheel or the duck race pick the winner, live on your own website.</s-paragraph>
        <div style={{ margin: "12px 0" }}><s-button variant="primary" onClick={() => open(null)}>New giveaway</s-button></div>
        {waiting.map(row)}
        {menu && !menu.found && list.some((g) => !g.quick) ? <div style={{ marginTop: 12 }}><s-button disabled={busy || undefined} onClick={() => submit({ intent: "menu" }, { method: "post" })}>Add the giveaway page to my store&rsquo;s menu</s-button></div> : null}
      </s-section> : <s-section heading="Giveaways come with the Inferno plan">
        <s-paragraph>Shoppers enter free on your own website, then everyone watches a prize wheel or a duck race pick the winner live. You can also paste in a list of names and draw a winner on the spot.</s-paragraph>
        <s-paragraph><s-link href="/app/plans">See plans</s-link></s-paragraph>
        {waiting.map(row)}
      </s-section>}
      {paid ? <s-section heading="Quick draw from a list">
        <s-paragraph>Paste names from a Facebook post, a raffle or anywhere else, and pick a winner right here.</s-paragraph>
        <Quick busy={busy} />
      </s-section> : null}
      {played.length ? <s-section heading="Played">{played.map(row)}</s-section> : null}
    </s-page>
  );
}
