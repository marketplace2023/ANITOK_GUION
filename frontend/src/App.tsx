import { lazy, Suspense, useEffect } from "react";
import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import type { IconType } from "react-icons";
import {
  RiBookmark3Fill, RiBookmark3Line, RiCompass3Fill, RiCompass3Line, RiFilmFill, RiFilmLine, RiHome5Fill, RiHome5Line,
  RiMagicFill, RiMagicLine, RiNewspaperFill, RiNewspaperLine, RiSettings4Fill, RiSettings4Line,
} from "react-icons/ri";
import { useAuth } from "./auth";
import { ThemeControl } from "./theme";
import { cn } from "@/lib/utils";
import ErrorBoundary from "./components/ErrorBoundary";
import Brand, { BrandMark } from "./components/Brand";
const Login = lazy(() => import("./pages/Login"));
const News = lazy(() => import("./pages/News"));
const Scenes = lazy(() => import("./pages/Scenes"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Catalog = lazy(() => import("./pages/Catalog"));
const Generator = lazy(() => import("./pages/Generator"));
const Library = lazy(() => import("./pages/Library"));
const Settings = lazy(() => import("./pages/Settings"));

type NavItem = { to: string; label: string; short: string; icon: IconType; activeIcon: IconType; mobile?: boolean };
const nav: NavItem[] = [
  { to: "/", label: "Inicio", short: "Inicio", icon: RiHome5Line, activeIcon: RiHome5Fill },
  { to: "/catalog", label: "Explorar anime", short: "Explorar", icon: RiCompass3Line, activeIcon: RiCompass3Fill },
  { to: "/generator", label: "Generador IA", short: "Crear", icon: RiMagicLine, activeIcon: RiMagicFill },
  { to: "/scenes", label: "Escenas", short: "Escenas", icon: RiFilmLine, activeIcon: RiFilmFill },
  { to: "/news", label: "Noticias", short: "Noticias", icon: RiNewspaperLine, activeIcon: RiNewspaperFill },
  { to: "/library", label: "Mis guiones", short: "Guiones", icon: RiBookmark3Line, activeIcon: RiBookmark3Fill, mobile: false },
  // En móvil, Ajustes va en el botón de engranaje de la barra superior
  { to: "/settings", label: "Configuración", short: "Ajustes", icon: RiSettings4Line, activeIcon: RiSettings4Fill, mobile: false },
];

export default function App() {
  const { state } = useAuth();
  if (state.status === "loading") {
    return (
      <div role="status" className="grid min-h-dvh place-items-center">
        <BrandMark className="size-14 motion-safe:animate-pulse" />
        <span className="sr-only">Cargando AnimeTok AI…</span>
      </div>
    );
  }
  if (state.status === "anonymous") {
    return (
      <ErrorBoundary resetKey="login">
        <Suspense fallback={<p role="status" className="grid min-h-dvh place-items-center text-sm text-muted">Cargando acceso…</p>}>
          <Login reason={state.reason} />
        </Suspense>
      </ErrorBoundary>
    );
  }
  return <Shell />;
}

function Shell() {
  const location = useLocation();
  // Cuerpo entre llaves: en Chrome reciente scrollTo devuelve una Promise y React
  // la interpretaría como función de limpieza del efecto (rompe la navegación).
  useEffect(() => { window.scrollTo({ top: 0 }); }, [location.pathname]);
  const isActive = (to: string) => (to === "/" ? location.pathname === "/" : location.pathname.startsWith(to));

  return (
    <div className="min-h-dvh">
      <a href="#main-content" className="skip-link">Saltar al contenido</a>
      {/* Escritorio: barra lateral */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col overflow-y-auto border-r border-line bg-panel px-3 py-6 lg:flex xl:w-64 xl:px-4">
        <NavLink to="/" end aria-label="AnimeTok AI, inicio" className="mx-2 w-fit rounded-lg"><Brand /></NavLink>
        <nav aria-label="Navegación principal" className="mt-9 grid gap-1">
          {nav.map((item) => {
            const active = isActive(item.to);
            const Icon = active ? item.activeIcon : item.icon;
            return (
              <NavLink key={item.to} to={item.to} end={item.to === "/"} className={cn(
                "flex h-11 items-center gap-3 rounded-lg border border-transparent px-3 text-sm transition-colors",
                active ? "border-accent/25 bg-accent-deep font-semibold text-accent-soft" : "font-medium text-muted hover:bg-panel-2 hover:text-foreground"
              )}>
                <Icon aria-hidden="true" className="size-5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
        <div className="mt-auto px-2 pt-6"><ThemeControl /></div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col lg:pl-56 xl:pl-64">
        {/* Móvil: barra superior */}
        <header className="pt-safe sticky top-0 z-20 border-b border-line bg-panel lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <NavLink to="/" end aria-label="AnimeTok AI, inicio" className="rounded-lg"><Brand compact /></NavLink>
            <div className="flex items-center gap-1.5">
              <ThemeControl compact />
              <NavLink to="/library" aria-label="Mis guiones" className={({ isActive }) => cn("grid size-11 place-items-center rounded-lg border", isActive ? "border-accent/40 bg-accent-deep text-accent-soft" : "border-line bg-panel text-muted")}>
                <RiBookmark3Line aria-hidden="true" className="size-5" />
              </NavLink>
              <NavLink to="/settings" aria-label="Configuración" className={({ isActive }) => cn("grid size-11 place-items-center rounded-lg border", isActive ? "border-accent/40 bg-accent-deep text-accent-soft" : "border-line bg-panel text-muted")}>
                <RiSettings4Line aria-hidden="true" className="size-5" />
              </NavLink>
            </div>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="studio-content mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-4 pb-24 pt-5 sm:px-6 lg:pb-14 lg:pt-8 xl:px-8 2xl:px-10">
          <ErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<p role="status" className="p-4 text-sm text-muted">Cargando…</p>}>
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/catalog" element={<Catalog />} />
                <Route path="/generator/:scriptId?" element={<Generator />} />
                <Route path="/scenes" element={<Scenes />} />
                <Route path="/news" element={<News />} />
                <Route path="/library" element={<Library />} />
                <Route path="/settings" element={<Settings />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {/* Móvil: barra de pestañas inferior */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel lg:hidden" aria-label="Navegación principal">
        <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-1">
          {nav.filter((item) => item.mobile !== false).map((item) => {
            const active = isActive(item.to);
            const Icon = active ? item.activeIcon : item.icon;
            return (
              <NavLink key={item.to} to={item.to} end={item.to === "/"} aria-label={item.label} className={cn("flex h-full flex-col items-center justify-center gap-1", active ? "text-accent-soft" : "text-muted")}>
                <span className={cn("grid h-8 w-11 place-items-center rounded-lg transition-colors", active ? "bg-accent-deep" : "hover:bg-panel-2")}>
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <span className={cn("text-xs", active ? "font-semibold" : "font-medium")}>{item.short}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
