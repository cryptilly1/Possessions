"use client";

import { Creature, CREATURE_LORE, type CreatureKind, type CreatureState } from "@/components/art/creature";
import { CauldronScene, type SceneMood } from "@/components/art/cauldron-scene";
import { VitalityVial } from "@/components/art/vitality-vial";
import { PageHeader } from "@/components/shared/page-header";

const KINDS = Object.keys(CREATURE_LORE) as CreatureKind[];
const STATES: CreatureState[] = ["feeding", "dormant", "grown", "defeated", "calm", "weakening", "cursed"];
const MOODS: SceneMood[] = ["idle", "ready", "stir", "error"];

/** Art review page: every creature in every state, the vitality vial, and the Cauldron scene in each mood. */
export default function GalleryPage() {
  return (
    <>
      <PageHeader kicker="Art review" title="Bestiary" description="Every creature and state, the blood meter, and the dungeon scene. Eyes show state: red feeding, amber dormant, violet grown, green calm." />
      <section className="mb-10 overflow-x-auto">
        <table className="text-xs">
          <thead>
            <tr>
              <th className="p-2 text-left">Creature</th>
              {STATES.map((s) => (
                <th key={s} className="p-2 font-normal capitalize text-muted-foreground">{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {KINDS.map((k) => (
              <tr key={k}>
                <td className="p-2 pr-4"><span className="font-display">{CREATURE_LORE[k].name}</span></td>
                {STATES.map((s) => (
                  <td key={s} className="p-1"><Creature kind={k} state={s} className="size-14" animate={false} title={`${k} ${s}`} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="mb-10 flex items-end gap-6">
        {[100, 75, 50, 25, 5].map((n) => (
          <div key={n} className="text-center text-xs text-muted-foreground">
            <VitalityVial score={n} className="mx-auto h-24 w-12" />
            {n}
          </div>
        ))}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {MOODS.map((m) => (
          <figure key={m} className="overflow-hidden rounded-lg border border-border bg-black">
            <CauldronScene mood={m} className="w-full" />
            <figcaption className="p-2 text-xs capitalize text-muted-foreground">{m}</figcaption>
          </figure>
        ))}
      </section>
    </>
  );
}
