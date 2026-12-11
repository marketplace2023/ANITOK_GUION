import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { RiCloseLine, RiEqualizerLine, RiFilmLine, RiFireFill, RiNewspaperLine, RiSearchLine, RiSparkling2Fill, RiStarFill } from "react-icons/ri";
import { browseAnime, getAnime, getAnimeNews, getGenres } from "../api";
import type { Anime, BrowseFilters, NewsItem } from "../types";
import AnimeCard from "../components/AnimeCard";
import AnimeCover from "../components/AnimeCover";
import LiveChartPanel from "../components/LiveChartPanel";
import NewsCard from "../components/NewsCard";
import PageHeader from "../components/PageHeader";
import { cn } from "@/lib/utils";
import { createLatestRequest } from "@/lib/latestRequest";

const SORTS: [NonNullable<BrowseFilters["sort"]>, string][] = [["TRENDING_DESC", "Tendencia"], ["POPULARITY_DESC", "Más populares"], ["SCORE_DESC", "Mejor valorados"], ["START_DATE_DESC", "Más recientes"]];
const GENRE_ES: Record<string, string> = {
  Action: "Acción", Adventure: "Aventura", Comedy: "Comedia", Drama: "Drama", Ecchi: "Ecchi", Fantasy: "Fantasía", Horror: "Terror",
  "Mahou Shoujo": "Mahou Shoujo", Mecha: "Mecha", Music: "Música", Mystery: "Misterio", Psychological: "Psicológico", Romance: "Romance",
  "Sci-Fi": "Ciencia ficción", "Slice of Life": "Vida cotidiana", Sports: "Deportes", Supernatural: "Sobrenatural", Thriller: "Thriller",
};
const SEASONS: [NonNullable<BrowseFilters["season"]>, string][] = [["WINTER", "Invierno"], ["SPRING", "Primavera"], ["SUMMER", "Verano"], ["FALL", "Otoño"]];
const FORMATS: [NonNullable<BrowseFilters["format"]>, string][] = [["TV", "Serie TV"], ["MOVIE", "Película"], ["ONA", "ONA (web)"], ["OVA", "OVA"], ["SPECIAL", "Especial"], ["TV_SHORT", "Corto"]];
const STATUSES: [NonNullable<BrowseFilters["status"]>, string][] = [["RELEASING", "En emisión"], ["FINISHED", "Finalizado"], ["NOT_YET_RELEASED", "Próximamente"]];
const thisYear = new Date().getFullYear();
const YEARS = Array.from({ length: thisYear + 1 - 1980 + 1 }, (_, i) => thisYear + 1 - i);

const chip = (active: boolean) => cn(
  "min-h-10 shrink-0 whitespace-nowrap rounded-lg border px-3 text-sm font-medium transition-colors",
  active ? "border-accent/50 bg-accent-deep text-accent-soft" : "border-line bg-panel text-muted hover:bg-panel-2"
);
const selectCls = "h-11 w-full rounded-xl border border-line-strong bg-ink/60 pl-3 pr-9 text-sm text-foreground outline-none focus:border-accent";

export default function Catalog() {
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState<BrowseFilters>({ sort: "TRENDING_DESC" });
  const [typed, setTyped] = useState("");
  const [genres, setGenres] = useState<string[]>([]);
  const [showMore, setShowMore] = useState(false);
  const [results, setResults] = useState<Anime[]>([]);
  const [selected, setSelected] = useState<Anime | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [total, setTotal] = useState(0);
  const [requests] = useState(createLatestRequest);

  useEffect(() => { getGenres().then((d) => setGenres(d.genres)).catch(() => {}); }, []);

  function load(f: BrowseFilters, nextPage = 1) {
    setLoading(true); setError("");
    if (nextPage === 1) {
      setResults([]); setPage(1); setHasNext(false); setTotal(0);
    }
    void requests.run(
      (signal) => browseAnime(f, nextPage, signal),
      (d) => {
        setResults((prev) => (nextPage === 1 ? d.results : [...prev, ...d.results]));
        setHasNext(d.pageInfo.hasNextPage); setPage(nextPage); setTotal(d.pageInfo.total);
      },
      (e) => setError(e instanceof Error ? e.message : "No se pudo cargar el catálogo."),
      () => setLoading(false),
    );
  }

  // Al entrar ya hay resultados (en tendencia); cada cambio de filtro recarga
  useEffect(() => { load(filters, 1); return requests.cancel; }, [filters, requests]);

  useEffect(() => {
    const id = Number(params.get("anime"));
    const controller = new AbortController();
    setSelected(null);
    if (id) getAnime(id, controller.signal).then((data) => { if (!controller.signal.aborted) setSelected(data); }).catch(() => {});
    return () => controller.abort();
  }, [params]);

  const close = () => { params.delete("anime"); setParams(params, { replace: true }); };
  const set = (patch: Partial<BrowseFilters>) => { requests.cancel(); setFilters((f) => ({ ...f, ...patch })); };
  const extraCount = [filters.year, filters.season, filters.format, filters.status].filter(Boolean).length;
  const anyFilter = Boolean(filters.q || filters.genre || extraCount);
  const clearAll = () => { requests.cancel(); setTyped(""); setFilters({ sort: "TRENDING_DESC" }); };

  return (
    <div className="grid grid-cols-1 gap-5">
      <PageHeader title="Catálogo de anime" subtitle="Busca una serie o explora por género, temporada y popularidad." />

      <div className="grid gap-3">
        <form role="search" className="flex gap-2 sm:max-w-xl" onSubmit={(e) => {
          e.preventDefault();
          const query = typed.trim();
          set({ q: query || undefined, sort: query ? undefined : filters.sort });
        }}>
          <div className="relative min-w-0 flex-1">
            <RiSearchLine aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-subtle" />
            <input id="catalog-search" aria-label="Buscar anime por título" type="search" value={typed} onChange={(e) => setTyped(e.target.value)}
              placeholder="Título del anime" className="h-12 w-full rounded-xl border border-line-strong bg-panel pr-3 pl-10 text-foreground placeholder:text-subtle" />
          </div>
          <button type="submit" className="action-primary shrink-0">Buscar</button>
        </form>

        {/* Orden */}
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {SORTS.map(([v, l]) => (
            <button key={v} type="button" aria-pressed={filters.sort === v} onClick={() => set({ sort: v })} className={cn(chip(filters.sort === v), "inline-flex items-center gap-1")}>
              {v === "TRENDING_DESC" && <RiFireFill className="text-warning" />}{l}
            </button>
          ))}
          <button type="button" aria-expanded={showMore} onClick={() => setShowMore((s) => !s)} className={cn(chip(showMore || extraCount > 0), "inline-flex items-center gap-1.5")}>
            <RiEqualizerLine /> Filtros{extraCount ? ` (${extraCount})` : ""}
          </button>
        </div>

        {/* Géneros */}
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          <button type="button" aria-pressed={!filters.genre} onClick={() => set({ genre: undefined })} className={chip(!filters.genre)}>Todos</button>
          {genres.map((g) => (
            <button key={g} type="button" aria-pressed={filters.genre === g} onClick={() => set({ genre: filters.genre === g ? undefined : g })} className={chip(filters.genre === g)}>{GENRE_ES[g] ?? g}</button>
          ))}
        </div>

        {/* Más filtros */}
        <AnimatePresence initial={false}>
          {showMore && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="grid grid-cols-2 gap-2 rounded-2xl border border-line bg-panel p-3 sm:grid-cols-4">
                <select aria-label="Año" value={filters.year ?? ""} onChange={(e) => set({ year: e.target.value ? Number(e.target.value) : undefined })} className={selectCls}>
                  <option value="">Año</option>{YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
                <select aria-label="Temporada" value={filters.season ?? ""} onChange={(e) => set({ season: (e.target.value || undefined) as BrowseFilters["season"] })} className={selectCls}>
                  <option value="">Temporada</option>{SEASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <select aria-label="Formato" value={filters.format ?? ""} onChange={(e) => set({ format: (e.target.value || undefined) as BrowseFilters["format"] })} className={selectCls}>
                  <option value="">Formato</option>{FORMATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <select aria-label="Estado" value={filters.status ?? ""} onChange={(e) => set({ status: (e.target.value || undefined) as BrowseFilters["status"] })} className={selectCls}>
                  <option value="">Estado</option>{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {(anyFilter || total > 0) && (
          <div className="flex items-center justify-between gap-3 text-sm text-muted">
            <span className="min-w-0 truncate">
              {filters.q ? <>Resultados para <b className="text-foreground">“{filters.q}”</b></> : <>{total.toLocaleString("es")} animes</>}
            </span>
            {anyFilter && <button onClick={clearAll} className="inline-flex shrink-0 items-center gap-1 font-medium text-accent-soft"><RiCloseLine /> Limpiar filtros</button>}
          </div>
        )}
      </div>

      {error && <div className="rounded-xl border border-danger-line bg-danger-surface p-3 text-sm text-danger">{error}</div>}

      {loading && !results.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="aspect-[2/3] rounded-xl bg-panel-2 motion-safe:animate-pulse" />)}
        </div>
      ) : results.length ? (
        <>
          <div className={cn("grid grid-cols-2 gap-3 transition-opacity sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5", loading && page === 1 && "opacity-50")}>
            {results.map((a, i) => (
              <AnimeCard key={a.id} anime={a} />
            ))}
          </div>
          {hasNext && (
            <button disabled={loading} onClick={() => load(filters, page + 1)} className="mx-auto h-12 w-full rounded-xl border border-line-strong bg-panel-2 px-6 text-sm font-semibold text-foreground disabled:opacity-50 sm:w-auto">
              {loading ? "Cargando…" : "Cargar más"}
            </button>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-line-strong bg-panel/50 px-6 py-14 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-accent-deep text-accent-soft"><RiSearchLine className="size-6" /></span>
          <h3 className="mt-4 font-display text-lg font-semibold">Sin resultados</h3>
          <p className="mt-1 max-w-xs text-sm text-muted">Prueba con otros filtros.</p>
          <button onClick={clearAll} className="mt-4 text-sm font-semibold text-accent-soft">Limpiar filtros</button>
        </div>
      )}

      <AnimatePresence>{selected && <AnimeSheet anime={selected} onClose={close} />}</AnimatePresence>
    </div>
  );
}

function AnimeSheet({ anime, onClose }: { anime: Anime; onClose: () => void }) {
  const title = anime.title.english || anime.title.romaji || "Anime";
  const dragControls = useDragControls();
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [news, setNews] = useState<NewsItem[] | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setNews(null);
    getAnimeNews(anime.id, controller.signal).then((d) => { if (!controller.signal.aborted) setNews(d.results); })
      .catch(() => { if (!controller.signal.aborted) setNews([]); });
    return () => controller.abort();
  }, [anime.id]);
  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    const previous = document.activeElement;
    dialog.showModal();
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      const target = previous instanceof HTMLElement && previous !== document.body && previous.isConnected
        ? previous : document.getElementById("catalog-search");
      target?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog ref={dialogRef} aria-label={title}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none items-end justify-center overflow-hidden bg-transparent p-0 text-foreground open:flex backdrop:bg-overlay/75 lg:items-center lg:p-6"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.currentTarget === event.target) onClose(); }}>
      <motion.div
        initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 380, damping: 38 }}
        drag="y" dragListener={false} dragControls={dragControls}
        dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_, info) => { if (info.offset.y > 100 || info.velocity.y > 500) onClose(); }}
        className="pb-safe relative max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl border border-line-strong bg-panel lg:max-w-2xl lg:rounded-3xl"
      >
        {/* Asa para deslizar y cerrar (solo móvil); el resto de la hoja hace scroll normal */}
        <div onPointerDown={(e) => dragControls.start(e)} className="sticky top-0 z-10 flex h-7 touch-none justify-center pt-2.5 lg:hidden"><span className="h-1.5 w-12 rounded-full bg-white/30" /></div>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Cerrar" className="absolute right-3 top-3 z-20 grid size-11 place-items-center rounded-xl border border-line-strong bg-panel text-foreground hover:bg-panel-2">
          <RiCloseLine className="size-5" />
        </button>
        {anime.bannerImage && <img src={anime.bannerImage} alt="" className="-mt-7 h-36 w-full object-cover opacity-60 lg:mt-0" />}
        <div className="px-5 pb-6">
          <div className="flex gap-4">
            <AnimeCover anime={anime} className={`${anime.bannerImage ? "-mt-12" : "mt-4"} relative h-32 w-22 border-2 border-line-strong shadow-xl sm:h-40 sm:w-28`} />
            <div className="min-w-0 pt-3">
              <h2 className="font-display text-3xl font-bold leading-none">{title}</h2>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                <span>{anime.format || "—"}</span><span>{anime.episodes || "?"} ep.</span><span>{anime.seasonYear || "—"}</span>
                {anime.averageScore ? <span className="flex items-center gap-1 text-amber"><RiStarFill /> {(anime.averageScore / 10).toFixed(1)}</span> : null}
              </div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {anime.genres?.map((g) => <span key={g} className="rounded-lg border border-line-strong bg-accent-deep px-2.5 py-1 text-xs text-accent-soft">{g}</span>)}
          </div>
          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            <Link to="/generator" state={{ anime }} className="action-primary">
              <RiSparkling2Fill aria-hidden="true" className="size-5" /> Crear guion con este anime
            </Link>
            <Link to={`/scenes?anime=${anime.id}`} state={{ anime }} className="action-secondary">
              <RiFilmLine aria-hidden="true" className="size-5" /> Ver escenas y clips
            </Link>
          </div>
          <p className="mt-5 text-sm leading-relaxed text-muted">{(anime.description || "Sin descripción disponible.").replace(/<[^>]*>/g, " ").slice(0, 700)}</p>
          {anime.characters?.edges?.length ? (
            <p className="mt-3 text-xs text-muted"><b className="text-foreground">Personajes</b> {anime.characters.edges.map((e) => e.node.name.full).join(", ")}</p>
          ) : null}

          <section className="mt-6 border-t border-line pt-5">
            <h3 className="flex items-center gap-2 font-display text-2xl font-semibold"><RiNewspaperLine aria-hidden="true" className="size-4 text-accent-soft" /> Noticias de este anime</h3>
            {news === null ? (
              <div className="mt-3 grid gap-2">{[0, 1].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-panel" />)}</div>
            ) : news.length ? (
              <div className="mt-3 grid gap-2">
                {news.slice(0, 4).map((n) => (
                  <NewsCard key={n.id} item={n} onUse={(item) => navigate("/generator", { state: { anime, news: item } })} />
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted">No hay noticias recientes sobre este anime en las fuentes conectadas.</p>
            )}
          </section>
          <LiveChartPanel anime={anime} key={anime.id} />
        </div>
      </motion.div>
    </dialog>
  );
}
