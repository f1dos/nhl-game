import { buildCoreCatalog } from "./coreCatalog";
import { englishDynamic } from "./englishMatch";
import { LOCALE_NAMES, type Locale } from "./locales";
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
}

// Match only the fixed portions of a message. Never interpret a player's name,
// save text or translated copy as a regular expression or a replacement string.
function capture({ literals, indices }: Pattern, text: string) {
  if (!text.startsWith(literals[0]) || !text.endsWith(literals.at(-1)!)) return;
  let start = literals[0].length;
  const args: string[] = [];
  for (let i = 0; i < indices.length; i++) {
    const next = literals[i + 1];
    const end = i === indices.length - 1 ? text.length - next.length : text.indexOf(next, start);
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
    const words = literals.join(" ").toLowerCase().match(/\p{L}{2,}/gu);
    if (!words || !indices.length) continue;
    const anchor = words.reduce((a, b) => a.length >= b.length ? a : b);
    const group = patterns.get(anchor) ?? [];
    group.push({ literals, indices, target, weight: source.length - 3 * indices.length });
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
        const values = capture(pattern, text);
        if (values) {
          best = pattern;
          args = values;
        }
      }
    }
    if (!best || !args) return;
    const values = args;
    return best.target.replace(slots, (_, n) => resolve(values[Number(n)] ?? ""));
  }
  return { exact, match };
}

const legacyEnglish = indexPack(Object.fromEntries(
  Object.entries(russian).map(([en, ru]) => [ru, en]),
));
// Split in order: a dated news item can itself contain a full sentence
// with a roster list. Try the entire sentence before splitting at a comma.
const fragments = [
  /(\s+·\s+)/,
  /((?<=[.!?])\s+(?=[A-ZА-ЯЁ]))/,
  /(\s+—\s+|;\s+)/,
  /(,\s+(?!\d))/,
];

export async function loadLocalizer(locale: Locale) {
  const pack: Pack = locale === "ru" ? russian : locale === "en" ? {} : (await loaders[locale]()).default;
  const core = buildCoreCatalog(locale);
  const target = indexPack({ ...pack, ...core });
  const cache = new Map<string, string>();

  function resolve(text: string, depth = 0): string {
    if (!text || depth > 4 || !/[A-Za-zА-Яа-яЁё]/.test(text) || languages.has(text)) return text;
    if (hasRussian.test(text)) {
      if (locale === "ru") return text;
      const canonical = englishDynamic(text);
      if (canonical !== text && !hasRussian.test(canonical)) return resolve(canonical, depth + 1);
      const old = legacyEnglish.match(text, arg => arg);
      if (old && old !== text) return resolve(old, depth + 1);
    }
    if (locale === "en") return text;
    if (Object.hasOwn(core, text)) return core[text];
    const result = target.match(text, arg => {
      // Numeric values, names and team IDs are data. Only localize known labels
      // or further messages inside a slot, keeping their punctuation intact.
      if (!arg.trim() || /^[A-Z]{2,4}$/.test(arg)) return arg;
      // Do not split lists of names at commas, or initials at full stops.
      // A surname can also be a UI label (Power, Price, Quick, …).
      if (/^(?:\p{Lu}[\p{L}.’'’-]*,? )+\p{Lu}[\p{L}.’'’-]*$/u.test(arg) && !target.exact.has(arg)) return arg;
      return arg.replace(/\S(?:.*\S)?/, part => resolve(part, depth + 1));
    });
    if (result !== undefined) return result;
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
        return parts.map((part, i) => i % 2 ? part : resolve(part, depth + 1)).join("");
    }
    return text;
  }

  return (value: string): string => {
    const key = normalize(value);
    if (!key || key.length > 4096 || !/[A-Za-zА-Яа-яЁё]/.test(key)) return value;
    let translated = cache.get(key);
    if (translated === undefined) {
      translated = resolve(key);
      if (cache.size >= 4096) cache.clear();
      cache.set(key, translated);
    }
    return translated === key ? value : value.replace(/\S[\s\S]*\S|\S/, () => translated);
  };
}
