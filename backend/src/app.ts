import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { config } from "./config.js";
import { providerInfo, providerStatus } from "./ai.js";
import { authConfigured, authRouter, requireAuth, sessionUser } from "./auth.js";
import animeRouter from "./routes/anime.js";
import scriptsRouter from "./routes/scripts.js";
import newsRouter from "./routes/news.js";
import scenesRouter from "./routes/scenes.js";
import { behindNetlify, clientKey, UsageStoreError, usageStore } from "./usageLimits.js";

// La app Express sin listen(): la usan el servidor local (server.ts)
// y la Netlify Function (netlify/functions/api.ts).
export const app = express();
app.disable("x-powered-by");
app.set("trust proxy", behindNetlify ? 1 : false);
app.use((_req, res, next) => { res.locals.requestStarted = Date.now(); next(); });
app.use(helmet());
app.use(cors({ origin: config.CLIENT_ORIGIN, credentials: true, methods: ["GET", "POST"], allowedHeaders: ["Content-Type"] }));
app.use(express.json({ limit: "96kb" }));

const api = express.Router();
api.use(rateLimit({
  windowMs: 60_000, limit: 90, standardHeaders: "draft-7", legacyHeaders: false,
  keyGenerator: clientKey, store: usageStore("api"), passOnStoreError: true,
}));

// Públicas: estado y login. Los detalles de proveedores solo con sesión iniciada.
api.get("/health", (req, res) => res.json({
  status: "ok", service: "animetok-api", auth: authConfigured() ? "configured" : "missing",
  ...(sessionUser(req) ? {
    providers: providerStatus(), ai: providerInfo(),
    usageLimits: config.UPSTASH_REDIS_REST_URL ? "shared" : "instance",
  } : {}),
}));
api.use("/auth", authRouter);

// Todo lo demás exige sesión
api.use(requireAuth);
api.use("/anime", animeRouter);
api.use("/news", newsRouter);
api.use("/scenes", scenesRouter);
api.use("/scripts", scriptsRouter);
api.use((_req, res) => res.status(404).json({ error: "Ruta de API no encontrada." }));

// En Netlify la petición puede llegar como /api/... o como /.netlify/functions/api/...
app.use(["/api", "/.netlify/functions/api"], api);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const parserError = err as { type?: string } | null;
  if (parserError?.type === "entity.too.large") return res.status(413).json({ error: "La solicitud es demasiado grande." });
  if (parserError?.type === "entity.parse.failed") return res.status(400).json({ error: "La solicitud JSON tiene un formato inválido." });
  console.error(err);
  if (err instanceof UsageStoreError) return res.status(503).json({ error: err.message, code: "USAGE_LIMIT_UNAVAILABLE" });
  res.status(500).json({ error: "Ocurrió un error interno." });
});
