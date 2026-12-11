import assert from "node:assert/strict";
import { test } from "node:test";
import { exportable, formatScript, listSavedScripts, readSavedScript, saveScript, updateNarration, type ScriptDraft } from "../src/lib/scriptDraft.ts";

class MemoryStorage implements Storage {
  records = new Map<string, string>();
  get length() { return this.records.size; }
  clear() { this.records.clear(); }
  key(index: number) { return [...this.records.keys()][index] ?? null; }
  getItem(key: string) { return this.records.get(key) ?? null; }
  removeItem(key: string) { this.records.delete(key); }
  setItem(key: string, value: string) { this.records.set(key, value); }
}

const draft: ScriptDraft = {
  anime: { id: 1, title: { english: "Anime de prueba" } },
  brief: "Cuenta esta historia.", spoilers: false, exactLength: false,
  response: {
    provider: "gemini", model: "modelo-de-prueba", trends: null,
    stats: { narrationChars: 13, targetChars: 20, lengthStatus: "unmatched" },
    script: {
      title: "Una historia", hook: "¿Lo sabías?", narration: "Una historia.",
      cta: "Cuéntame más.", caption: "Una historia", hashtags: ["anime"], seoKeywords: ["anime explicado"],
      scenes: [{ time: "0–3 s", visual: "Muestra un reloj", voiceover: "Una historia.", onScreenText: "Narración" }],
      postingTip: "Publica cerca del estreno.",
    },
    sources: [{ title: "Anuncio", publisher: "Medio", url: "https://example.com/noticia", consultedAt: "2026-12-11T14:00:00Z" }],
  },
};

test("guarda, reabre y exporta el guion completo por cuenta", () => {
  const storage = new MemoryStorage();
  saveScript("cuenta:a", draft, "borrador-1", storage);
  const reopened = readSavedScript("cuenta:a", "borrador-1", storage);
  assert.ok(reopened);
  assert.deepEqual(reopened.response, draft.response);
  assert.deepEqual(listSavedScripts("cuenta", storage), []);
  assert.equal(readSavedScript("cuenta", "borrador-1", storage), undefined);
  const exported = formatScript(reopened.response);
  for (const text of ["Una historia.", "PLAN VISUAL", "Muestra un reloj", "#anime", "anime explicado", "https://example.com/noticia", "Consultado el"]) {
    assert.ok(exported.includes(text), text);
  }

  const updated = { ...reopened, response: updateNarration(reopened.response, "Un guion actualizado") };
  saveScript("cuenta:a", updated, "borrador-1", storage);
  assert.equal(listSavedScripts("cuenta:a", storage).length, 1);
  assert.equal(readSavedScript("cuenta:a", "borrador-1", storage)?.response.script.narration, "Un guion actualizado");
});

test("el modo exacto permite guardar mientras espera un ajuste y habilita exportar al llegar al objetivo", () => {
  const strict = { ...draft, exactLength: true };
  assert.equal(exportable(draft), true);
  assert.equal(exportable(strict), false);
  const edited = "Un guion actualizado";
  const response = updateNarration(draft.response, edited);
  assert.equal(response.stats.lengthStatus, "exact");
  assert.ok(response.script.scenes[0].voiceover.includes(edited));
  assert.equal(exportable({ ...strict, response }), true);
});
