# Agente vendedor de libros de tecnología — Diseño

**Fecha:** 2026-04-10
**Objetivo:** Agente de IA que recomienda libros de tecnología a usuarios por WhatsApp, desplegado como Cloudflare Worker, usando Vercel AI SDK + OpenRouter (Gemini 3.1 Flash Lite) y Kapso como gateway de WhatsApp.

## Alcance

- **Entrada:** mensaje de texto en WhatsApp vía Kapso webhook.
- **Salida:** recomendación de libros desde un catálogo inventado de 10 títulos hardcodeados, enviada como respuesta por la API de Kapso.
- **Fuera de alcance:** memoria entre mensajes, verificación de firma del webhook, soporte multimedia, rate limiting, tests, catálogo dinámico, checkout real.

## Arquitectura

```
WhatsApp user → Kapso → POST /webhook (Cloudflare Worker)
                                    ↓
                         Vercel AI SDK + OpenRouter
                         (google/gemini-3.1-flash-lite-preview)
                                    ↓
                            POST Kapso send-text API
                                    ↓
                         Kapso → WhatsApp → user
```

Cada mensaje entrante es independiente. Sin memoria. El catálogo de 10 libros vive en el system prompt.

## Stack

| Pieza | Elección |
|---|---|
| Runtime | Cloudflare Workers (TypeScript) |
| Bundler/deploy | Wrangler |
| AI SDK | `ai` (Vercel) + `@openrouter/ai-sdk-provider` |
| Modelo | `google/gemini-3.1-flash-lite-preview` vía OpenRouter |
| Kapso | REST directo con `fetch()` (sin SDK, para compatibilidad Workers) |
| Secrets | `wrangler secret put` + `.dev.vars` para local |

## Estructura

```
kapso-agente-yt/
├── src/
│   ├── index.ts      # Entry del Worker, handler del webhook
│   ├── agent.ts      # generateText con Vercel AI SDK
│   ├── kapso.ts      # sendText(to, body) — cliente mínimo
│   └── books.ts      # Catálogo de 10 libros inventados
├── wrangler.toml
├── package.json
├── tsconfig.json
├── .dev.vars.example
├── .gitignore
└── README.md
```

## Contratos clave

### Webhook de Kapso (entrada)
Kapso normaliza el payload de Meta Cloud API. Extraemos:
- `from`: número de teléfono del usuario
- `text`: cuerpo del mensaje

### Respuesta del agente
Llamada a `https://api.kapso.ai/...` con `Authorization: Bearer <KAPSO_API_KEY>` enviando texto plano.

### System prompt (esqueleto)
```
Sos un librero experto en libros de tecnología. Recomendás títulos del catálogo
según nivel y tema que pida el usuario. Hablás en español natural, rioplatense
relajado, respuestas cortas (estamos en WhatsApp). Solo recomendás libros del
catálogo. Incluís título, autor y precio.

Catálogo: {BOOKS_JSON}
```

## Secrets requeridos

| Nombre | Dónde | Origen |
|---|---|---|
| `OPENROUTER_API_KEY` | `wrangler secret` + `.dev.vars` | OpenRouter dashboard |
| `KAPSO_API_KEY` | `wrangler secret` + `.dev.vars` | Kapso dashboard |
| `KAPSO_PHONE_NUMBER_ID` | `wrangler secret` + `.dev.vars` | Kapso dashboard (número activo) |

## Flujo del Worker

1. `POST /webhook` recibe payload Kapso.
2. Parsear → `{ from, text }`. Si no es texto, responder 200 sin hacer nada.
3. Llamar `generateText` con system prompt + catálogo + `prompt: text`.
4. POST a Kapso API para enviar la respuesta al `from`.
5. Return 200 OK.

Manejo de errores: try/catch global → log + 200 (nunca 500, porque Kapso reintenta y duplica mensajes al usuario).

## Pruebas

- **Local:** `wrangler dev` → `curl` con payload fake de Kapso.
- **Deploy:** `wrangler deploy` → URL pública.
- **End-to-end:** configurar webhook en Kapso apuntando a la URL del Worker → enviar mensaje real al número de WhatsApp.

## Seguridad

- API keys NUNCA en el repo. `.dev.vars` y `wrangler.toml` con secrets quedan fuera de git.
- Verificación de firma del webhook queda para una segunda iteración (out of scope para el demo).
- Las keys originalmente compartidas en chat deben ser **rotadas** antes del primer deploy.

## Decisiones rechazadas (YAGNI)

- SDK `@kapso/whatsapp-cloud-api`: Node-oriented, riesgo en Workers runtime.
- Durable Objects / KV para historial: innecesario para demo sin memoria.
- Drizzle / D1 para catálogo: 10 libros hardcodeados es lo correcto.
- Hono / itty-router: una sola ruta, `fetch` handler directo alcanza.
