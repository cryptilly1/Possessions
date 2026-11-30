/** The sample vendor's own memory of your membership. It lives in this browser only. */
const KEY = "northwind:status";

export type NorthwindStatus = "active" | "paused" | "cancelled";

export function northwindStatus(): NorthwindStatus {
  try {
    const v = localStorage.getItem(KEY);
    return v === "paused" || v === "cancelled" ? v : "active";
  } catch {
    return "active";
  }
}

export function setNorthwindStatus(s: NorthwindStatus) {
  try {
    localStorage.setItem(KEY, s);
  } catch {
    // ignore: it is a sample
  }
}

const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export const renewalLabel = (now = new Date()) => fmt(new Date(now.getTime() + 21 * 86_400_000));
