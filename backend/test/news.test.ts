import assert from "node:assert/strict";
import { test } from "node:test";
import { getNews } from "../src/news.js";

test("conserva las noticias tras una caída y espera antes de consultar de nuevo", async (t) => {
  let now = Date.now();
  let calls = 0;
  let available = true;
  t.mock.method(Date, "now", () => now);
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return available
      ? new Response("<rss><channel><item><title>Anime</title><link>https://example.com/noticia</link></item></channel></rss>")
      : new Response("", { status: 503 });
  });
  const fresh = await getNews();
  assert.ok(fresh.items.length);
  assert.equal(fresh.stale, false);
  available = false;
  now += 21 * 60_000;
  const stale = await getNews();
  assert.deepEqual(stale.items, fresh.items);
  assert.equal(stale.stale, true);
  assert.equal(stale.at, fresh.at);
  assert.equal(stale.checkedAt, now);
  assert.equal(stale.failed.length, calls / 2);
  const failedCalls = calls;
  now += 30_000;
  assert.equal(await getNews(), stale);
  assert.equal(calls, failedCalls);
  now += 31_000;
  available = true;
  const recovered = await getNews();
  assert.equal(recovered.stale, false);
  assert.ok(recovered.at > fresh.at);
  assert.deepEqual(recovered.failed, []);
});
