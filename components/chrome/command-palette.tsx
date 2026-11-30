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
  const openDetails = useUi((s) => s.openDetails);

  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };
  const go = (href: string) => run(() => router.push(href));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="palette top-[22%] translate-y-0 overflow-hidden rounded-2xl! border-0 p-0 sm:max-w-xl" showCloseButton={false}>
        <DialogHeader className="sr-only">
          <DialogTitle>Search the House</DialogTitle>
          <DialogDescription>Jump to a page, find a possession, or start an action.</DialogDescription>
        </DialogHeader>
      <Command className="palette-command bg-transparent">
      <div className="palette-crest" aria-hidden>
        <span className="palette-flame" />
        <span className="font-display text-[0.62rem] tracking-[0.45em] text-[#c9a96a]">SEEK WITHIN THE HOUSE</span>
        <span className="palette-flame" />
      </div>
      <CommandInput placeholder="Speak a name… a feeder, a ward, a room" className="font-display tracking-wide" />
      <CommandList>
        <CommandEmpty>
          <span className="font-display tracking-wide text-[#c9a96a]">Nothing here answers to that name.</span>
          <span className="mt-1 block text-xs text-muted-foreground">The House keeps only what you have summoned.</span>
        </CommandEmpty>

        <CommandGroup heading="ᚱ  Rites to perform">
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
        <CommandGroup heading="ᛞ  Rooms of the House">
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
            <CommandGroup heading="ᛟ  Possessions">
              {snapshot.possessions.map((p) => (
                <CommandItem
                  key={p.id}
                  value={`possession ${p.name} ${p.brand ?? ""} ${KIND_LABEL[p.kind]} ${p.id}`}
                  onSelect={() => run(() => openDetails(p.id))}
                >
                  {p.name}
                  <span className="ml-auto text-xs text-muted-foreground">{KIND_LABEL[p.kind]}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
      <div className="palette-mist" aria-hidden />
      <p className="palette-hint" aria-hidden>↑↓ to wander · ↵ to enter · esc to flee</p>
      </Command>
      </DialogContent>
    </Dialog>
  );
}
