import {
  Bell,
  BookOpen,
  Eye,
  FileSearch,
  Flame,
  Home,
  Mail,
  Puzzle,
  Settings,
  Shield,
  Skull,
  Swords,
  Ghost,
  Cross,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  /** What the thing actually is, shown as a tooltip so the metaphor never costs clarity. */
  meaning: string;
  icon: LucideIcon;
}

export const NAV_PRIMARY: NavItem[] = [
  { href: "/house", label: "The House", meaning: "Overview of everything you own and pay for", icon: Home },
  { href: "/feeders", label: "Feeders", meaning: "Subscriptions and recurring payments", icon: Ghost },
  { href: "/wards", label: "Wards", meaning: "Warranties, licenses and coverage", icon: Shield },
  { href: "/curses", label: "Curses", meaning: "Product recalls matched to your things", icon: Skull },
  { href: "/evidence", label: "Evidence", meaning: "Receipts, contracts and scans", icon: FileSearch },
  { href: "/rituals", label: "Rituals", meaning: "Renewals and reminders", icon: Bell },
  { href: "/graveyard", label: "Graveyard", meaning: "Cancelled subscriptions and money recovered", icon: Cross },
];

/**
 * The Dungeon itself has no sidebar entry: its only door is "Enter the Dungeon" at the top of every page,
 * so going down is always a deliberate step. Its rooms below (Rites) are still listed.
 */
export const NAV_INTEL: NavItem[] = [
  { href: "/dungeon/rites", label: "Rites", meaning: "Proposed actions awaiting your approval", icon: Swords },
  { href: "/haunts", label: "Haunts", meaning: "Detected subscriptions awaiting review", icon: Eye },
  { href: "/seance", label: "Séance", meaning: "Scan your mailbox for receipts and renewals", icon: Mail },
  { href: "/grimoire", label: "Grimoire", meaning: "How to cancel, vendor by vendor", icon: BookOpen },
];

export const NAV_SYSTEM: NavItem[] = [
  { href: "/extension", label: "Extension", meaning: "Browser extension that detects checkouts", icon: Puzzle },
  { href: "/crossing", label: "Crossing", meaning: "First-run checklist", icon: Flame },
  { href: "/sanctum", label: "Sanctum", meaning: "Settings", icon: Settings },
];

export const ALL_NAV: NavItem[] = [...NAV_PRIMARY, ...NAV_INTEL, ...NAV_SYSTEM];

export function isActive(pathname: string, href: string): boolean {
  if (href === "/dungeon") return pathname === "/dungeon";
  return pathname === href || pathname.startsWith(href + "/");
}

