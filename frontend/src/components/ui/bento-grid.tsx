// Aceternity UI: https://ui.aceternity.com/components/bento-grid
// Theme adapted to AnimeTok; no additional runtime dependencies.
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const BentoGrid = ({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) => {
  return (
    <div
      className={cn(
        "mx-auto grid max-w-7xl grid-cols-1 gap-4 md:auto-rows-[18rem] md:grid-cols-3",
        className,
      )}
    >
      {children}
    </div>
  );
};

export const BentoGridItem = ({
  className,
  title,
  description,
  header,
  icon,
}: {
  className?: string;
  title?: string | ReactNode;
  description?: string | ReactNode;
  header?: ReactNode;
  icon?: ReactNode;
}) => {
  return (
    <div
      className={cn(
        "group/bento shadow-input row-span-1 flex flex-col justify-between space-y-4 rounded-xl border border-line bg-panel p-4 transition duration-200 hover:shadow-xl dark:border-white/[0.2] dark:bg-panel dark:shadow-none",
        className,
      )}
    >
      {header}
      <div className="transition duration-200 motion-safe:group-hover/bento:translate-x-1">
        {icon}
        <div className="mt-2 mb-2 font-sans font-bold text-foreground dark:text-foreground">
          {title}
        </div>
        <div className="font-sans text-xs font-normal text-foreground dark:text-muted">
          {description}
        </div>
      </div>
    </div>
  );
};
