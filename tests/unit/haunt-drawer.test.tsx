// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HauntDrawer } from "@/components/haunts/haunt-drawer";
import type { Haunt } from "@/lib/domain/types";

afterEach(cleanup);

const seance: Haunt = {
  id: "haunt_1",
  houseId: "h1",
  source: "seance",
  title: "Exafunction: A single receipt, possibly a first payment",
  vendor: "Exafunction",
  amountMinor: 2000,
  currency: "USD",
  cycle: "monthly",
  suggestedKind: "feeder",
  detectedAt: "2026-12-01T10:00:00.000Z",
  status: "pending",
  sourceRef: "Séance (me@example.com)",
  notes: ["1 message found", "Receipt numbers: 2302-0566", "Dates in the mail: 2026-12-01"],
};

function open(haunt: Haunt) {
  const handlers = { onWelcome: vi.fn(), onBanish: vi.fn(), onClose: vi.fn() };
  render(<HauntDrawer haunt={haunt} currency="USD" {...handlers} />);
  return handlers;
}

describe("the haunt drawer", () => {
  it("shows the facts of a Séance haunt before anything is decided", () => {
    open(seance);
    const drawer = screen.getByTestId("haunt-drawer");
    expect(within(drawer).getByText("Exafunction")).toBeInTheDocument();
    expect(within(drawer).getByText("Séance")).toBeInTheDocument();
    expect(within(drawer).getByText("$20.00 · monthly")).toBeInTheDocument();
    expect(within(drawer).getByText("Séance (me@example.com)")).toBeInTheDocument();
    expect(within(drawer).getByText("Receipt numbers: 2302-0566")).toBeInTheDocument();
    expect(within(drawer).getByText("Dates in the mail: 2026-12-01")).toBeInTheDocument();
    expect(screen.getByTestId("haunt-status")).toHaveTextContent("Only the facts listed here were kept");
  });

  it("says when no amount was found, and shows no facts list when there are none", () => {
    open({ ...seance, amountMinor: undefined, cycle: undefined, notes: undefined });
    expect(screen.getByTestId("haunt-drawer")).toHaveTextContent("Not known");
    expect(screen.queryByText("Facts kept for this review")).toBeNull();
  });

  it("explains a browser haunt in its own words", () => {
    open({ ...seance, source: "extension", sourceRef: "https://www.canva.com", notes: undefined });
    expect(screen.getByTestId("haunt-status")).toHaveTextContent("Seen on a checkout page");
    expect(screen.getByText("https://www.canva.com")).toBeInTheDocument();
  });

  it("welcomes or banishes from the drawer, and sends each to its own handler", () => {
    const h = open(seance);
    fireEvent.click(screen.getByTestId("haunt-drawer-welcome"));
    expect(h.onWelcome).toHaveBeenCalledTimes(1);
    expect(h.onBanish).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("haunt-drawer-banish"));
    expect(h.onBanish).toHaveBeenCalledTimes(1);
  });
});
