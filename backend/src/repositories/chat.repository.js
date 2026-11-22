import { ApiError } from '../middleware/errors.js';

const conversationColumns = 'id::text AS id, title, created_at AS "createdAt", updated_at AS "updatedAt"';
const messageColumns = `
  m.id::text AS id, m.conversation_id::text AS "conversationId", m.sequence_number AS "sequenceNumber",
  m.role, m.content, m.status, m.request_id AS "requestId", m.source_references AS "sourceReferences",
  m.created_at AS "createdAt", m.updated_at AS "updatedAt"`;

export async function createConversation(pool, userId, title) {
  const { rows } = await pool.query(
    `INSERT INTO public.ai_conversations (user_id, title) VALUES ($1, $2)
     RETURNING ${conversationColumns}`,
    [userId, title],
  );
  return rows[0];
}

export async function listConversations(pool, userId) {
  const { rows } = await pool.query(
    `SELECT ${conversationColumns} FROM public.ai_conversations
     WHERE user_id = $1 ORDER BY updated_at DESC, ai_conversations.id DESC`,
    [userId],
  );
  return rows;
}

export async function ownsConversation(pool, userId, id) {
  const { rowCount } = await pool.query(
    'SELECT 1 FROM public.ai_conversations WHERE user_id = $1 AND id = $2',
    [userId, id],
  );
  return rowCount === 1;
}

export async function deleteConversation(pool, userId, id) {
  const { rows } = await pool.query(
    'DELETE FROM public.ai_conversations WHERE user_id = $1 AND id = $2 RETURNING id::text AS id',
    [userId, id],
  );
  return rows[0];
}

export async function listMessages(pool, userId, id, { afterSequence, limit }) {
  const { rows } = await pool.query(
    `SELECT ${messageColumns}
     FROM public.ai_conversations AS c
     LEFT JOIN LATERAL (
       SELECT * FROM public.ai_messages
       WHERE conversation_id = c.id AND sequence_number > $3
       ORDER BY sequence_number LIMIT $4
     ) AS m ON true
     WHERE c.user_id = $1 AND c.id = $2
     ORDER BY m.sequence_number`,
    [userId, id, afterSequence, limit + 1],
  );
  if (rows.length === 0) return null;
  const messages = rows[0].id === null ? [] : rows.slice(0, limit);
  return {
    messages,
    nextAfterSequence: rows.length > limit ? messages.at(-1).sequenceNumber : null,
  };
}

async function withLockedConversation(pool, userId, id, write) {
  const client = await pool.connect();
  let discardClient = false;
  try {
    await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
    // Serialize allocation, finalization and deletion on the same parent row.
    const { rowCount } = await client.query(
      'SELECT id FROM public.ai_conversations WHERE user_id = $1 AND id = $2 FOR UPDATE',
      [userId, id],
    );
    const result = rowCount === 1 ? await write(client) : null;
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      discardClient = true;
    }
    throw error;
  } finally {
    client.release(discardClient);
  }
}

function touchConversation(client, id) {
  return client.query(
    'UPDATE public.ai_conversations SET updated_at = statement_timestamp() WHERE id = $1',
    [id],
  );
}

export function reserveTurn(pool, userId, id, { requestId, content }) {
  return withLockedConversation(pool, userId, id, async (client) => {
    const { rows } = await client.query(
      `SELECT ${messageColumns} FROM public.ai_messages AS m
       WHERE m.conversation_id = $1 AND m.request_id = $2 ORDER BY m.sequence_number`,
      [id, requestId],
    );
    const userMessage = rows.find(({ role }) => role === 'user');
    const assistantMessage = rows.find(({ role }) => role === 'assistant');
    if (userMessage && userMessage.content.trim() !== content) {
      throw new ApiError(409, 'REQUEST_ID_CONFLICT', 'This request ID was used for different content.');
    }
    if (userMessage && assistantMessage && assistantMessage.status !== 'failed') {
      return { kind: 'replay', userMessage, assistantMessage };
    }
    if (userMessage && assistantMessage) {
      const { rows: [pending] } = await client.query(
        `UPDATE public.ai_messages AS m SET status = 'pending', content = '', source_references = NULL,
           updated_at = statement_timestamp()
         WHERE m.id = $1 RETURNING ${messageColumns}`,
        [assistantMessage.id],
      );
      await touchConversation(client, id);
      return { kind: 'retry', userMessage, assistantMessage: pending };
    }
    // A request ID can already belong to an assistant-only flow or a legacy row.
    if (rows.length > 0) {
      throw new ApiError(409, 'REQUEST_ID_CONFLICT', 'This request ID is already in use.');
    }

    const { rows: inserted } = await client.query(
      `WITH last_message AS (
         SELECT COALESCE(MAX(sequence_number), 0) AS sequence_number
         FROM public.ai_messages WHERE conversation_id = $1
       )
       INSERT INTO public.ai_messages AS m (conversation_id, sequence_number, role, content, status, request_id)
       SELECT $1, sequence_number + 1, 'user', $2, 'completed', $3 FROM last_message
       UNION ALL
       SELECT $1, sequence_number + 2, 'assistant', '', 'pending', $3 FROM last_message
       RETURNING ${messageColumns}`,
      [id, content, requestId],
    );
    await touchConversation(client, id);
    return {
      kind: 'new',
      userMessage: inserted.find(({ role }) => role === 'user'),
      assistantMessage: inserted.find(({ role }) => role === 'assistant'),
    };
  });
}

export function finishTurn(pool, userId, id, assistantId, { status, content }) {
  return withLockedConversation(pool, userId, id, async (client) => {
    const { rows: [assistant] } = await client.query(
      `UPDATE public.ai_messages AS m SET status = $3, content = $4, updated_at = statement_timestamp()
       WHERE m.conversation_id = $1 AND m.id = $2 AND m.role = 'assistant' AND m.status = 'pending'
       RETURNING ${messageColumns}`,
      [id, assistantId, status, content],
    );
    if (assistant) await touchConversation(client, id);
    return assistant;
  });
}
