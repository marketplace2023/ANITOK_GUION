import { useEffect, useRef, useState } from "react";
import {
  RiAddLine, RiCheckLine, RiDeleteBinLine, RiDownload2Line, RiExternalLinkLine, RiFileListLine, RiLoader4Line,
  RiRefreshLine, RiSearchEyeLine,
} from "react-icons/ri";
import { ApiError, searchStills, stillImageUrl } from "../api";
import { useAuth } from "../auth";
import type { Anime, StillCandidate } from "../types";
import { cn } from "@/lib/utils";
import { downloadBlob } from "@/lib/download";
import { listSavedScripts } from "@/lib/scriptDraft";
import { createZip, fileSlug } from "@/lib/zip";

type Row = {
  id: string; text: string;
  status: "idle" | "searching" | "done" | "error";
  candidates: StillCandidate[]; seen: string[]; verified?: boolean; chosen?: string; error?: string;
};

const titleOf = (a: Anime) => a.title.english || a.title.romaji || "Anime";
const storageKey = (animeId: number) => `animetok:material:v1:${animeId}`;
const newRow = (text: string): Row => ({ id: crypto.randomUUID(), text: text.trim(), status: "idle", candidates: [], seen: [] });

function loadRows(animeId: number): Row[] {
  try {
    const rows = JSON.parse(localStorage.getItem(storageKey(animeId)) ?? "[]") as Row[];
    return Array.isArray(rows) ? rows.map((r) => (r.status === "searching" ? { ...r, status: "idle" } : r)) : [];
  } catch { return []; }
}

function scoreLabel(c: StillCandidate) {
  if (c.score === null) return { text: "Sin verificar", tone: "bg-panel-2 text-muted" };
  if (c.score >= 7) return { text: `Coincide · ${c.score}/10`, tone: "bg-success-surface text-success" };
  if (c.score >= 5) return { text: `Parecida · ${c.score}/10`, tone: "bg-warning-surface text-warning" };
  return { text: `Dudosa · ${c.score}/10`, tone: "bg-danger-surface text-danger" };
}

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export default function MaterialTab({ anime, visuals }: { anime: Anime; visuals?: string[] }) {
  const { state } = useAuth();
  const user = state.status === "authenticated" ? state.user : "";
  const [rows, setRows] = useState<Row[]>(() => {
    const saved = loadRows(anime.id);
    return visuals?.length ? visuals.map(newRow) : saved;
  });
  const [draft, setDraft] = useState("");
  const [zipping, setZipping] = useState(false);
  const [zipError, setZipError] = useState("");
  const controllers = useRef(new Map<string, AbortController>());
  const scripts = user ? listSavedScripts(user).filter((s) => s.anime.id === anime.id && s.response.script.scenes?.length) : [];

  useEffect(() => {
    try { localStorage.setItem(storageKey(anime.id), JSON.stringify(rows)); } catch { /* almacenamiento lleno o bloqueado */ }
  }, [rows, anime.id]);
  useEffect(() => () => controllers.current.forEach((c) => c.abort()), []);

  const patch = (id: string, change: Partial<Row> | ((row: Row) => Partial<Row>)) =>
    setRows((all) => all.map((r) => (r.id === id ? { ...r, ...(typeof change === "function" ? change(r) : change) } : r)));

  async function search(row: Row, more = false) {
    controllers.current.get(row.id)?.abort();
    const controller = new AbortController();
    controllers.current.set(row.id, controller);
    const exclude = more ? [...row.seen] : [];
    patch(row.id, { status: "searching", error: undefined, ...(more ? {} : { chosen: undefined }) });
    try {
      const result = await searchStills({ animeId: anime.id, description: row.text, exclude }, controller.signal);
      patch(row.id, (r) => ({
        status: "done", verified: result.verified,
        candidates: more ? [...r.candidates.filter((c) => c.id === r.chosen), ...result.candidates] : result.candidates,
        seen: [...new Set([...(more ? r.seen : []), ...result.candidates.map((c) => c.id)])],
        chosen: more ? r.chosen : result.candidates.find((c) => (c.score ?? 0) >= 7)?.id,
      }));
    } catch (e) {
      if (controller.signal.aborted) return;
      patch(row.id, { status: "error", error: (e as ApiError).message || "No se pudo buscar material." });
    } finally {
      if (controllers.current.get(row.id) === controller) controllers.current.delete(row.id);
    }
  }

  async function searchAll() {
    // Una escena cada vez: cada búsqueda ya usa casi todo el tiempo de una función de Netlify
    for (const row of rows.filter((r) => r.status !== "done" || !r.candidates.length)) await search(row);
  }

  function addFromText() {
    const lines = draft.split(/\n+/).map((l) => l.trim()).filter((l) => l.length >= 3);
    if (!lines.length) return;
    setRows((all) => [...all, ...lines.map(newRow)]);
    setDraft("");
  }

  async function downloadZip() {
    setZipping(true); setZipError("");
    try {
      const chosen = rows.map((r, i) => ({ row: r, index: i + 1, pick: r.candidates.find((c) => c.id === r.chosen) })).filter((x) => x.pick);
      const encoder = new TextEncoder();
      const files = await Promise.all(chosen.map(async ({ row, index, pick }) => {
        const res = await fetch(stillImageUrl(pick!.token), { credentials: "include" });
        if (!res.ok) throw new Error(`La imagen de la escena ${index} ya no está disponible. Elige otra.`);
        const name = `${String(index).padStart(2, "0")}-${fileSlug(row.text)}.${EXT[pick!.type] ?? "jpg"}`;
        return { name, data: new Uint8Array(await res.arrayBuffer()), row, pick: pick! };
      }));
      const credits = [
        `# ${titleOf(anime)} · Material visual`, "",
        "| Archivo | Escena | Fuente |", "| --- | --- | --- |",
        ...files.map((f) => `| ${f.name} | ${f.row.text.replace(/\|/g, "/")} | [${f.pick.sourceTitle.replace(/[|\]]/g, " ")}](${f.pick.source}) |`), "",
        "Imágenes encontradas en la web para uso editorial. Respeta los derechos de sus autores al publicar.",
      ].join("\n");
      const zip = createZip([...files.map(({ name, data }) => ({ name, data })), { name: "Fuentes.md", data: encoder.encode(credits) }]);
      downloadBlob(new Blob([zip], { type: "application/zip" }), `material-${fileSlug(titleOf(anime), 30)}.zip`);
    } catch (e) { setZipError((e as Error).message); }
    finally { setZipping(false); }
  }

  const chosenCount = rows.filter((r) => r.chosen).length;
  const busy = rows.some((r) => r.status === "searching");

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-2xl border border-line bg-panel p-4">
        <p className="text-sm leading-relaxed text-muted">
          Escribe <b className="text-foreground">una escena por línea</b>, tal como te la pide Gemini, o carga el plan visual de un guion guardado.
          Para cada escena busco páginas con capturas de <b className="text-foreground">{titleOf(anime)}</b> y compruebo cada imagen.
        </p>
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} aria-label="Escenas, una por línea"
          placeholder={"Eren besa la mano de Historia en la ceremonia\nLa fotografía de Grisha en el sótano"}
          className="min-h-20 rounded-xl border border-line-strong bg-ink/60 p-3 text-sm text-foreground placeholder:text-subtle focus:border-accent" />
        <div className="flex flex-wrap gap-2">
          <button onClick={addFromText} disabled={!draft.trim()} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent disabled:opacity-50"><RiAddLine /> Agregar escenas</button>
          {scripts.length > 0 && (
            <label className="inline-flex h-10 min-w-0 items-center gap-1.5 rounded-xl border border-line-strong px-3 text-sm text-foreground">
              <RiFileListLine className="shrink-0 text-accent-soft" />
              <select aria-label="Cargar plan visual de un guion guardado" value="" className="min-w-0 max-w-56 truncate bg-transparent"
                onChange={(e) => {
                  const script = scripts.find((s) => s.id === e.target.value);
                  if (script) setRows(script.response.script.scenes.map((s) => newRow(s.visual)));
                }}>
                <option value="">Cargar plan de un guion…</option>
                {scripts.map((s) => <option key={s.id} value={s.id}>{s.response.script.title}</option>)}
              </select>
            </label>
          )}
        </div>
      </div>

      {rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted">{rows.length} escenas · {chosenCount} elegidas</p>
          <div className="flex gap-2">
            <button onClick={() => setRows([])} disabled={busy} className="h-10 rounded-xl px-3 text-sm text-muted disabled:opacity-50">Vaciar</button>
            <button onClick={searchAll} disabled={busy} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line-strong bg-panel-2 px-4 text-sm font-semibold text-foreground disabled:opacity-50">
              {busy ? <RiLoader4Line className="animate-spin" /> : <RiSearchEyeLine />} Buscar todas
            </button>
          </div>
        </div>
      )}

      {rows.map((row, i) => (
        <section key={row.id} className="grid gap-3 rounded-2xl border border-line bg-panel p-3">
          <div className="flex items-start gap-2">
            <span className="mt-2 grid size-7 shrink-0 place-items-center rounded-full bg-accent-deep text-xs font-bold text-accent-soft">{i + 1}</span>
            <textarea value={row.text} rows={2} aria-label={`Escena ${i + 1}`}
              onChange={(e) => patch(row.id, { text: e.target.value })}
              className="min-w-0 flex-1 resize-none rounded-lg border border-transparent bg-transparent p-1.5 text-sm font-semibold leading-snug text-foreground focus:border-line-strong" />
            <button onClick={() => setRows((all) => all.filter((r) => r.id !== row.id))} aria-label="Quitar escena" className="grid size-9 shrink-0 place-items-center rounded-lg text-muted active:bg-panel-2"><RiDeleteBinLine /></button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => search(row)} disabled={row.status === "searching" || row.text.trim().length < 3}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent disabled:opacity-50">
              {row.status === "searching" ? <RiLoader4Line className="animate-spin" /> : <RiSearchEyeLine />}
              {row.status === "searching" ? "Buscando…" : row.status === "done" ? "Buscar de nuevo" : "Buscar material"}
            </button>
            {row.status === "done" && (
              <button onClick={() => search(row, true)} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line-strong px-4 text-sm font-medium text-foreground"><RiRefreshLine /> Buscar otras</button>
            )}
          </div>
          {row.status === "searching" && <p className="text-xs text-subtle">Buscando páginas, revisando imágenes y comprobando cada una. Tarda entre 20 y 50 segundos.</p>}
          {row.error && <div className="rounded-xl border border-danger-line bg-danger-surface p-3 text-sm text-danger">{row.error}</div>}
          {row.status === "done" && !row.candidates.length && (
            <p className="rounded-xl border border-dashed border-line-strong p-4 text-center text-sm text-muted">No encontré fotogramas que coincidan. Prueba a describir la escena con otras palabras (nombres de personajes, lugar, objeto) o usa <b className="text-accent-soft">Episodios</b>.</p>
          )}
          {row.status === "done" && row.verified === false && row.candidates.length > 0 && (
            <p className="text-xs text-warning">No se pudo verificar con visión (cuota o tiempo). Revisa las imágenes antes de elegir.</p>
          )}
          {row.candidates.length > 0 && (
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-3">
              {row.candidates.map((c) => {
                const label = scoreLabel(c);
                const selected = row.chosen === c.id;
                return (
                  <article key={c.id} className={cn("overflow-hidden rounded-xl border bg-panel-2", selected ? "border-accent ring-2 ring-accent/40" : "border-line")}>
                    <button onClick={() => patch(row.id, { chosen: selected ? undefined : c.id })} aria-pressed={selected} className="relative block w-full">
                      <img src={stillImageUrl(c.token)} alt={c.reason || row.text} loading="lazy" className="aspect-video w-full bg-ink object-cover" />
                      {selected && <span className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-accent text-on-accent shadow"><RiCheckLine className="size-5" /></span>}
                      <span className="absolute bottom-2 left-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold text-white">{c.width}×{c.height}</span>
                    </button>
                    <div className="grid gap-1.5 p-2.5">
                      <span className={cn("w-fit rounded-md px-2 py-0.5 text-[11px] font-semibold", label.tone)}>{label.text}</span>
                      {c.reason && <p className="line-clamp-2 text-xs leading-snug text-muted">{c.reason}</p>}
                      <a href={c.source} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1 text-xs text-accent-soft">
                        <span className="truncate">{c.sourceTitle}</span><RiExternalLinkLine className="shrink-0" />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ))}

      {rows.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line-strong bg-panel/50 p-6 text-center text-sm leading-relaxed text-muted">
          Aún no hay escenas. También puedes abrir un guion en el generador y pulsar <b className="text-accent-soft">Buscar material</b> en su plan visual.
        </div>
      )}

      {chosenCount > 0 && (
        <div className="sticky bottom-3 z-10 grid gap-2 rounded-2xl border border-line-strong bg-panel/95 p-3 shadow-lg backdrop-blur">
          {zipError && <p className="text-sm text-danger">{zipError}</p>}
          <button onClick={downloadZip} disabled={zipping} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent text-sm font-semibold text-on-accent disabled:opacity-60">
            {zipping ? <RiLoader4Line className="animate-spin" /> : <RiDownload2Line />} Descargar ZIP · {chosenCount} {chosenCount === 1 ? "imagen" : "imágenes"} y Fuentes.md
          </button>
        </div>
      )}
    </div>
  );
}
