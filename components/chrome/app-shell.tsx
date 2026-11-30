"use client";

import { usePathname } from "next/navigation";
import * as React from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { AutoCurseScan } from "@/components/curses/auto-curse-scan";
import { CauldronRite } from "@/components/cauldron/cauldron-rite";
import { ConfessorHost } from "@/components/confessor/confessor-host";
import { OnboardingHost } from "@/components/onboarding/onboarding-host";
import { ExtensionBridge } from "@/components/extension/extension-bridge";
import { QuickSummon } from "@/components/summon/quick-summon";
import { useUi } from "@/lib/ui-store";
import { SignInDialog } from "@/components/auth/sign-in-dialog";
import { DetailsDrawer } from "@/components/details/details-drawer";
import { isDemoSession } from "@/lib/mode";
import { FxScenes } from "@/components/haunt/fx-scenes";
import { HouseMoods } from "@/components/haunt/house-moods";
import { IdleScare } from "@/components/haunt/idle-scare";
import { Presences } from "@/components/haunt/presences";
import { Scenery } from "@/components/haunt/scenery";
import { CommandPalette } from "./command-palette";
import { Header } from "./header";
import { HouseGate } from "./house-gate";
import { Sidebar } from "./sidebar";

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const setInDungeon = useUi((s) => s.setInDungeon);
  const toggleConfessor = useUi((s) => s.toggleConfessor);
  const setSearchOpen = useUi((s) => s.setSearchOpen);

  React.useEffect(() => {
    setInDungeon(pathname === "/dungeon" || pathname.startsWith("/dungeon/"));
  }, [pathname, setInDungeon]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === "i") {
        e.preventDefault();
        toggleConfessor();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setSearchOpen, toggleConfessor]);

  return (
    <div className="fog min-h-dvh">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 border-r border-sidebar-border bg-sidebar lg:block">
        <Sidebar />
      </aside>
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-64 bg-sidebar p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <Sidebar onNavigate={() => setMenuOpen(false)} />
        </SheetContent>
      </Sheet>

      <Scenery />
      <QuickSummon />
      <CommandPalette />
      <DetailsDrawer />
      <IdleScare />
      <FxScenes />
      <Presences />
      <HouseMoods />
      {isDemoSession && <SignInDialog />}
      <AutoCurseScan />
      <ConfessorHost />
      <CauldronRite />
      <OnboardingHost />
      <ExtensionBridge />

      <div className="relative z-[1] lg:pl-60">
        <Header onMenu={() => setMenuOpen(true)} />
        <main id="main" className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  // Header and sidebar read the House, so the gate wraps the whole shell.
  return (
    <HouseGate>
      <Shell>{children}</Shell>
    </HouseGate>
  );
}
