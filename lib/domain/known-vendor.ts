import type { HouseSnapshot } from "./types";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Is this vendor already a live possession? Matches on name or brand, either containing the other's first word. */
export function ownedVendor(s: Pick<HouseSnapshot, "possessions">, vendor: string): boolean {
  const v = norm(vendor);
  if (!v) return false;
  return s.possessions.some((p) => {
    if (p.status !== "active") return false;
    const name = norm(p.name);
    const brand = norm(p.brand ?? "");
    const first = (x: string) => x.split(" ")[0];
    return name.includes(v) || v.includes(first(name)) || (brand !== "" && (brand.includes(v) || v.includes(brand)));
  });
}

/** Is a haunt for this vendor already waiting for judgment? */
export function queuedVendor(s: Pick<HouseSnapshot, "haunts">, vendor: string): boolean {
  const v = norm(vendor);
  return s.haunts.some((h) => h.status === "pending" && norm(h.vendor ?? "") === v);
}
