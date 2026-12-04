/* Possession haunt detector: service worker.
 *
 * Holds a small queue of detected checkouts and hands it to your House when the House is open.
 * It only ever talks to the one address you connect it to. There is no server of ours in between. */
importScripts("detect.js", "guardian.js");

const BRIDGE_ID = "possession-bridge";
const DETECT_ID = "possession-detect";
const MAX_PENDING = 50;
const MAX_HISTORY = 50;
const getHistory = async () => (await chrome.storage.local.get({ hauntHistory: [] })).hauntHistory;
async function addHistory(candidate) {
  const h = await getHistory();
  const entry = { ...candidate, caughtAt: new Date().toISOString() };
  await chrome.storage.local.set({ hauntHistory: [entry, ...h.filter(x => x.id !== candidate.id)].slice(0, MAX_HISTORY) });
}

/**
 * The official Houses. The bridge is declared for these in the manifest, so it runs there from the moment
 * the extension is installed: the House can see it is installed, and the first one you open connects itself.
 * Anyone running their own copy elsewhere still connects by address.
 */
const BUILT_IN_HOUSES = ["https://possession-five.vercel.app", "http://localhost:3000"];
const ALL_SITES = ["http://*/*", "https://*/*"];

const normalizeOrigin = (input) => {
  try {
    const u = new URL(String(input));
    return u.protocol === "http:" || u.protocol === "https:" ? u.origin : null;
  } catch {
    return null;
  }
};

const settings = async () => chrome.storage.local.get({ appOrigin: "", autoDetect: false });
const getPending = async () => (await chrome.storage.local.get({ pending: [] })).pending;
const setPending = async (list) => {
  await chrome.storage.local.set({ pending: list });
  await chrome.action.setBadgeText({ text: list.length ? String(list.length) : "" });
  await chrome.action.setBadgeBackgroundColor({ color: "#c0392b" });
};

/** Keep only the fields the app accepts. Anything else a page might have influenced is dropped here. */
function toCandidate(c) {
  const origin = normalizeOrigin(c.origin);
  if (!origin || !c.vendor) return null;
  const out = { id: "ext_" + origin + "_" + new Date().toISOString().slice(0, 10), vendor: String(c.vendor).slice(0, 80), origin };
  if (Number.isInteger(c.amountMinor) && c.amountMinor > 0) out.amountMinor = c.amountMinor;
  if (typeof c.currency === "string" && /^[A-Z]{3}$/.test(c.currency)) out.currency = c.currency;
  if (["weekly", "monthly", "quarterly", "yearly"].includes(c.cycle)) out.cycle = c.cycle;
  return out;
}

async function enqueue(raw) {
  const candidate = toCandidate(raw);
  if (!candidate) return { queued: false, reason: "invalid" };
  const list = await getPending();
  if (list.some((x) => x.id === candidate.id)) return { queued: false, reason: "duplicate" };
  await setPending([...list, candidate].slice(-MAX_PENDING));
  await addHistory(candidate);
  return { queued: true, candidate };
}

/* ------------------------------------------------------------------ the Ward at the door */
let grimoire = null;
async function loadGrimoire() {
  if (grimoire) return grimoire;
  try {
    grimoire = (await (await fetch(chrome.runtime.getURL("grimoire.json"))).json()).vendors || [];
  } catch {
    grimoire = [];
  }
  return grimoire;
}
async function assessCheckout(candidate, excerpt) {
  const entry = self.PossessionGuardian.lookup(await loadGrimoire(), candidate.vendor, candidate.origin);
  return self.PossessionGuardian.assess(candidate, String(excerpt || "").slice(0, 4000), entry);
}

const MAX_PROTECTIONS = 10;
const getProtections = async () => (await chrome.storage.local.get({ protections: [] })).protections;
const setProtections = async (list) => chrome.storage.local.set({ protections: list.slice(-MAX_PROTECTIONS) });

/** Keep only what the House accepts for "Possess with protection". */
function toProtection(p) {
  if (!p || typeof p !== "object" || typeof p.id !== "string" || !/^prot_[a-z0-9]{4,20}$/.test(p.id)) return null;
  const origin = normalizeOrigin(p.origin);
  if (!origin || !p.vendor || !(Number.isInteger(p.amountMinor) && p.amountMinor > 0)) return null;
  const out = { id: p.id, vendor: String(p.vendor).slice(0, 80), origin, amountMinor: p.amountMinor, remindAt: String(p.remindAt || "").slice(0, 40) };
  if (typeof p.currency === "string" && /^[A-Z]{3}$/.test(p.currency)) out.currency = p.currency;
  if (["weekly", "monthly", "quarterly", "yearly"].includes(p.cycle)) out.cycle = p.cycle;
  if (typeof p.trialEndsAt === "string") out.trialEndsAt = p.trialEndsAt.slice(0, 40);
  if (typeof p.cancelUrl === "string") out.cancelUrl = p.cancelUrl.slice(0, 500);
  if (Array.isArray(p.cancelSteps)) out.cancelSteps = p.cancelSteps.filter((x) => typeof x === "string").slice(0, 10).map((x) => x.slice(0, 200));
  if (Number.isInteger(p.difficulty)) out.difficulty = p.difficulty;
  return out;
}

async function safeUnregister(id) {
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [id] });
  } catch {
    // not registered
  }
}

async function registerBridge(origin) {
  await safeUnregister(BRIDGE_ID);
  // The manifest already runs the bridge on the built-in Houses; registering it again would load it twice.
  if (!origin || BUILT_IN_HOUSES.includes(origin)) return;
  await chrome.scripting.registerContentScripts([{ id: BRIDGE_ID, matches: [origin + "/*"], js: ["bridge.js"], runAt: "document_idle", persistAcrossSessions: true }]);
}

async function registerAutoDetect(on, appOrigin) {
  await safeUnregister(DETECT_ID);
  if (!on) return;
  await chrome.scripting.registerContentScripts([
    {
      id: DETECT_ID,
      matches: ["http://*/*", "https://*/*"],
      excludeMatches: appOrigin ? [appOrigin + "/*"] : [],
      js: ["detect.js", "guardian.js", "content.js"],
      runAt: "document_idle",
      persistAcrossSessions: true,
    },
  ]);
}

/** Look at the page the user is on, once, because they pressed the button. */
async function reportActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) return { ok: false, reason: "There is no page to look at." };
  const origin = normalizeOrigin(tab.url);
  if (!origin) return { ok: false, reason: "This kind of page cannot be checked." };
  const { appOrigin } = await settings();
  // Your own House is never a checkout, except the built-in sample store, which exists so you can try this.
  if (origin === appOrigin && !new URL(tab.url).pathname.startsWith("/demo-store/")) {
    return { ok: false, reason: "This is your House. Open the page you are about to pay on." };
  }

  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["detect.js"] });
  const read = async () => (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => self.PossessionDetect.collectFacts(document, location) }))[0].result;
  let facts = await read();
  // You pressed the button, so you have already said this is a subscription: it is never refused for
  // looking unusual. Only a page with no site name at all (a browser page, a file) cannot be kept.
  let found = self.PossessionDetect.detectPage(facts, { manual: true });
  // No price yet: the order summary may still be drawing (Stripe does this). Look again, twice.
  for (let i = 0; found && !found.amountMinor && i < 2; i++) {
    await new Promise((r) => setTimeout(r, 1200));
    facts = await read();
    found = self.PossessionDetect.detectPage(facts, { manual: true }) || found;
  }
  if (!found) return { ok: false, reason: "Possession could not tell which site this is." };
  const queued = await enqueue(found);
  // Show the Ward at the door on the page itself: the real cost, the first charge, how hard leaving is.
  try {
    const assessment = await assessCheckout(found, facts.excerpt);
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["guardian.js"] });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: (a) => self.PossessionGuardian.show({ assessment: a, transport: "extension" }), args: [assessment] });
  } catch {
    // The haunt is queued either way.
  }
  return { ok: true, candidate: found, duplicate: !queued.queued && queued.reason === "duplicate" };
}

/** Only the House the user connected may collect or clear the queue. */
async function fromApp(sender) {
  const { appOrigin } = await settings();
  return !!appOrigin && normalizeOrigin(sender.url) === appOrigin;
}

/* ------------------------------------------------------------------ the live Exorcist
 * The House asks for a cancel flow to be walked. The extension opens the vendor's page in a new tab and
 * injects exorcist.js there, and again after each page load in that tab. Results wait in a queue until the
 * House confirms it has them, like haunts. Jobs live in session storage, so they end when the browser closes.
 */
const MAX_EXORCISMS = 10;

function toJob(j) {
  if (!j || typeof j !== "object") return null;
  if (typeof j.id !== "string" || !/^exo_[a-z0-9]{6,24}$/.test(j.id)) return null;
  const url = (() => {
    try {
      const u = new URL(String(j.cancelUrl));
      return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
    } catch {
      return null;
    }
  })();
  if (!url || typeof j.possessionId !== "string" || typeof j.vendor !== "string") return null;
  const job = { id: j.id, possessionId: j.possessionId.slice(0, 80), vendor: j.vendor.slice(0, 80), cancelUrl: url };
  if (typeof j.riteId === "string") job.riteId = j.riteId.slice(0, 120);
  if (Number.isInteger(j.pace)) job.pace = Math.max(200, Math.min(5000, j.pace));
  return job;
}

const getJobs = async () => (await chrome.storage.session.get({ jobs: {} })).jobs;
const setJobs = async (jobs) => chrome.storage.session.set({ jobs });
const getAwaiting = async () => (await chrome.storage.session.get({ awaiting: null })).awaiting;
const setAwaiting = async (job) => {
  await chrome.storage.session.set({ awaiting: job });
  if (job) {
    await chrome.action.setBadgeText({ text: "!" });
    await chrome.action.setBadgeBackgroundColor({ color: "#e6a23c" });
  } else {
    await setPending(await getPending()); // back to the haunt count
  }
};
const getExorcisms = async () => (await chrome.storage.local.get({ exorcisms: [] })).exorcisms;
const setExorcisms = async (list) => chrome.storage.local.set({ exorcisms: list.slice(-MAX_EXORCISMS) });

async function canEnter(url) {
  const origin = normalizeOrigin(url);
  return !!origin && chrome.permissions.contains({ origins: [origin + "/*"] });
}

async function openJob(job, appTabId) {
  const tab = await chrome.tabs.create({ url: job.cancelUrl, active: true });
  const jobs = await getJobs();
  jobs[tab.id] = { job, state: null, appTabId: appTabId ?? null };
  await setJobs(jobs);
  return tab.id;
}

async function injectExorcist(tabId) {
  const jobs = await getJobs();
  const entry = jobs[tabId];
  if (!entry) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["exorcist.js"] });
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (job, state) => self.PossessionExorcist.summon({ job, state, transport: "extension" }),
      args: [entry.job, entry.state],
    });
  } catch {
    // The tab moved somewhere we were not let into. The overlay is gone; the House hears nothing until a result.
  }
}

async function deliverToHouse() {
  const { appOrigin } = await settings();
  if (!appOrigin) return;
  const tabs = await chrome.tabs.query({ url: appOrigin + "/*" });
  for (const t of tabs) chrome.tabs.sendMessage(t.id, { type: "deliver" }).catch(() => {});
}

chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (info.status !== "complete") return;
  const jobs = await getJobs();
  if (jobs[tabId] && !jobs[tabId].done) injectExorcist(tabId);
});
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const jobs = await getJobs();
  if (!jobs[tabId]) return;
  delete jobs[tabId];
  await setJobs(jobs);
});

/** Connect to a House address: remember it, put the bridge there, and keep detection off the House itself. */
async function connectHouse(origin) {
  await chrome.storage.local.set({ appOrigin: origin });
  await registerBridge(origin);
  const s = await settings();
  if (s.autoDetect) await registerAutoDetect(true, origin);
}

/* ------------------------------------------------------------------ permission grants
 * Chrome often closes the popup while it shows a permission prompt, so the popup's own code never learns the
 * answer. Before asking, the popup leaves an intent here; when Chrome reports the grant, this worker carries
 * it out. If the popup did survive, it asks for the same intent to be applied, and it only happens once.
 */
let applying = false;
async function applyIntent() {
  if (applying) return { ok: false, reason: "busy" };
  applying = true;
  try {
    const { intent } = await chrome.storage.local.get({ intent: null });
    if (!intent || Date.now() - (intent.at || 0) > 10 * 60 * 1000) {
      await chrome.storage.local.remove("intent");
      return { ok: false, reason: "Nothing to do." };
    }
    const has = (origins) => chrome.permissions.contains({ origins });
    if (intent.kind === "auto") {
      if (!(await has(ALL_SITES))) return { ok: false, reason: "Permission was not given, so automatic detection stays off." };
      await chrome.storage.local.remove("intent");
      await chrome.storage.local.set({ autoDetect: true });
      await registerAutoDetect(true, (await settings()).appOrigin);
      // Small pause: let the storage write propagate before the popup's get-state reads it.
      await new Promise(r => setTimeout(r, 80));
      return { ok: true, kind: "auto" };
    }
    if (intent.kind === "connect") {
      const origin = normalizeOrigin(intent.origin);
      if (!origin || !(await has([origin + "/*"]))) return { ok: false, reason: "Permission was not given, so nothing was connected." };
      await chrome.storage.local.remove("intent");
      await connectHouse(origin);
      return { ok: true, kind: "connect", origin };
    }
    await chrome.storage.local.remove("intent");
    return { ok: false, reason: "Nothing to do." };
  } finally {
    applying = false;
  }
}
chrome.permissions.onAdded.addListener(() => void applyIntent());
// Taking the all-sites permission back in Chrome's settings turns automatic detection off with it.
chrome.permissions.onRemoved.addListener(async () => {
  if (!(await chrome.permissions.contains({ origins: ALL_SITES })) && (await settings()).autoDetect) {
    await chrome.storage.local.set({ autoDetect: false });
    await registerAutoDetect(false);
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      switch (msg && msg.type) {
        case "get-state": {
          const s = await settings();
          if (s.autoDetect && !(await chrome.permissions.contains({ origins: ALL_SITES }))) {
            s.autoDetect = false;
            await chrome.storage.local.set({ autoDetect: false });
            await registerAutoDetect(false);
          }
          const awaiting = await getAwaiting();
          sendResponse({ ...s, pending: (await getPending()).length, awaiting: awaiting ? { vendor: awaiting.vendor, origin: normalizeOrigin(awaiting.cancelUrl) } : null });
          break;
        }
        case "get-history":
          sendResponse({ history: await getHistory() });
          break;
        case "clear-history":
          await chrome.storage.local.set({ hauntHistory: [] });
          sendResponse({ ok: true });
          break;
        case "configure-app": {
          const origin = normalizeOrigin(msg.origin);
          if (!origin) return sendResponse({ ok: false, reason: "That is not a valid address." });
          await connectHouse(origin);
          sendResponse({ ok: true, origin });
          break;
        }
        case "apply-intent":
          sendResponse(await applyIntent());
          break;
        case "bridge-hello": {
          // From the bridge, as a House page loads. A built-in House connects itself the first time it is opened.
          const origin = normalizeOrigin(sender.url);
          if (!origin || !sender.tab) return sendResponse({ connected: false });
          let { appOrigin } = await settings();
          if (!appOrigin && BUILT_IN_HOUSES.includes(origin)) {
            await connectHouse(origin);
            appOrigin = origin;
          }
          sendResponse({ connected: appOrigin === origin, connectedTo: appOrigin || null });
          break;
        }
        case "set-auto": {
          const s = await settings();
          await chrome.storage.local.set({ autoDetect: !!msg.on });
          await registerAutoDetect(!!msg.on, s.appOrigin);
          sendResponse({ ok: true });
          break;
        }
        case "report-active-tab":
          sendResponse(await reportActiveTab());
          break;
        case "candidate": {
          // From the optional all-sites content script. The reply carries what the Ward should say on that page.
          const queued = await enqueue(msg.candidate || {});
          const assessment = queued.candidate ? await assessCheckout(queued.candidate, msg.excerpt) : null;
          sendResponse({ ...queued, assessment });
          break;
        }
        case "guardian-protect": {
          if (!sender.tab) return sendResponse({ ok: false });
          const item = toProtection(msg.item);
          if (!item) return sendResponse({ ok: false, reason: "Possession could not read a clear price here, so it waits in Haunts." });
          await setProtections([...(await getProtections()).filter((x) => x.id !== item.id), item]);
          // Welcomed now, so it no longer needs reviewing as a haunt.
          await setPending((await getPending()).filter((x) => !(x.origin === item.origin && x.vendor === item.vendor)));
          const { appOrigin } = await settings();
          await deliverToHouse();
          sendResponse({ ok: true, delivered: !!appOrigin });
          break;
        }
        case "flush-protections":
          sendResponse((await fromApp(sender)) ? { protections: await getProtections() } : { protections: [] });
          break;
        case "protections-ack": {
          if (!(await fromApp(sender))) return sendResponse({ ok: false });
          const ids = new Set(Array.isArray(msg.ids) ? msg.ids : []);
          await setProtections((await getProtections()).filter((x) => !ids.has(x.id)));
          sendResponse({ ok: true });
          break;
        }
        case "clear-pending":
          await setPending([]);
          sendResponse({ ok: true });
          break;
        case "flush":
          sendResponse((await fromApp(sender)) ? { haunts: await getPending() } : { haunts: [] });
          break;
        case "ack": {
          if (!(await fromApp(sender))) return sendResponse({ ok: false });
          const ids = new Set(Array.isArray(msg.ids) ? msg.ids : []);
          await setPending((await getPending()).filter((x) => !ids.has(x.id)));
          sendResponse({ ok: true });
          break;
        }
        case "exorcise-start": {
          if (!(await fromApp(sender))) return sendResponse({ ok: false, reason: "Only your House can send the Exorcist." });
          const job = toJob(msg.job);
          if (!job) return sendResponse({ ok: false, reason: "That job was not valid." });
          if (!(await canEnter(job.cancelUrl))) {
            await setAwaiting({ ...job, appTabId: sender.tab ? sender.tab.id : null });
            return sendResponse({ ok: false, needsPermission: true, origin: normalizeOrigin(job.cancelUrl) });
          }
          await openJob(job, sender.tab ? sender.tab.id : null);
          sendResponse({ ok: true });
          break;
        }
        case "exorcise-begin": {
          // From the popup, after the person let the Exorcist into the vendor's site.
          const awaiting = await getAwaiting();
          if (!awaiting) return sendResponse({ ok: false, reason: "Nothing is waiting." });
          if (!(await canEnter(awaiting.cancelUrl))) return sendResponse({ ok: false, reason: "Permission was not given." });
          await setAwaiting(null);
          const { appTabId, ...job } = awaiting;
          await openJob(job, appTabId);
          sendResponse({ ok: true });
          break;
        }
        case "exorcise-forget":
          await setAwaiting(null);
          sendResponse({ ok: true });
          break;
        case "exorcist-state": {
          const tabId = sender.tab && sender.tab.id;
          const jobs = await getJobs();
          if (tabId == null || !jobs[tabId]) return sendResponse({ ok: false });
          jobs[tabId].state = msg.state;
          await setJobs(jobs);
          sendResponse({ ok: true });
          break;
        }
        case "exorcist-result": {
          const tabId = sender.tab && sender.tab.id;
          const jobs = await getJobs();
          const entry = tabId != null ? jobs[tabId] : null;
          // Only the tab that was given this job may report on it.
          if (!entry || !msg.result || msg.result.id !== entry.job.id) return sendResponse({ ok: false });
          const result = { ...msg.result, possessionId: entry.job.possessionId, riteId: entry.job.riteId, vendor: entry.job.vendor };
          await setExorcisms([...(await getExorcisms()).filter((x) => x.id !== result.id), result]);
          entry.done = true;
          await setJobs(jobs);
          await deliverToHouse();
          sendResponse({ ok: true });
          break;
        }
        case "exorcist-return": {
          const tabId = sender.tab && sender.tab.id;
          const jobs = await getJobs();
          const entry = tabId != null ? jobs[tabId] : null;
          const { appOrigin } = await settings();
          let target = entry && entry.appTabId != null ? await chrome.tabs.get(entry.appTabId).catch(() => null) : null;
          if (!target && appOrigin) target = (await chrome.tabs.query({ url: appOrigin + "/*" }))[0] || null;
          if (target) {
            await chrome.tabs.update(target.id, { active: true });
            await chrome.windows.update(target.windowId, { focused: true }).catch(() => {});
          }
          sendResponse({ ok: true });
          break;
        }
        case "flush-exorcisms":
          sendResponse((await fromApp(sender)) ? { exorcisms: await getExorcisms() } : { exorcisms: [] });
          break;
        case "exorcisms-ack": {
          if (!(await fromApp(sender))) return sendResponse({ ok: false });
          const ids = new Set(Array.isArray(msg.ids) ? msg.ids : []);
          await setExorcisms((await getExorcisms()).filter((x) => !ids.has(x.id)));
          sendResponse({ ok: true });
          break;
        }
        default:
          sendResponse({ ok: false });
      }
    } catch (e) {
      sendResponse({ ok: false, reason: "Something went wrong: " + (e && e.message ? e.message : "unknown") });
    }
  })();
  return true; // keep the channel open for the async response
});

chrome.runtime.onInstalled.addListener(async () => setPending(await getPending()));
chrome.runtime.onStartup.addListener(async () => setPending(await getPending()));
