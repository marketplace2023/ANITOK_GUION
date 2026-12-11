import { useEffect, useMemo, useState } from "react";
import { RiRefreshLine, RiSearchLine } from "react-icons/ri";
import { getNews } from "../api";
import type { NewsItem } from "../types";
import PageHeader from "../components/PageHeader";
import NewsCard, { timeAgo } from "../components/NewsCard";
import { cn } from "@/lib/utils";
import { createLatestRequest } from "@/lib/latestRequest";

type Lang = "es" | "en" | "all";
const LANGS: [Lang, string][] = [["es", "Español"], ["en", "Inglés"], ["all", "Todo"]];
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function savedLang(): Lang {
  try { const v = localStorage.getItem("news-lang"); return v === "en" || v === "all" ? v : "es"; } catch { return "es"; }
}

export default function News() {
  const [lang, setLang] = useState<Lang>(savedLang);
  const [items, setItems] = useState<NewsItem[]>([]);
  const [meta, setMeta] = useState<{ updatedAt: string; checkedAt: string; failed: string[]; stale: boolean } | null>(null);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [requests] = useState(createLatestRequest);

  function load(l: Lang) {
    setLoading(true); setError("");
    void requests.run(
      (signal) => getNews(l, undefined, 120, signal),
      (d) => { setItems(d.results); setMeta({ updatedAt: d.updatedAt, checkedAt: d.checkedAt, failed: d.failedSources, stale: d.stale }); },
      (e) => setError(e instanceof Error ? e.message : "No se pudieron cargar las noticias."),
      () => setLoading(false),
    );
  }

  useEffect(() => {
    load(lang);
    try { localStorage.setItem("news-lang", lang); } catch { /* sin almacenamiento */ }
    return requests.cancel;
  }, [lang, requests]);

  const filtered = useMemo(() => {
    const k = norm(q.trim());
    return k ? items.filter((n) => norm(`${n.title} ${n.summary}`).includes(k)) : items;
  }, [items, q]);

  const [first, ...rest] = filtered;

  return (
    <div className="grid grid-cols-1 gap-5">
      <PageHeader title="Noticias de anime" subtitle="Actualidad de Crunchyroll, Ramen Para Dos, Anime News Network y MyAnimeList." />

      <div className="grid gap-3">
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-line-strong bg-panel p-1">
          {LANGS.map(([v, l]) => (
            <button key={v} type="button" aria-pressed={lang === v} onClick={() => {
              if (v === lang) return;
              requests.cancel();
              setItems([]); setMeta(null); setLang(v);
            }} className={cn("h-10 rounded-lg text-sm font-medium transition", lang === v ? "bg-accent-deep text-accent-soft" : "text-muted")}>{l}</button>
          ))}
        </div>
        <div className="relative">
          <RiSearchLine className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-subtle" />
            <input type="search" aria-label="Filtrar noticias" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar por serie o tema" className="h-12 w-full rounded-xl border border-line-strong bg-panel pl-11 pr-4 text-foreground placeholder:text-subtle focus:border-accent" />
        </div>
        {meta && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>{meta.stale ? "Copia guardada" : "Actualizado"} {timeAgo(meta.updatedAt)} · {filtered.length} noticias
              {meta.failed.length ? ` · Último intento ${timeAgo(meta.checkedAt)} · Sin respuesta: ${meta.failed.join(", ")}` : ""}
            </span>
            <button onClick={() => load(lang)} disabled={loading} className="inline-flex items-center gap-1 font-medium text-accent-soft disabled:opacity-50"><RiRefreshLine className={cn(loading && "animate-spin")} /> Recargar</button>
          </div>
        )}
      </div>

      {error && <div className="rounded-xl border border-danger-line bg-danger-surface p-3 text-sm text-danger">{error}</div>}

      {loading && !items.length ? (
        <div className="grid gap-3">
          <div className="aspect-video animate-pulse rounded-2xl bg-panel" />
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-panel" />)}
        </div>
      ) : filtered.length ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {first && <div className="md:col-span-2"><NewsCard item={first} featured /></div>}
          {rest.map((n) => <NewsCard key={n.id} item={n} />)}
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-line-strong p-8 text-center text-sm text-muted">No hay noticias que coincidan con “{q}”.</p>
      )}
    </div>
  );
}
