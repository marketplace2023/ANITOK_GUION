export default function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="min-w-0 border-b border-line pb-4 sm:pb-5">
      <h1 className="text-balance font-display text-4xl leading-none font-bold sm:text-5xl">{title}</h1>
      {subtitle && <p className="mt-2 max-w-prose text-pretty text-sm leading-relaxed text-muted sm:text-base">{subtitle}</p>}
    </header>
  );
}
