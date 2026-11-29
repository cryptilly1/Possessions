"use client";

import * as React from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Field } from "@/components/shared/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { signOut, useAuthUser } from "@/lib/auth/use-auth-user";
import type { AiCategory } from "@/lib/domain/types";
import { removeEvidenceFiles } from "@/lib/evidence/storage";
import { isJudgeMode } from "@/lib/mode";
import { useHouse } from "@/lib/repo/house-provider";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { Row, Section } from "./section";

const AI_CATEGORIES: { id: AiCategory; label: string; hint: string }[] = [
  { id: "feeders", label: "Feeders", hint: "Subscriptions, costs and renewals" },
  { id: "wards", label: "Wards", hint: "Warranties and coverage" },
  { id: "licenses", label: "Licenses and documents", hint: "Passports, permits, insurance" },
  { id: "curses", label: "Curses", hint: "Recall matches" },
  { id: "dungeon", label: "Dungeon signals", hint: "Vitality, alerts and the House summary" },
];

function AiPrivacy() {
  const { snapshot, apply } = useHouse();
  const privacy = snapshot.house.settings.aiPrivacy;
  const set = (patch: Partial<typeof privacy>) =>
    apply({ type: "house.update", patch: { settings: { ...snapshot.house.settings, aiPrivacy: { ...privacy, ...patch } } } });
  const toggleCat = (id: AiCategory, on: boolean) => {
    const next = on ? [...new Set([...privacy.categories, id])] : privacy.categories.filter((c) => c !== id);
    return set({ categories: next });
  };

  return (
    <Section title="AI privacy" description="What the Confessor may read. The model only ever sees what you allow, and it never saves anything without your confirmation.">
      <Row label="Enable the Confessor" hint="Turn off to stop all AI features that read your House.">
        <Switch checked={privacy.enabled} onCheckedChange={(v) => void set({ enabled: v })} aria-label="Enable the Confessor" />
      </Row>
      {AI_CATEGORIES.map((c) => (
        <Row key={c.id} label={c.label} hint={c.hint}>
          <Switch
            checked={privacy.categories.includes(c.id)}
            disabled={!privacy.enabled}
            onCheckedChange={(v) => void toggleCat(c.id, v)}
            aria-label={`Let the Confessor read ${c.label}`}
          />
        </Row>
      ))}
    </Section>
  );
}

function Account() {
  const user = useAuthUser();
  const [password, setPassword] = React.useState("");
  const [msg, setMsg] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const oauth = user.provider && user.provider !== "email";

  if (isJudgeMode) {
    return (
      <Section title="Account" description="You are in the demo, so there is no account. Your changes stay in this browser.">
        <p className="text-sm text-muted-foreground">Run Possession locally with Supabase to get private, persistent Houses.</p>
      </Section>
    );
  }

  const change = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setMsg({ ok: false, text: "Use at least 8 characters." });
    setBusy(true);
    const { error } = await getSupabaseBrowser().auth.updateUser({ password });
    setBusy(false);
    setMsg(error ? { ok: false, text: error.message } : { ok: true, text: "Password changed." });
    if (!error) setPassword("");
  };

  return (
    <Section title="Account">
      <Row label="Signed in as" hint={oauth ? `Using ${user.provider}` : undefined}>
        <span className="text-sm" data-testid="account-email">{user.email ?? "…"}</span>
      </Row>
      {!oauth && (
        <form onSubmit={change} className="grid max-w-sm gap-3 border-t border-border pt-3" noValidate>
          <Field label="New password" htmlFor="s-pw" error={msg && !msg.ok ? msg.text : undefined}>
            <Input id="s-pw" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {msg?.ok && <p role="status" className="text-xs text-ecto">{msg.text}</p>}
          <div>
            <Button type="submit" variant="outline" disabled={busy || !password}>
              Change password
            </Button>
          </div>
        </form>
      )}
      <Row label="Sign out everywhere" hint="Ends every session on every device.">
        <Button variant="outline" size="sm" onClick={() => void signOut("global")}>
          Sign out everywhere
        </Button>
      </Row>
    </Section>
  );
}

function DataControls() {
  const { snapshot, apply, now, reset } = useHouse();
  const [clearOpen, setClearOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const exportData = () => {
    const payload = { exportedAt: now.toISOString(), note: "Original files are not included. They stay in your private storage.", ...snapshot };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `possession-${snapshot.house.name.toLowerCase().replace(/\W+/g, "-")}-${now.toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const cleanup = async () => {
    const r = await apply({ type: "house.cleanup", olderThanDays: 90 });
    if (r.ok) toast.success("Cleaned up", { description: "Old dismissed, resolved and finished records were removed." });
  };

  const clearAll = async () => {
    setBusy(true);
    try {
      await removeEvidenceFiles(snapshot.evidence.map((e) => e.url));
      const r = await apply({ type: "house.clear" });
      if (r.ok) {
        toast.success("The House is empty");
        setClearOpen(false);
      }
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/account", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: typed }) });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(j.error ?? "Could not delete the account.");
        return;
      }
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full page load clears in-memory state
      window.location.assign("/login");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Your data" description="You own it. Export it, tidy it, or erase it.">
      <Row label="Export everything" hint="A JSON file with every possession, record and setting.">
        <Button variant="outline" size="sm" onClick={exportData}>
          <Download /> Export
        </Button>
      </Row>
      <Row label="Retention cleanup" hint="Remove dismissed haunts, lifted curses, finished rites and activity older than 90 days.">
        <Button variant="outline" size="sm" onClick={() => void cleanup()}>
          Clean up
        </Button>
      </Row>
      <Row label={isJudgeMode ? "Restore the demo" : "Delete House data"} hint={isJudgeMode ? "Puts the demo story back exactly as it began." : "Removes every possession, document and record. The House and your account stay."}>
        {isJudgeMode ? (
          <Button variant="outline" size="sm" onClick={() => void reset()}>
            Reset demo
          </Button>
        ) : (
          <Button variant="destructive" size="sm" onClick={() => setClearOpen(true)}>
            Delete data
          </Button>
        )}
      </Row>
      {!isJudgeMode && (
        <Row label="Delete account" hint="Permanently deletes your account, your House and every stored file.">
          <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
            Delete account
          </Button>
        </Row>
      )}

      <ConfirmDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        title="Delete all House data?"
        description="Every feeder, ward, license, document, ritual, rite and record will be removed for good. Export first if you want a copy."
        confirmLabel="Delete everything"
        destructive
        busy={busy}
        onConfirm={clearAll}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={(o) => {
          setDeleteOpen(o);
          if (!o) setTyped("");
        }}
        title="Delete your account?"
        description={
          <span className="block space-y-3">
            <span className="block">This permanently deletes your account, your House and all stored files. It cannot be undone.</span>
            <label className="block text-xs">
              Type <b>DELETE</b> to confirm
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} className="mt-1" aria-label="Type DELETE to confirm" autoComplete="off" />
            </label>
          </span>
        }
        confirmLabel="Delete my account"
        destructive
        busy={busy || typed !== "DELETE"}
        onConfirm={deleteAccount}
      />
    </Section>
  );
}

export function SecuritySection() {
  return (
    <div className="space-y-4">
      <Account />
      <AiPrivacy />
      <DataControls />
    </div>
  );
}
