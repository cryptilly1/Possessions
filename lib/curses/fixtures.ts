import type { CpscRecall } from "./cpsc";

/**
 * A real CPSC recall (24122), trimmed. Used when the live API is unreachable so the demo curse
 * never fails on stage, and as the test fixture for the matcher.
 */
export const TOSHIBA_RECALL: CpscRecall = {
  RecallID: 9857,
  RecallNumber: "24122",
  RecallDate: "2024-02-21T00:00:00",
  Title: "Dynabook Americas Recalls 15.5 Million Toshiba Laptop AC Adapters Due to Burn and Fire Hazards",
  Description:
    "This recall involves AC adapters sold with Toshiba brand personal laptop computers as well as sold separately. Models include G71C0009S110, G71C0009S210 and PA1750-04 with date codes between April 2008 and December 2012.",
  URL: "https://www.cpsc.gov/Recalls/2024/Dynabook-Americas-Recalls-15-5-Million-Toshiba-Laptop-AC-Adapters-Due-to-Burn-and-Fire-Hazards",
  Products: [{ Name: "Toshiba Laptop AC Adapters", Model: "", Description: "" }],
  Hazards: [{ Name: "The laptop AC adapters can overheat and spark, posing burn and fire hazards." }],
  Remedies: [
    {
      Name: "Consumers should immediately stop using the recalled AC adapters and contact Dynabook Americas for a free replacement AC adapter.",
    },
  ],
};

export const FIXTURE_RECALLS: CpscRecall[] = [TOSHIBA_RECALL];
