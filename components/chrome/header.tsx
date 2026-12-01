"use client";

import Link from "next/link";
import { Menu, MessageCircleWarning, Plus, Search, Volume2, VolumeX } from "lucide-react";
import { descendOnClick } from "@/lib/haunt/fx-store";
import { useHaunt } from "@/lib/haunt/store";
import { isDemoSession } from "@/lib/mode";
import { WakeListener } from "@/components/confessor/wake-listener";
import { VitalityVial } from "@/components/art/vitality-vial";
import { Button, buttonVariants } from "@/components/ui/button";
import { useHouse, useIntel } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "./theme-toggle";

export function Header({ onMenu }: { onMenu: () => void }) {
  const { snapshot } = useHouse();
  const { vitality, summary } = useIntel();
  const { toggleConfessor, openSummon, setSearchOpen, confessorOpen } = useUi();
  const severe = summary.severe;

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/80 px-3 backdrop-blur md:px-5">
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" onClick={onMenu}>
        <Menu />
      </Button>
      <p className="hidden truncate font-display text-sm tracking-widest text-muted-foreground sm:block">
        {snapshot.house.name.toUpperCase()}
      </p>

      <div className="ml-auto flex items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          className="hidden gap-2 text-muted-foreground md:inline-flex"
          onClick={() => setSearchOpen(true)}
          aria-keyshortcuts="Meta+K Control+K"
        >
          <Search />
          <span>
            Search<span className="sr-only"> the House</span>
          </span>
          <kbd aria-hidden className="rounded border border-border px-1 text-[0.65rem]">⌘K</kbd>
        </Button>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label="Search the House" onClick={() => setSearchOpen(true)}>
          <Search />
        </Button>

        <Button
          variant={confessorOpen ? "secondary" : "outline"}
          size="sm"
          data-tour="confess"
          onClick={() => toggleConfessor()}
          aria-pressed={confessorOpen}
          title="Ask the Confessor (⌘⇧I)"
        >
          <MessageCircleWarning /> <span className="hidden sm:inline">Confess</span>
        </Button>

        <Link
          href="/dungeon"
          onClick={descendOnClick("/dungeon")}
          data-tour="dungeon"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-2")}
          title={`${vitality.label}. Vitality ${vitality.score} of 100.`}
        >
          <VitalityVial score={vitality.score} className="h-5 w-3" />
          <span className="hidden sm:inline">Enter the Dungeon</span>
          <span className="sm:hidden">Dungeon</span>
          <span className="tabular-nums text-xs text-muted-foreground">{vitality.score}</span>
          {severe > 0 && (
            <span className="rounded-full bg-blood px-1.5 text-[0.65rem] font-semibold text-primary-foreground" aria-label={`${severe} severe alerts`}>
              {severe}
            </span>
          )}
        </Link>

        <Button size="sm" data-tour="summon" onClick={() => openSummon()} className="glow-blood">
          <Plus /> <span className="hidden sm:inline">Quick Summon</span>
          <span className="hidden min-[420px]:inline sm:hidden">Summon</span>
          <span className="sr-only min-[420px]:hidden">Quick Summon</span>
        </Button>
        <DemoSignIn />
        <WakeListener />
        <SoundToggle />
        <ThemeToggle />
      </div>
    </header>
  );
}

function SoundToggle() {
  const sound = useHaunt((s) => s.sound);
  const setSound = useHaunt((s) => s.setSound);
  const calm = useHaunt((s) => s.level === "calm");
  if (calm) return null;
  return (
    <Button variant="ghost" size="icon" aria-label={sound ? "Mute the House" : "Let the House speak"} aria-pressed={!sound} title={sound ? "Mute" : "Sound on"} onClick={() => setSound(!sound)}>
      {sound ? <Volume2 /> : <VolumeX />}
    </Button>
  );
}

/** In the demo on a deploy with accounts: a quiet way to open your own House. */
function DemoSignIn() {
  const open = useUi((s) => s.setSignInOpen);
  if (!isDemoSession) return null;
  return (
    <Button variant="ghost" size="sm" className="hidden text-muted-foreground lg:inline-flex" onClick={() => open(true)}>
      Sign in
    </Button>
  );
}
