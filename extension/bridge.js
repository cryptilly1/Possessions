/* Possession haunt detector: bridge. Runs ONLY on your House: the built-in addresses in the manifest, or the
 * one address you connected. It passes messages between that page and the extension, nothing else. */
(function () {
  // The manifest and a connection can both put the bridge on the same page. Run once.
  if (window.__possessionBridge) return;
  window.__possessionBridge = true;

  var V = 1;
  var version = chrome.runtime.getManifest().version;
  var post = function (m) { window.postMessage(Object.assign({ version: V }, m), location.origin); };
  var hello = function () { post({ type: "possession:extension", extensionVersion: version }); };
  var flushExorcisms = function () {
    chrome.runtime.sendMessage({ type: "flush-exorcisms" }, function (r) {
      if (r && Array.isArray(r.exorcisms) && r.exorcisms.length) post({ type: "possession:exorcisms", exorcisms: r.exorcisms.slice(0, 10) });
    });
  };
  var flushProtections = function () {
    chrome.runtime.sendMessage({ type: "flush-protections" }, function (r) {
      if (r && Array.isArray(r.protections) && r.protections.length) post({ type: "possession:protections", protections: r.protections.slice(0, 10) });
    });
  };

  // A lasting mark that the extension is installed, so the House stops asking you to install it.
  document.documentElement.setAttribute("data-possession-extension", version);

  // Ask the extension whether this is the connected House. A built-in House connects itself the first time.
  // Until the answer comes, messages from the page wait.
  var connected = false;
  var waiting = [];
  var ready = false;
  chrome.runtime.sendMessage({ type: "bridge-hello" }, function (r) {
    ready = true;
    connected = !!(r && r.connected);
    if (connected) {
      document.documentElement.setAttribute("data-possession-connected", "");
      hello();
    } else if (r && r.connectedTo) {
      // Installed, but delivering to another House. Say which, so the House can explain.
      document.documentElement.setAttribute("data-possession-connected-elsewhere", String(r.connectedTo).slice(0, 200));
    }
    var queued = waiting;
    waiting = [];
    queued.forEach(handle);
  });

  function handle(d) {
    if (!connected) return;
    if (d.type === "possession:app-ready") {
      hello();
      chrome.runtime.sendMessage({ type: "flush" }, function (r) {
        if (r && Array.isArray(r.haunts) && r.haunts.length) post({ type: "possession:haunts", haunts: r.haunts });
      });
      flushExorcisms();
      flushProtections();
    } else if (d.type === "possession:ack" && Array.isArray(d.ids)) {
      chrome.runtime.sendMessage({ type: "ack", ids: d.ids.filter(function (x) { return typeof x === "string"; }).slice(0, 50) });
    } else if (d.type === "possession:exorcise" && d.job && typeof d.job === "object") {
      // The House asks the Exorcist to walk a cancel flow. The background checks the job and the permission.
      var jobId = String(d.job.id || "").slice(0, 40);
      chrome.runtime.sendMessage({ type: "exorcise-start", job: d.job }, function (r) {
        post({ type: "possession:exorcise-reply", jobId: jobId, ok: !!(r && r.ok), needsPermission: !!(r && r.needsPermission), reason: r && typeof r.reason === "string" ? r.reason.slice(0, 200) : undefined });
      });
    } else if (d.type === "possession:protections-ack" && Array.isArray(d.ids)) {
      chrome.runtime.sendMessage({ type: "protections-ack", ids: d.ids.filter(function (x) { return typeof x === "string"; }).slice(0, 10) });
    } else if (d.type === "possession:exorcisms-ack" && Array.isArray(d.ids)) {
      chrome.runtime.sendMessage({ type: "exorcisms-ack", ids: d.ids.filter(function (x) { return typeof x === "string"; }).slice(0, 10) });
    }
  }

  window.addEventListener("message", function (e) {
    // Only this window and this origin may talk to us. A frame or another tab cannot.
    if (e.source !== window || e.origin !== location.origin) return;
    var d = e.data;
    if (!d || typeof d !== "object") return;
    if (ready) handle(d);
    else if (waiting.length < 20) waiting.push(d);
  });

  // Something finished while this House was open (a walk, a protection): collect it now.
  chrome.runtime.onMessage.addListener(function (m) {
    if (connected && m && m.type === "deliver") {
      flushExorcisms();
      flushProtections();
    }
  });
})();
