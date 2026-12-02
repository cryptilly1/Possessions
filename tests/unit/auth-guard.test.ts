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

describe("authDecision for a local demo visit", () => {
  const local = { mode: "local" as const, hasUser: false, demo: true };
  it("opens the app pages without an account", () => {
    expect(authDecision({ ...local, path: "/house" })).toBe("continue");
    expect(authDecision({ ...local, path: "/dungeon/rites" })).toBe("continue");
  });
  it("allows only the AI endpoints the demo uses", () => {
    for (const path of ["/api/confess", "/api/curses", "/api/evidence/extract"]) expect(authDecision({ ...local, path })).toBe("continue");
    for (const path of ["/api/account", "/api/seance/scan", "/api/seance/google/start", "/api/confess/x"]) expect(authDecision({ ...local, path })).toBe("unauthorized");
  });
  it("still shows the login page, and changes nothing in judge mode", () => {
    expect(authDecision({ ...local, path: "/login" })).toBe("continue");
    expect(authDecision({ mode: "judge", path: "/api/account", hasUser: false, demo: true })).toBe("continue");
  });
  it("without the demo flag, local pages still need a session", () => {
    expect(authDecision({ mode: "local", path: "/house", hasUser: false })).toBe("to-login");
  });
});

describe("authDecision with the demo as the default door", () => {
  const base = { mode: "local" as const, defaultDemo: true };
  it("puts a visitor without an account into the demo, on pages only", () => {
    expect(authDecision({ ...base, path: "/house", hasUser: false })).toBe("start-demo");
    expect(authDecision({ ...base, path: "/api/account", hasUser: false })).toBe("unauthorized");
    expect(authDecision({ ...base, path: "/login", hasUser: false })).toBe("continue");
    expect(authDecision({ ...base, path: "/auth/callback", hasUser: false })).toBe("continue");
  });
  it("leaves signed-in people and existing demo visits alone", () => {
    expect(authDecision({ ...base, path: "/house", hasUser: true })).toBe("continue");
    expect(authDecision({ ...base, path: "/house", hasUser: false, demo: true })).toBe("continue");
  });
  it("does nothing in judge mode or when the default is off", () => {
    expect(authDecision({ mode: "judge", path: "/house", hasUser: false, defaultDemo: true })).toBe("continue");
    expect(authDecision({ mode: "local", path: "/house", hasUser: false, defaultDemo: false })).toBe("to-login");
  });
  it("lets the demo use voice, but not accounts or mail", () => {
    expect(authDecision({ mode: "local", path: "/api/transcribe", hasUser: false, demo: true })).toBe("continue");
    expect(authDecision({ mode: "local", path: "/api/seance/scan", hasUser: false, demo: true })).toBe("unauthorized");
  });
});

describe("authDecision: files from /public are never page visits", () => {
  const local = { mode: "local" as const, hasUser: false };
  it("does not start a demo for a sound, a model or the extension zip", () => {
    for (const path of ["/sounds/wind.mp3", "/models/raven.glb", "/possession-extension.zip"]) {
      expect(authDecision({ ...local, path, defaultDemo: true })).toBe("continue");
    }
  });
  it("does not send them to sign in either", () => {
    expect(authDecision({ ...local, path: "/sounds/door.mp3" })).toBe("continue");
  });
  it("still guards the API, even for paths that look like files", () => {
    expect(authDecision({ ...local, path: "/api/export.json" })).toBe("unauthorized");
  });
  it("still starts the demo for real pages", () => {
    expect(authDecision({ ...local, path: "/graveyard", defaultDemo: true })).toBe("start-demo");
  });
});
