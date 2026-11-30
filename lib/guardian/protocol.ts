import { z } from "zod";
import type { NewPossession } from "@/lib/domain/ops";

/**
 * "Possess with protection" from a checkout page. It arrives from the extension or the sample store,
 * so every field is checked and clipped before it can become a feeder.
 */
const isOrigin = (s: string) => {
  try {
    const u = new URL(s);
    return (u.protocol === "https:" || u.protocol === "http:") && u.origin === s;
  } catch {
    return false;
  }
};
const iso = z.string().max(40).refine((s) => !Number.isNaN(new Date(s).getTime()), "must be a date");

export const protectionSchema = z.object({
  id: z.string().regex(/^prot_[a-z0-9]{4,20}$/),
  vendor: z.string().min(1).max(80).transform((s) => s.replace(/\s+/g, " ").trim()),
  origin: z.string().max(200).refine(isOrigin, "must be a bare origin"),
  amountMinor: z.number().int().positive().max(100_000_000),
  currency: z.string().regex(/^[A-Z]{3}$/).default("USD"),
  cycle: z.enum(["weekly", "monthly", "quarterly", "yearly"]).default("monthly"),
  trialEndsAt: iso.optional(),
  remindAt: iso,
  cancelUrl: z
    .string()
    .max(500)
    .refine((u) => u.startsWith("https://") || (u.startsWith("/") && !u.startsWith("//")), "https URL or app path")
    .optional()
    .catch(undefined),
  cancelSteps: z.array(z.string().max(200)).max(10).optional().catch(undefined),
  difficulty: z.number().int().min(1).max(5).optional().catch(undefined),
});
export type Protection = z.infer<typeof protectionSchema>;

export function parseProtection(raw: unknown): Protection | null {
  const r = protectionSchema.safeParse(raw);
  return r.success ? r.data : null;
}

const message = z.object({ type: z.literal("possession:protections"), version: z.literal(1), protections: z.array(z.unknown()).max(10) });

export function parseProtectionsMessage(data: unknown): { items: Protection[]; receivedIds: string[] } | null {
  const m = message.safeParse(data);
  if (!m.success) return null;
  const items: Protection[] = [];
  const receivedIds: string[] = [];
  for (const raw of m.data.protections) {
    const id = z.object({ id: z.string().max(40) }).safeParse(raw);
    if (id.success) receivedIds.push(id.data.id);
    const p = parseProtection(raw);
    if (p) items.push(p);
  }
  return { items, receivedIds };
}

const CYCLE_DAYS = { weekly: 7, monthly: 30, quarterly: 91, yearly: 365 } as const;

/** The feeder and the ritual a protection becomes. Pure, so it is tested without a House. */
export function protectionPlan(p: Protection, now: Date) {
  const nextRenewalAt = p.trialEndsAt ?? new Date(now.getTime() + CYCLE_DAYS[p.cycle] * 86_400_000).toISOString();
  const remind = new Date(p.remindAt);
  const date = remind.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const feeder: NewPossession = {
    kind: "feeder",
    subtype: "other",
    name: p.vendor,
    amountMinor: p.amountMinor,
    currency: p.currency,
    cycle: p.cycle,
    startedAt: now.toISOString(),
    nextRenewalAt,
    trialEndsAt: p.trialEndsAt,
    lastUsedAt: now.toISOString(),
    usageChannels: ["web"],
    priceHistory: [],
    cancelUrl: p.cancelUrl,
    cancelSteps: p.cancelSteps,
    notes: `Possessed with protection at checkout (${new URL(p.origin).host}).${p.difficulty ? ` The Grimoire rates leaving ${p.difficulty} of 5.` : ""}`,
  };
  const ritual = {
    label: p.trialEndsAt ? `Decide on ${p.vendor} before the trial turns into a charge` : `Decide on ${p.vendor} before the next charge`,
    dueAt: remind.toISOString(),
    category: "money" as const,
  };
  return { feeder, ritual, remindLabel: date };
}
