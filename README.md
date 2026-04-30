# 📚 WhatsApp AI Agent — Librero de Tecnología

> Un agente conversacional que recomienda libros por WhatsApp, construido como un Cloudflare Worker con Vercel AI SDK + OpenRouter (Gemini 3.1 Flash Lite) + Kapso como gateway de WhatsApp. Pensado como **plantilla mínima y personalizable**: puedes reemplazar los 10 libros inventados por tu propio catálogo, cambiar el system prompt, cambiar el modelo.

![TypeScript](https://img.shields.io/badge/TypeScript-5.5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-F38020?style=flat-square&logo=cloudflare&logoColor=white)
![Vercel AI SDK](https://img.shields.io/badge/Vercel_AI_SDK-4.x-000000?style=flat-square&logo=vercel&logoColor=white)
![OpenRouter](https://img.shields.io/badge/OpenRouter-Gemini_3.1_Flash_Lite-10A37F?style=flat-square)
![Kapso](https://img.shields.io/badge/Kapso-WhatsApp_API-25D366?style=flat-square&logo=whatsapp&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)

---

## ✨ Qué hace

- Recibe mensajes de WhatsApp a través del webhook de Kapso.
- Llama a un modelo LLM (Gemini 3.1 Flash Lite por defecto, vía OpenRouter) con un system prompt que contiene el catálogo de libros.
- Responde por WhatsApp con una recomendación contextual, respetando el nivel, el tema y la intención del usuario.
- Desplegado en Cloudflare Workers (edge, sin cold start perceptible).
- **Memoria conversacional persistente** en Cloudflare D1 (SQLite serverless): el agente recuerda los últimos mensajes con cada usuario y los usa como contexto.

## 🏗️ Arquitectura

```
📱 Usuario WhatsApp
       ↓
🔗 Kapso (proxy de Meta Cloud API + gestión de webhooks)
       ↓ POST /webhook
☁️  Cloudflare Worker (este repo)
       ├── Parseo del payload con Zod
       ├── ctx.waitUntil → respuesta async
       │   ├── D1: lee últimos N mensajes (contexto)
       │   ├── Vercel AI SDK + OpenRouter → Gemini 3.1 Flash Lite
       │   ├── Kapso sendText → envía la respuesta
       │   └── D1: guarda user + assistant + upsert user
       └── ACK 200 al webhook (instantáneo)
       ↓
🔗 Kapso → 📱 WhatsApp → Usuario
```

## 🧰 Stack

| Pieza | Tecnología |
|---|---|
| Runtime | Cloudflare Workers (edge) |
| Lenguaje | TypeScript (strict) |
| LLM provider | [OpenRouter](https://openrouter.ai) |
| Modelo default | `google/gemini-3.1-flash-lite-preview` (1M de contexto, ~$0.25 / $1.50 por millón de tokens in/out) |
| AI SDK | [`ai`](https://sdk.vercel.ai) de Vercel + [`@openrouter/ai-sdk-provider`](https://www.npmjs.com/package/@openrouter/ai-sdk-provider) |
| Gateway WhatsApp | [Kapso](https://kapso.ai) (proxy oficial sobre Meta Cloud API) |
| Validación | [zod](https://zod.dev) |
| Memoria | [Cloudflare D1](https://developers.cloudflare.com/d1/) (SQLite serverless, binding nativo) |
| Deploy | [Wrangler](https://developers.cloudflare.com/workers/wrangler/) |

## 📁 Estructura

```
kapso-agente-yt/
├── src/
│   ├── index.ts      # Worker entry, handler del webhook, Zod schema
│   ├── agent.ts      # generateReply() con Vercel AI SDK + OpenRouter
│   ├── kapso.ts      # Cliente mínimo de Kapso (fetch wrapper)
│   ├── memory.ts     # 🧠 Memoria conversacional (D1)
│   └── books.ts      # 📖 Catálogo — personalízalo a gusto
├── migrations/       # Migraciones SQL de D1 (aplicadas con wrangler)
├── scripts/
│   └── setup.mjs     # ⚡ Wizard interactivo (npm run setup)
├── docs/plans/       # Design doc + plan de implementación (contexto completo)
├── wrangler.toml     # Config del Worker (binding D1 incluido)
├── .dev.vars.example # Template de secrets para local
├── CLAUDE.md         # 🤖 Guía para Claude Code
├── AGENTS.md         # 🤖 Guía genérica para otros agentes AI
└── package.json
```

## 🚀 Quick start

### Prerequisitos

1. Cuenta de [Cloudflare](https://cloudflare.com) con Workers habilitado (el free tier alcanza).
2. Cuenta de [Kapso](https://kapso.ai) con un número de WhatsApp activo.
3. Cuenta de [OpenRouter](https://openrouter.ai) con algunos créditos (Gemini Flash Lite es muy barato).
4. Node.js 20+ y `git`.

### Camino rápido — Wizard automatizado ⚡

Si quieres que el repo se configure casi solo:

```bash
git clone https://github.com/<tu-usuario>/kapso-agente-yt.git
cd kapso-agente-yt
npm install
npm run setup        # 👈 wizard interactivo (crea D1, patcha wrangler.toml, aplica migraciones)
```

El wizard te pregunta nombres, crea la base de datos D1, escribe el `database_id` por ti y te imprime los **3 comandos exactos** que tienes que correr para subir secrets y deployar.

> 🔒 **Por seguridad, el wizard NO pide ni sube secrets**. Los subes tú a mano con `wrangler secret put`. Esto evita que tus API keys queden en logs, historiales de shell o repositorios.

### Camino guiado por AI 🤖

¿Usas [Claude Code](https://claude.ai/code), Cursor, Cline u otro agente? El repo incluye `CLAUDE.md` y `AGENTS.md` con instrucciones específicas para que el agente te guíe paso a paso por el setup. Solo:

```bash
git clone https://github.com/<tu-usuario>/kapso-agente-yt.git
cd kapso-agente-yt
claude   # o el comando de tu agente preferido
```

Y pídele "ayúdame a configurar este repo". El agente lee `CLAUDE.md` automáticamente y te lleva de la mano (incluyendo recordarte rotar keys si las leakeas, jamás pedírtelas en chat, etc.).

### Setup local manual (si prefieres entender cada paso)

```bash
# 1. Clonar este repo
git clone https://github.com/<tu-usuario>/kapso-agente-yt.git
cd kapso-agente-yt

# 2. Instalar dependencias
npm install

# 3. Instalar wrangler globalmente si no lo tienes
npm install -g wrangler

# 4. Copiar el template de variables de entorno
cp .dev.vars.example .dev.vars

# 5. Edita .dev.vars con tus keys reales
#    OPENROUTER_API_KEY=sk-or-v1-...
#    KAPSO_API_KEY=...
#    KAPSO_PHONE_NUMBER_ID=...    (el ID numérico del número en Kapso, NO la API key)

# 6. Crear la base de datos D1 (te pide login si es la primera vez)
npx wrangler d1 create kapso-agent-memory
# → Copia el database_id que devuelve y pégalo en wrangler.toml (campo database_id).

# 7. Aplicar la migración inicial a la BD local de D1
npx wrangler d1 migrations apply kapso-agent-memory --local

# 8. Levantar el servidor local
npm run dev
# → Worker corriendo en http://localhost:8787
```

### Probarlo en local con `curl`

```bash
# Health check
curl http://localhost:8787/

# Simular un mensaje entrante de Kapso
curl -X POST http://localhost:8787/webhook \
  -H "Content-Type: application/json" \
  -d '{
    "message": {
      "from": "51999999999",
      "type": "text",
      "text": { "body": "Hola, quiero aprender Rust desde cero" }
    }
  }'
```

> ℹ️ El smoke test local va a fallar en la última etapa (envío final a WhatsApp) porque WhatsApp Business API bloquea el envío de texto libre a usuarios fuera de la ventana de 24 horas. Eso es esperado: solo funciona end-to-end cuando un humano real te escribe primero.

## ☁️ Deploy a Cloudflare Workers

```bash
# 1. Login (abre el browser)
wrangler login

# 2. Subir los 3 secrets (uno por uno, te va a pedir cada valor)
wrangler secret put OPENROUTER_API_KEY
wrangler secret put KAPSO_API_KEY
wrangler secret put KAPSO_PHONE_NUMBER_ID

# 3. Aplicar la migración a la BD remota de D1 (la primera vez)
npx wrangler d1 migrations apply kapso-agent-memory --remote

# 4. Deploy
npm run deploy
# → Te devuelve una URL tipo https://kapso-agente-yt.<tu-usuario>.workers.dev
```

## 🧠 Memoria conversacional (Cloudflare D1)

El agente recuerda los últimos **20 mensajes** con cada usuario y los pasa al LLM como contexto. Eso le permite seguir el hilo: si el usuario dice "el primero que me dijiste" o "ese mismo", el modelo entiende a qué se refiere.

### Cómo funciona

- Una sola tabla `messages` con columna `phone` separa usuarios. Nada de "una tabla por usuario" — eso es un anti-patrón.
- Una tabla `users` lleva `first_seen`, `last_seen` y `total_messages` (UPSERT por mensaje).
- El historial se lee con un índice sobre `(phone, created_at DESC)` → queries instantáneas aunque crezca a millones de filas.
- La memoria es **best-effort**: si D1 falla, el agente igual responde (sin historial). El log queda en `console.error`.
- Ventana configurable en `src/index.ts` (`HISTORY_WINDOW = 20`).

### Schema

```sql
CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_messages_phone_time ON messages(phone, created_at DESC);

CREATE TABLE users (
  phone TEXT PRIMARY KEY,
  name TEXT,
  first_seen INTEGER NOT NULL DEFAULT (unixepoch()),
  last_seen INTEGER NOT NULL DEFAULT (unixepoch()),
  total_messages INTEGER NOT NULL DEFAULT 0
);
```

### Comandos útiles

```bash
# Ver los últimos 20 mensajes en producción
npx wrangler d1 execute kapso-agent-memory --remote \
  --command="SELECT phone, role, substr(content,1,80) AS preview, datetime(created_at,'unixepoch') AS at \
             FROM messages ORDER BY created_at DESC LIMIT 20"

# Ver mensajes de un usuario específico
npx wrangler d1 execute kapso-agent-memory --remote \
  --command="SELECT role, content FROM messages WHERE phone='51999999999' ORDER BY created_at"

# Stats por usuario
npx wrangler d1 execute kapso-agent-memory --remote \
  --command="SELECT phone, total_messages, datetime(last_seen,'unixepoch') AS last_seen FROM users ORDER BY last_seen DESC"

# Exportar TODA la BD (schema + data) a un archivo .sql portable
npx wrangler d1 export kapso-agent-memory --remote --output=backup.sql

# Time travel: restaurar la BD a un punto en el tiempo (hasta 30 días atrás)
npx wrangler d1 time-travel restore kapso-agent-memory --timestamp=2026-04-29T10:00:00Z

# Limpiar mensajes de un usuario (útil para testing)
npx wrangler d1 execute kapso-agent-memory --remote \
  --command="DELETE FROM messages WHERE phone='51999999999'"
```

### ¿Y los costos?

D1 free tier (al momento de escribir esto):
- **5 GB** de storage
- **5 millones de reads/día**
- **100,000 writes/día**

Para un agente de WhatsApp con conversaciones normales, te alcanza para años. Cuando crezcas, el plan pago empieza en \$5/mes.

## 🔗 Conectar el webhook en Kapso

En el dashboard de Kapso → Webhooks → **Create new webhook**:

| Campo | Valor |
|---|---|
| URL | `https://<tu-worker-url>/webhook` |
| Event | `whatsapp.message.received` |
| Active | ✅ Sí |

Envía un mensaje desde tu celular al número de Kapso y deberías recibir la respuesta del bot en 3–5 segundos.

## 🎨 Cómo personalizarlo

### 📖 Cambiar el catálogo

Edita `src/books.ts`. No tiene que ser de libros: puede ser cualquier producto o servicio. Solo respeta la estructura del tipo `Book` (o cámbiala si necesitas otros campos):

```ts
export const BOOKS: Book[] = [
  { id: "01", title: "Mi producto", author: "Alguien", topic: "...", level: "beginner", priceUSD: 29, summary: "..." },
  // ...
];
```

El catálogo entero se inyecta en el system prompt, así que el LLM puede razonar sobre él. Por un tema de tokens, no pases más de ~200 ítems o vas a pagar demasiado por request.

### 🗣️ Cambiar la personalidad del agente

Edita el `SYSTEM_PROMPT` en `src/agent.ts`. Ahí defines el tono, el rol y las reglas. Ejemplos de cosas que puedes cambiar:

- De "librero de tecnología" a "sommelier de vinos", "asesor de viajes", "coach de fitness", etc.
- Idioma, tono, formalidad.
- Reglas del negocio (horarios, políticas, disclaimers).

### 🧠 Cambiar el modelo

En `src/agent.ts`, cambia el string del modelo:

```ts
model: openrouter("google/gemini-3.1-flash-lite-preview"),
```

Por cualquiera de los [modelos disponibles en OpenRouter](https://openrouter.ai/models). Algunas opciones populares:

| Modelo | Fuerte en | Precio aprox. (in/out por 1M tokens) |
|---|---|---|
| `google/gemini-3.1-flash-lite-preview` | Muy barato, contexto 1M, rápido | $0.25 / $1.50 |
| `anthropic/claude-haiku-4-5` | Mejor razonamiento, rápido | ~$1 / $5 |
| `openai/gpt-4o-mini` | Alternativa similar a Gemini Flash | ~$0.15 / $0.60 |
| `anthropic/claude-sonnet-4-5` | Calidad alta, más caro | ~$3 / $15 |

### 🏷️ Cambiar el nombre del Worker

Edita `wrangler.toml` y reemplaza `name = "kapso-agente-yt"` por lo que quieras. Eso determina el subdominio de la URL pública (`<name>.<tu-usuario>.workers.dev`).

## 🧪 Cómo saber si todo funciona

1. `curl https://<tu-worker-url>/` → debe devolver `kapso-agente-yt up`.
2. `wrangler tail` en una terminal → muestra los logs en vivo de producción.
3. Envía un mensaje real desde WhatsApp → deberías ver el POST entrante en los logs y la respuesta llegándote al chat.

## ⚠️ Gotchas importantes

- **Ventana de 24 horas de WhatsApp**: Meta NO permite enviar mensajes de texto libre a usuarios fuera de una ventana de 24h desde su último mensaje. Si necesitas iniciar conversaciones desde el bot, tienes que usar *templates pre-aprobados* (endpoint diferente: `/message_templates/{id}/send`).
- **Siempre devolver 200 al webhook**: si devuelves un código distinto de 2xx, Kapso reintenta y el usuario recibe la respuesta duplicada. El `try/catch` en `src/index.ts` garantiza que siempre se haga ACK con 200.
- **`ctx.waitUntil` es obligatorio**: sin eso, el Worker espera la respuesta del LLM antes de responder al webhook y puede hacer timeout.
- **Secrets vía `wrangler secret put`, NO `wrangler.toml`**: las keys viven encriptadas en Cloudflare, nunca en el repo.
- **`.dev.vars` está en `.gitignore`**: no lo commitees, ni siquiera por error.

## 📚 Recursos

- [Design doc](./docs/plans/2026-04-10-kapso-agente-libros-design.md) — decisiones arquitectónicas.
- [Implementation plan](./docs/plans/2026-04-10-kapso-agente-libros.md) — plan paso a paso que se usó para construirlo.
- [Kapso docs](https://docs.kapso.ai)
- [Vercel AI SDK](https://sdk.vercel.ai/docs)
- [OpenRouter models](https://openrouter.ai/models)
- [Cloudflare Workers docs](https://developers.cloudflare.com/workers/)

## 📄 Licencia

[MIT](./LICENSE) — úsalo como quieras, haz fork, modifícalo, súbelo a producción, véndelo. La atribución no es requerida, pero siempre es bienvenida.
