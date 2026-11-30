import Link from "next/link";
import { SampleExorcist } from "@/components/exorcist/sample-exorcist";

/** The sample store: a stand-in vendor with a realistic, trick-filled cancel flow. Nothing here is real or charged. */
export default function DemoStoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-[#0a1020] text-slate-100 [font-family:ui-sans-serif,system-ui,sans-serif] [&_h1]:[font-family:ui-sans-serif,system-ui,sans-serif] [&_h1]:normal-case [&_h1]:tracking-normal [&_h1]:[font-variant:normal]">
      <div className="bg-amber-300/90 px-4 py-1 text-center text-[11px] font-medium text-slate-900">Sample store inside Possession. Nothing here is real, and nothing is ever charged.</div>
      <nav className="flex items-center justify-between border-b border-white/10 px-6 py-3" aria-label="Northwind">
        <Link href="/demo-store/checkout" className="text-lg font-black tracking-[0.18em] text-teal-300">
          NORTHWIND
        </Link>
        <div className="flex items-center gap-5 text-sm text-slate-300">
          <Link href="/demo-store/checkout" className="hover:text-white">
            Plans
          </Link>
          <Link href="/demo-store/account" className="hover:text-white">
            Account
          </Link>
        </div>
      </nav>
      {children}
      <SampleExorcist />
    </div>
  );
}
