import { DomUtils, parseDocument } from "htmlparser2";
import { z } from "zod";
import { memo, queryAniList } from "./anilist.js";

const ORIGIN = "https://www.livechart.me";
export type LiveChartImage = { id: string; label: string; url: string; thumbnail: string; copyright: string };
export type LiveChartResult = {
  status: "available" | "not-found" | "unavailable";
  sourceUrl: string;
  id?: number;
  title?: string;
  synopsis?: string;
  synopsisSource?: string;
  studios?: string[];
  premiere?: string;
  rating?: number;
  nextEpisode?: number;
  images: LiveChartImage[];
  galleryAvailable?: boolean;
};
type AnimeIdentity = { id: number; idMal?: number; title: { romaji?: string; english?: string } };
const entrySchema = z.object({
  databaseId: z.coerce.string().regex(/^\d+$/), romanizedNativeTitle: z.string().max(500).nullish(), englishTitle: z.string().max(500).nullish(),
  anilistUrl: z.string().nullish(), malUrl: z.string().nullish(),
  synopsis: z.object({ markdown: z.string().max(30_000).nullish(), source: z.string().max(1000).nullish() }).nullish(),
  studios: z.array(z.object({ name: z.string().max(500) })).max(30).nullish(),
  startDate: z.object({ value: z.string().refine((v) => Number.isFinite(Date.parse(v))).nullish() }).nullish(),
  nextEpisode: z.object({ number: z.number().finite().nonnegative().nullish() }).nullish(),
  aggregateRating: z.object({ weightedValue: z.number().min(0).max(10).nullish() }).nullish(),
  poster: z.object({ url: z.string().nullish() }).nullish(),
});
type Entry = z.infer<typeof entrySchema>;
const identities = memo<AnimeIdentity>(60 * 60_000);
const cache = new Map<number, { expires: number; data: LiveChartResult }>();
const pending = new Map<number, Promise<LiveChartResult>>();
const normalize = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// Only public image URLs published by LiveChart; never fetch arbitrary client URLs.
export function imageUrl(value?: string | null): string | undefined {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && url.hostname === "u.livechart.me" && !url.port && !url.username && !url.password
      && /^\/(anime|anime_visuals)\//.test(url.pathname)) return url.href;
  } catch { /* malformed upstream image */ }
}

export function searchCandidates(html: string, titles: string[]): number[] {
  const nodes = DomUtils.findAll((node) => Object.hasOwn(node.attribs, "data-anime-item-id"), parseDocument(html).children);
  const wanted = titles.map(normalize);
  return [...new Set(nodes.map(({ attribs }) => {
    const exact = [attribs["data-anime-item-romanized-native-title"], attribs["data-anime-item-english-title"]]
      .some((title) => title && wanted.includes(normalize(title)));
    return { id: Number(attribs["data-anime-item-id"]), exact };
  }).filter((item) => Number.isSafeInteger(item.id) && item.id > 0)
    .sort((a, b) => Number(b.exact) - Number(a.exact)).map((item) => item.id))].slice(0, 4);
}

export function matchesIdentity(entry: Entry, anime: AnimeIdentity): boolean {
  const idAt = (value: string | null | undefined, host: string) => {
    try { const u = new URL(value!); return u.hostname === host ? Number(u.pathname.match(/^\/anime\/(\d+)(?:\/|$)/)?.[1]) : NaN; }
    catch { return NaN; }
  };
  return idAt(entry.anilistUrl, "anilist.co") === anime.id
    || Boolean(anime.idMal && idAt(entry.malUrl, "myanimelist.net") === anime.idMal);
}

export function galleryImages(html: string, animeId: number): LiveChartImage[] {
  const nodes = DomUtils.findAll((node) => Object.hasOwn(node.attribs, "data-anime-visual-id"), parseDocument(html).children);
  const images = new Map<string, LiveChartImage>();
  for (const { attribs, children } of nodes) {
    if (Number(attribs["data-anime-visual-anime-id"]) !== animeId) continue;
    const id = attribs["data-anime-visual-id"];
    const url = imageUrl(attribs["data-anime-visual-url"]);
    if (!/^\d+$/.test(id) || !url) continue;
    const thumbnail = DomUtils.findOne((node) => node.name === "img", children)?.attribs.src;
    images.set(id, { id, url, label: (attribs["data-anime-visual-label"] || "Visual promocional").slice(0, 240),
      thumbnail: imageUrl(thumbnail) || url,
      copyright: (attribs["data-anime-visual-copyright-notices"] || "").slice(0, 500) });
  }
  return [...images.values()].slice(0, 48);
}

export async function readLimited(response: Response, limit: number): Promise<Buffer> {
  if (Number(response.headers.get("content-length")) > limit) { await response.body?.cancel(); throw new Error("Archivo demasiado grande"); }
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Respuesta vacía");
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.length;
      if (size > limit) throw new Error("Archivo demasiado grande");
      chunks.push(value);
    }
  } finally { await reader.cancel(); reader.releaseLock(); }
  return Buffer.concat(chunks);
}

async function page(path: string, signal: AbortSignal): Promise<string> {
  const res = await fetch(`${ORIGIN}${path}`, { headers: { Accept: "text/html", "User-Agent": "AnimeTokAI/1.0" }, signal, redirect: "error" });
  if (!res.ok || !res.headers.get("content-type")?.includes("text/html")) { await res.body?.cancel(); throw new Error(`LiveChart ${res.status}`); }
  const html = (await readLimited(res, 2_000_000)).toString("utf8");
  if (/<title>\s*Just a moment/i.test(html)) throw new Error("LiveChart no está disponible");
  return html;
}

async function enrich(anime: AnimeIdentity): Promise<LiveChartResult> {
  const titles = [anime.title.romaji, anime.title.english].filter((v): v is string => Boolean(v));
  const sourceUrl = `${ORIGIN}/search?q=${encodeURIComponent(titles[0] || String(anime.id))}`;
  const signal = AbortSignal.timeout(12_000);
  try {
    const ids = searchCandidates(await page(`/search?q=${encodeURIComponent(titles[0] || String(anime.id))}`, signal), titles);
    if (!ids.length) return { status: "not-found", sourceUrl, images: [] };
    const fields = `databaseId romanizedNativeTitle englishTitle anilistUrl malUrl
      synopsis { markdown source } studios { name } startDate { value }
      nextEpisode { number } aggregateRating { weightedValue } poster { url }`;
    const res = await fetch(`${ORIGIN}/graphql`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query: `{ ${ids.map((id, i) => `a${i}: singleAnime(id: "${id}") { ${fields} }`).join(" ")} }` }), signal, redirect: "error" });
    if (!res.ok) { await res.body?.cancel(); throw new Error(`LiveChart ${res.status}`); }
    const json = JSON.parse((await readLimited(res, 500_000)).toString("utf8")) as { data?: Record<string, unknown>; errors?: unknown[] };
    if (json.errors?.length || !json.data) throw new Error("LiveChart ha cambiado su respuesta");
    const entries = Object.values(json.data).map((item) => entrySchema.safeParse(item)).flatMap((result) => result.success ? [result.data] : []);
    const entry = entries.find((item) => matchesIdentity(item, anime));
    if (!entries.length) throw new Error("LiveChart ha cambiado su respuesta");
    if (!entry) return { status: "not-found", sourceUrl, images: [] };
    const id = Number(entry.databaseId);
    if (!ids.includes(id)) throw new Error("ID de LiveChart inválido");
    const images: LiveChartImage[] = [];
    const poster = imageUrl(entry.poster?.url);
    if (poster) images.push({ id: "poster", label: "Portada", url: poster, thumbnail: poster, copyright: "" });
    let galleryAvailable = true;
    try { images.push(...galleryImages(await page(`/anime/${id}/visuals`, signal), id)); }
    catch { galleryAvailable = false; }
    return { status: "available", sourceUrl: `${ORIGIN}/anime/${id}`, id,
      title: entry.englishTitle || entry.romanizedNativeTitle || undefined,
      synopsis: entry.synopsis?.markdown || undefined, synopsisSource: entry.synopsis?.source || undefined,
      studios: entry.studios?.map((s) => s.name), premiere: entry.startDate?.value || undefined,
      rating: entry.aggregateRating?.weightedValue ?? undefined, nextEpisode: entry.nextEpisode?.number ?? undefined, images, galleryAvailable };
  } catch { return { status: "unavailable", sourceUrl, images: [] }; }
}

export async function getLiveChart(anilistId: number): Promise<LiveChartResult> {
  const hit = cache.get(anilistId);
  if (hit && hit.expires > Date.now()) return hit.data;
  if (pending.has(anilistId)) return pending.get(anilistId)!;
  const work = (async () => {
    const anime = await identities(String(anilistId), async () => {
      const data = await queryAniList<{ Media: AnimeIdentity | null }>(`query ($id: Int) { Media(id: $id, type: ANIME) { id idMal title { romaji english } } }`, { id: anilistId });
      if (!data.Media) throw new Error("Anime no encontrado");
      return data.Media;
    });
    const data = await enrich(anime);
    if (cache.size >= 200) cache.delete(cache.keys().next().value!);
    cache.set(anilistId, { data, expires: Date.now() + (data.status === "available" && data.galleryAvailable ? 6 * 3_600_000 : data.status === "not-found" ? 10 * 60_000 : 60_000) });
    return data;
  })();
  pending.set(anilistId, work);
  try { return await work; } finally { pending.delete(anilistId); }
}

export async function downloadLiveChartImage(anilistId: number, visualId: string) {
  const data = await getLiveChart(anilistId);
  const image = data.images.find((item) => item.id === visualId);
  if (!image || !imageUrl(image.url)) return null;
  const res = await fetch(image.url, { signal: AbortSignal.timeout(10_000), redirect: "error" });
  const type = res.headers.get("content-type")?.split(";")[0].trim();
  const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };
  if (!res.ok || !type || !extensions[type]) { await res.body?.cancel(); throw new Error("Imagen no disponible"); }
  // Buffered serverless responses have a size limit; leave room for binary encoding.
  return { body: await readLimited(res, 4_000_000), type, filename: `livechart-${data.id}-${image.id}.${extensions[type]}` };
}
