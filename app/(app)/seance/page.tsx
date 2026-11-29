"use client";

import * as React from "react";
import { SeancePanel } from "@/components/seance/seance-panel";
import { PageHeader } from "@/components/shared/page-header";

export default function SeancePage() {
  return (
    <>
      <PageHeader
        kicker="Scan your mailbox for receipts and renewals"
        title="Séance"
        description="Call up what your inbox remembers: the subscriptions you forgot, the trials about to turn into charges."
      />
      <React.Suspense fallback={null}>
        <SeancePanel />
      </React.Suspense>
    </>
  );
}
