import { z } from "zod";
import type { Curse, Possession } from "@/lib/domain/types";
import { tidyCurses } from "./notice";

/** The slice of a CPSC recall record we use. Everything is optional because the feed is inconsistent. */
export const cpscRecallSchema = z.object({
  RecallID: z.number(),
  RecallNumber: z.string(),
  RecallDate: z.string().optional(),
  Title: z.string().default(""),
  Description: z.string().default(""),
  URL: z.string().optional(),
  Products: z.array(z.object({ Name: z.string().default(""), Model: z.string().default(""), Description: z.string().default("") })).default([]),
  Hazards: z.array(z.object({ Name: z.string().default("") })).default([]),
  Remedies: z.array(z.object({ Name: z.string().default("") })).default([]),
});
export type CpscRecall = z.infer<typeof cpscRecallSchema>;

/** What the matcher needs to know about an owned object. */
export interface OwnedObject {
  id: string;
  name: string;
  brand?: string;
  model?: string;
}

export function ownedObjects(possessions: Possession[]): OwnedObject[] {
  return possessions
    .filter((p) => p.kind === "ward")
    .map((p) => ({ id: p.id, name: p.name, brand: p.brand, model: p.model }));
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

function recallText(r: CpscRecall): string {
  return norm(
    [r.Title, r.Description, ...r.Products.flatMap((p) => [p.Name, p.Model, p.Description])].join(" "),
  );
}

/**
 * A recall matches an owned object only when the brand AND the model both appear in the recall.
 * Brand alone would flood the House with false curses, and a false curse is worse than a missed one:
 * it teaches people to ignore the real thing. Objects without a model are never matched.
 */
export function matchesRecall(obj: OwnedObject, r: CpscRecall): boolean {
  const brand = obj.brand ? norm(obj.brand) : "";
  const model = obj.model ? norm(obj.model) : "";
  if (brand.length < 2 || model.length < 3) return false;
  const text = recallText(r);
  return text.includes(brand) && text.includes(model);
}

export function curseId(recallNumber: string, possessionId: string): string {
  return `curse_${recallNumber}_${possessionId}`;
}

export function toCurse(obj: OwnedObject, r: CpscRecall, now: Date): Omit<Curse, "houseId"> {
  const hazard = r.Hazards[0]?.Name?.trim();
  const remedy = r.Remedies[0]?.Name?.trim();
  return {
    id: curseId(r.RecallNumber, obj.id),
    possessionId: obj.id,
    recallNumber: r.RecallNumber,
    title: r.Title || r.Products[0]?.Name || "Recalled product",
    hazard: `Recalled by CPSC: ${hazard ?? "this product poses a safety risk."}`,
    remedy: remedy ? (remedy.length > 280 ? `${remedy.slice(0, 277)}…` : remedy) : undefined,
    url: r.URL,
    recallDate: r.RecallDate ? new Date(r.RecallDate).toISOString() : undefined,
    matchedAt: now.toISOString(),
    status: "active",
  };
}

export function matchRecalls(objects: OwnedObject[], recalls: CpscRecall[], now: Date): Omit<Curse, "houseId">[] {
  const out = new Map<string, Omit<Curse, "houseId">>();
  for (const obj of objects) {
    for (const r of recalls) {
      if (matchesRecall(obj, r)) {
        const c = toCurse(obj, r, now);
        out.set(c.id, c);
      }
    }
  }
  // A recall and its later expansion are one notice for the device: one hex, the newest.
  return tidyCurses([...out.values()]);
}
