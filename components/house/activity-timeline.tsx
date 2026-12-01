import { Bell, Eye, FileSearch, Ghost, Skull, Sparkles, Swords, TrendingUp } from "lucide-react";
import type { Activity } from "@/lib/domain/types";

const ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  summon: Sparkles,
  evidence: FileSearch,
  curse: Skull,
  mutation: TrendingUp,
  exorcism: Swords,
  haunt: Eye,
  rite: Swords,
  ritual: Bell,
};

function ago(iso: string, now: Date): string {
  const mins = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (mins < 2) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 45) return `${days} day${days === 1 ? "" : "s"} ago`;
  return `${Math.round(days / 30)} months ago`;
}

export function ActivityTimeline({ items, now, limit = 8 }: { items: Activity[]; now: Date; limit?: number }) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">Quiet. Nothing has moved yet.</p>;
  }
  return (
    <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-3 before:top-2 before:w-px before:bg-border">
      {items.slice(0, limit).map((a) => {
        const Icon = ICON[a.kind] ?? Ghost;
        return (
          <li key={a.id} className="flex gap-3 text-sm">
            <span className="relative mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border border-border bg-card text-muted-foreground">
              <Icon className="size-3.5" />
            </span>
            <span className="min-w-0">
              <span className="block">{a.text}</span>
              <span className="block text-xs text-muted-foreground">{ago(a.at, now)}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
