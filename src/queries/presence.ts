/**
 * The running heartbeat's stop, so that signing out and switching tenant can end the agent's session while the
 * BFF session and the tenant header are still the ones it was started with.
 */
let stop: (() => unknown) | undefined

export const setPresence = (end: (() => unknown) | undefined) => {
  stop = end
}

export async function endPresence(): Promise<void> {
  const end = stop
  stop = undefined
  await end?.()
}
