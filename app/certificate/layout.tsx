import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Death certificate · Possession",
  description: "A subscription, exorcised. Issued by the Graveyard of Possession.",
  // Each certificate is somebody's own. Shared by link, never listed.
  robots: { index: false, follow: false },
};

export default function CertificateLayout({ children }: { children: React.ReactNode }) {
  return children;
}
