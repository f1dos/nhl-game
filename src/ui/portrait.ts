import { imageBackup } from "../engine/worldMarks";
import extraFaces from "../assets/regen-portraits-expansion.json";
import faces from "../assets/regen-portraits.json";
import { stableHash } from "../engine/potential";
import type { Player } from "../engine/types";

const allFaces = [...faces, ...extraFaces];

// The traded prospects do not have NHL mug shots for these clubs yet.
// Resolve at display time so existing saves also get the university roster photo.
const collegeHeadshots: Record<string, string> = {
  "8484799":
    "https://images.sidearmdev.com/resize?url=https%3A%2F%2Fdxbhsrqyrr690.cloudfront.net%2Fsidearm.nextgen.sites%2Fmgoblue.com%2Fimages%2F2026%2F8%2F31%2FHage_MPHOTO-IHM26_HdsPromo_112.jpg&width=320&type=jpeg",
  "8485603":
    "https://wmubroncos.com/images/2026/9/29/10_Zack_Sharp.png?width=320",
};
// Some club feeds publish the same stock photo for a whole list of players.
// These URLs return HTTP 200, so an image error handler alone misses them.
const genericPhoto = (url: string) =>
  url === "https://assets.holema.de/core/image/GBPTCMBQL5PTAM3CGVSGC" ||
  /\/anonym(?:_\d+)?\.png(?:\?|$)/i.test(url);
const initialsCache = new Map<string, string>();
export function initialsUrl(name: string) {
  const words = name.match(/[\p{L}\p{M}]+/gu) ?? [];
  const glyphs =
    (words.length > 1 ? [words[0]!, words.at(-1)!] : words)
      .map((w) => Array.from(w)[0])
      .join("")
      .toUpperCase() || "?";
  const cached = initialsCache.get(glyphs);
  if (cached) return cached;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 100 100"><circle cx="50" cy="50" r="49" fill="#353040"/><text x="50" y="63" text-anchor="middle" fill="#eee7fc" font-family="Arial,sans-serif" font-size="38" font-weight="700">${glyphs}</text></svg>`;
  const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  initialsCache.set(glyphs, url);
  return url;
}

export function portraitUrl(p: Player) {
  const borrowed = p.externalId && collegeHeadshots[p.externalId];
  const photo =
    borrowed &&
    (!p.headshot ||
      p.headshot.startsWith("https://assets.nhle.com/mugs/nhl/20262027/"))
      ? borrowed
      : p.headshot?.trim();
  if (
    p.identitySource !== "generated" &&
    (p.identitySource || p.externalId || photo || p.id.startsWith("world-"))
  ) {
    const fallback = initialsUrl(p.name);
    if (!photo || genericPhoto(photo)) return fallback;
    imageBackup(photo, fallback);
    return photo;
  }
  return (
    photo ||
    (allFaces[p.portraitIndex ?? -1] ?? faces[stableHash(p.id) % faces.length])
  );
}
