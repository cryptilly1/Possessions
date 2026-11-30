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
  $("house-status").textContent = s.appOrigin ? "Connected to " + s.appOrigin + ". Open it, and anything waiting is delivered." : "Not connected yet.";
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
    out.textContent = (r.duplicate ? "Already queued today: " : "Queued: ") + c.vendor + price + ". Open your House to review it.";
  } else {
    out.className = "no";
    out.textContent = (r && r.reason) || "Could not check this page.";
  }
  refresh();
});

$("connect").addEventListener("click", async () => {
  const status = $("house-status");
  let origin;
  try {
    const u = new URL($("origin").value.trim());
    if (!/^https?:$/.test(u.protocol)) throw new Error("scheme");
    origin = u.origin;
  } catch {
    status.className = "err";
    status.textContent = "Enter a full address, like http://localhost:3000";
    return;
  }
  // Chrome asks the user. Without a yes, the bridge cannot be installed on that address.
  const granted = await chrome.permissions.request({ origins: [origin + "/*"] });
  if (!granted) {
    status.className = "err";
    status.textContent = "Permission was not given, so nothing was connected.";
    return;
  }
  const r = await send({ type: "configure-app", origin });
  status.className = "muted";
  status.textContent = r && r.ok ? "Connected to " + origin + ". Reload your House if it is open." : (r && r.reason) || "Could not connect.";
  refresh();
});

$("auto").addEventListener("change", async (e) => {
  const on = e.target.checked;
  const status = $("auto-status");
  status.textContent = "";
  if (on) {
    const granted = await chrome.permissions.request({ origins: ALL_SITES });
    if (!granted) {
      e.target.checked = false;
      status.className = "muted err";
      status.textContent = "Permission was not given, so automatic detection stays off.";
      return;
    }
    await send({ type: "set-auto", on: true });
    status.textContent = "On. Only checkout pages for a recurring charge are noticed.";
  } else {
    await send({ type: "set-auto", on: false });
    await chrome.permissions.remove({ origins: ALL_SITES }).catch(() => {});
    status.textContent = "Off, and the permission was given back.";
  }
});

$("clear").addEventListener("click", async () => { await send({ type: "clear-pending" }); refresh(); });
refresh();
