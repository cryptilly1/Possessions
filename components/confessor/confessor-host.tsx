"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import * as React from "react";
import { shouldSend } from "@/lib/confessor/dedupe";
import { latestSnapshot, publishSnapshot } from "@/lib/confessor/snapshot-bridge";
import { useHouseContext } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";
import { ConfessorPanel, type ChatApi, type ConfessorMessage } from "./confessor-panel";

/**
 * One conversation, two surfaces. Everywhere else it is a dock on the right. Inside the Dungeon it
 * used to be a sheet; now one floating mirror serves every page. It rises from a miniature at the foot of the page.
 */
export function ConfessorHost() {
  const { snapshot } = useHouseContext();
  const { confessorOpen, closeConfessor, openConfessor, confessorPrompt, clearConfessorPrompt } = useUi();

  // The server never stores a House. Each request carries the latest snapshot the client holds.
  React.useEffect(() => {
    publishSnapshot(snapshot);
  }, [snapshot]);

  const transport = React.useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/confess",
        prepareSendMessagesRequest: ({ messages }) => {
          const current = latestSnapshot();
          // Mailbox finds are saved with the House but never travel to the AI route.
          return { body: { messages, snapshot: current ? { ...current, house: { ...current.house, seance: undefined } } : current } };
        },
      }),
    [],
  );

  const { messages, status, error, sendMessage, setMessages, stop } = useChat<ConfessorMessage>({ transport });

  // Every send passes through here. A question goes out once: not while an answer is still being written,
  // and not twice in a moment (a double trigger from voice, a seeded question, or a stray double click).
  const statusRef = React.useRef(status);
  const lastSent = React.useRef({ text: "", at: 0 });
  React.useEffect(() => {
    statusRef.current = status;
  });
  const guardedSend = React.useCallback(
    (m: { text: string }) => shouldSend(statusRef.current, lastSent.current, m.text, Date.now()) ? ((lastSent.current = { text: m.text, at: Date.now() }), sendMessage(m)) : undefined,
    [sendMessage],
  );

  const chat: ChatApi = React.useMemo(
    () => ({
      messages,
      status,
      error,
      sendMessage: guardedSend,
      clear: () => setMessages([]),
      stop: () => void stop(),
    }),
    [messages, status, error, guardedSend, setMessages, stop],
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

  // The mirror stays in the page for a moment after closing, so it can sink back into the miniature.
  const [shown, setShown] = React.useState(confessorOpen);
  if (confessorOpen && !shown) setShown(true);
  React.useEffect(() => {
    if (confessorOpen) return;
    const t = window.setTimeout(() => setShown(false), 380);
    return () => window.clearTimeout(t);
  }, [confessorOpen]);

  return (
    <>
      <div aria-hidden className="mini-mirror-pool left-1/2 lg:left-[calc(50%+135px)]" data-hidden={confessorOpen} />
      <MiniMirror hidden={confessorOpen} onOpen={() => openConfessor()} />
      {mounted && shown && (
        // Clicking the softened House closes the mirror, like stepping back from the glass.
        <div aria-hidden className="mirror-backdrop" data-open={confessorOpen} data-testid="mirror-backdrop" onClick={closeConfessor} />
      )}
      {mounted && shown && (
        <div
          className="mirror-float fixed bottom-4 left-1/2 z-40 h-[min(88dvh,54rem)] w-[min(32rem,calc(100vw-1.5rem))] overflow-hidden rounded-[1.4rem] lg:left-[calc(50%+135px)]"
          data-open={confessorOpen}
          data-testid="confessor-dock"
        >
          <ConfessorPanel chat={chat} prompt={confessorPrompt} onPromptHandled={clearConfessorPrompt} onClose={closeConfessor} />
        </div>
      )}
    </>
  );
}

/** The mirror, small, at the foot of the page. It rises into the Confessor when touched. */
function MiniMirror({ hidden, onOpen }: { hidden: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Ask the mirror"
      title="Ask the mirror (⌘⇧I)"
      data-hidden={hidden}
      className="mini-mirror fixed bottom-4 left-1/2 z-40 lg:left-[calc(50%+135px)]"
      data-testid="mini-mirror"
    >
      <span className="mini-mirror-glass" />
    </button>
  );
}
