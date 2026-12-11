import { Router, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { AiProvidersError, generateJson, PROVIDER_IDS, providerStatus, resolveOrder } from "../ai.js";
import { getAnimeTrends, trendsToPrompt } from "../trends.js";
import { getAnimeTitles } from "../anilist.js";
import { filterByTitles, getNews } from "../news.js";
import { config } from "../config.js";
import { adjustSpanishLength, cleanNarration, narrationRevision, selectNarration } from "../narrationLength.js";
import { acquireScriptSlot, UsageStoreError, usageStore } from "../usageLimits.js";

const router = Router();

// Descripciones que recibe el modelo para cada opción del formulario.
// TIPO DE CONTENIDO = QUÉ se cuenta (tema y estructura). No dice nada del tono.
const CONTENT_TYPES = {
  brief: "deduce el formato, el tono y el ángulo del encargo del usuario. Si deja alguna decisión abierta, elige una opción concreta que encaje con la obra",
  general: "presentación del anime: el ángulo más atractivo para alguien que no lo conoce",
  story: "resumen de la historia y la premisa",
  recommendation: "recomendación: explica a quién le puede gustar el anime y por qué engancha. Si encaja, compáralo con otro anime",
  review: "reseña rápida: ¿vale la pena verlo? puntos fuertes y débiles",
  watch_order: "guía para empezar: por dónde empezar, orden y qué esperar",
  underrated: "por qué este anime está infravalorado",
  series_analysis: "análisis de la serie: temas centrales, mensaje, cómo construye a sus personajes, dirección y qué la hace especial",
  analysis: "análisis de personaje: quién es, motivaciones, heridas, contradicciones, evolución y por qué conecta con el público",
  scene_analysis: "análisis de una escena: qué está en juego, qué revela sobre los personajes y por qué funciona",
  relationship: "análisis de una relación entre personajes (amistad, rivalidad, familia, pareja): cómo nace, cómo cambia y qué significa",
  villain: "análisis del antagonista: qué quiere, por qué hace lo que hace y qué lo convierte en un buen villano",
  life_lessons: "lecciones de vida y reflexiones que deja el anime o un personaje, conectadas con la vida real del espectador",
  lore: "lore y worldbuilding: reglas del mundo, sistema de poder, historia",
  theory: "teoría de fans, presentada claramente como teoría",
  hidden_details: "detalles ocultos, simbolismo y easter eggs",
  ending_explained: "final explicado e interpretación",
  ranking: "TOP en cuenta atrás (del último puesto al número 1), cada puesto con su motivo",
  top_moments: "los mejores momentos y escenas del anime",
  emotional: "los momentos más emotivos o tristes del anime y por qué duelen",
  versus: "versus: ¿quién ganaría? argumentando cada lado",
  comparison: "comparación con otro anime o entre personajes",
  curiosities: "curiosidades y anécdotas: datos poco conocidos de la obra, su autor, la producción, el doblaje o la recepción (solo datos verificables; si no estás seguro, no lo incluyas)",
  news: "novedades y actualidad: qué se ha anunciado y por qué importa",
  episode_reaction: "reacción al último episodio en emisión",
  opinion: "opinión o reacción: plantea una postura clara, apóyala con un detalle de la obra y cierra con una pregunta que invite al debate. Si el usuario proporciona su postura, desarrolla esa postura",
} as const;

const CREATOR_VOICES = {
  alma: `Anime con Alma. Narra una mujer de unos 24 años, lectora, culta y cercana, que estudia psicología y crecimiento personal. Usa concordancia femenina al hablar de sí misma. Su público disfruta el anime y busca entender lo que sienten los personajes y cómo conecta con su propia vida. Parte de un gesto, una decisión o una relación concreta. Emplea palabras cuidadas, intimidad y curiosidad por las emociones. Deja una reflexión que se gane con la escena y evita los diagnósticos y las frases de autoayuda genéricas. Referencia de voz: «A veces volvemos a un lugar porque ahí todavía sabemos quiénes éramos antes de perder a alguien».`,
  decodificado: `Anime Decodificado. La narración comparte la curiosidad psicológica de Anime con Alma y se dirige a fans del seinen y de las historias moralmente complejas. El registro es sobrio, oscuro y crudo. Toma decisiones concretas y examina sus contradicciones, el poder, la culpa o a quién perjudican. Usa lenguaje preciso y cierra con la consecuencia que incomoda. Evita convertir la escena en una lección de superación. Referencia de voz: «Volvió al único lugar donde todavía podía convencerse de que había hecho lo correcto».`,
  misheru: `Misheru San. Voz jovial, extrovertida y espontánea que se dirige a la comunidad de anime de TikTok como quien comparte una escena con una amiga. Usa frases cortas, reacciones exageradas cuando encajen, comparaciones absurdas, humor de internet y remates rápidos. Escribe como se habla y deja respirar el chiste. Referencia de voz: «Amiga, yo vine por la pelea y este señor me acaba de desbloquear un duelo que ni era mío».`,
  libre: `Cuarta cuenta en exploración. Construye una voz concreta para este video a partir del enfoque y los ejemplos que indique el creador. Si no indica ninguno, propón una voz oral y natural que encaje con la obra y el formato.`,
} as const;

// TONO = CÓMO se cuenta (actitud, emoción, ritmo y vocabulario). No cambia el tema.
const TONES = {
  // Cálidos y humanos
  warm: "cálido y humano: empático, cercano y sincero; habla de las emociones de los personajes como de personas reales, con frases suaves y comprensivas",
  conversational: "cercano, como hablando con un amigo: natural, coloquial y sin pose",
  cute: "tierno: dulce, delicado y adorable, con ternura en cada frase",
  nostalgic: "nostálgico: evoca recuerdos y el paso del tiempo, con añoranza serena",
  hopeful: "esperanzador: aunque hable de dolor, siempre deja una luz y un motivo para seguir",
  romantic: "romántico y soñador: sensible, con imágenes bonitas y emoción contenida",
  // Alegres y enérgicos
  cheerful: "alegre y positivo: optimista, luminoso, con entusiasmo amable y sonrisa en la voz",
  euphoric: "eufórico: emoción desbordada, como si no pudiera contenerse; muchas exclamaciones (¡…!), frases muy cortas, repeticiones enfáticas (\"¡es que no, es que NO!\"), palabras intensas (\"brutal\", \"increíble\", \"me explota la cabeza\") y ritmo explosivo",
  charismatic: "carismático: seguro, magnético y con encanto, frases con gancho y personalidad propia que atrapa al espectador",
  energetic: "enérgico y viral: ritmo rápido, frases cortas, cambios constantes que retienen",
  fan: "fan apasionado: entusiasmo otaku genuino, se nota que lo ama",
  epic: "épico, como voz de tráiler: grandilocuente, solemne y con crescendo",
  // Profundos y reflexivos
  philosophical: "filosófico: plantea preguntas existenciales (identidad, libertad, muerte, sentido, moral), conecta con ideas universales y deja al espectador pensando; ritmo pausado",
  calm: "sereno y reflexivo: pausado, tranquilo, invita a pensar sin prisa",
  melancholic: "melancólico: tristeza suave y contemplativa, belleza en lo que se pierde",
  emotional_deep: "emotivo y profundo: va al corazón, busca que el espectador sienta",
  poetic: "poético y lírico: metáforas, imágenes y ritmo casi musical",
  inspirational: "inspirador y motivacional: impulsa a actuar y superarse",
  // Fríos y serios
  cold: "frío y distante: analítico, impasible y cortante, como un informe; frases cortas y secas terminadas en punto, cero exclamaciones, cero emojis, cero adjetivos emotivos; juzga con calma clínica y sin admiración",
  documentary: "sobrio de documental: elegante, neutral y preciso",
  informative: "objetivo y neutral: claro, informativo, sin opinión ni exageración",
  solemn: "solemne y respetuoso: grave, pausado, con peso en cada palabra",
  critic: "crítico exigente: opinión honesta, argumentada y sin miedo a señalar defectos",
  teacher: "didáctico: explica fácil, como un buen profesor, con ejemplos claros",
  // Intensos y oscuros
  dramatic: "dramático y cinematográfico: tensión, pausas y frases con peso",
  mysterious: "misterioso y de suspense: dosifica la información, deja preguntas abiertas",
  creepy: "oscuro e inquietante: atmósfera tensa y escalofriante",
  controversial: "provocador y polémico: opiniones fuertes que invitan a debatir, sin desinformar",
  // Humor
  humorous: "humorístico: chistes y comparaciones graciosas",
  genz: "humor de memes y redes (Gen Z), con remates rápidos",
  sarcastic: "sarcástico e irónico",
  gossip: "chismoso, como contando un salseo",
} as const;

const TOP_SUBJECTS = {
  characters: "personajes", moments: "momentos", fights: "peleas", villains: "villanos", sad: "escenas tristes",
  couples: "parejas o relaciones", powers: "poderes o técnicas", openings: "openings y endings", quotes: "frases o reflexiones",
} as const;

const NARRATOR_GENDER = {
  female: "VOZ FEMENINA: el guion lo narra una chica/mujer. Usa concordancia femenina cuando hable de sí misma (\"estoy obsesionada\", \"me quedé impactada\", \"soy fan\") y una forma de expresarse natural en una creadora de contenido.",
  male: "VOZ MASCULINA: el guion lo narra un chico/hombre. Usa concordancia masculina cuando hable de sí mismo (\"estoy obsesionado\", \"me quedé impactado\").",
  neutral: "VOZ NEUTRA: evita marcar el género del narrador al hablar de sí mismo (usa construcciones neutras: \"me voló la cabeza\" en vez de \"estoy impactado/a\").",
} as const;

const NARRATOR_AGE = {
  young: "EDAD JOVEN (18-24): energía alta, frases cortas, expresiones actuales de redes con naturalidad (sin abusar del slang ni sonar forzado).",
  adult: "EDAD ADULTA (25-35): natural, segura y cercana, vocabulario estándar, ritmo dinámico pero sin exagerar.",
  mature: "EDAD MADURA (35+): pausada y reflexiva, vocabulario cuidado, transmite experiencia y criterio; nada de slang juvenil.",
} as const;

const DIALECTS = {
  latam: "español latino neutro: usa \"ustedes\", evita regionalismos marcados.",
  mexico: "español de México: \"ustedes\" y expresiones mexicanas naturales (\"qué onda\", \"neta\", \"está padrísimo\") con moderación.",
  spain: "español de España: \"vosotros\" y expresiones peninsulares (\"flipar\", \"tío/tía\", \"mola\") con moderación.",
  argentina: "español rioplatense: voseo (\"vos\", \"mirá\", \"tenés\") y expresiones como \"che\" con moderación.",
  colombia: "español de Colombia: \"ustedes\" y expresiones como \"parce\", \"bacano\" con moderación.",
  chile: "español de Chile: expresiones como \"cachai\", \"bacán\" con moderación.",
  peru: "español de Perú: expresiones como \"causa\", \"chévere\" con moderación.",
} as const;

const AUDIENCES = {
  general: "público general de TikTok.",
  girls: "público principalmente femenino: ganchos, referencias y emociones que conecten con chicas (sin estereotipos).",
  boys: "público principalmente masculino: ganchos de acción, competencia y épica (sin estereotipos).",
  otaku: "otakus veteranos: puedes usar jerga del anime (seiyuu, filler, OVA, mangaka) y referencias profundas.",
  newbies: "principiantes en el anime: explica sin jerga e invita a empezar a verlo.",
} as const;

const NARRATIVE_STYLES = {
  narrator: "narrador en tercera persona que cuenta la historia.",
  first_person: "primera persona: como fan contando su propia experiencia (\"cuando vi esta escena…\").",
  pov: "POV en segunda persona (\"POV: eres…\", \"imagina que…\"), metiendo al espectador en la escena.",
  direct: "hablando directo a cámara al espectador, con preguntas que inviten a comentar.",
  list: "lista rápida numerada, con transiciones claras entre puntos.",
  story_twist: "mini-historia con un giro o revelación al final.",
  dialogue: "diálogo entre dos voces; márcalas en la narración como \"Voz A:\" y \"Voz B:\".",
} as const;

const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const targetLength = z.number().int().min(100).max(3000);
const spoilerLevel = z.enum(["none", "light", "full"]);
const language = z.enum(["es", "en"]).default("es");
const providerOrder = z.array(z.enum(PROVIDER_IDS)).max(PROVIDER_IDS.length).optional();
const requireExactLength = z.boolean().default(false);

const inputSchema = z.object({
  anime: z.object({
    id: z.number().int().positive(),
    title: z.string().min(1).max(180),
    description: z.string().max(5000).optional().default(""),
    genres: z.array(z.string().max(40)).max(20).default([]),
    characters: z.array(z.string().max(80)).max(12).default([]),
  }),
  contentType: z.enum(keys(CONTENT_TYPES)),
  targetChars: targetLength,
  tone: z.enum(keys(TONES)).default("energetic"),
  creatorProfile: z.object({
    id: z.enum(keys(CREATOR_VOICES)),
    voiceNotes: z.string().trim().max(240).default(""),
    examples: z.string().trim().max(480).default(""),
    exploreHooks: z.boolean().default(false),
  }).optional(),
  // Personaje en el que centrar el guion (opcional) y configuración del top
  focusCharacter: z.string().trim().max(80).optional().default(""),
  topCount: z.union([z.literal(3), z.literal(5), z.literal(7), z.literal(10)]).default(5),
  topSubject: z.enum(keys(TOP_SUBJECTS)).default("characters"),
  narratorGender: z.enum(keys(NARRATOR_GENDER)).default("neutral"),
  narratorAge: z.enum(keys(NARRATOR_AGE)).default("adult"),
  dialect: z.enum(keys(DIALECTS)).default("latam"),
  audience: z.enum(keys(AUDIENCES)).default("general"),
  narrativeStyle: z.enum(keys(NARRATIVE_STYLES)).default("narrator"),
  // Orden de prioridad de los servicios de IA elegido en Ajustes (opcional)
  providerOrder,
  spoilerLevel,
  language,
  requireExactLength,
  extraInstructions: z.string().trim().max(1200).optional().default(""),
  sceneContext: z.string().trim().max(500).default(""),
  // Noticia elegida en la pestaña Noticias para usarla como tema del guion
  newsContext: z.object({
    title: z.string().max(300),
    summary: z.string().max(1000).optional().default(""),
    source: z.string().max(80).optional().default(""),
    date: z.string().max(40).optional().default(""),
    link: z.httpUrl().max(2048).optional(),
    consultedAt: z.iso.datetime().optional(),
  }).optional(),
}).refine((input) => input.contentType !== "brief" || input.extraInstructions.length > 0, {
  path: ["extraInstructions"], message: "Escribe qué quieres contar.",
});

const hookExplorationSchema = z.object({
  hookApproach: z.string().trim().min(1).max(240),
  alternateHook: z.object({
    text: z.string().trim().min(1).max(480),
    approach: z.string().trim().min(1).max(240),
  }),
});

const narrationSchema = z.string().transform(cleanNarration).pipe(z.string().min(1).max(12_000));
const scriptText = (max: number) => z.string().trim().min(1).max(max);
const generatedScriptSchema = z.object({
  title: scriptText(300),
  narration: narrationSchema,
  hook: scriptText(1000),
  cta: scriptText(1000),
  caption: scriptText(600),
  hashtags: z.array(scriptText(120)).max(25),
  scenes: z.array(z.object({
    time: scriptText(80),
    visual: scriptText(1500),
    voiceover: z.string().trim().max(8000),
    onScreenText: z.string().trim().max(800),
  })).max(25).default([]),
  seoKeywords: z.array(scriptText(160)).max(20).default([]),
  postingTip: z.string().trim().max(1000).default(""),
  hookApproach: z.unknown().optional(),
  alternateHook: z.unknown().optional(),
});

const adjustSchema = z.object({
  narration: narrationSchema,
  targetChars: targetLength,
  spoilerLevel,
  language,
  providerOrder,
  requireExactLength,
  title: scriptText(180),
  brief: z.string().trim().max(1200).default(""),
  hook: z.string().trim().max(1000).default(""),
  cta: z.string().trim().max(1000).default(""),
});

type ScriptRequest = {
  deadline: number;
  signal: AbortSignal;
  onAttempt: (provider: (typeof PROVIDER_IDS)[number]) => void;
  timings: { contextMs?: number; generationMs?: number; adjustmentMs?: number };
};

type ScriptReply = { status: number; body: object };
const reply = (status: number, body: object): ScriptReply => ({ status, body });

const scriptLimiter = rateLimit({
  windowMs: 15 * 60_000, limit: config.AI_REQUEST_LIMIT,
  standardHeaders: "draft-7", legacyHeaders: false, store: usageStore("scripts"),
  keyGenerator: () => config.APP_USER,
  message: { error: "Alcanzaste el límite de generación. Inténtalo de nuevo en unos minutos.", code: "AI_RATE_LIMIT" },
});

function scriptRequest(handler: (req: Request, run: ScriptRequest) => Promise<ScriptReply>) {
  return async (req: Request, res: Response) => {
    const started = (res.locals.requestStarted as number | undefined) ?? Date.now();
    const deadline = started + config.AI_TOTAL_TIMEOUT_MS;
    const timeout = AbortSignal.timeout(Math.max(0, deadline - Date.now()));
    const disconnect = new AbortController();
    const onClose = () => { if (!res.writableEnded) disconnect.abort(); };
    res.once("close", onClose);
    const attempts: Partial<Record<(typeof PROVIDER_IDS)[number], number>> = {};
    const timings: ScriptRequest["timings"] = {};
    let outcome: ScriptReply;
    let release: (() => Promise<void>) | undefined;
    try {
      const signal = AbortSignal.any([timeout, disconnect.signal]);
      release = await acquireScriptSlot(config.APP_USER);
      signal.throwIfAborted();
      outcome = release
        ? await handler(req, { deadline, signal, timings, onAttempt: (provider) => { attempts[provider] = (attempts[provider] ?? 0) + 1; } })
        : reply(409, { code: "AI_BUSY", error: "Ya hay un guion en proceso en esta cuenta. Espera a que termine." });
    } catch (error) {
      if (disconnect.signal.aborted) return;
      if (error instanceof UsageStoreError) {
        outcome = reply(503, { error: error.message, code: "USAGE_LIMIT_UNAVAILABLE" });
      } else if (timeout.aborted || error instanceof AiProvidersError) {
        const timedOut = timeout.aborted || (error instanceof AiProvidersError && error.timedOut);
        outcome = reply(timedOut ? 504 : 502, {
          code: timedOut ? "AI_TIMEOUT" : "AI_UNAVAILABLE",
          error: timedOut ? "Los proveedores de IA tardaron demasiado en responder. Inténtalo de nuevo."
            : "Los proveedores de IA no devolvieron un guion válido. Inténtalo de nuevo.",
        });
      } else {
        console.error("AI script request failed:", error);
        outcome = reply(502, { error: "No se pudo completar el guion. Inténtalo de nuevo." });
      }
    } finally {
      await release?.().catch((error) => { console.error("Script slot release failed:", error); });
      if (disconnect.signal.aborted) {
        console.info(JSON.stringify({ event: "script_request", route: req.path, disconnected: true, elapsedMs: Date.now() - started, ...timings, attempts }));
      }
      res.off("close", onClose);
    }
    if (res.destroyed) return;
    console.info(JSON.stringify({
      event: "script_request", route: req.path, status: outcome.status, elapsedMs: Date.now() - started, ...timings, attempts,
    }));
    res.status(outcome.status).json(outcome.body);
  };
}

function scriptReply<T extends { stats: ReturnType<typeof lengthStats> }>(payload: T, requireExact: boolean) {
  if (requireExact && payload.stats.lengthStatus !== "exact") {
    return reply(422, {
      ...payload, code: "NARRATION_LENGTH_UNMATCHED",
      error: "El borrador está disponible. Ajusta la narración a la longitud exacta para exportarlo.",
    });
  }
  return reply(200, payload);
}

function lengthStats(narration: string, targetChars: number, approximate = false) {
  const narrationChars = narration.length;
  const lengthStatus = narrationChars === targetChars ? "exact" : approximate ? "approximate" : "unmatched";
  return { narrationChars, targetChars, lengthStatus } as const;
}

const variantsSchema = z.record(z.string(), z.array(scriptText(3000)).min(1).max(4));

async function adjustNarration(
  input: z.output<typeof adjustSchema>, run: ScriptRequest, preferred?: (typeof PROVIDER_IDS)[number],
) {
  let closest = input.narration;
  let sections: string[] | undefined;
  const order = preferred ? [preferred, ...resolveOrder(input.providerOrder).filter((id) => id !== preferred)] : input.providerOrder;
  const repairStarted = Date.now();
  for (let attempt = 0; closest.length !== input.targetChars && attempt < 3 && run.deadline - Date.now() >= 4000; attempt++) {
    const revision = narrationRevision(closest, input.targetChars, input.language);
    const remaining = run.deadline - Date.now();
    const budgetMs = attempt < 2 && remaining > 16_000 ? remaining - 7_000 : remaining;
    const adjustment = revision.target - revision.text.length;
    const sentenceList = revision.sentences.map((sentence, index) => `${index + 1}. ${sentence}`).join("\n");
    const repairPrompt = `Edita un fragmento del cuerpo de un guion de anime.
Anime: ${input.title}.
Encargo: ${input.brief}
Gancho: ${input.hook}
Cierre: ${input.cta}
${revision.prefix.length ? `Inicio del cuerpo, ya aprobado. No lo repitas: ${revision.prefix.join(" ")}\n` : ""}Pasajes a editar:
${sentenceList}
${adjustment > 0 ? "Ofrece suficiente desarrollo en las opciones largas para ampliar el texto." : "Ofrece formulaciones concisas para que el editor pueda acortar el texto."}
${input.spoilerLevel === "none" ? "Evita spoilers, giros y muertes, incluso en las variantes." : "Respeta el permiso de spoilers del encargo."}
Conserva las ideas y la voz. Desarrolla una reflexión concreta cuando haga falta más texto. No inventes datos ni escenas.
Sin saltos de línea, sin etiquetas, sin gancho y sin CTA.
Para cada pasaje numerado, entrega cuatro reescrituras de ese mismo pasaje: dos más cortas y dos más largas. Procura que una corta y una larga difieran en unas pocas palabras y las otras dos en una cláusula entera. Publicaremos solo una variante por pasaje. Mantén el orden y las referencias entre ideas. Devuelve solo un objeto JSON que use cada número como clave y su lista de cuatro variantes como valor. Ejemplo: {"1":["variante A","variante B","variante C","variante D"]}.
${input.language === "en" ? "Escribe en inglés." : "Escribe en español."}`;
    try {
      const { data: variants } = await generateJson(repairPrompt, order, {
        budgetMs, signal: run.signal, onAttempt: run.onAttempt, temperature: 0.35,
        parse: (data) => {
          const parsed = variantsSchema.safeParse(data);
          if (!parsed.success || !revision.sentences.some((_, index) => parsed.data[String(index + 1)])) {
            throw new Error("respuesta de ajuste con formato inesperado");
          }
          return parsed.data;
        },
      });
      const alternatives = revision.sentences.map((sentence, index) => [sentence, ...(variants[String(index + 1)] ?? [])]);
      const choice = selectNarration(alternatives, revision.target);
      if (!choice) continue;
      const revised = [...revision.prefix, ...choice.parts];
      const candidate = revised.join(" ");
      const exact = candidate.length === input.targetChars ? revised
        : input.language === "es" ? adjustSpanishLength(revised, input.targetChars) : undefined;
      if (exact) {
        closest = exact.join(" ");
        sections = exact;
      } else if (Math.abs(candidate.length - input.targetChars) < Math.abs(closest.length - input.targetChars)) {
        closest = candidate;
        sections = revised;
      }
    } catch (error) {
      if (run.signal.aborted) break;
      if (!(error instanceof AiProvidersError)) throw error;
    }
  }
  run.timings.adjustmentMs = Date.now() - repairStarted;
  return { narration: closest, sections };
}

function alignScenes(script: z.output<typeof generatedScriptSchema>, parts: string[]) {
  const count = script.scenes.length;
  script.scenes.forEach((scene, index) => {
    const start = Math.round(index * parts.length / count);
    const end = Math.round((index + 1) * parts.length / count);
    const lines = parts.slice(start, end);
    if (index === 0) lines.unshift(script.hook);
    if (index === count - 1) lines.push(script.cta);
    scene.voiceover = lines.join(" ");
  });
}

const unavailable = () => reply(503, { error: "La IA no está configurada. Añade una clave de proveedor de IA al backend." });

router.post("/generate", scriptLimiter, scriptRequest(async (req, run) => {
  const parsed = inputSchema.safeParse(req.body);
  if (!parsed.success) return reply(400, { error: "Revisa los datos del guion.", details: parsed.error.flatten() });
  if (!Object.values(providerStatus()).some(Boolean)) return unavailable();

  const d = parsed.data;
  const isBrief = d.contentType === "brief";
  const wantsNews = d.contentType === "news" || d.contentType === "episode_reaction"
    || (isBrief && /\b(noticias?|novedades|actualidad|anuncios?)\b/iu.test(d.extraInstructions));
  const contextStarted = Date.now();
  const contextBudget = Math.min(6000, Math.floor(config.AI_TOTAL_TIMEOUT_MS / 5));
  const signal = AbortSignal.any([run.signal, AbortSignal.timeout(contextBudget)]);
  const [trends, relatedNews] = await Promise.all([
    getAnimeTrends(d.anime.id, signal).catch(() => null),
    wantsNews && !d.newsContext
      ? Promise.all([getAnimeTitles(d.anime.id, signal), getNews(signal)])
        .then(([titles, news]) => filterByTitles(news.items, titles).slice(0, 4)).catch(() => null)
      : Promise.resolve(null),
  ]);
  run.timings.contextMs = Date.now() - contextStarted;

  const words = Math.round(d.targetChars / 6);
  const seconds = Math.round(d.targetChars / 15);
  const sceneCount = Math.max(2, Math.round(d.targetChars / 200));
  const isEs = d.language === "es";
  const profile = d.creatorProfile;
  const countSpokenText = !isBrief && Boolean(profile);
  const exploreHooks = profile?.id === "libre" && profile.exploreHooks;
  const voiceBlock = isBrief
    ? "Usa la voz, el tono y la estructura que pida el usuario. Si no indica una voz, escribe en un registro oral y natural."
    : profile
    ? `VOZ EDITORIAL DE LA CUENTA (aplícalo al gancho, la narración, el texto hablado del plan visual y el cierre):
${CREATOR_VOICES[profile.id]}
El perfil define el punto de vista y la forma de hablar. El tipo de contenido elegido define la estructura.
Estilo de narración: ${NARRATIVE_STYLES[d.narrativeStyle]}
${profile.voiceNotes ? `Preferencias de voz guardadas: ${profile.voiceNotes}\n` : ""}${profile.examples ? `Ejemplos del creador (imita su cadencia y vocabulario, sin copiar las frases ni usar su tema como contexto):\n${profile.examples}\n` : ""}`
    : `CÓMO CONTARLO (tono): ${TONES[d.tone]}.
El tipo de contenido y el tono son independientes: el tono cambia la actitud, el vocabulario, el ritmo, la puntuación y la emoción de la voz, pero NO cambia el tema ni la estructura del tipo de contenido. El tono debe notarse con claridad desde la primera frase y mantenerse de principio a fin (hook, narración, voiceover y CTA): el mismo tema contado con otro tono tendría que sonar a otra persona. No lo suavices hacia un tono neutro.

VOZ Y PERSONA (respétalo en hook, narración, voiceover y CTA):
- ${NARRATOR_GENDER[d.narratorGender]}
- ${NARRATOR_AGE[d.narratorAge]}
- Estilo de narración: ${NARRATIVE_STYLES[d.narrativeStyle]}
- Público objetivo: ${AUDIENCES[d.audience]}`;
  const newsBlock = d.newsContext
    ? `NOTICIA BASE (es el tema principal del vídeo; cuéntala con tus palabras sin añadir datos que no aparezcan aquí):
- ${d.newsContext.title}${d.newsContext.date ? ` (${d.newsContext.date.slice(0, 10)})` : ""}${d.newsContext.source ? ` · ${d.newsContext.source}` : ""}
  ${d.newsContext.summary}`
    : relatedNews?.length
      ? `NOTICIAS RECIENTES REALES SOBRE ESTE ANIME (úsalas como base de la actualidad; no inventes nada más):
${relatedNews.map((n) => `- ${n.title} (${n.date.slice(0, 10)}, ${n.source})${n.summary ? `: ${n.summary.slice(0, 200)}` : ""}`).join("\n")}`
      : wantsNews ? "No hay noticias recientes verificadas sobre este anime: habla de la actualidad en términos generales, sin inventar anuncios ni fechas." : "";

  const prompt = `Eres guionista y estratega de vídeos verticales cortos y experto en SEO de TikTok. Crea un guion original para TikTok sobre el anime indicado.
Devuelve EXCLUSIVAMENTE JSON válido con estas claves:
title, hook, narration, scenes (array de ${sceneCount} objetos {time, visual, voiceover, onScreenText}), cta, caption, hashtags (array), seoKeywords (array), postingTip (string)${exploreHooks ? ", hookApproach (string), alternateHook (objeto {text, approach})" : ""}.
Idioma: ${isEs ? `español. Variante: ${DIALECTS[d.dialect]}` : "English"}.
Anime: ${d.anime.title}. Géneros: ${d.anime.genres.join(", ")}.
${isBrief ? `ENCARGO DEL USUARIO: ${d.extraInstructions}\nAdapta el guion a este encargo respetando el anime seleccionado, la longitud y el permiso de spoilers.\n` : ""}
Descripción de referencia: ${d.anime.description.slice(0, 3500)}
Personajes conocidos: ${d.anime.characters.join(", ")}.
${d.sceneContext ? `ESCENA DE REFERENCIA PARA ESTE VIDEO: ${d.sceneContext}\n` : ""}
QUÉ CONTAR (tipo de contenido): ${CONTENT_TYPES[d.contentType]}.${d.contentType === "ranking" ? ` Es un TOP ${d.topCount} de ${TOP_SUBJECTS[d.topSubject]} de este anime: exactamente ${d.topCount} puestos, numerados en cuenta atrás. Cada puesto nombra un elemento CONCRETO (por su nombre: personaje, escena, técnica, canción…) con una razón específica; nada de puestos genéricos o anónimos, tampoco el número 1. Usa solo elementos que conozcas con seguridad de esta obra.` : ""}${d.focusCharacter ? `\nPERSONAJE CENTRAL: ${d.focusCharacter}. Todo el guion gira en torno a este personaje.` : d.contentType === "analysis" ? "\nPERSONAJE CENTRAL: elige al personaje más interesante de la lista para analizarlo." : ""}
${voiceBlock}
${exploreHooks ? `EXPLORACIÓN: escribe dos ganchos breves que conduzcan a la misma narración y se distingan por su tratamiento (por ejemplo, reflexión y humor, o suspenso y análisis). Pon el principal en hook y un segundo en alternateHook.text. En hookApproach y alternateHook.approach describe el enfoque de voz de cada uno en una frase breve reutilizable en otros videos, sin referirte al anime ni a la escena.\n` : ""}

LONGITUD: ${isBrief
  ? `El campo "narration" por sí solo debe tener exactamente ${d.targetChars} caracteres contando espacios y signos. El gancho y el cierre van en sus propios campos y quedan fuera de esta longitud. Desarrolla el encargo con detalles y una reflexión concreta, sin relleno.`
  : `${countSpokenText ? 'El texto de "hook", "narration" y "cta" sumado' : 'El campo "narration"'} debe tener aproximadamente ${d.targetChars} caracteres contando espacios (unas ${words} palabras, ~${seconds} segundos de locución). Ni mucho más corto ni más largo.`}
${isBrief || countSpokenText ? 'El gancho, el cuerpo y el cierre son piezas consecutivas: no repitas el gancho ni el cierre en "narration". La primera locución del plan visual empieza con el texto exacto de "hook".' : ""}
Spoilers: ${d.spoilerLevel}. ${d.spoilerLevel === "none" ? "No reveles giros, muertes ni acontecimientos argumentales importantes." : ""}

DATOS DE TENDENCIA REALES (AniList, actualizados):
${trends ? trendsToPrompt(trends) : "No disponibles."}
${isBrief ? "Usa estos datos únicamente para apoyar el encargo. Si el usuario ya indicó un ángulo, respétalo." : "Usa estos datos para elegir el ángulo más viral: si está en alza o en emisión, apóyate en la actualidad; si está en baja, véndelo como joya o clásico."} No recites cifras de AniList en la narración salvo que aporten.
${newsBlock ? `\n${newsBlock}\n` : ""}
SEO:
- seoKeywords: 5 a 8 frases cortas que la gente escribiría en el buscador de TikTok para encontrar este vídeo (ej. "${d.anime.title} explicado"). Úsalas de forma natural en caption y en onScreenText.
- hashtags: 6 a 10 en total: 2-3 amplios de la comunidad (ej. #anime #animetok), 3-4 específicos del anime y sus personajes${trends?.officialHashtag ? ` (puedes añadir el oficial japonés ${trends.officialHashtag}, pero prioriza el nombre en alfabeto latino que usa la comunidad)` : ""}, y 1-2 ligados al formato o al momento (ej. episodio nuevo). Sin espacios.
- caption: máximo 150 caracteres, con la palabra clave principal al inicio.
- postingTip: un consejo editorial breve usando el calendario o las señales de AniList si están disponibles. Si faltan datos, da una sugerencia general sin inventar fechas, horarios ni métricas de TikTok.

No inventes datos específicos, episodios, citas ni declaraciones. Si la información no está en el contexto, formula la idea como opinión o pregunta, no como hecho. No reproduzcas diálogos protegidos. Crea un gancho potente en los primeros 2 segundos, narración oral natural, ritmo ágil, indicaciones visuales genéricas sin pedir clips protegidos y CTA final.
${isBrief ? "" : `Instrucciones adicionales: ${d.extraInstructions || "Ninguna"}`}`;

  run.signal.throwIfAborted();
  const generationStarted = Date.now();
  const remaining = run.deadline - generationStarted;
  const { data: script, provider, model } = await generateJson(prompt, d.providerOrder, {
    budgetMs: isBrief && remaining > 10_000 ? Math.floor(remaining * 0.7) : remaining,
    signal: run.signal,
    onAttempt: run.onAttempt,
    parse: (data) => {
      const result = generatedScriptSchema.safeParse(data);
      if (!result.success) throw new Error("respuesta con formato de guion inesperado");
      return result.data;
    },
  }).finally(() => { run.timings.generationMs = Date.now() - generationStarted; });

  if (isBrief && script.narration.length !== d.targetChars) {
    const edited = await adjustNarration({
      narration: script.narration, targetChars: d.targetChars, language: d.language, spoilerLevel: d.spoilerLevel,
      title: d.anime.title, brief: d.extraInstructions, hook: script.hook, cta: script.cta,
      requireExactLength: d.requireExactLength, providerOrder: d.providerOrder,
    }, run, provider);
    script.narration = edited.narration;
    if (edited.sections) alignScenes(script, edited.sections);
  }

  const alternatives = exploreHooks ? hookExplorationSchema.safeParse(script) : undefined;
  if (alternatives?.success && alternatives.data.alternateHook.text !== script.hook
    && alternatives.data.alternateHook.approach.toLowerCase() !== alternatives.data.hookApproach.toLowerCase()) {
    Object.assign(script, alternatives.data);
  } else {
    delete script.hookApproach;
    delete script.alternateHook;
  }

  const sources: { title: string; publisher: string; url?: string; publishedAt?: string; consultedAt: string }[] = [];
  if (d.newsContext) {
    const news = d.newsContext;
    sources.push({
      title: news.title, publisher: news.source, url: news.link, publishedAt: news.date,
      consultedAt: news.consultedAt ?? new Date(contextStarted).toISOString(),
    });
  } else {
    for (const news of relatedNews ?? []) {
      sources.push({ title: news.title, publisher: news.source, url: news.link, publishedAt: news.date, consultedAt: news.consultedAt });
    }
  }
  if (trends) sources.push({
    title: d.anime.title, publisher: "AniList", url: `https://anilist.co/anime/${d.anime.id}`, consultedAt: trends.fetchedAt,
  });
  return scriptReply({
    script, provider, model, stats: lengthStats(script.narration, d.targetChars, !isBrief), trends, sources,
    newsUsed: d.newsContext ? 1 : relatedNews?.length ?? 0,
  }, isBrief && d.requireExactLength);
}));

router.post("/adjust", scriptLimiter, scriptRequest(async (req, run) => {
  const parsed = adjustSchema.safeParse(req.body);
  if (!parsed.success) return reply(400, { error: "Revisa la narración y el objetivo de caracteres.", details: parsed.error.flatten() });
  const input = parsed.data;
  if (input.narration.length === input.targetChars) {
    return reply(200, { narration: input.narration, stats: lengthStats(input.narration, input.targetChars) });
  }
  if (!Object.values(providerStatus()).some(Boolean)) return unavailable();
  const { narration } = await adjustNarration(input, run);
  return scriptReply({ narration, stats: lengthStats(narration, input.targetChars) }, input.requireExactLength);
}));

export default router;
