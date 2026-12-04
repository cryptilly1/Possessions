/**
 * One notice, one hex. CPSC often announces the same recall twice, and the expansion says so:
 *   "Samsung Recalls Galaxy Note7 Smartphones Due to Serious Fire and Burn Hazards"
 *   "Samsung Expands Recall of Galaxy Note7 Smartphones Based on Additional Incidents ..."
 * Each has its own recall number, but for one device it is one hazard, so the House holds one hex.
 *
 * Two records are the same notice when they are about the same product AND one of them is an expansion.
 * Two records with identical titles are the same notice too. Anything else stays separate: an adapter recall
 * and a battery recall on one laptop are two hazards with two remedies, and hiding one is worse than showing both.
 */

/** Words that only frame an announcement ("Recalls", "Expands Recall of"), not the product. */
const FRAMING = new Set(["expands", "expanded", "expansion", "recalls", "recalled", "recall", "announces", "announced", "of", "cpsc", "and", "the", "a", "in"]);

/** Where the product name ends and the hazard or reason begins. */
const CUT = /\b(due to|based on|because of|because|with|for)\b|[;,:]/i;

/** The product a title is about: its name, without the announcement wording or the reason. */
export function productKey(title: string): string {
  const head = title.split(CUT)[0] ?? title;
  return head
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && !FRAMING.has(w))
    .join("");
}

/** True for "Expands", "Expanded", "Expansion": CPSC's word for a notice that widens an earlier one. */
export function isExpansion(title: string): boolean {
  return /\bexpand(s|ed|ing|sion)?\b/i.test(title);
}

/** The whole title with the announcement wording removed, so identical notices read the same. */
export function noticeKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && !FRAMING.has(w))
    .join(" ");
}

interface Notice {
  possessionId: string;
  title: string;
  status: string;
  recallDate?: string;
}

/** Same notice: identical titles, or the same product with one of them an expansion of the other. */
export function sameNotice(a: { title: string }, b: { title: string }): boolean {
  if (noticeKey(a.title) === noticeKey(b.title)) return true;
  return productKey(a.title) !== "" && productKey(a.title) === productKey(b.title) && (isExpansion(a.title) || isExpansion(b.title));
}

/**
 * Merge records that are the same notice on the same possession. Which one stays: the one the user has
 * already dealt with (resolved or dismissed), so a choice is never undone, otherwise the newest announcement.
 * Order is kept otherwise.
 */
export function tidyCurses<T extends Notice>(curses: T[]): T[] {
  // A choice the user already made (resolved, dismissed) wins; otherwise the newest announcement.
  const dealtWith = (c: T) => c.status !== "active";
  const date = (c: T) => (c.recallDate ? Date.parse(c.recallDate) : 0);
  const better = (a: T, b: T) => (dealtWith(a) !== dealtWith(b) ? dealtWith(a) : date(a) > date(b));
  const reps: T[] = [];
  for (const c of curses) {
    const i = reps.findIndex((r) => r.possessionId === c.possessionId && sameNotice(r, c));
    if (i === -1) reps.push(c);
    else if (better(c, reps[i])) reps[i] = c;
  }
  const keep = new Set(reps);
  return curses.filter((c) => keep.has(c));
}
