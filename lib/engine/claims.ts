import type { Curse, Evidence, HouseSnapshot, Possession, Rite, Ward } from "@/lib/domain/types";
import { formatMoney } from "./money";
import { formatDate } from "./time";
import { wardStatus } from "./wards";

/** Money that actually came back from claims, next to what exorcisms avoided. */
export function claimTotals(s: HouseSnapshot) {
  const paid = s.rites.filter((r) => r.claim?.status === "paid" && (r.claim.currency ?? s.house.currency) === s.house.currency);
  const open = s.rites.filter((r) => (r.type === "claim_prep" || r.type === "renew_prep") && r.status !== "done" && r.status !== "rejected" && r.claim?.status !== "denied");
  const filed = open.filter((r) => r.claim?.status === "filed");
  return {
    paidMinor: paid.reduce((n, r) => n + (r.claim?.amountMinor ?? 0), 0),
    paid: paid.sort((a, b) => (b.claim?.paidAt ?? "").localeCompare(a.claim?.paidAt ?? "")),
    filedCount: filed.length,
    openCount: open.length,
    avoidedPerYearMinor: s.possessions.reduce((n, p) => n + (p.kind === "feeder" ? (p.recoveredMinor ?? 0) : 0), 0),
    currency: s.house.currency,
  };
}

const isClaimRite = (r: Rite) => r.type === "claim_prep" || r.type === "renew_prep";

/** The claim rite still being worked on for a possession: not finished, not rejected. */
export function openClaimRite(s: HouseSnapshot, possessionId: string): Rite | undefined {
  return s.rites.find((r) => r.possessionId === possessionId && isClaimRite(r) && r.status !== "rejected" && r.status !== "done");
}

/** The open claim, or else the most recent one that ended (paid or denied), so its outcome stays visible. */
export function latestClaimRite(s: HouseSnapshot, possessionId: string): Rite | undefined {
  const open = openClaimRite(s, possessionId);
  if (open) return open;
  return s.rites
    .filter((r) => r.possessionId === possessionId && isClaimRite(r) && r.claim && (r.claim.status === "paid" || r.claim.status === "denied"))
    .sort((a, b) => (b.claim?.paidAt ?? b.claim?.filedAt ?? b.createdAt).localeCompare(a.claim?.paidAt ?? a.claim?.filedAt ?? a.createdAt))[0];
}

export interface PacketLine {
  label: string;
  value: string | null;
}
export interface PacketGap {
  key: "receipt" | "serial" | "model" | "price";
  label: string;
  /** How to fill it: attach evidence, or edit the possession. */
  fix: "evidence" | "edit";
}
export interface ClaimPacket {
  kind: "recall" | "warranty";
  title: string;
  name: string;
  lines: PacketLine[];
  evidence: Pick<Evidence, "id" | "title" | "fileName" | "uploadedAt">[];
  gaps: PacketGap[];
  steps: string[];
  official?: { label: string; url: string };
  text: string;
}

const money = (minor: number | undefined, currency: string | undefined) => (minor === undefined ? null : formatMoney(minor, currency ?? "USD"));

/**
 * Everything a provider or manufacturer will ask for, gathered from the House, with what is missing named plainly.
 * A recall comes first when one is active: its remedy does not depend on the warranty.
 */
export function claimPacket(s: HouseSnapshot, possessionId: string, now: Date): ClaimPacket | null {
  const p = s.possessions.find((x) => x.id === possessionId);
  if (!p || p.kind === "feeder") return null;
  const curse: Curse | undefined = s.curses.find((c) => c.possessionId === p.id && c.status === "active");
  const ward: Ward | undefined = p.kind === "ward" ? p : undefined;
  const evidence = s.evidence
    .filter((e) => e.possessionId === p.id || p.evidenceIds.includes(e.id))
    .map(({ id, title, fileName, uploadedAt }) => ({ id, title, fileName, uploadedAt }));
  const serial = p.serial ?? (evidence.length ? s.evidence.find((e) => evidence.some((x) => x.id === e.id) && e.extracted?.serial)?.extracted?.serial : undefined) ?? null;

  const item: PacketLine[] = [
    { label: "Item", value: p.name },
    { label: "Brand", value: p.brand ?? null },
    { label: "Model", value: p.model ?? null },
    { label: "Serial number", value: serial },
  ];
  const lines: PacketLine[] = [];
  const gaps: PacketGap[] = [];
  const steps: string[] = [];
  let official: ClaimPacket["official"];

  if (curse) {
    lines.push(
      { label: "Recall", value: `CPSC #${curse.recallNumber}` },
      { label: "Notice", value: curse.title },
      { label: "Hazard", value: curse.hazard },
      { label: "Remedy", value: curse.remedy ?? null },
      { label: "Recall date", value: curse.recallDate ? formatDate(curse.recallDate) : null },
      ...item,
    );
    if (ward) lines.push({ label: "Bought or covered from", value: formatDate(ward.startsAt) });
    if (!p.model) gaps.push({ key: "model", label: "The model number, so the manufacturer can confirm it is affected", fix: "edit" });
    if (!evidence.length) gaps.push({ key: "receipt", label: "A receipt or photo of the label helps prove which unit you own", fix: "evidence" });
    steps.push(
      "Stop using it now.",
      curse.remedy ?? "Follow the manufacturer's recall instructions.",
      curse.url ? "Use the official notice for the right contact details, not a search result." : "Contact the manufacturer through its official website.",
      "Send this packet. Write down any case number and mark the claim filed here.",
      "When the remedy arrives, record what came back and lift the curse.",
    );
    if (curse.url) official = { label: "Official recall notice (cpsc.gov)", url: curse.url };
  } else if (ward) {
    const st = wardStatus(ward, now);
    lines.push(
      ...item,
      { label: "Coverage", value: ward.provider ?? null },
      { label: "Covered from", value: formatDate(ward.startsAt) },
      { label: "Covered until", value: `${formatDate(ward.expiresAt)} (${st.label.toLowerCase()})` },
      { label: "Price paid", value: money(ward.purchasePriceMinor, ward.currency) },
    );
    if (!evidence.length) gaps.push({ key: "receipt", label: "The receipt, which proves the purchase date", fix: "evidence" });
    if (!serial) gaps.push({ key: "serial", label: "The serial number, usually on the label or in the settings", fix: "edit" });
    if (!p.model) gaps.push({ key: "model", label: "The model", fix: "edit" });
    if (ward.purchasePriceMinor === undefined) gaps.push({ key: "price", label: "The price you paid, in case they refund it", fix: "edit" });
    const ended = st.state === "expired";
    steps.push(
      ended
        ? `The coverage ended on ${formatDate(ward.expiresAt)}, so ${ward.provider ?? "the provider"} may refuse. Ask anyway if the fault started before then.`
        : `Contact ${ward.provider ?? "the provider"} before ${formatDate(ward.expiresAt)}.`,
      "Describe the fault in one or two sentences: what happens, and since when.",
      "Send this packet with the receipt. Write down the case number and mark the claim filed here.",
      "When it is repaired, replaced or refunded, record what came back.",
    );
  } else {
    // Licenses and relics have no claim to make unless something is cursed.
    return null;
  }

  const kind = curse ? "recall" : "warranty";
  const title = curse ? `Recall remedy for ${p.name}` : `Warranty claim for ${p.name}`;
  const text = [
    title.toUpperCase(),
    `Prepared ${formatDate(now)} by Possession`,
    "",
    ...lines.map((l) => `${l.label}: ${l.value ?? "MISSING"}`),
    "",
    evidence.length ? "Attached evidence:" : "Attached evidence: none yet",
    ...evidence.map((e) => `- ${e.title} (${e.fileName})`),
    "",
    "Steps:",
    ...steps.map((x, i) => `${i + 1}. ${x}`),
    ...(official ? ["", `${official.label}: ${official.url}`] : []),
  ].join("\n");

  return { kind, title, name: p.name, lines, evidence, gaps, steps, official, text };
}

/** Whether a possession can carry a claim: a ward, or anything under an active recall. */
export const claimable = (s: HouseSnapshot, p: Possession) => p.kind === "ward" || s.curses.some((c) => c.possessionId === p.id && c.status === "active");
