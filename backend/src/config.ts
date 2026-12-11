import "dotenv/config";
import { z } from "zod";

export const isPasswordHash = (value?: string) => value?.length === 161 && /^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(value);

const schema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  CLIENT_ORIGIN: z.string().url().default("http://localhost:5173"),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-3.5-flash"),
  GEMINI_FALLBACK_MODELS: z.string().default("gemini-3.6-flash,gemini-3.1-flash-lite"),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  AI_TOTAL_TIMEOUT_MS: z.coerce.number().int().min(5000).max(50000).default(50000),
  // Orden de prioridad por defecto (la app puede cambiarlo en Ajustes).
  AI_PROVIDER_ORDER: z.string().default("gemini,nemotron,sensenova,gemma,openrouter,lulabs"),
  // Tiempo máximo por servicio (sumando sus modelos) antes de pasar al siguiente
  AI_PROVIDER_TIMEOUT_MS: z.coerce.number().int().positive().default(25000),
  // Pausa de un servicio saturado o que no responde (pasa al final de la cola)
  AI_COOLDOWN_MS: z.coerce.number().int().nonnegative().default(180000),
  AI_REQUEST_LIMIT: z.coerce.number().int().positive().default(20),
  UPSTASH_REDIS_REST_URL: z.url({ protocol: /^https$/ }).optional().or(z.literal("")).transform((v) => v || undefined),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional().transform((v) => v || undefined),
  NVIDIA_API_KEY: z.string().optional().transform((v) => v || undefined),
  NVIDIA_MODEL: z.string().default("nvidia/nemotron-3.5-bolt-e4b"),
  NVIDIA_GEMMA_API_KEY: z.string().optional().transform((v) => v || undefined),
  NVIDIA_GEMMA_MODEL: z.string().default("google/gemma-4-31b-it"),
  // SenseNova (API compatible con OpenAI): https://token.sensenova.ai
  SENSENOVA_API_KEY: z.string().optional().transform((v) => v || undefined),
  SENSENOVA_MODEL: z.string().default("sensenova-6.8-flash"),
  SENSENOVA_FALLBACK_MODELS: z.string().default("sensenova-6.8-flash-lite"),
  LU_LABS_API_KEY: z.string().optional().transform((v) => v || undefined),
  LU_LABS_MODEL: z.string().default("mistralai/Mistral-Small-3.2-24B-Instruct-2506"),
  OPENROUTER_API_KEY: z.string().optional().transform((v) => v || undefined),
  OPENROUTER_MODELS: z.string().default("google/gemma-4-31b-it:free,nvidia/nemotron-3.5-super-vl:free,openrouter/free"),
  // Opcional: búsqueda de escenas por personaje en YouTube (https://console.cloud.google.com/apis/library/youtube.googleapis.com)
  YOUTUBE_API_KEY: z.string().optional().transform((v) => v || undefined),
  // ID público de un reproductor de Dailymotion Studio (cuenta gratuita). Sin él, los clips se abren en Dailymotion.
  DAILYMOTION_PLAYER_ID: z.string().regex(/^[a-z0-9]+$/i).optional().or(z.literal("")).transform((v) => v || undefined),
  // Login de un solo usuario. Genera los valores con: npm run set-password -w backend
  APP_USER: z.string().default("admin"),
  APP_PASSWORD_HASH: z.string().optional().transform((v) => isPasswordHash(v) ? v : undefined),
  AUTH_SECRET: z.string().optional().transform((v) => v || undefined),
  SESSION_DAYS: z.coerce.number().default(30),
});
export const config = schema.refine(
  ({ UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN }) => Boolean(UPSTASH_REDIS_REST_URL) === Boolean(UPSTASH_REDIS_REST_TOKEN),
  { message: "Configura juntas UPSTASH_REDIS_REST_URL y UPSTASH_REDIS_REST_TOKEN." },
).parse(process.env);
