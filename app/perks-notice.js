// What a shopper is told about member perks on an auction (members-only, early access, bid in points). Every sentence is
// a phrase plus its blanks, so the page can say it in the shopper's own language: [{ t: "{x} members only.", v: { x } }].
// The phrases are in i18n/ ("panel"); tests/perks-notice.test.mjs keeps the two in step.
const hours = (n) => (n === 1 ? { t: "1 hour" } : { t: "{n} hours", v: { n } });

export function perksParts({ auction, member, access, available = 0, now = new Date() }) {
  if (!member) return auction.pointsOnly ? [{ t: "This auction is bid in reward points." }] : [];
  const names = member.tiers.map((t) => t.name), top = names.length - 1, parts = [];
  if (auction.minTierRank > 0) {
    const i = Math.min(auction.minTierRank, top);
    parts.push({ t: i >= top ? "{x} members only." : "{x} members and up only.", v: { x: names[i] } });
    if (access?.reason === "members") parts.push(member.signedIn ? { t: "You're {x} right now.", v: { x: names[member.rank] || names[0] } } : { t: "Sign in to bid." });
  }
  if (auction.earlyHours > 0 && access?.reason !== "ended" && now < new Date(auction.startsAt)) {
    const h = hours(auction.earlyHours), i = Math.min(Math.max(1, auction.earlyTierRank), top);
    parts.push(access?.early ? { t: "Early access: you can bid now, {h} before everyone else.", v: { h } } : { t: i >= top ? "{x} members can bid {h} early." : "{x} members and up can bid {h} early.", v: { x: names[i], h } });
  }
  if (auction.pointsOnly) parts.push(member.signedIn ? { t: "Bid with reward points. You have {n} points free to bid.", v: { n: Math.max(0, available) } } : { t: "Bid with reward points. Sign in to see yours." });
  return parts;
}
export const membersOnlyParts = ({ auction, member }) => {
  const names = member.tiers.map((t) => t.name), top = names.length - 1, i = Math.min(auction.minTierRank, top);
  return [{ t: i >= top ? "This auction is for {x} members." : "This auction is for {x} members and up.", v: { x: names[i] } }, { t: "You're {x} right now.", v: { x: names[member.rank] || names[0] } }];
};
export const pointsFreeParts = (free) => [{ t: "You have {n} points free to bid. Your maximum bid can't be more than that.", v: { n: Math.max(0, free) } }];

/** The same thing in plain English, for a page that is still running an older script. */
export function perksText(parts) {
  const say = ({ t, v = {} }) => Object.keys(v).reduce((out, k) => out.split("{" + k + "}").join(typeof v[k] === "object" ? say(v[k]) : typeof v[k] === "number" ? v[k].toLocaleString("en-US") : v[k]), t);
  return parts.length ? parts.map(say).join(" ") : null;
}
