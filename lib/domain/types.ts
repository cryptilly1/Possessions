import { z } from "zod";

/** ISO-8601 date or datetime string. Dates are stored as strings so snapshots serialise cleanly. */
export const isoDate = z.string().min(8);

/** Money is always integer minor units (cents, kobo). Never floats. */
export const minor = z.number().int().nonnegative();

export const currencyCode = z.string().length(3);

export const billingCycle = z.enum(["weekly", "monthly", "quarterly", "yearly"]);
export type BillingCycle = z.infer<typeof billingCycle>;

export const feederSubtype = z.enum(["streaming", "software", "apps", "cloud", "fitness", "news", "other"]);
export const wardSubtype = z.enum(["electronics", "appliances", "vehicle", "furniture", "other"]);
export const licenseSubtype = z.enum([
  "passport",
  "drivers_license",
  "work_permit",
  "visa",
  "professional",
  "other",
]);
export const relicSubtype = z.enum(["insurance", "contract", "certificate", "tax", "other"]);

/** Where a person uses a service. The House can only watch some of these, and says so. */
export const usageChannel = z.enum(["web", "desktop", "mobile"]);
export type UsageChannel = z.infer<typeof usageChannel>;

const priceChange = z.object({ at: isoDate, amountMinor: minor });
export type PriceChange = z.infer<typeof priceChange>;

const base = {
  id: z.string(),
  houseId: z.string(),
  name: z.string().min(1),
  notes: z.string().optional(),
  brand: z.string().optional(),
  model: z.string().optional(),
  serial: z.string().optional(),
  createdAt: isoDate,
  evidenceIds: z.array(z.string()).default([]),
};

export const feederSchema = z.object({
  ...base,
  kind: z.literal("feeder"),
  subtype: feederSubtype,
  status: z.enum(["active", "defeated"]),
  amountMinor: minor,
  currency: currencyCode,
  cycle: billingCycle,
  startedAt: isoDate,
  nextRenewalAt: isoDate.optional(),
  lastUsedAt: isoDate.nullable().optional(),
  /** Where the user says they use it. Empty means "not told yet", which is different from "never". */
  usageChannels: z.array(usageChannel).optional(),
  /** How lastUsedAt was learned: the user said so, or the browser extension saw a visit. */
  lastUsedSource: z.enum(["manual", "web"]).optional(),
  /** When the user confirmed "I haven't used this". Lets the House call a feeder dormant when it cannot watch every channel. */
  usageAttestedAt: isoDate.optional(),
  /** Chronological price points. The first entry is the original price. */
  priceHistory: z.array(priceChange).default([]),
  trialEndsAt: isoDate.optional(),
  /** Contract lock-in: cancelling earlier carries a penalty. */
  commitmentEndsAt: isoDate.optional(),
  cancelUrl: z.string().optional(),
  cancelSteps: z.array(z.string()).optional(),
  defeatedAt: isoDate.optional(),
  /** Tricks the vendor tried on the way out, as named by the live Exorcist. */
  exitTricks: z.array(z.string().max(40)).max(12).optional(),
  /** Spend avoided over the next 12 months at the moment of exorcism. */
  recoveredMinor: minor.optional(),
});
export type Feeder = z.infer<typeof feederSchema>;

export const wardSchema = z.object({
  ...base,
  kind: z.literal("ward"),
  subtype: wardSubtype,
  status: z.enum(["active", "expired"]),
  provider: z.string().optional(),
  startsAt: isoDate,
  expiresAt: isoDate,
  purchasePriceMinor: minor.optional(),
  currency: currencyCode.optional(),
});
export type Ward = z.infer<typeof wardSchema>;

export const licenseSchema = z.object({
  ...base,
  kind: z.literal("license"),
  subtype: licenseSubtype,
  status: z.enum(["active", "expired"]),
  holder: z.string().optional(),
  number: z.string().optional(),
  expiresAt: isoDate,
});
export type License = z.infer<typeof licenseSchema>;

export const relicSchema = z.object({
  ...base,
  kind: z.literal("relic"),
  subtype: relicSubtype,
  status: z.enum(["active", "expired"]),
  expiresAt: isoDate.optional(),
});
export type Relic = z.infer<typeof relicSchema>;

export const possessionSchema = z.discriminatedUnion("kind", [
  feederSchema,
  wardSchema,
  licenseSchema,
  relicSchema,
]);
export type Possession = z.infer<typeof possessionSchema>;
export type PossessionKind = Possession["kind"];

export const extractedFields = z.object({
  vendor: z.string().optional(),
  productName: z.string().optional(),
  amountMinor: minor.optional(),
  currency: currencyCode.optional(),
  purchaseDate: isoDate.optional(),
  renewalDate: isoDate.optional(),
  warrantyMonths: z.number().int().positive().optional(),
  serial: z.string().optional(),
  model: z.string().optional(),
  cycle: billingCycle.optional(),
  suggestedKind: z.enum(["feeder", "ward", "license", "relic"]).optional(),
});
export type ExtractedFields = z.infer<typeof extractedFields>;

export const evidenceSchema = z.object({
  id: z.string(),
  houseId: z.string(),
  title: z.string(),
  fileName: z.string(),
  mime: z.string(),
  uploadedAt: isoDate,
  possessionId: z.string().optional(),
  /** Blob URL (judge) or storage path (local). */
  url: z.string().optional(),
  extracted: extractedFields.optional(),
  note: z.string().optional(),
});
export type Evidence = z.infer<typeof evidenceSchema>;

export const ritualCategory = z.enum(["money", "compliance", "safety", "seat"]);
export type RitualCategory = z.infer<typeof ritualCategory>;

export const ritualSchema = z.object({
  id: z.string(),
  houseId: z.string(),
  possessionId: z.string().optional(),
  label: z.string(),
  dueAt: isoDate,
  category: ritualCategory,
  status: z.enum(["pending", "done", "snoozed"]),
  snoozedUntil: isoDate.optional(),
  origin: z.enum(["user", "derived"]),
});
export type Ritual = z.infer<typeof ritualSchema>;

export const curseSchema = z.object({
  id: z.string(),
  houseId: z.string(),
  possessionId: z.string(),
  recallNumber: z.string(),
  title: z.string(),
  hazard: z.string(),
  remedy: z.string().optional(),
  url: z.string().optional(),
  recallDate: isoDate.optional(),
  matchedAt: isoDate,
  status: z.enum(["active", "dismissed", "resolved"]),
});
export type Curse = z.infer<typeof curseSchema>;

export const haunt = z.object({
  id: z.string(),
  houseId: z.string(),
  source: z.enum(["extension", "seance", "import"]),
  title: z.string(),
  vendor: z.string().optional(),
  amountMinor: minor.optional(),
  currency: currencyCode.optional(),
  cycle: billingCycle.optional(),
  suggestedKind: z.enum(["feeder", "ward", "license", "relic"]).default("feeder"),
  detectedAt: isoDate,
  status: z.enum(["pending", "approved", "dismissed"]),
  sourceRef: z.string().optional(),
  /** Plain facts about where it came from, for the review. Never email text: the subject is not kept. */
  notes: z.array(z.string().max(200)).max(8).optional(),
});
export type Haunt = z.infer<typeof haunt>;

export const riteType = z.enum(["exorcise", "renew_prep", "claim_prep", "report"]);
export type RiteType = z.infer<typeof riteType>;
export const riteStatus = z.enum(["todo", "doing", "review", "done", "rejected"]);
export type RiteStatus = z.infer<typeof riteStatus>;

/** A warranty or recall claim carried by a rite, from the packet to the money (or the replacement) coming back. */
export const claimSchema = z.object({
  kind: z.enum(["warranty", "recall"]),
  status: z.enum(["drafting", "filed", "paid", "denied"]),
  filedAt: isoDate.optional(),
  /** The provider's case or claim number. */
  reference: z.string().max(60).optional(),
  paidAt: isoDate.optional(),
  /** What came back. */
  outcome: z.enum(["refund", "replacement", "repair", "credit"]).optional(),
  /** Its value, in minor units. A free replacement is worth what it would have cost. */
  amountMinor: minor.optional(),
  currency: currencyCode.optional(),
  note: z.string().max(300).optional(),
});
export type Claim = z.infer<typeof claimSchema>;

export const riteSchema = z.object({
  id: z.string(),
  houseId: z.string(),
  type: riteType,
  possessionId: z.string().optional(),
  title: z.string(),
  verdict: z.string(),
  detail: z.string().optional(),
  /** High risk rites can only be executed by a human click after approval. */
  risk: z.enum(["low", "high"]),
  status: riteStatus,
  createdAt: isoDate,
  approvedAt: isoDate.optional(),
  executedAt: isoDate.optional(),
  claim: claimSchema.optional(),
  /** Agent inbox: a run paused for a human reply. */
  inbox: z
    .object({
      question: z.string(),
      options: z.array(z.string()).optional(),
      answer: z.string().optional(),
    })
    .optional(),
});
export type Rite = z.infer<typeof riteSchema>;

export const activitySchema = z.object({
  id: z.string(),
  houseId: z.string(),
  at: isoDate,
  kind: z.string(),
  text: z.string(),
  possessionId: z.string().optional(),
});
export type Activity = z.infer<typeof activitySchema>;

export const planId = z.enum(["basic", "pro", "family", "org"]);
export type PlanId = z.infer<typeof planId>;

export const alertState = z.object({
  state: z.enum(["dismissed", "snoozed", "resolved"]),
  until: isoDate.optional(),
});
export type AlertState = z.infer<typeof alertState>;

export const aiCategory = z.enum(["feeders", "wards", "licenses", "curses", "dungeon"]);
export type AiCategory = z.infer<typeof aiCategory>;

/**
 * One subscription the Séance found. Only derived facts are kept: never an email, a subject line or a snippet.
 * `orderRefs` and `dates` are only there to tell "this is the receipt already on file" from "this is another plan".
 */
export const seanceFind = z.object({
  key: z.string().max(200),
  vendor: z.string().max(60),
  amountMinor: minor.optional(),
  currency: currencyCode.optional(),
  cycle: billingCycle.optional(),
  signals: z.array(z.enum(["receipt", "renewal", "trial", "price_change"])).max(4),
  count: z.number().int().nonnegative(),
  lastSeen: isoDate,
  confidence: z.enum(["high", "medium"]),
  reason: z.string().max(300),
  orderRefs: z.array(z.string().max(40)).max(12).default([]),
  dates: z.array(z.string().max(10)).max(12).default([]),
  mailboxes: z.array(z.string().max(120)).max(3).default([]),
});
export type SeanceFind = z.infer<typeof seanceFind>;

/** The latest mailbox scan, kept with the House so it survives leaving the page. Cleared on request. */
export const seanceStore = z.object({
  scannedAt: isoDate,
  scanned: z.number().int().nonnegative(),
  finds: z.array(seanceFind).max(60),
});
export type SeanceStore = z.infer<typeof seanceStore>;

export const houseSchema = z.object({
  id: z.string(),
  name: z.string(),
  currency: currencyCode,
  createdAt: isoDate,
  plan: planId,
  settings: z.object({
    ritualDefaults: z.array(z.number().int().positive()).default([1, 3, 7, 14, 30]),
    aiPrivacy: z.object({
      enabled: z.boolean().default(true),
      categories: z.array(aiCategory).default(["feeders", "wards", "licenses", "curses", "dungeon"]),
    }),
  }),
  alertStates: z.record(z.string(), alertState).default({}),
  seance: seanceStore.optional(),
  crossing: z
    .object({
      houseNamed: z.boolean().default(false),
      seanceConnected: z.boolean().default(false),
      extensionConnected: z.boolean().default(false),
      /**
       * True only when something really reports which sites the user visits. The extension being installed is not
       * enough: today it reports checkouts, not visits. Until visits are reported, silence in the browser proves nothing.
       */
      webVisitsObserved: z.boolean().default(false),
      firstSummon: z.boolean().default(false),
      ghostTourSeen: z.boolean().default(false),
    })
    .default({
      houseNamed: false,
      seanceConnected: false,
      extensionConnected: false,
      webVisitsObserved: false,
      firstSummon: false,
      ghostTourSeen: false,
    }),
});
export type House = z.infer<typeof houseSchema>;

/** Everything the engine and the Confessor need to reason about a House. */
export const houseSnapshotSchema = z.object({
  house: houseSchema,
  possessions: z.array(possessionSchema),
  evidence: z.array(evidenceSchema),
  rituals: z.array(ritualSchema),
  curses: z.array(curseSchema),
  haunts: z.array(haunt),
  rites: z.array(riteSchema),
  activity: z.array(activitySchema),
});
export type HouseSnapshot = z.infer<typeof houseSnapshotSchema>;

export const isFeeder = (p: Possession): p is Feeder => p.kind === "feeder";
export const isWard = (p: Possession): p is Ward => p.kind === "ward";
export const isLicense = (p: Possession): p is License => p.kind === "license";
export const isRelic = (p: Possession): p is Relic => p.kind === "relic";
