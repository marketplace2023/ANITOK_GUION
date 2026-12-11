import type { Anime, GenerateResponse, NewsItem } from "../types";

export type ScriptDraft = {
  anime: Anime;
  brief: string;
  news?: NewsItem;
  spoilers: boolean;
  exactLength: boolean;
  response: GenerateResponse;
};

export type SavedScript = ScriptDraft & { id: string; updatedAt: string };
const prefix = (user: string) => `animetok:scripts:v1:${encodeURIComponent(user)}:`;

function parseSavedScript(raw: string | null): SavedScript | undefined {
  if (!raw) return;
  try {
    const saved = JSON.parse(raw) as SavedScript;
    if (saved?.id && saved.anime?.id && saved.updatedAt && saved.response?.script?.title) return saved;
  } catch { /* Ignora un registro que el navegador no pueda recuperar. */ }
}

export function readSavedScript(user: string, id: string, storage = localStorage) {
  return parseSavedScript(storage.getItem(prefix(user) + id));
}

export function listSavedScripts(user: string, storage = localStorage) {
  const start = prefix(user);
  const scripts: SavedScript[] = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(start)) continue;
    const item = parseSavedScript(storage.getItem(key));
    if (item) scripts.push(item);
  }
  return scripts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function saveScript(user: string, draft: ScriptDraft, id: string = crypto.randomUUID(), storage = localStorage) {
  const item = { ...draft, id, updatedAt: new Date().toISOString() };
  storage.setItem(prefix(user) + id, JSON.stringify(item));
  return item;
}

export const formatTag = (tag: string) => tag.startsWith("#") ? tag : `#${tag}`;
export const cleanNarration = (text: string) => text.replace(/\r\n?/g, "\n").normalize("NFC").trim();
export const exportable = (draft: ScriptDraft) => {
  const length = cleanNarration(draft.response.script.narration).length;
  return length > 0 && (!draft.exactLength || length === draft.response.stats.targetChars);
};

export function updateNarration(response: GenerateResponse, narration: string): GenerateResponse {
  const text = cleanNarration(narration);
  const { script, stats } = response;
  const narrationChars = text.length;
  let scenes = script.scenes;
  if (text !== cleanNarration(script.narration) && scenes.length) {
    const parts = typeof Intl.Segmenter === "function"
      ? [...new Intl.Segmenter("es", { granularity: "sentence" }).segment(text)].map(({ segment }) => segment.trim())
      : text.split(/\s+(?=\p{Lu})/u);
    scenes = scenes.map((scene, index, all) => {
      const start = Math.round(index * parts.length / all.length);
      const end = Math.round((index + 1) * parts.length / all.length);
      const lines = parts.slice(start, end);
      if (index === 0) lines.unshift(script.hook);
      if (index === all.length - 1) lines.push(script.cta);
      return { ...scene, voiceover: lines.filter(Boolean).join(" ") };
    });
  }
  return {
    ...response,
    script: { ...script, narration, scenes },
    stats: { ...stats, narrationChars, lengthStatus: narrationChars === stats.targetChars ? "exact" : "unmatched" },
  };
}

export function formatDate(value?: string) {
  if (!value) return;
  const date = new Date(value);
  if (Number.isFinite(date.getTime())) return date.toLocaleDateString("es");
}

export function formatScript(response: GenerateResponse) {
  const { script, sources = [] } = response;
  const plan = script.scenes.map((scene) => [
    `[${scene.time}] ${scene.visual}`,
    scene.voiceover && `Locución: ${scene.voiceover}`,
    scene.onScreenText && `En pantalla: ${scene.onScreenText}`,
  ].filter(Boolean).join("\n"));
  const references = sources.map((source) => [
    [source.title, source.publisher].filter(Boolean).join(" · "),
    source.url,
    formatDate(source.publishedAt) && `Publicado el ${formatDate(source.publishedAt)}`,
    formatDate(source.consultedAt) && `Consultado el ${formatDate(source.consultedAt)}`,
  ].filter(Boolean).join("\n"));
  return [
    script.title,
    `GANCHO\n${script.hook}`,
    script.alternateHook && `GANCHO ALTERNATIVO\n${script.alternateHook.text}\n${script.alternateHook.approach}`,
    `NARRACIÓN\n${cleanNarration(script.narration)}`,
    `CIERRE\n${script.cta}`,
    plan.length && `PLAN VISUAL\n${plan.join("\n\n")}`,
    `CAPTION Y HASHTAGS\n${script.caption}\n${script.hashtags.map(formatTag).join(" ")}`,
    script.seoKeywords?.length && `PALABRAS CLAVE SEO\n${script.seoKeywords.join(", ")}`,
    script.postingTip && `SUGERENCIA EDITORIAL DE PUBLICACIÓN\n${script.postingTip}`,
    references.length && `FUENTES\n${references.join("\n\n")}`,
  ].filter(Boolean).join("\n\n");
}
