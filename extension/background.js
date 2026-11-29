/* Possession haunt detector: service worker.
 *
 * Holds a small queue of detected checkouts and hands it to your House when the House is open.
 * It only ever talks to the one address you connect it to. There is no server of ours in between. */
importScripts("detect.js");

const BRIDGE_ID = "possession-bridge";
const DETECT_ID = "possession-detect";
const MAX_PENDING = 50;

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
  return { queued: true, candidate };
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
  if (!origin) return;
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
      js: ["detect.js", "content.js"],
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
  const [{ result: facts }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => self.PossessionDetect.collectFacts(document, location) });
  const found = self.PossessionDetect.detectPage(facts);
  if (!found) return { ok: false, reason: "This does not look like a checkout for a subscription or free trial." };
  const queued = await enqueue(found);
  return { ok: true, candidate: found, duplicate: !queued.queued && queued.reason === "duplicate" };
}

/** Only the House the user connected may collect or clear the queue. */
async function fromApp(sender) {
  const { appOrigin } = await settings();
  return !!appOrigin && normalizeOrigin(sender.url) === appOrigin;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      switch (msg && msg.type) {
        case "get-state": {
          const s = await settings();
          sendResponse({ ...s, pending: (await getPending()).length });
          break;
        }
        case "configure-app": {
          const origin = normalizeOrigin(msg.origin);
          if (!origin) return sendResponse({ ok: false, reason: "That is not a valid address." });
          await chrome.storage.local.set({ appOrigin: origin });
          await registerBridge(origin);
          const s = await settings();
          if (s.autoDetect) await registerAutoDetect(true, origin);
          sendResponse({ ok: true, origin });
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
        case "candidate": // from the optional all-sites content script
          sendResponse(await enqueue(msg.candidate || {}));
          break;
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
