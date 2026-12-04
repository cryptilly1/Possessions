// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FindDrawer, type Standing } from "@/components/seance/find-drawer";
import type { SeanceCandidate } from "@/lib/seance/classify";

afterEach(cleanup);

const find: SeanceCandidate = {
  key: "exafunction|USD|",
  vendor: "Exafunction",
  signals: ["receipt"],
  count: 1,
  lastSeen: "2026-12-01T10:00:00.000Z",
  subject: "Fwd: Your receipt from Exafunction, Inc. #2302-0566",
  confidence: "medium",
  reason: "A single receipt, possibly a first payment. Check whether this is a subscription",
  orderRefs: ["2302-0566"],
  dates: ["2026-12-01"],
  mailboxes: ["me@example.com"],
};

function open(standing: Standing, extra: Partial<{ included: boolean; forced: boolean }> = {}) {
  const handlers = { onInclude: vi.fn(), onAddAnyway: vi.fn(), onClose: vi.fn() };
  render(<FindDrawer find={find} standing={standing} included={extra.included ?? false} forced={extra.forced ?? false} currency="USD" {...handlers} />);
  return handlers;
}

describe("the find drawer", () => {
  it("shows what the mail said, and that it is not in the House yet", () => {
    open({ kind: "free" });
    const drawer = screen.getByTestId("find-drawer");
    expect(within(drawer).getByText("Exafunction")).toBeInTheDocument();
    expect(screen.getByTestId("find-status")).toHaveTextContent("Not in the House yet");
    expect(within(drawer).getByText("2302-0566")).toBeInTheDocument(); // receipt number
    expect(within(drawer).getAllByText("2026-12-01").length).toBeGreaterThan(0); // the date, under Dates and Latest mail
    expect(within(drawer).getByText("me@example.com")).toBeInTheDocument();
    expect(within(drawer).getByText("Not in the mail")).toBeInTheDocument(); // no price
    expect(within(drawer).getByText(/Shown as plain text/)).toBeInTheDocument();
  });

  it("says which record makes a plan the House already holds, and offers to add it anyway", () => {
    const h = open({ kind: "owned", by: "a receipt number on file" });
    expect(screen.getByTestId("find-status")).toHaveTextContent("matched by a receipt number on file");
    expect(screen.queryByTestId("find-include")).toBeNull(); // not a normal include: a deliberate override
    fireEvent.click(screen.getByRole("button", { name: "Add anyway as a separate plan" }));
    expect(h.onAddAnyway).toHaveBeenCalledTimes(1);
    expect(h.onInclude).not.toHaveBeenCalled();
  });

  it("once added anyway, it can be included or left out like any other find", () => {
    const h = open({ kind: "owned", by: "the same price and cycle" }, { forced: true, included: true });
    expect(screen.getByTestId("find-status")).toHaveTextContent("You chose to add it anyway");
    fireEvent.click(screen.getByTestId("find-include"));
    expect(h.onInclude).toHaveBeenCalledWith(false);
  });

  it("explains a price-less find as possible, naming the plan the House holds", () => {
    open({ kind: "possible", held: [{ name: "Netflix", amountMinor: 1299, currency: "USD", cycle: "monthly" }] });
    expect(screen.getByTestId("find-status")).toHaveTextContent("The House holds Netflix at $12.99 monthly");
    expect(screen.getByTestId("find-status")).toHaveTextContent("cannot be told apart");
    expect(screen.getByTestId("find-include")).toHaveTextContent("Include in Haunts");
  });

  it("a plan already waiting in Haunts is not offered again, and links there", () => {
    open({ kind: "queued" });
    expect(screen.getByTestId("find-status")).toHaveTextContent("already waiting in Haunts");
    expect(screen.getByRole("link", { name: "Open haunts" })).toHaveAttribute("href", "/haunts");
    expect(screen.queryByTestId("find-include")).toBeNull();
  });

  it("including and leaving out is the user's choice", () => {
    const h = open({ kind: "free" }, { included: false });
    fireEvent.click(screen.getByTestId("find-include"));
    expect(h.onInclude).toHaveBeenCalledWith(true);
  });
});
