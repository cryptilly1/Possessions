/* Possession haunt detector: bridge. Registered ONLY on the one address you connected.
 * It passes messages between this page (your House) and the extension, nothing else. */
(function () {
  var V = 1;
  var post = function (m) { window.postMessage(Object.assign({ version: V }, m), location.origin); };
  var hello = function () { post({ type: "possession:extension", extensionVersion: chrome.runtime.getManifest().version }); };
  hello();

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
    } else if (d.type === "possession:ack" && Array.isArray(d.ids)) {
      chrome.runtime.sendMessage({ type: "ack", ids: d.ids.filter(function (x) { return typeof x === "string"; }).slice(0, 50) });
    }
  });
})();
