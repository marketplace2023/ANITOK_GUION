// Señales de tendencia gratuitas desde la API pública de AniList (sin clave).
// AniList mide actividad real de su comunidad: "trending" = cambios recientes en listas de usuarios.

import { memo, queryAniList } from "./anilist.js";

const CACHE_MS = 30 * 60_000;
const cache = memo<AnimeTrends>(CACHE_MS);
let globalCache: { at: number; ids: number[]; titles: string[] } | null = null;

export type AnimeTrends = {
  fetchedAt: string;
  trendingScore: number;
  popularity: number;
  popularityGrowth7d: number | null; // % de crecimiento de popularidad en ~7 días
  globalTrendingRank: number | null; // posición en el top 50 global de AniList ahora mismo
  status: string | null;
  nextEpisode: { episode: number; airsInHours: number } | null;
  officialHashtag: string | null;
  topTags: string[];
  trendingNow: string[]; // otros animes en tendencia (para comparaciones / novedades)
  momentum: "explosivo" | "en alza" | "estable" | "en baja";
};

async function getGlobalTrending(signal?: AbortSignal) {
  if (globalCache && Date.now() - globalCache.at < CACHE_MS) return globalCache;
  const data = await queryAniList<{ Page: { media: { id: number; title: { romaji: string; english: string | null } }[] } }>(
    `{ Page(perPage: 50) { media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { id title { romaji english } } } }`, {}, signal
  );
  globalCache = {
    at: Date.now(),
    ids: data.Page.media.map((m) => m.id),
    titles: data.Page.media.map((m) => m.title.english || m.title.romaji),
  };
  return globalCache;
}

export function getAnimeTrends(id: number, signal?: AbortSignal) {
  return cache(String(id), () => loadAnimeTrends(id, signal));
}

async function loadAnimeTrends(id: number, signal?: AbortSignal): Promise<AnimeTrends> {
  const [data, global] = await Promise.all([
    queryAniList<{ Media: any }>(
      `query ($id: Int) { Media(id: $id, type: ANIME) {
        trending popularity status hashtag
        nextAiringEpisode { episode timeUntilAiring }
        tags { name rank isMediaSpoiler }
        trends(sort: DATE_DESC, perPage: 8) { nodes { date trending popularity } }
      } }`,
      { id }, signal
    ),
    getGlobalTrending(signal).catch(() => null),
  ]);
  signal?.throwIfAborted();
  const m = data.Media;
  const nodes: { popularity: number | null }[] = m.trends?.nodes ?? [];
  const newest = nodes[0]?.popularity ?? null;
  const oldest = nodes[nodes.length - 1]?.popularity ?? null;
  const growth = newest && oldest && nodes.length > 1 ? Math.round(((newest - oldest) / oldest) * 1000) / 10 : null;
  const rankIdx = global ? global.ids.indexOf(id) : -1;
  const trendingScore: number = m.trending ?? 0;

  const momentum: AnimeTrends["momentum"] =
    rankIdx >= 0 && rankIdx < 10 ? "explosivo"
    : rankIdx >= 0 || (growth ?? 0) >= 1 || trendingScore >= 100 ? "en alza"
    : trendingScore > 5 ? "estable"
    : "en baja";

  return {
    fetchedAt: new Date().toISOString(),
    trendingScore,
    popularity: m.popularity ?? 0,
    popularityGrowth7d: growth,
    globalTrendingRank: rankIdx >= 0 ? rankIdx + 1 : null,
    status: m.status ?? null,
    nextEpisode: m.nextAiringEpisode
      ? { episode: m.nextAiringEpisode.episode, airsInHours: Math.round(m.nextAiringEpisode.timeUntilAiring / 3600) }
      : null,
    officialHashtag: m.hashtag ? String(m.hashtag).split(/\s+/)[0] : null,
    topTags: (m.tags ?? [])
      .filter((t: { isMediaSpoiler: boolean; rank: number }) => !t.isMediaSpoiler && t.rank >= 60)
      .slice(0, 8)
      .map((t: { name: string }) => t.name),
    trendingNow: (global?.titles ?? []).filter((_, i) => global!.ids[i] !== id).slice(0, 8),
    momentum,
  };
}

export function trendsToPrompt(t: AnimeTrends): string {
  const lines = [
    `Momentum actual: ${t.momentum}${t.globalTrendingRank ? ` (puesto #${t.globalTrendingRank} en tendencias globales de AniList)` : ""}.`,
    t.popularityGrowth7d !== null ? `Crecimiento de popularidad últimos 7 días: ${t.popularityGrowth7d}%.` : "",
    t.nextEpisode ? `Está en emisión: el episodio ${t.nextEpisode.episode} sale en ~${t.nextEpisode.airsInHours} horas.` : t.status === "FINISHED" ? "La serie ya terminó de emitirse." : "",
    t.officialHashtag ? `Hashtag oficial: ${t.officialHashtag}.` : "",
    t.topTags.length ? `Temas/etiquetas más asociados (palabras clave SEO): ${t.topTags.join(", ")}.` : "",
    t.trendingNow.length ? `Otros animes en tendencia ahora: ${t.trendingNow.join(", ")}.` : "",
  ];
  return lines.filter(Boolean).join("\n");
}
