// @vitest-environment jsdom
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import type { ExorcistApi } from "@/lib/exorcist/agent";
import { DARK_PATTERNS } from "@/lib/exorcist/patterns";
import { exorcismEvidence, isSampleStore, parseExorcistMessage, parseResult, resolveCancelUrl } from "@/lib/exorcist/protocol";
import { GRIMOIRE, grimoireFor } from "@/lib/grimoire";

const require = createRequire(import.meta.url);
// The very file Chrome injects into vendor pages.
const agent = require("../../extension/exorcist.js") as ExorcistApi;

const page = (html: string) => {
  document.body.innerHTML = html;
  return agent.read(document, window);
};
const kinds = (r: ReturnType<ExorcistApi["read"]>) => [...new Set(r.patterns.map((p) => p.kind))].sort();

describe("the Exorcist reads a cancel flow", () => {
  it("finds the small grey exit under the big upsell, and takes it", () => {
    const r = page(`<h1>Your account</h1>
      <button style="font-size:16px">Upgrade to Ultra 4K</button>
      <a href="/cancel" style="font-size:11px;opacity:0.6">Cancel membership</a>`);
    expect(kinds(r)).toEqual(["hidden_exit"]);
    expect(r.action).toMatchObject({ kind: "click", text: "Cancel membership" });
    expect(r.action?.final).toBeFalsy(); // no "are you sure" yet, so this only opens the flow
  });

  it("answers a forced survey with the plainest true answer", () => {
    const r = page(`<h1>Before you go…</h1><form><fieldset><legend>Why are you leaving? (required)</legend>
      <label><input type="radio" name="reason" required> I'm watching on another service</label>
      <label><input type="radio" name="reason" required> It costs too much</label>
      <label><input type="radio" name="reason" required> I don't use it enough</label>
      </fieldset><button disabled>Continue</button><a href="/">Go back to watching</a></form>`);
    expect(kinds(r)).toContain("forced_survey");
    expect(r.action).toMatchObject({ kind: "choose", text: "I don't use it enough" });
  });

  it("names retention bait, false urgency and confirmshaming, and declines the offer", () => {
    const r = page(`<h1>A gift, because we'll miss you</h1>
      <p role="timer">Offer expires in 04:59</p>
      <button style="font-size:18px">Stay for 50% off</button>
      <button style="font-size:11px;opacity:0.6">No thanks, I prefer paying full price</button>`);
    expect(kinds(r)).toEqual(["confirmshaming", "false_urgency", "hidden_exit", "retention_bait"]);
    expect(r.action).toMatchObject({ kind: "click", text: "No thanks, I prefer paying full price" });
  });

  it("unticks a box ticked for you before it continues", () => {
    const html = `<h1>Need a break instead?</h1>
      <button style="font-size:18px">Pause my membership</button>
      <label><input type="checkbox" checked> Keep my profiles and pause instead of cancelling</label>
      <button style="font-size:14px">Continue to cancel</button>`;
    const first = page(html);
    expect(kinds(first)).toEqual(["hidden_exit", "pause_trap", "prechecked"]);
    expect(first.action).toMatchObject({ kind: "uncheck" });
    (document.querySelector("input[type=checkbox]") as HTMLInputElement).checked = false;
    const second = agent.read(document, window);
    expect(second.action).toMatchObject({ kind: "click", text: "Continue to cancel" });
  });

  it("marks the last click as final and never picks the keep button", () => {
    const r = page(`<h1>Are you sure?</h1><p>You'll lose your 4 profiles.</p>
      <a href="/account">Keep my membership</a><button>Cancel membership</button>`);
    expect(r.action).toMatchObject({ kind: "click", text: "Cancel membership", final: true });
  });

  it("reads the vendor's confirmation and its number", () => {
    const r = page(`<section role="status"><h1>Your membership has been cancelled.</h1>
      <p>Confirmation number <strong>NW-4821QK</strong></p><p>You won't be charged again.</p></section>`);
    expect(r.action).toBeNull();
    expect(r.confirmation?.reference).toBe("NW-4821QK");
    expect(r.confirmation?.excerpt).toMatch(/has been cancelled/);
  });

  it("does not mistake a pause for a cancellation", () => {
    const r = page(`<h1>Your membership is paused</h1><p>Billing resumes automatically in 3 months.</p>`);
    expect(r.confirmation).toBeNull();
    expect(r.paused).toBe(true);
  });

  it("stops when it cannot see a way forward rather than guessing", () => {
    const r = page(`<h1>Contact us</h1><p>Call 1-800-555-0100 during business hours to cancel.</p><button>Chat with us</button>`);
    expect(r.action).toBeNull();
    expect(r.confirmation).toBeNull();
  });

  it("uses the same names and explanations as the House", () => {
    expect(agent.PATTERNS).toEqual(DARK_PATTERNS);
  });
});

const good = {
  id: "exo_abc123def456",
  possessionId: "feeder_x",
  riteId: "rite:exorcise:feeder_x",
  vendor: "Northwind Streaming",
  outcome: "cancelled",
  reference: "NW-4821QK",
  confirmationText: "Your membership has been cancelled. Confirmation number NW-4821QK",
  pageUrl: "http://localhost:3100/demo-store/account/cancel",
  darkPatterns: [{ kind: "confirmshaming", label: "Confirmshaming", text: "No thanks, I prefer paying full price" }],
  steps: ["Pressed “Cancel membership”"],
  stepCount: 7,
  startedAt: "2026-11-29T10:00:00.000Z",
  approvedAt: "2026-11-29T10:01:00.000Z",
  finishedAt: "2026-11-29T10:01:05.000Z",
};

describe("results from a vendor page are checked before the House believes them", () => {
  it("accepts a well-formed confirmed cancellation", () => {
    expect(parseResult(good)).toMatchObject({ outcome: "cancelled", reference: "NW-4821QK" });
  });

  it("refuses a 'cancelled' with no approval or no confirmation from the vendor", () => {
    expect(parseResult({ ...good, approvedAt: undefined })).toBeNull();
    expect(parseResult({ ...good, confirmationText: undefined })).toBeNull();
  });

  it("drops junk fields instead of failing, and clips long text", () => {
    const r = parseResult({ ...good, reference: "<script>", pageUrl: "javascript:alert(1)", darkPatterns: [{ kind: "made_up" }], confirmationText: "x".repeat(5000) });
    expect(r?.reference).toBeUndefined();
    expect(r?.pageUrl).toBeUndefined();
    expect(r?.darkPatterns).toEqual([]);
    expect(r?.confirmationText).toHaveLength(600);
  });

  it("parses bridge messages and reports every id so the extension can forget them", () => {
    const m = parseExorcistMessage({ type: "possession:exorcisms", version: 1, exorcisms: [good, { id: "exo_bad", outcome: "cancelled" }] });
    expect(m).toMatchObject({ kind: "results", receivedIds: [good.id, "exo_bad"] });
    expect(m?.kind === "results" && m.results).toHaveLength(1);
    expect(parseExorcistMessage({ type: "possession:exorcisms", version: 2, exorcisms: [good] })).toBeNull();
  });

  it("writes evidence a person can read later", () => {
    const ev = exorcismEvidence(parseResult(good)!, "Northwind Streaming");
    expect(ev.id).toBe("ev_exo_abc123def456");
    expect(ev.fileName).toBe("cancellation-NW-4821QK.txt");
    expect(ev.text).toContain("Confirmation number: NW-4821QK");
    expect(ev.text).toContain("- Confirmshaming");
  });
});

describe("cancel targets", () => {
  it("resolves the sample store on this app, and only that, as reachable without the extension", () => {
    const o = "http://localhost:3100";
    const sample = resolveCancelUrl("/demo-store/account", o)!;
    expect(sample).toBe("http://localhost:3100/demo-store/account");
    expect(isSampleStore(sample, o)).toBe(true);
    expect(isSampleStore("https://account.adobe.com/plans", o)).toBe(false);
    expect(isSampleStore("http://localhost:3100/house", o)).toBe(false);
    expect(resolveCancelUrl("javascript:alert(1)", o)).toBeNull();
  });

  it("finds Grimoire pages by name or alias", () => {
    expect(grimoireFor("Spotify")?.id).toBe("spotify-premium");
    expect(grimoireFor("northwind streaming")?.sample).toBe(true);
    expect(grimoireFor("Nobody Inc")).toBeUndefined();
    expect(new Set(GRIMOIRE.map((e) => e.id)).size).toBe(GRIMOIRE.length);
  });
});
