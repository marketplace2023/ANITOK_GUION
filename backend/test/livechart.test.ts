import assert from "node:assert/strict";
import { test } from "node:test";
import { downloadLiveChartImage, galleryImages, getLiveChart, imageUrl, matchesIdentity, searchCandidates } from "../src/livechart.js";

const visualUrl = "https://u.livechart.me/anime_visuals/local_version/1/image/one.webp/large.jpg";
const gallery = `<div data-anime-visual-id="10" data-anime-visual-anime-id="11376"
 data-anime-visual-url="${visualUrl}" data-anime-visual-label="Key visual" data-anime-visual-copyright-notices="© Studio">
 <img src="https://u.livechart.me/anime_visuals/local_version/1/image/one.webp/small.jpg"></div>`;
const search = `<div data-anime-item-id="12860" data-anime-item-romanized-native-title="Sousou no Frieren 2nd Season"></div>
 <div data-anime-item-id="11376" data-anime-item-romanized-native-title="Sousou no Frieren"></div>`;

test("LiveChart validates identities and public image sources", () => {
  assert.deepEqual(searchCandidates(search, ["Sousou no Frieren"]), [11376, 12860]);
  assert.equal(matchesIdentity({ databaseId: "11376", anilistUrl: "https://anilist.co/anime/154587" }, { id: 154587, title: {} }), true);
  assert.equal(matchesIdentity({ databaseId: "12860", anilistUrl: "https://anilist.co/anime/999" }, { id: 154587, title: {} }), false);
  assert.equal(matchesIdentity({ databaseId: "1", anilistUrl: "https://evil.test/anime/154587" }, { id: 154587, title: {} }), false);
  assert.equal(imageUrl("http://127.0.0.1/internal"), undefined);
  assert.equal(imageUrl("https://u.livechart.me.evil.test/anime/image.jpg"), undefined);
  assert.equal(imageUrl("https://u.livechart.me:444/anime/image.jpg"), undefined);
  assert.equal(imageUrl(visualUrl), visualUrl);
  const images = galleryImages(gallery + gallery + gallery.replace('anime-id="11376"', 'anime-id="999"'), 11376);
  assert.equal(images.length, 1);
  assert.equal(images[0].copyright, "© Studio");
  assert.equal(galleryImages(gallery.replace(visualUrl, "https://evil.test/file"), 11376).length, 0);
});

test("LiveChart HTTP endpoints require a session and return downloadable files", async () => {
  const { config } = await import("../src/config.js");
  const { hashPassword } = await import("../src/auth.js");
  const password = "test-only-password";
  const previous = { AUTH_SECRET: config.AUTH_SECRET, APP_PASSWORD_HASH: config.APP_PASSWORD_HASH, APP_USER: config.APP_USER };
  config.AUTH_SECRET = "livechart-route-test-secret-with-32-characters";
  config.APP_PASSWORD_HASH = hashPassword(password); config.APP_USER = "route-test";
  const { app } = await import("../src/app.js");
  const nativeFetch = globalThis.fetch;
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const api = `http://127.0.0.1:${address.port}/api`;
  const base = `${api}/anime`;
  globalThis.fetch = (async (input: string | URL | Request) => {
    if (String(input).includes("graphql.anilist.co")) return Response.json({ data: { Media: { id: 900100, title: { romaji: "Sousou no Frieren" } } } });
    if (String(input).includes("/search?")) return new Response(search, { headers: { "Content-Type": "text/html" } });
    if (String(input).endsWith("/graphql")) return Response.json({ data: { a0: { databaseId: "11376", anilistUrl: "https://anilist.co/anime/900100" } } });
    if (String(input).endsWith("/visuals")) return new Response(gallery, { headers: { "Content-Type": "text/html" } });
    assert.ok(String(input).startsWith("https://u.livechart.me/"));
    return new Response(new Uint8Array([255, 216, 255]), { headers: { "Content-Type": "image/jpeg" } });
  }) as typeof fetch;
  try {
    const login = await nativeFetch(`${api}/auth/login`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user: config.APP_USER, password }),
    });
    assert.equal(login.status, 200);
    const headers = { Cookie: login.headers.get("set-cookie")!.split(";")[0] };
    assert.equal((await nativeFetch(`${base}/900100/livechart`)).status, 401);
    assert.equal((await nativeFetch(`${base}/900100/livechart/images/10`)).status, 401);
    assert.equal((await nativeFetch(`${base}/invalid/livechart`, { headers })).status, 400);
    assert.equal((await nativeFetch(`${base}/900100/livechart/images/invalid`, { headers })).status, 400);
    assert.equal((await nativeFetch(`${base}/900100/livechart/images/999999`, { headers })).status, 404);
    const response = await nativeFetch(`${base}/900100/livechart/images/10`, { headers });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/jpeg");
    assert.match(response.headers.get("content-disposition")!, /attachment; filename="livechart-11376-10.jpg"/);
    assert.equal((await response.arrayBuffer()).byteLength, 3);
  } finally {
    globalThis.fetch = nativeFetch;
    Object.assign(config, previous);
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("LiveChart enrichment, cache, fallback and bounded downloads", async (suite) => {
  const originalFetch = globalThis.fetch;
  let id = 900001; let calls = 0; let mode = "ok";
  globalThis.fetch = (async (input: string | URL | Request, options?: RequestInit) => {
    const url = String(input); calls++;
    if (url.includes("graphql.anilist.co")) return Response.json({ data: { Media: { id, idMal: 52991, title: { romaji: "Sousou no Frieren" } } } });
    if (url.includes("/search?")) {
      if (mode === "blocked") return new Response("Challenge", { status: 403 });
      return new Response(search, { headers: { "Content-Type": "text/html" } });
    }
    if (url.endsWith("/graphql")) return Response.json({ data: { a0: {
      databaseId: "11376", romanizedNativeTitle: "Sousou no Frieren", anilistUrl: `https://anilist.co/anime/${mode === "wrong-season" ? 555 : id}`,
      poster: { url: "https://u.livechart.me/anime/11376/poster_image/poster.jpg" },
      studios: [{ name: "MADHOUSE" }], aggregateRating: { weightedValue: 9.22 },
    } } });
    if (url.endsWith("/visuals")) return mode === "gallery-failed" ? new Response("Down", { status: 503 }) : new Response(gallery, { headers: { "Content-Type": "text/html" } });
    assert.ok(url.startsWith("https://u.livechart.me/"));
    assert.equal(options?.redirect, "error");
    return new Response(new Uint8Array([255, 216, 255]), { headers: { "Content-Type": "image/jpeg", ...(mode === "oversize" ? { "Content-Length": "4000001" } : {}) } });
  }) as typeof fetch;
  try {
    await suite.test("deduplicates in-flight requests and caches verified results", async () => {
      const [a, b] = await Promise.all([getLiveChart(id), getLiveChart(id)]);
      assert.equal(a.status, "available"); assert.equal(a.images.length, 2); assert.equal(a, b);
      const before = calls; assert.equal(await getLiveChart(id), a); assert.equal(calls, before);
      const file = await downloadLiveChartImage(id, "10"); assert.equal(file?.filename, "livechart-11376-10.jpg");
      assert.equal(await downloadLiveChartImage(id, "999999"), null);
      mode = "oversize"; await assert.rejects(downloadLiveChartImage(id, "10"), /demasiado grande/);
    });
    await suite.test("does not attach a different season by title", async () => {
      id++; mode = "wrong-season"; const result = await getLiveChart(id); assert.equal(result.status, "not-found"); assert.deepEqual(result.images, []);
    });
    await suite.test("retains metadata and poster if gallery fails", async () => {
      id++; mode = "gallery-failed"; const result = await getLiveChart(id);
      assert.equal(result.status, "available"); assert.equal(result.galleryAvailable, false); assert.equal(result.images.length, 1);
    });
    await suite.test("upstream protection returns optional unavailable status", async () => {
      id++; mode = "blocked"; const result = await getLiveChart(id); assert.equal(result.status, "unavailable"); assert.deepEqual(result.images, []);
    });
  } finally { globalThis.fetch = originalFetch; }
});
