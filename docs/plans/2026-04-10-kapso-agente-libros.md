# Kapso Agente Libros — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a Cloudflare Worker that receives WhatsApp messages via Kapso webhook, uses Vercel AI SDK + OpenRouter (Gemini 3.1 Flash Lite) to generate book recommendations from a hardcoded catalog of 10 invented tech books, and replies through Kapso's API.

**Architecture:** Single `POST /webhook` endpoint. Stateless (no memory between messages). Catalog lives in the system prompt. All secrets via `wrangler secret` / `.dev.vars`. Direct `fetch()` calls to Kapso — no Node-only SDK.

**Tech Stack:** Cloudflare Workers, TypeScript, Wrangler, `ai` (Vercel AI SDK), `@openrouter/ai-sdk-provider`, Zod (for payload parsing).

**Design doc:** `docs/plans/2026-04-10-kapso-agente-libros-design.md`

**Testing strategy:** Manual smoke tests with `curl` between tasks instead of automated tests (user requested max simplicity; automated tests for a 4-file demo Worker would require more mock scaffolding than the code itself).

---

## Prerequisites — user must do this BEFORE Task 1

1. **Rotate both API keys** (Kapso + OpenRouter) — they were shared in chat.
2. Have the new `OPENROUTER_API_KEY`, `KAPSO_API_KEY`, and `KAPSO_PHONE_NUMBER_ID` ready.
3. Cloudflare account exists (user confirmed option B in brainstorming).

---

## Task 1: Project scaffold + git + wrangler install

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `wrangler.toml`
- Create: `.gitignore`
- Create: `.dev.vars.example`
- Create: `README.md`
- Create: `src/index.ts` (stub)

**Step 1: Initialize git**

```bash
cd /Users/stivenkevinrosalescasas/kapso-agente-yt
git init -b main
```

**Step 2: Install wrangler globally (user is option B: no wrangler yet)**

```bash
which wrangler || npm install -g wrangler
wrangler --version
```
Expected: prints a version ≥ 3.x.

**Step 3: Create `package.json`**

```json
{
  "name": "kapso-agente-yt",
  "version": "0.0.1",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "wrangler dev",
    "deploy": "wrangler deploy",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@openrouter/ai-sdk-provider": "^0.7.0",
    "ai": "^4.0.0",
    "zod": "^3.23.0"
  },
  "devDependencies": {
    "@cloudflare/workers-types": "^4.20250101.0",
    "typescript": "^5.5.0",
    "wrangler": "^3.80.0"
  }
}
```

NOTE: versions may drift. After `npm install`, run `npm outdated` to see if a newer major is out, but don't auto-upgrade majors without checking the changelog.

**Step 4: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "es2022",
    "module": "es2022",
    "moduleResolution": "bundler",
    "lib": ["es2022"],
    "types": ["@cloudflare/workers-types"],
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  },
  "include": ["src/**/*.ts"]
}
```

**Step 5: Create `wrangler.toml`**

```toml
name = "kapso-agente-yt"
main = "src/index.ts"
compatibility_date = "2025-10-01"
compatibility_flags = ["nodejs_compat"]

# Secrets (set via `wrangler secret put`, never committed):
#   OPENROUTER_API_KEY
#   KAPSO_API_KEY
#   KAPSO_PHONE_NUMBER_ID
```

**Step 6: Create `.gitignore`**

```
node_modules/
.dev.vars
.wrangler/
.wrangler.toml.local
dist/
*.log
.DS_Store
```

**Step 7: Create `.dev.vars.example`**

```
OPENROUTER_API_KEY=sk-or-v1-REPLACE_ME
KAPSO_API_KEY=REPLACE_ME
KAPSO_PHONE_NUMBER_ID=REPLACE_ME
```

**Step 8: Create minimal `src/index.ts` stub**

```typescript
export interface Env {
  OPENROUTER_API_KEY: string;
  KAPSO_API_KEY: string;
  KAPSO_PHONE_NUMBER_ID: string;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method !== "POST") return new Response("OK", { status: 200 });
    return new Response("stub", { status: 200 });
  },
};
```

**Step 9: Create `README.md` (terse — setup + run + deploy)**

```markdown
# kapso-agente-yt

Agente de WhatsApp que recomienda libros de tecnología, usando Cloudflare Workers + Vercel AI SDK + OpenRouter + Kapso.

## Setup

1. `npm install`
2. Copiar `.dev.vars.example` a `.dev.vars` y completar con las keys reales.
3. `npm run dev` para correr localmente en http://localhost:8787

## Deploy

1. `wrangler login`
2. `wrangler secret put OPENROUTER_API_KEY`
3. `wrangler secret put KAPSO_API_KEY`
4. `wrangler secret put KAPSO_PHONE_NUMBER_ID`
5. `npm run deploy`
6. Configurar el webhook en Kapso apuntando a la URL que devolvió el deploy + `/webhook`.
```

**Step 10: Install dependencies**

```bash
npm install
```
Expected: no errors, `node_modules/` created.

**Step 11: Typecheck**

```bash
npm run typecheck
```
Expected: no errors.

**Step 12: Commit**

```bash
git add .
git commit -m "chore: initial project scaffold"
```

---

## Task 2: Book catalog (10 invented tech books)

**Files:**
- Create: `src/books.ts`

**Step 1: Write the catalog**

```typescript
export type Book = {
  id: string;
  title: string;
  author: string;
  topic: string;        // e.g. "React", "Rust", "Systems Design"
  level: "beginner" | "intermediate" | "advanced";
  priceUSD: number;
  summary: string;      // 1-sentence hook
};

export const BOOKS: Book[] = [
  { id: "b01", title: "React en Profundidad", author: "Lucía Fernández", topic: "React", level: "intermediate", priceUSD: 29, summary: "De hooks a Server Components con ejemplos reales de producción." },
  { id: "b02", title: "Domando Rust", author: "Marcos Pereyra", topic: "Rust", level: "beginner", priceUSD: 34, summary: "Una introducción humana a ownership, borrowing y lifetimes." },
  { id: "b03", title: "Arquitectura Limpia en Práctica", author: "Sofía Valenzuela", topic: "Arquitectura", level: "advanced", priceUSD: 42, summary: "Cómo aplicar Clean Architecture sin caer en over-engineering." },
  { id: "b04", title: "Diseñando Sistemas Distribuidos", author: "Ignacio Ruiz", topic: "Systems Design", level: "advanced", priceUSD: 48, summary: "Patrones reales para escalar servicios más allá del monolito." },
  { id: "b05", title: "TypeScript Sin Vueltas", author: "Camila Ortega", topic: "TypeScript", level: "beginner", priceUSD: 25, summary: "El lenguaje explicado desde los tipos básicos hasta genéricos avanzados." },
  { id: "b06", title: "Go para Impacientes", author: "Diego Castro", topic: "Go", level: "beginner", priceUSD: 27, summary: "Aprendé Go construyendo una API real desde el primer capítulo." },
  { id: "b07", title: "PostgreSQL: El Libro Gordo", author: "Valentina Ríos", topic: "Databases", level: "intermediate", priceUSD: 39, summary: "Índices, queries complejas y tuning que los docs oficiales no explican." },
  { id: "b08", title: "Kubernetes Sin Dolor", author: "Andrés Molina", topic: "DevOps", level: "intermediate", priceUSD: 36, summary: "Deploy, scaling y troubleshooting sin perder la cordura." },
  { id: "b09", title: "Machine Learning para Programadores", author: "Paula Benítez", topic: "Machine Learning", level: "beginner", priceUSD: 32, summary: "De regresión lineal a redes neuronales, con código Python sin magia." },
  { id: "b10", title: "El Arte del Refactoring", author: "Javier Soto", topic: "Clean Code", level: "intermediate", priceUSD: 31, summary: "Cómo mejorar código legado sin romperlo, con ejemplos paso a paso." },
];
```

**Step 2: Typecheck**

```bash
npm run typecheck
```
Expected: no errors.

**Step 3: Commit**

```bash
git add src/books.ts
git commit -m "feat: add hardcoded catalog of 10 tech books"
```

---

## Task 3: Kapso client (minimal fetch wrapper)

**Files:**
- Create: `src/kapso.ts`

**Step 1: Write the client**

```typescript
// Minimal Kapso client — calls the Kapso proxy over Meta Cloud API.
// We avoid the @kapso/whatsapp-cloud-api SDK because it may pull Node-only APIs.
//
// Kapso proxy base: https://api.kapso.ai/meta/whatsapp
// The proxy speaks Meta Cloud API, so the endpoint shape is:
//   POST /{phone_number_id}/messages
//   Authorization: Bearer <KAPSO_API_KEY>
// Body follows Meta Cloud API spec for text messages.

const KAPSO_BASE = "https://api.kapso.ai/meta/whatsapp";

export async function sendText(args: {
  apiKey: string;
  phoneNumberId: string;
  to: string;
  body: string;
}): Promise<void> {
  const url = `${KAPSO_BASE}/${args.phoneNumberId}/messages`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${args.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: args.to,
      type: "text",
      text: { body: args.body },
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "<no body>");
    throw new Error(`Kapso sendText failed: ${res.status} ${errBody}`);
  }
}
```

**Step 2: Typecheck**

```bash
npm run typecheck
```
Expected: no errors.

**Step 3: Commit**

```bash
git add src/kapso.ts
git commit -m "feat: add minimal kapso sendText client"
```

**NOTE for executor:** The exact Kapso proxy path (`/meta/whatsapp/{phone_number_id}/messages`) is inferred from Kapso's public docs mentioning their proxy at `https://api.kapso.ai/meta/whatsapp`. If this returns 404 in Task 6, consult Kapso dashboard → API docs for the exact send endpoint and fix the URL here.

---

## Task 4: Agent with Vercel AI SDK

**Files:**
- Create: `src/agent.ts`

**Step 1: Write the agent**

```typescript
import { generateText } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { BOOKS } from "./books";

const SYSTEM_PROMPT = `Sos un librero experto en libros de tecnología. Tu trabajo es recomendar libros del catálogo que te paso abajo, según el nivel y tema que busca el usuario.

Reglas:
- Hablás en español natural, tono relajado y cercano (estamos en WhatsApp, no en un ensayo formal).
- Respuestas CORTAS: máximo 4-5 líneas, salvo que el usuario pida detalle.
- SOLO recomendás libros del catálogo. Si no hay match exacto, recomendás lo más cercano y avisás la limitación.
- Cuando recomendás, incluís: título, autor y precio en USD.
- Si el usuario pregunta algo que no sea de libros de tech, lo reencaminás amablemente en una línea.
- No inventes libros fuera del catálogo. NUNCA.

Catálogo disponible (JSON):
${JSON.stringify(BOOKS, null, 2)}
`;

export async function generateReply(args: {
  openrouterApiKey: string;
  userMessage: string;
}): Promise<string> {
  const openrouter = createOpenRouter({ apiKey: args.openrouterApiKey });
  const { text } = await generateText({
    model: openrouter("google/gemini-3.1-flash-lite-preview"),
    system: SYSTEM_PROMPT,
    prompt: args.userMessage,
    maxTokens: 400,
  });
  return text.trim();
}
```

**Step 2: Typecheck**

```bash
npm run typecheck
```
Expected: no errors. If `@openrouter/ai-sdk-provider` export name differs from `createOpenRouter`, check the package's README and adjust.

**Step 3: Commit**

```bash
git add src/agent.ts
git commit -m "feat: add book recommendation agent with OpenRouter + Gemini 3.1 Flash Lite"
```

---

## Task 5: Worker entry / webhook handler

**Files:**
- Modify: `src/index.ts` (replace the stub from Task 1)

**Step 1: Write the handler**

```typescript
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
```

**Step 2: Typecheck**

```bash
npm run typecheck
```
Expected: no errors.

**Step 3: Commit**

```bash
git add src/index.ts
git commit -m "feat: wire webhook handler with zod parsing and waitUntil reply"
```

---

## Task 6: Local smoke test with `curl`

**Files:** none (test only).

**Step 1: Create `.dev.vars` with the rotated keys**

```bash
cp .dev.vars.example .dev.vars
# Then edit .dev.vars with real values (user does this manually, NEVER committed).
```

Verify:
```bash
fd -H .dev.vars -t f | head -5
```
Expected: `.dev.vars` exists (and is NOT tracked by git because of `.gitignore`).

**Step 2: Run `wrangler dev` in the background**

```bash
npm run dev
```
Expected: server listens on `http://localhost:8787`.

**Step 3: Test the health endpoint**

```bash
curl -s http://localhost:8787/
```
Expected: `kapso-agente-yt up`.

**Step 4: Test the webhook with a fake Kapso payload**

```bash
curl -s -X POST http://localhost:8787/webhook \
  -H "Content-Type: application/json" \
  -d '{
    "entry": [{
      "changes": [{
        "value": {
          "messages": [{
            "from": "51999999999",
            "type": "text",
            "text": { "body": "Hola, soy principiante y quiero aprender Rust. ¿Qué me recomendás?" }
          }]
        }
      }]
    }]
  }'
```
Expected:
- HTTP 200 with body `OK`.
- In the `wrangler dev` logs: a call goes out to OpenRouter, then to Kapso.
- The Kapso call will likely FAIL here (because the `from` phone number is fake) — that's expected. Check the logs for the Kapso error; as long as the OpenRouter call succeeded and the Kapso error is "recipient not found" or similar, the flow works end-to-end except for the final delivery.

**Step 5: Diagnose if needed**

If OpenRouter fails:
- Check `.dev.vars` has correct `OPENROUTER_API_KEY`.
- Check the model ID is `google/gemini-3.1-flash-lite-preview` (exact match).

If Kapso endpoint returns 404 (not "recipient not found" but "route not found"):
- The Kapso proxy URL in `src/kapso.ts` is wrong. Check Kapso dashboard → API docs for the correct send-text endpoint and update.

**Step 6: Commit only if code changed**

If you had to fix the Kapso URL or any other bug:
```bash
git add -A
git commit -m "fix: correct kapso endpoint path"
```

---

## Task 7: Deploy to Cloudflare

**Files:** none (deploy only).

**Step 1: Login to Cloudflare**

```bash
wrangler login
```
Expected: browser opens, user approves, CLI shows "successfully logged in".

**Step 2: Upload secrets**

```bash
wrangler secret put OPENROUTER_API_KEY
wrangler secret put KAPSO_API_KEY
wrangler secret put KAPSO_PHONE_NUMBER_ID
```
Each prompts for the value. Paste the ROTATED values. Expected: "Success! Uploaded secret …" after each.

**Step 3: Deploy**

```bash
npm run deploy
```
Expected: wrangler prints a URL like `https://kapso-agente-yt.<username>.workers.dev`. Save this URL.

**Step 4: Verify health endpoint on production**

```bash
curl -s https://kapso-agente-yt.<username>.workers.dev/
```
Expected: `kapso-agente-yt up`.

**Step 5: No commit** — secrets aren't in git.

---

## Task 8: Connect Kapso webhook to the deployed Worker

**Files:** none (Kapso config only).

**Step 1: Configure the webhook in Kapso**

Via Kapso CLI (preferred, if installed):
```bash
kapso whatsapp webhooks new \
  --phone-number-id <KAPSO_PHONE_NUMBER_ID> \
  --url "https://kapso-agente-yt.<username>.workers.dev/webhook" \
  --event whatsapp.message.received \
  --active
```

OR via Kapso dashboard:
- Go to Webhooks settings.
- Create new webhook.
- URL: `https://kapso-agente-yt.<username>.workers.dev/webhook`
- Event: `whatsapp.message.received`
- Active: yes.

**Step 2: End-to-end test**

From your phone, send a WhatsApp message to the Kapso phone number:
> Hola, quiero aprender React desde cero. ¿Qué libro me recomendás?

Expected: within 3-5 seconds, the bot replies with a recommendation of "React en Profundidad" or "TypeScript Sin Vueltas" (if it judges the user needs JS first), including title, author, and price.

**Step 3: Diagnose if no reply**

- Check Cloudflare Workers logs: `wrangler tail`
- If no webhook hits the Worker: webhook URL or event configuration in Kapso is wrong.
- If webhook hits but no reply: check logs for OpenRouter or Kapso errors.

**Step 4: Commit nothing** — config is in Kapso, not in git.

---

## Definition of Done

- [ ] `curl https://<worker-url>/` returns `kapso-agente-yt up`.
- [ ] Sending a WhatsApp message about tech books to the Kapso number produces a recommendation from the catalog within ~5 seconds.
- [ ] The agent refuses to recommend books outside the catalog.
- [ ] All 8 tasks committed, no secrets in git.
- [ ] `.dev.vars` exists locally and is gitignored.

## Out of scope (explicitly not doing)

- Automated tests (vitest/miniflare)
- Webhook signature verification
- Conversation memory (KV / Durable Objects)
- Media messages (images, audio, stickers)
- Rate limiting, retries, circuit breakers
- Multi-language support beyond Spanish
