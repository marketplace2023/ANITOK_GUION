import { useEffect, useRef, useState } from "react";
import { RiDownloadLine, RiExternalLinkLine, RiImageLine, RiRefreshLine } from "react-icons/ri";
import { getLiveChart, liveChartImageUrl } from "../api";
import type { Anime, LiveChartResult } from "../types";
import { animeTitle, useImagePreview } from "./AnimeCover";
import { downloadFile } from "@/lib/download";

export default function LiveChartPanel({ anime }: { anime: Anime }) {
  const [data, setData] = useState<LiveChartResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState<string | null>(null);
  const controller = useRef<AbortController>();
  const preview = useImagePreview();
  useEffect(() => { setData(null); setError(""); setBusy(false); return () => controller.current?.abort(); }, [anime.id]);
  async function load() {
    controller.current?.abort(); const current = new AbortController(); controller.current = current;
    setBusy(true); setError("");
    try { const result = await getLiveChart(anime.id, current.signal); if (!current.signal.aborted) setData(result); }
    catch (e) { if (!current.signal.aborted) setError(e instanceof Error ? e.message : "No se pudo consultar LiveChart."); }
    finally { if (!current.signal.aborted) setBusy(false); }
  }
  return <section className="mt-6 border-t border-line pt-5" aria-labelledby={`livechart-${anime.id}`}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 id={`livechart-${anime.id}`} className="flex items-center gap-2 font-display font-semibold"><RiImageLine className="text-accent-soft" /> Visuales y datos de LiveChart</h3>
        <p className="mt-1 text-sm text-muted">Portadas, imágenes promocionales e información adicional.</p></div>
      <button type="button" disabled={busy} onClick={load} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line-strong px-3 text-sm font-semibold text-accent-soft disabled:opacity-50"><RiRefreshLine className={busy ? "animate-spin" : ""} />{busy ? "Consultando…" : data ? "Actualizar" : "Cargar LiveChart"}</button>
    </div>
    {busy && <p role="status" className="mt-3 text-sm text-muted">Buscando la misma obra en LiveChart…</p>}
    {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    {data && <div className="mt-4 grid gap-4">
      {data.status !== "available" ? <p role="status" className="rounded-xl bg-panel-2 p-3 text-sm text-muted">{data.status === "not-found" ? "No encontramos una coincidencia verificada para esta obra." : "LiveChart no está disponible ahora. Puedes seguir usando la ficha de AniList."}</p>
        : <>
          <dl className="grid grid-cols-2 gap-3 rounded-xl bg-panel-2 p-3 text-sm">
            {data.studios?.length ? <div><dt className="text-xs text-muted">Estudio</dt><dd className="mt-1 font-medium">{data.studios.join(", ")}</dd></div> : null}
            {data.premiere && <div><dt className="text-xs text-muted">Estreno</dt><dd className="mt-1 font-medium">{new Date(data.premiere).toLocaleDateString("es", { timeZone: "UTC" })}</dd></div>}
            {data.rating != null && <div><dt className="text-xs text-muted">Puntuación LiveChart</dt><dd className="mt-1 font-medium">{data.rating.toFixed(2)} / 10</dd></div>}
            {data.nextEpisode != null && <div><dt className="text-xs text-muted">Próximo episodio</dt><dd className="mt-1 font-medium">{data.nextEpisode}</dd></div>}
          </dl>
          {data.synopsis && <details className="rounded-xl border border-line p-3"><summary className="cursor-pointer text-sm font-medium">Sinopsis de LiveChart{data.synopsisSource ? ` · ${data.synopsisSource}` : ""}</summary><p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-muted">{data.synopsis}</p></details>}
          {!data.galleryAvailable && <p className="text-sm text-muted">La galería no respondió. Se muestran las imágenes que sí están disponibles.</p>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {data.images.map((image) => <article key={image.id} className="min-w-0 overflow-hidden rounded-xl border border-line bg-panel">
              <button type="button" aria-label={`Ampliar ${image.label}`} className="block aspect-3/4 w-full bg-panel-2" onClick={() => preview({ title: `${animeTitle(anime)} · ${image.label}`, src: image.url, fallback: image.thumbnail, description: "Imagen de LiveChart.me", copyright: image.copyright, downloadUrl: liveChartImageUrl(anime.id, image.id) })}>
                <img src={image.thumbnail} alt={image.label} loading="lazy" className="size-full object-contain" />
              </button>
              <div className="grid gap-2 p-2.5"><h4 className="text-sm font-medium">{image.label}</h4>
                {image.copyright && <p className="line-clamp-3 text-[10px] leading-relaxed text-muted">{image.copyright}</p>}
                <button type="button" disabled={downloading !== null} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line-strong px-2 text-xs font-medium text-accent-soft disabled:opacity-50" onClick={async () => {
                  setDownloading(image.id); setError("");
                  try { await downloadFile(liveChartImageUrl(anime.id, image.id)); }
                  catch (e) { setError(e instanceof Error ? e.message : "No se pudo descargar la imagen."); }
                  finally { setDownloading(null); }
                }}><RiDownloadLine />{downloading === image.id ? "Descargando…" : "Descargar"}</button>
              </div>
            </article>)}
          </div>
          {!data.images.length && <p className="text-sm text-muted">Esta ficha no tiene imágenes disponibles.</p>}
        </>}
      <a href={data.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent-soft">Ver fuente en LiveChart <RiExternalLinkLine /></a>
    </div>}
  </section>;
}
