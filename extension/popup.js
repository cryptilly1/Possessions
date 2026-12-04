/* Possession haunt detector: popup. Every button here is something the user pressed. */
const $ = (id) => document.getElementById(id);
const ALL_SITES = ["http://*/*", "https://*/*"];
const send = (msg) => chrome.runtime.sendMessage(msg);
const money = (minor, cur) => { try { return new Intl.NumberFormat(undefined, { style: "currency", currency: cur || "USD" }).format(minor / 100); } catch { return (minor / 100).toFixed(2); } };

async function refresh() {
  const s = await send({ type: "get-state" });
  $("origin").value = s.appOrigin || $("origin").value;
  $("pending").textContent = String(s.pending || 0);
  $("auto").checked = !!s.autoDetect;
  $("auto").setAttribute("aria-checked", String(!!s.autoDetect));
  $("auto-state").textContent = s.autoDetect ? "On" : "Off";
  $("house-status").textContent = s.appOrigin ? "Connected to " + s.appOrigin + ". Open it, and anything waiting is delivered." : "Not connected yet.";
  // Until a House is connected, what is caught has nowhere to go. Say so at the top.
  $("nudge").hidden = !!s.appOrigin;
  awaiting = s.awaiting;
  $("exorcist").hidden = !awaiting;
  if (awaiting) {
    $("exorcist-vendor").textContent = awaiting.vendor;
    $("exorcist-origin").textContent = awaiting.origin;
  }
}
let awaiting = null;
$("exorcist-go").addEventListener("click", async () => {
  if (!awaiting) return;
  // Chrome asks the person. Without a yes, the Exorcist cannot enter the vendor's site.
  const granted = await chrome.permissions.request({ origins: [awaiting.origin + "/*"] });
  if (!granted) {
    $("exorcist-status").textContent = "Permission was not given, so the Exorcist stays home.";
    return;
  }
  const r = await send({ type: "exorcise-begin" });
  $("exorcist-status").textContent = r && r.ok ? "On its way. Watch the new tab." : (r && r.reason) || "It could not leave.";
  if (r && r.ok) window.close();
});
$("exorcist-forget").addEventListener("click", async () => { await send({ type: "exorcise-forget" }); refresh(); });

$("report").addEventListener("click", async () => {
  const out = $("report-result");
  out.className = "";
  out.textContent = "Looking…";
  const r = await send({ type: "report-active-tab" });
  if (r && r.ok) {
    const c = r.candidate;
    const price = c.amountMinor ? ", " + money(c.amountMinor, c.currency) + (c.cycle ? " " + c.cycle : "") : "";
    out.className = "ok";
    out.textContent =
      (r.duplicate ? "Already queued today: " : "Queued: ") +
      c.vendor +
      price +
      "." +
      (c.amountMinor ? "" : " No price was readable here; add it when you review it.") +
      " Open your House to review it.";
  } else {
    out.className = "no";
    out.textContent = (r && r.reason) || "Could not check this page.";
  }
  refresh();
});

/**
 * Ask Chrome for a permission, and have the extension carry out what it was for. Chrome may close this popup
 * while it asks, so the intent is left with the extension first; it finishes the job when the grant arrives.
 */
async function requestThen(intent, origins) {
  await chrome.storage.local.set({ intent: { ...intent, at: Date.now() } });
  let granted = false;
  try {
    granted = await chrome.permissions.request({ origins });
  } catch {
    granted = false;
  }
  if (!granted) {
    await chrome.storage.local.remove("intent");
    return { ok: false, denied: true };
  }
  // Still open: apply it now (it only ever happens once, whoever gets there first).
  const r = await send({ type: "apply-intent" });
  return r && r.ok ? r : { ok: true, applied: "already" };
}

/** Connect to a House address. Chrome asks the person first; the address is only ever an origin. */
async function connectTo(origin) {
  const status = $("house-status");
  const r = await requestThen({ kind: "connect", origin }, [origin + "/*"]);
  if (!r.ok) {
    status.className = "err";
    status.textContent = r.denied ? "Permission was not given, so nothing was connected." : r.reason || "Could not connect.";
    return;
  }
  status.className = "muted";
  status.textContent = "Connected to " + origin + ". Reload your House if it is open.";
  if (r && r.ok && here && here.origin === origin && here.tabId) chrome.tabs.reload(here.tabId).catch(() => {});
  refresh();
}

$("connect").addEventListener("click", async () => {
  let origin;
  try {
    // A bare name like possession.vercel.app is taken as https.
    const raw = $("origin").value.trim();
    const u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : "https://" + raw);
    if (!/^https?:$/.test(u.protocol)) throw new Error("scheme");
    origin = u.origin;
  } catch {
    const status = $("house-status");
    status.className = "err";
    status.textContent = "Enter the address you open your House at, like https://possession.vercel.app";
    return;
  }
  await connectTo(origin);
});

/**
 * Opening this panel lets the extension look at the tab you are on (Chrome's activeTab), and nothing else.
 * If that tab is a Possession House, offer to connect it with one click.
 */
let here = null;
async function detectHouseTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id || !tab.url || !/^https?:/.test(tab.url)) return;
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => !!document.querySelector('meta[name="possession-house"]'),
    });
    if (!result) return;
    const origin = new URL(tab.url).origin;
    const s = await send({ type: "get-state" });
    here = { origin, tabId: tab.id };
    if (s.appOrigin === origin) return; // already connected to this one
    $("here-origin").textContent = origin;
    $("here").hidden = false;
    if (!$("origin").value) $("origin").value = origin;
  } catch {
    // Not a page the extension may look at. The address box still works.
  }
}
$("connect-here").addEventListener("click", async () => {
  if (!here) return;
  await connectTo(here.origin);
  $("here").hidden = true;
});
detectHouseTab();

$("auto").addEventListener("change", async (e) => {
  const on = e.target.checked;
  const status = $("auto-status");
  status.className = "muted";
  status.textContent = "";
  if (on) {
    status.textContent = "Chrome will ask you to allow it…";
    const r = await requestThen({ kind: "auto" }, ALL_SITES);
    if (!r.ok) {
      status.className = "muted err";
      status.textContent = "Permission was not given, so automatic detection stays off.";
      refresh();
      return;
    }
    status.textContent = "On. Only checkout pages for a recurring charge are noticed.";
    refresh();
  } else {
    await send({ type: "set-auto", on: false });
    await chrome.permissions.remove({ origins: ALL_SITES }).catch(() => {});
    status.textContent = "Off, and the permission was given back.";
    refresh();
  }
});

$("clear").addEventListener("click", async () => { await send({ type: "clear-pending" }); refresh(); });
$("clear-history").addEventListener("click", async () => { await send({ type: "clear-history" }); refreshHistory(); });

  if (!minor) return "";
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency: cur || "USD", maximumFractionDigits: 0 }).format(minor / 100); } catch { return "$" + (minor / 100).toFixed(0); }
};
const cycleShort = { monthly: "/mo", yearly: "/yr", weekly: "/wk", quarterly: "/qtr" };

async function refreshHistory() {
  const r = await send({ type: "get-history" });
  const list = r && r.history ? r.history : [];
  const ul = $("history-list");
  const empty = $("history-empty");
  const clearBtn = $("clear-history");
  ul.innerHTML = "";
  if (!list.length) { ul.hidden = true; empty.hidden = false; clearBtn.hidden = true; return; }
  empty.hidden = true; ul.hidden = false; clearBtn.hidden = false;
  list.forEach(item => {
    const li = document.createElement("li");
    const price = item.amountMinor ? money(item.amountMinor, item.currency) + (cycleShort[item.cycle] || "") : "";
    const when = item.caughtAt ? new Date(item.caughtAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";
    li.innerHTML = '<span class="hist-vendor" title="' + (item.vendor || "") + '">' + (item.vendor || "Unknown") + '</span><span class="hist-price">' + price + '</span><span class="hist-auto">' + when + '</span>';
    ul.appendChild(li);
  });
}

refresh();
refreshHistory();
