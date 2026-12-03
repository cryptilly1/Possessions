/* Possession haunt detector: optional all-sites script. Only registered if the user turns on automatic detection
 * and grants the permission. It looks a moment after the page settles, and reports only if the page looks like a
 * checkout for a recurring charge. It sends the site's name, address, and a price and cycle if shown.
 *
 * Checkouts such as Stripe's draw their order summary after the page itself has loaded. So when a checkout is
 * found but its price has not appeared yet, it looks again a few times, for up to about ten seconds, and reports
 * once: as soon as a price shows, or at the end without one. */
(function () {
  if (window.__possessionRan) return;
  window.__possessionRan = true;
  var LOOKS = [2500, 4500, 7000, 10000];
  var sent = false;

  function report(found, facts) {
    if (sent) return;
    sent = true;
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
  }

  function look(i) {
    if (sent) return;
    try {
      var facts = self.PossessionDetect.collectFacts(document, location);
      var found = self.PossessionDetect.detectPage(facts);
      var last = i === LOOKS.length - 1;
      if (found && (found.amountMinor || last)) return report(found, facts);
      // An ordinary page is looked at once. Only a page shaped like a checkout is worth waiting for.
      if (!found && !self.PossessionDetect.looksLikeCheckout(facts)) return;
      if (!last) setTimeout(function () { look(i + 1); }, LOOKS[i + 1] - LOOKS[i]);
    } catch {
      /* a page can never make this throw into view */
    }
  }
  setTimeout(function () { look(0); }, LOOKS[0]);
})();
