/**
 * The mock's stand-in for the live-update server: customerSays publishes here and the realtime adapter listens,
 * so the screens can be shown and tested receiving events without a server. Nothing here runs in real mode.
 */
export const LOCAL_ENDPOINT = 'local:mock'

const target = new EventTarget()

export function publishLocal(data: unknown): void {
  target.dispatchEvent(new CustomEvent('event', { detail: data }))
}

/** Listens for published events; returns the way to stop. */
export function listenLocal(fn: (data: unknown) => void): () => void {
  const handler = (e: Event) => fn((e as CustomEvent).detail)
  target.addEventListener('event', handler)
  return () => target.removeEventListener('event', handler)
}
