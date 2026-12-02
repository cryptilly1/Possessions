"use client";
import { useSearchParams } from "next/navigation";
import * as React from "react";
import { ExternalLink, Flame, Search } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Feeder } from "@/lib/domain/types";
import { DARK_PATTERNS } from "@/lib/exorcist/patterns";
import { DIFFICULTY_WORD, GRIMOIRE, GRIMOIRE_UPDATED, grimoireFor, searchGrimoire, type GrimoireEntry } from "@/lib/grimoire";
import { useHouse } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

const REPO = "https://github.com/cryptilly1/possession/tree/main/grimoire";
type Filter = "all" | "hard" | "mine";

function Meter({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-1" aria-label={`Leaving: ${value} of 5, ${DIFFICULTY_WORD[value]}`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={cn("h-1.5 w-5 rounded-full", i <= value ? (value >= 4 ? "bg-blood" : value === 3 ? "bg-ember" : "bg-ecto") : "bg-muted")} />
      ))}
      <span className="ml-1 text-xs text-muted-foreground">
        {value} of 5, {DIFFICULTY_WORD[value]}
      </span>
    </span>
  );
}

function Entry({ e, owned }: { e: GrimoireEntry; owned?: Feeder }) {
  const host = e.cancelUrl.startsWith("/") ? "the sample store" : new URL(e.cancelUrl).host;
  return (
    <Card id={e.id} className={cn("target:border-blood/70", e.difficulty >= 4 && "border-blood/25")} data-testid={`grimoire-${e.id}`}>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-lg tracking-wide">{e.name}</h2>
            {e.aliases?.length ? <p className="text-xs text-muted-foreground">Also: {e.aliases.join(", ")}</p> : null}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {e.sample && (
              <Badge variant="outline" className="text-[0.62rem] uppercase tracking-wider">
                Sample store
              </Badge>
            )}
            {owned && (
              <Badge variant="outline" className="border-ecto/50 text-[0.62rem] uppercase tracking-wider text-ecto">
                In your House
              </Badge>
            )}
          </div>
        </div>
        <Meter value={e.difficulty} />
        {e.darkPatterns.length > 0 && (
          <div className="flex flex-wrap gap-1.5" aria-label="Tricks on the way out">
            {e.darkPatterns.map((k) => (
              <Badge key={k} variant="outline" className="border-blood/40 text-[0.65rem] text-blood" title={DARK_PATTERNS[k].why}>
                {DARK_PATTERNS[k].label}
              </Badge>
            ))}
          </div>
        )}
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          {e.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        {e.notes && <p className="text-sm text-muted-foreground">{e.notes}</p>}
        {e.sources?.length ? (
          <p className="text-xs text-muted-foreground">
            On the record:{" "}
            {e.sources.map((u, i) => (
              <React.Fragment key={u}>
                {i > 0 && ", "}
                <a href={u} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">
                  {new URL(u).host.replace(/^www\./, "")}
                </a>
              </React.Fragment>
            ))}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <a href={e.cancelUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-sm text-blood underline-offset-4 hover:underline">
            Open the cancel page on {host} <ExternalLink className="size-3" />
          </a>
          {owned && (
            <Button size="sm" variant="destructive" className="ml-auto" onClick={() => useUi.getState().askExorcist(owned.id)}>
              <Flame /> Send the Exorcist
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function Grimoire() {
  const { snapshot } = useHouse();
  const params = useSearchParams();
  const [query, setQuery] = React.useState(() => params.get("q") ?? "");
  const [filter, setFilter] = React.useState<Filter>("all");

  const owned = React.useMemo(() => {
    const map = new Map<string, Feeder>();
    for (const p of snapshot.possessions) {
      if (p.kind !== "feeder" || p.status !== "active") continue;
      const e = grimoireFor(p.name, p.brand);
      if (e && !map.has(e.id)) map.set(e.id, p);
    }
    return map;
  }, [snapshot.possessions]);

  const list = searchGrimoire(query).filter((e) => (filter === "hard" ? e.difficulty >= 4 : filter === "mine" ? owned.has(e.id) : true));
  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: `All (${GRIMOIRE.length})` },
    { id: "hard", label: "Hard to leave" },
    { id: "mine", label: `In my House (${owned.size})` },
  ];

  return (
    <>
      <PageHeader
        kicker="How to cancel, vendor by vendor"
        title="The Grimoire"
        description={
          <>
            An open atlas of the way out: the cancel page, the steps, how hard leaving is, and any tricks on the public record. It lives in{" "}
            <a href={REPO} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">
              grimoire/atlas.json
            </a>
            , MIT licensed. Vendors change their pages, so if a step is wrong, fix it there. Updated {GRIMOIRE_UPDATED}.
          </>
        }
      >
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center" data-testid="grimoire-toolbar">
          <div className="relative sm:w-80">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a vendor, like Spotify" aria-label="Search the Grimoire" className="pl-8" />
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter">
            {filters.map((f) => (
              <Button key={f.id} size="sm" variant={filter === f.id ? "default" : "outline"} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label}
              </Button>
            ))}
          </div>
        </div>
      </PageHeader>
      {list.length === 0 ? (
        <EmptyState
          title="No page for that one yet"
          body="The Grimoire does not know this vendor. Look under your account or billing settings on their site, and consider adding what you find to grimoire/atlas.json."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2" data-testid="grimoire-list">
          {list.map((e) => (
            <Entry key={e.id} e={e} owned={owned.get(e.id)} />
          ))}
        </div>
      )}
    </>
  );
}

export default function GrimoirePage() {
  // The search box can start from ?q=, which needs a Suspense boundary for the static build.
  return (
    <React.Suspense fallback={null}>
      <Grimoire />
    </React.Suspense>
  );
}
