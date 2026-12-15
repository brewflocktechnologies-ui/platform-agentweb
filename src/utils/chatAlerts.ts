/** What the new-chat alerts show and when they sound. No Vue here, so it is easy to test. */
import type { ChatAssignment, ChatConversation } from '@/api/areas/chatTypes'

/** An offer is open until it runs out. */
export const liveOffers = (offers: ChatAssignment[], now: number): ChatAssignment[] =>
  offers.filter((o) => o.offerExpiresAt === null || o.offerExpiresAt > now)

/**
 * The conversations of the caller with something to read. The list does not say who wrote the last message, so this
 * is "the last message is after the caller's read cursor": the caller's own reply moves their cursor, so it does not
 * count, and a thread that is open and showing reads itself. Closed conversations never alert.
 */
export const unreadConversations = (
  conversations: ChatConversation[],
  meId: string,
): ChatConversation[] =>
  conversations.filter(
    (c) =>
      c.lifecycle === 'OPEN' &&
      c.assignedAgentUserId === meId &&
      c.lastMessageSeq > c.myLastReadSeq,
  )

/** The number on the Inbox menu entry: open offers plus conversations with unread customer messages. */
export const alertCount = (
  offers: ChatAssignment[],
  conversations: ChatConversation[],
  meId: string,
  now: number,
): number => liveOffers(offers, now).length + unreadConversations(conversations, meId).length

/** Hidden at 0, `9+` above 9. */
export const badgeText = (n: number): string => (n <= 0 ? '' : n > 9 ? '9+' : String(n))

/** For a screen reader: the count in words. */
export const newText = (n: number): string => (n > 9 ? 'more than 9 new' : `${n} new`)

/** The label of the Inbox entry when the sidebar shows icons only (the badge is not there to be read). */
export const inboxLabel = (n: number): string => (n > 0 ? `Inbox, ${newText(n)}` : 'Inbox')

const PREFIX = /^\(\d+\+?\) /

/** The tab title with `(n) ` in front while n > 0. Any earlier prefix is replaced. */
export const titleWithCount = (title: string, n: number): string => {
  const bare = title.replace(PREFIX, '')
  return n > 0 ? `(${n > 9 ? '9+' : n}) ${bare}` : bare
}

export interface AlertSnapshot {
  offers: Array<{ id: string }>
  conversations: Array<
    Pick<ChatConversation, 'id' | 'lastMessageSeq' | 'myLastReadSeq' | 'lifecycle'> & {
      assignedAgentUserId: string | null
    }
  >
}

export const CHIME_GAP_MS = 1_500

/**
 * Decides when the chime sounds. The first snapshot only sets the baseline (never a sound on first load); after it, a
 * chime is due for an offer not seen before, or for a conversation whose last message is newer than any seen and
 * unread, unless that conversation is the one open and showing. Each offer and each message sounds once, and at
 * most one chime per `CHIME_GAP_MS`. A conversation seen for the first time (just accepted) is a baseline too.
 */
export function createChimeDecider(meId: () => string) {
  let started = false
  const offers = new Set<string>()
  const seqs = new Map<string, number>()
  let last = -Infinity

  return function decide(
    snapshot: AlertSnapshot,
    ctx: { now: number; openConversationId?: string; visible: boolean },
  ): boolean {
    let fresh = false
    for (const o of snapshot.offers) {
      if (!offers.has(o.id)) {
        offers.add(o.id)
        if (started) fresh = true
      }
    }
    for (const c of snapshot.conversations) {
      const known = seqs.get(c.id)
      if (known === undefined || c.lastMessageSeq > known) {
        seqs.set(c.id, c.lastMessageSeq)
        const showing = c.id === ctx.openConversationId && ctx.visible
        if (
          started &&
          known !== undefined &&
          c.lifecycle === 'OPEN' &&
          c.assignedAgentUserId === meId() &&
          c.lastMessageSeq > c.myLastReadSeq &&
          !showing
        )
          fresh = true
      }
    }
    started = true
    if (!fresh || ctx.now - last < CHIME_GAP_MS) return false
    last = ctx.now
    return true
  }
}
