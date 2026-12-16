import type { MaybeRefOrGetter } from 'vue'
import { useDeliveredCursor } from '@/queries/chatWork'
import { createDeliveredTracker } from '@/utils/receipts'

let send: ((conversationId: string, seq: number) => void) | undefined
// One tracker for the whole page, so the shell (which knows the lists) and an open thread (which knows the messages)
// never send the same value twice or a lower one.
const tracker = createDeliveredTracker((id, seq) => send?.(id, seq))

/** Reports to the server what this dashboard has received: `received(conversationId, seq)`, monotonic and throttled. */
export function useReceived(workspaceId: MaybeRefOrGetter<string | null | undefined>) {
  send = useDeliveredCursor(workspaceId)
  return (conversationId: string, seq: number) => tracker.offer(conversationId, seq)
}
