import assert from "node:assert/strict";
import { test } from "node:test";
import { generateJson } from "../src/ai.js";
import { config } from "../src/config.js";

test("leaves time for backup providers after a timeout and rejects unusable JSON", async (t) => {
  const settings = {
    GEMINI_API_KEY: undefined, NVIDIA_API_KEY: "test", NVIDIA_GEMMA_API_KEY: "test",
    SENSENOVA_API_KEY: undefined, OPENROUTER_API_KEY: undefined, LU_LABS_API_KEY: "test",
    AI_TOTAL_TIMEOUT_MS: 50_000, AI_PROVIDER_TIMEOUT_MS: 25_000, GEMINI_TIMEOUT_MS: 30_000,
  };
  const previous = Object.fromEntries(Object.keys(settings).map((key) => [key, config[key as keyof typeof settings]]));
  Object.assign(config, settings);
  t.after(() => { Object.assign(config, previous); });

  let now = Date.now();
  let timeout = 0;
  const budgets: number[] = [];
  t.mock.method(Date, "now", () => now);
  t.mock.method(AbortSignal, "timeout", (ms: number) => {
    timeout = ms;
    return new AbortController().signal;
  });
  t.mock.method(globalThis, "fetch", async () => {
    budgets.push(timeout);
    if (budgets.length === 1) {
      now += timeout;
      throw new Error("Provider timed out");
    }
    const data = budgets.length === 2 ? { unrelated: true } : { narration: "Una historia." };
    return Response.json({ choices: [{ message: { content: JSON.stringify(data) } }] });
  });

  const result = await generateJson("Un guion breve", ["nemotron", "gemma", "lulabs"], {
    budgetMs: 35_000,
    parse: (data) => {
      assert.ok(data && typeof data === "object" && "narration" in data);
      return data;
    },
  });

  assert.equal(result.provider, "lulabs");
  assert.equal(budgets.length, 3);
  assert.ok(budgets[0] < 15_000);
  assert.ok(budgets[1] >= 10_000);
  assert.ok(budgets[2] >= 10_000);
});
