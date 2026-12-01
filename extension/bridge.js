/* Possession haunt detector: bridge. Registered ONLY on the one address you connected.
 * It passes messages between this page (your House) and the extension, nothing else. */
(function () {
  var V = 1;
  var post = function (m) { window.postMessage(Object.assign({ version: V }, m), location.origin); };
  var hello = function () { post({ type: "possession:extension", extensionVersion: chrome.runtime.getManifest().version }); };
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
  hello();
  // A lasting mark that the extension is here. A page that starts listening after the hello can still tell.
  document.documentElement.setAttribute("data-possession-extension", chrome.runtime.getManifest().version);

  window.addEventListener("message", function (e) {
    // Only this window and this origin may talk to us. A frame or another tab cannot.
    if (e.source !== window || e.origin !== location.origin) return;
    var d = e.data;
    if (!d || typeof d !== "object") return;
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
  });

  // Something finished while this House was open (a walk, a protection): collect it now.
  chrome.runtime.onMessage.addListener(function (m) {
    if (m && m.type === "deliver") {
      flushExorcisms();
      flushProtections();
    }
  });
})();
