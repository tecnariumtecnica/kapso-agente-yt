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
