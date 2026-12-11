import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return <img src="/icon.svg" width={40} height={40} alt="" className={cn("size-10 shrink-0", className)} />;
}

export default function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap leading-none">
      <BrandMark className={compact ? "size-9" : undefined} />
      <span className={cn("font-display font-bold", compact ? "text-xl min-[360px]:text-2xl" : "text-3xl")}>
        AnimeTok <span className="text-accent-soft">AI</span>
      </span>
    </span>
  );
}
