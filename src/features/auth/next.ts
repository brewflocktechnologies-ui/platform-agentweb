/** Where to go after sign-in: a path inside this app, never another site. */
export function safeNext(raw: unknown): string {
  return typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/agents'
}
