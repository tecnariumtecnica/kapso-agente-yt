// Conversational memory persisted in Cloudflare D1.
// One table for messages (one row per WhatsApp message), one for users.
// Users are identified by phone number — no per-user tables.

export type ChatRole = "user" | "assistant";

export type ChatMessage = {
  role: ChatRole;
  content: string;
};

/**
 * Returns the latest `limit` messages for a given phone, ordered chronologically
 * (oldest first) so the array can be fed directly to the LLM as conversation context.
 */
export async function getRecentMessages(
  db: D1Database,
  phone: string,
  limit = 20,
): Promise<ChatMessage[]> {
  const stmt = db
    .prepare(
      "SELECT role, content FROM messages WHERE phone = ?1 ORDER BY created_at DESC LIMIT ?2",
    )
    .bind(phone, limit);

  const { results } = await stmt.all<{ role: ChatRole; content: string }>();
  // We pulled DESC for the LIMIT to be cheap on the index, but the LLM needs ASC.
  return results.reverse();
}

/**
 * Persists a single message. Caller decides the role.
 */
export async function saveMessage(
  db: D1Database,
  phone: string,
  role: ChatRole,
  content: string,
): Promise<void> {
  await db
    .prepare(
      "INSERT INTO messages (phone, role, content) VALUES (?1, ?2, ?3)",
    )
    .bind(phone, role, content)
    .run();
}

/**
 * Creates the user row on first contact, or bumps `last_seen` and `total_messages`
 * on subsequent contacts. Idempotent and cheap (single statement via UPSERT).
 */
export async function upsertUser(
  db: D1Database,
  phone: string,
  name?: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO users (phone, name, first_seen, last_seen, total_messages)
       VALUES (?1, ?2, unixepoch(), unixepoch(), 1)
       ON CONFLICT(phone) DO UPDATE SET
         last_seen = unixepoch(),
         total_messages = total_messages + 1,
         name = COALESCE(excluded.name, users.name)`,
    )
    .bind(phone, name ?? null)
    .run();
}
