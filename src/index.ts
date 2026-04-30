import { z } from "zod";
import { generateReply } from "./agent";
import { sendText } from "./kapso";
import { getRecentMessages, saveMessage, upsertUser } from "./memory";

export interface Env {
  OPENROUTER_API_KEY: string;
  KAPSO_API_KEY: string;
  KAPSO_PHONE_NUMBER_ID: string;
  DB: D1Database;
}

// How many of the latest messages we feed back to the LLM as context.
// Keep small to control cost — older history stays in D1 but is not replayed.
const HISTORY_WINDOW = 20;

// Kapso flattens Meta Cloud API payloads into its own normalized shape.
// Shape reference (confirmed from real webhook):
//   {
//     message: { from, type, text: { body }, ... },
//     conversation: { ... },
//     is_new_conversation: bool,
//     phone_number_id: string
//   }
const WebhookSchema = z.object({
  message: z.object({
    from: z.string(),
    type: z.string(),
    text: z.object({ body: z.string() }).optional(),
  }),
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

      const msg = parsed.data.message;
      if (msg.type !== "text" || !msg.text?.body) {
        return new Response("OK", { status: 200 });
      }

      // Fire-and-forget the reply so we ACK to Kapso fast.
      ctx.waitUntil(handleMessage(env, msg.from, msg.text.body));
      return new Response("OK", { status: 200 });
    } catch (err) {
      console.error("webhook error", err);
      return new Response("OK", { status: 200 });
    }
  },
};

async function handleMessage(env: Env, from: string, text: string): Promise<void> {
  // Memory is best-effort: if D1 hiccups we still want to reply.
  const history = await getRecentMessages(env.DB, from, HISTORY_WINDOW).catch((err) => {
    console.error("memory: getRecentMessages failed", err);
    return [];
  });

  let reply: string;
  try {
    reply = await generateReply({
      openrouterApiKey: env.OPENROUTER_API_KEY,
      userMessage: text,
      history,
    });
  } catch (err) {
    console.error("agent: generateReply failed", err);
    return;
  }

  // Send to WhatsApp first (user-visible), persist in parallel.
  const send = sendText({
    apiKey: env.KAPSO_API_KEY,
    phoneNumberId: env.KAPSO_PHONE_NUMBER_ID,
    to: from,
    body: reply,
  });

  const persist = (async () => {
    await upsertUser(env.DB, from);
    await saveMessage(env.DB, from, "user", text);
    await saveMessage(env.DB, from, "assistant", reply);
  })().catch((err) => {
    console.error("memory: persist failed", err);
  });

  await Promise.all([
    send.catch((err) => console.error("kapso: sendText failed", err)),
    persist,
  ]);
}
