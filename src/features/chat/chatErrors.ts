import { ApiError } from '@/api'

/** What each `CHAT_*` refusal of platform-core means to the person, in plain words. */
const WORDS: Record<string, string> = {
  CHAT_NOT_ENABLED: 'Chat is not included in this tenant’s plan.',
  CHAT_FORBIDDEN: 'You are not allowed to do this in this workspace.',
  CHAT_NOT_ASSIGNED: 'This conversation is not assigned to you.',
  CHAT_NOT_FOUND: 'It no longer exists, or you are not enrolled as an agent here.',
  CHAT_INBOX_CODE_TAKEN: 'Another inbox already uses this code.',
  CHAT_INBOX_NOT_AVAILABLE: 'That inbox is not available.',
  CHAT_AGENT_INVALID: 'That person is not an agent of this workspace.',
  CHAT_AGENT_NOT_ELIGIBLE: 'You cannot take this now: set yourself available first.',
  CHAT_CAPACITY_UNAVAILABLE: 'You have no free slot for another conversation.',
  CHAT_QUEUE_ENTRY_NOT_WAITING: 'Someone else already took this one.',
  CHAT_OFFER_EXPIRED: 'The offer expired.',
  CHAT_ASSIGNMENT_STATE_CONFLICT: 'This offer was already answered.',
  CHAT_CONVERSATION_CLOSED: 'The conversation is closed.',
  CHAT_IDEMPOTENCY_CONFLICT: 'That message id was used for a different message.',
  CHAT_MESSAGE_TOO_LARGE: 'A message can be at most 8192 bytes.',
  CHAT_CURSOR_OUT_OF_RANGE: 'There is no such message yet.',
  CHAT_BUSY: 'It was changed by someone else. Try again.',
  CHAT_REALTIME_UNAVAILABLE: 'Live updates are not available; the page refreshes by itself.',
}

/** The words for a chat refusal: by its code, else by status, else `fallback`. */
export function chatError(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback
  if (error.code && WORDS[error.code]) return WORDS[error.code]!
  if (error.status === 403) return 'You are not allowed to do this.'
  if (error.status === 404) return 'It no longer exists.'
  if (error.status === 409 || error.status === 422) return error.message
  if (error.status === 429) return 'Too many tries just now. Wait a moment.'
  return fallback
}
