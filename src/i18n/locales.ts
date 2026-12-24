export const LOCALES = [
  "ru",
  "en",
  "sv",
  "zh",
  "de",
  "fr",
  "fi",
  "cs",
  "lv",
  "da",
  "no",
  "es",
  "pt",
  "it",
  "sk",
] as const;

export type Locale = (typeof LOCALES)[number];

export const LOCALE_NAMES: Record<Locale, string> = {
  ru: "Русский",
  en: "English",
  sv: "Svenska",
  zh: "中文",
  de: "Deutsch",
  fr: "Français",
  fi: "Suomi",
  cs: "Čeština",
  lv: "Latviešu",
  da: "Dansk",
  no: "Norsk",
  es: "Español",
  pt: "Português",
  it: "Italiano",
  sk: "Slovenčina",
};

export const isLocale = (value: string): value is Locale =>
  LOCALES.includes(value as Locale);

/** The removed language is still accepted at the storage boundary only. */
export function storedLocale(value: unknown): Locale | undefined {
  if (value === "kk") return "sk";
  return typeof value === "string" && isLocale(value) ? value : undefined;
}

export function intlLocale(locale: Locale) {
  return locale === "en" ? "en-GB" : locale === "no" ? "nb-NO" : locale === "zh" ? "zh-Hans" : locale;
}

const ageFormats = new Map<Locale, Intl.NumberFormat>();
export function formatAge(age: number, language: Locale) {
  let formatter = ageFormats.get(language);
  if (!formatter) {
    formatter = new Intl.NumberFormat(intlLocale(language), { style: "unit", unit: "year", unitDisplay: "short" });
    ageFormats.set(language, formatter);
  }
  return formatter.format(age);
}
