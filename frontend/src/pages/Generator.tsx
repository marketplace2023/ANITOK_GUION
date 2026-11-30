import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import {
  RiArrowDownLine, RiArrowUpLine, RiCalendarEventLine, RiCheckLine, RiCloseLine, RiDownload2Line, RiExternalLinkLine,
  RiFileCopyLine, RiFireFill, RiHashtag, RiLineChartLine, RiMagicLine, RiNewspaperLine,
  RiSearchLine, RiShareForwardLine, RiSparkling2Fill,
} from "react-icons/ri";
import { generateScript, getAnimeTrends } from "../api";
import { loadAiOrder, PROVIDER_LABELS } from "../aiOrder";
import {
  CREATOR_PROFILE_IDS, CREATOR_PROFILES, DIALECTS, DURATIONS, NARRATIVE_STYLES, QUICK_DURATIONS,
  creatorPreferences, loadCreatorSettings, saveCreatorSettings, type CreatorPreferences, type CreatorProfileId,
} from "../creatorProfiles";
import type { Anime, AnimeTrends, GenerateResponse, NewsItem } from "../types";
import PageHeader from "../components/PageHeader";
import AnimeCover from "../components/AnimeCover";
import AnimePicker from "../components/AnimePicker";
import { BlurFade } from "@/components/ui/blur-fade";
import { BorderBeam } from "@/components/ui/border-beam";
import { NumberTicker } from "@/components/ui/number-ticker";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { cn } from "@/lib/utils";

// [clave, etiqueta, explicación corta]
type Opt = [string, string, string];
// TIPO DE CONTENIDO = QUÉ cuentas
const typeGroups: [string, Opt[]][] = [
  ["Descubrir", [
    ["general", "Presentación del anime", "Lo más atractivo del anime para quien no lo conoce."],
    ["story", "Resumen de la historia", "La premisa y de qué va, contado rápido."],
    ["recommendation", "Recomendación", "A quién le puede gustar y qué la hace especial."],
    ["review", "Reseña: ¿vale la pena?", "Puntos fuertes, débiles y veredicto."],
    ["watch_order", "Guía para empezar", "Por dónde empezar y qué esperar."],
    ["underrated", "Joya infravalorada", "Por qué merece más atención."],
  ]],
  ["Análisis", [
    ["series_analysis", "Análisis de la serie", "Temas, mensaje y qué la hace especial."],
    ["analysis", "Análisis de un personaje", "Motivaciones, heridas, evolución y por qué conecta."],
    ["scene_analysis", "Análisis de una escena", "Qué revela ese momento y por qué funciona."],
    ["relationship", "Análisis de una relación", "Amistad, rivalidad, familia o pareja entre personajes."],
    ["villain", "Análisis del villano", "Qué quiere y por qué funciona como antagonista."],
    ["life_lessons", "Lecciones de vida", "Reflexiones que deja el anime o un personaje."],
    ["ending_explained", "Final explicado", "Qué pasó al final y cómo interpretarlo."],
  ]],
  ["Profundizar", [
    ["curiosities", "Curiosidades y anécdotas", "Datos poco conocidos de la obra, el autor o la producción."],
    ["hidden_details", "Detalles ocultos y easter eggs", "Simbolismo y cosas que casi nadie vio."],
    ["lore", "Lore y worldbuilding", "Reglas del mundo, poderes e historia."],
    ["theory", "Teorías", "Una teoría de fans, presentada como teoría."],
  ]],
  ["Tops y listas", [
    ["ranking", "Top X", "Cuenta atrás: eliges cuántos puestos y de qué."],
    ["top_moments", "Mejores momentos", "Las escenas más memorables."],
    ["emotional", "Momentos más tristes", "Las escenas que más duelen y por qué."],
    ["versus", "Versus: ¿quién ganaría?", "Argumentos de cada lado."],
    ["comparison", "Comparación", "Con otro anime o entre personajes."],
  ]],
  ["Actualidad", [
    ["news", "Novedades", "Qué se ha anunciado y por qué importa."],
    ["episode_reaction", "Reacción al último episodio", "Lo que pasó en el episodio más reciente."],
    ["opinion", "Opinión o reacción", "Tu postura sobre una escena, un personaje o la serie."],
  ]],
];
const quickTypes = [
  ["recommendation", "Recomendar"],
  ["analysis", "Analizar personaje"],
  ["scene_analysis", "Analizar escena"],
  ["ranking", "Hacer un top"],
  ["opinion", "Opinar o reaccionar"],
  ["news", "Contar una noticia"],
] as const;
const findOpt = (groups: [string, Opt[]][], key: string) => groups.flatMap(([, o]) => o).find(([k]) => k === key);
const topCounts = [3, 5, 7, 10];
const topSubjects = [["characters", "Personajes"], ["moments", "Momentos"], ["fights", "Peleas"], ["villains", "Villanos"], ["sad", "Escenas tristes"], ["couples", "Parejas"], ["powers", "Poderes"], ["openings", "Openings"], ["quotes", "Frases"]];
// Tipos en los que tiene sentido elegir un personaje central
const CHARACTER_TYPES = new Set(["analysis", "scene_analysis", "relationship", "villain", "life_lessons", "curiosities", "emotional", "top_moments", "theory", "versus", "comparison"]);
const spoilerOptions = [["none", "Sin spoilers"], ["light", "Leves"], ["full", "Completos"]];
const CREATIVE_CENTER = "https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/es";
const momentumStyle: Record<AnimeTrends["momentum"], string> = {
  "explosivo": "bg-warning-surface text-warning",
  "en alza": "bg-success-surface text-success",
  "estable": "bg-panel-2 text-muted",
  "en baja": "bg-violet-deep text-muted",
};

const tag = (h: string) => (h.startsWith("#") ? h : `#${h}`);

function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  const labelClass = "text-[11px] font-bold tracking-[0.14em] text-muted";
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        {htmlFor ? <label htmlFor={htmlFor} className={labelClass}>{label}</label> : <span className={labelClass}>{label}</span>}
        {hint && <span className="text-[11px] text-subtle">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

const selectCls = "h-12 w-full rounded-xl border border-line-strong bg-ink/60 pl-4 pr-10 text-foreground outline-none transition focus:border-violet";
const textAreaCls = "w-full resize-y rounded-xl border border-line-strong bg-ink/60 px-4 py-3 text-sm text-foreground outline-none placeholder:text-subtle focus:border-violet";
const disclosureCls = "cursor-pointer text-sm font-medium text-violet-soft focus-visible:outline-2 focus-visible:outline-violet-soft";

function TrendPanel({ trends }: { trends: AnimeTrends }) {
  const next = trends.nextEpisode;
  return (
    <div className="mt-3 rounded-2xl border border-line bg-ink/50 p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn("inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold tracking-wide", momentumStyle[trends.momentum])}>
          {trends.momentum === "en baja" ? <RiArrowDownLine /> : trends.momentum === "explosivo" ? <RiFireFill /> : <RiLineChartLine />} {trends.momentum.toUpperCase()}
        </span>
        <span className="text-[11px] text-subtle">Tendencia AniList · alimenta el guion y el SEO</span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Ranking">{trends.globalTrendingRank ? <>#<NumberTicker value={trends.globalTrendingRank} className="text-foreground" /></> : "—"}</Stat>
        <Stat label="Crecim. 7 días">
          {trends.popularityGrowth7d !== null ? (
            <span className={cn("inline-flex items-center", trends.popularityGrowth7d >= 0 ? "text-success" : "text-warning")}>
              {trends.popularityGrowth7d >= 0 ? <RiArrowUpLine className="size-4" /> : <RiArrowDownLine className="size-4" />}
              <NumberTicker value={Math.abs(trends.popularityGrowth7d)} decimalPlaces={1} className="text-inherit" />%
            </span>
          ) : "—"}
        </Stat>
        <Stat label={next ? `Episodio ${next.episode}` : "Emisión"}>
          {next ? (next.airsInHours < 48 ? `${next.airsInHours} h` : `${Math.round(next.airsInHours / 24)} d`) : trends.status === "FINISHED" ? "Fin" : "—"}
        </Stat>
      </div>
      {trends.topTags.length > 0 && (
        <div className="no-scrollbar -mx-3.5 mt-3 flex gap-1.5 overflow-x-auto px-3.5">
          {trends.topTags.map((t) => <span key={t} className="shrink-0 rounded-md bg-violet-deep px-2 py-1 text-[11px] text-violet-soft">{t}</span>)}
        </div>
      )}
      <a href={CREATIVE_CENTER} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-violet-soft">
        Ver hashtags en tendencia en TikTok Creative Center <RiExternalLinkLine />
      </a>
    </div>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-panel-2 px-2.5 py-2">
      <b className="block truncate font-display text-base font-semibold text-foreground">{children}</b>
      <small className="mt-0.5 block truncate text-[10px] tracking-wide text-subtle">{label}</small>
    </div>
  );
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
  const navState = location.state as { anime?: Anime; news?: NewsItem; extra?: string } | null;
  const [anime, setAnime] = useState<Anime | undefined>(navState?.anime);
  const [picking, setPicking] = useState(false);
  const [news, setNews] = useState<NewsItem | undefined>(navState?.news);
  const [sceneContext, setSceneContext] = useState(navState?.extra?.slice(0, 500) ?? "");
  const [type, setType] = useState(navState?.news ? "news" : navState?.extra ? "scene_analysis" : "recommendation");
  const [settings, setSettings] = useState(loadCreatorSettings);
  const profileId = settings.selected;
  const prefs = creatorPreferences(profileId, settings.profiles[profileId]);
  const [durationOverride, setDurationOverride] = useState<number>();
  const duration = durationOverride ?? prefs.duration;
  const [exploreOverride, setExploreOverride] = useState<boolean>();
  const exploreHooks = profileId === "libre" && (exploreOverride ?? !prefs.voiceNotes.trim());
  const [useAlternate, setUseAlternate] = useState(false);
  const [spoilers, setSpoilers] = useState("none");
  const [focusChar, setFocusChar] = useState("");
  const [topCount, setTopCount] = useState(5);
  const [topSubject, setTopSubject] = useState("characters");
  const [extra, setExtra] = useState("");
  const [generation, setGeneration] = useState<{ response: GenerateResponse; profileId: CreatorProfileId; exploreHooks: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [trends, setTrends] = useState<AnimeTrends | null>(null);
  const outputRef = useRef<HTMLDivElement>(null);
  const response = generation?.response;
  const result = response?.script;
  const title = anime ? anime.title.english || anime.title.romaji || anime.title.native || "Anime" : "";

  useEffect(() => saveCreatorSettings(settings), [settings]);

  function setPref(patch: Partial<CreatorPreferences>, id = profileId) {
    setSettings((current) => ({
      ...current,
      profiles: { ...current.profiles, [id]: { ...creatorPreferences(id, current.profiles[id]), ...patch } },
    }));
  }

  // Contexto compartido desde Explorar o Escenas.
  useEffect(() => {
    if (!navState?.anime) return;
    setAnime(navState.anime);
    setPicking(false);
    setNews(navState.news);
    setSceneContext(navState.extra?.slice(0, 500) ?? "");
    setType(navState.news ? "news" : navState.extra ? "scene_analysis" : "recommendation");
    setGeneration(null);
    setDurationOverride(undefined);
    setExtra("");
    setError("");
  }, [navState]);

  useEffect(() => {
    setTrends(null);
    setFocusChar(""); // el personaje elegido pertenece al anime anterior
    if (!anime) return;
    let alive = true;
    getAnimeTrends(anime.id).then((t) => alive && setTrends(t)).catch(() => {});
    return () => { alive = false; };
  }, [anime?.id]);

  async function create() {
    if (!anime || busy || picking) return;
    setBusy(true); setError(""); setGeneration(null); setUseAlternate(false); setCopied("");
    const output = outputRef.current;
    if (output && (window.innerWidth < 1024 || output.getBoundingClientRect().top < 0)) {
      output.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    try {
      const providerOrder = loadAiOrder();
      const d = await generateScript({
        anime: { id: anime.id, title: title.slice(0, 180), description: anime.description?.slice(0, 5000) ?? "", genres: anime.genres || [], characters: anime.characters?.edges.slice(0, 12).map((e) => e.node.name.full.slice(0, 80)) || [] },
        creatorProfile: { id: profileId, voiceNotes: prefs.voiceNotes, examples: prefs.examples, exploreHooks },
        contentType: type, targetChars: duration * 15, spoilerLevel: spoilers, language: "es", extraInstructions: extra,
        sceneContext: type === "scene_analysis" || type === "opinion" ? sceneContext : "",
        focusCharacter: CHARACTER_TYPES.has(type) ? focusChar.slice(0, 80) : "", topCount, topSubject,
        ...(providerOrder ? { providerOrder } : {}),
        dialect: prefs.dialect, narrativeStyle: prefs.style,
        ...(type === "news" && news ? { newsContext: { title: news.title.slice(0, 300), summary: news.summary.slice(0, 1000), source: news.source.slice(0, 80), date: news.date.slice(0, 40) } } : {}),
      });
      setGeneration({ response: d, profileId, exploreHooks });
      if (d.trends) setTrends(d.trends);
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo generar el guion."); }
    finally { setBusy(false); }
  }

  function pickAnime(selected: Anime) {
    if (selected.id !== anime?.id) {
      setNews(undefined);
      setSceneContext("");
      if (anime) setDurationOverride(undefined);
    }
    setAnime(selected);
    setPicking(false);
    setGeneration(null);
  }

  function saveExploredApproach(approach: string) {
    setPref({ voiceNotes: approach }, "libre");
    setExploreOverride(false);
  }

  async function copy(id: string, text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(id); setTimeout(() => setCopied((c) => (c === id ? "" : c)), 1800); } catch { /* sin permiso de portapapeles */ }
  }

  const alternateHook = generation?.exploreHooks ? result?.alternateHook : undefined;
  const hook = useAlternate && alternateHook ? alternateHook.text : result?.hook ?? "";
  const hookApproach = useAlternate && alternateHook ? alternateHook.approach : result?.hookApproach;
  const savedApproach = hookApproach === settings.profiles.libre?.voiceNotes;
  const recordingText = result ? [hook, result.narration, result.cta].filter(Boolean).join("\n\n") : "";
  const captionText = result ? [result.caption, (result.hashtags || []).map(tag).join(" ")].join("\n\n") : "";
  const fullText = result ? [
    result.title, "", `GANCHO: ${hook}`, "", result.narration, "", `CTA: ${result.cta}`, "", captionText,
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
    <div className="grid grid-cols-1 gap-6">
      <PageHeader eyebrow="AI SCRIPT STUDIO" title="Generador de" highlight="guiones" subtitle="Elige la cuenta y qué quieres contar." />

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        {/* Formulario */}
        <BlurFade delay={0.05}>
          <fieldset disabled={busy} className="grid min-w-0 grid-cols-1 gap-5 rounded-3xl border border-line bg-panel p-4 sm:p-6">
            <Field label="¿PARA QUÉ CUENTA ES ESTE VIDEO?">
              <div role="radiogroup" aria-label="Cuenta del video" className="grid grid-cols-2 gap-2">
                {CREATOR_PROFILE_IDS.map((id) => {
                  const profile = CREATOR_PROFILES[id];
                  const selected = profileId === id;
                  return (
                    <label key={id} className={cn(
                      "flex min-h-17 cursor-pointer flex-col justify-center gap-1 rounded-xl border px-3 py-2.5 transition focus-within:ring-2 focus-within:ring-violet-soft",
                      selected ? "border-violet bg-violet-deep text-foreground" : "border-line-strong bg-ink/60 text-muted hover:text-foreground",
                    )}>
                      <input type="radio" name="creator-profile" className="sr-only" checked={selected} onChange={() => {
                        setSettings((current) => ({ ...current, selected: id }));
                        setDurationOverride(undefined);
                      }} />
                      <span className="text-sm font-semibold leading-tight">{profile.name}</span>
                      <span className={cn("text-xs leading-tight", selected ? "text-violet-soft" : "text-muted")}>{profile.description}</span>
                    </label>
                  );
                })}
              </div>
            </Field>

            {news && type === "news" && (
              <div className="rounded-2xl border border-violet/30 bg-violet-deep/50 p-3">
                <div className="flex items-start gap-3">
                  <RiNewspaperLine className="mt-0.5 size-5 shrink-0 text-violet-soft" />
                  <div className="min-w-0 flex-1">
                    <small className="text-[11px] font-bold tracking-[0.14em] text-violet-soft">NOTICIA BASE · {news.source}</small>
                    <a href={news.link} target="_blank" rel="noreferrer" className="mt-1 block text-sm font-semibold leading-snug hover:underline">{news.title}</a>
                  </div>
                  <button onClick={() => setNews(undefined)} aria-label="Quitar noticia" className="grid size-8 shrink-0 place-items-center rounded-lg text-muted active:bg-panel-2"><RiCloseLine className="size-5" /></button>
                </div>
              </div>
            )}

            <Field label="ANIME">
              {anime && !picking ? (
                <div>
                  <div className="flex items-center gap-3 rounded-2xl border border-line-strong bg-panel-2 p-2.5">
                    <AnimeCover anime={anime} className="h-20 w-14 rounded-lg" />
                    <div className="min-w-0 flex-1">
                      <b className="block truncate text-[15px]">{title}</b>
                      <small className="mt-0.5 block truncate text-xs text-muted">{anime.genres?.slice(0, 3).join(" · ")}</small>
                    </div>
                    <button onClick={() => setPicking(true)} className="shrink-0 rounded-lg px-3 py-2 text-sm font-medium text-violet-soft active:bg-violet-deep">Cambiar</button>
                  </div>
                  {trends && (
                    <details className="mt-2">
                      <summary className={disclosureCls}>Ver tendencia del anime</summary>
                      <TrendPanel trends={trends} />
                    </details>
                  )}
                </div>
              ) : (
                <AnimePicker onPick={pickAnime} onCancel={anime ? () => setPicking(false) : undefined} autoFocus={picking} />
              )}
            </Field>

            <Field label="¿QUÉ QUIERES CONTAR?">
              <div role="group" aria-label="Formatos rápidos" className="flex flex-wrap gap-2">
                {quickTypes.map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={type === value} onClick={() => setType(value)} className={cn(
                    "min-h-9 rounded-lg border px-3 py-1.5 text-left text-sm transition focus-visible:outline-2 focus-visible:outline-violet-soft",
                    type === value ? "border-violet bg-violet-deep text-violet-soft" : "border-line-strong bg-ink/60 text-muted hover:text-foreground",
                  )}>{label}</button>
                ))}
              </div>
              <details className="mt-2">
                <summary className={disclosureCls}>Más formatos</summary>
                <select aria-label="Todos los formatos" value={type} onChange={(e) => setType(e.target.value)} className={cn(selectCls, "mt-2")}>
                  {typeGroups.map(([g, opts]) => <optgroup label={g} key={g}>{opts.map(([v, l]) => <option value={v} key={v}>{l}</option>)}</optgroup>)}
                </select>
              </details>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                {!quickTypes.some(([value]) => type === value) && <strong>{findOpt(typeGroups, type)?.[1]} · </strong>}
                {findOpt(typeGroups, type)?.[2]}
              </p>
            </Field>

            {type === "ranking" && (
              <div className="grid gap-3 rounded-2xl border border-line bg-ink/40 p-3.5">
                <Field label="¿CUÁNTOS PUESTOS?">
                  <div className="grid grid-cols-4 gap-1.5">
                    {topCounts.map((n) => (
                      <button key={n} onClick={() => setTopCount(n)} className={cn(
                        "h-11 rounded-xl border text-sm font-semibold transition active:scale-95",
                        topCount === n ? "border-violet bg-violet-deep text-violet-soft" : "border-line-strong bg-ink/60 text-muted"
                      )}>Top {n}</button>
                    ))}
                  </div>
                </Field>
                <Field label="TOP DE">
                  <div className="flex flex-wrap gap-1.5">
                    {topSubjects.map(([v, l]) => (
                      <button key={v} onClick={() => setTopSubject(v)} className={cn(
                        "h-9 rounded-full border px-3.5 text-sm transition active:scale-95",
                        topSubject === v ? "border-violet bg-violet-deep text-violet-soft" : "border-line-strong bg-ink/60 text-muted"
                      )}>{l}</button>
                    ))}
                  </div>
                </Field>
              </div>
            )}

            {CHARACTER_TYPES.has(type) && !!anime?.characters?.edges.length && (
              <Field label="PERSONAJE CENTRAL" hint="opcional">
                <div className="no-scrollbar -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1">
                  <button onClick={() => setFocusChar("")} className="flex w-16 shrink-0 flex-col items-center gap-1">
                    <span className={cn("grid size-14 place-items-center rounded-full border-2 bg-panel text-[10px] font-bold", !focusChar ? "border-violet text-violet-soft" : "border-line-strong text-muted")}>{type === "analysis" ? "AUTO" : "TODOS"}</span>
                    <span className="text-[10px] text-muted">{type === "analysis" ? "Que elija la IA" : "Ninguno"}</span>
                  </button>
                  {anime.characters.edges.map(({ node: c }) => (
                    <button key={c.name.full} onClick={() => setFocusChar(c.name.full)} className="flex w-16 shrink-0 flex-col items-center gap-1">
                      {c.image?.large
                        ? <img src={c.image.large} alt="" loading="lazy" className={cn("size-14 rounded-full border-2 object-cover", focusChar === c.name.full ? "border-violet" : "border-line-strong")} />
                        : <span className={cn("grid size-14 place-items-center rounded-full border-2 bg-panel text-lg font-bold", focusChar === c.name.full ? "border-violet text-violet-soft" : "border-line-strong text-muted")}>{c.name.full[0]}</span>}
                      <span className={cn("line-clamp-2 text-center text-[10px] leading-tight", focusChar === c.name.full ? "text-violet-soft" : "text-muted")}>{c.name.full}</span>
                    </button>
                  ))}
                </div>
              </Field>
            )}

            {(type === "scene_analysis" || type === "opinion") && (
              <Field label="ESCENA" htmlFor="script-scene" hint="opcional">
                <textarea id="script-scene" value={sceneContext} maxLength={500} onChange={(e) => setSceneContext(e.target.value)} rows={2}
                  placeholder="Describe el momento o indica el episodio y el minuto" className={textAreaCls} />
              </Field>
            )}

            <Field label="DURACIÓN" hint="voz aprox.">
              <div role="group" aria-label="Duración" className="grid grid-cols-3 gap-1.5">
                {QUICK_DURATIONS.map((seconds) => (
                  <button key={seconds} type="button" aria-pressed={duration === seconds} onClick={() => setDurationOverride(seconds)} className={cn(
                    "h-10 rounded-xl border text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-violet-soft",
                    duration === seconds ? "border-violet bg-violet-deep text-violet-soft" : "border-line-strong bg-ink/60 text-muted hover:text-foreground",
                  )}>{seconds} s</button>
                ))}
              </div>
              {!QUICK_DURATIONS.some((seconds) => seconds === duration) && <p className="mt-1.5 text-xs text-muted">Duración de la cuenta · {duration} s</p>}
            </Field>

            <Field label="SPOILERS">
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-line-strong bg-ink/60 p-1">
                {spoilerOptions.map(([v, l]) => (
                  <button key={v} type="button" aria-pressed={spoilers === v} onClick={() => setSpoilers(v)} className={cn("h-10 rounded-lg text-sm font-medium transition", spoilers === v ? "bg-violet-deep text-violet-soft" : "text-muted")}>{l}</button>
                ))}
              </div>
            </Field>

            <Field label={type === "opinion" ? "¿CUÁL ES TU POSTURA?" : "¿QUÉ QUIERES DECIR CON ESTE VIDEO?"} htmlFor="script-angle" hint="opcional">
              <textarea id="script-angle" value={extra} maxLength={500} onChange={(e) => setExtra(e.target.value)} rows={2}
                placeholder={type === "opinion" ? "Para mí, lo más fuerte del episodio fue lo que pasó después de la pelea…" : "Ej. Quiero hablar del miedo que esconde el protagonista"}
                className={textAreaCls} />
            </Field>

            {profileId === "libre" && (
              <label className="flex items-center gap-2 text-sm text-muted">
                <input type="checkbox" checked={exploreHooks} onChange={(e) => setExploreOverride(e.target.checked)} className="size-4 accent-violet" />
                Probar dos ganchos con enfoques distintos
              </label>
            )}

            <details key={profileId} className="rounded-xl border border-line bg-ink/40 px-3.5 py-3">
              <summary className={disclosureCls}>Mi estilo</summary>
              <div className="mt-3 grid gap-3">
                <p className="text-xs text-muted">Los cambios se guardan para {CREATOR_PROFILES[profileId].name} en este navegador.</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="VARIANTE DE ESPAÑOL" htmlFor="creator-dialect">
                    <select id="creator-dialect" value={prefs.dialect} onChange={(e) => setPref({ dialect: e.target.value })} className={selectCls}>
                      {DIALECTS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                    </select>
                  </Field>
                  <Field label="DURACIÓN HABITUAL" htmlFor="creator-duration">
                    <select id="creator-duration" value={prefs.duration} onChange={(e) => {
                      setPref({ duration: Number(e.target.value) });
                      setDurationOverride(undefined);
                    }} className={selectCls}>
                      {DURATIONS.map((duration) => <option key={duration} value={duration}>{duration} s</option>)}
                    </select>
                  </Field>
                </div>
                <Field label="ESTILO DE NARRACIÓN" htmlFor="creator-narration">
                  <select id="creator-narration" value={prefs.style} onChange={(e) => setPref({ style: e.target.value })} className={selectCls}>
                    {NARRATIVE_STYLES.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                  </select>
                </Field>
                <Field label="ENFOQUE DE LA CUENTA" htmlFor="creator-voice" hint="opcional">
                  <textarea id="creator-voice" value={prefs.voiceNotes} maxLength={240} onChange={(e) => setPref({ voiceNotes: e.target.value })} rows={2}
                    placeholder="Ej. Humor seco, ritmo rápido y una pregunta al cerrar" className={textAreaCls} />
                </Field>
                <Field label="FRASES DE EJEMPLO" htmlFor="creator-examples" hint="opcional">
                  <textarea id="creator-examples" value={prefs.examples} maxLength={480} onChange={(e) => setPref({ examples: e.target.value })} rows={2}
                    placeholder="Escribe un par de frases que usarías al grabar" className={textAreaCls} />
                </Field>
              </div>
            </details>

            {error && <div role="alert" className="rounded-xl border border-danger-line bg-danger-surface p-3 text-sm text-danger">{error}</div>}

            {/* En móvil el botón queda fijo sobre la barra de pestañas */}
            <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 -mx-1 lg:static lg:mx-0">
              <ShimmerButton
                onClick={create}
                disabled={busy || !anime || picking}
                background="linear-gradient(100deg,#8b5cf6,#6247d6)"
                className="h-13 w-full gap-2 text-base font-semibold shadow-[0_10px_30px_-8px_#8b5cf6] disabled:cursor-not-allowed disabled:text-white/60 disabled:shadow-none disabled:grayscale-[0.7]"
              >
                <RiSparkling2Fill className={cn("size-5", busy && "animate-spin")} /> {busy ? "Generando tu guion…" : "Generar guion con IA"}
              </ShimmerButton>
            </div>
          </fieldset>
        </BlurFade>

        {/* Resultado */}
        <BlurFade delay={0.1}>
          <section ref={outputRef} className="relative scroll-mt-20 overflow-hidden rounded-3xl border border-line bg-panel p-4 sm:p-6">
            {busy && <BorderBeam size={120} duration={4} colorFrom="#8b5cf6" colorTo="#22d3ee" />}
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold tracking-[0.2em] text-violet-soft">RESULTADO</div>
                <h2 className="mt-1 font-display text-lg font-semibold">Tu guion</h2>
              </div>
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
                <p className="text-sm text-muted">Analizando tendencias y escribiendo… puede tardar unos 20 segundos.</p>
                {[80, 100, 95, 70, 100, 60].map((w, i) => <div key={i} className="h-3.5 animate-pulse rounded bg-panel-2" style={{ width: `${w}%` }} />)}
              </div>
            ) : result && generation ? (
              <div className="mt-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="font-semibold text-violet-soft">{CREATOR_PROFILES[generation.profileId].name}</span>
                  <span className="text-muted">{PROVIDER_LABELS[generation.response.provider] ?? generation.response.provider} · {generation.response.model}</span>
                </div>
                <h3 className="mt-3 font-display text-xl font-semibold leading-snug">{result.title}</h3>

                <div className="my-3 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => copy("recording", recordingText)} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-violet px-3.5 text-sm font-semibold text-on-accent hover:bg-[#7046d1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-soft">
                    {copied === "recording" ? <RiCheckLine /> : <RiFileCopyLine />}
                    {copied === "recording" ? "Texto copiado" : "Copiar texto para grabar"}
                  </button>
                  <span className="text-xs text-muted">≈ {Math.round(recordingText.length / 15)} s de voz · objetivo {Math.round(generation.response.stats.targetChars / 15)} s</span>
                </div>

                <Section title={alternateHook ? "ELIGE EL GANCHO" : "GANCHO"} action={<CopyButton id="hook" text={hook} copied={copied} onCopy={copy} />}>
                  {alternateHook ? (
                    <>
                      <div role="radiogroup" aria-label="Gancho del guion" className="grid gap-2">
                        {[
                          { alternate: false, text: result.hook, approach: result.hookApproach },
                          { alternate: true, text: alternateHook.text, approach: alternateHook.approach },
                        ].map((option) => (
                          <label key={String(option.alternate)} className={cn("flex cursor-pointer items-start gap-2 rounded-xl border p-3", useAlternate === option.alternate ? "border-violet bg-violet-deep" : "border-line-strong bg-ink/60")}>
                            <input type="radio" name="script-hook" checked={useAlternate === option.alternate} onChange={() => setUseAlternate(option.alternate)} className="mt-1 size-4 shrink-0 accent-violet" />
                            <span className="min-w-0">
                              <span className="block text-xs text-violet-soft">{option.approach}</span>
                              <span className="mt-1 block text-sm font-semibold leading-snug text-foreground">{option.text}</span>
                            </span>
                          </label>
                        ))}
                      </div>
                      {hookApproach && (
                        <button type="button" disabled={savedApproach} onClick={() => saveExploredApproach(hookApproach)} className="mt-2 rounded-md px-1 py-2 text-xs font-medium text-violet-soft disabled:text-muted">
                          {savedApproach ? "Enfoque guardado para la cuarta cuenta" : "Guardar este enfoque en la cuarta cuenta"}
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="text-lg font-semibold leading-snug text-foreground">{hook}</p>
                      {generation.exploreHooks && <p className="mt-2 text-xs text-muted">La IA devolvió un solo gancho.</p>}
                    </>
                  )}
                </Section>

                <Section title="NARRACIÓN" action={<CopyButton id="narration" text={result.narration} copied={copied} onCopy={copy} />}>
                  <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-foreground">{result.narration}</p>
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
                          <p className="mt-1 text-sm leading-relaxed text-muted">{i === 0 && hook !== result.hook ? s.voiceover?.replace(result.hook, () => hook) : s.voiceover}</p>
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
            ) : (
              <div className="flex flex-col items-center px-4 py-12 text-center">
                <span className="grid size-16 place-items-center rounded-2xl bg-linear-to-br from-violet/30 to-cyan/10 text-violet-soft shadow-[0_0_50px_-10px_#8b5cf6]"><RiMagicLine className="size-7" /></span>
                <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">Aquí tendrás el texto para grabar y el plan visual para editar.</p>
              </div>
            )}
          </section>
        </BlurFade>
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
