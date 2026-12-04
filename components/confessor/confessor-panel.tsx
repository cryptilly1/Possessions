"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MirrorGhost } from "./mirror-ghost";
import { answerText, uniqueParts } from "@/lib/confessor/dedupe";
import { followUps, type Pill } from "@/lib/confessor/follow-ups";
import { stripWake } from "@/lib/voice/listen";
import { useHouseContext } from "@/lib/repo/house-provider";
import { useHaunt } from "@/lib/haunt/store";
import { Loader2, Mic, Send, Square, Trash2, Volume2, VolumeX, X } from "lucide-react";
import type { UIMessage } from "ai";
import { Button } from "@/components/ui/button";
import { SUGGESTED_INTENTS } from "@/lib/confessor/canned";
import { pageNavigation, type Navigation, type Proposal } from "@/lib/confessor/toolkit";
import { useUi } from "@/lib/ui-store";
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
      {uniqueParts(message.parts).map((part, i) => {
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
            const nav = typeof tp.input?.page === "string" ? pageNavigation(tp.input.page) : null;
            return nav ? <NavigateButton key={i} nav={nav} className="mr-1.5 mt-2" /> : null;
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
  React.useEffect(() => {
    useUi.getState().setConfessorBusy(busy);
  }, [busy]);
  React.useEffect(() => () => useUi.getState().setConfessorBusy(false), []);

  const maryCount = React.useRef(0);
  const answers = React.useRef(0);
  // A spoken question goes straight to the mirror.
  const sendRef = React.useRef<(t: string) => void>(() => {});
  const dictation = useDictation((text, final) => {
    if (final) sendRef.current(text);
    else setInput(text);
  });
  // Summoned by "Mirror, mirror" and waiting for the question, or the mic button is recording.
  const awaitingVoice = useUi((s) => s.voiceAwaitingUntil !== null);
  const listening = awaitingVoice || dictation.listening;
  const stopListening = () => {
    if (dictation.listening) dictation.stop();
    useUi.getState().setVoiceAwaiting(null);
  };

  const send = React.useCallback(
    (text: string) => {
      const t = stripWake(text);
      if (!t || busy) return;
      // Say her name three times to a mirror and see what happens. Across messages or in one breath.
      const said = (t.match(/bloody\s+mary/gi) ?? []).length;
      maryCount.current = said ? maryCount.current + said : 0;
      if (maryCount.current >= 3) {
        maryCount.current = 0;
        setInput("");
        useHaunt.getState().jumpscare(
          { reason: "mary", title: "She heard you.", body: "Never say her name to a mirror. The House will pretend this did not happen, and so should you.", action: { label: "I'm sorry" } },
          { force: true },
        );
        return;
      }
      stopSpeaking();
      void chat.sendMessage({ text: t });
      setInput("");
    },
    [chat, busy],
  );

  React.useEffect(() => {
    sendRef.current = send;
  }, [send]);
  const router = useRouter();
  const house = useHouseContext();
  // Next steps under the latest answer, built from the House and the tools the answer used.
  const pills = React.useMemo<Pill[]>(() => {
    if (chat.status !== "ready" || !house.snapshot) return [];
    const last = chat.messages[chat.messages.length - 1];
    if (!last || last.role !== "assistant") return [];
    const asked = [...chat.messages].reverse().find((m) => m.role === "user");
    const askedText = asked?.parts.filter((p) => p.type === "text").map((p) => (p as { text: string }).text).join(" ") ?? "";
    const tools = last.parts.filter((p) => p.type.startsWith("tool-")).map((p) => p.type.slice(5));
    return followUps({ tools, asked: askedText, snapshot: house.snapshot, now: house.now });
  }, [chat.status, chat.messages, house.snapshot, house.now]);
  const choose = async (p: Pill) => {
    if (p.kind === "ask") return send(p.text);
    if (p.kind === "go") return router.push(p.href);
    const r = await house.apply(p.op);
    if (r.ok) toast.success(p.done);
  };
  // "Ask the Confessor" buttons elsewhere seed a question. Send it once the panel is free.
  // Once per prompt: this effect can run again with the same prompt before the store clears it
  // (React re-runs effects in development, and `chat` changes with every message), and that sent it twice.
  const sentPrompt = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!prompt) {
      sentPrompt.current = null;
      return;
    }
    if (busy || sentPrompt.current === prompt) return;
    sentPrompt.current = prompt;
    onPromptHandled();
    void chat.sendMessage({ text: prompt.slice(0, 2000) });
  }, [prompt, busy, chat, onPromptHandled]);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [chat.messages, chat.status]);

  // Read the finished answer aloud, only if the user turned voice on.
  const lastStatus = React.useRef(chat.status);
  React.useEffect(() => {
    if (voiceOn && lastStatus.current !== "ready" && chat.status === "ready") {
      const last = [...chat.messages].reverse().find((m) => m.role === "assistant");
      const text = last ? answerText(last.parts) : "";
      if (text) speak(text);
    }
    lastStatus.current = chat.status;
  }, [chat.status, chat.messages, voiceOn]);

  const empty = chat.messages.length === 0;
  // 7. The mirror looks back. Ask what it is and it shows you; now and then it does it unasked.
  const lastAnswerStatus = React.useRef(chat.status);
  React.useEffect(() => {
    const was = lastAnswerStatus.current;
    lastAnswerStatus.current = chat.status;
    if (chat.status !== "ready" || (was !== "streaming" && was !== "submitted")) return;
    answers.current += 1;
    const asked = [...chat.messages].reverse().find((m) => m.role === "user");
    const text = asked?.parts.filter((p) => p.type === "text").map((p) => (p as { text: string }).text).join(" ") ?? "";
    const curious = /\b(who|what)\s+are\s+you\b|show\s+yourself|are\s+you\s+(real|alive|there)/i.test(text);
    let unasked = false;
    try {
      unasked = answers.current >= 3 && Math.random() < 0.25 && !sessionStorage.getItem("possession:mirror-struck");
    } catch {
      unasked = false;
    }
    if (!curious && !unasked) return;
    const t = window.setTimeout(() => {
      const ok = useHaunt.getState().jumpscare(
        curious
          ? { reason: "mirror", title: "You asked to see me.", body: "I am every receipt you never read. Now ask me something useful.", action: { label: "What's draining me?" } }
          : { reason: "mirror", title: "The mirror looked back.", body: "It does that. Your answer is still there, waiting, when you are ready.", action: { label: "Back to the glass" } },
        { force: curious },
      );
      if (ok && !curious) sessionStorage.setItem("possession:mirror-struck", "1");
    }, 1400);
    return () => window.clearTimeout(t);
  }, [chat.status, chat.messages]);

  // The glass ripples when an answer starts to surface.
  const [ripple, setRipple] = React.useState(false);
  const prevStatus = React.useRef(chat.status);
  React.useEffect(() => {
    const was = prevStatus.current;
    prevStatus.current = chat.status;
    if (chat.status === "streaming" && was !== "streaming") {
      const on = window.setTimeout(() => setRipple(true), 0);
      const off = window.setTimeout(() => setRipple(false), 950);
      return () => {
        window.clearTimeout(on);
        window.clearTimeout(off);
      };
    }
  }, [chat.status]);

  return (
    <section className={cn("mirror-room flex h-full min-h-0 flex-col bg-[#0c0a0f]", className)} aria-label="The Confessor">
      <svg width="0" height="0" aria-hidden className="absolute">
        <filter id="mirror-ripple-1"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.03" numOctaves="2" seed="4" /><feDisplacementMap in="SourceGraphic" scale="5" /></filter>
        <filter id="mirror-ripple-2"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.03" numOctaves="2" seed="9" /><feDisplacementMap in="SourceGraphic" scale="12" /></filter>
      </svg>
      <header className="flex items-center gap-1 px-4 pb-2 pt-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-base tracking-[0.15em] text-[#e6cf8e]">THE CONFESSOR</h2>
          <p className="text-xs italic text-muted-foreground">Mirror, mirror, on the wall. Confess a purchase, ask what the House knows.</p>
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

      <div className="mirror mx-3 mb-2 mt-3 min-h-0 flex-1">
      <div className="mirror-glass flex flex-col">
      <MirrorGhost on={busy} />
      <div className="mirror-log relative z-[1] min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-4 pt-10" role="log" aria-live="polite" data-testid="confessor-log" data-ripple={ripple}>
        {empty && (
          <div className="space-y-3">
            <p className="mirror-breath text-center font-display text-sm tracking-wide text-[#c8ccdb]">Speak, and the glass will answer.</p>
            <p className="text-center text-xs text-muted-foreground">Nothing is saved until you confirm it.</p>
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
                  className="rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-left text-xs text-[#d5d8e6] backdrop-blur-[1px] transition hover:border-[#e6cf8e]/50 hover:bg-white/5"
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
                m.role === "user" ? "mirror-ink border border-blood/25 bg-blood/10" : "mirror-say mirror-say-new border border-white/5 bg-white/[0.035]",
              )}
            >
              <Parts message={m} />
            </div>
          </div>
        ))}

        {pills.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pl-1" data-testid="confessor-pills" aria-label="Next steps">
            {pills.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => void choose(p)}
                className={cn(
                  "mirror-say-new rounded-full border px-3 py-1 text-xs backdrop-blur-[1px] transition",
                  p.kind === "answer"
                    ? "border-[#e6cf8e]/45 bg-[#e6cf8e]/10 text-[#f1dfa6] hover:bg-[#e6cf8e]/20"
                    : "border-white/12 bg-black/30 text-[#d5d8e6] hover:border-[#e6cf8e]/50 hover:bg-white/5",
                )}
              >
                {p.kind === "go" ? `${p.label} →` : p.label}
              </button>
            ))}
          </div>
        )}
        {chat.status === "submitted" && (
          <p className="mirror-breath flex items-center justify-center gap-1.5 text-xs italic text-[#c8ccdb]">
            <Loader2 className="size-3 animate-spin" /> Something stirs behind the glass…
          </p>
        )}
        {chat.status === "error" && (
          <p role="alert" className="rounded-md border border-blood/40 bg-blood/10 px-3 py-2 text-xs text-blood">
            The Confessor lost the thread. {chat.error?.message?.includes("429") ? "Too many questions at once. Wait a moment." : "Try again."}
          </p>
        )}
        <div ref={bottomRef} />
      </div>
      </div>
      </div>

      <form
        className="px-3 pb-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        {dictation.error && <p className="mb-2 text-xs text-blood">{dictation.error}</p>}
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? "" : dictation.transcribing ? "The mirror deciphers your words…" : "I just bought…"}
              aria-label="Message the Confessor"
              maxLength={2000}
              className={cn(
                "h-9 w-full rounded-lg border bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                listening ? "border-[#e6cf8e]/70 bg-[#e6cf8e]/10 ring-2 ring-[#e6cf8e]/25" : "border-input",
              )}
            />
            {listening && !input && (
              <span className="mirror-listening pointer-events-none absolute inset-y-0 left-3 flex items-center gap-1.5 text-sm text-[#f1dfa6]" role="status" data-testid="mirror-listening">
                <span className="mirror-listening-dot" aria-hidden />
                Listening…
              </span>
            )}
          </div>
          {(canDictate || awaitingVoice) && (
            <Button
              type="button"
              variant={listening ? "destructive" : "outline"}
              size="icon"
              aria-label={listening ? "Stop listening" : "Speak your message"}
              onClick={() => (listening ? stopListening() : dictation.start())}
              data-testid="mirror-mic"
            >
              {listening ? <Square className="fill-current" /> : <Mic />}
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
