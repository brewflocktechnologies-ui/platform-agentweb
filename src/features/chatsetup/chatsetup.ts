import { ApiError, type ChatInbox } from '@/api'
import { chatError } from '@/features/chat/chatErrors'
import { trimChar } from '@/utils/trim'

/** A person's name for a user id: from the workspace members, else the id itself. */
export type Person = { name: string; email: string | null }
export const personOf = (people: Map<string, Person>, userId: string): Person =>
  people.get(userId) ?? { name: userId, email: null }

export const inboxName = (inboxes: ChatInbox[], id: string) =>
  inboxes.find((i) => i.id === id)?.name ?? 'Unknown inbox'

/**
 * Where the chat widget and the platform API are served for customers' pages, from `VITE_WIDGET_ORIGIN` and
 * `VITE_API_ORIGIN` (see .env.example). Not set: the local stack's hosts in development, else a placeholder the
 * person replaces in the snippet.
 */
const originFrom = (value: string | undefined, local: string, placeholder: string) =>
  trimChar((value ?? '').trim(), '/', 'end') || (import.meta.env.DEV ? local : placeholder)
export const widgetOrigin = () =>
  originFrom(
    import.meta.env.VITE_WIDGET_ORIGIN,
    'http://widget.platform.localhost',
    'https://WIDGET-ORIGIN',
  )
export const apiOrigin = () =>
  originFrom(import.meta.env.VITE_API_ORIGIN, 'http://api.platform.localhost', 'https://API-ORIGIN')

/** What a customer's page carries to show the widget: one script tag. The site must allow that page's origin. */
export const embedSnippet = (publicKey: string, widget = widgetOrigin(), api = apiOrigin()) =>
  `<script
  src="${widget}/embed/v1/loader.js"
  data-system="default"
  data-widget-key="${publicKey}"
  data-api="${api}"
  async
></script>`

/** The words for a refused setup call: the server's own detail for a 400 (what was wrong with the input), else `chatError`. */
export const setupError = (error: unknown, fallback = 'Please try again.') =>
  error instanceof ApiError && error.status === 400 && error.message
    ? error.message
    : chatError(error, fallback)
