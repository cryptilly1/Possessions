import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  kicker,
  description,
  actions,
  className,
  sticky = true,
  children,
}: {
  title: string;
  /** Plain-language meaning of the metaphor, so the theme never costs clarity. */
  kicker?: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  /** The title and description stay put while the page scrolls. The House scrolls as one piece. */
  sticky?: boolean;
  /** A toolbar (search, filters) that stays with the title while the page scrolls. */
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "mb-6 flex flex-wrap items-end justify-between gap-3",
        sticky && "page-header-sticky -mx-4 -mt-6 px-4 pt-6 pb-3 md:-mx-8 md:px-8",
        className,
      )}
    >
      <div>
        {kicker && <p className="mb-1 text-[0.7rem] font-medium uppercase tracking-[0.22em] text-muted-foreground">{kicker}</p>}
        <h1 className="font-display text-3xl font-semibold tracking-wide">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
      {children && <div className="w-full">{children}</div>}
    </div>
  );
}
