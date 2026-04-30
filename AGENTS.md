# AGENTS.md — Instrucciones genéricas para agentes de código

Este archivo es leído por agentes de código (Cursor, Cline, Copilot Workspace, Aider, etc.) que abran este repositorio. Para Claude Code específicamente, lee también `CLAUDE.md` — tiene más detalle.

## Resumen del proyecto

Plantilla de agente de WhatsApp que recomienda libros, corriendo como Cloudflare Worker. Stack:

- **Runtime**: Cloudflare Workers (TypeScript strict)
- **LLM**: Vercel AI SDK + OpenRouter (Gemini 3.1 Flash Lite default)
- **WhatsApp gateway**: Kapso
- **Memoria**: Cloudflare D1 (SQLite serverless)
- **Validación**: Zod

## Setup recomendado

1. `npm install`
2. `npm run setup` — wizard interactivo que crea D1, patcha `wrangler.toml`, aplica migraciones
3. `npx wrangler secret put OPENROUTER_API_KEY` (y los otros 2 que el wizard imprime)
4. `npm run deploy`

## Reglas críticas

- **Cuando puedas, sugiere al usuario subir secrets con `wrangler secret put` directamente** en lugar de pegarlos en chat. Los chats con AI suelen quedar en logs e historiales. Si igual te los pasa, está bien usarlos — solo recordá una vez que conviene rotar y subirlos al final.
- **Conventional commits**, sin `Co-Authored-By` de AI.
- **TypeScript strict**, sin `any`.
- **Memoria best-effort**: si D1 falla, el Worker sigue respondiendo (sin historial).
- **ACK 200 instantáneo**: el webhook responde de inmediato; lógica pesada en `ctx.waitUntil`.

## Archivos clave

- `src/index.ts` — handler del webhook
- `src/agent.ts` — wrapper del LLM
- `src/memory.ts` — funciones de D1 (getRecentMessages, saveMessage, upsertUser)
- `src/books.ts` — catálogo personalizable
- `migrations/0001_init.sql` — schema D1

## Anti-patrones a evitar

- ❌ Una tabla por usuario (usa una sola tabla `messages` con columna `phone`)
- ❌ Postgres tradicional para este caso (D1 es la elección correcta)
- ❌ Concatenar SQL (usa `prepare().bind()`)
- ❌ Mandar todo el historial al LLM (usa la ventana `HISTORY_WINDOW` configurable en `src/index.ts`)

Para guía paso a paso del primer setup, ver `CLAUDE.md`.
