import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { RiComputerLine, RiMoonLine, RiSunLine } from "react-icons/ri";
import { cn } from "@/lib/utils";

type Theme = "light" | "dark" | "system";
const key = "animetok-theme";
const valid = (value: string | null): Theme => value === "light" || value === "dark" ? value : "system";
const ThemeContext = createContext<{ theme: Theme; setTheme: (theme: Theme) => void }>({ theme: "system", setTheme: () => {} });
function saved(): Theme { try { return valid(localStorage.getItem(key)); } catch { return "system"; } }

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(saved);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const resolved = theme === "system" ? media.matches ? "dark" : "light" : theme;
      document.documentElement.dataset.theme = resolved;
      document.documentElement.classList.toggle("dark", resolved === "dark");
      document.documentElement.style.colorScheme = resolved;
      const surface = getComputedStyle(document.documentElement).getPropertyValue("--color-ink").trim();
      if (surface) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", surface);
    };
    apply(); media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === key || event.key === null) setTheme(saved()); };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  return <ThemeContext.Provider value={{ theme, setTheme: (value) => {
    setTheme(value); try { localStorage.setItem(key, value); } catch { /* preference still works for this session */ }
  } }}>{children}</ThemeContext.Provider>;
}

export function ThemeControl({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useContext(ThemeContext);
  const Icon = theme === "light" ? RiSunLine : theme === "dark" ? RiMoonLine : RiComputerLine;
  return <label title="Cambiar tema" className={cn("relative inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-line-strong bg-panel text-foreground focus-within:ring-2 focus-within:ring-accent", compact ? "size-11 justify-center" : "w-full px-3 sm:w-auto")}>
    <Icon aria-hidden="true" className="size-5 shrink-0 text-accent-soft" />
    <span className="sr-only">Tema de la interfaz</span>
    <select aria-label="Tema de la interfaz" value={theme} onChange={(event) => setTheme(event.target.value as Theme)}
      className={compact ? "absolute inset-0 size-full cursor-pointer opacity-0" : "h-11 min-w-0 flex-1 bg-transparent pr-8 text-sm outline-none"}>
      <option value="light">Claro</option><option value="dark">Oscuro</option><option value="system">Automático</option>
    </select>
  </label>;
}
