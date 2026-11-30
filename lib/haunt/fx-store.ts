import type * as React from "react";
import { create } from "zustand";
import { motionAllowed } from "./effects";

export interface Exorcism {
  id: number;
  possessionId: string;
  name: string;
  recoveredMinor: number;
  currency: string;
}
export interface Descent {
  id: number;
  href: string;
  x: number;
  y: number;
}
interface FxState {
  exorcism: Exorcism | null;
  descent: Descent | null;
  /** Returns false when motion is off, so the caller can fall back to sound alone. */
  exorcise: (e: Omit<Exorcism, "id">) => boolean;
  endExorcism: () => void;
  descend: (href: string, from?: { clientX: number; clientY: number }) => boolean;
  endDescent: () => void;
}

export const useFx = create<FxState>((set) => ({
  exorcism: null,
  descent: null,
  exorcise: (e) => {
    if (!motionAllowed()) return false;
    set({ exorcism: { ...e, id: Date.now() } });
    return true;
  },
  endExorcism: () => set({ exorcism: null }),
  /** Returns false when the effect will not run, so the caller navigates normally. */
  descend: (href, from) => {
    if (!motionAllowed()) return false;
    set({ descent: { id: Date.now(), href, x: from?.clientX ?? window.innerWidth / 2, y: from?.clientY ?? window.innerHeight / 2 } });
    return true;
  },
  endDescent: () => set({ descent: null }),
}));


/** onClick for a link into the Dungeon: the lantern descent, unless it is a new-tab click or motion is off. */
export function descendOnClick(href: string) {
  return (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    if (useFx.getState().descend(href, e)) e.preventDefault();
  };
}
