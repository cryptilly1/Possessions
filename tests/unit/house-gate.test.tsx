// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const house = vi.hoisted(() => ({ ctx: { status: "error", error: "Not signed in.", reload: vi.fn() } as Record<string, unknown> }));
const mode = vi.hoisted(() => ({ local: true }));

vi.mock("@/lib/repo/house-provider", () => ({ useHouseContext: () => house.ctx }));
vi.mock("@/lib/mode", () => ({
  get isLocalMode() {
    return mode.local;
  },
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/house" }));

import { HouseGate } from "@/components/chrome/house-gate";
import { SIGN_IN_RETRY_MS, shouldRedirectToSignIn, signInUrl } from "@/lib/auth/guard";

describe("signInUrl", () => {
  it("keeps where the visitor was going", () => {
    expect(signInUrl("/house")).toBe("/login?next=%2Fhouse");
    expect(signInUrl("/hexes", "?x=1")).toBe("/login?next=%2Fhexes%3Fx%3D1");
  });
  it("never carries the sign-in page or an outside address", () => {
    expect(signInUrl("/login")).toBe("/login");
    expect(signInUrl("//evil.com")).toBe("/login");
  });
});

describe("shouldRedirectToSignIn", () => {
  it("redirects the first time, and again after the window", () => {
    expect(shouldRedirectToSignIn(null, 1000)).toBe(true);
    expect(shouldRedirectToSignIn(1000, 1000 + SIGN_IN_RETRY_MS + 1)).toBe(true);
  });
  it("does not redirect again straight away, so the two pages cannot bounce forever", () => {
    expect(shouldRedirectToSignIn(1000, 1000 + 500)).toBe(false);
  });
  it("treats a garbled stored value as never redirected", () => {
    expect(shouldRedirectToSignIn(Number.NaN, 1000)).toBe(true);
  });
});

describe("HouseGate when signed out", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    mode.local = true;
    house.ctx = { status: "error", error: "Not signed in.", reload: vi.fn() };
  });
  afterEach(cleanup);

  it("sends the visitor to sign in instead of showing a dead end", () => {
    const redirect = vi.fn();
    render(<HouseGate redirect={redirect}>inside</HouseGate>);
    expect(redirect).toHaveBeenCalledWith("/login?next=%2Fhouse");
    expect(screen.queryByText("The House would not open")).toBeNull();
    expect(screen.queryByText("inside")).toBeNull();
  });

  it("shows the screen with a Sign in link if it was just sent there already", async () => {
    window.sessionStorage.setItem("possession.signin.redirect", String(Date.now()));
    const redirect = vi.fn();
    render(<HouseGate redirect={redirect}>inside</HouseGate>);
    expect(redirect).not.toHaveBeenCalled();
    expect(await screen.findByText("The House would not open")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login?next=%2Fhouse");
  });

  it("does not redirect for other errors", () => {
    house.ctx = { status: "error", error: "Database is down.", reload: vi.fn() };
    const redirect = vi.fn();
    render(<HouseGate redirect={redirect}>inside</HouseGate>);
    expect(redirect).not.toHaveBeenCalled();
    expect(screen.getByText("Database is down.")).toBeTruthy();
  });

  it("does not redirect in the demo, where there are no accounts", () => {
    mode.local = false;
    const redirect = vi.fn();
    render(<HouseGate redirect={redirect}>inside</HouseGate>);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("shows the page once the House is ready, and clears the loop guard", () => {
    window.sessionStorage.setItem("possession.signin.redirect", String(Date.now()));
    house.ctx = { status: "ready", error: null, reload: vi.fn() };
    render(<HouseGate redirect={vi.fn()}>inside</HouseGate>);
    expect(screen.getByText("inside")).toBeTruthy();
    expect(window.sessionStorage.getItem("possession.signin.redirect")).toBeNull();
  });
});
