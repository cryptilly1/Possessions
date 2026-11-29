"use client";

import * as React from "react";
import { Loader2, Mic, MicOff, Send, Trash2, Volume2, VolumeX, X } from "lucide-react";
import type { UIMessage } from "ai";
import { Button } from "@/components/ui/button";
import { SUGGESTED_INTENTS } from "@/lib/confessor/canned";
import { PAGES, type Navigation, type PageKey, type Proposal } from "@/lib/confessor/toolkit";
import { cn } from "@/lib/utils";
import { NavigateButton, ProposalCard } from "./proposal-card";
import { speak, stopSpeaking, useDictation, voiceSupported } from "./voice";

export type ConfessorMessage = UIMessage<unknown, { proposal: Proposal; navigate: Navigation }>;

export interface ChatApi {
  messages: ConfessorMessage[];
  status: "submitted" | "streaming" | "ready" | "error";
  error?: Error;
  sendMessage: (m: { text: string }) => void | Promise<void>;
  clear: () => void;
  stop: () => void;
}

const isProposal = (v: unknown): v is Proposal => !!v && typeof v === "object" && (v as Proposal).type === "proposal";
const isNavigate = (v: unknown): v is Navigation => !!v && typeof v === "object" && (v as Navigation).type === "navigate";

function Parts({ message }: { message: ConfessorMessage }) {
  return (
    <>
      {message.parts.map((part, i) => {
        if (part.type === "text") {
          return part.text ? (
            <p key={i} className="whitespace-pre-wrap">
              {part.text}
            </p>
          ) : null;
        }
        if (part.type === "data-proposal") return isProposal(part.data) ? <ProposalCard key={i} proposal={part.data} /> : null;
        if (part.type === "data-navigate") return isNavigate(part.data) ? <NavigateButton key={i} nav={part.data} className="mr-1.5 mt-2" /> : null;
        if (part.type.startsWith("tool-")) {
          const tp = part as { state?: string; output?: unknown; input?: { page?: string } };
          if (part.type === "tool-navigate") {
            // Client-rendered tool: the button comes straight from the model's input.
            const page = tp.input?.page as PageKey | undefined;
            return page && page in PAGES ? (
              <NavigateButton key={i} nav={{ type: "navigate", label: page.replace("_", " "), href: PAGES[page] }} className="mr-1.5 mt-2" />
            ) : null;
          }
          if (tp.state === "output-available") {
            if (isProposal(tp.output)) return <ProposalCard key={i} proposal={tp.output} />;
            if (isNavigate(tp.output)) return <NavigateButton key={i} nav={tp.output} className="mr-1.5 mt-2" />;
            return null;
          }
          if (tp.state === "output-error") return null;
          return (
            <p key={i} className="flex items-center gap-1.5 text-xs italic text-muted-foreground">
              <Loader2 className="size-3 animate-spin" /> Consulting the House…
            </p>
          );
        }
        return null;
      })}
    </>
  );
}

export function ConfessorPanel({
  chat,
  prompt,
  onPromptHandled,
  onClose,
  className,
}: {
  chat: ChatApi;
  prompt: string | null;
  onPromptHandled: () => void;
  onClose: () => void;
  className?: string;
}) {
  const [input, setInput] = React.useState("");
  const [voiceOn, setVoiceOn] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const bottomRef = React.useRef<HTMLDivElement>(null);
  const busy = chat.status === "submitted" || chat.status === "streaming";
  const [canDictate] = React.useState(() => voiceSupported());

  const dictation = useDictation((text, final) => {
    setInput(text);
    if (final) inputRef.current?.focus();
  });

  const send = React.useCallback(
    (text: string) => {
      const t = text.trim();
      if (!t || busy) return;
      stopSpeaking();
      void chat.sendMessage({ text: t });
      setInput("");
    },
    [chat, busy],
  );

  // "Ask the Confessor" buttons elsewhere seed a question. Send it once the panel is free.
  React.useEffect(() => {
    if (prompt && !busy) {
      void chat.sendMessage({ text: prompt.slice(0, 2000) });
      onPromptHandled();
    }
  }, [prompt, busy, chat, onPromptHandled]);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [chat.messages, chat.status]);

  // Read the finished answer aloud, only if the user turned voice on.
  const lastStatus = React.useRef(chat.status);
  React.useEffect(() => {
    if (voiceOn && lastStatus.current !== "ready" && chat.status === "ready") {
      const last = [...chat.messages].reverse().find((m) => m.role === "assistant");
      const text = last?.parts.filter((p) => p.type === "text").map((p) => (p as { text: string }).text).join(" ");
      if (text) speak(text);
    }
    lastStatus.current = chat.status;
  }, [chat.status, chat.messages, voiceOn]);

  const empty = chat.messages.length === 0;

  return (
    <section className={cn("flex h-full min-h-0 flex-col bg-card", className)} aria-label="The Confessor">
      <header className="flex items-center gap-1 border-b border-border px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base tracking-[0.15em]">THE CONFESSOR</h2>
          <p className="text-xs text-muted-foreground">Confess a purchase. Ask what the House knows.</p>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={voiceOn ? "Turn spoken answers off" : "Read answers aloud"}
          aria-pressed={voiceOn}
          title={voiceOn ? "Spoken answers on" : "Spoken answers off"}
          onClick={() => {
            setVoiceOn((v) => !v);
            stopSpeaking();
          }}
        >
          {voiceOn ? <Volume2 /> : <VolumeX />}
        </Button>
        {!empty && (
          <Button variant="ghost" size="icon-sm" aria-label="Clear conversation" title="Clear" onClick={() => (chat.clear(), stopSpeaking())}>
            <Trash2 />
          </Button>
        )}
        <Button variant="ghost" size="icon-sm" aria-label="Close the Confessor" onClick={onClose}>
          <X />
        </Button>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4" role="log" aria-live="polite" data-testid="confessor-log">
        {empty && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Speak, and the House will answer. Nothing is saved until you confirm it.</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_INTENTS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    if (s.startsWith("I just bought")) {
                      setInput("I just bought ");
                      inputRef.current?.focus();
                    } else send(s);
                  }}
                  className="rounded-full border border-border bg-background px-3 py-1.5 text-left text-xs transition hover:border-blood/60 hover:bg-accent"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {chat.messages.map((m) => (
          <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")} data-role={m.role}>
            <div
              className={cn(
                "max-w-[92%] space-y-1 rounded-lg px-3 py-2 text-sm",
                m.role === "user" ? "bg-primary/90 text-primary-foreground" : "border border-border bg-background",
              )}
            >
              <Parts message={m} />
            </div>
          </div>
        ))}

        {chat.status === "submitted" && (
          <p className="flex items-center gap-1.5 text-xs italic text-muted-foreground">
            <Loader2 className="size-3 animate-spin" /> The Confessor listens…
          </p>
        )}
        {chat.status === "error" && (
          <p role="alert" className="rounded-md border border-blood/40 bg-blood/10 px-3 py-2 text-xs text-blood">
            The Confessor lost the thread. {chat.error?.message?.includes("429") ? "Too many questions at once. Wait a moment." : "Try again."}
          </p>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        className="border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        {dictation.error && <p className="mb-2 text-xs text-blood">{dictation.error}</p>}
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={dictation.listening ? "Listening…" : "I just bought…"}
            aria-label="Message the Confessor"
            maxLength={2000}
            className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          {canDictate && (
            <Button
              type="button"
              variant={dictation.listening ? "destructive" : "outline"}
              size="icon"
              aria-label={dictation.listening ? "Stop listening" : "Speak your message"}
              onClick={() => (dictation.listening ? dictation.stop() : dictation.start())}
            >
              {dictation.listening ? <MicOff /> : <Mic />}
            </Button>
          )}
          {busy ? (
            <Button type="button" variant="outline" onClick={chat.stop}>
              Stop
            </Button>
          ) : (
            <Button type="submit" size="icon" aria-label="Send" disabled={!input.trim()}>
              <Send />
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}
