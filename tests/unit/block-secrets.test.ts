import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const script = path.resolve(__dirname, "../../.kiro/hooks/scripts/block-secrets.mjs");
const run = (payload: unknown) => spawnSync(process.execPath, [script], { input: typeof payload === "string" ? payload : JSON.stringify(payload), encoding: "utf8" });

// Fake secrets are assembled at runtime so this file never contains a real-looking key itself.
const fake = {
  groq: "gsk_" + "a1B2c3D4".repeat(4),
  openrouter: "sk-or-v1-" + "ab12cd34".repeat(4),
  google: "GOCSPX-" + "Ab1Cd2Ef3Gh4Ij5K",
  jwt: ["eyJ" + "a".repeat(30), "eyJ" + "b".repeat(30), "c".repeat(30)].join("."),
  pem: "-----BEGIN " + "PRIVATE KEY-----",
  github: "ghp_" + "x".repeat(36),
};

describe("block-secrets hook", () => {
  it.each(Object.entries(fake))("blocks a %s written to source", (_name, secret) => {
    const r = run({ tool_name: "fs_write", tool_input: { path: "/repo/lib/config.ts", text: `const k = "${secret}";` } });
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/Blocked: .*looks like/);
    expect(r.stderr).not.toContain(secret); // never echo the secret back
  });

  it("allows ordinary code, docs and placeholders", () => {
    expect(run({ tool_input: { path: "/repo/lib/x.ts", text: "export const x = 1;" } }).status).toBe(0);
    expect(run({ tool_input: { path: "/repo/.env.example", text: "GROQ_API_KEY=" } }).status).toBe(0);
    expect(run({ tool_input: { path: "/repo/README.md", text: "Set GROQ_API_KEY to <your key>." } }).status).toBe(0);
    expect(run("not even json").status).toBe(0);
    expect(run("").status).toBe(0);
  });

  it("still blocks a secret pasted into .env.example", () => {
    const r = run({ tool_input: { path: "/repo/.env.example", text: `GROQ_API_KEY=${fake.groq}` } });
    expect(r.status).toBe(2);
  });

  it("does not let a source file escape by merely mentioning .env.local", () => {
    const sneaky = run({ tool_input: { path: "/repo/lib/config.ts", text: `// loaded from ".env.local"\nconst k = "${fake.groq}";` } });
    expect(sneaky.status).toBe(2);
    const mixed = run({ tool_input: { edits: [{ path: "/repo/.env.local", text: "x" }, { path: "/repo/lib/a.ts", text: fake.groq }] } });
    expect(mixed.status).toBe(2); // one safe target does not excuse another
  });

  it("allows .env, and nested payloads that only target env files", () => {
    expect(run({ tool_input: { path: "/repo/.env", text: fake.groq } }).status).toBe(0);
    expect(run({ tool_input: { edits: [{ file: "/repo/.env.local", text: fake.groq }] } }).status).toBe(0);
  });

  it("does not exempt .env.example or lookalike names", () => {
    for (const name of ["/repo/.env.example", "/repo/.env.local.bak", "/repo/not.env", "/repo/.environment"]) {
      expect(run({ tool_input: { path: name, text: fake.groq } }).status, name).toBe(2);
    }
  });

  it("allows the gitignored .env.local, which is where secrets belong", () => {
    const r = run({ tool_input: { path: "/repo/.env.local", text: `GROQ_API_KEY=${fake.groq}` } });
    expect(r.status).toBe(0);
  });
});
