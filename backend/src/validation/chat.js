import { ApiError } from '../middleware/errors.js';

function invalid(field) {
  throw new ApiError(422, 'VALIDATION_FAILED', 'The request contains an invalid value.', { field });
}

function readObject(body, fields) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) invalid('body');
  for (const field of Object.keys(body)) {
    if (!fields.includes(field)) invalid(field);
  }
}

function readText(value, maxLength, field) {
  if (typeof value !== 'string' || !value.isWellFormed() || value.includes('\0')) invalid(field);
  const text = value.trim();
  if (!text || text.length > maxLength) invalid(field);
  return text;
}

export function readConversation(body) {
  readObject(body, ['title']);
  return body.title == null ? null : readText(body.title, 120, 'title');
}

export function readTurn(body) {
  readObject(body, ['content', 'requestId', 'locale']);
  const { locale = 'tr' } = body;
  if (locale !== 'tr' && locale !== 'en') invalid('locale');
  return {
    content: readText(body.content, 4000, 'content'),
    requestId: readText(body.requestId, 128, 'requestId'),
    locale,
  };
}

export function readConversationId(id) {
  if (!/^[1-9][0-9]{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n) invalid('id');
  return id;
}

function readInteger(value, min, max, fallback, field) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[0-9]{1,10}$/.test(value)) invalid(field);
  const number = Number(value);
  if (number < min || number > max) invalid(field);
  return number;
}

export function readHistoryQuery({ afterSequence, limit }) {
  return {
    afterSequence: readInteger(afterSequence, 0, 2147483647, 0, 'afterSequence'),
    limit: readInteger(limit, 1, 100, 25, 'limit'),
  };
}
