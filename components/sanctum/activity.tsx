"use client";

import { ActivityTimeline } from "@/components/house/activity-timeline";
import { useHouse } from "@/lib/repo/house-provider";
import { Section } from "./section";

export function ActivitySection() {
  const { snapshot, now } = useHouse();
  return (
    <Section title="Activity" description="Everything that has moved in this House, newest first.">
      <ActivityTimeline items={snapshot.activity} now={now} limit={100} />
    </Section>
  );
}
