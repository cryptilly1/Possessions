/* Possession haunt detector: optional all-sites script. Only registered if the user turns on automatic detection
 * and grants the permission. It looks once, a moment after the page settles, and reports only if the page looks
 * like a checkout for a recurring charge. It sends the site's name, address, and a price and cycle if shown. */
(function () {
  if (window.__possessionRan) return;
  window.__possessionRan = true;
  setTimeout(function () {
    try {
      var facts = self.PossessionDetect.collectFacts(document, location);
      var found = self.PossessionDetect.detectPage(facts);
      if (!found) return;
      chrome.runtime.sendMessage(
        {
          type: "candidate",
          candidate: { vendor: found.vendor, origin: found.origin, amountMinor: found.amountMinor, currency: found.currency, cycle: found.cycle },
          // Used once, inside the extension, to spot a trial and its length. It is not stored or sent on.
          excerpt: facts.excerpt,
        },
        function (r) {
          if (r && r.assessment && self.PossessionGuardian) self.PossessionGuardian.show({ assessment: r.assessment, transport: "extension" });
        },
      );
    } catch {
      /* a page can never make this throw into view */
    }
  }, 2500);
})();
