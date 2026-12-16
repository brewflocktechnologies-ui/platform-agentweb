import { computed, reactive, type ComputedRef, type MaybeRefOrGetter, toValue } from 'vue'

/** The customer's "is typing" is dropped after this long without a fresh `typing:true`. */
export const TYPING_TTL_MS = 6_000

/** Who is typing now: conversation id -> true. Typing is ephemeral, so it lives here and never in the query cache. */
const typingNow = reactive<Record<string, true>>({})
const timers = new Map<string, ReturnType<typeof setTimeout>>()

export function clearTyping(conversationId: string): void {
  clearTimeout(timers.get(conversationId))
  timers.delete(conversationId)
  delete typingNow[conversationId]
}

/** A realtime event: `typing:true` (re)starts the countdown, `typing:false` ends it at once. */
export function setTyping(conversationId: string, typing: boolean): void {
  if (!typing) return clearTyping(conversationId)
  clearTimeout(timers.get(conversationId))
  typingNow[conversationId] = true
  timers.set(
    conversationId,
    setTimeout(() => clearTyping(conversationId), TYPING_TTL_MS),
  )
}

export function clearAllTyping(): void {
  for (const id of [...timers.keys()]) clearTyping(id)
}

/** Whether the customer of this conversation is typing right now. */
export function useCustomerTyping(
  conversationId: MaybeRefOrGetter<string | undefined>,
): ComputedRef<boolean> {
  return computed(() => {
    const id = toValue(conversationId)
    return !!id && typingNow[id] === true
  })
}
