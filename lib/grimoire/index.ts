import { z } from "zod";
import atlasJson from "@/grimoire/atlas.json";

/** The kinds of trick the Exorcist can name. Shared by the Grimoire and the agent's reports. */
export const darkPatternKind = z.enum(["confirmshaming", "retention_bait", "false_urgency", "prechecked", "forced_survey", "hidden_exit", "pause_trap", "roach_motel"]);
export type DarkPatternKind = z.infer<typeof darkPatternKind>;

export const grimoireEntry = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  aliases: z.array(z.string()).optional(),
  domains: z.array(z.string()).optional(),
  /** The sample store that ships with Possession, not a real company. */
  sample: z.boolean().optional(),
  /** Absolute https URL, or a path on this app for the sample store. */
  cancelUrl: z.string().refine((u) => u.startsWith("https://") || u.startsWith("/"), "https URL or app path"),
  steps: z.array(z.string()).min(1),
  /** 1 (one click) to 5 (phone call during business hours). */
  difficulty: z.number().int().min(1).max(5),
  darkPatterns: z.array(darkPatternKind),
  notes: z.string().optional(),
});
export type GrimoireEntry = z.infer<typeof grimoireEntry>;

export const grimoireSchema = z.object({
  $schema: z.string().optional(),
  version: z.literal(1),
  updated: z.string(),
  vendors: z.array(grimoireEntry),
});

export const GRIMOIRE: GrimoireEntry[] = grimoireSchema.parse(atlasJson).vendors;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** The Grimoire's page for a vendor, matched on name or alias. */
export function grimoireFor(...names: (string | undefined)[]): GrimoireEntry | undefined {
  const wanted = names.filter((n): n is string => !!n).map(norm);
  if (!wanted.length) return undefined;
  return GRIMOIRE.find((e) => [e.name, ...(e.aliases ?? [])].some((n) => wanted.includes(norm(n))));
}
