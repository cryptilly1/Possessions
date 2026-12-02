"use client";

import { usePathname } from "next/navigation";
import * as React from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { AutoCurseScan } from "@/components/curses/auto-curse-scan";
import { CauldronRite } from "@/components/cauldron/cauldron-rite";
import { ConfessorHost } from "@/components/confessor/confessor-host";
import { OnboardingHost } from "@/components/onboarding/onboarding-host";
import { ExtensionBridge } from "@/components/extension/extension-bridge";
import { ExorcistHost } from "@/components/exorcist/exorcist-host";
import { GuardianHost } from "@/components/guardian/guardian-host";
import { ClaimHost } from "@/components/claims/claim-dialog";
import { CertificateHost } from "@/components/certificate/certificate-dialog";
import { Beckon } from "@/components/chrome/beckon";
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
    <div className="app-outer fog h-dvh overflow-hidden">
      <a
        href="#main"
        onClick={() => window.setTimeout(() => document.getElementById("main")?.focus({ preventScroll: false }), 0)}
        className="sr-only z-[100] rounded-md bg-background px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:outline-2 focus:outline-ring"
      >
        Skip to the page
      </a>
      {/* No panel of its own: the sidebar sits straight on the window, beside the framed House. */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[270px] lg:block">
        <Sidebar />
      </aside>
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-[286px] bg-sidebar p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <Sidebar onNavigate={() => setMenuOpen(false)} />
        </SheetContent>
      </Sheet>

      <QuickSummon />
      <CommandPalette />
      <DetailsDrawer />
      <IdleScare />
      <FxScenes />
      <Presences layer="front" />
      <HouseMoods />
      {isDemoSession && <SignInDialog />}
      <AutoCurseScan />
      <ConfessorHost />
      <CauldronRite />
      <OnboardingHost />
      <ExtensionBridge />
      <ExorcistHost />
      <GuardianHost />
      <ClaimHost />
      <CertificateHost />
      <Beckon />

      {/* The House sits in a frame: rounded, 8px off the window's top, right and bottom edges. The frame never moves. */}
      <div className="relative z-[1] h-dvh lg:py-2 lg:pl-[270px] lg:pr-2">
        <div className="app-frame relative h-full overflow-hidden lg:rounded-2xl" data-testid="app-frame">
          {/* Fixed scenery and the figure that walks behind the page. They stay put while the page scrolls. */}
          <div aria-hidden className="app-frame-backdrop absolute inset-0">
            <Scenery />
            <Presences layer="behind" />
          </div>
          <div className="app-frame-scroll absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain" data-testid="app-scroll">
            <Header onMenu={() => setMenuOpen(true)} />
            <main id="main" tabIndex={-1} className="outline-none relative mx-auto w-full max-w-6xl px-4 pt-6 pb-24 md:px-8">
              {children}
            </main>
          </div>
        </div>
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
