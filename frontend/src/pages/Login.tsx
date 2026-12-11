import { useState, type FormEvent } from "react";
import { RiEyeLine, RiEyeOffLine, RiLock2Line, RiUser3Line } from "react-icons/ri";
import { useAuth } from "../auth";
import type { ApiError } from "../api";
import { BrandMark } from "../components/Brand";
import { ThemeControl } from "../theme";

export default function Login({ reason }: { reason?: "expired" | "not-configured" | "offline" }) {
  const { login } = useAuth();
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!user.trim() || !password) { setError("Escribe usuario y contraseña."); return; }
    setBusy(true); setError("");
    try { await login(user.trim(), password); }
    catch (err) { setError((err as ApiError).message || "No se pudo iniciar sesión."); setPassword(""); }
    finally { setBusy(false); }
  }

  const inputCls = "h-12 w-full rounded-xl border border-line-strong bg-panel pl-11 pr-4 text-foreground transition-colors placeholder:text-subtle focus:border-accent";

  return (
    <main className="mx-auto grid min-h-dvh max-w-6xl content-center gap-6 px-4 py-5 sm:px-8 sm:py-10 lg:grid-cols-[1.04fr_0.96fr] lg:items-stretch lg:gap-10">
      <section aria-labelledby="login-brand" className="flex flex-col justify-between gap-6 rounded-2xl bg-overlay p-5 text-white sm:p-8 lg:min-h-[29rem] lg:p-10">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <BrandMark />
            <h1 id="login-brand" className="font-display text-2xl font-bold leading-none">AnimeTok <span className="text-cinema-accent">AI</span></h1>
          </div>
          <ThemeControl compact />
        </div>
        <div className="border-t border-white/25 pt-4 sm:pt-6">
          <p className="max-w-[10ch] font-display text-5xl font-bold leading-[0.9] sm:text-6xl xl:text-7xl">Del anime al guion</p>
          <p className="mt-3 max-w-[34ch] text-sm leading-relaxed text-white/80 sm:text-base">Descubre una serie y prepara tu próximo video para TikTok.</p>
        </div>
      </section>

      <section aria-labelledby="login-heading" className="mx-auto grid w-full max-w-md content-center gap-4 sm:py-3 lg:px-4">
        <h2 id="login-heading" className="font-display text-4xl font-bold leading-none">Iniciar sesión</h2>
        <form onSubmit={submit} className="grid gap-4 rounded-2xl border border-line bg-panel p-4 sm:p-6">
          {reason === "expired" && <Notice tone="info">Tu sesión ha caducado. Vuelve a entrar.</Notice>}
          {reason === "offline" && <Notice tone="warn">No hay conexión con el servidor. Comprueba que el backend esté encendido.</Notice>}
          {reason === "not-configured" && (
            <Notice tone="warn">
              El login aún no está configurado. En tu ordenador ejecuta <code className="rounded bg-ink px-1">npm run set-password -w backend</code> y reinicia la app.
              En Netlify, añade <code className="rounded bg-ink px-1">APP_USER</code>, <code className="rounded bg-ink px-1">APP_PASSWORD_HASH</code> y <code className="rounded bg-ink px-1">AUTH_SECRET</code>.
            </Notice>
          )}

          <label className="grid gap-2">
            <span className="text-sm font-semibold">Usuario</span>
            <span className="relative">
              <RiUser3Line className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-subtle" />
              <input value={user} onChange={(e) => setUser(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="admin" className={inputCls} />
            </span>
          </label>

          <label className="grid gap-2">
            <span className="text-sm font-semibold">Contraseña</span>
            <span className="relative">
              <RiLock2Line className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-subtle" />
              <input value={password} onChange={(e) => setPassword(e.target.value)} type={show ? "text" : "password"} autoComplete="current-password" placeholder="••••••••••" className={`${inputCls} pr-12`} />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"} className="absolute right-0.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-panel-2">
                {show ? <RiEyeOffLine className="size-5" /> : <RiEyeLine className="size-5" />}
              </button>
            </span>
          </label>

          {error && <div role="alert" className="rounded-xl border border-danger-line bg-danger-surface p-3 text-sm text-danger">{error}</div>}

          <button type="submit" disabled={busy || reason === "not-configured"} className="action-primary mt-1 w-full">
            {busy ? "Entrando…" : "Entrar"}
          </button>
        </form>
        <p className="text-sm text-muted">Acceso privado. La sesión dura 30 días en este dispositivo.</p>
      </section>
    </main>
  );
}

function Notice({ tone, children }: { tone: "info" | "warn"; children: React.ReactNode }) {
  return (
    <div className={tone === "warn" ? "rounded-xl border border-warning-line bg-warning-surface p-3 text-sm leading-relaxed text-warning" : "rounded-xl border border-accent/30 bg-accent-deep/60 p-3 text-sm text-accent-soft"}>
      {children}
    </div>
  );
}
