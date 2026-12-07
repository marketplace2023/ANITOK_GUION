import assert from "node:assert/strict";
import test from "node:test";
import { adjustSpanishLength, cleanNarration, narrationRevision, selectNarration } from "../src/narrationLength.js";

test("counts the text as copied, including punctuation and spaces between sections", () => {
  const narration = "La magia exige paciencia. Vivir también.";
  const draft = [["La magia pide calma.", "La magia exige paciencia."], ["Vivir tambie\u0301n.", "La vida enseña."]];

  const choice = selectNarration(draft, narration.length);

  assert.equal(choice?.length, narration.length);
  assert.equal(choice?.parts.join(" "), narration);
  assert.equal(cleanNarration("  Una idea.\r\nOtra idea.  "), "Una idea.\nOtra idea.");
});

test("reports a short draft's real length when no phrasing meets the target", () => {
  const draft = [["Un viaje."], ["Una amistad.", "Una despedida."]];

  assert.deepEqual(selectNarration(draft, 900), { parts: ["Un viaje.", "Una despedida."], length: 24 });
});

test("keeps complete opening sentences and budgets for the separator", () => {
  const sentences = Array.from({ length: 9 }, () => "Frieren observa cómo el tiempo cambia a sus compañeros de viaje.");
  const target = 700;
  const revision = narrationRevision(sentences.join(" "), target, "es");

  assert.ok(revision.prefix.length > 0);
  assert.equal([...revision.prefix, revision.text].join(" "), sentences.join(" "));
  assert.equal(revision.prefix.join(" ").length + 1 + revision.target, target);
});

test("adjusts a short mismatch with a whole equivalent expression", () => {
  const expected = "De repente, Frieren se detiene.";
  assert.deepEqual(adjustSpanishLength(["De pronto, Frieren se detiene."], expected.length), [expected]);
});
