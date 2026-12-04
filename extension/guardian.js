/* Possession: the Ward at the door (pre-purchase protection).
 *
 * On a checkout for a subscription or trial, it tells the person, before they pay: what it will really cost,
 * when the first charge lands, and how hard the Grimoire says leaving is. One button, "Possess with protection",
 * puts it in their House with a ritual set before the first charge and the way out already written down.
 *
 * Same file in three places: the extension (on checkout pages), the sample store (no extension), unit tests (assess()).
 * It reads only what detect.js reads. It never reads card numbers or form entries.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else if (!root.PossessionGuardian) root.PossessionGuardian = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var DAY = 86400000;
  var CYCLE_DAYS = { weekly: 7, monthly: 30, quarterly: 91, yearly: 365 };
  var PER_YEAR = { weekly: 52, monthly: 12, quarterly: 4, yearly: 1 };
  var CYCLE_WORD = { weekly: "week", monthly: "month", quarterly: "quarter", yearly: "year" };
  var PATTERN_LABEL = {
    confirmshaming: "Confirmshaming",
    retention_bait: "Retention bait",
    false_urgency: "False urgency",
    prechecked: "Pre-checked trap",
    forced_survey: "Forced survey",
    hidden_exit: "Disguised exit",
    pause_trap: "Pause instead of cancel",
    roach_motel: "Roach motel",
  };
  var DIFFICULTY = ["", "one click", "easy", "a few steps", "hard", "very hard"];

  function norm(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  /** The Grimoire page for a vendor: by its site's domain first, then by name. */
  function lookup(grimoire, vendor, origin) {
    if (!grimoire || !grimoire.length) return null;
    var host = "";
    try {
      host = new URL(origin).hostname.replace(/^www\./, "");
    } catch {
      host = "";
    }
    var byDomain = grimoire.filter(function (e) {
      return (e.domains || []).some(function (d) { return host === d || host.slice(-(d.length + 1)) === "." + d; });
    })[0];
    if (byDomain) return byDomain;
    var want = norm(vendor);
    return grimoire.filter(function (e) {
      return [e.name].concat(e.aliases || []).some(function (n) { return norm(n) === want; });
    })[0] || null;
  }

  /** "7-day free trial", "free for 14 days", "1 month free" → days. */
  function trialDays(text) {
    var t = String(text || "");
    var m = /(\d{1,3})[- ]day(?:s)?(?: free)? trial/i.exec(t) || /free for (\d{1,3}) days/i.exec(t) || /(\d{1,3}) days?(?: are| is)? free/i.exec(t);
    if (m) return Math.min(365, parseInt(m[1], 10));
    m = /(\d{1,2})[- ](week|month)s?(?: free)?(?: trial| free)/i.exec(t);
    if (m) return Math.min(365, parseInt(m[1], 10) * (/week/i.test(m[2]) ? 7 : 30));
    // "Start my free month", "your free week": the length is the period itself.
    m = /\b(?:a|your|my|the) free (month|week)\b/i.exec(t);
    if (m) return /week/i.test(m[1]) ? 7 : 30;
    return /\bfree trial\b/i.test(t) ? -1 : 0; // -1: a trial, length not shown
  }

  function money(minor, currency) {
    try {
      return new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD" }).format(minor / 100);
    } catch {
      return (minor / 100).toFixed(2);
    }
  }
  function day(d) {
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  /**
   * What the person should know before paying. Pure.
   * @param {{vendor:string, origin:string, amountMinor?:number, currency?:string, cycle?:string}} candidate from detect.js
   * @param {string} excerpt visible page text
   * @param {object|null} entry Grimoire page, if any
   */
  function assess(candidate, excerpt, entry, now) {
    now = now ? new Date(now) : new Date();
    var cycle = CYCLE_DAYS[candidate.cycle] ? candidate.cycle : "monthly";
    var currency = candidate.currency || "USD";
    var amount = candidate.amountMinor || 0;
    var days = trialDays(excerpt);
    var trialEndsAt = days > 0 ? new Date(now.getTime() + days * DAY) : null;
    var firstCharge = trialEndsAt || now;
    var warnings = [];

    if (days > 0) warnings.push({ kind: "trial", text: "Free for " + days + " days. The first charge" + (amount ? " of " + money(amount, currency) : "") + " lands on " + day(firstCharge) + " unless you leave before." });
    else if (days < 0) warnings.push({ kind: "trial", text: "A free trial, but the page does not say for how long. Assume the charge comes soon." });
    if (amount) warnings.push({ kind: "price", text: money(amount, currency) + " every " + CYCLE_WORD[cycle] + " is " + money(amount * PER_YEAR[cycle], currency) + " a year." });
    // Said as what it is: the extension could not read one price. It does not claim the page shows none.
    else warnings.push({ kind: "price", text: "Possessions could not read one clear recurring price on this page. Check the amount and how often it is charged before you pay." });
    if (/\bauto(matically)?[- ]?renew|\brenews automatically\b|\buntil you cancel\b|\bcancel anytime\b/i.test(excerpt || "")) {
      warnings.push({ kind: "renews", text: "It renews by itself until you cancel." });
    }

    var exit = null;
    if (entry) {
      exit = {
        difficulty: entry.difficulty,
        word: DIFFICULTY[entry.difficulty] || "",
        steps: entry.steps.slice(0, 8),
        cancelUrl: entry.cancelUrl,
        patterns: (entry.darkPatterns || []).map(function (k) { return PATTERN_LABEL[k] || k; }),
        sample: !!entry.sample,
      };
      if (entry.difficulty >= 4) warnings.push({ kind: "exit", text: "Leaving is " + exit.word + " here (" + entry.difficulty + " of 5). The Grimoire knows " + exit.patterns.length + " trick" + (exit.patterns.length === 1 ? "" : "s") + " on the way out." });
    }

    // Remind two days before the first charge, but never in the past.
    var remind = new Date(Math.max(now.getTime() + 3600000, (trialEndsAt ? trialEndsAt.getTime() : now.getTime() + CYCLE_DAYS[cycle] * DAY) - 2 * DAY));

    return {
      vendor: candidate.vendor,
      origin: candidate.origin,
      amountMinor: amount || undefined,
      currency: currency,
      cycle: cycle,
      trialDays: days,
      trialEndsAt: trialEndsAt ? trialEndsAt.toISOString() : undefined,
      firstChargeAt: firstCharge.toISOString(),
      remindAt: remind.toISOString(),
      warnings: warnings,
      exit: exit,
      canProtect: amount > 0,
    };
  }

  /** What "Possess with protection" sends to the House. */
  function protection(a, idSeed) {
    var item = {
      id: "prot_" + String(idSeed || Date.now().toString(36) + Math.random().toString(36).slice(2, 8)).replace(/[^a-z0-9]/gi, "").slice(0, 20).toLowerCase(),
      vendor: a.vendor,
      origin: a.origin,
      amountMinor: a.amountMinor,
      currency: a.currency,
      cycle: a.cycle,
      remindAt: a.remindAt,
    };
    if (a.trialEndsAt) item.trialEndsAt = a.trialEndsAt;
    if (a.exit) {
      item.cancelUrl = a.exit.cancelUrl;
      item.cancelSteps = a.exit.steps;
      item.difficulty = a.exit.difficulty;
    }
    return item;
  }

  /* ------------------------------------------------------------------ the panel */

  var CSS_TEXT = [
    ":host{all:initial}",
    ".w{position:fixed;right:18px;top:18px;z-index:2147483646;width:min(360px,calc(100vw - 36px));color:#efe6d8;font:13px/1.45 ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif;",
    "background:radial-gradient(140% 90% at 50% 0%,#13261d 0%,#0b1310 55%,#050706 100%);border:1px solid rgba(214,170,90,.55);border-radius:18px;",
    "box-shadow:0 24px 60px -12px rgba(0,0,0,.9),0 0 40px -12px rgba(120,220,160,.35),inset 0 0 0 1px rgba(255,220,160,.08);overflow:hidden;animation:drop .5s cubic-bezier(.2,.9,.25,1.05) both}",
    "@keyframes drop{from{transform:translateY(-14px);opacity:0}to{transform:none;opacity:1}}",
    ".hd{display:flex;gap:10px;align-items:center;padding:12px 14px 10px;border-bottom:1px solid rgba(214,170,90,.25)}",
    ".tt{font:600 12px/1.2 Georgia,'Times New Roman',serif;letter-spacing:.28em;text-transform:uppercase;color:#e6c98a}",
    ".sub{font-size:11px;color:#b9c7bd;margin-top:2px}",
    ".bd{padding:10px 14px 14px;display:flex;flex-direction:column;gap:10px}",
    ".big{font:16px/1.35 Georgia,'Times New Roman',serif;color:#f6eee2}",
    "ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px}",
    "li{padding-left:18px;position:relative}",
    "li::before{content:'';position:absolute;left:2px;top:6px;width:8px;height:8px;border-radius:50%;background:#e0a33a;box-shadow:0 0 8px #e0a33a}",
    "li.exit::before{background:#e0473a;box-shadow:0 0 8px #e0473a}",
    ".meter{display:flex;gap:4px;align-items:center;font-size:11px;color:#c9bcae}",
    ".meter i{display:block;width:22px;height:6px;border-radius:3px;background:rgba(255,255,255,.12)}",
    ".meter i.on{background:linear-gradient(90deg,#e0a33a,#e0473a)}",
    ".tags{display:flex;flex-wrap:wrap;gap:5px}",
    ".tag{border:1px solid rgba(230,70,60,.55);background:rgba(160,20,20,.2);color:#ffb3a8;border-radius:999px;padding:1px 8px;font-size:11px}",
    ".row{display:flex;gap:8px;flex-wrap:wrap}",
    "button{all:unset;cursor:pointer;border-radius:10px;padding:8px 12px;font:600 13px/1 ui-sans-serif,system-ui,sans-serif}",
    "button:focus-visible{outline:2px solid #e6c98a;outline-offset:2px}",
    "button[disabled]{opacity:.45;cursor:not-allowed}",
    ".go{background:linear-gradient(#3fae74,#1f6e46);color:#fff;box-shadow:0 0 0 1px rgba(190,255,210,.3),0 0 22px -4px rgba(80,220,140,.7)}",
    ".ghost{color:#d8c8b4;border:1px solid rgba(214,170,90,.35)}",
    ".fine{font-size:11px;color:#a9b5ad}",
    ".ok{color:#9fe3b5;font-weight:600}",
    // On a phone the panel is a sheet at the foot of the screen, so the checkout stays visible above it.
    "@media (max-width:640px){.w{top:auto;bottom:10px;right:10px;left:10px;width:auto;max-height:58vh;overflow:auto}}",
    "@media (prefers-reduced-motion:reduce){.w{animation:none}}",
  ].join("");
  var SHIELD =
    '<svg width="22" height="26" viewBox="0 0 22 26" aria-hidden="true"><path d="M11 1l9 3.5v7.2c0 6-4 10.6-9 13.3C6 22.3 2 17.7 2 11.7V4.5z" fill="#1f6e46" stroke="#e6c98a" stroke-width="1.2"/><path d="M11 6v14M6.5 11h9" stroke="#e6c98a" stroke-width="1.6" stroke-linecap="round"/></svg>';

  function el(doc, tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function extensionTransport() {
    return {
      protect: function (item) {
        return new Promise(function (resolve) {
          try {
            chrome.runtime.sendMessage({ type: "guardian-protect", item: item }, function (r) { resolve(r || { ok: false }); });
          } catch {
            resolve({ ok: false });
          }
        });
      },
    };
  }

  /**
   * Show the panel on this checkout.
   * @param {{assessment:object, transport:"extension"|{protect:(item)=>Promise<{ok:boolean}>}, doc?:Document, hauntNote?:string}} opts
   */
  function show(opts) {
    var doc = opts.doc || document;
    var a = opts.assessment;
    var transport = opts.transport === "extension" ? extensionTransport() : opts.transport;
    var old = doc.querySelector("[data-possession-guardian]");
    if (old) old.remove();

    var host = el(doc, "div");
    host.setAttribute("data-possession-guardian", "");
    host.setAttribute("data-testid", "guardian");
    var shadow = host.attachShadow({ mode: "open" });
    var style = el(doc, "style");
    style.textContent = CSS_TEXT;
    shadow.appendChild(style);

    var box = el(doc, "section", "w");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Before you let it in");
    var hd = el(doc, "div", "hd");
    hd.innerHTML = SHIELD;
    var titles = el(doc, "div");
    titles.appendChild(el(doc, "div", "tt", "A Ward at the door"));
    titles.appendChild(el(doc, "div", "sub", "Possession read this checkout before you pay."));
    hd.appendChild(titles);
    box.appendChild(hd);

    var bd = el(doc, "div", "bd");
    bd.appendChild(el(doc, "p", "big", a.vendor + (a.amountMinor ? " wants " + money(a.amountMinor, a.currency) + " every " + CYCLE_WORD[a.cycle] + "." : " wants a recurring payment.")));
    var ul = el(doc, "ul");
    ul.setAttribute("data-testid", "guardian-warnings");
    a.warnings.forEach(function (w) {
      var li = el(doc, "li", w.kind === "exit" ? "exit" : null, w.text);
      ul.appendChild(li);
    });
    bd.appendChild(ul);

    if (a.exit) {
      var meter = el(doc, "div", "meter");
      meter.setAttribute("data-testid", "guardian-difficulty");
      meter.setAttribute("aria-label", "Leaving: " + a.exit.difficulty + " of 5");
      for (var i = 1; i <= 5; i++) meter.appendChild(el(doc, "i", i <= a.exit.difficulty ? "on" : null));
      meter.appendChild(doc.createTextNode(" Leaving: " + a.exit.difficulty + " of 5, " + a.exit.word));
      bd.appendChild(meter);
      if (a.exit.patterns.length) {
        var tags = el(doc, "div", "tags");
        a.exit.patterns.forEach(function (p) { tags.appendChild(el(doc, "span", "tag", p)); });
        bd.appendChild(tags);
      }
    } else {
      bd.appendChild(el(doc, "p", "fine", "The Grimoire has no page for this vendor yet, so how hard it is to leave is unknown."));
    }

    var slot = el(doc, "div");
    var row = el(doc, "div", "row");
    var go = el(doc, "button", "go", "Possess with protection");
    go.setAttribute("data-testid", "guardian-protect");
    if (!a.canProtect) go.disabled = true;
    var close = el(doc, "button", "ghost", "Not now");
    row.appendChild(go);
    row.appendChild(close);
    slot.appendChild(row);
    var fine = el(doc, "p", "fine", a.canProtect ? "Adds it to your House now, sets a ritual for " + new Date(a.remindAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) + ", two days before the first charge, and keeps the way out." : "No clear price, so it waits in Haunts for you to fill in.");
    slot.appendChild(fine);
    if (opts.hauntNote) slot.appendChild(el(doc, "p", "fine", opts.hauntNote));
    bd.appendChild(slot);
    box.appendChild(bd);
    shadow.appendChild(box);
    (doc.body || doc.documentElement).appendChild(host);

    close.addEventListener("click", function () { host.remove(); });
    go.addEventListener("click", async function (e) {
      // Only a real click from the person. The shop's own scripts cannot sign them up for anything.
      if (!e.isTrusted || go.disabled) return;
      go.disabled = true;
      var r = await transport.protect(protection(a));
      slot.textContent = "";
      var msg = el(doc, "p", r && r.ok ? "ok" : "fine", r && r.ok ? "Possessed with protection. Your House will have it, with the ritual set and the way out written down." : (r && r.reason) || "Your House could not be reached. It waits in Haunts instead.");
      msg.setAttribute("data-testid", "guardian-done");
      msg.setAttribute("role", "status");
      slot.appendChild(msg);
      var ok = el(doc, "button", "ghost", "Close");
      ok.addEventListener("click", function () { host.remove(); });
      slot.appendChild(ok);
    });
    return host;
  }

  return { assess: assess, lookup: lookup, protection: protection, show: show, trialDays: trialDays };
});
