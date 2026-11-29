import { AppShell } from "@/components/chrome/app-shell";
import { HouseProvider } from "@/lib/repo/house-provider";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <HouseProvider>
      <AppShell>{children}</AppShell>
    </HouseProvider>
  );
}
