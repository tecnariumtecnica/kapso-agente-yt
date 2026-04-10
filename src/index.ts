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
