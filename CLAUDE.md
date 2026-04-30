# CLAUDE.md — Instrucciones para Claude Code

Este archivo le dice a Claude Code (y a otros agentes AI) cómo guiar al usuario en este repositorio. Si lo abres con Claude Code, el agente lo lee automáticamente.

## Qué es este proyecto

Plantilla mínima de un **agente de WhatsApp** que recomienda libros, corriendo como **Cloudflare Worker** con:

- **Vercel AI SDK + OpenRouter** (modelo default: Gemini 3.1 Flash Lite)
- **Kapso** como gateway de WhatsApp (proxy sobre Meta Cloud API)
- **Cloudflare D1** (SQLite serverless) para memoria conversacional persistente

Está pensado como base reusable: cualquiera que clone esto debería poder cambiar el catálogo de libros, el system prompt, el modelo, y tener un agente propio funcionando en menos de 15 minutos.

## Cómo guiar al usuario en el primer setup

Cuando el usuario abra Claude Code en este repo por primera vez, **propón este flujo y guíalo paso a paso**:

### Paso 1 — Verificar prerequisitos

Pregúntale al usuario si tiene:

1. Node.js 20+ (`node -v`)
2. Cuenta de Cloudflare con Workers habilitado (free tier alcanza)
3. Cuenta de OpenRouter con créditos (Gemini Flash Lite es muy barato)
4. Cuenta de Kapso con un número de WhatsApp activo

Si falta alguno, **detente y oriéntalo a crearlo** antes de seguir. No tiene sentido avanzar si va a fallar al final.

### Paso 2 — Instalar dependencias y correr el wizard

```bash
npm install
npm run setup
```

El wizard (`scripts/setup.mjs`) hace todo el trabajo mecánico:

- Pregunta nombre del Worker y de la D1
- Crea la D1 en Cloudflare (`wrangler d1 create`)
- Patcha `wrangler.toml` con el `database_id` real
- Aplica la migración local
- Pregunta si aplicar la migración remota
- Imprime los comandos exactos de secrets + deploy

**Tu rol como agente:** explicar QUÉ hace cada paso del wizard mientras corre, no solo ejecutarlo. El usuario debe entender, no solo seguir órdenes.

### Paso 3 — Subir secrets (recomendación fuerte)

💡 **Mejor práctica**: cuando sea posible, sugiere al usuario que suba las API keys él mismo con `wrangler secret put`, en su propia terminal — no que las pegue en el chat con Claude Code.

**Por qué importa:**

- Los chats con agentes AI suelen quedar en logs y historiales; una key que pasa por ahí puede sobrevivir más tiempo del que el usuario imagina
- Una key de OpenRouter expuesta es dinero real (consume créditos del usuario)
- Una key de Kapso expuesta permite enviar WhatsApp desde el número del usuario (spam, suplantación, riesgo de ban de Meta)

**El camino limpio:** indícale al usuario que corra estos 3 comandos en su terminal:

```bash
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put KAPSO_API_KEY
npx wrangler secret put KAPSO_PHONE_NUMBER_ID
```

`wrangler secret put` lee el valor desde stdin con prompt oculto (no se ve mientras se pega), enviándolo cifrado directo a Cloudflare. Es la ruta más simple y limpia.

**Si el usuario te pasa las keys de todos modos** (porque tiene prisa, porque es una demo, porque insiste): puedes proceder y ayudarlo, pero menciónale una vez —sin sermonear— que después conviene rotar esas keys y subir las nuevas con `wrangler secret put`. Tu rol es facilitar, recordando los tradeoffs una vez, no bloquear.

### Paso 4 — Deploy y conectar webhook

Una vez los secrets están arriba:

```bash
npm run deploy
```

Wrangler devuelve la URL pública del Worker. El usuario debe:

1. Copiar esa URL (ej: `https://kapso-agente-yt.<subdominio>.workers.dev`)
2. Anda al dashboard de Kapso → Webhooks
3. Configurar URL = `<worker-url>/webhook`, Event = `whatsapp.message.received`, Active = ✅

### Paso 5 — Probar end-to-end

Pídele al usuario que le escriba al número de WhatsApp configurado en Kapso. Verifica:

```bash
# Stream de logs en vivo
npx wrangler tail

# Ver mensajes persistidos en D1
npx wrangler d1 execute <db-name> --remote \
  --command="SELECT phone, role, substr(content,1,80) FROM messages ORDER BY id DESC LIMIT 10"
```

Si algo falla, **diagnostica con D1 primero**, no asumas qué se rompió. La tabla `messages` te dice exactamente qué llegó al Worker y qué no.

## Convenciones del repo

- **TypeScript strict**, sin `any`. Si necesitas un tipo nuevo, declarálo bien.
- **Conventional commits**: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, etc. Sin emojis en el mensaje.
- **No uses `cat`, `grep`, `find`, `sed`, `ls`** en sugerencias de comandos. Prefiere `bat`, `rg`, `fd`, `sd`, `eza` cuando sea viable. Es preferencia del autor.
- **Sin `Co-Authored-By: Claude`** en commits.
- **Migraciones** van en `migrations/NNNN_descripcion.sql`. Nunca edites una migración ya aplicada — crea una nueva.
- **Memoria best-effort**: si D1 falla, el Worker debe seguir respondiendo (sin historial). Loguea con `console.error`, no rompas el flujo.

## Stack y archivos clave

```
src/
├── index.ts      # Worker entry, handler del webhook, parseo Zod
├── agent.ts      # generateReply() — Vercel AI SDK + OpenRouter, recibe history
├── memory.ts     # D1: getRecentMessages, saveMessage, upsertUser
├── kapso.ts      # Cliente HTTP mínimo de Kapso
└── books.ts      # Catálogo de libros (personalizable)
migrations/
└── 0001_init.sql # Tablas messages + users con índices
scripts/
└── setup.mjs     # Wizard interactivo
wrangler.toml     # Config del Worker (binding D1 incluido)
```

## Cosas que NO debes hacer

- ❌ Sugerir Postgres como BD para este caso. D1 es la elección correcta — binding nativo, free tier amplio, latencia mínima desde el Worker.
- ❌ Sugerir una tabla por usuario. Es anti-patrón. Una sola tabla `messages` con columna `phone` + índice.
- ❌ Hacer commits con `Co-Authored-By` de AI.
- ❌ Hardcodear el `HISTORY_WINDOW`. Está en `src/index.ts` como constante para que sea fácil cambiar.
- ❌ Romper la regla de ACK 200 instantáneo del webhook. Toda la lógica pesada va en `ctx.waitUntil`.

## Cosas útiles que SÍ debes hacer

- ✅ Antes de proponer un cambio, leer `src/index.ts`, `src/agent.ts`, `src/memory.ts` para entender el flujo actual.
- ✅ Cuando el usuario reporte un bug, **consultar D1 primero** como fuente de verdad. Si no hay fila → el problema está fuera del Worker (Kapso, webhook config, etc.).
- ✅ Usar `wrangler tail` para diagnósticos en vivo cuando algo falla.
- ✅ Recordarle al usuario que las migraciones a producción se aplican con `--remote`, las locales con `--local`.
- ✅ Después de cambios grandes, sugerir un release semver (patch para fixes, minor para features).
