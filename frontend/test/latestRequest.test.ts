import assert from "node:assert/strict";
import { test } from "node:test";
import { createLatestRequest } from "../src/lib/latestRequest.ts";

test("una paginación obsoleta no modifica los resultados ni el estado de la consulta nueva", async () => {
  const requests = createLatestRequest();
  const events: string[] = [];
  let oldSignal!: AbortSignal;
  const old = Promise.withResolvers<string>();
  const current = Promise.withResolvers<string>();
  const pagination = requests.run((signal) => { oldSignal = signal; return old.promise; },
    (value) => events.push(value), () => events.push("error anterior"), () => events.push("fin anterior"));
  const filters = requests.run(() => current.promise, (value) => events.push(value),
    () => events.push("error nuevo"), () => events.push("fin nuevo"));
  assert.equal(oldSignal.aborted, true);
  current.resolve("filtro nuevo");
  await filters;
  old.resolve("página anterior");
  await pagination;
  assert.deepEqual(events, ["filtro nuevo", "fin nuevo"]);
});
