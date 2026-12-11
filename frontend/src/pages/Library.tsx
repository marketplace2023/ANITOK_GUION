import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { RiBookmark3Line, RiDownload2Line, RiSparkling2Fill } from "react-icons/ri";
import { useAuth } from "../auth";
import PageHeader from "../components/PageHeader";
import { downloadBlob } from "@/lib/download";
import { exportable, formatDate, formatScript, listSavedScripts, type SavedScript } from "@/lib/scriptDraft";

export default function Library() {
  const { state } = useAuth();
  const user = state.status === "authenticated" ? state.user : undefined;
  const [scripts, setScripts] = useState<SavedScript[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    if (user === undefined) return;
    const refresh = () => {
      try {
        setScripts(listSavedScripts(user));
        setStatus("ready");
      } catch {
        setScripts([]);
        setStatus("unavailable");
      }
    };
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [user]);

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title="Mis guiones" subtitle="Edita o descarga los guiones guardados en este navegador." />
      <Link to="/generator" className="action-primary w-fit">
        <RiSparkling2Fill aria-hidden="true" /> Crear guion
      </Link>
      {status === "loading" && <p role="status" className="text-sm text-muted">Cargando guiones…</p>}
      {status === "unavailable" && <p role="alert" className="rounded-xl border border-danger-line bg-danger-surface p-4 text-sm text-danger">El navegador no permite acceder al almacenamiento local.</p>}
      {status === "ready" && !scripts.length && (
        <div className="grid justify-items-center gap-3 rounded-2xl border border-line bg-panel p-8 text-center">
          <RiBookmark3Line className="size-7 text-accent-soft" aria-hidden="true" />
          <p className="text-sm text-muted">Cuando guardes un borrador desde el generador, aparecerá aquí.</p>
        </div>
      )}
      {scripts.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {scripts.map((item) => (
            <li key={item.id} className="min-w-0 rounded-2xl border border-line bg-panel p-4 sm:p-5">
              <h2 className="break-words font-display text-2xl font-bold leading-tight">{item.response.script.title}</h2>
              <p className="mt-1 text-sm text-muted">
                {[item.anime.title.english || item.anime.title.romaji || item.anime.title.native, formatDate(item.updatedAt)].filter(Boolean).join(" · ")}
              </p>
              <p className="mt-2 line-clamp-2 text-sm text-muted">{item.response.script.narration}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link to={`/generator/${item.id}`} className="action-secondary">Abrir guion</Link>
                <button type="button" disabled={!exportable(item)}
                  onClick={() => downloadBlob(new Blob([formatScript(item.response)], { type: "text/plain;charset=utf-8" }), "animetok-guion.txt")}
                  className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-line-strong px-3 text-sm text-muted disabled:opacity-50">
                  <RiDownload2Line aria-hidden="true" /> Descargar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
