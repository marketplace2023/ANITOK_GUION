import type { ReactNode } from "react";
import { BlurFade } from "@/components/ui/blur-fade";
import { MagicCard } from "@/components/ui/magic-card";
import { Spotlight } from "@/components/ui/spotlight-new";

export default function PageHeader({ eyebrow, title, highlight, subtitle, action }: {
  eyebrow: string; title: string; highlight?: string; subtitle?: string; action?: ReactNode;
}) {
  return (
    <BlurFade className="min-w-0">
      <MagicCard className="rounded-2xl" gradientColor="#241d3b" gradientFrom="#8b5cf6" gradientTo="#665482" gradientOpacity={0.3}>
      <header className="relative isolate overflow-hidden px-4 py-5 sm:px-6 sm:py-6">
      <Spotlight width={240} height={480} smallWidth={100} translateY={-240} duration={12} />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 max-w-2xl">
        <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.2em] text-violet-soft">
          <span className="h-px w-5 bg-violet-soft" /> {eyebrow}
        </div>
        <h1 className="mt-2 text-balance font-display text-[clamp(1.6rem,3.5vw,2.5rem)] font-semibold leading-tight tracking-tight">
          {title} {highlight && <span className="text-gradient">{highlight}</span>}
        </h1>
        {subtitle && <p className="mt-2 text-pretty text-sm leading-relaxed text-muted sm:text-base">{subtitle}</p>}
      </div>
      {action}
      </div>
      </header>
      </MagicCard>
    </BlurFade>
  );
}
