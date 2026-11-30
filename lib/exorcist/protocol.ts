import { z } from "zod";
import { darkPatternKind } from "@/lib/grimoire";

/**
 * The live Exorcist: what the House sends out (a job) and what comes back (a result).
 * Results come from a vendor's page via the extension or the sample store, so every field is checked
 * and clipped here before it can touch the House.
 */

export const EXORCIST_PROTOCOL = 1;

const httpUrl = z
  .string()
  .max(500)
  .refine((u) => {
    try {
      const x = new URL(u);
      return x.protocol === "https:" || x.protocol === "http:";
    } catch {
      return false;
    }
  }, "must be an http(s) URL");

export const exorcistJob = z.object({
  id: z.string().regex(/^exo_[a-z0-9]{6,24}$/),
  possessionId: z.string().min(1).max(80),
  riteId: z.string().max(120).optional(),
  vendor: z.string().min(1).max(80),
  cancelUrl: httpUrl,
  /** "extension" when the extension drives it, "page" when the sample store runs it without one. */
  via: z.enum(["extension", "page"]),
  createdAt: z.string().max(40),
  pace: z.number().int().min(200).max(5000).optional(),
});
export type ExorcistJob = z.infer<typeof exorcistJob>;

const clip = (max: number) => z.string().transform((s) => s.replace(/\s+/g, " ").trim().slice(0, max));

export const exorcismResult = z.object({
  id: exorcistJob.shape.id,
  possessionId: z.string().min(1).max(80),
  riteId: z.string().max(120).optional(),
  vendor: clip(80),
  outcome: z.enum(["cancelled", "paused", "abandoned"]),
  reference: z
    .string()
    .regex(/^[A-Z0-9][A-Z0-9-]{3,30}$/)
    .optional()
    .catch(undefined),
  confirmationText: clip(600).optional(),
  reason: clip(200).optional(),
  pageUrl: httpUrl.optional().catch(undefined),
  darkPatterns: z
    .array(z.object({ kind: darkPatternKind, label: clip(40), text: clip(140).optional() }))
    .max(30)
    .catch([]),
  steps: z.array(clip(160)).max(40).catch([]),
  stepCount: z.number().int().min(0).max(100).catch(0),
  startedAt: z.string().max(40),
  approvedAt: z.string().max(40).optional(),
  finishedAt: z.string().max(40),
});
export type ExorcismResult = z.infer<typeof exorcismResult>;

/** Parse one result. Never throws. */
export function parseResult(raw: unknown): ExorcismResult | null {
  const r = exorcismResult.safeParse(raw);
  if (!r.success) return null;
  // A "cancelled" report needs both your approval and the vendor's own words, or it is not believed.
  if (r.data.outcome === "cancelled" && (!r.data.approvedAt || !r.data.confirmationText)) return null;
  return r.data;
}

/** Messages between the House page and the extension's bridge. */
const exorcismsMessage = z.object({ type: z.literal("possession:exorcisms"), version: z.literal(EXORCIST_PROTOCOL), exorcisms: z.array(z.unknown()).max(10) });
const replyMessage = z.object({
  type: z.literal("possession:exorcise-reply"),
  version: z.literal(EXORCIST_PROTOCOL),
  jobId: z.string().max(40),
  ok: z.boolean(),
  needsPermission: z.boolean().optional(),
  reason: z.string().max(200).optional(),
});

export type ExorcistMessage =
  | { kind: "results"; results: ExorcismResult[]; receivedIds: string[] }
  | { kind: "reply"; jobId: string; ok: boolean; needsPermission?: boolean; reason?: string };

export function parseExorcistMessage(data: unknown): ExorcistMessage | null {
  const m = exorcismsMessage.safeParse(data);
  if (m.success) {
    const results: ExorcismResult[] = [];
    const receivedIds: string[] = [];
    for (const raw of m.data.exorcisms) {
      const id = z.object({ id: z.string().max(40) }).safeParse(raw);
      if (id.success) receivedIds.push(id.data.id);
      const r = parseResult(raw);
      if (r) results.push(r);
    }
    return { kind: "results", results, receivedIds };
  }
  const r = replyMessage.safeParse(data);
  if (r.success) return { kind: "reply", jobId: r.data.jobId, ok: r.data.ok, needsPermission: r.data.needsPermission, reason: r.data.reason };
  return null;
}

/** Where the agent should go, as an absolute URL. App paths (the sample store) resolve against this app. */
export function resolveCancelUrl(cancelUrl: string | undefined, appOrigin: string): string | null {
  if (!cancelUrl) return null;
  try {
    const u = new URL(cancelUrl, appOrigin);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** The sample store lives on this app. The Exorcist can walk it without the extension. */
export function isSampleStore(url: string, appOrigin: string): boolean {
  try {
    const u = new URL(url);
    return u.origin === appOrigin && u.pathname.startsWith("/demo-store/");
  } catch {
    return false;
  }
}

/** The evidence a confirmed exorcism leaves behind: a readable record and the file that holds it. */
export function exorcismEvidence(r: ExorcismResult, possessionName: string) {
  const when = new Date(r.finishedAt);
  const stamp = Number.isNaN(when.getTime()) ? r.finishedAt : when.toISOString().replace("T", " ").slice(0, 16) + " UTC";
  const lines = [
    `CANCELLATION CONFIRMED: ${possessionName}`,
    "",
    `Vendor: ${r.vendor}`,
    r.reference ? `Confirmation number: ${r.reference}` : "Confirmation number: none shown",
    `Confirmed: ${stamp}`,
    r.pageUrl ? `Page: ${r.pageUrl}` : null,
    r.approvedAt ? `Final click approved by you at ${r.approvedAt}` : null,
    "",
    "What the vendor said:",
    r.confirmationText ?? "",
    "",
    r.darkPatterns.length ? `Dark patterns the Exorcist named (${r.darkPatterns.length}):` : "No dark patterns were found.",
    ...r.darkPatterns.map((p) => `- ${p.label}${p.text ? `: "${p.text}"` : ""}`),
    "",
    `Steps taken (${r.stepCount}):`,
    ...r.steps.map((s) => `- ${s}`),
  ].filter((l): l is string => l !== null);
  const safeRef = (r.reference ?? r.id).replace(/[^A-Z0-9-]/gi, "");
  return {
    id: `ev_${r.id}`,
    title: `Cancellation confirmed: ${possessionName}${r.reference ? ` (${r.reference})` : ""}`,
    fileName: `cancellation-${safeRef}.txt`,
    mime: "text/plain",
    text: lines.join("\n"),
    note: `${r.vendor} confirmed the cancellation${r.reference ? ` with number ${r.reference}` : ""}. ${r.darkPatterns.length} dark pattern${r.darkPatterns.length === 1 ? "" : "s"} named on the way out.`,
  };
}
