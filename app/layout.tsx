import type { Metadata, Viewport } from "next";
import { Cinzel, Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { HauntHost } from "@/components/haunt/haunt-host";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";
import "./haunt.css";

const display = Cinzel({ variable: "--font-display", subsets: ["latin"], weight: ["400", "600", "700"] });
const body = Geist({ variable: "--font-body", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Possessions", template: "%s · Possessions" },
  description:
    "A haunted intelligence system for everything that quietly drains your money or leaves you exposed. Subscriptions are feeders. Warranties are wards. Recalls are hexes. You exorcise what should not survive.",
  // Lets the browser extension recognise a Possession House on the tab it is opened over, so it can offer
  // to connect with one click instead of asking for the address.
  other: { "possession-house": "1" },
};

export const viewport: Viewport = {
  themeColor: "#0d0b14",
};

// Hold the page behind a black cover until the approach scene decides whether to play.
// Mirrors the rules in components/haunt/approach.tsx: only the first time this browser opens the app, not for automation, reduced motion or Calm.
const APPROACH_GUARD = `try{var d=document.documentElement,w=navigator.webdriver===true&&location.search.indexOf("haunt")<0,r=matchMedia("(prefers-reduced-motion: reduce)").matches;if(navigator.webdriver===true)d.setAttribute("data-automated","");var f=localStorage.getItem("possession:fright"),s=localStorage.getItem("possession:approach");if(!w&&!r&&f!=="calm"&&!s&&location.pathname.indexOf("/login")!==0&&location.pathname.indexOf("/demo-store")!==0&&location.pathname.indexOf("/certificate")!==0)d.setAttribute("data-approach","pending")}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPROACH_GUARD }} />
      </head>
      <body className="grain">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
          <TooltipProvider delay={300}>{children}</TooltipProvider>
          <HauntHost />
          <Toaster position="bottom-center" />
        </ThemeProvider>
      </body>
    </html>
  );
}
