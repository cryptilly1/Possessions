"use client";

import { GraveyardRoom } from "@/components/dungeon/graveyard-room";
import { PageHeader } from "@/components/shared/page-header";

export default function GraveyardPage() {
  return (
    <>
      <PageHeader
        kicker="Cancelled subscriptions and money recovered"
        title="Graveyard"
        description="Every creature you exorcised rests here, with what it cost you and what you took back."
      />
      <GraveyardRoom />
    </>
  );
}
