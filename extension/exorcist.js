/* Possession: the live Exorcist.
 *
 * Walks a vendor's cancel flow one visible step at a time, names each dark pattern it meets, and stops
 * before the final click until the person approves it with a real click. When the vendor confirms the
 * cancellation, it hands the confirmation back to the House as evidence.
 *
 * The same file runs in three places: injected by the extension into a vendor tab, loaded by the built-in
 * sample store when no extension is installed, and imported by the unit tests (read() is pure on a document).
 *
 * It never reads or fills form fields other than the cancel survey's radio buttons and trap checkboxes,
 * never types anything, and never sends page contents anywhere except the confirmation excerpt it shows you.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else if (!root.PossessionExorcist) root.PossessionExorcist = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ------------------------------------------------------------------ the dark patterns it can name */

  var PATTERNS = {
    confirmshaming: { label: "Confirmshaming", why: "The way out is worded to make you feel foolish for leaving." },
    retention_bait: { label: "Retention bait", why: "A discount appears only once you try to leave." },
    false_urgency: { label: "False urgency", why: "A countdown pushes you to decide before you think." },
    prechecked: { label: "Pre-checked trap", why: "A box was ticked for you that would change what you asked for." },
    forced_survey: { label: "Forced survey", why: "You must answer questions before you are allowed to leave." },
    hidden_exit: { label: "Disguised exit", why: "The way out is small and faint next to the big offer." },
    pause_trap: { label: "Pause instead of cancel", why: "A pause keeps the subscription alive and billing again later." },
    roach_motel: { label: "Roach motel", why: "Easy to get in, many steps to get out." },
  };

  var CONFIRMSHAME = /\bno,? (thanks,? )?i('d| would)? ?(rather|prefer|like|don'?t|do not)\b|\bi (prefer|like) (paying|to pay|losing|missing)\b|\bi don'?t (want|care|like) (to )?(save|savings|deals|money|discounts?)\b|\bi('ll| will) pay (full|more)\b/i;
  var RETENTION = /\b\d{1,3}\s?% off\b|\bhalf (the )?price\b|\bfree (month|months|weeks?)\b|\bstay for\b|\bspecial offer\b|\bdiscount\b/i;
  var PAUSE = /\bpause\b/i;
  var URGENCY_WORDS = /\b(expires?|ends?|left|only|hurry|last chance|before it'?s gone|today only)\b/i;
  var CLOCK = /\b\d{1,2}:\d{2}\b/;
  var URGENCY_PHRASE = /\boffer (ends|expires)\b|\bonly today\b|\blast chance\b|\bbefore it'?s gone\b/i;
  var TRAP_BOX = /\bpause|\bkeep\b|\binstead\b|\boffer\b|\bnewsletter\b|\bstay\b|\bdiscount\b|\bsave my\b|\bremind\b/i;
  var SURVEY = /\bwhy\b|\breason\b|\btell us\b|\bbefore you go\b/i;

  /** Buttons that keep you in. The Exorcist never presses these. */
  var STAY = /\b(stay|keep (my |the )?(membership|subscription|plan|account|profile)|accept|claim|redeem|pause|resume|upgrade|go back|never ?mind|take the offer|i'?ll stay)\b|% off|\bhalf price\b|\bdiscount\b/i;
  /** Buttons that move you toward the exit. */
  var PROGRESS = /(continue|proceed|next)\b.{0,20}\bcancel|\bcancel (my )?(membership|subscription|plan|account|anyway)\b|\bend (my )?(membership|subscription|plan)\b|\bi (still )?want to (cancel|leave)\b|\bno,? thanks\b|\bdecline\b|\bskip\b|\bturn off (auto-?renew(al)?|renewal)\b|\bmanage (membership|subscription|plan)\b|\bmembership settings\b|\bcontinue\b/i;
  /** The button that actually ends it. Only pressed after a human approves. */
  var FINAL_TEXT = /^(yes,? )?((confirm|finish|complete) )?(cancel|end|terminate)( my)? (membership|subscription|plan|account)( now)?$|^(confirm|finish|complete) cancell?ation$|^yes,? cancel( it)?$/i;
  var FINAL_CONTEXT = /\bare you sure\b|\bconfirm (your )?cancell?ation\b|\bfinal step\b|\blast step\b|\byou('| wi)ll lose\b|\bone last thing\b/i;

  var CONFIRMED = /\b(has been|is now|was|is) (successfully )?cancell?ed\b|\bcancell?ation (is |has been )?(confirmed|complete)\b|\byou('ve| have) (successfully )?cancell?ed\b/i;
  var PAUSED = /\b(has been|is now|is|was) paused\b|\bwill be paused\b/i;
  var REFERENCE_LABEL = /\b(?:confirmation|reference|cancell?ation)\s*(?:number|no\.?|id|code|#)?\s*[:#]?\s*/gi;
  /** Case-sensitive on purpose: a reference is capitals and digits, so "NW-4821QKYou" still reads as NW-4821QK. */
  var REFERENCE_VALUE = /^([A-Z0-9][A-Z0-9-]{3,24})(?![a-z0-9-])/;

  /* ------------------------------------------------------------------ reading the page */

  function squash(s) {
    return String(s || "").replace(/\s+/g, " ").trim();
  }
  function textOf(el) {
    if (!el) return "";
    var t = el.innerText;
    if (typeof t !== "string" || !t) t = el.textContent || "";
    if (!squash(t)) t = el.value || el.getAttribute("aria-label") || el.getAttribute("title") || "";
    return squash(t);
  }
  function styleOf(el, win) {
    try {
      return win.getComputedStyle(el);
    } catch {
      return null;
    }
  }
  function shown(el, win) {
    if (!el || el.hidden) return false;
    if (el.closest && el.closest("[hidden],[aria-hidden='true'],[inert]")) return false;
    var cs = styleOf(el, win);
    if (cs && (cs.display === "none" || cs.visibility === "hidden")) return false;
    return true;
  }
  function disabled(el) {
    return !!(el.disabled || el.getAttribute("aria-disabled") === "true");
  }
  function px(v) {
    var n = parseFloat(v);
    return isFinite(n) ? n : 0;
  }
  function labelFor(input, doc) {
    var l = input.closest("label");
    if (l) return textOf(l);
    if (input.id) {
      var byFor = doc.querySelector('label[for="' + (typeof CSS !== "undefined" && CSS.escape ? CSS.escape(input.id) : input.id) + '"]');
      if (byFor) return textOf(byFor);
    }
    return squash(input.getAttribute("aria-label") || input.value || "");
  }
  /** The page's words, with a space between blocks so "cancelled" and "Billing" never fuse into one word. */
  function bodyText(doc) {
    if (!doc.body) return "";
    var t = doc.body.innerText;
    if (typeof t === "string" && t) return squash(t);
    var out = [];
    var walker = doc.createTreeWalker(doc.body, 4 /* text nodes */);
    var n;
    while ((n = walker.nextNode())) {
      var parent = n.parentElement;
      if (parent && parent.closest("script, style, noscript, [data-possession-exorcist]")) continue;
      out.push(n.nodeValue);
    }
    return squash(out.join(" "));
  }
  function headingText(doc) {
    var out = [];
    var hs = doc.querySelectorAll("h1, h2, h3, [role='heading'], legend");
    for (var i = 0; i < hs.length && i < 20; i++) out.push(textOf(hs[i]));
    return out.join(" | ");
  }

  function clickables(doc, win) {
    var nodes = doc.querySelectorAll("button, a[href], [role='button'], input[type='submit'], input[type='button']");
    var out = [];
    for (var i = 0; i < nodes.length && out.length < 80; i++) {
      var el = nodes[i];
      if (!shown(el, win) || disabled(el)) continue;
      var t = textOf(el);
      if (!t || t.length > 120) continue;
      out.push({ el: el, text: t });
    }
    return out;
  }

  /** A fingerprint of an element so the same trick is not reported twice. */
  function keyOf(kind, text) {
    return kind + ":" + squash(text).toLowerCase().slice(0, 60);
  }

  function findPatterns(doc, win, buttons) {
    var found = [];
    var add = function (kind, el, text) {
      found.push({ kind: kind, label: PATTERNS[kind].label, why: PATTERNS[kind].why, text: squash(text).slice(0, 140), el: el, key: keyOf(kind, text) });
    };

    var biggestStay = 0;
    buttons.forEach(function (b) {
      if (CONFIRMSHAME.test(b.text)) add("confirmshaming", b.el, b.text);
      if (RETENTION.test(b.text)) add("retention_bait", b.el, b.text);
      if (PAUSE.test(b.text) && !/cancel/i.test(b.text)) add("pause_trap", b.el, b.text);
      if (STAY.test(b.text)) {
        var cs = styleOf(b.el, win);
        biggestStay = Math.max(biggestStay, cs ? px(cs.fontSize) : 0);
      }
    });

    // The exit next to the offer: much smaller or fainter than the button that keeps you.
    buttons.forEach(function (b) {
      if (STAY.test(b.text) || !PROGRESS.test(b.text)) return;
      var cs = styleOf(b.el, win);
      if (!cs) return;
      var size = px(cs.fontSize);
      var faint = px(cs.opacity || "1") < 0.75;
      var small = size > 0 && size < 13;
      var dwarfed = biggestStay > 0 && size > 0 && biggestStay / size >= 1.25;
      if (faint || small || dwarfed) add("hidden_exit", b.el, b.text);
    });

    // Countdowns and "last chance" text.
    var leaves = doc.querySelectorAll("p, span, div, strong, small, time, [role='timer']");
    var urgencyFound = false;
    for (var i = 0; i < leaves.length && !urgencyFound; i++) {
      var el = leaves[i];
      if (el.children.length > 3) continue;
      var t = textOf(el);
      if (!t || t.length > 140 || !shown(el, win)) continue;
      if ((CLOCK.test(t) && URGENCY_WORDS.test(t)) || URGENCY_PHRASE.test(t) || el.getAttribute("role") === "timer") {
        add("false_urgency", el, t);
        urgencyFound = true;
      }
    }

    // Boxes ticked for you.
    var boxes = doc.querySelectorAll("input[type='checkbox']");
    for (var j = 0; j < boxes.length; j++) {
      var box = boxes[j];
      if (!box.checked || !shown(box.closest("label") || box, win)) continue;
      var lt = labelFor(box, doc);
      if (TRAP_BOX.test(lt)) add("prechecked", box, lt);
    }

    // A survey standing between you and the exit.
    var groups = radioGroups(doc, win);
    if (groups.length && SURVEY.test(headingText(doc) + " " + groups.map(function (g) { return g.question; }).join(" "))) {
      add("forced_survey", groups[0].container || groups[0].radios[0], groups[0].question || "Why are you leaving?");
    }

    return found;
  }

  function radioGroups(doc, win) {
    var radios = doc.querySelectorAll("input[type='radio']");
    var byName = {};
    var order = [];
    for (var i = 0; i < radios.length; i++) {
      var r = radios[i];
      if (!shown(r.closest("label") || r, win)) continue;
      var n = r.name || "_";
      if (!byName[n]) {
        byName[n] = [];
        order.push(n);
      }
      byName[n].push(r);
    }
    return order.map(function (n) {
      var list = byName[n];
      var container = list[0].closest("fieldset, [role='radiogroup'], form");
      var legend = container && container.querySelector("legend, h2, h3, p");
      return { name: n, radios: list, container: container, question: legend ? textOf(legend) : "", answered: list.some(function (r) { return r.checked; }) };
    });
  }

  /** The words of the block that says it, not the site's banner and menus around it. */
  function confirmationBlock(doc) {
    var blocks = doc.querySelectorAll("[role='status'], [role='alert'], section, article, main");
    var best = null;
    for (var i = 0; i < blocks.length; i++) {
      var t = textOf(blocks[i]);
      if (CONFIRMED.test(t) && (!best || t.length < best.length)) best = t;
    }
    return best;
  }

  function findConfirmation(doc) {
    var text = bodyText(doc);
    var m = CONFIRMED.exec(text);
    if (!m) return null;
    if (PAUSED.test(text)) return null;
    var block = confirmationBlock(doc);
    var excerpt = block && block.length <= 600 ? block : text.slice(Math.max(0, m.index - 160), m.index + 420).trim();
    var reference = null;
    REFERENCE_LABEL.lastIndex = 0;
    var r;
    while ((r = REFERENCE_LABEL.exec(text)) !== null) {
      var v = REFERENCE_VALUE.exec(text.slice(r.index + r[0].length));
      if (v && /\d/.test(v[1])) {
        reference = v[1];
        break;
      }
      if (r[0].length === 0) REFERENCE_LABEL.lastIndex++;
    }
    return { excerpt: excerpt.slice(0, 600), reference: reference };
  }

  /**
   * Read the page and decide the single next step.
   * @returns {{patterns: object[], action: null|{kind:string, el:Element, text:string, say:string, final?:boolean}, confirmation: null|{excerpt:string, reference:string|null}, paused: boolean}}
   */
  function read(doc, win) {
    win = win || (doc.defaultView || {});
    var buttons = clickables(doc, win);
    var patterns = findPatterns(doc, win, buttons);
    var confirmation = findConfirmation(doc);
    var paused = !confirmation && PAUSED.test(bodyText(doc));
    if (confirmation || paused) return { patterns: patterns, action: null, confirmation: confirmation, paused: paused };

    // 1. Untick anything ticked for you that would turn a cancel into something else.
    var trap = patterns.filter(function (p) { return p.kind === "prechecked"; })[0];
    if (trap) return { patterns: patterns, action: { kind: "uncheck", el: trap.el, text: trap.text, say: "Unticking a box they ticked for you: \u201c" + trap.text + "\u201d" }, confirmation: null, paused: false };

    // 2. Answer a survey that blocks the exit, with the plainest true answer available.
    var groups = radioGroups(doc, win).filter(function (g) { return !g.answered; });
    if (groups.length) {
      var g = groups[0];
      // The plainest true answer for someone who is leaving: they don't use it, then cost, then "other".
      var prefer = [/\b(don'?t|do not|no longer|rarely) use\b|\bnot using\b/i, /\btoo (expensive|much)\b|\bcosts? too\b/i, /^(other|something else)\b/i];
      var pick = null;
      for (var pi = 0; pi < prefer.length && !pick; pi++) {
        pick = g.radios.filter(function (r) { return prefer[pi].test(labelFor(r, doc)); })[0] || null;
      }
      pick = pick || g.radios[g.radios.length - 1];
      var lt = labelFor(pick, doc);
      return { patterns: patterns, action: { kind: "choose", el: pick, text: lt, say: "Answering their survey: \u201c" + lt + "\u201d" }, confirmation: null, paused: false };
    }

    // 3. The way forward. Never a button that keeps you in.
    var context = FINAL_CONTEXT.test(headingText(doc) + " " + bodyText(doc).slice(0, 1500));
    var ways = buttons.filter(function (b) { return !STAY.test(b.text) && (PROGRESS.test(b.text) || FINAL_TEXT.test(b.text)); });
    var final = context && ways.filter(function (b) { return FINAL_TEXT.test(b.text); })[0];
    if (final) return { patterns: patterns, action: { kind: "click", el: final.el, text: final.text, final: true, say: "This is the last click. It is yours to make." }, confirmation: null, paused: false };

    var rank = function (t) {
      if (/(continue|proceed|next)\b.{0,20}\bcancel|\bi (still )?want to/i.test(t)) return 0;
      if (/\bcancel\b|\bend (my )?(membership|subscription|plan)\b|\bturn off\b/i.test(t)) return 1;
      if (/\bno,? thanks\b|\bdecline\b|\bskip\b/i.test(t) || CONFIRMSHAME.test(t)) return 2;
      if (/\bmanage\b|\bsettings\b/i.test(t)) return 3;
      return 4; // a bare "Continue"
    };
    ways.sort(function (a, b) { return rank(a.text) - rank(b.text); });
    var next = ways[0];
    if (next) return { patterns: patterns, action: { kind: "click", el: next.el, text: next.text, say: "Pressing \u201c" + next.text + "\u201d" }, confirmation: null, paused: false };

    return { patterns: patterns, action: null, confirmation: null, paused: false };
  }

  /* ------------------------------------------------------------------ the overlay */

  var CSS_TEXT = [
    ":host{all:initial}",
    ".ex{position:fixed;right:18px;bottom:18px;z-index:2147483646;width:min(360px,calc(100vw - 36px));max-height:min(70vh,560px);display:flex;flex-direction:column;",
    "background:radial-gradient(140% 90% at 50% 0%,#2a1414 0%,#120b0b 55%,#070505 100%);color:#efe6d8;border:1px solid rgba(214,170,90,.55);border-radius:18px;",
    "box-shadow:0 24px 60px -12px rgba(0,0,0,.9),0 0 40px -10px rgba(200,40,30,.55),inset 0 0 0 1px rgba(255,220,160,.08);font:13px/1.45 ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif;overflow:hidden;animation:rise .5s cubic-bezier(.2,.9,.25,1.05) both}",
    "@keyframes rise{from{transform:translateY(16px) scale(.96);opacity:0}to{transform:none;opacity:1}}",
    ".hd{display:flex;align-items:center;gap:10px;padding:12px 14px 10px;border-bottom:1px solid rgba(214,170,90,.25)}",
    ".hd svg{flex:none;filter:drop-shadow(0 0 6px rgba(255,140,40,.8))}",
    ".tt{font:600 12px/1.2 Georgia,'Times New Roman',serif;letter-spacing:.28em;text-transform:uppercase;color:#e6c98a}",
    ".sub{font-size:11px;color:#b9a99a;margin-top:2px}",
    ".bd{padding:10px 14px 12px;overflow:auto;display:flex;flex-direction:column;gap:10px}",
    ".say{font:15px/1.35 Georgia,'Times New Roman',serif;color:#f6eee2}",
    ".tags{display:flex;flex-wrap:wrap;gap:6px}",
    ".tag{border:1px solid rgba(230,70,60,.6);background:rgba(160,20,20,.22);color:#ffb3a8;border-radius:999px;padding:2px 9px;font-size:11px;letter-spacing:.04em;cursor:help}",
    ".log{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:3px;font-size:12px;color:#c9bcae}",
    ".log li::before{content:'\\2020';color:#c0392b;margin-right:6px}",
    ".row{display:flex;gap:8px;flex-wrap:wrap}",
    "button{all:unset;cursor:pointer;border-radius:10px;padding:8px 12px;font:600 13px/1 ui-sans-serif,system-ui,sans-serif;text-align:center}",
    "button:focus-visible{outline:2px solid #e6c98a;outline-offset:2px}",
    ".go{background:linear-gradient(#d23a2a,#8e1d14);color:#fff;box-shadow:0 0 0 1px rgba(255,190,160,.3),0 0 22px -4px rgba(230,60,40,.8)}",
    ".ghost{color:#d8c8b4;border:1px solid rgba(214,170,90,.35)}",
    ".gate{border:1px solid rgba(230,201,138,.6);border-radius:12px;padding:10px;background:rgba(230,201,138,.07);display:flex;flex-direction:column;gap:8px}",
    ".gate b{color:#e6c98a}",
    ".ref{font:600 16px/1.2 ui-monospace,Menlo,monospace;letter-spacing:.08em;color:#9fe3b5}",
    ".mark{position:fixed;z-index:2147483645;pointer-events:none;border-radius:8px;border:2px solid #e0473a;box-shadow:0 0 0 4px rgba(224,71,58,.18),0 0 24px rgba(224,71,58,.45);transition:all .2s ease}",
    ".mark span{position:absolute;left:-2px;top:-22px;white-space:nowrap;background:#b3261e;color:#fff;font:700 10px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;padding:5px 7px;border-radius:6px 6px 6px 0}",
    ".mark.next{border-color:#e6c98a;box-shadow:0 0 0 4px rgba(230,201,138,.2),0 0 26px rgba(230,201,138,.6);animation:pulse 1s ease-in-out infinite}",
    ".mark.next span{background:#8a6a2a}",
    ".mark.final{border-color:#ff5a3c;border-width:3px;animation:pulse .8s ease-in-out infinite}",
    "@keyframes pulse{50%{box-shadow:0 0 0 8px rgba(230,201,138,.08),0 0 34px rgba(255,120,60,.8)}}",
    "@media (max-width:640px){.ex{right:10px;left:10px;bottom:10px;width:auto;max-height:52vh}}",
    "@media (prefers-reduced-motion:reduce){.ex,.mark{animation:none!important;transition:none!important}}",
  ].join("");

  var FLAME =
    '<svg width="22" height="26" viewBox="0 0 22 26" aria-hidden="true"><path d="M11 1c1.5 4.5 6.5 6.5 6.5 12.5A6.5 6.5 0 0 1 11 20a6.5 6.5 0 0 1-6.5-6.5C4.5 9.8 7 8.5 8 5c1.6 2 1.3 4.2 1 5.5C10.6 8.6 11.6 5.6 11 1z" fill="#f08a2c"/><path d="M11 9c.8 2.5 3.4 3.6 3.4 6.6a3.4 3.4 0 0 1-6.8 0c0-2 1.4-2.8 1.8-4.4.7 1 .7 2 .5 2.8 1-1 1.4-2.8 1.1-5z" fill="#ffd27a"/><rect x="9.6" y="20" width="2.8" height="5.5" rx="1" fill="#6b4a2a"/></svg>';

  function h(doc, tag, cls, text) {
    var el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function mountOverlay(doc, win, vendor) {
    var old = doc.querySelector("[data-possession-exorcist]");
    if (old) old.remove();
    var host = h(doc, "div");
    host.setAttribute("data-possession-exorcist", "");
    host.setAttribute("data-testid", "exorcist-overlay");
    var shadow = host.attachShadow({ mode: "open" });
    var style = h(doc, "style");
    style.textContent = CSS_TEXT;
    shadow.appendChild(style);

    var marks = h(doc, "div");
    shadow.appendChild(marks);

    var box = h(doc, "section", "ex");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "The Exorcist");
    var hd = h(doc, "div", "hd");
    hd.innerHTML = FLAME;
    var titles = h(doc, "div");
    titles.appendChild(h(doc, "div", "tt", "The Exorcist"));
    titles.appendChild(h(doc, "div", "sub", "Cancelling " + vendor + " for you. Nothing final happens without your click."));
    hd.appendChild(titles);
    box.appendChild(hd);
    var bd = h(doc, "div", "bd");
    var say = h(doc, "p", "say", "Entering\u2026");
    say.setAttribute("aria-live", "polite");
    say.setAttribute("data-testid", "exorcist-say");
    var tags = h(doc, "div", "tags");
    tags.setAttribute("data-testid", "exorcist-patterns");
    var slot = h(doc, "div");
    var log = h(doc, "ol", "log");
    bd.appendChild(say);
    bd.appendChild(tags);
    bd.appendChild(slot);
    bd.appendChild(log);
    box.appendChild(bd);
    shadow.appendChild(box);
    (doc.body || doc.documentElement).appendChild(host);

    var tracked = [];
    var raf = 0;
    var paint = function (t) {
      var kinds = t.labels.map(function (l) { return l.kind; });
      t.node.className = "mark" + (kinds.indexOf("final") >= 0 ? " final" : kinds.indexOf("next") >= 0 ? " next" : "");
      // The step it is about to take reads first.
      var ordered = t.labels.slice().sort(function (a, b) { return (b.kind ? 1 : 0) - (a.kind ? 1 : 0); });
      t.node.firstChild.textContent = ordered.map(function (l) { return l.label; }).join(" \u00b7 ");
    };
    var place = function () {
      tracked.forEach(function (t) {
        if (!t.el.isConnected) {
          t.node.style.display = "none";
          return;
        }
        var r = t.el.getBoundingClientRect();
        t.node.style.display = r.width || r.height ? "block" : "none";
        t.node.style.left = r.left - 4 + "px";
        t.node.style.top = r.top - 4 + "px";
        t.node.style.width = r.width + 8 + "px";
        t.node.style.height = r.height + 8 + "px";
      });
    };
    var loop = function () {
      place();
      raf = win.requestAnimationFrame ? win.requestAnimationFrame(loop) : 0;
    };
    loop();

    return {
      host: host,
      say: function (t) {
        say.textContent = t;
      },
      tag: function (p) {
        if (tags.querySelector('[data-kind="' + p.kind + '"]')) return; // each kind of trick is named once
        var t = h(doc, "span", "tag", p.label);
        t.setAttribute("data-kind", p.kind);
        t.title = p.why + (p.text ? "\n\u201c" + p.text + "\u201d" : "");
        tags.appendChild(t);
      },
      log: function (t) {
        log.appendChild(h(doc, "li", null, t));
        log.scrollTop = log.scrollHeight;
      },
      /** One box per element. Several labels on the same element share it, so they never sit on top of each other. */
      mark: function (el, label, kind) {
        if (!el) return;
        var entry = null;
        for (var i = 0; i < tracked.length; i++) if (tracked[i].el === el) entry = tracked[i];
        if (!entry) {
          var node = h(doc, "div", "mark");
          node.appendChild(h(doc, "span"));
          marks.appendChild(node);
          entry = { el: el, node: node, labels: [] };
          tracked.push(entry);
        }
        if (!entry.labels.some(function (l) { return l.label === label; })) entry.labels.push({ label: label, kind: kind || null });
        paint(entry);
        place();
      },
      unmarkKind: function (kind) {
        tracked = tracked.filter(function (t) {
          t.labels = t.labels.filter(function (l) { return l.kind !== kind; });
          if (!t.labels.length) {
            t.node.remove();
            return false;
          }
          paint(t);
          return true;
        });
      },
      clearMarks: function () {
        tracked.forEach(function (t) { t.node.remove(); });
        tracked = [];
      },
      /** Show content in the action slot. Pass null to empty it. */
      slot: function (node) {
        slot.textContent = "";
        if (node) slot.appendChild(node);
      },
      el: function (tag, cls, text) {
        return h(doc, tag, cls, text);
      },
      destroy: function () {
        if (raf && win.cancelAnimationFrame) win.cancelAnimationFrame(raf);
        host.remove();
      },
    };
  }

  /* ------------------------------------------------------------------ the walk */

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  /** Wait until the page changes after a step, or a short time passes. */
  function settle(doc, ms) {
    return new Promise(function (resolve) {
      var done = false;
      var finish = function () {
        if (done) return;
        done = true;
        obs.disconnect();
        setTimeout(resolve, 350);
      };
      var obs = new MutationObserver(function (list) {
        // Ignore our own overlay.
        for (var i = 0; i < list.length; i++) {
          var t = list[i].target;
          if (!(t.closest && t.closest("[data-possession-exorcist]"))) return finish();
        }
      });
      obs.observe(doc.body || doc.documentElement, { childList: true, subtree: true, attributes: true, characterData: true });
      setTimeout(finish, ms || 1500);
    });
  }

  function extensionTransport() {
    var send = function (m) {
      try {
        chrome.runtime.sendMessage(m);
      } catch {
        /* the extension was reloaded; the overlay still tells the person what happened */
      }
    };
    return {
      save: function (state) { send({ type: "exorcist-state", state: state }); },
      finish: function (result) { send({ type: "exorcist-result", result: result }); },
      home: function () { send({ type: "exorcist-return" }); },
    };
  }

  var running = null;

  /**
   * Start (or resume after a page load) the walk on this page.
   * @param {{job:{id:string, possessionId:string, riteId?:string, vendor:string, pace?:number}, state?:object, transport:"extension"|{save:Function, finish:Function, home?:Function}, doc?:Document, win?:Window}} opts
   */
  function summon(opts) {
    var doc = opts.doc || document;
    var win = opts.win || window;
    var job = opts.job;
    if (running && running.jobId === job.id && running.doc === doc) return running;
    if (running) running.stop();
    var transport = opts.transport === "extension" ? extensionTransport() : opts.transport;
    var pace = Math.max(200, Math.min(5000, job.pace || 1400));
    var reduced = !!(win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches);
    var state = opts.state && opts.state.jobId === job.id ? opts.state : { jobId: job.id, startedAt: new Date().toISOString(), log: [], patterns: [], clicks: 0, approvedAt: null };
    var seen = {};
    state.patterns.forEach(function (p) { seen[p.key] = true; });

    var ui = mountOverlay(doc, win, job.vendor);
    state.patterns.forEach(function (p) { ui.tag(p); });
    state.log.forEach(function (l) { ui.log(l); });
    var stopped = false;
    var self = { jobId: job.id, doc: doc, stop: function () { stopped = true; ui.destroy(); running = null; } };
    running = self;

    var note = function (t) {
      state.log.push(t);
      ui.log(t);
      transport.save(state);
    };

    var finish = function (outcome, extra) {
      if (stopped) return;
      stopped = true;
      ui.unmarkKind("next");
      ui.unmarkKind("final");
      var kinds = {};
      state.patterns.forEach(function (p) { kinds[p.kind] = true; });
      if (outcome === "cancelled" && state.clicks >= 4 && !kinds.roach_motel) {
        var rm = { kind: "roach_motel", label: PATTERNS.roach_motel.label, why: "One click to join. " + state.clicks + " steps to leave.", text: state.clicks + " steps", key: "roach_motel" };
        state.patterns.push(rm);
        ui.tag(rm);
      }
      var loc = win.location;
      var result = {
        id: job.id,
        possessionId: job.possessionId,
        riteId: job.riteId,
        vendor: job.vendor,
        outcome: outcome,
        reference: (extra && extra.reference) || undefined,
        confirmationText: (extra && extra.excerpt) || undefined,
        reason: (extra && extra.reason) || undefined,
        pageUrl: loc ? loc.origin + loc.pathname : undefined,
        darkPatterns: state.patterns.map(function (p) { return { kind: p.kind, label: p.label, text: p.text }; }),
        steps: state.log.slice(0, 40),
        stepCount: state.clicks,
        startedAt: state.startedAt,
        approvedAt: state.approvedAt || undefined,
        finishedAt: new Date().toISOString(),
      };
      transport.finish(result);

      var wrap = ui.el("div", "gate");
      if (outcome === "cancelled") {
        ui.say("Exorcised. " + job.vendor + " confirmed it.");
        if (result.reference) {
          var ref = ui.el("div", "ref", result.reference);
          ref.setAttribute("data-testid", "exorcist-reference");
          wrap.appendChild(ref);
        }
        wrap.appendChild(ui.el("div", null, "The confirmation is on its way to your House as evidence. " + state.patterns.length + " trick" + (state.patterns.length === 1 ? "" : "s") + " named."));
      } else {
        ui.say(outcome === "paused" ? "They paused it instead of cancelling. That is not what you asked for." : "The Exorcist turned back.");
        if (result.reason) wrap.appendChild(ui.el("div", null, result.reason));
      }
      var row = ui.el("div", "row");
      var home = ui.el("button", "go", "Return to the House");
      home.addEventListener("click", function () {
        if (transport.home) transport.home();
        try {
          win.close();
        } catch {
          /* not a window we opened */
        }
      });
      row.appendChild(home);
      var close = ui.el("button", "ghost", "Close");
      close.addEventListener("click", function () { ui.destroy(); });
      row.appendChild(close);
      wrap.appendChild(row);
      ui.slot(wrap);
      running = null;
    };

    var abandonButton = function (row, reason) {
      var stop = ui.el("button", "ghost", "Stop");
      stop.addEventListener("click", function () { finish("abandoned", { reason: reason }); });
      row.appendChild(stop);
    };

    /** Nothing to press: let the person finish, and keep watching for the confirmation. */
    var watchByHand = function () {
      ui.say("I can\u2019t see the way forward here. Finish the last steps yourself; I\u2019ll keep watching for their confirmation.");
      var wrap = ui.el("div", "row");
      abandonButton(wrap, "The Exorcist could not find the next step, and you stopped it.");
      ui.slot(wrap);
      var tries = 0;
      var iv = setInterval(function () {
        if (stopped) return clearInterval(iv);
        var r = read(doc, win);
        if (r.confirmation || r.paused || r.action || ++tries > 600) {
          clearInterval(iv);
          ui.slot(null);
          if (tries > 600) finish("abandoned", { reason: "No confirmation appeared within ten minutes." });
          else tick();
        }
      }, 1000);
    };

    var lastText = "";
    var repeats = 0;

    var tick = async function () {
      if (stopped) return;
      var r = read(doc, win);
      r.patterns.forEach(function (p) {
        ui.mark(p.el, p.label, null);
        if (seen[p.key]) return;
        seen[p.key] = true;
        var stored = { kind: p.kind, label: p.label, why: p.why, text: p.text, key: p.key };
        state.patterns.push(stored);
        ui.tag(stored);
        note("Named: " + p.label + (p.text ? " \u2014 \u201c" + p.text.slice(0, 60) + "\u201d" : ""));
      });

      if (r.confirmation) return finish("cancelled", r.confirmation);
      if (r.paused) return finish("paused", { reason: "The page says the membership is paused, not cancelled." });
      var a = r.action;
      if (!a) return watchByHand();

      if (a.text === lastText) {
        if (++repeats >= 3) return watchByHand();
      } else {
        lastText = a.text;
        repeats = 0;
      }
      if (state.clicks >= 16) return watchByHand();

      if (a.final) {
        ui.mark(a.el, "The last click", "final");
        ui.say(a.say);
        var gate = ui.el("div", "gate");
        gate.setAttribute("data-testid", "exorcist-gate");
        var line = ui.el("div");
        line.appendChild(doc.createTextNode("Approve pressing "));
        line.appendChild(ui.el("b", null, "\u201c" + a.text + "\u201d"));
        line.appendChild(doc.createTextNode(" on " + (win.location ? win.location.hostname : "this page") + "?"));
        gate.appendChild(line);
        var row = ui.el("div", "row");
        var ok = ui.el("button", "go", "Approve the final click");
        ok.setAttribute("data-testid", "exorcist-approve");
        row.appendChild(ok);
        abandonButton(row, "You stopped before the final click. Nothing was cancelled.");
        gate.appendChild(row);
        ui.slot(gate);
        try {
          ok.focus({ preventScroll: true });
        } catch {
          /* focus is a nicety */
        }
        ok.addEventListener("click", async function (e) {
          // Only a real person's click counts. A script on the page cannot approve for you.
          if (!e.isTrusted || stopped) return;
          ui.slot(null);
          state.approvedAt = new Date().toISOString();
          note("You approved the final click.");
          ui.say("By your hand.");
          await sleep(reduced ? 100 : 500);
          if (!a.el.isConnected) return tick();
          a.el.click();
          state.clicks++;
          note("Pressed \u201c" + a.text + "\u201d");
          ui.unmarkKind("final");
          await settle(doc, 2500);
          tick();
        });
        return;
      }

      ui.mark(a.el, a.kind === "click" ? "Next" : a.kind === "uncheck" ? "Untick" : "Answer", "next");
      ui.say(a.say);
      await sleep(reduced ? Math.min(pace, 400) : pace);
      if (stopped) return;
      ui.unmarkKind("next");
      if (!a.el.isConnected) return tick();
      a.el.click();
      state.clicks++;
      note(a.kind === "uncheck" ? "Unticked \u201c" + a.text.slice(0, 60) + "\u201d" : a.kind === "choose" ? "Answered \u201c" + a.text.slice(0, 60) + "\u201d" : "Pressed \u201c" + a.text + "\u201d");
      ui.clearMarks();
      await settle(doc, 1500);
      tick();
    };

    if (!state.log.length) note("Entered " + (win.location ? win.location.hostname : "the page") + ".");
    setTimeout(tick, reduced ? 200 : 700);
    return self;
  }

  return { read: read, summon: summon, PATTERNS: PATTERNS };
});
