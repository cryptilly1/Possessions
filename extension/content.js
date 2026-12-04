/* Possession haunt detector: optional all-sites script. Only registered if the user turns on automatic detection
 * and grants the permission. It looks once a moment after the page settles, and reports if the page looks like a
 * checkout for a recurring charge. It also listens for SPA navigation (pushState / replaceState) so it catches
 * React/Next.js apps that change the URL without loading a new page. */
(function () {
  if (window.__possessionLoaded) return;
  window.__possessionLoaded = true;

  var LOOKS = [2500, 4500, 7000, 10000];

  function run(url) {
    var sent = false;
    var origin = url || location.href;

    function report(found, facts) {
      if (sent) return;
      sent = true;
      chrome.runtime.sendMessage(
        {
          type: "candidate",
          candidate: { vendor: found.vendor, origin: found.origin, amountMinor: found.amountMinor, currency: found.currency, cycle: found.cycle },
          excerpt: facts.excerpt,
        },
        function (r) {
          if (r && r.assessment && self.PossessionGuardian) self.PossessionGuardian.show({ assessment: r.assessment, transport: "extension" });
        },
      );
    }

    function look(i) {
      if (sent) return;
      // If the URL changed again since this run started, abandon it.
      if (location.href !== origin) return;
      try {
        var facts = self.PossessionDetect.collectFacts(document, location);
        var found = self.PossessionDetect.detectPage(facts);
        var last = i === LOOKS.length - 1;
        if (found && (found.amountMinor || last)) return report(found, facts);
        if (!found && !self.PossessionDetect.looksLikeCheckout(facts)) return;
        if (!last) setTimeout(function () { look(i + 1); }, LOOKS[i + 1] - LOOKS[i]);
      } catch {
        /* a page can never make this throw into view */
      }
    }

    setTimeout(function () { look(0); }, LOOKS[0]);
  }

  // Run on the initial load.
  run(location.href);

  // Re-run on SPA navigation. The URL changes before the new content renders,
  // so the first look is delayed long enough for the page to settle.
  var lastUrl = location.href;
  var navTimer = null;
  function onNav() {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    if (navTimer) clearTimeout(navTimer);
    // Short debounce: some SPAs fire pushState several times in quick succession.
    navTimer = setTimeout(function () {
      navTimer = null;
      run(location.href);
    }, 400);
  }

  // Intercept pushState and replaceState (history API).
  var origPush = history.pushState.bind(history);
  var origReplace = history.replaceState.bind(history);
  history.pushState = function () { origPush.apply(history, arguments); onNav(); };
  history.replaceState = function () { origReplace.apply(history, arguments); onNav(); };
  // Some frameworks use the popstate event (back/forward button).
  window.addEventListener("popstate", onNav);
})();
