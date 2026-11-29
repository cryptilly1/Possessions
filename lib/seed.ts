import type { Evidence, HouseSnapshot, Possession } from "@/lib/domain/types";
import { addDays, addMonths } from "@/lib/engine/time";

export const SEED_HOUSE_ID = "house_demo";

/**
 * The demo story spine, built relative to `now` so the numbers always read true:
 * Adobe is dormant and safe to exorcise, the MacBook ward expires in 18 days,
 * a Toshiba adapter carries a real CPSC recall, and Dropbox already lies in the Graveyard.
 * Monthly drain: 19.99 + 12.99 + 9.99 + 7.99 = 50.96.
 */
export function buildSeed(now: Date = new Date()): HouseSnapshot {
  const iso = (d: Date) => d.toISOString();
  const monthsAgo = (m: number) => addMonths(now, -m);
  const daysAgo = (d: number) => addDays(now, -d);
  const inDays = (d: number) => addDays(now, d);
  const houseId = SEED_HOUSE_ID;
  const createdAt = iso(monthsAgo(14));

  const possessions: Possession[] = [
    {
      id: "feeder_adobe",
      houseId,
      kind: "feeder",
      subtype: "software",
      name: "Adobe Creative Cloud",
      brand: "Adobe",
      status: "active",
      amountMinor: 1999,
      currency: "USD",
      cycle: "monthly",
      startedAt: iso(monthsAgo(11)),
      nextRenewalAt: iso(inDays(12)),
      lastUsedAt: iso(monthsAgo(9)),
      // Adobe runs as a desktop app, which the House cannot see. The user confirmed it sits unused,
      // which is what lets the House call it dormant rather than "can't tell".
      usageChannels: ["desktop"],
      usageAttestedAt: iso(daysAgo(20)),
      priceHistory: [{ at: iso(monthsAgo(11)), amountMinor: 1999 }],
      cancelUrl: "https://account.adobe.com/plans",
      cancelSteps: [
        "Open account.adobe.com/plans",
        "Choose Manage plan, then Cancel plan",
        "Decline the retention discount",
        "Save the confirmation email as Evidence",
      ],
      createdAt: iso(monthsAgo(11)),
      evidenceIds: ["ev_adobe_receipt"],
    },
    {
      id: "feeder_netflix",
      houseId,
      kind: "feeder",
      subtype: "streaming",
      name: "Netflix",
      brand: "Netflix",
      status: "active",
      amountMinor: 1299,
      currency: "USD",
      cycle: "monthly",
      startedAt: iso(monthsAgo(30)),
      nextRenewalAt: iso(inDays(21)),
      lastUsedAt: iso(daysAgo(1)),
      usageChannels: ["web", "mobile"],
      priceHistory: [
        { at: iso(monthsAgo(30)), amountMinor: 1099 },
        { at: iso(daysAgo(20)), amountMinor: 1299 },
      ],
      createdAt: iso(monthsAgo(30)),
      evidenceIds: [],
    },
    {
      id: "feeder_spotify",
      houseId,
      kind: "feeder",
      subtype: "streaming",
      name: "Spotify Premium",
      brand: "Spotify",
      status: "active",
      amountMinor: 999,
      currency: "USD",
      cycle: "monthly",
      startedAt: iso(monthsAgo(22)),
      nextRenewalAt: iso(inDays(5)),
      lastUsedAt: iso(daysAgo(0)),
      priceHistory: [{ at: iso(monthsAgo(22)), amountMinor: 999 }],
      createdAt: iso(monthsAgo(22)),
      evidenceIds: [],
    },
    {
      id: "feeder_calm",
      houseId,
      kind: "feeder",
      subtype: "fitness",
      name: "Calm",
      brand: "Calm",
      status: "active",
      amountMinor: 799,
      currency: "USD",
      cycle: "monthly",
      startedAt: iso(monthsAgo(6)),
      nextRenewalAt: iso(inDays(17)),
      lastUsedAt: iso(daysAgo(9)),
      priceHistory: [{ at: iso(monthsAgo(6)), amountMinor: 799 }],
      createdAt: iso(monthsAgo(6)),
      evidenceIds: [],
    },
    {
      id: "feeder_dropbox",
      houseId,
      kind: "feeder",
      subtype: "cloud",
      name: "Dropbox Plus",
      brand: "Dropbox",
      status: "defeated",
      amountMinor: 1199,
      currency: "USD",
      cycle: "monthly",
      startedAt: iso(monthsAgo(26)),
      defeatedAt: iso(daysAgo(21)),
      lastUsedAt: iso(monthsAgo(14)),
      priceHistory: [{ at: iso(monthsAgo(26)), amountMinor: 1199 }],
      recoveredMinor: 1199 * 12,
      createdAt: iso(monthsAgo(26)),
      evidenceIds: [],
    },
    {
      id: "ward_macbook",
      houseId,
      kind: "ward",
      subtype: "electronics",
      name: 'MacBook Pro 14"',
      brand: "Apple",
      model: "MacBook Pro 14-inch",
      serial: "C02ZX1ABCD12",
      status: "active",
      provider: "AppleCare+",
      startsAt: iso(addDays(monthsAgo(24), -0)),
      expiresAt: iso(inDays(18)),
      purchasePriceMinor: 199900,
      currency: "USD",
      createdAt: iso(monthsAgo(24)),
      evidenceIds: ["ev_mac_receipt", "ev_mac_warranty"],
    },
    {
      id: "ward_toshiba",
      houseId,
      kind: "ward",
      subtype: "electronics",
      name: "Toshiba Satellite laptop",
      brand: "Toshiba",
      model: "PA1750-04",
      status: "expired",
      provider: "Toshiba",
      startsAt: iso(monthsAgo(60)),
      expiresAt: iso(monthsAgo(36)),
      notes: "Original AC adapter, model PA1750-04.",
      createdAt: iso(monthsAgo(60)),
      evidenceIds: [],
    },
    {
      id: "license_passport",
      houseId,
      kind: "license",
      subtype: "passport",
      name: "Passport",
      holder: "You",
      status: "active",
      expiresAt: iso(inDays(52)),
      createdAt: iso(monthsAgo(48)),
      evidenceIds: [],
    },
    {
      id: "relic_car_insurance",
      houseId,
      kind: "relic",
      subtype: "insurance",
      name: "Car insurance policy",
      status: "active",
      expiresAt: iso(inDays(40)),
      createdAt: iso(monthsAgo(8)),
      evidenceIds: [],
    },
  ];

  const evidence: Evidence[] = [
    {
      id: "ev_adobe_receipt",
      houseId,
      title: "Adobe Creative Cloud receipt",
      fileName: "adobe-receipt.pdf",
      mime: "application/pdf",
      uploadedAt: iso(monthsAgo(11)),
      possessionId: "feeder_adobe",
      extracted: {
        vendor: "Adobe",
        productName: "Creative Cloud All Apps",
        amountMinor: 1999,
        currency: "USD",
        cycle: "monthly",
        suggestedKind: "feeder",
      },
    },
    {
      id: "ev_mac_receipt",
      houseId,
      title: "MacBook Pro purchase receipt",
      fileName: "macbook-receipt.pdf",
      mime: "application/pdf",
      uploadedAt: iso(monthsAgo(24)),
      possessionId: "ward_macbook",
      extracted: { vendor: "Apple", productName: 'MacBook Pro 14"', amountMinor: 199900, currency: "USD", suggestedKind: "ward" },
    },
    {
      id: "ev_mac_warranty",
      houseId,
      title: "AppleCare+ coverage certificate",
      fileName: "applecare.pdf",
      mime: "application/pdf",
      uploadedAt: iso(monthsAgo(24)),
      possessionId: "ward_macbook",
      extracted: { vendor: "Apple", serial: "C02ZX1ABCD12", warrantyMonths: 36, suggestedKind: "ward" },
    },
  ];

  return {
    house: {
      id: houseId,
      name: "The Hollow House",
      currency: "USD",
      createdAt,
      plan: "pro",
      settings: {
        ritualDefaults: [1, 3, 7, 14, 30],
        aiPrivacy: { enabled: true, categories: ["feeders", "wards", "licenses", "curses", "dungeon"] },
      },
      alertStates: {},
      crossing: { houseNamed: true, seanceConnected: false, extensionConnected: false, webVisitsObserved: false, firstSummon: true, ghostTourSeen: true },
    },
    possessions,
    evidence,
    rituals: [],
    curses: [
      {
        id: "curse_24122_ward_toshiba",
        houseId,
        possessionId: "ward_toshiba",
        recallNumber: "24122",
        title: "Dynabook Americas Recalls 15.5 Million Toshiba Laptop AC Adapters Due to Burn and Fire Hazards",
        hazard: "Recalled by CPSC: The laptop AC adapters can overheat and spark, posing burn and fire hazards.",
        remedy: "Consumers should immediately stop using the recalled AC adapters and contact Dynabook Americas for a free replacement AC adapter.",
        url: "https://www.cpsc.gov/Recalls/2024/Dynabook-Americas-Recalls-15-5-Million-Toshiba-Laptop-AC-Adapters-Due-to-Burn-and-Fire-Hazards",
        recallDate: "2024-02-21T00:00:00.000Z",
        matchedAt: iso(daysAgo(2)),
        status: "active",
      },
    ],
    haunts: [
      {
        id: "haunt_canva",
        houseId,
        source: "extension",
        title: "Canva Pro checkout",
        vendor: "Canva",
        amountMinor: 1299,
        currency: "USD",
        cycle: "monthly",
        suggestedKind: "feeder",
        detectedAt: iso(daysAgo(1)),
        status: "pending",
        sourceRef: "https://www.canva.com/pro/checkout",
      },
      {
        id: "haunt_grammarly",
        houseId,
        source: "seance",
        title: "Grammarly Premium renewal notice",
        vendor: "Grammarly",
        amountMinor: 14400,
        currency: "USD",
        cycle: "yearly",
        suggestedKind: "feeder",
        detectedAt: iso(daysAgo(3)),
        status: "pending",
      },
    ],
    rites: [],
    activity: [
      { id: "act_1", houseId, at: iso(daysAgo(2)), kind: "curse", text: "A curse was matched to Toshiba Satellite laptop.", possessionId: "ward_toshiba" },
      { id: "act_2", houseId, at: iso(daysAgo(20)), kind: "mutation", text: "Netflix grew from $10.99 to $12.99.", possessionId: "feeder_netflix" },
      { id: "act_3", houseId, at: iso(daysAgo(21)), kind: "exorcism", text: "Dropbox Plus was exorcised. $143.88 a year recovered.", possessionId: "feeder_dropbox" },
    ],
  };
}

/** A brand-new, empty House for a real account. */
export function emptyHouse(houseId: string, name = "My House", now: Date = new Date()): HouseSnapshot {
  const base = buildSeed(now);
  return {
    house: {
      ...base.house,
      id: houseId,
      name,
      createdAt: now.toISOString(),
      plan: "basic",
      alertStates: {},
      crossing: { houseNamed: false, seanceConnected: false, extensionConnected: false, webVisitsObserved: false, firstSummon: false, ghostTourSeen: false },
    },
    possessions: [],
    evidence: [],
    rituals: [],
    curses: [],
    haunts: [],
    rites: [],
    activity: [],
  };
}

/** Move every entity of a snapshot into another House id (used to load the demo story into a real account). */
export function rehome(s: HouseSnapshot, houseId: string): HouseSnapshot {
  const re = <T extends { houseId: string }>(xs: T[]): T[] => xs.map((x) => ({ ...x, houseId }));
  return {
    house: { ...s.house, id: houseId },
    possessions: re(s.possessions),
    evidence: re(s.evidence),
    rituals: re(s.rituals),
    curses: re(s.curses),
    haunts: re(s.haunts),
    rites: re(s.rites),
    activity: re(s.activity),
  };
}
