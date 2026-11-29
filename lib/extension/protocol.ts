import { z } from "zod";
import type { BillingCycle, Haunt } from "@/lib/domain/types";
import { tidy } from "@/lib/seance/classify";

/**
 * The messages between the browser extension (via its bridge script) and the app.
 * Everything arriving from outside the app is untrusted, so it is validated strictly, trimmed, and bounded.
 */
export const PROTOCOL_VERSION = 1;

const isOrigin = (s: string) => {
  try {
    const u = new URL(s);
    return (u.protocol === "https:" || u.protocol === "http:") && u.origin === s; // an origin has no path, query or fragment
  } catch {
    return false;
  }
};

export const candidateSchema = z.object({
  id: z.string().min(1).max(120),
  vendor: z.string().min(1).max(80),
  origin: z.string().max(200).refine(isOrigin, "must be a bare origin"),
  amountMinor: z.number().int().positive().max(100_000_000).optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  cycle: z.enum(["weekly", "monthly", "quarterly", "yearly"]).optional(),
});
export type ExtensionCandidate = z.infer<typeof candidateSchema>;

const hello = z.object({ type: z.literal("possession:extension"), version: z.literal(PROTOCOL_VERSION), extensionVersion: z.string().max(20) });
const haunts = z.object({ type: z.literal("possession:haunts"), version: z.literal(PROTOCOL_VERSION), haunts: z.array(z.unknown()).max(20) });

export type ParsedMessage =
  | { kind: "hello"; extensionVersion: string }
  | { kind: "haunts"; candidates: ExtensionCandidate[]; /** every id received, valid or not, so the extension can drop what we refused */ receivedIds: string[] };

/** Returns null for anything that is not a well-formed message from the extension. Never throws. */
export function parseExtensionMessage(data: unknown): ParsedMessage | null {
  const h = hello.safeParse(data);
  if (h.success) return { kind: "hello", extensionVersion: tidy(h.data.extensionVersion, 20) };

  const m = haunts.safeParse(data);
  if (!m.success) return null;
  const candidates: ExtensionCandidate[] = [];
  const receivedIds: string[] = [];
  for (const raw of m.data.haunts) {
    const idOnly = z.object({ id: z.string().min(1).max(120) }).safeParse(raw);
    if (idOnly.success) receivedIds.push(idOnly.data.id);
    const c = candidateSchema.safeParse(raw);
    if (c.success) candidates.push({ ...c.data, vendor: tidy(c.data.vendor, 80) });
  }
  return { kind: "haunts", candidates, receivedIds };
}

/** Haunt inputs for candidates that are not already known. */
export function toHauntInputs(candidates: ExtensionCandidate[], houseCurrency: string): Omit<Haunt, "id" | "houseId" | "status" | "detectedAt">[] {
  return candidates.map((c) => ({
    source: "extension" as const,
    title: `${c.vendor} checkout`,
    vendor: c.vendor,
    amountMinor: c.amountMinor,
    currency: c.currency ?? houseCurrency,
    cycle: c.cycle as BillingCycle | undefined,
    suggestedKind: "feeder" as const,
    sourceRef: c.origin,
  }));
}
