import assert from "node:assert/strict";
import { scryptSync } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";

const providerUrl = "https://integrate.api.nvidia.com/v1/chat/completions";
const authSalt = Buffer.alloc(16, 1);
const password = "solo-para-las-pruebas";
const narration = "Una historia llama la atención por los detalles que descubre en una tarde aparentemente tranquila.";
const validScript = {
  title: "El tiempo que queda", hook: "¿Y si el tiempo cambiara todo?", narration,
  cta: "Cuéntame qué parte te llamó la atención.", caption: "Una historia sobre el tiempo",
  hashtags: ["#anime"], scenes: [{ time: "0–4 s", visual: "Reloj", voiceover: "Presentación", onScreenText: "" }],
};

test("el generador valida, recupera y ajusta borradores", async (t) => {
  Object.assign(process.env, {
    APP_USER: "fixture", APP_PASSWORD_HASH: `${authSalt.toString("hex")}:${scryptSync(password, authSalt, 64).toString("hex")}`,
    AUTH_SECRET: "fixture-only-key".repeat(3), GEMINI_API_KEY: "", NVIDIA_API_KEY: "fixture-primary",
    NVIDIA_GEMMA_API_KEY: "fixture-backup", SENSENOVA_API_KEY: "", OPENROUTER_API_KEY: "", LU_LABS_API_KEY: "",
    UPSTASH_REDIS_REST_URL: "", UPSTASH_REDIS_REST_TOKEN: "", AI_TOTAL_TIMEOUT_MS: "50000", AI_REQUEST_LIMIT: "20",
  });
  const { config } = await import("../src/config.js");
  const { app } = await import("../src/app.js");
  const realFetch = globalThis.fetch;
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const api = `http://127.0.0.1:${address.port}/api`;
  const jsonHeaders = { "Content-Type": "application/json" };
  const login = await realFetch(`${api}/auth/login`, { method: "POST", headers: jsonHeaders, body: JSON.stringify({ user: "fixture", password }) });
  assert.equal(login.status, 200);
  const headers = { ...jsonHeaders, cookie: login.headers.get("set-cookie")!.split(";")[0] };
  const input = {
    anime: { id: 300001, title: "Anime de prueba" }, contentType: "brief", extraInstructions: "Explica su premisa.",
    targetChars: Math.max(100, narration.length), spoilerLevel: "none", providerOrder: ["nemotron", "gemma"],
  };
  const post = (endpoint: string, body: object) => realFetch(`${api}/scripts/${endpoint}`, { method: "POST", headers, body: JSON.stringify(body) });
  const outbound = (value: unknown) => Response.json({ choices: [{ message: { content: JSON.stringify(value) } }] });
  const shaped = { ...validScript, narration: narration + "!".repeat(input.targetChars - narration.length) };
  let responseForModel = (_prompt: string, _key: string) => Promise.resolve(outbound(shaped));
  let onContext: ((signal: AbortSignal) => Promise<Response>) | undefined;
  let calls = 0;
  let latestPrompt = "";
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (url === "https://graphql.anilist.co") {
      if (onContext) return onContext(init.signal!);
      const { query } = JSON.parse(String(init.body));
      const data = query.includes("perPage: 50") ? { Page: { media: [] } } : { Media: { popularity: 200, status: "FINISHED" } };
      return Response.json({ data });
    }
    assert.equal(url, providerUrl);
    calls++;
    latestPrompt = JSON.parse(String(init.body)).messages[0].content;
    return responseForModel(latestPrompt, new Headers(init.headers).get("Authorization")!);
  });

  await t.test("rechaza salidas inválidas antes de usar un respaldo y devuelve campos parseados", async () => {
    for (const invalid of [{ narration: shaped.narration }, { ...shaped, hashtags: "#anime" }, { ...shaped, scenes: [{ visual: "Reloj" }] }]) {
      calls = 0;
      responseForModel = async (_prompt, key) => outbound(key.endsWith("fixture-primary") ? invalid : {
        ...shaped, title: "  El tiempo que queda  ", unexpected: "no se devuelve", scenes: undefined,
      });
      const res = await post("generate", { ...input, newsContext: {
        title: "Anuncio", source: "Medio de prueba", date: "2026-12-10T14:00:00.000Z", link: "https://example.com/noticia",
        consultedAt: "2026-12-11T14:00:00.000Z",
      } });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.provider, "gemma");
      assert.equal(calls, 2);
      assert.equal(data.script.title, validScript.title);
      assert.deepEqual(data.script.scenes, []);
      assert.equal(data.script.unexpected, undefined);
      assert.equal(data.stats.lengthStatus, "exact");
      assert.equal(data.sources[0].url, "https://example.com/noticia");
      assert.equal(data.sources[0].consultedAt, "2026-12-11T14:00:00.000Z");
      assert.equal(data.sources[1].publisher, "AniList");
    }
  });

  await t.test("conserva la mejor narración y devuelve el borrador incluso en modo exacto", async () => {
    const candidate = "El tiempo cambia la manera en que observa a los demás.";
    responseForModel = async (prompt) => outbound(prompt.startsWith("Edita un fragmento") ? { 1: [candidate] }
      : { ...validScript, narration: "Un borrador breve." });
    const normal = await post("generate", input);
    assert.equal(normal.status, 200);
    const result = await normal.json();
    assert.equal(result.script.narration, candidate);
    assert.equal(result.stats.narrationChars, candidate.length);
    assert.equal(result.stats.lengthStatus, "unmatched");
    assert.ok(result.script.scenes[0].voiceover.includes(candidate));

    const strict = await post("generate", { ...input, requireExactLength: true });
    assert.equal(strict.status, 422);
    const strictResult = await strict.json();
    assert.equal(strictResult.code, "NARRATION_LENGTH_UNMATCHED");
    assert.equal(strictResult.script.narration, candidate);
  });

  await t.test("ajusta el texto enviado sin regenerar el resto del guion", async () => {
    const edited = "El borrador que se acaba de editar.";
    responseForModel = async () => outbound({ 1: [shaped.narration] });
    const res = await post("adjust", { narration: edited, title: input.anime.title, targetChars: input.targetChars, spoilerLevel: "none" });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.narration, shaped.narration);
    assert.equal(data.stats.lengthStatus, "exact");
    assert.ok(latestPrompt.includes(edited));
  });

  await t.test("cancela un contexto lento y continúa con el presupuesto restante", async () => {
    config.AI_TOTAL_TIMEOUT_MS = 5000;
    let canceled = 0;
    onContext = (signal) => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => { canceled++; reject(signal.reason); }, { once: true });
    });
    responseForModel = async () => outbound(shaped);
    const started = Date.now();
    try {
      const res = await post("generate", { ...input, anime: { ...input.anime, id: 300002 } });
      assert.equal(res.status, 200);
      assert.ok(canceled > 0);
      assert.ok(Date.now() - started < 5000);
      assert.equal((await res.json()).trends, null);
    } finally {
      config.AI_TOTAL_TIMEOUT_MS = 50_000;
      onContext = undefined;
    }
  });

  await t.test("devuelve un 504 controlado si el proveedor no responde dentro del plazo", async () => {
    config.AI_TOTAL_TIMEOUT_MS = 5000;
    let canceled = false;
    const neverResponds = (url: string, init: RequestInit) => {
      if (url !== providerUrl) return Promise.reject(new Error("Fuente inesperada"));
      const signal = init.signal!;
      return new Promise<Response>((_resolve, reject) => {
        signal.addEventListener("abort", () => { canceled = true; reject(signal.reason); }, { once: true });
      });
    };
    const mock = t.mock.method(globalThis, "fetch", neverResponds);
    try {
      const res = await post("generate", input);
      assert.equal(res.status, 504);
      assert.equal((await res.json()).code, "AI_TIMEOUT");
      assert.equal(canceled, true);
    } finally {
      mock.mock.restore();
      config.AI_TOTAL_TIMEOUT_MS = 50_000;
    }
  });

  await t.test("deshabilita el acceso cuando el hash configurado tiene un formato inválido", async () => {
    config.APP_PASSWORD_HASH = "configuracion-invalida";
    const res = await realFetch(`${api}/auth/me`, { headers });
    assert.equal(res.status, 503);
    assert.equal((await res.json()).code, "AUTH_NOT_CONFIGURED");
  });
});
