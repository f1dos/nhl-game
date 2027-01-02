import { buildCoreCatalog } from "./coreCatalog";
import { englishDynamic } from "./englishMatch";
import { LOCALE_NAMES, type Locale } from "./locales";
import { transitionTerms } from "./transitionTerms";
import russian from "./packs/ru.json";

type Pack = Record<string, string>;
type AdditionalLocale = Exclude<Locale, "ru" | "en">;

// Explicit import paths work in both the code-split site and the single-file game.
const loaders: Record<AdditionalLocale, () => Promise<{ default: Pack }>> = {
  sv: () => import("./packs/sv.json", { with: { type: "json" } }),
  zh: () => import("./packs/zh.json", { with: { type: "json" } }),
  de: () => import("./packs/de.json", { with: { type: "json" } }),
  fr: () => import("./packs/fr.json", { with: { type: "json" } }),
  fi: () => import("./packs/fi.json", { with: { type: "json" } }),
  cs: () => import("./packs/cs.json", { with: { type: "json" } }),
  lv: () => import("./packs/lv.json", { with: { type: "json" } }),
  da: () => import("./packs/da.json", { with: { type: "json" } }),
  no: () => import("./packs/no.json", { with: { type: "json" } }),
  es: () => import("./packs/es.json", { with: { type: "json" } }),
  pt: () => import("./packs/pt.json", { with: { type: "json" } }),
  it: () => import("./packs/it.json", { with: { type: "json" } }),
  sk: () => import("./packs/sk.json", { with: { type: "json" } }),
};

const languages = new Set(Object.values(LOCALE_NAMES));
const hasRussian = /[а-яё]/i;
const normalize = (s: string) => s.replace(/\s+/g, " ").trim();
const slots = /\{(\d+)\}/g;

interface Pattern {
  literals: string[];
  indices: number[];
  target: string;
  weight: number;
  source: string;
}

// Match only the fixed portions of a message. Never interpret a player's name,
// save text or translated copy as a regular expression or a replacement string.
function capture({ literals, indices }: Pattern, text: string) {
  if (!text.startsWith(literals[0]) || !text.endsWith(literals.at(-1)!)) return;
  let start = literals[0].length;
  const args: string[] = [];
  for (let i = 0; i < indices.length; i++) {
    const next = literals[i + 1];
    // Adjacent slots in hockey phrases pair a value with an optional suffix.
    // Split at the actual suffix instead of consuming the value as the suffix.
    const suffix =
      !next && indices.length === i + 2
        ? text
            .slice(start, text.length - literals.at(-1)!.length)
            .match(/ (?:last season|in overtime|in a shootout)$/)
        : null;
    const end =
      i === indices.length - 1
        ? text.length - next.length
        : suffix
          ? start + suffix.index!
          : text.indexOf(next, start);
    if (end < start) return;
    args[indices[i]] = text.slice(start, end);
    start = end + next.length;
  }
  return args;
}

function indexPack(entries: Pack) {
  const exact = new Map<string, string>();
  const patterns = new Map<string, Pattern[]>();
  for (const [source, target] of Object.entries(entries)) {
    if (!source.includes("{")) {
      exact.set(source, target);
      continue;
    }
    const parts = source.split(slots);
    const literals = parts.filter((_, i) => i % 2 === 0);
    const indices = parts.filter((_, i) => i % 2 === 1).map(Number);
    const words = literals
      .join(" ")
      .toLowerCase()
      .match(/\p{L}{2,}/gu);
    if (!words || !indices.length) continue;
    const anchor = words.reduce((a, b) => (a.length >= b.length ? a : b));
    const group = patterns.get(anchor) ?? [];
    group.push({
      source,
      literals,
      indices,
      target,
      weight: source.length - 3 * indices.length,
    });
    patterns.set(anchor, group);
  }
  function match(text: string, resolve: (arg: string) => string) {
    const direct = exact.get(text);
    if (direct !== undefined) return direct;
    let best: Pattern | undefined;
    let args: string[] | undefined;
    for (const word of text.toLowerCase().match(/\p{L}{2,}/gu) ?? []) {
      for (const pattern of patterns.get(word) ?? []) {
        if (best && pattern.weight <= best.weight) continue;
        // These short statistical templates also match entire sentences ("... in ...").
        // Only a stat line can start with the points total or a time on ice.
        if (
          pattern.source.startsWith("{0} {1} in ") &&
          !/^\d+ (?:points?|games?) in /.test(text)
        )
          continue;
        if (
          pattern.source === "{0} {1} last season" &&
          !/^\d+ points? last season$/.test(text)
        )
          continue;
        if (pattern.source === "{0} spot{1}" && !/^\d+ /.test(text)) continue;
        if (
          pattern.source.startsWith("{0} a night ") &&
          !/^\d+:\d+ /.test(text)
        )
          continue;
        const values = capture(pattern, text);
        if (values) {
          // A slot is allowed to hold an abbreviated name, but never a sequence
          // of separate responses stitched together in the transcript.
          if (values.some((value) => /[a-z]{2,}[.!?]\s/.test(value))) continue;
          best = pattern;
          args = values;
        }
      }
    }
    if (!best || !args) return;
    const values = args;
    return best.target.replace(slots, (_, n) =>
      resolve(values[Number(n)] ?? ""),
    );
  }
  return { exact, match };
}

const legacyEnglish = indexPack(
  Object.fromEntries(Object.entries(russian).map(([en, ru]) => [ru, en])),
);
// Split in order: a dated news item can itself contain a full sentence
// with a roster list. Try the entire sentence before splitting at a comma.
const fragments = [
  /(\s+·\s+)/,
  /((?<=[.!?])\s+(?=[A-ZА-ЯЁ]))/,
  /(\s+—\s+|;\s+)/,
  /(,\s+(?!\d))/,
];

export async function loadLocalizer(locale: Locale) {
  const pack: Pack =
    locale === "ru"
      ? russian
      : locale === "en"
        ? {}
        : (await loaders[locale]()).default;
  const core = buildCoreCatalog(locale);
  const target = indexPack({ ...pack, ...core, ...transitionTerms(locale) });
  const cache = new Map<string, string>();

  function resolve(text: string, depth = 0): string {
    if (
      !text ||
      depth > 8 ||
      !/[A-Za-zА-Яа-яЁё]/.test(text) ||
      languages.has(text)
    )
      return text;
    if (hasRussian.test(text)) {
      if (locale === "ru") return text;
      const canonical = englishDynamic(text);
      if (canonical !== text && !hasRussian.test(canonical))
        return resolve(canonical, depth + 1);
      const old = legacyEnglish.match(text, (arg) => arg);
      if (old && old !== text) return resolve(old, depth + 1);
    }
    if (locale === "en") return text;
    if (Object.hasOwn(core, text)) return core[text];
    // An English points line contains two nouns, both of which may need a
    // different case in a full sentence than on a standalone label.
    const stat = /^(\d+) points? in (\d+) games?$/.exec(text);
    if (stat) {
      const [, points, games] = stat;
      const p = Number(points),
        n = Number(games);
      if (locale === "de")
        return (
          points +
          (p === 1 ? " Punkt in " : " Punkte in ") +
          games +
          (n === 1 ? " Spiel" : " Spielen")
        );
      if (locale === "sk" || locale === "cs") {
        const unit =
          p === 1
            ? "bod"
            : p >= 2 && p <= 4
              ? "body"
              : locale === "sk"
                ? "bodov"
                : "bodů";
        const matches =
          locale === "sk"
            ? n === 1
              ? "zápase"
              : "zápasoch"
            : n === 1
              ? "zápase"
              : "zápasech";
        return (
          points +
          " " +
          unit +
          " " +
          (locale === "cs" && /^[23]/.test(games) ? "ve" : "v") +
          " " +
          games +
          " " +
          matches
        );
      }
    }
    // Statistics can also start a sentence in the player's reply.
    const normalized =
      /^(?:Around \d+:|A spot |No games yet |A \.\d+ save percentage|About \d+ more games?)/.test(
        text,
      )
        ? text[0].toLowerCase() + text.slice(1)
        : text;
    const result = target.match(normalized, (arg) => {
      // Numeric values, names and team IDs are data. Only localize known labels
      // or further messages inside a slot, keeping their punctuation intact.
      if (!arg.trim() || /^[A-Z]{2,4}$/.test(arg)) return arg;
      // Do not split lists of names at commas, or initials at full stops.
      // A surname can also be a UI label (Power, Price, Quick, …).
      if (
        /^(?:\p{Lu}[\p{L}.’'’-]*,? )+\p{Lu}[\p{L}.’'’-]*$/u.test(arg) &&
        !target.exact.has(arg)
      )
        return arg;
      return arg.replace(/\S(?:.*\S)?/, (part) => resolve(part, depth + 1));
    });
    if (result !== undefined) return result;
    // The engine joins an optional opening, a multi-sentence reply and a
    // personal remark. Match whole known phrases before splitting sentences.
    if (/[.!?] /.test(text)) {
      let boundary = 0,
        longest = 0;
      for (const stop of text.matchAll(/[.!?](?= )/g)) {
        const pos = stop.index! + 1;
        for (const piece of [text.slice(0, pos), text.slice(pos + 1)]) {
          if (piece.length > longest && target.exact.has(piece)) {
            boundary = pos;
            longest = piece.length;
          }
        }
      }
      if (boundary)
        return (
          resolve(text.slice(0, boundary), depth + 1) +
          " " +
          resolve(text.slice(boundary + 1), depth + 1)
        );
    }
    if (/^[A-Z][A-Z ]{2,}$/.test(text)) {
      const title = text[0] + text.slice(1).toLowerCase();
      const translated = target.exact.get(title);
      if (translated) return translated.toLocaleUpperCase(locale);
    }
    const quoted = text.match(/^([“«"·\s]+)(.+?)([”»"]*)$/);
    if (quoted) return quoted[1] + resolve(quoted[2], depth + 1) + quoted[3];
    for (const separator of fragments) {
      const parts = text.split(separator);
      if (parts.length > 1)
        return parts
          .map((part, i) => (i % 2 ? part : resolve(part, depth + 1)))
          .join("");
    }
    return text;
  }

  return (value: string): string => {
    const key = normalize(value);
    if (!key || key.length > 4096 || !/[A-Za-zА-Яа-яЁё]/.test(key))
      return value;
    let translated = cache.get(key);
    if (translated === undefined) {
      translated = resolve(key);
      if (cache.size >= 4096) cache.clear();
      cache.set(key, translated);
    }
    return translated === key
      ? value
      : value.replace(/\S[\s\S]*\S|\S/, () => translated);
  };
}
