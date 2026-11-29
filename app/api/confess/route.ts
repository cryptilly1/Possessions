import { createGroq } from "@ai-sdk/groq";
import { createOpenAI } from "@ai-sdk/openai";
import { createUIMessageStream, createUIMessageStreamResponse, isStepCount, streamText, toUIMessageStream, type LanguageModel } from "ai";
import { z } from "zod";
import { cannedReply } from "@/lib/confessor/canned";
import { buildInstructions } from "@/lib/confessor/prompt";
import { forwardOrFail, writeCanned } from "@/lib/confessor/stream";
import { runTool, TOOLS, type ToolName } from "@/lib/confessor/toolkit";
import { houseSnapshotSchema } from "@/lib/domain/types";
import { clientIp, envInt, rateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_BODY_BYTES = 600_000;
const MAX_MESSAGES = 20;
const MAX_TEXT = 2000;

const messageSchema = z.object({
  id: z.string().optional(),
  role: z.enum(["user", "assistant"]),
  parts: z.array(z.object({ type: z.string(), text: z.string().optional() }).passthrough()).default([]),
});
const bodySchema = z.object({ messages: z.array(messageSchema).min(1), snapshot: houseSnapshotSchema });

const textOf = (m: z.infer<typeof messageSchema>) =>
  m.parts
    .filter((p) => p.type === "text" && typeof p.text === "string")
    .map((p) => p.text as string)
    .join("")
    .slice(0, MAX_TEXT);

/** Models to try in order. Keys live only in server env. */
function models(): { name: string; model: LanguageModel }[] {
  const out: { name: string; model: LanguageModel }[] = [];
  if (process.env.GROQ_API_KEY) {
    const groq = createGroq({ apiKey: process.env.GROQ_API_KEY });
    out.push({ name: "groq", model: groq(process.env.GROQ_CHAT_MODEL || "openai/gpt-oss-120b") });
  }
  if (process.env.OPENROUTER_API_KEY) {
    const or = createOpenAI({ apiKey: process.env.OPENROUTER_API_KEY, baseURL: "https://openrouter.ai/api/v1" });
    out.push({ name: "openrouter", model: or.chat(process.env.OPENROUTER_MODEL || "google/gemma-4-31b-it:free") });
  }
  return out;
}

export async function POST(req: Request) {
  const limit = envInt(process.env.CONFESS_RATE_LIMIT, 20);
  const windowS = envInt(process.env.CONFESS_RATE_WINDOW_SECONDS, 600);
  const rl = rateLimit(`confess:${clientIp(req)}`, limit, windowS);

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return Response.json({ error: "That request is too large." }, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });

  const { snapshot } = parsed.data;
  const history = parsed.data.messages.slice(-MAX_MESSAGES);
  const lastUser = [...history].reverse().find((m) => m.role === "user");
  const question = lastUser ? textOf(lastUser) : "";
  if (!question.trim()) return Response.json({ error: "Say something first." }, { status: 400 });

  const now = new Date();
  const ctx = { snapshot, now };
  const canned = () => cannedReply(question, snapshot, now);
  const mock = process.env.E2E_MOCK_AI === "1";
  const pace = mock ? 0 : 14;

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      // Privacy master switch and over-limit callers never reach a model.
      if (!snapshot.house.settings.aiPrivacy.enabled) {
        await writeCanned(writer, { intent: "help", text: "The Confessor is switched off for this House. You can turn it back on in Sanctum, under AI Privacy.", navigate: [{ type: "navigate", label: "Open Sanctum", href: "/sanctum" }] }, pace);
        return;
      }
      const available = mock || !rl.ok ? [] : models();
      if (available.length === 0) {
        await writeCanned(writer, canned(), pace);
        return;
      }

      // `navigate` has no server execute on purpose: a tool without a result ends the turn, so the model
      // cannot loop on it. The client turns its input into a button.
      const tools = Object.fromEntries(
        (Object.keys(TOOLS) as ToolName[]).map((name) => [
          name,
          {
            description: TOOLS[name].description,
            inputSchema: TOOLS[name].inputSchema,
            ...(name === "navigate" ? {} : { execute: async (input: unknown) => runTool(name, input, ctx) }),
          },
        ]),
      );

      const messages = history.map((m) => ({ role: m.role, content: textOf(m) })).filter((m) => m.content.trim());

      for (const { model } of available) {
        const result = streamText({
          model,
          instructions: buildInstructions(snapshot, now),
          messages,
          tools,
          stopWhen: isStepCount(4),
          providerOptions: { groq: { reasoningEffort: "low" } },
          temperature: 0.4,
          maxOutputTokens: 600,
        });
        const outcome = await forwardOrFail(toUIMessageStream({ stream: result.stream }), writer);
        if (outcome.ok) return;
      }
      // Every provider failed or is rate limited: the deterministic Confessor answers instead.
      await writeCanned(writer, canned(), pace);
    },
    onError: () => "The Confessor lost the thread. Try again.",
  });

  return createUIMessageStreamResponse({ stream, headers: { "x-confessor-remaining": String(rl.remaining) } });
}
