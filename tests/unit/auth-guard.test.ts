import { describe, expect, it } from "vitest";
import { authDecision, friendlyAuthError, safeNext } from "@/lib/auth/guard";

describe("authDecision", () => {
  it("judge mode never asks for a login", () => {
    for (const path of ["/house", "/login", "/api/confess"]) {
      expect(authDecision({ mode: "judge", path, hasUser: false })).toBe("continue");
    }
  });

  it("local mode sends strangers to /login and lets members through", () => {
    expect(authDecision({ mode: "local", path: "/house", hasUser: false })).toBe("to-login");
    expect(authDecision({ mode: "local", path: "/dungeon/rites", hasUser: false })).toBe("to-login");
    expect(authDecision({ mode: "local", path: "/", hasUser: false })).toBe("to-login");
    expect(authDecision({ mode: "local", path: "/house", hasUser: true })).toBe("continue");
  });

  it("local mode keeps the login and callback reachable, and bounces members off the login page", () => {
    expect(authDecision({ mode: "local", path: "/login", hasUser: false })).toBe("continue");
    expect(authDecision({ mode: "local", path: "/auth/callback", hasUser: false })).toBe("continue");
    expect(authDecision({ mode: "local", path: "/login", hasUser: true })).toBe("to-home");
  });

  it("local mode protects the paid APIs, so keys are never spent for strangers", () => {
    for (const path of ["/api/confess", "/api/evidence/extract", "/api/curses", "/api/account"]) {
      expect(authDecision({ mode: "local", path, hasUser: false })).toBe("unauthorized");
      expect(authDecision({ mode: "local", path, hasUser: true })).toBe("continue");
    }
  });

  it("does not treat lookalike paths as public", () => {
    expect(authDecision({ mode: "local", path: "/loginx", hasUser: false })).toBe("to-login");
    expect(authDecision({ mode: "local", path: "/authority", hasUser: false })).toBe("to-login");
  });
});

describe("safeNext (open redirect protection)", () => {
  it("keeps genuine in-app paths, including query and hash", () => {
    expect(safeNext("/dungeon?room=feeding#feeder_adobe")).toBe("/dungeon?room=feeding#feeder_adobe");
    expect(safeNext("/wards")).toBe("/wards");
  });

  it.each([
    "https://evil.com",
    "//evil.com",
    "/\\evil.com",
    "\\\\evil.com",
    "javascript:alert(1)",
    "evil.com",
    "/%0d%0aSet-Cookie:x=1".replace("%0d%0a", "\r\n"),
    "/login",
    "/auth/callback?next=/login",
    "",
    null,
    undefined,
  ])("rejects %j", (bad) => {
    expect(safeNext(bad as string | null | undefined)).toBe("/house");
  });

  it("uses a custom fallback", () => {
    expect(safeNext("//x", "/home")).toBe("/home");
  });
});

describe("friendlyAuthError", () => {
  it("explains common failures plainly and never shows raw codes", () => {
    expect(friendlyAuthError("Invalid login credentials")).toMatch(/do not match/);
    expect(friendlyAuthError("Email not confirmed")).toMatch(/Confirm your email/);
    expect(friendlyAuthError("User already registered")).toMatch(/already exists/);
    expect(friendlyAuthError("Password should be at least 8 characters")).toMatch(/at least 8/);
    expect(friendlyAuthError("email rate limit exceeded")).toMatch(/Too many/);
    expect(friendlyAuthError(undefined)).toBe("Something went wrong. Try again.");
    expect(friendlyAuthError("Some unusual message")).toBe("Some unusual message");
  });
});
