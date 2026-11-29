"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { MessageCircle, Plus, Upload } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ALL_NAV } from "@/lib/nav";
import { useHouseContext } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";

const KIND_PAGE = {
  feeder: "/feeders",
  ward: "/wards",
  license: "/wards",
  relic: "/wards",
} as const;

const KIND_LABEL = {
  feeder: "Feeder",
  ward: "Ward",
  license: "License",
  relic: "Relic",
} as const;

/** ⌘K. Jump to a page, find a possession, or start an action. */
export function CommandPalette() {
  const router = useRouter();
  const { snapshot } = useHouseContext();
  const open = useUi((s) => s.searchOpen);
  const setOpen = useUi((s) => s.setSearchOpen);
  const openSummon = useUi((s) => s.openSummon);
  const openConfessor = useUi((s) => s.openConfessor);
  const requestEvidencePick = useUi((s) => s.requestEvidencePick);

  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };
  const go = (href: string) => run(() => router.push(href));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="top-1/3 translate-y-0 overflow-hidden rounded-xl! p-0" showCloseButton={false}>
        <DialogHeader className="sr-only">
          <DialogTitle>Search the House</DialogTitle>
          <DialogDescription>Jump to a page, find a possession, or start an action.</DialogDescription>
        </DialogHeader>
      <Command>
      <CommandInput placeholder="Search pages, feeders, wards…" />
      <CommandList>
        <CommandEmpty>Nothing here answers to that name.</CommandEmpty>

        <CommandGroup heading="Actions">
          <CommandItem value="action add possession summon" onSelect={() => run(() => openSummon())}>
            <Plus /> Summon a possession
          </CommandItem>
          <CommandItem value="action upload evidence receipt cauldron" onSelect={() => run(requestEvidencePick)}>
            <Upload /> Feed the Cauldron a document
          </CommandItem>
          <CommandItem value="action ask confessor" onSelect={() => run(() => openConfessor())}>
            <MessageCircle /> Ask the Confessor
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />
        <CommandGroup heading="Go to">
          {ALL_NAV.map((item) => (
            <CommandItem
              key={item.href}
              value={`page ${item.label} ${item.meaning}`}
              onSelect={() => go(item.href)}
            >
              <item.icon /> {item.label}
              <span className="ml-auto truncate pl-4 text-xs text-muted-foreground">{item.meaning}</span>
            </CommandItem>
          ))}
        </CommandGroup>

        {snapshot && snapshot.possessions.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Possessions">
              {snapshot.possessions.map((p) => (
                <CommandItem
                  key={p.id}
                  value={`possession ${p.name} ${p.brand ?? ""} ${KIND_LABEL[p.kind]} ${p.id}`}
                  onSelect={() => go(KIND_PAGE[p.kind])}
                >
                  {p.name}
                  <span className="ml-auto text-xs text-muted-foreground">{KIND_LABEL[p.kind]}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
      </Command>
      </DialogContent>
    </Dialog>
  );
}
