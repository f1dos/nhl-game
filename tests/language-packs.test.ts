import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Window } from "happy-dom";
import { newGame } from "../src/engine/database";
import { validateSave } from "../src/engine/saves";
import { loadLocalizer } from "../src/i18n/catalog";
import { LOCALES, LOCALE_NAMES, isLocale, storedLocale } from "../src/i18n/locales";
import { installDomLocalization, setDocumentLocale } from "../src/i18n/runtime";

const languages = LOCALES.filter(locale => locale !== "en" && locale !== "ru");
const pack = (code: string): Record<string, string> =>
  JSON.parse(readFileSync(new URL("../src/i18n/packs/" + code + ".json", import.meta.url), "utf8"));

test("the retired language migrates in preferences and saves, unrelated codes stay invalid", () => {
  assert.equal(LOCALE_NAMES.sk, "Slovenčina");
  assert.equal(isLocale("kk"), false);
  assert.equal(storedLocale("kk"), "sk");
  assert.equal(storedLocale("xx"), undefined);
  const old = { ...newGame("TOR", 492, "en"), language: "kk" };
  assert.equal(validateSave(structuredClone(old)).language, "sk");
  assert.throws(() => validateSave({ ...old, language: "unknown" }));
});

test("all offline packs cover the same UI and preserve every parameter", async () => {
  const keys = Object.keys(pack("sk")).sort();
  const tokens = (s: string) => s.match(/\{\d+\}/g)?.sort() ?? [];
  assert.ok(keys.length > 5000);
  for (const language of [...languages, "ru"] as const) {
    const entries = pack(language);
    assert.deepEqual(Object.keys(entries).sort(), keys);
    for (const [source, target] of Object.entries(entries)) {
      const label = language + " / " + source;
      assert.ok(target.trim().length, label);
      assert.deepEqual(tokens(target), tokens(source), label);
      assert.doesNotMatch(target, /�|⁇|<unk>|>>[a-z]+<<|9230[1-9]/, label);
    }
    const localize = await loadLocalizer(language);
    for (const key of ["New career", "Settings", "Choose your club", "Top divisions", "Second divisions", "Player search", "International market",
      "Start match", "Season in review", "Salary cap", "Coach", "League table", "Training", "Trade deadline"]) {
      assert.ok(entries[key], language + " / " + key);
      assert.equal(localize(key), entries[key], language + " / " + key);
    }
    for (const name of ["Brady Tkachuk", "Ján Kováč", "Toronto Maple Leafs", "Hockey Manager 27", "TOR", ...Object.values(LOCALE_NAMES)]) {
      assert.equal(localize(name), name);
    }
    assert.notEqual(localize("Save"), localize("Goalie save"));
    for (const key of Object.keys(entries).filter(k => k.includes("{0}"))) {
      const template = key.replace(/\{(\d+)\}/g, "9438$1");
      const display = localize(template);
      assert.doesNotMatch(display, /\{\d+\}/, key);
      for (const slot of template.match(/9438\d/g) ?? []) assert.ok(display.includes(slot), key);
    }
  }
});

test("localized highlights, old mail and roster names retain their meaning", async () => {
  const sk = await loadLocalizer("sk");
  assert.equal(sk("Line 3"), "Útok 3");
  assert.equal(sk("Загрузка…"), "Načítava sa…");
  assert.equal(sk("  Player card: Dávid Pánik "), "  Karta hráča: Dávid Pánik ");
  assert.equal(sk("TOR beats MTL in overtime"), "TOR zdoláva MTL po predĺžení");
  assert.equal(sk("GOOD GOAL"), "GÓL PLATÍ");
  assert.equal(sk("GOAL!"), "GÓL!");
  assert.equal(sk("MTL, number 18, two minutes for holding"), "MTL, číslo 18, dve minúty za držanie");
  assert.equal(sk("Продолжить карьеру"), "Pokračovať v kariére");
  assert.match(sk("2026 · Final cuts: Paul Doe, A. Player make the team; Mike Lee assigned to the AHL."), /Paul Doe, A\. Player/);
});

test("rapid switches restore text, input hints and option values without a browser translator", async () => {
  const window = new Window();
  const doc = window.document;
  Object.assign(globalThis, { document: doc, Node: window.Node, MutationObserver: window.MutationObserver });
  doc.body.innerHTML = '<div>New career</div><input placeholder="Player search" aria-label="Language"><select><option>Roster</option></select><b data-no-translate>Save</b>';
  const input = doc.querySelector("input")!;
  input.value = "Peter";
  installDomLocalization();
  await Promise.all([setDocumentLocale("fi"), setDocumentLocale("de"), setDocumentLocale("sk")]);
  assert.equal(doc.documentElement.lang, "sk");
  assert.equal(input.placeholder, "Vyhľadávanie hráčov");
  assert.equal(input.getAttribute("aria-label"), "Jazyk");
  assert.equal(doc.querySelector("div")!.textContent, "Nová kariéra");
  assert.equal(doc.querySelector("option")!.textContent, "Súpiska");
  assert.equal(doc.querySelector("select")!.value, "Roster");
  assert.equal(doc.querySelector("b")!.textContent, "Save");
  doc.querySelector("div")!.textContent = "Line 4";
  input.setAttribute("placeholder", "Settings");
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(doc.querySelector("div")!.textContent, "Útok 4");
  assert.equal(input.placeholder, "Nastavenia");
  await setDocumentLocale("ru");
  assert.equal(input.placeholder, "Настройки");
  await setDocumentLocale("en");
  assert.equal(input.value, "Peter");
  assert.equal(input.placeholder, "Settings");
  assert.equal(doc.querySelector("div")!.textContent, "Line 4");
  await window.happyDOM.close();
});
