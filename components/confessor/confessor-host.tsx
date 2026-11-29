"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import * as React from "react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { latestSnapshot, publishSnapshot } from "@/lib/confessor/snapshot-bridge";
import { useHouseContext } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";
import { ConfessorPanel, type ChatApi, type ConfessorMessage } from "./confessor-panel";

/**
 * One conversation, two surfaces. Everywhere else it is a dock on the right. Inside the Dungeon it
 * is an embedded sheet over the hub, so the two never fight for space. They share the same chat.
 */
export function ConfessorHost() {
  const { snapshot } = useHouseContext();
  const { confessorOpen, closeConfessor, inDungeon, confessorPrompt, clearConfessorPrompt } = useUi();

  // The server never stores a House. Each request carries the latest snapshot the client holds.
  React.useEffect(() => {
    publishSnapshot(snapshot);
  }, [snapshot]);

  const transport = React.useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/confess",
        prepareSendMessagesRequest: ({ messages }) => ({ body: { messages, snapshot: latestSnapshot() } }),
      }),
    [],
  );

  const { messages, status, error, sendMessage, setMessages, stop } = useChat<ConfessorMessage>({ transport });

  const chat: ChatApi = React.useMemo(
    () => ({
      messages,
      status,
      error,
      sendMessage: (m) => sendMessage(m),
      clear: () => setMessages([]),
      stop: () => void stop(),
    }),
    [messages, status, error, sendMessage, setMessages, stop],
  );

  // Mount lazily on first open, then keep the conversation alive while closed.
  const [mounted, setMounted] = React.useState(false);
  if (confessorOpen && !mounted) setMounted(true);

  React.useEffect(() => {
    if (!confessorOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeConfessor();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confessorOpen, closeConfessor]);

  if (!mounted) return null;

  const panel = (
    <ConfessorPanel chat={chat} prompt={confessorPrompt} onPromptHandled={clearConfessorPrompt} onClose={closeConfessor} />
  );

  if (inDungeon) {
    return (
      <Sheet open={confessorOpen} onOpenChange={(o) => !o && closeConfessor()}>
        <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-md" showCloseButton={false}>
          <SheetTitle className="sr-only">The Confessor</SheetTitle>
          <SheetDescription className="sr-only">Ask the Confessor about this investigation.</SheetDescription>
          {panel}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <aside
      className={cn(
        "fixed bottom-0 right-0 top-14 z-40 w-full border-l border-border shadow-2xl transition-transform duration-200 sm:w-[26rem]",
        confessorOpen ? "translate-x-0" : "invisible translate-x-full",
      )}
      aria-hidden={!confessorOpen}
      data-testid="confessor-dock"
    >
      {panel}
    </aside>
  );
}
