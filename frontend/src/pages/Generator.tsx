import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import {
  RiCalendarEventLine, RiCheckLine, RiCloseLine, RiDownload2Line, RiFileCopyLine, RiHashtag,
  RiNewspaperLine, RiSearchLine, RiShareForwardLine, RiSparkling2Fill,
} from "react-icons/ri";
import { generateScript } from "../api";
import { loadAiOrder, PROVIDER_LABELS } from "../aiOrder";
import type { Anime, GenerateResponse, NewsItem } from "../types";
import AnimeCover from "../components/AnimeCover";
import AnimePicker from "../components/AnimePicker";
import { cn } from "@/lib/utils";

const MIN_CHARS = 100;
const MAX_CHARS = 3000;
const MAX_BRIEF_LENGTH = 1200;
const inputClass = "w-full rounded-xl border border-line-strong bg-ink/60 px-3 text-base text-foreground placeholder:text-muted focus:border-violet";
const tag = (h: string) => (h.startsWith("#") ? h : `#${h}`);

type GeneratorContext = { anime?: Anime; news?: NewsItem; extra?: string };

function initialBrief(context: GeneratorContext | null) {
  if (context?.extra) return context.extra.slice(0, MAX_BRIEF_LENGTH);
  if (context?.news) return `Cuenta esta noticia y explica por qué importa: ${context.news.title}`.slice(0, MAX_BRIEF_LENGTH);
  return "";
}

function CopyButton({ text, label = "Copiar", id, copied, onCopy }: { text: string; label?: string; id: string; copied: string; onCopy: (id: string, text: string) => void }) {
  const done = copied === id;
  return (
    <button onClick={() => onCopy(id, text)} className={cn("inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition", done ? "border-mint/40 text-success" : "border-line-strong text-muted active:bg-panel-2")}>
      {done ? <RiCheckLine /> : <RiFileCopyLine />} {done ? "Copiado" : label}
    </button>
  );
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="border-t border-line py-4">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <small className="text-[11px] font-bold tracking-[0.14em] text-violet-soft">{title}</small>
        {action}
      </div>
      {children}
    </div>
  );
}

export default function Generator() {
  const location = useLocation();
  const navState = location.state as GeneratorContext | null;
  // A new navigation from the catalog, news or scenes creates a new draft.
  return <GeneratorDraft key={location.key} context={navState} />;
}

function GeneratorDraft({ context }: { context: GeneratorContext | null }) {
  const [anime, setAnime] = useState(context?.anime);
  const [picking, setPicking] = useState(false);
  const [news, setNews] = useState(context?.news);
  const [brief, setBrief] = useState(() => initialBrief(context));
  const [characters, setCharacters] = useState("900");
  const [spoilers, setSpoilers] = useState(false);
  const [response, setResponse] = useState<GenerateResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const outputRef = useRef<HTMLElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const title = anime ? anime.title.english || anime.title.romaji || anime.title.native || "Anime" : "";
  const targetChars = Number(characters);
  const showOutput = busy || Boolean(response);
  const result = response?.script;

  useEffect(() => {
    if (showOutput && window.innerWidth < 1280) outputRef.current?.scrollIntoView({ block: "start" });
  }, [showOutput]);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!anime || busy || picking || !brief.trim()) return;
    if (!Number.isInteger(targetChars) || targetChars < MIN_CHARS || targetChars > MAX_CHARS) return;

    setBusy(true);
    setError("");
    setCopied("");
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
        spoilerLevel: spoilers ? "full" : "none",
        extraInstructions: brief.trim(),
        ...(news ? { newsContext: {
          title: news.title.slice(0, 300), summary: news.summary.slice(0, 1000),
          source: news.source.slice(0, 80), date: news.date.slice(0, 40),
        } } : {}),
        ...(providerOrder ? { providerOrder } : {}),
      });
      setResponse(data);
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo generar el guion.");
    } finally {
      setBusy(false);
    }
  }

  function pickAnime(selected: Anime) {
    if (anime && selected.id !== anime.id) {
      setNews(undefined);
      if (brief === initialBrief(context)) setBrief("");
      setResponse(null);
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
      setError("No se pudo copiar el texto. Puedes descargar el guion.");
    }
  }

  const recordingText = result ? [result.hook, result.narration, result.cta].filter(Boolean).join("\n\n") : "";
  const captionText = result ? [result.caption, (result.hashtags || []).map(tag).join(" ")].join("\n\n") : "";
  const fullText = result ? [
    result.title, "", `GANCHO: ${result.hook}`, "", result.narration, "", `CTA: ${result.cta}`, "", captionText,
    ...(result.seoKeywords?.length ? ["", `PALABRAS CLAVE SEO: ${result.seoKeywords.join(", ")}`] : []),
    ...(result.postingTip ? ["", `CUÁNDO PUBLICAR: ${result.postingTip}`] : []),
  ].join("\n") : "";
  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  const share = () => navigator.share?.({ title: result?.title, text: fullText }).catch(() => {});
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([fullText], { type: "text/plain;charset=utf-8" }));
    a.download = "animetok-guion.txt"; a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <div className={cn("mx-auto grid w-full gap-5 sm:gap-6", !showOutput && "max-w-xl")}>
      <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">Generador de guiones</h1>

      <div className={cn("grid min-w-0 items-start gap-5", showOutput && "xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]")}>
        <form onSubmit={create}>
          <fieldset disabled={busy} aria-label="Preparar guion" className="grid min-w-0 gap-4 rounded-2xl border border-line bg-panel p-4 sm:gap-5 sm:p-6">
            <div className="grid gap-2">
              <span className="text-sm font-semibold">Anime</span>
              {anime && !picking ? (
                <div className="flex items-center gap-3 rounded-xl bg-panel-2 p-2.5">
                  <AnimeCover anime={anime} className="h-16 w-12 rounded-lg" />
                  <p className="min-w-0 flex-1 text-sm font-semibold">{title}</p>
                  <button type="button" onClick={() => setPicking(true)} className="min-h-11 shrink-0 rounded-lg px-2 text-sm font-medium text-violet-soft hover:bg-violet-deep">Cambiar</button>
                </div>
              ) : (
                <AnimePicker compact onPick={pickAnime} onCancel={anime ? () => setPicking(false) : undefined} autoFocus={picking} />
              )}
            </div>

            {news && (
              <div className="flex items-center gap-2 rounded-xl bg-panel-2 px-3 py-2 text-sm">
                <RiNewspaperLine aria-hidden="true" className="shrink-0 text-violet-soft" />
                <a href={news.link} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-violet-soft hover:underline">{news.title}</a>
                <button type="button" onClick={() => {
                  if (brief === initialBrief(context)) setBrief("");
                  setNews(undefined);
                }} aria-label="Quitar noticia" className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-violet-deep">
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

            {error && <div ref={errorRef} tabIndex={-1} role="alert" className="scroll-mt-20 rounded-xl border border-danger-line bg-danger-surface p-3 text-sm text-danger">{error}</div>}

            <button type="submit" disabled={busy || !anime || picking}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet px-4 py-2.5 font-semibold text-on-accent transition hover:bg-violet/90 disabled:cursor-not-allowed disabled:bg-panel-2 disabled:text-muted">
              <RiSparkling2Fill aria-hidden="true" className="size-5" />
              {busy ? "Generando tu guion…" : "Generar guion"}
            </button>
            {(!anime || picking) && <p className="text-center text-sm text-muted">Selecciona un anime para generar.</p>}
          </fieldset>
        </form>

        {showOutput && (
          <section ref={outputRef} aria-labelledby="script-output-title" aria-busy={busy} className="min-w-0 scroll-mt-20 rounded-2xl border border-line bg-panel p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="script-output-title" className="font-display text-lg font-semibold">Tu guion</h2>
              {result && (
                <div className="flex gap-1.5">
                  {canShare && <IconBtn label="Compartir" onClick={share}><RiShareForwardLine /></IconBtn>}
                  <IconBtn label={copied === "all" ? "Copiado" : "Copiar todo"} onClick={() => copy("all", fullText)}>{copied === "all" ? <RiCheckLine className="text-success" /> : <RiFileCopyLine />}</IconBtn>
                  <IconBtn label="Descargar .txt" onClick={download}><RiDownload2Line /></IconBtn>
                </div>
              )}
            </div>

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
                <h3 className="mt-3 font-display text-xl font-semibold leading-snug">{result.title}</h3>

                <div className="my-3 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => copy("recording", recordingText)} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-violet px-3.5 text-sm font-semibold text-on-accent hover:bg-[#7046d1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-soft">
                    {copied === "recording" ? <RiCheckLine /> : <RiFileCopyLine />}
                    {copied === "recording" ? "Texto copiado" : "Copiar texto para grabar"}
                  </button>
                </div>

                <Section title="GANCHO" action={<CopyButton id="hook" text={result.hook} copied={copied} onCopy={copy} />}>
                  <p className="text-lg font-semibold leading-snug text-foreground">{result.hook}</p>
                </Section>

                <Section title="NARRACIÓN" action={<CopyButton id="narration" text={result.narration} copied={copied} onCopy={copy} />}>
                  <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-foreground">{result.narration}</p>
                  <p className="mt-2 text-xs tabular-nums text-muted">{response.stats.narrationChars.toLocaleString("es")} de {response.stats.targetChars.toLocaleString("es")} caracteres</p>
                </Section>

                <Section title="CIERRE"><p className="text-[15px] text-foreground">{result.cta}</p></Section>

                {result.scenes?.length > 0 && (
                  <Section title="PLAN VISUAL">
                    <ol className="relative grid grid-cols-1 gap-4 border-l border-line-strong pl-4">
                      {result.scenes.map((s, i) => (
                        <li key={i} className="relative">
                          <span className="absolute -left-[21px] top-1 size-2.5 rounded-full bg-violet ring-4 ring-panel" />
                          <b className="text-xs font-semibold text-violet-soft">{s.time}</b>
                          <p className="mt-0.5 text-sm font-semibold">{s.visual}</p>
                          <p className="mt-1 text-sm leading-relaxed text-muted">{s.voiceover}</p>
                          <small className="mt-1.5 inline-block rounded-md bg-panel-2 px-2 py-1 text-[11px] text-muted">EN PANTALLA: {s.onScreenText}</small>
                        </li>
                      ))}
                    </ol>
                  </Section>
                )}

                <Section title="CAPTION + HASHTAGS" action={<CopyButton id="caption" text={captionText} label="Copiar para TikTok" copied={copied} onCopy={copy} />}>
                  <p className="text-[15px] text-foreground">{result.caption}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {result.hashtags?.map((h) => <span key={h} className="inline-flex items-center rounded-lg border border-line-strong bg-violet-deep px-2.5 py-1 text-[13px] text-violet-soft"><RiHashtag className="size-3" />{tag(h).slice(1)}</span>)}
                  </div>
                </Section>

                {result.seoKeywords && result.seoKeywords.length > 0 && (
                  <Section title="SEO · BÚSQUEDAS EN TIKTOK">
                    <div className="flex flex-wrap gap-1.5">
                      {result.seoKeywords.map((k) => <span key={k} className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-violet-deep px-3 py-1.5 text-[13px] text-violet-soft"><RiSearchLine className="size-3.5" /> {k}</span>)}
                    </div>
                  </Section>
                )}

                {result.postingTip && (
                  <Section title="CUÁNDO PUBLICAR">
                    <p className="flex gap-2.5 text-[15px] leading-relaxed text-foreground"><RiCalendarEventLine className="mt-0.5 size-5 shrink-0 text-violet-soft" />{result.postingTip}</p>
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

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} className="grid size-10 place-items-center rounded-xl border border-line-strong bg-ink/60 text-lg text-foreground transition active:scale-95 active:bg-panel-2">
      {children}
    </button>
  );
}
