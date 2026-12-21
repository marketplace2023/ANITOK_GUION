import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { GoogleGenAI } from "@google/genai";
import { DomUtils, parseDocument } from "htmlparser2";
import { config } from "./config.js";
import { memo, queryAniList } from "./anilist.js";
import { getLiveChart, readLimited } from "./livechart.js";
import { generateJson } from "./ai.js";

// Busca fotogramas para una escena descrita en texto ("Eren besa la mano de Historia"):
// 1. Gemini con la búsqueda de Google encuentra páginas que hablan de esa escena.
// 2. El servidor lee esas páginas y extrae sus imágenes grandes y horizontales.
// 3. La visión de Gemini (o un modelo de visión de OpenRouter) compara cada imagen con la descripción.
// Las imágenes solo se sirven a través de un proxy con URL firmada: nunca se aceptan URLs del cliente.

export type StillCandidate = {
  id: string; token: string; source: string; sourceTitle: string; origin: "web" | "fandom" | "livechart";
  width: number; height: number; type: string; score: number | null; reason: string;
};
export type StillSearch = { candidates: StillCandidate[]; verified: boolean; pagesChecked: number; provider: string | null };

const debug = (...args: unknown[]) => { if (process.env.STILLS_DEBUG) console.log("[stills]", ...args); };
const UA = "Mozilla/5.0 (compatible; AnimeTokAI/1.0; +scene-material)";
const MAX_IMAGE = 4_000_000;
const MAX_VISION_IMAGE = 2_500_000;
const TYPES: Record<string, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

/* ---------- Red: solo direcciones públicas ---------- */

export function isPrivateAddress(ip: string): boolean {
  if (ip.startsWith("::ffff:")) return isPrivateAddress(ip.slice(7));
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
      || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
  }
  const v6 = ip.toLowerCase();
  return v6 === "::" || v6 === "::1" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith("ff");
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || (url.port && !["80", "443"].includes(url.port))) {
    throw new Error("URL no permitida");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  if (!addresses.length || addresses.some(isPrivateAddress)) throw new Error("Dirección no permitida");
  return url;
}

// fetch que revisa cada salto de redirección contra direcciones internas
async function publicFetch(raw: string, accept: string, signal: AbortSignal): Promise<Response> {
  let current = raw;
  for (let hop = 0; hop < 4; hop++) {
    const url = await assertPublicUrl(current);
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: accept, "Accept-Language": "es,en;q=0.8,ja;q=0.6" }, redirect: "manual", signal });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      await res.body?.cancel();
      current = new URL(res.headers.get("location")!, url).href;
      continue;
    }
    return res;
  }
  throw new Error("Demasiadas redirecciones");
}

/* ---------- Imágenes ---------- */

export function imageInfo(buf: Buffer): { type: string; width: number; height: number } | null {
  if (buf.length >= 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { type: TYPES.png, width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 30 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8X") return { type: TYPES.webp, width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    if (chunk === "VP8 ") return { type: TYPES.webp, width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (chunk === "VP8L") {
      const bits = buf.readUInt32LE(21);
      return { type: TYPES.webp, width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    return null;
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      const length = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { type: TYPES.jpeg, height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      i += 2 + length;
    }
  }
  return null;
}

const NOISE = /\.(svg|gif|ico)(\?|$)|logo|avatar|icon|emoji|sprite|favicon|gravatar|placeholder|pixel|badge|button|banner-ad|\/ads?\//i;

function largestFromSrcset(srcset: string): string | undefined {
  return srcset.split(",").map((part) => part.trim().split(/\s+/))
    .map(([url, size]) => ({ url, size: parseFloat(size ?? "1") || 1 }))
    .sort((a, b) => b.size - a.size)[0]?.url;
}

// Imágenes de una página: primero la principal (og:image), después las del artículo
export function extractImages(html: string, pageUrl: string, limit = 8): string[] {
  const doc = parseDocument(html);
  const found: string[] = [];
  const add = (value?: string) => {
    if (!value || value.startsWith("data:")) return;
    try {
      const url = new URL(value.trim(), pageUrl);
      if (["http:", "https:"].includes(url.protocol) && !NOISE.test(url.href) && !found.includes(url.href)) found.push(url.href);
    } catch { /* URL mal formada */ }
  };
  for (const meta of DomUtils.getElementsByTagName("meta", doc)) {
    const key = (meta.attribs.property || meta.attribs.name || "").toLowerCase();
    if (["og:image", "og:image:secure_url", "twitter:image", "twitter:image:src"].includes(key)) add(meta.attribs.content);
  }
  for (const img of DomUtils.getElementsByTagName("img", doc)) {
    const a = img.attribs;
    const width = Number(a.width);
    if (width && width < 400) continue;
    add(largestFromSrcset(a["data-srcset"] || a.srcset || "") || a["data-src"] || a["data-lazy-src"] || a["data-original"] || a.src);
    if (found.length >= limit) break;
  }
  return found.slice(0, limit);
}

/* ---------- Firma para el proxy de imágenes ---------- */

const secret = () => config.AUTH_SECRET || "animetok-stills-dev-secret";
const mac = (value: string) => createHmac("sha256", secret()).update(`still:${value}`).digest("base64url");

export function signImage(url: string): string {
  return `${Buffer.from(url).toString("base64url")}.${mac(url)}`;
}

export function verifyImage(token: string): string | null {
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;
  const url = Buffer.from(encoded, "base64url").toString("utf8");
  const expected = Buffer.from(mac(url));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given) ? url : null;
}

export async function fetchImage(url: string, signal: AbortSignal, limit = MAX_IMAGE) {
  const res = await publicFetch(url, "image/avif,image/webp,image/jpeg,image/png,image/*;q=0.8", signal);
  if (!res.ok) { await res.body?.cancel(); throw new Error(`Imagen ${res.status}`); }
  const body = await readLimited(res, limit);
  const info = imageInfo(body);
  if (!info) throw new Error("Formato de imagen no admitido");
  return { body, ...info };
}

/* ---------- Búsqueda ---------- */

type AnimeContext = { titles: string[]; characters: string[] };
const animeContext = memo<AnimeContext>(24 * 3_600_000);

function getAnimeContext(id: number) {
  return animeContext(String(id), async () => {
    const data = await queryAniList<{ Media: { title: Record<string, string | null>; characters: { nodes: { name: { full: string; native: string | null } }[] } } | null }>(
      `query ($id: Int) { Media(id: $id, type: ANIME) { title { english romaji native } characters(sort: [ROLE, RELEVANCE], perPage: 16) { nodes { name { full native } } } } }`, { id });
    if (!data.Media) throw new Error("Anime no encontrado");
    return {
      titles: [data.Media.title.english, data.Media.title.romaji, data.Media.title.native].filter((t): t is string => Boolean(t)),
      characters: data.Media.characters.nodes.map((c) => [c.name.full, c.name.native].filter(Boolean).join(" / ")),
    };
  });
}

const geminiModels = () => [config.GEMINI_MODEL, ...config.GEMINI_FALLBACK_MODELS.split(",").map((m) => m.trim()).filter(Boolean)];

// Gemini con la herramienta de búsqueda de Google: devolvemos las páginas que usó como fuente.
// Es opcional: si la clave no tiene cuota de búsqueda, se pausa una hora y seguimos con las wikis.
let groundingPausedUntil = 0;

async function searchPages(anime: AnimeContext, description: string, signal: AbortSignal): Promise<{ url: string; title: string }[]> {
  if (!config.GEMINI_API_KEY || groundingPausedUntil > Date.now()) return [];
  const ai = new GoogleGenAI({ apiKey: config.GEMINI_API_KEY });
  const prompt = [
    `Busca en la web páginas que muestren capturas de pantalla (fotogramas) del anime "${anime.titles.join(" / ")}" de esta escena concreta:`,
    `"${description}"`,
    `Personajes de la serie: ${anime.characters.slice(0, 12).join(", ")}.`,
    "Prioriza resúmenes de episodios, wikis de la serie, artículos y reseñas con imágenes del anime. Busca en inglés y en japonés.",
    "Evita fan art, figuras, cosplay, videojuegos y tiendas. Resume en una línea qué páginas encontraste.",
  ].join("\n");
  for (const model of geminiModels()) {
    try {
      const response = await ai.models.generateContent({
        model, contents: prompt, config: { tools: [{ googleSearch: {} }], temperature: 0.2, abortSignal: signal },
      });
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const pages = chunks.flatMap((c) => c.web?.uri ? [{ url: c.web.uri, title: c.web.title ?? "" }] : []);
      return [...new Map(pages.map((p) => [p.url, p])).values()].slice(0, 8);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (signal.aborted) return [];
      if (/RESOURCE_EXHAUSTED|"code":429|quota/i.test(msg)) {
        groundingPausedUntil = Date.now() + 60 * 60_000;
        debug("búsqueda de Google sin cuota: se pausa una hora");
        return [];
      }
      debug(`búsqueda con ${model} falló:`, msg.slice(0, 120));
    }
  }
  return [];
}

/* ---------- Wikis de Fandom (API pública de MediaWiki, sin clave) ---------- */

type Source = { url: string; source: string; sourceTitle: string; origin: StillCandidate["origin"] };
const fandomWikis = memo<string | null>(24 * 3_600_000);
const wikiSlug = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
const baseTitle = (t: string) => t.split(/[:：]/)[0]
  .replace(/\b(\d+(st|nd|rd|th)\s+season|season\s+\d+|part\s+\d+|cour\s+\d+|final\s+season|the\s+movie|movie)\b.*$/i, "").trim();

async function fandomApi<T>(host: string, params: Record<string, string>, signal: AbortSignal): Promise<T> {
  const url = `https://${host}/api.php?${new URLSearchParams({ ...params, format: "json", formatversion: "2" })}`;
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, redirect: "manual", signal });
  if (!res.ok) { await res.body?.cancel(); throw new Error(`Fandom ${res.status}`); }
  return JSON.parse((await readLimited(res, 2_000_000)).toString("utf8")) as T;
}

// Encuentra la wiki de la serie probando subdominios derivados del título (sigue redirecciones entre wikis)
export function fandomCandidates(titles: string[]): string[] {
  const names = titles.filter((t) => /^[\x00-\u024f\s\p{P}]+$/u.test(t)).flatMap((t) => {
    const base = baseTitle(t);
    const words = base.split(/\s+/).filter(Boolean);
    return [wikiSlug(base), wikiSlug(t), words.length > 2 ? wikiSlug(words.slice(0, 2).join("")) : "", wikiSlug(words[0] ?? "")];
  });
  return [...new Set(names.filter((n) => n.length >= 4))].slice(0, 6);
}

async function findFandomWiki(animeId: number, anime: AnimeContext, signal: AbortSignal): Promise<string | null> {
  return fandomWikis(String(animeId), async () => {
    for (const name of fandomCandidates(anime.titles)) {
      let host = `${name}.fandom.com`;
      for (let hop = 0; hop < 2; hop++) {
        const res = await fetch(`https://${host}/api.php?action=query&meta=siteinfo&format=json`, { headers: { "User-Agent": UA }, redirect: "manual", signal }).catch(() => null);
        if (!res) break;
        await res.body?.cancel();
        const next = res.headers.get("location");
        if (res.status === 200) return host;
        if (res.status >= 300 && res.status < 400 && next) {
          const target = new URL(next, `https://${host}`).hostname;
          if (!/^[a-z0-9-]+\.fandom\.com$/.test(target) || target === "community.fandom.com") break;
          host = target; continue;
        }
        break;
      }
    }
    return null;
  });
}

// Traduce la escena a búsquedas cortas en inglés para la wiki (cualquier proveedor de IA sirve)
async function wikiQueries(anime: AnimeContext, description: string, signal: AbortSignal): Promise<string[]> {
  try {
    const { data } = await generateJson<{ queries: string[] }>([
      `Escena del anime "${anime.titles[0]}": "${description}".`,
      `Personajes: ${anime.characters.slice(0, 12).join(", ")}.`,
      "Escribe 3 búsquedas cortas en inglés (3 a 6 palabras) para encontrar capturas de esta escena en la wiki de Fandom de la serie.",
      "Usa los nombres de los personajes tal como aparecen en la wiki en inglés y palabras visibles (lugar, objeto, acción).",
      'Responde solo JSON: {"queries":["..."]}',
    ].join("\n"), undefined, { budgetMs: 10_000, temperature: 0.2, signal });
    const queries = (data.queries ?? []).filter((q) => typeof q === "string" && q.trim()).map((q) => q.trim().slice(0, 80)).slice(0, 3);
    if (queries.length) return queries;
  } catch (error) { debug("no se pudieron generar búsquedas:", error instanceof Error ? error.message : error); }
  return [description];
}

type WikiImage = { title: string; url?: string; descriptionurl?: string; width?: number; height?: number };
const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3);

async function fandomSources(animeId: number, anime: AnimeContext, description: string, signal: AbortSignal): Promise<Source[]> {
  try {
    const [host, queries] = await Promise.all([findFandomWiki(animeId, anime, signal), wikiQueries(anime, description, signal)]);
    if (!host) { debug("sin wiki de Fandom"); return []; }
    const searches = await Promise.all(queries.flatMap((q) => [
      fandomApi<{ query?: { search: { title: string }[] } }>(host, { action: "query", list: "search", srsearch: q, srnamespace: "6", srlimit: "10" }, signal).catch(() => null),
      fandomApi<{ query?: { search: { title: string }[] } }>(host, { action: "query", list: "search", srsearch: q, srnamespace: "0", srlimit: "3" }, signal).catch(() => null),
    ]));
    const files = new Set<string>();
    const articles: string[] = [];
    searches.forEach((r, i) => (r?.query?.search ?? []).forEach((hit) => (i % 2 === 0 ? files.add(hit.title) : !articles.includes(hit.title) && articles.push(hit.title))));
    const info = async (params: Record<string, string>) => (await fandomApi<{ query?: { pages?: { title: string; imageinfo?: WikiImage[] }[] } }>(host,
      { action: "query", prop: "imageinfo", iiprop: "url|size", ...params }, signal).catch(() => null))?.query?.pages ?? [];
    const [direct, ...fromArticles] = await Promise.all([
      files.size ? info({ titles: [...files].slice(0, 40).join("|") }) : Promise.resolve([]),
      ...articles.slice(0, 2).map((title) => info({ generator: "images", titles: title, gimlimit: "80" })),
    ]);
    const terms = new Set([...queries, description].flatMap(words));
    const scored = [...direct.map((p) => ({ p, bonus: 3 })), ...fromArticles.flat().map((p) => ({ p, bonus: 0 }))]
      .flatMap(({ p, bonus }) => {
        const img = p.imageinfo?.[0];
        if (!img?.url || !img.width || !img.height || img.width < 640 || img.width / img.height < 1.2) return [];
        const overlap = words(p.title).filter((w) => terms.has(w)).length;
        return [{ title: p.title, url: img.url, page: img.descriptionurl ?? `https://${host}/wiki/${encodeURIComponent(p.title)}`, score: overlap + bonus }];
      })
      .sort((a, b) => b.score - a.score);
    const unique = [...new Map(scored.map((s) => [s.url, s])).values()].slice(0, 14);
    debug(`Fandom ${host}: ${files.size} archivos, artículos ${articles.slice(0, 2).join(" / ")}, ${unique.length} candidatas`);
    return unique.map((s) => ({ url: s.url, source: s.page, sourceTitle: `${host.replace(".fandom.com", "")} wiki · ${s.title.replace(/^File:/, "").replace(/\.\w+$/, "")}`, origin: "fandom" }));
  } catch (error) {
    debug("Fandom falló:", error instanceof Error ? error.message : error);
    return [];
  }
}

type PageImages = { page: string; title: string; images: string[] };

async function readPage(page: { url: string; title: string }, signal: AbortSignal): Promise<PageImages | null> {
  try {
    const res = await publicFetch(page.url, "text/html,application/xhtml+xml", signal);
    if (!res.ok || !res.headers.get("content-type")?.includes("html")) { await res.body?.cancel(); return null; }
    const finalUrl = res.url || page.url;
    const html = (await readLimited(res, 2_500_000)).toString("utf8");
    const title = html.match(/<title[^>]*>([^<]{1,200})/i)?.[1]?.trim() || page.title || new URL(finalUrl).hostname;
    // La redirección de Google se resuelve al leer la página: guardamos la dirección real
    const location = finalUrl.includes("vertexaisearch.cloud.google.com") ? page.url : finalUrl;
    return { page: location, title: decodeEntities(title), images: extractImages(html, finalUrl) };
  } catch { return null; }
}

const decodeEntities = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

type Loaded = Omit<StillCandidate, "token" | "score" | "reason"> & { url: string; body: Buffer; hash: string };

export const candidateId = (url: string) => createHash("sha1").update(url).digest("hex").slice(0, 16);

async function loadCandidates(list: Source[], signal: AbortSignal) {
  const seen = new Set<string>();
  const results = await Promise.allSettled(list.map(async (item) => {
    const image = await fetchImage(item.url, signal);
    // Fotogramas: horizontales y con resolución suficiente para reencuadrar en vertical
    if (image.width < 640 || image.width / image.height < 1.2) return null;
    const hash = createHash("sha1").update(image.body).digest("hex").slice(0, 16);
    return { ...item, id: candidateId(item.url), hash, width: image.width, height: image.height, type: image.type, body: image.body } as Loaded;
  }));
  return results.flatMap((r) => {
    if (r.status !== "fulfilled" || !r.value) return [];
    if (seen.has(r.value.hash)) return [];
    seen.add(r.value.hash);
    return [r.value];
  });
}

/* ---------- Verificación visual ---------- */

type Verdict = { index: number; score: number; reason: string };

function visionPrompt(anime: AnimeContext, description: string, count: number) {
  return [
    `Eres editor de vídeo. Necesito un fotograma del anime "${anime.titles[0]}" para esta escena: "${description}".`,
    `Personajes: ${anime.characters.slice(0, 12).join(", ")}.`,
    `Te paso ${count} imágenes numeradas desde 1. Evalúa cada una de 0 a 10:`,
    "10 = es exactamente esa escena del anime; 6-8 = mismo momento o personajes con otro encuadre; 3-5 = mismo anime pero otra escena;",
    "0-2 = no es del anime, es fan art, figura, cosplay, manga escaneado, collage, miniatura con texto grande o captura de otro anime.",
    'Responde solo JSON: {"results":[{"index":1,"score":0,"reason":"motivo breve en español"}]}',
  ].join("\n");
}

function parseVerdicts(raw: string, count: number): Verdict[] {
  const json = JSON.parse(raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")) as { results?: Verdict[] };
  return (json.results ?? []).filter((v) => Number.isInteger(v.index) && v.index >= 1 && v.index <= count)
    .map((v) => ({ index: v.index, score: Math.max(0, Math.min(10, Number(v.score) || 0)), reason: String(v.reason ?? "").slice(0, 200) }));
}

async function verifyWithGemini(prompt: string, images: Loaded[], signal: AbortSignal): Promise<{ verdicts: Verdict[]; model: string }> {
  const ai = new GoogleGenAI({ apiKey: config.GEMINI_API_KEY! });
  const parts = [{ text: prompt }, ...images.flatMap((img, i) => [
    { text: `Imagen ${i + 1}:` },
    { inlineData: { mimeType: img.type, data: img.body.toString("base64") } },
  ])];
  let lastError: unknown;
  for (const model of geminiModels()) {
    try {
      const response = await ai.models.generateContent({
        model, contents: [{ role: "user", parts }],
        config: { responseMimeType: "application/json", temperature: 0, abortSignal: signal },
      });
      return { verdicts: parseVerdicts(response.text ?? "", images.length), model };
    } catch (error) {
      signal.throwIfAborted();
      lastError = error;
    }
  }
  throw lastError;
}

async function verifyWithOpenRouter(prompt: string, images: Loaded[], signal: AbortSignal): Promise<{ verdicts: Verdict[]; model: string }> {
  const model = config.OPENROUTER_MODELS.split(",").map((m) => m.trim()).find((m) => /vl|vision/i.test(m));
  if (!config.OPENROUTER_API_KEY || !model) throw new Error("Sin modelo de visión de respaldo");
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST", signal,
    headers: { Authorization: `Bearer ${config.OPENROUTER_API_KEY}`, "Content-Type": "application/json", "X-Title": "AnimeTok AI" },
    body: JSON.stringify({
      model, temperature: 0, response_format: { type: "json_object" },
      messages: [{ role: "user", content: [{ type: "text", text: prompt }, ...images.map((img) => ({
        type: "image_url", image_url: { url: `data:${img.type};base64,${img.body.toString("base64")}` },
      }))] }],
    }),
  });
  const json = await res.json() as { choices?: { message?: { content?: string } }[]; error?: { message?: string } };
  if (!res.ok || json.error) throw new Error(`OpenRouter ${res.status}: ${json.error?.message ?? "error"}`);
  return { verdicts: parseVerdicts(json.choices?.[0]?.message?.content ?? "", images.length), model };
}

/* ---------- Flujo completo ---------- */

export async function searchStills(input: { animeId: number; description: string; exclude?: string[] }, budgetMs = 48_000): Promise<StillSearch> {
  const deadline = Date.now() + budgetMs;
  const left = () => deadline - Date.now();
  const within = (ms: number) => AbortSignal.timeout(Math.max(1_000, ms));
  const anime = await getAnimeContext(input.animeId);
  const exclude = new Set(input.exclude ?? []);

  const [pages, wiki, livechart] = await Promise.all([
    searchPages(anime, input.description, within(Math.min(15_000, left() - 25_000))),
    fandomSources(input.animeId, anime, input.description, within(Math.min(22_000, left() - 20_000))),
    getLiveChart(input.animeId).catch(() => null),
  ]);
  debug(`${pages.length} páginas web y ${wiki.length} imágenes de wiki en ${budgetMs - left()} ms`);
  const read = (await Promise.all(pages.map((p) => readPage(p, within(Math.min(8_000, left() - 18_000))))))
    .filter((p): p is PageImages => Boolean(p));
  if (pages.length) debug(`${read.length} páginas leídas en ${budgetMs - left()} ms`, read.map((p) => `${p.title}: ${p.images.length}`));

  // Wiki primero (capturas con nombre de escena), después la web repartida entre páginas y LiveChart al final
  const web: Source[] = [];
  for (let round = 0; round < 8 && web.length < 10; round++) {
    for (const p of read) {
      const url = p.images[round];
      if (url) web.push({ url, source: p.page, sourceTitle: p.title, origin: "web" });
    }
  }
  const promo: Source[] = (livechart?.images ?? []).filter((i) => i.id !== "poster").slice(0, 3)
    .map((image) => ({ url: image.url, source: livechart!.sourceUrl, sourceTitle: `LiveChart · ${image.label}`, origin: "livechart" }));
  const queue = [...new Map([...wiki.slice(0, 10), ...web, ...promo].map((q) => [q.url, q])).values()]
    .filter((q) => !exclude.has(candidateId(q.url)));
  const loaded = (await loadCandidates(queue.slice(0, 20), within(Math.min(9_000, left() - 9_000)))).slice(0, 10);

  debug(`${loaded.length} imágenes válidas de ${queue.length} en ${budgetMs - left()} ms`);
  let verdicts: Verdict[] = [];
  let provider: string | null = null;
  if (loaded.length) {
    const forVision = loaded.filter((c) => c.body.length <= MAX_VISION_IMAGE);
    const prompt = visionPrompt(anime, input.description, forVision.length);
    for (const verify of [verifyWithGemini, verifyWithOpenRouter]) {
      if (left() < 5_000 || !forVision.length) break;
      try {
        const result = await verify(prompt, forVision, within(left() - 1_500));
        verdicts = result.verdicts.map((v) => ({ ...v, index: loaded.indexOf(forVision[v.index - 1]) + 1 }));
        provider = result.model;
        break;
      } catch (error) { console.warn("[stills] verificación falló:", error instanceof Error ? error.message : error); }
    }
  }

  debug(`verificación ${provider ?? "sin verificar"} en ${budgetMs - left()} ms`);
  const candidates: StillCandidate[] = loaded.map((c, i) => {
    const verdict = verdicts.find((v) => v.index === i + 1);
    return {
      id: c.id, token: signImage(c.url), source: c.source, sourceTitle: c.sourceTitle, origin: c.origin,
      width: c.width, height: c.height, type: c.type, score: verdict?.score ?? null, reason: verdict?.reason ?? "",
    };
  });
  candidates.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.width - a.width);
  return { candidates: provider ? candidates.filter((c) => (c.score ?? 0) >= 3).slice(0, 6) : candidates.slice(0, 6), verified: Boolean(provider), pagesChecked: read.length, provider };
}
