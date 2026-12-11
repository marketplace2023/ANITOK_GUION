import assert from "node:assert/strict";
import { test } from "node:test";

test("la función de Netlify sirve las dos rutas de salud", async () => {
  Object.assign(process.env, {
    APP_PASSWORD_HASH: "", AUTH_SECRET: "", UPSTASH_REDIS_REST_URL: "", UPSTASH_REDIS_REST_TOKEN: "",
  });
  const { handler } = await import("../../netlify/functions/api.ts");
  for (const path of ["/api/health", "/.netlify/functions/api/health"]) {
    const response = await handler({ httpMethod: "GET", path, headers: {}, requestContext: {} }, {});
    assert.equal(response.statusCode, 200);
    assert.equal(JSON.parse(response.body).status, "ok");
  }
});
