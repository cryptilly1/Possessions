/**
 * Possession haunt detector: decides whether a page is a checkout for a recurring charge.
 *
 * Plain JavaScript with no build step, so Chrome loads it as-is and the unit tests import the same file.
 * It works on a small bundle of "facts" about a page, never on the page itself, so it is easy to test and
 * easy to audit: this file is the entire list of what the extension looks at.
 *
 * What it decides on:  the URL path, a few headings and buttons, a short excerpt of visible text, and whether
 * the page has card-number fields.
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
  // "$9.99/mo", "$9.99 per month", "£4.50 a month", "$9.99 monthly", "€99 / year", "$120 billed yearly".
  var PRICE_CYCLE = /(US\$|CA\$|A\$|R\$|\$|€|£|₦|₹)\s?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?![\d,])\s*(?:(?:\/|per|a|each|every)\s*(month|mo|year|yr|week|wk)\b|(?:billed\s+)?(monthly|yearly|annually|weekly)\b)/gi;
  var CURRENCY = { $: "USD", "US$": "USD", "CA$": "CAD", "A$": "AUD", "R$": "BRL", "€": "EUR", "£": "GBP", "₦": "NGN", "₹": "INR" };
  var CYCLE = { month: "monthly", mo: "monthly", year: "yearly", yr: "yearly", week: "weekly", wk: "weekly", monthly: "monthly", yearly: "yearly", annually: "yearly", weekly: "weekly" };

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

  function amountMinor(raw) {
    var n = Number(String(raw).replace(/,/g, ""));
    var minor = Math.round(n * 100);
    return isFinite(minor) && minor > 0 && minor <= 100000000 ? minor : null;
  }

  /**
   * @param {{url:string, siteName?:string, buttons?:string, headings?:string, excerpt?:string, hasCardFields?:boolean}} facts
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
    var excerpt = clean(facts.excerpt, 4000);
    var all = buttons + " " + headings + " " + excerpt;

    var urlSignal = URL_SIGNAL.test(u.pathname + "/");
    var cardFields = !!facts.hasCardFields;
    var checkoutish = urlSignal || cardFields;

    // A recurring charge, as opposed to a one-off cart.
    var prices = [];
    var m;
    PRICE_CYCLE.lastIndex = 0;
    while ((m = PRICE_CYCLE.exec(all)) !== null && prices.length < 12) {
      prices.push({ minor: amountMinor(m[2]), currency: CURRENCY[m[1].toUpperCase()] || CURRENCY[m[1]] || "USD", cycle: CYCLE[(m[3] || m[4]).toLowerCase()] });
    }
    var cycleWord = CYCLE_WORDS.exec(all);
    var subscribeCta = SUBSCRIBE_CTA.test(buttons + " " + headings);
    var recurring = prices.length > 0 || !!cycleWord || subscribeCta;

    // Watching on its own, both are required: a checkout alone is a shop, and a pricing blurb alone is a
    // marketing page. When the person says so, their word is enough.
    if (!manual && (!checkoutish || !recurring)) return null;

    var reasons = [];
    if (manual && (!checkoutish || !recurring)) reasons.push("you marked this page yourself");
    if (urlSignal) reasons.push("the address looks like a checkout");
    if (cardFields) reasons.push("it asks for card details");
    if (prices.length) reasons.push("it shows a recurring price");
    else if (cycleWord) reasons.push("it mentions recurring billing");
    if (subscribeCta) reasons.push("it offers a subscription or trial");

    // Several different prices means a plan picker. Do not guess which plan the person chose.
    var distinct = {};
    prices.forEach(function (p) { distinct[p.minor + ":" + p.cycle] = p; });
    var keys = Object.keys(distinct);
    var single = keys.length === 1 ? distinct[keys[0]] : null;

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
    var body = doc.body ? (doc.body.innerText || "") : "";
    return {
      url: loc.href,
      siteName: siteMeta ? siteMeta.getAttribute("content") : "",
      buttons: texts('button, [role="button"], input[type="submit"], a[class*="btn"], a[class*="button"]', 40),
      headings: texts("h1, h2, h3", 12),
      excerpt: body.slice(0, 4000),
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

  return { detectPage: detectPage, collectFacts: collectFacts, brandFromHost: brandFromHost };
});
