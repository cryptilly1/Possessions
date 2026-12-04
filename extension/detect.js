/**
 * Possession haunt detector: decides whether a page is a checkout for a recurring charge.
 *
 * Plain JavaScript with no build step, so Chrome loads it as-is and the unit tests import the same file.
 * It works on a small bundle of "facts" about a page, never on the page itself, so it is easy to test and
 * easy to audit: this file is the entire list of what the extension looks at.
 *
 * What it decides on:  the URL path, a few headings and buttons, a short excerpt of visible text, the short
 * snippets of visible text around each price, and whether the page has card-number fields.
 * What it never sees or sends:  form values, card numbers, cookies, the full page text, or the URL's path and query.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PossessionDetect = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var URL_SIGNAL = /\/(checkout|subscribe|subscriptions?|billing|payments?|pay|upgrade|purchase|order\/review|signup\/payment|join\/payment|plans?\/(?:checkout|confirm|payment)|cart\/checkout|membership\/(?:join|checkout|payment)|trial\/start)(\/|$|\?|#)/i;
  var SUBSCRIBE_CTA = /\b(start (?:your |my )?(?:free )?trial|try (?:it )?free|subscribe(?: now)?|start (?:your )?(?:membership|subscription)|join (?:now|today)|upgrade (?:now|to)|continue to payment)\b/i;
  var CYCLE_WORDS = /\b(?:billed|charged|renews?|auto-?renew\w*|recurring)\b[^.]{0,40}\b(monthly|annually|yearly|every month|every year|per month|per year)\b/i;
  // A recurring price, in the ways checkouts write it:
  //   "$9.99/mo"  "$9.99 per month"  "£4.50 a month"  "$9.99 monthly"  "€99 / year"  "$120 billed yearly"
  //   "20,00 € par mois" is not read, but "20,00 € / month", "USD 20.00 per month", "NGN 5,000 monthly",
  //   "$12 per user per month", "$12/seat/mo" and "$60 every 3 months" are.
  // Only currencies with two decimal places, because amounts are kept in minor units.
  var SYM = "US\\$|CA\\$|A\\$|NZ\\$|R\\$|HK\\$|S\\$|\\$|€|£|₦|₹";
  var CODE = "USD|EUR|GBP|CAD|AUD|NZD|NGN|INR|BRL|CHF|SEK|NOK|DKK|ZAR|KES|GHS|SGD|HKD|MXN";
  var NUM = "\\d{1,3}(?:[,.\\u00a0\\u202f ]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?";
  var PER_SEAT = "(?:\\s*(?:\\/|per|each|a)\\s*(?:user|seat|member|person|licen[cs]e|editor))?";
  var CYC =
    "(?:(?:\\/|per|a|an|each|every)\\s*(?:(\\d{1,2})\\s*)?(months?|mo|years?|yr|weeks?|wk|quarters?|annum)\\b\\.?" +
    "|(?:billed\\s+|paid\\s+|charged\\s+)?(monthly|yearly|annually|weekly|quarterly)\\b)";
  var TAIL = "(?![\\d])\\s*" + PER_SEAT + "\\s*" + CYC;
  // Currency first ("$20", "USD 20"), or after ("20,00 €", "20.00 USD").
  var PRICE_BEFORE = new RegExp("(" + SYM + "|\\b(?:" + CODE + "))\\s?(" + NUM + ")" + TAIL, "gi");
  var PRICE_AFTER = new RegExp("(?:^|[^\\d.,])(" + NUM + ")\\s?(€|£|₦|₹|(?:" + CODE + ")\\b)" + TAIL, "gi");
  // The cycle first: "Billed monthly  $20.00".
  var PRICE_WORD_FIRST = new RegExp(
    "\\b(?:billed|charged|paid|renews)\\s+(monthly|yearly|annually|weekly|quarterly)\\b\\s*[:\\-–]?\\s*(" + SYM + "|\\b(?:" + CODE + "))\\s?(" + NUM + ")(?![\\d])",
    "gi",
  );
  var CURRENCY = { $: "USD", "US$": "USD", "CA$": "CAD", "A$": "AUD", "NZ$": "NZD", "R$": "BRL", "HK$": "HKD", "S$": "SGD", "€": "EUR", "£": "GBP", "₦": "NGN", "₹": "INR" };
  var UNIT_CYCLE = { month: "monthly", mo: "monthly", year: "yearly", yr: "yearly", annum: "yearly", week: "weekly", wk: "weekly", quarter: "quarterly" };
  var WORD_CYCLE = { monthly: "monthly", yearly: "yearly", annually: "yearly", weekly: "weekly", quarterly: "quarterly" };

  function currencyOf(token) {
    var t = String(token).toUpperCase();
    return CURRENCY[t] || CURRENCY[token] || (/^[A-Z]{3}$/.test(t) ? t : "USD");
  }
  /** The cycle a match names. "every 3 months" is quarterly; a count that is no cycle we keep is dropped. */
  function cycleOf(count, unit, word) {
    if (word) return WORD_CYCLE[word.toLowerCase()];
    var u = unit.toLowerCase().replace(/s$/, "");
    var base = UNIT_CYCLE[u];
    var n = count ? parseInt(count, 10) : 1;
    if (n === 1) return base;
    if (base === "monthly" && n === 3) return "quarterly";
    if (base === "monthly" && n === 12) return "yearly";
    return undefined;
  }
  /**
   * A figure that is a limit you use, not the price you pay: "Included allowance $50 per seat / month".
   * Judged by the words since the previous figure, so it cannot colour the price beside it.
   */
  var NOT_THE_PRICE = /\b(allowance|usage|overage|quota|included credits?)\b/i;

  /** Every recurring figure in the text, in order, with where it sits. Allowance-style ones are marked, not dropped. */
  function readPrices(text) {
    var found = [];
    var m;
    PRICE_BEFORE.lastIndex = 0;
    while ((m = PRICE_BEFORE.exec(text)) !== null) {
      var c1 = cycleOf(m[3], m[4] || "", m[5]);
      var a1 = amountMinor(m[2]);
      if (c1 && a1) found.push({ at: m.index, end: m.index + m[0].length, minor: a1, currency: currencyOf(m[1]), cycle: c1 });
    }
    PRICE_AFTER.lastIndex = 0;
    while ((m = PRICE_AFTER.exec(text)) !== null) {
      var c2 = cycleOf(m[3], m[4] || "", m[5]);
      var a2 = amountMinor(m[1]);
      if (c2 && a2) found.push({ at: m.index, end: m.index + m[0].length, minor: a2, currency: currencyOf(m[2]), cycle: c2 });
    }
    PRICE_WORD_FIRST.lastIndex = 0;
    while ((m = PRICE_WORD_FIRST.exec(text)) !== null) {
      var a3 = amountMinor(m[3]);
      if (a3) found.push({ at: m.index, end: m.index + m[0].length, minor: a3, currency: currencyOf(m[2]), cycle: WORD_CYCLE[m[1].toLowerCase()] });
    }
    found.sort(function (a, b) { return a.at - b.at; });
    var out = [];
    var prevEnd = 0;
    found.forEach(function (p) {
      var words = text.slice(prevEnd, p.at).slice(-48);
      prevEnd = Math.max(prevEnd, p.end);
      if (out.length < 40) out.push({ at: p.at, end: p.end, minor: p.minor, currency: p.currency, cycle: p.cycle, notPrice: NOT_THE_PRICE.test(words) });
    });
    return out;
  }

  /**
   * The prices you would pay. A figure marked as an allowance anywhere is dropped everywhere: the same figure
   * often appears twice, once with its label ("Included allowance") and once alone.
   */
  function realPrices(items) {
    var bad = {};
    items.forEach(function (p) { if (p.notPrice) bad[p.minor + ":" + p.cycle] = true; });
    return items.filter(function (p) { return !p.notPrice && !bad[p.minor + ":" + p.cycle]; });
  }

  var FREE_PERIOD = /\b(?:after|following)\s+(?:the\s+|your\s+)?(?:(?:free\s+)?(?:trial|period)|\d{1,3}[- ]?(?:days?|weeks?|months?))\b/gi;
  var THEN_PRICE = /\bthen\b\s*[:,\-]?\s*(?=US\$|CA\$|A\$|\$|\u20ac|\u00a3|\u20a6|\u20b9|(?:USD|EUR|GBP|CAD|AUD|NGN|INR)\b)/gi;

  /**
   * When a page says what the price becomes ("After 30 days $10 / month", "then $10/month", "$10/month after
   * your trial"), that is the answer. It is read, not weighed against the other prices on the page.
   */
  function afterFreePeriod(text) {
    function firstWithin(from, limit) {
      var items = realPrices(readPrices(text.slice(from, from + 48)));
      return items.length && items[0].at <= limit ? items[0] : null;
    }
    var spans = [];
    var m;
    FREE_PERIOD.lastIndex = 0;
    while ((m = FREE_PERIOD.exec(text)) !== null && spans.length < 8) spans.push({ start: m.index, end: m.index + m[0].length });
    var hit;
    for (var i = 0; i < spans.length; i++) if ((hit = firstWithin(spans[i].end, 24))) return hit;
    var n = 0;
    THEN_PRICE.lastIndex = 0;
    while ((m = THEN_PRICE.exec(text)) !== null && n++ < 8) if ((hit = firstWithin(m.index + m[0].length, 4))) return hit;
    // "$10 / month after 30 days": the figure sits right before the phrase.
    for (var j = 0; j < spans.length; j++) {
      var from = Math.max(0, spans[j].start - 40);
      var items = realPrices(readPrices(text.slice(from, spans[j].start)));
      var last = items[items.length - 1];
      if (last && spans[j].start - from - last.end <= 6) return last;
    }
    return null;
  }

  function clean(s, max) {
    return String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  }

  /** "https://checkout.netflix.com/pay?token=x" -> "Netflix". Uses the site's own name when it gives one. */
  function brandFromHost(host, siteName) {
    var name = clean(siteName, 60);
    if (name && !/^(checkout|payment|login|sign ?in|home|secure)$/i.test(name)) return name;
    var parts = String(host || "").toLowerCase().replace(/^www\./, "").split(".").filter(Boolean);
    if (!parts.length) return "";
    var twoPart = parts.length >= 3 && parts[parts.length - 2].length <= 3 && parts[parts.length - 1].length <= 3;
    var sld = parts[parts.length - (twoPart ? 3 : 2)] || parts[0];
    return clean(sld.replace(/[-_]+/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); }), 60);
  }

  /** "1,234.50", "1.234,50", "1 234,50", "20,00" and "20" all read correctly. */
  function amountMinor(raw) {
    var t = String(raw).replace(/[\u00a0\u202f ]/g, "");
    var dec = /[.,](\d{1,2})$/.exec(t);
    var whole = dec ? t.slice(0, dec.index) : t;
    var n = Number(whole.replace(/[.,]/g, "") + (dec ? "." + dec[1] : ""));
    var minor = Math.round(n * 100);
    return isFinite(minor) && minor > 0 && minor <= 100000000 ? minor : null;
  }

  /**
   * @param {{url:string, siteName?:string, buttons?:string, headings?:string, excerpt?:string, prices?:string, hasCardFields?:boolean}} facts
   * @param {{manual?:boolean}} [opts] manual: the person pressed "Haunt this page", so they have already said
   *   it is a subscription. Then the page is never refused for looking unusual; whatever can be read is kept.
   * @returns {null | {vendor:string, origin:string, amountMinor?:number, currency?:string, cycle?:string, confidence:"high"|"medium"|"low", reasons:string[]}}
   */
  function detectPage(facts, opts) {
    var manual = !!(opts && opts.manual);
    var u;
    try {
      u = new URL(facts.url);
    } catch {
      return null;
    }
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;

    var buttons = clean(facts.buttons, 600);
    var headings = clean(facts.headings, 600);
    var excerpt = clean(facts.excerpt, 10000);
    // Short snippets around each price on the page, so a price far down a long page is still read.
    var priceText = clean(facts.prices, 2000);
    var all = buttons + " " + headings + " " + priceText + " " + excerpt;

    var urlSignal = URL_SIGNAL.test(u.pathname + "/");
    var cardFields = !!facts.hasCardFields;
    var checkoutish = urlSignal || cardFields;

    // A recurring charge, as opposed to a one-off cart.
    var prices = realPrices(readPrices(all));
    var afterFree = afterFreePeriod(all);
    var cycleWord = CYCLE_WORDS.exec(all);
    var subscribeCta = SUBSCRIBE_CTA.test(buttons + " " + headings);
    // "every 6 months": recurring, even though it is no cycle the House keeps, so its price is not taken.
    var everyN = /\bevery\s+\d{1,2}\s+(?:months|weeks|years)\b/i.test(all);
    var recurring = prices.length > 0 || !!cycleWord || subscribeCta || everyN;

    // Watching on its own, both are required: a checkout alone is a shop, and a pricing blurb alone is a
    // marketing page. When the person says so, their word is enough.
    if (!manual && (!checkoutish || !recurring)) return null;

    var reasons = [];
    if (manual && (!checkoutish || !recurring)) reasons.push("you marked this page yourself");
    if (urlSignal) reasons.push("the address looks like a checkout");
    if (cardFields) reasons.push("it asks for card details");
    if (afterFree) reasons.push("it states the price after the free period");
    else if (prices.length) reasons.push("it shows a recurring price");
    else if (cycleWord) reasons.push("it mentions recurring billing");
    if (subscribeCta) reasons.push("it offers a subscription or trial");

    // Several different prices means a plan picker. Do not guess which plan the person chose,
    // UNLESS you pressed the button yourself and the prices field has just one (the selected plan).
    var distinct = {};
    prices.forEach(function (p) { if (p.minor && p.cycle) distinct[p.minor + ":" + p.cycle] = p; });
    var keys = Object.keys(distinct);
    var single = null;
    if (afterFree) {
      // The page says what it becomes after the free period. That is the answer, not a guess.
      single = afterFree;
    } else if (keys.length === 1) {
      single = distinct[keys[0]];
    } else {
      // On a plan picker, try to resolve using the page title and price snippets.
      // The page title or meta description usually names the selected/highlighted plan only.
      var titleText = clean(facts.headings, 600) + " " + clean(facts.prices, 2000);
      var titlePrices = realPrices(readPrices(titleText));
      var td = {};
      titlePrices.forEach(function (p) { if (p.minor && p.cycle) td[p.minor + ":" + p.cycle] = p; });
      var tk = Object.keys(td);
      // If only one price appears in the title/snippets, it is the selected plan.
      if (tk.length === 1) single = td[tk[0]];
      // If still ambiguous and manual: take the most expensive (the "Max" plan the user just selected).
      if (!single && manual && keys.length > 0) {
        var best = null;
        prices.forEach(function (p) { if (p.minor && p.cycle && (!best || p.minor > best.minor)) best = p; });
        // Only use "most expensive" if prices share the same cycle, to avoid picking yearly over monthly.
        var cycles = new Set(prices.filter(function(p){ return p.minor && p.cycle; }).map(function(p){ return p.cycle; }));
        if (cycles.size === 1 && best) single = best;
      }
    }

    var cycle = single ? single.cycle : undefined;
    if (!cycle && cycleWord) cycle = /year|annual/i.test(cycleWord[1]) ? "yearly" : "monthly";

    var vendor = brandFromHost(u.hostname, facts.siteName);
    if (!vendor) return null;

    return {
      vendor: vendor,
      // Origin only. The path and query can hold session tokens and order numbers, so they are never kept.
      origin: u.origin,
      amountMinor: single && single.minor ? single.minor : undefined,
      currency: single ? single.currency : undefined,
      cycle: cycle,
      confidence: cardFields && single ? "high" : checkoutish && recurring ? "medium" : "low",
      reasons: reasons,
    };
  }

  /** Read the few facts detectPage needs from a live document. Called in the page, never sends anything itself. */
  function collectFacts(doc, loc) {
    function texts(selector, max) {
      var out = [];
      var nodes = doc.querySelectorAll(selector);
      for (var i = 0; i < nodes.length && out.length < max; i++) {
        var t = (nodes[i].innerText || nodes[i].value || "").trim();
        if (t && t.length < 120) out.push(t);
      }
      return out.join(" | ");
    }
    var siteMeta = doc.querySelector('meta[property="og:site_name"]');
    var descMeta = doc.querySelector('meta[name="description"]');
    var descText = descMeta ? (descMeta.getAttribute("content") || "").slice(0, 300) : "";
    var titleEl = doc.querySelector("title");
    var pageTitle = titleEl ? (titleEl.textContent || "").trim().slice(0, 200) : "";
    // The visible text around each price: the nearest element that also names a cycle ("per month"), so a
    // price split across spans is read whole. Menus (select/option) are skipped; they hold no prices.
    function priceSnippets(max) {
      var out = [];
      var seen = [];
      var MONEY = /(?:[$€£₦₹]|\b(?:USD|EUR|GBP|CAD|AUD|NGN|INR)\b)\s?\d|\d\s?(?:[€£₦₹]|\b(?:USD|EUR|GBP|NGN)\b)/i;
      var MONEY_ALL = new RegExp(MONEY.source, "gi");
      var CYCLE_HINT = /month|\bmo\b|year|annual|\byr\b|week|quarter/i;
      var walker = doc.createTreeWalker(doc.body || doc.documentElement, 4 /* NodeFilter.SHOW_TEXT */);
      var node;
      var visited = 0;
      while ((node = walker.nextNode()) && out.length < max && visited++ < 20000) {
        if (!MONEY.test(node.nodeValue || "")) continue;
        var el = node.parentElement;
        if (!el || el.closest("select, option, script, style, noscript, textarea")) continue;
        var pick = el;
        for (var i = 0, up = el; i < 4 && up; i++, up = up.parentElement) {
          var t = (up.innerText || "").trim();
          if (t.length > 240) break;
          pick = up;
          if (CYCLE_HINT.test(t)) break;
        }
        // The price on its own ("$50 per seat / month") has lost its label ("Included allowance").
        // Take its row when the row holds just this one figure.
        var row = pick.parentElement;
        if (row && row !== doc.body) {
          var rowText = (row.innerText || "").trim();
          if (rowText.length <= 240 && (rowText.match(MONEY_ALL) || []).length === 1) pick = row;
        }
        if (seen.indexOf(pick) !== -1) continue;
        seen.push(pick);
        var text = (pick.innerText || "").trim();
        if (text && text.length <= 240) out.push(text);
      }
      return out.join(" | ");
    }
    var body = doc.body ? (doc.body.innerText || "") : "";
    return {
      url: loc.href,
      siteName: siteMeta ? siteMeta.getAttribute("content") : "",
      // The page title often contains the price in Stripe-hosted checkouts.
      buttons: texts('button, [role="button"], input[type="submit"], a[class*="btn"], a[class*="button"]', 40),
      headings: (pageTitle ? pageTitle + " | " : "") + texts("h1, h2, h3", 12),
      // Meta description is often richer than the page body on Stripe-hosted checkouts.
      excerpt: (descText ? descText + " " : "") + body.slice(0, 10000),
      prices: priceSnippets(30),
      // Only whether such a field exists. Its contents are never read.
      // Payment forms are often frames from Stripe, Braintree, Adyen, Recurly, Chargebee or PayPal; only the
      // frame's presence is checked, never anything inside it.
      hasCardFields: !!doc.querySelector(
        'input[autocomplete^="cc-"], input[name*="card" i][name*="number" i], input[name="cardnumber"], ' +
          'iframe[src*="js.stripe.com"], iframe[name^="__privateStripeFrame"], iframe[src*="braintreegateway.com"], ' +
          'iframe[src*="adyen"], iframe[src*="recurly"], iframe[src*="chargebee"], iframe[src*="paypal.com"], [data-braintree-id]',
      ),
    };
  }

  /** Whether the page is shaped like a checkout at all (its address, or a card form), before any price shows. */
  function looksLikeCheckout(facts) {
    try {
      return URL_SIGNAL.test(new URL(facts.url).pathname + "/") || !!facts.hasCardFields;
    } catch {
      return false;
    }
  }

  return { detectPage: detectPage, collectFacts: collectFacts, brandFromHost: brandFromHost, looksLikeCheckout: looksLikeCheckout };
});
