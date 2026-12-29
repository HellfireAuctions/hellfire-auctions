import { unauthenticated } from "./shopify.server";
import { MEDIA_ID, MEDIA_QUERY, checkUpload, readMedia } from "./calendar-media.js";

// Asked for once, only by a store that adds a picture or video to its calendar.
export const MEDIA_SCOPES = ["write_files"];

export async function mediaAllowed(admin) {
  const res = await admin.graphql(`#graphql
    query CalendarScopes { currentAppInstallation { accessScopes { handle } } }`);
  const have = ((await res.json())?.data?.currentAppInstallation?.accessScopes || []).map((s) => s.handle);
  return MEDIA_SCOPES.every((s) => have.includes(s));
}

// Step 1: a one-time address the owner's browser sends the file to, so big videos never pass through this server.
export async function startUpload(admin, { name, type, size }) {
  const ok = checkUpload({ type, size });
  if (ok.error) return ok;
  const filename = (String(name || "").replace(/[^\w.-]+/g, "-").slice(-80) || "calendar") ;
  const json = await (await admin.graphql(`#graphql
    mutation CalendarStage($input: [StagedUploadInput!]!) {
      stagedUploadsCreate(input: $input) { stagedTargets { url resourceUrl parameters { name value } } userErrors { message } }
    }`, { variables: { input: [{ filename, mimeType: ok.mimeType, resource: ok.resource, httpMethod: "POST", fileSize: String(Math.round(Number(size))) }] } })).json();
  const made = json?.data?.stagedUploadsCreate;
  if (made?.userErrors?.length || !made?.stagedTargets?.[0]?.url) throw new Error(made?.userErrors?.[0]?.message || JSON.stringify(json?.errors || "no upload address").slice(0, 200));
  return { target: made.stagedTargets[0], resource: ok.resource };
}

// Step 2: the file has arrived; add it to the store's Files.
export async function finishUpload(admin, { source, resource, alt }) {
  if (!/^https:\/\/[^/]*\.googleapis\.com[/?]/.test(String(source || "")) && !/^https:\/\/[^/]*shopify[^/]*\.com\//.test(String(source || ""))) return { error: "The upload didn't finish. Please try again." };
  const json = await (await admin.graphql(`#graphql
    mutation CalendarFile($files: [FileCreateInput!]!) { fileCreate(files: $files) { files { id } userErrors { message } } }`,
    { variables: { files: [{ originalSource: source, contentType: resource === "VIDEO" ? "VIDEO" : "IMAGE", alt: String(alt || "").slice(0, 120) || "Announcement" }] } })).json();
  const made = json?.data?.fileCreate;
  const id = made?.files?.[0]?.id;
  if (!MEDIA_ID.test(id || "")) throw new Error(made?.userErrors?.[0]?.message || JSON.stringify(json?.errors || "no file").slice(0, 200));
  return { id };
}

const memory = new Map(); // "shop|ids" -> { at, map, busy }
const FRESH_MS = 10 * 60_000;
const RETRY_MS = 10_000;

// Addresses of the pictures and videos, remembered for 10 minutes (10 seconds while Shopify is still preparing one).
// If Shopify can't be reached, the last answer is used and the calendar opens either way.
export async function mediaFor(shop, mediaIds) {
  const ids = [...new Set(mediaIds.filter((id) => MEDIA_ID.test(id || "")))].sort().slice(0, 200);
  if (!ids.length) return new Map();
  const key = shop + "|" + ids.join(",");
  if (memory.size > 500) memory.clear();
  const hit = memory.get(key) || { at: 0, map: new Map(), busy: null };
  memory.set(key, hit);
  if (Date.now() - hit.at < FRESH_MS) return hit.map;
  hit.busy ||= (async () => {
    try {
      const { admin } = await unauthenticated.admin(shop);
      const map = new Map();
      for (let i = 0; i < ids.length; i += 50) {
        const json = await (await admin.graphql(MEDIA_QUERY, { variables: { ids: ids.slice(i, i + 50) } })).json();
        if (json?.errors || !Array.isArray(json?.data?.nodes)) throw new Error(JSON.stringify(json?.errors || json).slice(0, 300));
        for (const [id, m] of readMedia(json.data.nodes)) map.set(id, m);
      }
      hit.map = map;
      hit.at = [...map.values()].some((m) => !m.ready && !m.failed) ? Date.now() - FRESH_MS + RETRY_MS : Date.now();
    } catch (error) {
      console.error("[calendar] pictures could not be read:", error?.message || error);
      hit.at = Date.now() - FRESH_MS + RETRY_MS;
    } finally {
      hit.busy = null;
    }
  })();
  await hit.busy;
  return hit.map;
}
