import { imageBackup } from "../engine/worldMarks";
import extraFaces from "../assets/regen-portraits-expansion.json";
import faces from "../assets/regen-portraits.json";
import { stableHash } from "../engine/potential";
import type { Player } from "../engine/types";

const allFaces = [...faces, ...extraFaces];

// The traded prospects do not have NHL mug shots for these clubs yet.
// Resolve at display time so existing saves also get the university roster photo.
const collegeHeadshots:Record<string,string>={
  "8484799":"https://images.sidearmdev.com/resize?url=https%3A%2F%2Fdxbhsrqyrr690.cloudfront.net%2Fsidearm.nextgen.sites%2Fmgoblue.com%2Fimages%2F2026%2F8%2F31%2FHage_MPHOTO-IHM26_HdsPromo_112.jpg&width=320&type=jpeg",
  "8485603":"https://wmubroncos.com/images/2026/9/29/10_Zack_Sharp.png?width=320"
};
export function portraitUrl(p: Player) {
  if(p.identitySource==="league-roster"){
    const fallback=allFaces[stableHash(p.id)%allFaces.length];
    if(p.headshot)imageBackup(p.headshot,fallback);
    return p.headshot||fallback;
  }
  const borrowed=p.externalId && collegeHeadshots[p.externalId];
  if(borrowed && (!p.headshot || p.headshot.startsWith("https://assets.nhle.com/mugs/nhl/20262027/")))return borrowed;
  if (p.headshot || p.externalId || (p.identitySource && p.identitySource !== "generated")) return p.headshot;
  return allFaces[p.portraitIndex ?? -1] ?? faces[stableHash(p.id) % faces.length];
}
