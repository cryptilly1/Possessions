/* Possession haunt detector: optional all-sites script. Only registered if the user turns on automatic detection
 * and grants the permission. It looks once, a moment after the page settles, and reports only if the page looks
 * like a checkout for a recurring charge. It sends the site's name, address, and a price and cycle if shown. */
(function () {
  if (window.__possessionRan) return;
  window.__possessionRan = true;
  setTimeout(function () {
    try {
      var found = self.PossessionDetect.detectPage(self.PossessionDetect.collectFacts(document, location));
      if (!found) return;
      chrome.runtime.sendMessage({
        type: "candidate",
        candidate: { vendor: found.vendor, origin: found.origin, amountMinor: found.amountMinor, currency: found.currency, cycle: found.cycle },
      });
    } catch {
      /* a page can never make this throw into view */
    }
  }, 2500);
})();
