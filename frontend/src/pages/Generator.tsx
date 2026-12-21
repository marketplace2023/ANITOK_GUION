import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  RiBookmark3Line, RiCalendarEventLine, RiCheckLine, RiCloseLine, RiDownload2Line, RiFileCopyLine, RiHashtag, RiImageLine,
  RiNewspaperLine, RiSearchLine, RiShareForwardLine, RiSparkling2Fill,
} from "react-icons/ri";
import { adjustScript, generateScript } from "../api";
import { loadAiOrder, PROVIDER_LABELS } from "../aiOrder";
import { useAuth } from "../auth";
import type { Anime, NewsItem } from "../types";
import AnimeCover from "../components/AnimeCover";
import AnimePicker from "../components/AnimePicker";
import PageHeader from "../components/PageHeader";
import { cn } from "@/lib/utils";
import { downloadBlob } from "@/lib/download";
import {
  cleanNarration, exportable, formatDate, formatScript, formatTag, readSavedScript, saveScript, updateNarration,
  type SavedScript, type ScriptDraft,
} from "@/lib/scriptDraft";

const MIN_CHARS = 100;
const MAX_CHARS = 3000;
const MAX_BRIEF_LENGTH = 1200;
const inputClass = "w-full rounded-xl border border-line-strong bg-ink px-3 text-base text-foreground placeholder:text-muted focus:border-accent";

type GeneratorContext = { anime?: Anime; news?: NewsItem; extra?: string };

function initialBrief(context: GeneratorContext | null) {
  if (context?.extra) return context.extra.slice(0, MAX_BRIEF_LENGTH);
  if (context?.news) return `Cuenta esta noticia y explica por qué importa: ${context.news.title}`.slice(0, MAX_BRIEF_LENGTH);
  return "";
}

function CopyButton({ text, label = "Copiar", id, copied, onCopy, disabled }: { text: string; label?: string; id: string; copied: string; onCopy: (id: string, text: string) => void; disabled?: boolean }) {
  const done = copied === id;
  return (
    <button type="button" disabled={disabled} onClick={() => onCopy(id, text)} className={cn("inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition disabled:opacity-50", done ? "border-mint/40 text-success" : "border-line-strong text-muted active:bg-panel-2")}>
      {done ? <RiCheckLine /> : <RiFileCopyLine />} {done ? "Copiado" : label}
    </button>
  );
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="border-t border-line py-4">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="font-display text-2xl font-semibold leading-none">{title}</h3>
        {action}
      </div>
      {children}
    </div>
  );
}

export default function Generator() {
  const location = useLocation();
  const { scriptId } = useParams();
  const { state } = useAuth();
  if (state.status !== "authenticated") return null;
  // A new navigation from the catalog, news or scenes creates a new draft.
  return <GeneratorEntry key={location.key} user={state.user} scriptId={scriptId} context={location.state as GeneratorContext | null} />;
}

function GeneratorEntry({ user, scriptId, context }: { user: string; scriptId?: string; context: GeneratorContext | null }) {
  const [saved] = useState(() => {
    try { return scriptId ? readSavedScript(user, scriptId) : undefined; } catch { return undefined; }
  });
  if (scriptId && !saved) {
    return (
      <div className="rounded-2xl border border-line bg-panel p-5">
        <p>Este guion no está disponible en la biblioteca de esta cuenta en este dispositivo.</p>
        <Link to="/library" className="mt-3 inline-block text-accent-soft hover:underline">Volver a Mis guiones</Link>
      </div>
    );
  }
  return <GeneratorDraft user={user} context={context} saved={saved} />;
}

const animeTitle = (anime?: Anime) => anime ? anime.title.english || anime.title.romaji || anime.title.native || "Anime" : "";

function GeneratorDraft({ context, user, saved }: { context: GeneratorContext | null; user: string; saved?: SavedScript }) {
  const navigate = useNavigate();
  const [anime, setAnime] = useState(saved?.anime ?? context?.anime);
  const [picking, setPicking] = useState(false);
  const [news, setNews] = useState(saved?.news ?? context?.news);
  const [brief, setBrief] = useState(() => saved?.brief ?? initialBrief(context));
  const [characters, setCharacters] = useState(() => saved?.response.stats.targetChars.toString() ?? "900");
  const [spoilers, setSpoilers] = useState(saved?.spoilers ?? false);
  const [exactLength, setExactLength] = useState(saved?.exactLength ?? false);
  const [draft, setDraft] = useState<ScriptDraft | undefined>(saved);
  const [savedId, setSavedId] = useState(saved?.id);
  const [busy, setBusy] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [error, setError] = useState("");
  const [outputError, setOutputError] = useState("");
  const [saveStatus, setSaveStatus] = useState(saved ? "Guardado en este dispositivo." : "");
  const [copied, setCopied] = useState("");
  const activeRequest = useRef<AbortController>();
  const outputRef = useRef<HTMLElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const title = animeTitle(anime);
  const targetChars = Number(characters);
  const response = draft?.response;
  const showOutput = busy || Boolean(response);
  const result = response?.script;
  const canExport = Boolean(draft && exportable(draft));

  useEffect(() => () => activeRequest.current?.abort(), []);
  useEffect(() => {
    if (!showOutput || window.innerWidth >= 1280) return;
    const frame = requestAnimationFrame(() => outputRef.current?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, [showOutput]);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!anime || activeRequest.current || picking || !brief.trim()) return;
    if (!Number.isInteger(targetChars) || targetChars < MIN_CHARS || targetChars > MAX_CHARS) return;

    setBusy(true);
    setError("");
    setOutputError("");
    setSaveStatus("");
    setCopied("");
    const controller = new AbortController();
    activeRequest.current = controller;
    try {
      const providerOrder = loadAiOrder();
      const data = await generateScript({
        anime: {
          id: anime.id, title: title.slice(0, 180), description: anime.description?.slice(0, 5000) ?? "",
          genres: (anime.genres ?? []).slice(0, 20).map((genre) => genre.slice(0, 40)),
          characters: anime.characters?.edges.slice(0, 12).map(({ node }) => node.name.full.slice(0, 80)) ?? [],
        },
        contentType: "brief",
        targetChars,
        requireExactLength: exactLength,
        spoilerLevel: spoilers ? "full" : "none",
        extraInstructions: brief.trim(),
        ...(news ? { newsContext: {
          title: news.title.slice(0, 300), summary: news.summary.slice(0, 1000),
          source: news.source.slice(0, 80), date: news.date.slice(0, 40),
          link: news.link, consultedAt: news.consultedAt,
        } } : {}),
        ...(providerOrder ? { providerOrder } : {}),
      }, controller.signal);
      if (!controller.signal.aborted) {
        setDraft({ anime, brief, news, spoilers, exactLength, response: data });
        setSavedId(undefined);
      }
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "No se pudo generar el guion.");
    } finally {
      activeRequest.current = undefined;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function pickAnime(selected: Anime) {
    if (anime && selected.id !== anime.id) {
      setNews(undefined);
      if (brief === initialBrief(context)) setBrief("");
      setDraft(undefined);
      setSavedId(undefined);
      setSaveStatus("");
    }
    setAnime(selected);
    setPicking(false);
    setError("");
  }

  async function copy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
    } catch {
      setOutputError("No se pudo copiar el texto. Puedes descargar el guion.");
    }
  }

  function editNarration(value: string) {
    setDraft((current) => current && { ...current, response: updateNarration(current.response, value) });
    setSaveStatus("");
    setCopied("");
  }

  async function adjust() {
    if (!draft || !result || activeRequest.current || !cleanNarration(result.narration) || response?.stats.lengthStatus === "exact") return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setAdjusting(true);
    setOutputError("");
    try {
      const data = await adjustScript({
        narration: result.narration, targetChars: draft.response.stats.targetChars, requireExactLength: draft.exactLength,
        title: animeTitle(draft.anime).slice(0, 180), brief: draft.brief.trim(), hook: result.hook, cta: result.cta,
        spoilerLevel: draft.spoilers ? "full" : "none", providerOrder: loadAiOrder() ?? undefined,
      }, controller.signal);
      if (!controller.signal.aborted) editNarration(data.narration);
    } catch (error) {
      if (!controller.signal.aborted) setOutputError(error instanceof Error ? error.message : "No se pudo ajustar la narración.");
    } finally {
      activeRequest.current = undefined;
      if (!controller.signal.aborted) setAdjusting(false);
    }
  }

  function save() {
    if (!draft) return;
    try {
      const item = saveScript(user, draft, savedId);
      setSavedId(item.id);
      setSaveStatus("Guardado en este dispositivo.");
      setOutputError("");
      if (item.id !== saved?.id) navigate(`/generator/${item.id}`, { replace: true });
    } catch {
      setOutputError("El navegador no pudo guardar el guion. Puedes descargarlo si está listo para exportar.");
    }
  }

  const recordingText = result ? [result.hook, cleanNarration(result.narration), result.cta].join("\n\n") : "";
  const captionText = result ? [result.caption, result.hashtags.map(formatTag).join(" ")].join("\n\n") : "";
  const fullText = response ? formatScript(response) : "";
  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  const share = () => navigator.share?.({ title: result?.title, text: fullText }).catch(() => {});
  const download = () => {
    downloadBlob(new Blob([fullText], { type: "text/plain;charset=utf-8" }), "animetok-guion.txt");
  };

  return (
    <div className={cn("mx-auto grid w-full gap-5 sm:gap-6", !showOutput && "max-w-xl")}>
      <PageHeader title="Generador de guiones" subtitle="Elige una serie y define qué quieres contar en tu video para TikTok." />

      <div className={cn("grid min-w-0 items-start gap-5", showOutput && "xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]")}>
        <form onSubmit={create}>
          <fieldset disabled={busy || adjusting} aria-label="Preparar guion" className="grid min-w-0 gap-4 rounded-2xl border border-line bg-panel p-4 sm:gap-5 sm:p-6">
            <div className="grid gap-2">
              <span className="text-sm font-semibold">Anime</span>
              {anime && !picking ? (
                <div className="flex items-center gap-3 rounded-xl bg-panel-2 p-2.5">
                  <AnimeCover anime={anime} className="h-16 w-12 rounded-lg" />
                  <p className="min-w-0 flex-1 text-sm font-semibold">{title}</p>
                  <button type="button" onClick={() => setPicking(true)} className="min-h-11 shrink-0 rounded-lg px-2 text-sm font-medium text-accent-soft hover:bg-accent-deep">Cambiar</button>
                </div>
              ) : (
                <AnimePicker compact onPick={pickAnime} onCancel={anime ? () => setPicking(false) : undefined} autoFocus={picking} />
              )}
            </div>

            {news && (
              <div className="flex items-center gap-2 rounded-xl bg-panel-2 px-3 py-2 text-sm">
                <RiNewspaperLine aria-hidden="true" className="shrink-0 text-accent-soft" />
                <a href={news.link} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-accent-soft hover:underline">{news.title}</a>
                <button type="button" onClick={() => {
                  if (brief === initialBrief(context)) setBrief("");
                  setNews(undefined);
                }} aria-label="Quitar noticia" className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-accent-deep">
                  <RiCloseLine aria-hidden="true" className="size-5" />
                </button>
              </div>
            )}

            <div className="grid gap-2">
              <label htmlFor="script-brief" className="text-sm font-semibold">¿Qué quieres contar?</label>
              <textarea id="script-brief" required value={brief} maxLength={MAX_BRIEF_LENGTH} onChange={(e) => setBrief(e.target.value)}
                rows={3} placeholder="Ej. Analiza por qué Frieren entiende el valor del tiempo demasiado tarde."
                className={cn(inputClass, "resize-y py-3")} />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div className="grid content-start gap-2">
                <label htmlFor="script-characters" className="text-sm font-semibold">Caracteres de narración</label>
                <input id="script-characters" required type="number" inputMode="numeric" min={MIN_CHARS} max={MAX_CHARS} step={1}
                  value={characters} onChange={(e) => setCharacters(e.target.value)} aria-describedby="script-characters-hint"
                  className={cn(inputClass, "h-12 tabular-nums")} />
                <p id="script-characters-hint" className="text-xs text-muted">100 a 3.000, con espacios</p>
              </div>
              <div className="grid content-start gap-2">
                <label htmlFor="script-spoilers" className="text-sm font-semibold">¿Con spoilers?</label>
                <select id="script-spoilers" value={spoilers ? "yes" : "no"} onChange={(e) => setSpoilers(e.target.value === "yes")} className={cn(inputClass, "h-12 pr-9")}>
                  <option value="no">No</option>
                  <option value="yes">Sí</option>
                </select>
              </div>
            </div>

            <label className="flex min-h-10 items-center gap-2 text-sm text-muted">
              <input type="checkbox" checked={exactLength} onChange={(e) => {
                const checked = e.target.checked;
                setExactLength(checked);
                setDraft((current) => current && { ...current, exactLength: checked });
                setSaveStatus("");
              }} className="size-4 accent-accent" />
              Exigir la longitud exacta para exportar
            </label>

            {error && <div ref={errorRef} tabIndex={-1} role="alert" className="scroll-mt-20 rounded-xl border border-danger-line bg-danger-surface p-3 text-sm text-danger">{error}</div>}

            <button type="submit" disabled={busy || !anime || picking} className="action-primary min-h-12 w-full">
              <RiSparkling2Fill aria-hidden="true" className="size-5" />
              {busy ? "Generando tu guion…" : "Generar guion"}
            </button>
            {(!anime || picking) && <p className="text-center text-sm text-muted">Selecciona un anime para generar.</p>}
          </fieldset>
        </form>

        {showOutput && (
          <section ref={outputRef} aria-labelledby="script-output-title" aria-busy={busy} className="min-w-0 scroll-mt-20 rounded-2xl border border-line bg-panel p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="script-output-title" className="font-display text-3xl font-bold leading-none">Tu guion</h2>
              {result && !busy && (
                <div className="flex gap-1.5">
                  <IconBtn label={savedId ? "Guardar cambios" : "Guardar en Mis guiones"} onClick={save} disabled={adjusting}><RiBookmark3Line /></IconBtn>
                  {canShare && <IconBtn label="Compartir" onClick={share} disabled={!canExport || adjusting}><RiShareForwardLine /></IconBtn>}
                  <IconBtn label={copied === "all" ? "Copiado" : "Copiar todo"} onClick={() => copy("all", fullText)} disabled={!canExport || adjusting}>{copied === "all" ? <RiCheckLine className="text-success" /> : <RiFileCopyLine />}</IconBtn>
                  <IconBtn label="Descargar .txt" onClick={download} disabled={!canExport || adjusting}><RiDownload2Line /></IconBtn>
                </div>
              )}
            </div>
            {outputError && <p role="alert" className="mt-3 rounded-xl border border-danger-line bg-danger-surface p-3 text-sm text-danger">{outputError}</p>}
            {saveStatus && <p role="status" className="mt-2 text-sm text-success">{saveStatus} <Link to="/library" className="text-accent-soft underline">Mis guiones</Link></p>}

            {busy ? (
              <div className="mt-5 grid grid-cols-1 gap-3">
                <p role="status" className="text-sm text-muted">Analizando tendencias y escribiendo el guion…</p>
                {[80, 100, 95, 70, 100, 60].map((w, i) => <div key={i} className="h-3.5 animate-pulse rounded bg-panel-2" style={{ width: `${w}%` }} />)}
              </div>
            ) : result && response ? (
              <div className="mt-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="text-muted">{PROVIDER_LABELS[response.provider] ?? response.provider} · {response.model}</span>
                </div>
                <p className="mt-3 font-display text-3xl font-bold leading-none">{result.title}</p>

                <div className="my-3 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => copy("recording", recordingText)} disabled={!canExport || adjusting} className="action-primary">
                    {copied === "recording" ? <RiCheckLine /> : <RiFileCopyLine />}
                    {copied === "recording" ? "Texto copiado" : "Copiar texto para grabar"}
                  </button>
                </div>

                <Section title="Gancho" action={<CopyButton id="hook" text={result.hook} copied={copied} onCopy={copy} />}>
                  <p className="text-lg font-semibold leading-snug text-foreground">{result.hook}</p>
                </Section>

                <Section title="Narración" action={<CopyButton id="narration" text={cleanNarration(result.narration)} copied={copied} onCopy={copy} disabled={!canExport || adjusting} />}>
                  <textarea aria-label="Editar narración" aria-describedby="narration-count" value={result.narration} onChange={(e) => editNarration(e.target.value)}
                    rows={6} maxLength={12_000} disabled={adjusting} className={cn(inputClass, "w-full resize-y py-3 text-[15px] leading-relaxed")} />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <p id="narration-count" className="text-xs tabular-nums text-muted">{response.stats.narrationChars.toLocaleString("es")} de {response.stats.targetChars.toLocaleString("es")} caracteres</p>
                    <button type="button" disabled={adjusting || response.stats.lengthStatus === "exact" || !response.stats.narrationChars}
                      onClick={adjust} className="min-h-10 rounded-lg border border-line-strong px-3 text-sm font-medium text-accent-soft disabled:opacity-50">
                      {adjusting ? "Ajustando…" : "Ajustar al objetivo"}
                    </button>
                  </div>
                  {response.stats.lengthStatus === "unmatched" && (
                    <p role="status" className="mt-2 text-sm text-muted">{draft?.exactLength
                      ? "Completa la longitud exacta para exportar. Puedes guardar este borrador."
                      : "El borrador difiere del objetivo. Puedes editarlo, ajustarlo o exportarlo."}</p>
                  )}
                </Section>

                <Section title="Cierre"><p className="text-[15px] text-foreground">{result.cta}</p></Section>

                {result.scenes?.length > 0 && (
                  <Section title="Plan visual" action={draft?.anime && (
                    <button type="button" onClick={() => navigate(`/scenes?anime=${draft.anime.id}&tab=material`, { state: { anime: draft.anime, visuals: result.scenes.map((s) => s.visual) } })}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-[13px] font-medium text-accent-soft active:bg-accent-deep">
                      <RiImageLine className="size-4" /> Buscar material
                    </button>
                  )}>
                    <ol className="relative grid grid-cols-1 gap-4 border-l border-line-strong pl-4">
                      {result.scenes.map((s, i) => (
                        <li key={i} className="relative">
                          <span className="absolute -left-[21px] top-1 size-2.5 rounded-full bg-accent ring-4 ring-panel" />
                          <b className="text-xs font-semibold text-accent-soft">{s.time}</b>
                          <p className="mt-0.5 text-sm font-semibold">{s.visual}</p>
                          <p className="mt-1 text-sm leading-relaxed text-muted">{s.voiceover}</p>
                          <small className="mt-1.5 inline-block rounded-md bg-panel-2 px-2 py-1 text-[11px] text-muted">EN PANTALLA: {s.onScreenText}</small>
                        </li>
                      ))}
                    </ol>
                  </Section>
                )}

                <Section title="Texto y hashtags" action={<CopyButton id="caption" text={captionText} label="Copiar para TikTok" copied={copied} onCopy={copy} />}>
                  <p className="text-[15px] text-foreground">{result.caption}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {result.hashtags.map((h) => <span key={h} className="inline-flex items-center rounded-lg border border-line-strong bg-accent-deep px-2.5 py-1 text-[13px] text-accent-soft"><RiHashtag className="size-3" />{formatTag(h).slice(1)}</span>)}
                  </div>
                </Section>

                {result.seoKeywords && result.seoKeywords.length > 0 && (
                  <Section title="Búsquedas en TikTok">
                    <div className="flex flex-wrap gap-1.5">
                      {result.seoKeywords.map((k) => <span key={k} className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-accent-deep px-3 py-1.5 text-[13px] text-accent-soft"><RiSearchLine className="size-3.5" /> {k}</span>)}
                    </div>
                  </Section>
                )}

                {result.postingTip && (
                  <Section title="Sugerencia de publicación">
                    <p className="flex gap-2.5 text-[15px] leading-relaxed text-foreground"><RiCalendarEventLine className="mt-0.5 size-5 shrink-0 text-accent-soft" />{result.postingTip}</p>
                    {response.trends && <p className="mt-2 text-xs text-muted">Basada en señales de AniList y en el calendario de emisión disponible.</p>}
                  </Section>
                )}
                {Boolean(response.sources?.length) && (
                  <Section title="Fuentes">
                    <ul className="grid gap-2 text-sm">
                      {response.sources?.map((source, index) => (
                        <li key={index} className="break-words">
                          {source.url ? <a href={source.url} target="_blank" rel="noreferrer" className="text-accent-soft underline">{source.title}</a> : source.title}
                          <p className="text-xs text-muted">{[source.publisher, formatDate(source.publishedAt) && `Publicado el ${formatDate(source.publishedAt)}`, formatDate(source.consultedAt) && `Consultado el ${formatDate(source.consultedAt)}`].filter(Boolean).join(" · ")}</p>
                        </li>
                      ))}
                    </ul>
                  </Section>
                )}
              </div>
            ) : null}
          </section>
        )}
      </div>
    </div>
  );
}

function IconBtn({ label, onClick, children, disabled }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} title={label} aria-label={label} className="grid size-11 place-items-center rounded-xl border border-line-strong bg-ink/60 text-lg text-foreground transition-colors hover:bg-panel-2 disabled:opacity-50">
      {children}
    </button>
  );
}
