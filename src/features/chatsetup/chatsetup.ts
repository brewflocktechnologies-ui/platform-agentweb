import { ApiError, type ChatInbox } from '@/api'
import { chatError } from '@/features/chat/chatErrors'

/** A person's name for a user id: from the workspace members, else the id itself. */
export type Person = { name: string; email: string | null }
export const personOf = (people: Map<string, Person>, userId: string): Person =>
  people.get(userId) ?? { name: userId, email: null }

export const inboxName = (inboxes: ChatInbox[], id: string) =>
  inboxes.find((i) => i.id === id)?.name ?? 'Unknown inbox'

/**
 * What a customer's page would carry to show the widget. An example only: the widget itself is not built yet, so
 * the two origins are placeholders to be replaced when it is.
 */
export const embedSnippet = (publicKey: string) =>
  `<!-- Example only: the chat widget is not available yet, so this script does not load. -->
<script
  src="https://WIDGET-ORIGIN/widget.js"
  data-widget-key="${publicKey}"
  data-api-origin="https://API-ORIGIN"
  async
></script>`

/** The words for a refused setup call: the server's own detail for a 400 (what was wrong with the input), else `chatError`. */
export const setupError = (error: unknown, fallback = 'Please try again.') =>
  error instanceof ApiError && error.status === 400 && error.message
    ? error.message
    : chatError(error, fallback)
