import { cn } from "@/lib/utils";

/**
 * A page exactly as tall as the frame, from a tablet up: its header and tools stay put, and only the part
 * marked with <FillScroll> scrolls. On a phone it is an ordinary page.
 */
export function FillPage({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("page-fill", className)}>{children}</div>;
}

export function FillScroll({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("page-fill-scroll", className)}>{children}</div>;
}
