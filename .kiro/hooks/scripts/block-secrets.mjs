#!/usr/bin/env node
/**
 * Kiro PreToolUse hook: stop the agent from writing something that looks like a live secret into the repo.
 *
 * Kiro passes the tool call as JSON on stdin. We scan the whole payload, so this does not depend on the
 * exact field names. Exit 2 blocks the tool call and shows stderr to the agent. Exit 0 allows it.
 *
 * `.env.local` and `.env` are the one legitimate home for secrets and are gitignored, so writes to them pass.
 * Test files may contain fake keys built at runtime, so detection looks for the real shapes only.
 */
import { readFileSync } from "node:fs";

const SHAPES = [
  ["Groq API key", /gsk_[A-Za-z0-9]{24,}/],
  ["OpenRouter API key", /sk-or-v1-[A-Za-z0-9]{24,}/],
  ["Google OAuth client secret", /GOCSPX-[A-Za-z0-9_-]{16,}/],
  ["Google API key", /AIza[0-9A-Za-z_-]{35}/],
  ["Supabase secret key", /sb_secret_[A-Za-z0-9_-]{16,}/],
  ["JSON Web Token (Supabase anon or service key)", /eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/],
  ["private key block", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["GitHub token", /gh[pousr]_[A-Za-z0-9]{30,}/],
];

let payload = "";
try {
  payload = readFileSync(0, "utf8");
} catch {
  process.exit(0); // nothing on stdin: nothing to check
}

/** Every string value under a key that names a file, however deeply the payload nests it. */
function targetPaths(value, found = []) {
  if (Array.isArray(value)) value.forEach((v) => targetPaths(v, found));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (typeof v === "string" && /^(path|file|filepath|filename|targetfile|target_file|file_path)$/i.test(k)) found.push(v);
      else targetPaths(v, found);
    }
  }
  return found;
}

// The gitignored env files are where secrets are meant to live. We allow the write only when EVERY file the
// call targets is one of them. Merely mentioning ".env.local" in some other file's text does not count.
let paths = [];
try {
  paths = targetPaths(JSON.parse(payload));
} catch {
  // not JSON: no targets known, so nothing is exempt
}
const isEnvFile = (p) => /(^|\/)\.env(\.local)?$/.test(p);
if (paths.length > 0 && paths.every(isEnvFile)) process.exit(0);

const hit = SHAPES.find(([, re]) => re.test(payload));
if (hit) {
  console.error(
    `Blocked: this change contains what looks like a ${hit[0]}. ` +
      `Secrets belong in .env.local (gitignored), never in source, tests, docs or .env.example. ` +
      `Use a placeholder such as <your key> instead.`,
  );
  process.exit(2);
}
process.exit(0);
