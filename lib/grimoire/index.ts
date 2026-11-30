import { z } from "zod";
import atlasJson from "@/grimoire/atlas.json";

/** The kinds of trick the Exorcist can name. Shared by the Grimoire and the agent's reports. */
export const darkPatternKind = z.enum(["confirmshaming", "retention_bait", "false_urgency", "prechecked", "forced_survey", "hidden_exit", "pause_trap", "roach_motel"]);
export type DarkPatternKind = z.infer<typeof darkPatternKind>;

export const grimoireEntry = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    name: z.string().min(1),
    aliases: z.array(z.string().min(1)).optional(),
    domains: z.array(z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)).optional(),
    /** The sample store that ships with Possession, not a real company. */
    sample: z.boolean().optional(),
    /** Absolute https URL, or a path on this app for the sample store. */
    cancelUrl: z.string().refine((u) => u.startsWith("https://") || (u.startsWith("/") && !u.startsWith("//")), "https URL or app path"),
    steps: z.array(z.string().min(1)).min(1),
    /** 1 (one click) to 5 (call or chat). */
    difficulty: z.number().int().min(1).max(5),
    darkPatterns: z.array(darkPatternKind),
    notes: z.string().optional(),
    /** Public records for any dark pattern listed. */
    sources: z.array(z.string().startsWith("https://")).optional(),
  })
  .strict()
  // A real company is only accused of a trick with a public record to point to.
  .refine((e) => e.sample || e.darkPatterns.length === 0 || (e.sources?.length ?? 0) > 0, { message: "dark patterns on a real vendor need sources" });
export type GrimoireEntry = z.infer<typeof grimoireEntry>;

export const grimoireSchema = z
  .object({
    $schema: z.string().optional(),
    version: z.literal(1),
    updated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    vendors: z.array(grimoireEntry),
  })
  .strict()
  .refine((g) => new Set(g.vendors.map((v) => v.id)).size === g.vendors.length, { message: "vendor ids must be unique" });

const ATLAS = grimoireSchema.parse(atlasJson);
export const GRIMOIRE: GrimoireEntry[] = ATLAS.vendors;
export const GRIMOIRE_UPDATED = ATLAS.updated;

export const DIFFICULTY_WORD = ["", "one click", "easy", "a few steps", "hard", "very hard"] as const;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const namesOf = (e: GrimoireEntry) => [e.name, ...(e.aliases ?? [])];

/** The Grimoire's page for a vendor, matched exactly on name or alias. */
export function grimoireFor(...names: (string | undefined)[]): GrimoireEntry | undefined {
  const wanted = names.filter((n): n is string => !!n).map(norm);
  if (!wanted.length) return undefined;
  return GRIMOIRE.find((e) => namesOf(e).some((n) => wanted.includes(norm(n))));
}

/** Search by name, alias or domain. Exact matches first, then names that contain the query, then the other way round. */
export function searchGrimoire(query: string): GrimoireEntry[] {
  const q = norm(query);
  if (!q) return GRIMOIRE;
  const score = (e: GrimoireEntry) => {
    const names = namesOf(e).map(norm);
    const domains = (e.domains ?? []).map(norm);
    if (names.includes(q) || domains.includes(q)) return 0;
    if (names.some((n) => n.startsWith(q))) return 1;
    if (names.some((n) => n.includes(q)) || domains.some((d) => d.includes(q))) return 2;
    // "how do I cancel my spotify account" contains "spotify".
    if (names.some((n) => n.length >= 3 && ` ${q} `.includes(` ${n} `))) return 3;
    return -1;
  };
  return GRIMOIRE.map((e) => ({ e, s: score(e) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s || a.e.name.localeCompare(b.e.name))
    .map((x) => x.e);
}
