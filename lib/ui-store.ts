import type * as React from "react";
import { create } from "zustand";
import type { ExorcismResult } from "@/lib/exorcist/protocol";

interface UiState {
  confessorOpen: boolean;
  summonOpen: boolean;
  searchOpen: boolean;
  /** Set by the layout from the current path. Opening the Dungeon closes the Confessor dock. */
  inDungeon: boolean;
  /** Optional seed text for the Confessor, used by "Ask the Confessor" buttons. */
  confessorPrompt: string | null;
  /** The ghost tour is showing. */
  tourOpen: boolean;
  startTour: () => void;
  endTour: () => void;
  /** Bumped to ask the Cauldron to open its file picker (keyboard and button path for evidence upload). */
  pickNonce: number;
  /** A possession that has just clawed its way back from an undo, for its rising animation. */
  risenId: string | null;
  setRisenId: (id: string | null) => void;
  /** The Confessor is thinking or writing an answer. A listening mic waits until it is done. */
  confessorBusy: boolean;
  setConfessorBusy: (busy: boolean) => void;
  /** After "Mirror, mirror" with no question yet: the mic waits for one, until this time. Null when not waiting. */
  voiceAwaitingUntil: number | null;
  setVoiceAwaiting: (until: number | null) => void;
  /** The mirror's own mic button is recording a phrase. The ear does not listen over it. */
  dictating: boolean;
  setDictating: (on: boolean) => void;
  /** Listening for "Mirror, mirror". Off until turned on, and never remembered across visits. */
  wakeOn: boolean;
  setWakeOn: (on: boolean) => void;
  /** The sign-in dialog over the demo House. */
  signInOpen: boolean;
  setSignInOpen: (open: boolean) => void;
  /** The possession shown in the details drawer, or null when it is closed. */
  detailId: string | null;
  openDetails: (id: string) => void;
  closeDetails: () => void;
  /** Quick Summon can open straight to a type, or edit an existing possession. */
  summonPreset: { kind?: "feeder" | "ward" | "license" | "relic"; editId?: string } | null;

  openConfessor: (prompt?: string) => void;
  closeConfessor: () => void;
  toggleConfessor: () => void;
  requestEvidencePick: () => void;
  openSummon: (preset?: UiState["summonPreset"]) => void;
  closeSummon: () => void;
  setSearchOpen: (open: boolean) => void;
  setInDungeon: (inDungeon: boolean) => void;
  clearConfessorPrompt: () => void;
  /** The feeder the House is about to send the Exorcist after (the dispatch dialog). */
  exorcistFor: string | null;
  askExorcist: (possessionId: string) => void;
  closeExorcist: () => void;
  /** A finished walk waiting for the person to seal it. */
  exorcistReturn: ExorcismResult | null;
  setExorcistReturn: (r: ExorcismResult | null) => void;
  /** The claim packet being shown, for a ward or a cursed possession. */
  claimFor: string | null;
  openClaim: (possessionId: string) => void;
  closeClaim: () => void;
  /** The exorcised feeder whose death certificate is open. */
  certificateFor: string | null;
  openCertificate: (possessionId: string) => void;
  closeCertificate: () => void;
  /** The extension said hello on this page load. A stored "connected" flag can be stale; this cannot. */
  extensionLive: boolean;
  setExtensionLive: (on: boolean) => void;
}

export const useUi = create<UiState>((set, get) => ({
  confessorOpen: false,
  summonOpen: false,
  searchOpen: false,
  inDungeon: false,
  confessorPrompt: null,
  summonPreset: null,
  pickNonce: 0,
  tourOpen: false,
  detailId: null,
  risenId: null,
  setRisenId: (risenId) => set({ risenId }),
  voiceAwaitingUntil: null,
  setVoiceAwaiting: (voiceAwaitingUntil) => set({ voiceAwaitingUntil }),
  dictating: false,
  setDictating: (dictating) => set({ dictating }),
  confessorBusy: false,
  setConfessorBusy: (confessorBusy) => set({ confessorBusy }),
  wakeOn: false,
  setWakeOn: (wakeOn) => set({ wakeOn }),
  signInOpen: false,
  setSignInOpen: (signInOpen) => set({ signInOpen }),
  openDetails: (detailId) => set({ detailId, searchOpen: false }),
  closeDetails: () => set({ detailId: null }),
  startTour: () => set({ tourOpen: true }),
  endTour: () => set({ tourOpen: false }),

  requestEvidencePick: () => set((s) => ({ pickNonce: s.pickNonce + 1 })),

  // Inside the Dungeon the Confessor opens as an embedded sheet, so the dock and the Dungeon never fight for space.
  openConfessor: (prompt) => set({ confessorOpen: true, confessorPrompt: prompt ?? null }),
  closeConfessor: () => set({ confessorOpen: false, voiceAwaitingUntil: null }),
  toggleConfessor: () => (get().confessorOpen ? get().closeConfessor() : get().openConfessor()),
  openSummon: (preset) => set({ summonOpen: true, summonPreset: preset ?? null }),
  closeSummon: () => set({ summonOpen: false, summonPreset: null }),
  setSearchOpen: (searchOpen) => set({ searchOpen }),
  setInDungeon: (inDungeon) =>
    set((s) => {
      // Entering the Dungeon closes an open dock. The embedded sheet is a separate surface.
      if (inDungeon && !s.inDungeon) return { inDungeon, confessorOpen: false };
      return { inDungeon };
    }),
  clearConfessorPrompt: () => set({ confessorPrompt: null }),
  exorcistFor: null,
  // The drawer stays open underneath: closing the dialog brings you back to it.
  askExorcist: (exorcistFor) => set({ exorcistFor, searchOpen: false }),
  closeExorcist: () => set({ exorcistFor: null }),
  exorcistReturn: null,
  setExorcistReturn: (exorcistReturn) => set({ exorcistReturn }),
  claimFor: null,
  openClaim: (claimFor) => set({ claimFor, searchOpen: false }),
  closeClaim: () => set({ claimFor: null }),
  certificateFor: null,
  openCertificate: (certificateFor) => set({ certificateFor, detailId: null, searchOpen: false }),
  closeCertificate: () => set({ certificateFor: null }),
  extensionLive: false,
  setExtensionLive: (extensionLive) => set({ extensionLive }),
}));

/** A click on a card opens its details, unless the click was on a control inside it. */
export function openOnCardClick(open: () => void) {
  return (e: React.MouseEvent) => {
    if ((e.target as Element).closest("button, a, input, select, textarea, [role=menuitem], [role=switch]")) return;
    if (window.getSelection()?.toString()) return;
    open();
  };
}
