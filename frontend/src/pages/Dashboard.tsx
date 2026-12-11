import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RiArrowRightUpLine, RiBookmark3Line, RiFilmLine, RiFireFill, RiMagicLine } from "react-icons/ri";
import { getNews, getTrendingAnime } from "../api";
import type { Anime, NewsItem } from "../types";
import AnimeCard from "../components/AnimeCard";
import NewsCard from "../components/NewsCard";
import { cn } from "@/lib/utils";

const coverAction = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:gap-2 sm:px-4";

function FeaturedAnime({ anime }: { anime?: Anime }) {
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const banner = anime?.bannerImage && !failedImages.includes(anime.bannerImage) ? anime.bannerImage : undefined;
  const cover = [anime?.coverImage?.extraLarge, anime?.coverImage?.large]
    .find((url) => url && !failedImages.includes(url));
  const artwork = cover || banner;
  const title = anime?.title.english || anime?.title.romaji || anime?.title.native;
  const metadata = [anime?.seasonYear, anime?.episodes && `${anime.episodes} ${anime.episodes === 1 ? "episodio" : "episodios"}`]
    .filter(Boolean).join(" · ");

  return (
    <section aria-labelledby="featured-anime-title" className="relative isolate flex min-w-0 items-end overflow-hidden rounded-2xl bg-overlay text-white sm:min-h-92">
      {artwork && (
        <div className="absolute inset-x-0 top-0 h-60 sm:inset-y-0 sm:left-auto sm:h-full sm:w-[74%]">
          <picture>
            {banner && banner !== artwork && <source media="(min-width: 640px)" srcSet={banner} />}
            <img key={artwork} src={artwork} alt="" fetchPriority="high"
              onError={({ currentTarget }) => {
                const url = banner && currentTarget.currentSrc && currentTarget.currentSrc !== currentTarget.src ? banner : artwork;
                setFailedImages((failed) => [...failed, url]);
              }}
              className={cn("size-full object-cover object-[50%_30%]", banner && "sm:object-[30%_50%]")} />
          </picture>
          <div aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-overlay via-overlay/40 to-transparent sm:bg-linear-to-r sm:from-overlay sm:via-overlay/55 sm:to-transparent" />
        </div>
      )}
      <div className={cn("relative grid min-w-0 gap-3 px-5 pb-6 sm:w-[55%] sm:px-8 sm:pb-9 lg:px-10",
        artwork ? "pt-44 sm:pt-12" : "pt-8 sm:pt-12")}>
        <h1 id="featured-anime-title" className="text-pretty font-display text-4xl font-bold leading-[0.98] wrap-break-word sm:text-5xl lg:text-6xl">
          {title || "Explora anime"}
        </h1>
        {anime ? (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/85">
            <span className="inline-flex items-center gap-2"><RiFireFill aria-hidden="true" className="size-4" /> En tendencia en AniList</span>
            {metadata && <span>{metadata}</span>}
          </p>
        ) : (
          <p className="max-w-sm text-sm leading-relaxed text-white/85 sm:text-base">Encuentra una serie y conviértela en una idea para tu próximo guion.</p>
        )}
        <div className="mt-2 flex flex-wrap gap-2.5">
          <Link to={anime ? `/catalog?anime=${anime.id}` : "/catalog"} className={cn(coverAction, "bg-cinema-accent text-overlay hover:bg-cinema-accent/90")}>
            {anime ? "Ver ficha" : "Ver catálogo"} <RiArrowRightUpLine aria-hidden="true" className="size-4" />
          </Link>
          <Link to="/generator" state={anime ? { anime } : undefined} className={cn(coverAction, "border border-white/40 bg-overlay/80 text-white hover:bg-white/15")}>
            <RiMagicLine aria-hidden="true" className="size-4" /> Crear guion
          </Link>
        </div>
      </div>
    </section>
  );
}

export default function Dashboard() {
  const [trending, setTrending] = useState<Anime[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [news, setNews] = useState<NewsItem[] | null>(null);
  useEffect(() => { getTrendingAnime().then((d) => setTrending(d.results)).catch(() => { setFailed(true); setTrending([]); }); }, []);
  useEffect(() => { getNews("es", undefined, 3).then((d) => setNews(d.results)).catch(() => setNews([])); }, []);

  const featured = trending?.[0];
  return (
    <div className="grid grid-cols-1 gap-7 lg:gap-9">
      <FeaturedAnime key={featured?.id} anime={featured} />

      {/* En tendencia */}
      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <h2 className="font-display text-3xl font-bold leading-none sm:text-4xl">Anime en tendencia</h2>
          <Link to="/catalog" className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-accent-soft hover:underline">Explorar <RiArrowRightUpLine aria-hidden="true" /></Link>
        </div>
        {trending?.length ? (
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 xl:grid-cols-6">
            {trending.map((a, i) => (
              <div key={a.id} className="w-[36vw] max-w-44 shrink-0 snap-start sm:w-auto sm:max-w-none">
                <AnimeCard anime={a} rank={i + 1} />
              </div>
            ))}
          </div>
        ) : trending === null ? (
          <div role="status" className="flex gap-3 overflow-hidden">
            <span className="sr-only">Cargando tendencias…</span>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] w-[36vw] max-w-44 shrink-0 rounded-xl bg-panel-2 motion-safe:animate-pulse" />
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">{failed ? "No se pudieron cargar las tendencias de AniList." : "No hay tendencias disponibles en este momento."}</p>
        )}
      </section>

      {/* Últimas noticias */}
      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <h2 className="font-display text-3xl font-bold leading-none sm:text-4xl">Últimas noticias</h2>
          <Link to="/news" className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-accent-soft hover:underline">Ver todas <RiArrowRightUpLine aria-hidden="true" /></Link>
        </div>
        {news === null ? (
          <div className="grid gap-3 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-panel" />)}</div>
        ) : news.length ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {news.map((n) => <NewsCard key={n.id} item={n} />)}
          </div>
        ) : (
          <p className="text-sm text-muted">No se pudieron cargar las noticias ahora mismo.</p>
        )}
      </section>

      <nav aria-label="Accesos al estudio" className="flex flex-wrap gap-2 border-t border-line pt-5">
        <Link to="/scenes" className="action-secondary"><RiFilmLine aria-hidden="true" className="size-5" /> Buscar escenas</Link>
        <Link to="/library" className="action-secondary"><RiBookmark3Line aria-hidden="true" className="size-5" /> Mis guiones</Link>
      </nav>
    </div>
  );
}
