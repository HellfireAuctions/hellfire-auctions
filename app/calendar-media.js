// The picture or short video on an announcement. It lives in the store's own Shopify Files; the calendar keeps only its id.
export const MEDIA_ID = /^gid:\/\/shopify\/(MediaImage|Video)\/\d{1,20}$/;
export const MAX_VIDEO_BYTES = 300 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

export const MEDIA_QUERY = `#graphql
  query CalendarMedia($ids: [ID!]!) {
    nodes(ids: $ids) {
      ... on MediaImage { id fileStatus image { url } }
      ... on Video { id fileStatus preview { image { url } } sources { url mimeType height } }
    }
  }`;

const sized = (url, width) => {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return "";
    u.searchParams.set("width", String(width));
    return u.href;
  } catch {
    return "";
  }
};

export function readMedia(nodes) {
  const map = new Map();
  for (const n of Array.isArray(nodes) ? nodes : []) {
    if (!n?.id) continue;
    const still = n.image?.url || n.preview?.image?.url || "";
    // The smallest clear version: a phone on mobile data shouldn't load a 1080p file for a small box.
    const mp4 = (n.sources || []).filter((s) => /mp4/.test(s.mimeType || "") && /^https:/.test(s.url || "")).sort((a, b) => a.height - b.height);
    const source = mp4.find((s) => s.height >= 480) || mp4[mp4.length - 1];
    map.set(n.id, { media: still ? sized(still, 1000) : "", thumb: still ? sized(still, 240) : "", video: source?.url || "", isVideo: /\/Video\//.test(n.id), ready: Boolean(source || n.image?.url), failed: n.fileStatus === "FAILED" });
  }
  return map;
}

// What may be uploaded -> { resource, mimeType } or { error }.
export function checkUpload({ type, size }) {
  const mimeType = String(type || "").toLowerCase();
  const bytes = Number(size);
  if (!Number.isFinite(bytes) || bytes <= 0) return { error: "That file is empty." };
  if (/^image\/(jpeg|png|webp|gif|heic|heif)$/.test(mimeType)) return bytes > MAX_IMAGE_BYTES ? { error: "That picture is too big. The limit is 20 MB." } : { resource: "IMAGE", mimeType };
  if (/^video\/(mp4|quicktime)$/.test(mimeType)) return bytes > MAX_VIDEO_BYTES ? { error: "That video is too big. Keep it short: under a minute works best." } : { resource: "VIDEO", mimeType };
  return { error: "Use a picture (JPG or PNG) or a video (MP4 or MOV)." };
}
