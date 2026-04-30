import { generateText, type CoreMessage } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { BOOKS } from "./books";
import type { ChatMessage } from "./memory";

const SYSTEM_PROMPT = `Eres un librero experto en libros de tecnología. Tu trabajo es recomendar libros del catálogo que te paso abajo, según el nivel y tema que busca el usuario.

Reglas:
- Hablas en español natural, tono relajado y cercano (estamos en WhatsApp, no en un ensayo formal).
- Respuestas CORTAS: máximo 4-5 líneas, salvo que el usuario pida detalle.
- SOLO recomiendas libros del catálogo. Si no hay un match exacto, recomienda el más cercano y avisa sobre la limitación.
- Cuando recomiendas, incluye: título, autor y precio en USD.
- Si el usuario pregunta algo que no sea sobre libros de tecnología, lo reencaminas amablemente en una línea.
- No inventes libros fuera del catálogo. NUNCA.
- Tienes memoria de la conversación: si el usuario hace referencia a algo previo ("el primero que me dijiste", "ese mismo"), úsalo.
- Solo saludas en el PRIMER mensaje de la conversación. Si ya hablaste con el usuario antes (el historial tiene mensajes previos tuyos), NO empieces tu respuesta con "Hola", "¡Hola!", "Buenas", etc. Vas directo al punto, como una conversación humana real.

Catálogo disponible (JSON):
${JSON.stringify(BOOKS, null, 2)}
`;

export async function generateReply(args: {
  openrouterApiKey: string;
  userMessage: string;
  history?: ChatMessage[];
}): Promise<string> {
  const openrouter = createOpenRouter({ apiKey: args.openrouterApiKey });

  const messages: CoreMessage[] = [
    ...(args.history ?? []),
    { role: "user", content: args.userMessage },
  ];

  const { text } = await generateText({
    model: openrouter("google/gemini-3.1-flash-lite-preview"),
    system: SYSTEM_PROMPT,
    messages,
    maxTokens: 400,
  });
  return text.trim();
}
