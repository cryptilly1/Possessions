"use client";

import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { ActivitySection } from "@/components/sanctum/activity";
import { AppearanceSection } from "@/components/sanctum/appearance";
import { IntegrationsSection } from "@/components/sanctum/integrations";
import { NotificationsSection } from "@/components/sanctum/notifications";
import { PlanSection } from "@/components/sanctum/plan";
import { ProfileSection } from "@/components/sanctum/profile";
import { SecuritySection } from "@/components/sanctum/security";
import { PageHeader } from "@/components/shared/page-header";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const TABS = [
  { id: "profile", label: "Profile" },
  { id: "notifications", label: "Notifications" },
  { id: "security", label: "Security and privacy" },
  { id: "appearance", label: "Appearance" },
  { id: "integrations", label: "Integrations" },
  { id: "activity", label: "Activity" },
  { id: "plan", label: "Plan and usage" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function Sanctum() {
  const params = useSearchParams();
  const router = useRouter();
  const requested = params.get("tab") as TabId | null;
  const tab: TabId = requested && TABS.some((t) => t.id === requested) ? requested : "profile";

  return (
    <>
      <PageHeader kicker="Settings" title="Sanctum" description="Your House, your rules. Profile, privacy, plan and everything in between." />
      <Tabs value={tab} onValueChange={(v) => router.replace(`/sanctum?tab=${v}`, { scroll: false })} className="mb-5">
        <TabsList className="flex-wrap">
          {TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {tab === "profile" && <ProfileSection />}
      {tab === "notifications" && <NotificationsSection />}
      {tab === "security" && <SecuritySection />}
      {tab === "appearance" && <AppearanceSection />}
      {tab === "integrations" && <IntegrationsSection />}
      {tab === "activity" && <ActivitySection />}
      {tab === "plan" && <PlanSection />}
    </>
  );
}

export default function SanctumPage() {
  return (
    <React.Suspense fallback={null}>
      <Sanctum />
    </React.Suspense>
  );
}
