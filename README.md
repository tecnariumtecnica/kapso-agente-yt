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
