import { exorcistJob, parseResult, type ExorcismResult, type ExorcistJob } from "./protocol";

/**
 * Without the extension, the Exorcist can only walk the sample store, which lives on this same origin.
 * The House tab and the store tab share browser storage, so the job and its result travel through it,
 * and a BroadcastChannel nudges the House to look. Nothing here leaves the browser.
 */

const JOB_KEY = "possession:exorcist-job";
const STATE_KEY = "possession:exorcist-state";
const INBOX_KEY = "possession:exorcist-inbox";
export const EXORCIST_CHANNEL = "possession-exorcist";
const JOB_TTL_MS = 30 * 60_000;

const read = (key: string): unknown => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked: the walk still shows on screen, the House just won't hear about it.
  }
};
const ping = (message: Record<string, unknown>) => {
  try {
    const ch = new BroadcastChannel(EXORCIST_CHANNEL);
    ch.postMessage(message);
    ch.close();
  } catch {
    // Old browser: the House also drains the inbox when it regains focus.
  }
};

export function sendPageJob(job: ExorcistJob) {
  write(STATE_KEY, null);
  write(JOB_KEY, job);
}

/** The job this store tab should run, if one is waiting and still fresh. */
export function currentPageJob(now = Date.now()): ExorcistJob | null {
  const j = exorcistJob.safeParse(read(JOB_KEY));
  if (!j.success || j.data.via !== "page") return null;
  const age = now - new Date(j.data.createdAt).getTime();
  if (!(age >= 0 && age < JOB_TTL_MS)) return null;
  return j.data;
}

export const loadPageState = (): unknown => read(STATE_KEY);
export const savePageState = (state: unknown) => write(STATE_KEY, state);

/** The store tab finished: leave the result for the House, and close the job so it never runs twice. */
export function postPageResult(result: unknown) {
  const inbox = Array.isArray(read(INBOX_KEY)) ? (read(INBOX_KEY) as unknown[]) : [];
  write(INBOX_KEY, [...inbox, result].slice(-10));
  write(JOB_KEY, null);
  write(STATE_KEY, null);
  ping({ type: "result" });
}

export function askHouseToComeForward() {
  ping({ type: "home" });
}

/* Pre-purchase protection from the sample checkout uses the same path. */
const PROTECT_KEY = "possession:protect-inbox";

export function postPageProtection(item: unknown) {
  const inbox = Array.isArray(read(PROTECT_KEY)) ? (read(PROTECT_KEY) as unknown[]) : [];
  write(PROTECT_KEY, [...inbox, item].slice(-10));
  ping({ type: "protection" });
}

export function drainPageProtections(): unknown[] {
  const inbox = read(PROTECT_KEY);
  write(PROTECT_KEY, null);
  return Array.isArray(inbox) ? inbox : [];
}

/** Results waiting for the House. They are removed as they are read. */
export function drainPageResults(): ExorcismResult[] {
  const inbox = read(INBOX_KEY);
  write(INBOX_KEY, null);
  if (!Array.isArray(inbox)) return [];
  return inbox.map(parseResult).filter((r): r is ExorcismResult => !!r);
}
