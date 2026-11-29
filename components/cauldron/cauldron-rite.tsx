"use client";

import { motion, useReducedMotion } from "framer-motion";
import * as React from "react";
import { cue, play } from "@/lib/haunt/audio";
import { FileText, SkipForward, X } from "lucide-react";
import { toast } from "sonner";
import { CauldronScene, POT, type SceneMood } from "@/components/art/cauldron-scene";
import { SummonFields } from "@/components/summon/summon-fields";
import { Button } from "@/components/ui/button";
import { arcPositions, gemsFor } from "@/lib/cauldron/gems";
import { cauldronReducer, initialState, type Phase } from "@/lib/cauldron/machine";
import type { ExtractedFields, PossessionKind } from "@/lib/domain/types";
import { entitlementsOf } from "@/lib/engine";
import { requestExtraction } from "@/lib/evidence/client";
import { storeEvidenceFile } from "@/lib/evidence/storage";
import { useHouseContext } from "@/lib/repo/house-provider";
import { buildPossession, fieldsToSummonValues, SUBTYPES, type SummonValues } from "@/lib/summon";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";
import { GemIcon } from "./gem";

const MOOD: Record<Phase, SceneMood> = {
  closed: "idle",
  dragging: "ready",
  absorbing: "absorb",
  stirring: "stir",
  emitting: "emit",
  error: "error",
  form: "calm",
};

const CAPTION: Partial<Record<Phase, { title: string; body: string }>> = {
  dragging: { title: "Drop it into the cauldron", body: "A receipt, invoice, warranty, PDF or photo." },
  absorbing: { title: "The document falls…", body: "" },
  stirring: { title: "The Exorcist is reading it", body: "Every line is being weighed." },
  emitting: { title: "Details rise from the brew", body: "" },
};

const STIR_MS = 2600;
const STIR_MS_REDUCED = 700;
const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");

export function CauldronRite() {
  const { snapshot } = useHouseContext();
  const house = snapshot!.house;
  const canRead = entitlementsOf(snapshot!).ocr;
  const pickNonce = useUi((s) => s.pickNonce);
  const reduced = useReducedMotion() ?? false;

  const [state, dispatch] = React.useReducer(cauldronReducer, initialState);
  const [file, setFile] = React.useState<File | null>(null);
  const [dropFrom, setDropFrom] = React.useState<{ x: number; y: number } | null>(null);
  const boxRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  const startedAttempt = React.useRef(0);
  const phase = state.phase;

  const accept = React.useCallback((f: File, clientX?: number, clientY?: number) => {
    const rect = boxRef.current?.getBoundingClientRect();
    setDropFrom(rect && clientX !== undefined && clientY !== undefined ? { x: ((clientX - rect.left) / rect.width) * 100, y: ((clientY - rect.top) / rect.height) * 100 } : null);
    setFile(f);
    dispatch({ type: "DROP", file: { name: f.name, size: f.size, type: f.type } });
  }, []);

  // Global drag-and-drop: dragging a file anywhere over the app turns it into the dungeon.
  React.useEffect(() => {
    const onEnter = (e: DragEvent) => hasFiles(e) && dispatch({ type: "DRAG_ENTER" });
    const onOver = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const onLeave = (e: DragEvent) => e.relatedTarget === null && dispatch({ type: "DRAG_LEAVE" });
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); // never let the browser navigate to a dropped file
      const f = e.dataTransfer?.files?.[0];
      if (f) accept(f, e.clientX, e.clientY);
      else dispatch({ type: "DRAG_LEAVE" });
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [accept]);

  // The keyboard and button path: other parts of the app ask for the file picker.
  React.useEffect(() => {
    if (pickNonce > 0) inputRef.current?.click();
  }, [pickNonce]);

  // The ritual is driven by the real request, not a fake timer.
  React.useEffect(() => {
    if (phase !== "absorbing" || !file || startedAttempt.current === state.attempt) return;
    startedAttempt.current = state.attempt;
    const attempt = state.attempt;
    if (!canRead) {
      // Plans are enforced by the limits in the reducer; this one is a feature gate, so say it plainly.
      void Promise.resolve().then(() =>
        dispatch({ type: "EXTRACT_FAIL", attempt, error: "Reading documents is part of the Pro plan. Choose Pro in Sanctum, or fill the form by hand. The file is still kept as evidence." }),
      );
      return;
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    void requestExtraction(file, ctrl.signal).then((r) =>
      dispatch(r.ok ? { type: "EXTRACT_OK", attempt, fields: r.fields, source: r.source } : { type: "EXTRACT_FAIL", attempt, error: r.error }),
    );
  }, [phase, file, state.attempt, canRead]);

  React.useEffect(() => {
    if (phase === "closed") abortRef.current?.abort();
  }, [phase]);

  // Timers advance the show. Each one is also a safety net: if a browser pauses animations in a background tab, the ritual still finishes.
  React.useEffect(() => {
    if (phase !== "absorbing") return;
    const t = setTimeout(() => dispatch({ type: "ABSORB_DONE" }), reduced ? 350 : 1900);
    return () => clearTimeout(t);
  }, [phase, reduced]);

  React.useEffect(() => {
    if (phase !== "stirring") return;
    const t = setTimeout(() => dispatch({ type: "STIR_ELAPSED" }), reduced ? STIR_MS_REDUCED : STIR_MS);
    return () => clearTimeout(t);
  }, [phase, reduced]);

  const gems = React.useMemo(() => gemsFor(state.fields, house.currency), [state.fields, house.currency]);
  React.useEffect(() => {
    if (phase !== "emitting") return;
    const t = setTimeout(() => dispatch({ type: "EMIT_DONE" }), reduced ? 500 : gems.length * 140 + 1900);
    return () => clearTimeout(t);
  }, [phase, reduced, gems.length]);

  React.useEffect(() => {
    if (phase === "closed") return;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && dispatch({ type: "CLOSE" });
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase === "closed"]); // eslint-disable-line react-hooks/exhaustive-deps

  const positions = arcPositions(gems.length, POT.x, POT.y);
  // The pot boils for as long as the ritual runs; a drop of chains when it starts, a laugh if it chokes.
  const boiling = phase === "absorbing" || phase === "stirring" || phase === "emitting";
  React.useEffect(() => {
    if (!boiling) return;
    const v = play("cauldron", { volume: 0.55, loop: true, fadeIn: 0.6, reverb: 0.3 });
    return () => v.stop(0.8);
  }, [boiling]);
  React.useEffect(() => {
    if (phase === "error") cue.laugh();
  }, [phase]);

  const caption = CAPTION[phase];
  const animating = phase === "absorbing" || phase === "stirring" || phase === "emitting";

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,application/pdf"
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose a receipt or document"
        data-testid="evidence-file-input"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) accept(f);
          e.target.value = "";
        }}
      />

      {phase !== "closed" && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="The Cauldron: reading your document"
          tabIndex={-1}
          data-testid="cauldron"
          data-phase={phase}
          className="fixed inset-0 z-[70] bg-black outline-none"
        >
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
            <div
              ref={boxRef}
              className={cn("relative transition-[opacity,filter] duration-500", phase === "form" && "opacity-30 blur-[3px]")}
              style={{ width: "min(100vw, calc(100dvh * 1.5625))", aspectRatio: "1000 / 640" }}
            >
              <CauldronScene mood={MOOD[phase]} className="absolute inset-0 size-full" />

              {phase === "dragging" && (
                <div className="pointer-events-none absolute inset-x-0 top-[14%] flex justify-center">
                  <div className="rounded-lg border-2 border-dashed border-ecto/80 bg-black/50 px-8 py-5 text-center backdrop-blur-sm">
                    <FileText className="mx-auto mb-1 size-8 animate-drift text-ecto" />
                  </div>
                </div>
              )}

              {phase === "absorbing" && file && <FallingDocument name={file.name} from={dropFrom} reduced={reduced} onDone={() => dispatch({ type: "ABSORB_DONE" })} />}
              {phase === "stirring" && !reduced && <Splash />}

              {phase === "emitting" &&
                gems.map((g, i) => (
                  <FlyingGem key={g.key} gem={g} index={i} to={positions[i]} reduced={reduced} />
                ))}
            </div>
          </div>

          {/* Header controls */}
          <div className="absolute right-4 top-4 flex gap-2">
            {animating && (
              <Button variant="outline" size="sm" className="bg-black/60" onClick={() => dispatch({ type: "SKIP" })}>
                <SkipForward /> Skip
              </Button>
            )}
            <Button variant="outline" size="icon-sm" className="bg-black/60" aria-label="Close" onClick={() => dispatch({ type: "CLOSE" })}>
              <X />
            </Button>
          </div>

          {/* Captions */}
          <div className="pointer-events-none absolute inset-x-0 bottom-6 flex flex-col items-center px-4 text-center" aria-live="polite">
            {caption && (
              <>
                <p className="font-display text-2xl tracking-[0.18em] text-ecto drop-shadow-[0_0_12px_rgba(109,255,90,.6)] sm:text-3xl">{caption.title.toUpperCase()}</p>
                {caption.body && <p className="mt-1 text-sm text-white/70">{caption.body}</p>}
              </>
            )}
            {phase === "error" && <span className="sr-only">The cauldron choked. {state.error}</span>}
          </div>

          {phase === "error" && <ErrorPanel message={state.error ?? "The cauldron could not read that."} onRetry={() => dispatch({ type: "RETRY" })} onManual={() => dispatch({ type: "MANUAL" })} onClose={() => dispatch({ type: "CLOSE" })} />}

          {phase === "form" && (
            <ReviewForm
              key={state.attempt}
              fields={state.fields}
              source={state.source}
              file={file}
              currency={house.currency}
              onClose={() => dispatch({ type: "CLOSE" })}
            />
          )}
        </div>
      )}
    </>
  );
}

function FallingDocument({ name, from, reduced, onDone }: { name: string; from: { x: number; y: number } | null; reduced: boolean; onDone: () => void }) {
  const start = from ?? { x: 50, y: -6 };
  const px = POT.x * 100;
  const py = POT.y * 100;
  if (reduced) return null;
  return (
    <motion.div
      aria-hidden
      className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
      initial={{ left: `${start.x}%`, top: `${start.y}%`, rotate: -6, scale: 1, opacity: 1 }}
      animate={{ left: [`${start.x}%`, `${(start.x + px) / 2}%`, `${px}%`], top: [`${start.y}%`, `${Math.min(start.y, py) - 6}%`, `${py}%`], rotate: [-6, 16, -24], scale: [1, 0.8, 0.22], opacity: [1, 1, 0.2] }}
      transition={{ duration: 1.25, ease: "easeIn", times: [0, 0.55, 1] }}
      onAnimationComplete={onDone}
    >
      <div className="flex w-28 flex-col gap-1 rounded-sm bg-[#efe6d2] p-2 text-[#2a2118] shadow-[0_0_24px_rgba(255,255,255,.35)]">
        <FileText className="size-5" />
        <span className="line-clamp-2 break-all text-[10px] leading-tight">{name}</span>
        <span className="h-px bg-[#2a2118]/30" />
        <span className="h-px w-2/3 bg-[#2a2118]/30" />
        <span className="h-px w-1/2 bg-[#2a2118]/30" />
      </div>
    </motion.div>
  );
}

const DROPLETS = [-34, -20, -8, 6, 18, 30, 42];
function Splash() {
  return (
    <div aria-hidden className="pointer-events-none absolute" style={{ left: `${POT.x * 100}%`, top: `${POT.y * 100}%` }}>
      {DROPLETS.map((dx, i) => (
        <motion.span
          key={dx}
          className="absolute size-2 rounded-full bg-[#9bff7a]"
          initial={{ x: 0, y: 0, opacity: 1 }}
          animate={{ x: dx * 2, y: [0, -70 - (i % 3) * 18, 6], opacity: [1, 1, 0] }}
          transition={{ duration: 0.85, delay: i * 0.03, ease: "easeOut" }}
        />
      ))}
    </div>
  );
}

function FlyingGem({ gem, index, to, reduced }: { gem: ReturnType<typeof gemsFor>[number]; index: number; to: { x: number; y: number }; reduced: boolean }) {
  const px = POT.x * 100;
  const py = POT.y * 100;
  const midX = px + (to.x - px) * 0.45;
  const midY = Math.min(py, to.y) - 10;
  return (
    <motion.div
      className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
      data-testid={`gem-${gem.key}`}
      initial={reduced ? { left: `${to.x}%`, top: `${to.y}%`, opacity: 0, scale: 1 } : { left: `${px}%`, top: `${py}%`, opacity: 0, scale: 0.2 }}
      animate={
        reduced
          ? { opacity: 1 }
          : { left: [`${px}%`, `${midX}%`, `${to.x}%`], top: [`${py}%`, `${midY}%`, `${to.y}%`], opacity: [0, 1, 1], scale: [0.2, 1.3, 1] }
      }
      transition={reduced ? { duration: 0.2, delay: index * 0.05 } : { duration: 1.0, delay: index * 0.14, ease: "easeOut", times: [0, 0.55, 1] }}
    >
      <div className="flex flex-col items-center gap-1">
        <GemIcon tone={gem.tone} className={cn("size-8", !reduced && "animate-drift")} />
        <span className="max-w-32 truncate rounded border border-white/15 bg-black/75 px-1.5 py-0.5 text-center text-[11px] leading-tight text-white">
          <span className="block text-[9px] uppercase tracking-wider text-white/55">{gem.label}</span>
          {gem.value}
        </span>
      </div>
    </motion.div>
  );
}

function ErrorPanel({ message, onRetry, onManual, onClose }: { message: string; onRetry: () => void; onManual: () => void; onClose: () => void }) {
  return (
    <div className="absolute inset-x-0 bottom-6 flex justify-center px-4">
      <div role="alert" className="max-w-md rounded-lg border border-blood/50 bg-black/85 p-4 text-center backdrop-blur-sm" data-testid="cauldron-error">
        <p className="font-display tracking-[0.15em] text-blood">THE CAULDRON CHOKED</p>
        <p className="mt-1 text-sm text-white/80">{message}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <Button size="sm" onClick={onRetry}>
            Try again
          </Button>
          <Button size="sm" variant="outline" onClick={onManual}>
            Fill it in by hand
          </Button>
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

const KINDS: { kind: PossessionKind; label: string }[] = [
  { kind: "feeder", label: "Feeder" },
  { kind: "ward", label: "Ward" },
  { kind: "license", label: "License" },
  { kind: "relic", label: "Document" },
];

const SOURCE_NOTE = {
  vision: "Read from the image by the vision model.",
  text: "Read from the PDF text.",
  mock: "Offline reader: guessed from the file name only. Check every field.",
} as const;

/** The review step. Nothing is saved until the human presses a button. */
function ReviewForm({ fields, source, file, currency, onClose }: { fields: ExtractedFields | null; source: "vision" | "text" | "mock" | null; file: File | null; currency: string; onClose: () => void }) {
  const { snapshot, apply, now } = useHouseContext();
  const initial = React.useMemo(() => fieldsToSummonValues(fields ?? {}, now), [fields, now]);
  const [kind, setKind] = React.useState<PossessionKind>(initial.kind);
  const [subtype, setSubtype] = React.useState(initial.subtype);
  const [values, setValues] = React.useState<SummonValues>(initial.values);
  const [errors, setErrors] = React.useState<Partial<Record<keyof SummonValues, string>>>({});
  const [saving, setSaving] = React.useState(false);
  const gems = gemsFor(fields, currency);
  const houseId = snapshot!.house.id;
  const found = gems.length > 0;

  const set = <K extends keyof SummonValues>(key: K, value: SummonValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const pickKind = (k: PossessionKind) => {
    setKind(k);
    setSubtype(k === "ward" ? "electronics" : (SUBTYPES[k].find((s) => s.value === "other")?.value ?? SUBTYPES[k][0].value));
  };

  const title = values.name || fields?.vendor || file?.name.replace(/\.\w+$/, "") || "Document";

  const attachEvidence = async (possessionId?: string) => {
    const url = file ? await storeEvidenceFile(file, houseId) : undefined;
    return apply({
      type: "evidence.add",
      evidence: {
        title: `${title} receipt`,
        fileName: file?.name ?? "document",
        mime: file?.type ?? "application/octet-stream",
        possessionId,
        url,
        extracted: fields ?? undefined,
      },
    });
  };

  const summon = async (e: React.FormEvent) => {
    e.preventDefault();
    const built = buildPossession(kind, subtype, values, currency);
    if (!built.ok) return setErrors(built.errors);
    setSaving(true);
    try {
      const r = await apply({ type: "possession.create", input: built.value });
      if (!r.ok) return;
      const created = r.events.find((ev) => ev.type === "possession.created");
      await attachEvidence(created && created.type === "possession.created" ? created.possessionId : undefined);
      toast.success(`${values.name} summoned`, { description: "The receipt is filed as its evidence." });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const evidenceOnly = async () => {
    setSaving(true);
    try {
      const r = await attachEvidence(undefined);
      if (r.ok) {
        toast.success("Filed as evidence", { description: "It waits in Evidence until you link it to something." });
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-y-auto p-4">
      <motion.form
        onSubmit={summon}
        noValidate
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35 }}
        className="my-auto w-full max-w-xl space-y-4 rounded-xl border border-border bg-card p-5 shadow-2xl"
        data-testid="cauldron-form"
      >
        <header>
          <h2 className="font-display text-xl tracking-wide">{found ? "The cauldron has spoken" : "Fill it in by hand"}</h2>
          <p className="text-xs text-muted-foreground">
            {found ? (source ? SOURCE_NOTE[source] : "") : "Nothing readable came out. Describe it yourself and the file stays attached as evidence."}
          </p>
        </header>

        {found && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Found in the cauldron">
            {gems.map((g) => (
              <li key={g.key} className="flex items-center gap-1.5 rounded-full border border-border bg-background py-0.5 pl-1 pr-2.5 text-xs">
                <GemIcon tone={g.tone} className="size-4" />
                <span className="text-muted-foreground">{g.label}</span> {g.value}
              </li>
            ))}
          </ul>
        )}

        {fields?.currency && fields.currency !== currency && (
          <p role="note" className="rounded-md border border-ember/50 bg-ember/10 px-3 py-2 text-xs text-ember">
            This document is in {fields.currency}, but the House counts in {currency}. Check the amount before saving.
          </p>
        )}

        <div role="radiogroup" aria-label="What is this?" className="flex flex-wrap gap-1.5">
          {KINDS.map((k) => (
            <button
              key={k.kind}
              type="button"
              role="radio"
              aria-checked={kind === k.kind}
              onClick={() => pickKind(k.kind)}
              className={cn("rounded-full border px-3 py-1 text-xs transition", kind === k.kind ? "border-blood bg-blood/15 text-foreground" : "border-border text-muted-foreground hover:bg-accent")}
            >
              {k.label}
            </button>
          ))}
        </div>

        <div className="max-h-[42dvh] space-y-3 overflow-y-auto pr-1">
          <SummonFields kind={kind} values={values} errors={errors} set={set} currency={currency} autoFocus={false} />
        </div>

        {file && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <FileText className="size-3.5" /> {file.name} will be kept as evidence.
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" variant="outline" onClick={() => void evidenceOnly()} disabled={saving}>
            Keep as evidence only
          </Button>
          <Button type="submit" disabled={saving}>
            Summon into the House
          </Button>
        </div>
      </motion.form>
    </div>
  );
}

