import test from "node:test";
import assert from "node:assert/strict";
import { LOCALES } from "../src/i18n/locales";
import { loadLocalizer } from "../src/i18n/catalog";
import { interviewOptions, pactReaction } from "../src/engine/mediaMemory";
import { readFileSync } from "node:fs";

test("offline dialogue packs translate joined replies, headlines and nested stats", async () => {
  const leading = "Honestly? That stings.";
  const ending = "I don't think that's the tone to take with your top players.";
  const middle =
    "25:32 a night on the first line? That's not what I signed here for.";
  for (const locale of LOCALES) {
    if (locale === "en" || locale === "ru") continue;
    const localize = await loadLocalizer(locale);
    const pack = JSON.parse(
      readFileSync(
        new URL("../src/i18n/packs/" + locale + ".json", import.meta.url),
        "utf8",
      ),
    );
    assert.ok(localize("Morale · exchange 1/3").endsWith(pack["exchange {0}/{1}"].replace("{0}","1").replace("{1}","3")),locale);
    for (const option of [
      ...interviewOptions(true, false),
      ...interviewOptions(false, false),
    ]) {
      for (const msg of [option.label, option.hint, option.line]) {
        assert.equal(localize(msg.en), pack[msg.en], locale + " " + msg.en);
      }
    }
    for (const s of [
      leading,
      middle,
      ending,
      pactReaction(true).en,
      pactReaction(false).en,
      "No goals today. Will you change the lines or give them another game?",
      "Did the interview put more pressure on you?",
      "The players are willing to take responsibility again.",
      "You play a lot. Tell me when you need a rest. I still trust you.",
    ]) {
      assert.notEqual(localize(s), s, locale + " / " + s);
    }
    const combined = localize([leading, middle, ending].join(" "));
    assert.equal(
      combined,
      [leading, middle, ending].map((s) => localize(s)).join(" "),
      locale,
    );
    assert.match(combined, /25:32/);
    assert.doesNotMatch(combined, /a night|first line|\{\d+\}/);
    const last = localize("25:10 a night on the first line last season");
    assert.ok(
      last.includes(pack["on the first line"]) &&
        last.includes(pack["last season"]),
      locale + " " + last,
    );
    const headline = localize(
      "A. De la Cruz scored twice tonight. You want more. What will you tell him face to face?",
    );
    assert.match(headline, /A\. De la Cruz/);
    assert.doesNotMatch(headline, /scored twice|You want more|face to face/);
    const comeback = localize(
      "You trailed by 3 and won 5-4 in overtime. What did you say on the bench?",
    );
    assert.match(comeback, /5-4/);
    assert.match(comeback, /3/);
    assert.doesNotMatch(comeback, /You trailed|in overtime|on the bench/);
    assert.equal(localize("A. De la Cruz"), "A. De la Cruz");
  }
});
test("a full sentence must not be captured as a points or games placeholder", async () => {
  const sk = await loadLocalizer("sk");
  assert.equal(
    sk("A 5-4 win in a shootout. Was that character or luck?"),
    "Výhra 5-4 po nájazdoch. Rozhodol charakter alebo šťastie?",
  );
  const de = await loadLocalizer("de");
  assert.equal(
    de(
      "We're tight against the cap. At $10M we expect more than 12 points in 30 games.",
    ),
    "Unter der Gehaltsobergrenze ist kaum noch Platz. Bei 10 Mio. Dollar erwarten wir mehr als 12 Punkte in 30 Spielen.",
  );
});

test("press questions use hockey terminology for killing penalties across locales", async () => {
  const terminology = {
    cs: "oslabení",
    da: "undertal",
    de: "Unterzahl",
    es: "inferioridad",
    fi: "alivoima",
    fr: "infériorité",
    it: "inferiorità",
    lv: "mazākum",
    no: "undertall",
    pt: "inferioridade",
    sk: "oslaben",
    sv: "boxplay",
    zh: "少防多",
  } as const;
  for (const locale of LOCALES) {
    if (locale === "en" || locale === "ru") continue;
    const localize = await loadLocalizer(locale);
    const question = localize(
      "They scored on the power play. Is the problem discipline or your penalty killing?",
    );
    for (const label of [question, localize("Penalty kill 4-on-5")]) {
      assert.ok(
        label.toLowerCase().includes(terminology[locale].toLowerCase()),
        locale + " / " + label,
      );
    }
    const result = localize("Your power play went 2-for-5. Did special teams decide this one?");
    assert.ok(result.includes("2") && result.includes("5"), locale);
    assert.doesNotMatch(result, /went|special teams|\{\d+\}/);
  }
});
