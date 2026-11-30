"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as React from "react";
import { CertificateActions } from "@/components/certificate/certificate-dialog";
import { CertificateSvg } from "@/components/certificate/certificate-svg";
import { buttonVariants } from "@/components/ui/button";
import { decodeCertificate } from "@/lib/engine/certificate";

/** A shared death certificate. Everything on it comes from the link: there is no House, account or server behind it. */
function SharedCertificate() {
  const params = useSearchParams();
  const c = React.useMemo(() => decodeCertificate(params.get("d")), [params]);
  const svg = React.useRef<SVGSVGElement>(null);

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col items-center justify-center gap-6 p-6">
      {c ? (
        <>
          <p className="font-display text-sm uppercase tracking-[0.4em] text-muted-foreground">Here lies a subscription</p>
          <CertificateSvg ref={svg} c={c} className="h-auto w-full rounded-md shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]" />
          <CertificateActions c={c} svg={svg} showOpen={false} />
          <p className="max-w-xl text-center text-sm text-muted-foreground">
            Shared from Possession, which finds what quietly drains your money and walks you out of it. The details are as recorded by the person who shared it.
          </p>
        </>
      ) : (
        <div className="space-y-2 text-center" role="alert">
          <h1 className="font-display text-2xl tracking-wide">This certificate could not be read</h1>
          <p className="text-muted-foreground">The link may be cut short. Ask for it again.</p>
        </div>
      )}
      <Link href="/" className={buttonVariants({ variant: "destructive" })}>
        Find your own feeders
      </Link>
    </main>
  );
}

export default function CertificatePage() {
  return (
    <React.Suspense fallback={null}>
      <SharedCertificate />
    </React.Suspense>
  );
}
