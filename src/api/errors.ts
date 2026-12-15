/** What the server refused with, as a status the screens can word and a problem `detail` they may show. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** The machine-readable `code` of the problem, e.g. CHAT_NOT_ENABLED. */
    readonly code?: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}
