import { createHash, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import type { Request } from "express";
import { ipKeyGenerator } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { config } from "./config.js";

export const behindNetlify = process.env.NETLIFY === "true" || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);

export function clientKey(req: Request) {
  const forwarded = behindNetlify ? req.get("x-nf-client-connection-ip") : undefined;
  const ip = forwarded && isIP(forwarded) ? forwarded : req.ip;
  return ip && isIP(ip) ? ipKeyGenerator(ip) : "anon";
}

export class UsageStoreError extends Error {
  constructor(cause: unknown) {
    super("El control de uso no está disponible.", { cause });
  }
}

async function redisCommand<T>(...args: string[]): Promise<T> {
  try {
    const response = await fetch(config.UPSTASH_REDIS_REST_URL!, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(1500),
      headers: { Authorization: `Bearer ${config.UPSTASH_REDIS_REST_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });
    const data = await response.json() as { result?: T; error?: string };
    if (!response.ok || data.error || data.result === undefined) {
      throw new Error(`Redis REST respondió ${response.status}`);
    }
    return data.result;
  } catch (error) {
    throw new UsageStoreError(error);
  }
}

export const usageStore = (scope: string) => config.UPSTASH_REDIS_REST_URL ? new RedisStore({
  prefix: `animetok:${scope}:`,
  sendCommand: (...args) => redisCommand(...args),
}) : undefined;

const activeLocal = new Set<string>();
const releaseIfOwner = "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end";

export async function acquireScriptSlot(user: string): Promise<(() => Promise<void>) | undefined> {
  if (!config.UPSTASH_REDIS_REST_URL) {
    if (activeLocal.has(user)) return;
    activeLocal.add(user);
    return async () => { activeLocal.delete(user); };
  }

  const key = "animetok:active:" + createHash("sha256").update(user).digest("hex");
  const owner = randomUUID();
  const acquired = await redisCommand<string | null>("SET", key, owner, "NX", "PX", "55000");
  if (acquired !== "OK") return;
  return async () => { await redisCommand<number>("EVAL", releaseIfOwner, "1", key, owner); };
}
