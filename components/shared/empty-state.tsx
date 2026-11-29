import { Creature, type CreatureKind } from "@/components/art/creature";

export function EmptyState({
  creature = "shade",
  title,
  body,
  action,
}: {
  creature?: CreatureKind;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-6 py-12 text-center">
      <Creature kind={creature} state="dormant" className="size-16" />
      <p className="font-display text-lg tracking-wide">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{body}</p>
      {action}
    </div>
  );
}
