"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DoorOpen, LogIn, LogOut, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOut, useAuthUser } from "@/lib/auth/use-auth-user";
import { DEMO_DEFAULT, endDemo, isDemoSession, isJudgeMode, isLocalMode } from "@/lib/mode";
import { useHaunt } from "@/lib/haunt/store";
import { useUi } from "@/lib/ui-store";
import { crossingComplete } from "@/lib/engine";
import { isActive, NAV_INTEL, NAV_PRIMARY, NAV_SYSTEM, type NavItem } from "@/lib/nav";
import { useHouseContext } from "@/lib/repo/house-provider";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/art/brand-mark";

function NavGroup({ title, items, onNavigate }: { title: string; items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <div className="space-y-1">
      <p className="px-3 pb-1 text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-muted-foreground/70">{title}</p>
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            title={item.meaning}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
              active
                ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--blood)]"
                : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
            )}
          >
            <Icon className={cn("size-4 shrink-0", active ? "text-blood" : "opacity-70 group-hover:opacity-100")} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </div>
  );
}

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { snapshot, reset } = useHouseContext();
  const user = useAuthUser();
  return (
    <div className="flex h-full flex-col gap-6 px-3 py-5">
      <Link href="/house" onClick={onNavigate} className="flex items-center gap-2 px-3" aria-label="Possession, home">
        <BrandMark className="text-2xl" />
        <span className="font-display text-lg font-semibold tracking-[0.18em]">POSSESSION</span>
      </Link>

      <nav className="flex-1 space-y-6 overflow-y-auto" aria-label="Main">
        <NavGroup title="The House" items={NAV_PRIMARY} onNavigate={onNavigate} />
        <NavGroup title="Investigate" items={NAV_INTEL} onNavigate={onNavigate} />
        <NavGroup title="Beyond" items={NAV_SYSTEM.filter((i) => i.href !== "/crossing" || !snapshot || !crossingComplete(snapshot))} onNavigate={onNavigate} />
      </nav>

      <div className="space-y-2 border-t border-sidebar-border px-3 pt-4 text-xs text-muted-foreground">
        <div className="flex items-center justify-between">
          <span className="font-medium text-sidebar-foreground">{snapshot?.house.name ?? "…"}</span>
          <span className="rounded border border-sidebar-border px-1.5 py-0.5 uppercase tracking-wider">
            {snapshot?.house.plan ?? "basic"}
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start text-muted-foreground"
          data-testid="step-outside"
          onClick={() => {
            onNavigate?.();
            useHaunt.getState().stepOutside();
          }}
        >
          <DoorOpen /> Step outside
        </Button>
        {isLocalMode && (
          <>
            {user.email && <p className="truncate" title={user.email}>{user.email}</p>}
            <Button variant="outline" size="sm" className="w-full" onClick={() => void signOut()}>
              <LogOut /> Sign out
            </Button>
          </>
        )}
        {isJudgeMode && (
          <>
            <p>Demo House. Changes stay in this browser.</p>
            <Button variant="outline" size="sm" className="w-full" onClick={() => void reset()}>
              <RotateCcw /> Reset demo
            </Button>
            {isDemoSession && <DemoExit />}
          </>
        )}
      </div>
    </div>
  );
}

/** On a deploy with accounts, the demo offers a way into your own House. */
function DemoExit() {
  const openSignIn = useUi((s) => s.setSignInOpen);
  if (DEMO_DEFAULT) {
    return (
      <Button size="sm" className="w-full" onClick={() => openSignIn(true)}>
        <LogIn /> Sign in with your own account
      </Button>
    );
  }
  return (
    <Button variant="ghost" size="sm" className="w-full" onClick={endDemo}>
      <LogOut /> Leave the demo
    </Button>
  );
}
