import type { NewPossession, PossessionPatch } from "@/lib/domain/ops";
import type { BillingCycle, Possession, PossessionKind, UsageChannel } from "@/lib/domain/types";
import { addMonths } from "@/lib/engine/time";
import { parseMoney } from "@/lib/engine/money";

export interface SummonValues {
  name: string;
  brand: string;
  model: string;
  serial: string;
  notes: string;
  // feeder
  amount: string;
  cycle: BillingCycle;
  startedAt: string;
  nextRenewalAt: string;
  lastUsedAt: string;
  usageChannels: UsageChannel[];
  cancelUrl: string;
  // ward
  provider: string;
  startsAt: string;
  durationMonths: string;
  // ward, license, relic
  expiresAt: string;
  // license
  holder: string;
  number: string;
}

export const emptyValues = (today: Date = new Date()): SummonValues => ({
  name: "",
  brand: "",
  model: "",
  serial: "",
  notes: "",
  amount: "",
  cycle: "monthly",
  startedAt: today.toISOString().slice(0, 10),
  nextRenewalAt: "",
  lastUsedAt: "",
  usageChannels: [],
  cancelUrl: "",
  provider: "",
  startsAt: today.toISOString().slice(0, 10),
  durationMonths: "12",
  expiresAt: "",
  holder: "",
  number: "",
});

export const SUBTYPES: Record<PossessionKind, { value: string; label: string }[]> = {
  feeder: [
    { value: "streaming", label: "Streaming" },
    { value: "software", label: "Software" },
    { value: "apps", label: "Apps" },
    { value: "cloud", label: "Cloud" },
    { value: "fitness", label: "Fitness" },
    { value: "news", label: "News" },
    { value: "other", label: "Other" },
  ],
  ward: [
    { value: "electronics", label: "Electronics" },
    { value: "appliances", label: "Appliances" },
    { value: "vehicle", label: "Vehicle" },
    { value: "furniture", label: "Furniture" },
    { value: "other", label: "Other" },
  ],
  license: [
    { value: "passport", label: "Passport" },
    { value: "drivers_license", label: "Driver's license" },
    { value: "work_permit", label: "Work permit" },
    { value: "visa", label: "Visa" },
    { value: "professional", label: "Professional license" },
    { value: "other", label: "Other" },
  ],
  relic: [
    { value: "insurance", label: "Insurance" },
    { value: "contract", label: "Contract" },
    { value: "certificate", label: "Certificate" },
    { value: "tax", label: "Tax" },
    { value: "other", label: "Other" },
  ],
};

export interface Preset {
  name: string;
  brand?: string;
  amount?: string;
  cycle?: BillingCycle;
  cancelUrl?: string;
  durationMonths?: string;
}

/** Popular choices per subtype. Prices are typical list prices and are always editable. */
export const PRESETS: Record<string, Preset[]> = {
  "feeder:streaming": [
    { name: "Netflix", brand: "Netflix", amount: "15.49", cancelUrl: "https://www.netflix.com/cancelplan" },
    { name: "Disney+", brand: "Disney", amount: "11.99", cancelUrl: "https://www.disneyplus.com/account" },
    { name: "Spotify Premium", brand: "Spotify", amount: "11.99", cancelUrl: "https://www.spotify.com/account/subscription/" },
    { name: "YouTube Premium", brand: "Google", amount: "13.99", cancelUrl: "https://www.youtube.com/paid_memberships" },
  ],
  "feeder:software": [
    { name: "Adobe Creative Cloud", brand: "Adobe", amount: "59.99", cancelUrl: "https://account.adobe.com/plans" },
    { name: "Microsoft 365", brand: "Microsoft", amount: "9.99", cancelUrl: "https://account.microsoft.com/services" },
    { name: "ChatGPT Plus", brand: "OpenAI", amount: "20.00", cancelUrl: "https://chatgpt.com/#settings" },
    { name: "Notion Plus", brand: "Notion", amount: "10.00" },
  ],
  "feeder:cloud": [
    { name: "iCloud+", brand: "Apple", amount: "2.99", cancelUrl: "https://support.apple.com/billing" },
    { name: "Google One", brand: "Google", amount: "1.99", cancelUrl: "https://one.google.com/settings" },
    { name: "Dropbox Plus", brand: "Dropbox", amount: "11.99", cancelUrl: "https://www.dropbox.com/account/plan" },
  ],
  "feeder:fitness": [
    { name: "Calm", brand: "Calm", amount: "14.99" },
    { name: "Headspace", brand: "Headspace", amount: "12.99" },
    { name: "Strava", brand: "Strava", amount: "11.99" },
  ],
  "ward:electronics": [
    { name: "Laptop", durationMonths: "12" },
    { name: "Phone", durationMonths: "12" },
    { name: "Television", durationMonths: "24" },
  ],
  "ward:appliances": [
    { name: "Refrigerator", durationMonths: "12" },
    { name: "Washing machine", durationMonths: "24" },
  ],
};

export function presetsFor(kind: PossessionKind, subtype: string): Preset[] {
  return PRESETS[`${kind}:${subtype}`] ?? [];
}

export function applyPreset(values: SummonValues, preset: Preset): SummonValues {
  return {
    ...values,
    name: preset.name,
    brand: preset.brand ?? values.brand,
    amount: preset.amount ?? values.amount,
    cycle: preset.cycle ?? values.cycle,
    cancelUrl: preset.cancelUrl ?? values.cancelUrl,
    durationMonths: preset.durationMonths ?? values.durationMonths,
  };
}

const dateToIso = (d: string) => `${d}T00:00:00.000Z`;
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(dateToIso(d)));
const opt = (s: string) => (s.trim() ? s.trim() : undefined);

export type BuildResult<T> = { ok: true; value: T } | { ok: false; errors: Partial<Record<keyof SummonValues, string>> };

export function buildPossession(
  kind: PossessionKind,
  subtype: string,
  v: SummonValues,
  currency: string,
): BuildResult<NewPossession> {
  const errors: Partial<Record<keyof SummonValues, string>> = {};
  if (!v.name.trim()) errors.name = "Give it a name.";

  const common = {
    name: v.name.trim(),
    brand: opt(v.brand),
    model: opt(v.model),
    serial: opt(v.serial),
    notes: opt(v.notes),
  };

  if (kind === "feeder") {
    const amountMinor = parseMoney(v.amount);
    if (amountMinor === null || amountMinor <= 0) errors.amount = "Enter what it costs, such as 12.99.";
    if (!isDate(v.startedAt)) errors.startedAt = "Pick the date it began feeding.";
    if (v.nextRenewalAt && !isDate(v.nextRenewalAt)) errors.nextRenewalAt = "That date is not valid.";
    if (v.lastUsedAt && !isDate(v.lastUsedAt)) errors.lastUsedAt = "That date is not valid.";
    if (v.cancelUrl && !/^https?:\/\//i.test(v.cancelUrl.trim())) errors.cancelUrl = "Use a full link starting with https://";
    if (Object.keys(errors).length) return { ok: false, errors };
    return {
      ok: true,
      value: {
        ...common,
        kind: "feeder",
        subtype: subtype as never,
        amountMinor: amountMinor!,
        currency,
        cycle: v.cycle,
        startedAt: dateToIso(v.startedAt),
        nextRenewalAt: v.nextRenewalAt ? dateToIso(v.nextRenewalAt) : undefined,
        lastUsedAt: v.lastUsedAt ? dateToIso(v.lastUsedAt) : null,
        usageChannels: v.usageChannels,
        cancelUrl: opt(v.cancelUrl),
        priceHistory: [],
      },
    };
  }

  if (kind === "ward") {
    if (!isDate(v.startsAt)) errors.startsAt = "Pick when coverage began.";
    let expiresAt = v.expiresAt;
    if (!expiresAt) {
      const months = Number(v.durationMonths);
      if (!Number.isInteger(months) || months <= 0) errors.durationMonths = "Enter the length in whole months.";
      else if (isDate(v.startsAt)) expiresAt = addMonths(new Date(dateToIso(v.startsAt)), months).toISOString().slice(0, 10);
    }
    if (expiresAt && !isDate(expiresAt)) errors.expiresAt = "That date is not valid.";
    if (Object.keys(errors).length) return { ok: false, errors };
    const expired = new Date(dateToIso(expiresAt)).getTime() < Date.now();
    return {
      ok: true,
      value: {
        ...common,
        kind: "ward",
        subtype: subtype as never,
        status: expired ? "expired" : "active",
        provider: opt(v.provider),
        startsAt: dateToIso(v.startsAt),
        expiresAt: dateToIso(expiresAt),
      },
    };
  }

  if (kind === "license") {
    if (!isDate(v.expiresAt)) errors.expiresAt = "When does it expire?";
    if (Object.keys(errors).length) return { ok: false, errors };
    return {
      ok: true,
      value: {
        ...common,
        kind: "license",
        subtype: subtype as never,
        status: new Date(dateToIso(v.expiresAt)).getTime() < Date.now() ? "expired" : "active",
        holder: opt(v.holder),
        number: opt(v.number),
        expiresAt: dateToIso(v.expiresAt),
      },
    };
  }

  if (v.expiresAt && !isDate(v.expiresAt)) errors.expiresAt = "That date is not valid.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      ...common,
      kind: "relic",
      subtype: subtype as never,
      status: v.expiresAt && new Date(dateToIso(v.expiresAt)).getTime() < Date.now() ? "expired" : "active",
      expiresAt: v.expiresAt ? dateToIso(v.expiresAt) : undefined,
    },
  };
}

/** For edits: same validation, but drop identity fields and priceHistory so the reducer records mutations itself. */
export function buildPatch(p: Possession, v: SummonValues, currency: string): BuildResult<PossessionPatch> {
  const built = buildPossession(p.kind, p.subtype, v, currency);
  if (!built.ok) return built;
  const { kind: _kind, subtype: _subtype, priceHistory: _ph, status: _status, ...rest } = built.value as Record<string, unknown>;
  void _kind; void _subtype; void _ph; void _status;
  return { ok: true, value: rest as PossessionPatch };
}

const day = (iso?: string | null) => (iso ? iso.slice(0, 10) : "");

export function valuesFromPossession(p: Possession): SummonValues {
  const base: SummonValues = {
    ...emptyValues(),
    name: p.name,
    brand: p.brand ?? "",
    model: p.model ?? "",
    serial: p.serial ?? "",
    notes: p.notes ?? "",
  };
  switch (p.kind) {
    case "feeder":
      return {
        ...base,
        amount: (p.amountMinor / 100).toFixed(2),
        cycle: p.cycle,
        startedAt: day(p.startedAt),
        nextRenewalAt: day(p.nextRenewalAt),
        lastUsedAt: day(p.lastUsedAt),
        usageChannels: p.usageChannels ?? [],
        cancelUrl: p.cancelUrl ?? "",
      };
    case "ward":
      return { ...base, provider: p.provider ?? "", startsAt: day(p.startsAt), expiresAt: day(p.expiresAt) };
    case "license":
      return { ...base, holder: p.holder ?? "", number: p.number ?? "", expiresAt: day(p.expiresAt) };
    case "relic":
      return { ...base, expiresAt: day(p.expiresAt) };
  }
}

/**
 * Turn what the reader found into a pre-filled form. The user always reviews it before anything is saved.
 * The kind comes from the reader's suggestion, else from what the document looks like.
 */
export function fieldsToSummonValues(
  f: import("@/lib/domain/types").ExtractedFields,
  today: Date = new Date(),
): { kind: PossessionKind; subtype: string; values: SummonValues } {
  const kind: PossessionKind =
    f.suggestedKind ?? (f.cycle || f.renewalDate ? "feeder" : f.warrantyMonths || f.serial || f.model ? "ward" : "relic");
  const subtype = kind === "ward" ? "electronics" : "other";
  const v = emptyValues(today);

  const vendor = f.vendor?.trim();
  const product = f.productName?.trim();
  v.name = vendor && product && !product.toLowerCase().includes(vendor.toLowerCase()) ? `${vendor} ${product}` : (product ?? vendor ?? "");
  v.brand = vendor ?? "";
  v.model = f.model ?? "";
  v.serial = f.serial ?? "";
  if (f.amountMinor) v.amount = (f.amountMinor / 100).toFixed(2);
  if (f.cycle) v.cycle = f.cycle;
  if (f.purchaseDate) {
    v.startedAt = day(f.purchaseDate);
    v.startsAt = day(f.purchaseDate);
  }
  if (f.renewalDate) {
    v.nextRenewalAt = day(f.renewalDate);
    v.expiresAt = day(f.renewalDate);
  }
  if (f.warrantyMonths) {
    v.durationMonths = String(f.warrantyMonths);
    v.expiresAt = ""; // computed from the start date and the length
  }
  return { kind, subtype, values: v };
}
