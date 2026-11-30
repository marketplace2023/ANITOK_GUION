import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { RiCloseLine, RiDownloadLine, RiExternalLinkLine, RiImageLine, RiZoomInLine, RiZoomOutLine } from "react-icons/ri";
import type { Anime } from "../types";
import { cn } from "@/lib/utils";
import { downloadFile } from "@/lib/download";

type Cover = { title: string; src: string; fallback?: string; description?: string; copyright?: string; downloadUrl?: string };
const CoverContext = createContext<(cover: Cover) => void>(() => {});
export const useImagePreview = () => useContext(CoverContext);
export const animeTitle = (anime: Anime) => anime.title.english || anime.title.romaji || anime.title.native || "Anime";

// Any anime source can supply its original image and a smaller fallback.
export function CoverPreviewProvider({ children }: { children: ReactNode }) {
  const [cover, setCover] = useState<Cover | null>(null);
  const location = useLocation();
  const open = useCallback((value: Cover) => setCover(value), []);
  useEffect(() => { setCover(null); }, [location.pathname, location.search]);
  return <CoverContext.Provider value={open}>
    {children}
    {cover && createPortal(<CoverDialog key={cover.src} cover={cover} onClose={() => setCover(null)} />, document.body)}
  </CoverContext.Provider>;
}

function CoverDialog({ cover, onClose }: { cover: Cover; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const hintId = useId();
  const [src, setSrc] = useState(cover.src);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  useEffect(() => {
    const active = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    const modal = dialog.current!;
    modal.showModal();
    document.body.style.overflow = "hidden";
    // Downloads can temporarily move focus off a disabled control. Escape must
    // still close this top-level viewer rather than an underlying anime sheet.
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); onClose(); }
    };
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("keydown", escape, true);
      modal.close();
      document.body.style.overflow = overflow;
      if (active?.isConnected) active.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={dialog} className="cover-dialog" aria-labelledby={titleId} aria-describedby={hintId}
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onKeyDown={(event) => {
      event.stopPropagation();
      if (event.key !== "Tab") return;
      const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], [tabindex='0']"));
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="cover-dialog-panel">
      <header className="flex min-w-0 items-start gap-3 border-b border-line px-4 py-3 sm:px-6">
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="break-words font-display text-base font-semibold sm:text-lg">{cover.title}</h2>
          <p id={hintId} className="mt-1 text-xs text-muted">{cover.description || "Portada completa · amplía para ver los detalles"}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar portada" autoFocus className="cover-tool shrink-0"><RiCloseLine className="size-6" /></button>
      </header>
      <div ref={viewport} className={cn("cover-viewport", zoomed && "is-zoomed")} aria-busy={!loaded && !failed}>
        {!loaded && !failed && <p role="status" className="absolute inset-0 grid place-items-center text-sm text-muted">Cargando portada…</p>}
        {failed ? <div role="status" className="grid min-h-60 place-content-center justify-items-center gap-3 p-6 text-center text-muted">
          <RiImageLine className="size-10" /><p>No se pudo cargar la portada.</p>
          <button type="button" onClick={() => { setFailed(false); setLoaded(false); setSrc(cover.src); }} className="cover-tool px-4">Reintentar</button>
        </div> : <img src={src} alt={`Portada de ${cover.title}`} className={cn("cover-full-image", !loaded && "opacity-0")}
          onLoad={() => setLoaded(true)} onError={() => {
            if (cover.fallback && src !== cover.fallback) { setSrc(cover.fallback); setLoaded(false); }
            else setFailed(true);
          }} />}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 sm:px-6">
        {cover.copyright && <p className="w-full text-xs text-muted">{cover.copyright}</p>}
        {downloadError && <p role="alert" className="w-full text-sm text-danger">{downloadError}</p>}
        <button type="button" className="cover-tool gap-2 px-3 text-sm" disabled={failed || !loaded} aria-pressed={zoomed}
          onClick={() => { setZoomed((value) => !value); viewport.current?.scrollTo({ top: 0, left: 0 }); }}>
          {zoomed ? <RiZoomOutLine /> : <RiZoomInLine />}{zoomed ? "Ajustar a pantalla" : "Ampliar"}
        </button>
        {cover.downloadUrl && <button type="button" disabled={downloading} className="cover-tool gap-2 px-3 text-sm" onClick={async () => {
          setDownloading(true); setDownloadError("");
          try { await downloadFile(cover.downloadUrl!); }
          catch (error) { setDownloadError(error instanceof Error ? error.message : "No se pudo descargar la imagen."); }
          finally { setDownloading(false); }
        }}><RiDownloadLine />{downloading ? "Descargando…" : "Descargar"}</button>}
        <a href={src} target="_blank" rel="noreferrer" className="cover-tool gap-2 px-3 text-sm">Abrir original <RiExternalLinkLine /></a>
      </footer>
    </div>
  </dialog>;
}

export function CoverPreviewButton({ anime, className }: { anime: Anime; className?: string }) {
  const open = useContext(CoverContext);
  const title = animeTitle(anime);
  const src = anime.coverImage?.extraLarge || anime.coverImage?.large;
  return src ? <button type="button" onClick={() => open({ title, src, fallback: anime.coverImage?.large })}
    aria-label={`Ampliar portada de ${title}`} title="Ver portada en grande"
    className={cn("cover-tool on-media bg-overlay/85 text-white backdrop-blur", className)}><RiZoomInLine className="size-5" /></button> : null;
}

export default function AnimeCover({ anime, className, imageClassName }: { anime: Anime; className?: string; imageClassName?: string }) {
  const open = useContext(CoverContext);
  const title = animeTitle(anime);
  const [failed, setFailed] = useState(false);
  const src = anime.coverImage?.extraLarge || anime.coverImage?.large;
  useEffect(() => setFailed(false), [src]);
  return <button type="button" disabled={!src || failed} aria-label={`Ampliar portada de ${title}`}
    onClick={() => src && open({ title, src, fallback: anime.coverImage?.large })}
    className={cn("group/cover relative block shrink-0 overflow-hidden rounded-xl bg-panel-2 text-muted", className)}>
    {src && !failed ? <img src={anime.coverImage?.large || src} alt={title} loading="lazy" onError={() => setFailed(true)} className={cn("size-full object-cover", imageClassName)} />
      : <span className="grid size-full min-h-12 place-items-center"><RiImageLine className="size-6" /></span>}
    {src && !failed && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 grid place-items-center bg-overlay/65 py-1 text-white transition group-hover/cover:bg-violet/90"><RiZoomInLine className="size-4" /></span>}
  </button>;
}
