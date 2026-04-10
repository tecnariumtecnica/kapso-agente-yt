import { z } from "zod";
import { generateReply } from "./agent";
import { sendText } from "./kapso";

export interface Env {
  OPENROUTER_API_KEY: string;
  KAPSO_API_KEY: string;
  KAPSO_PHONE_NUMBER_ID: string;
}

// Kapso normalizes Meta Cloud API payloads. We only care about text messages.
// Shape reference:
//   { entry: [{ changes: [{ value: { messages: [{ from, type, text: { body } }] } }] }] }
const WebhookSchema = z.object({
  entry: z.array(z.object({
    changes: z.array(z.object({
      value: z.object({
        messages: z.array(z.object({
          from: z.string(),
          type: z.string(),
          text: z.object({ body: z.string() }).optional(),
        })).optional(),
      }),
    })),
  })),
});

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);

    // Health check
    if (req.method === "GET" && url.pathname === "/") {
      return new Response("kapso-agente-yt up", { status: 200 });
    }

    if (req.method !== "POST" || url.pathname !== "/webhook") {
      return new Response("Not found", { status: 404 });
    }

    // Always return 200 — Kapso retries on non-2xx and that would duplicate replies.
    try {
      const rawBody = await req.json();
      const parsed = WebhookSchema.safeParse(rawBody);
      if (!parsed.success) {
        console.log("webhook: unrecognized payload", JSON.stringify(rawBody));
        return new Response("OK", { status: 200 });
      }

      const message = parsed.data.entry
        .flatMap(e => e.changes)
        .flatMap(c => c.value.messages ?? [])
        .find(m => m.type === "text" && m.text?.body);

      if (!message || !message.text) {
        return new Response("OK", { status: 200 });
      }

      // Fire-and-forget the reply so we ACK to Kapso fast.
      ctx.waitUntil(handleMessage(env, message.from, message.text.body));
      return new Response("OK", { status: 200 });
    } catch (err) {
      console.error("webhook error", err);
      return new Response("OK", { status: 200 });
    }
  },
};

async function handleMessage(env: Env, from: string, text: string): Promise<void> {
  try {
    const reply = await generateReply({
      openrouterApiKey: env.OPENROUTER_API_KEY,
      userMessage: text,
    });
    await sendText({
      apiKey: env.KAPSO_API_KEY,
      phoneNumberId: env.KAPSO_PHONE_NUMBER_ID,
      to: from,
      body: reply,
    });
  } catch (err) {
    console.error("handleMessage failed", err);
  }
}
