import { computed, onScopeDispose, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useChatContext } from '@/composables/useChatContext'
import { useReceived } from '@/composables/useDeliveredCursor'
import {
  useAgentHeartbeat,
  useMyAgentQuery,
  useMyConversationsQuery,
  useOffersQuery,
} from '@/queries/chatWork'
import { useRealtime } from '@/realtime/useRealtime'
import { useSoundStore } from '@/stores/sound'
import {
  alertCount,
  createChimeDecider,
  titleWithCount,
  unreadConversations,
} from '@/utils/chatAlerts'
import { chime, unlockAudioOnGesture } from '@/utils/chime'

/** The number on the Inbox menu entry, written by `useChatAlerts` (mounted once by the shell) and read by the sidebar. */
export const chatAlertCount = ref(0)

/**
 * The agent's chat on every page, mounted once by the shell: the heartbeat that lets the server offer chats (also from
 * a hidden tab), the offers the shell shows, the count for the Inbox entry and the tab title, the chime,
 * and the delivered cursor for messages that arrive while another page is open. It does nothing without a tenant,
 * a workspace, human chat in the plan, the `chat.agent` permission and an enrolled agent (404 is "no alerts").
 * It reuses the Inbox queries and the one shared live connection.
 */
export function useChatAlerts() {
  const route = useRoute()
  const sound = useSoundStore()
  const chat = useChatContext()

  // The Inbox page does this too; here it makes sure a workspace is chosen on every page.
  watch(
    () => chat.workspaces.value,
    (list) => list.length > 0 && chat.ensure(list.map((w) => w.id)),
    { immediate: true },
  )

  const eligible = computed(() => chat.chatEnabled.value === true && chat.can('chat.agent'))
  const wsId = computed(() => (eligible.value ? chat.workspaceId.value : null))
  const agent = useMyAgentQuery(wsId)
  const enrolled = computed(() => !!agent.data.value)
  useRealtime(enrolled)
  // Offers come from every workspace of the tenant: once enrolled, selecting another workspace keeps the heartbeat
  const enrolledIn = ref<string | null>(null)
  watch(
    enrolled,
    (on) => {
      if (on) enrolledIn.value = chat.tenant.id.value
    },
    { immediate: true },
  )
  useAgentHeartbeat(() => !!enrolledIn.value && enrolledIn.value === chat.tenant.id.value)
  const offers = useOffersQuery(wsId, enrolled)
  const mine = useMyConversationsQuery(wsId, enrolled)
  const received = useReceived(wsId)

  const now = ref(Date.now())
  const timer = setInterval(() => (now.value = Date.now()), 1000)
  const visible = ref(document.visibilityState !== 'hidden')
  const onVisibility = () => (visible.value = document.visibilityState !== 'hidden')
  document.addEventListener('visibilitychange', onVisibility)
  const stopUnlock = unlockAudioOnGesture()

  const meId = computed(() => agent.data.value?.userId ?? '')
  const count = computed(() =>
    enrolled.value && offers.data.value && mine.data.value
      ? alertCount(offers.data.value, mine.data.value, meId.value, now.value)
      : 0,
  )
  watch(count, (n) => (chatAlertCount.value = n), { immediate: true })

  // The chime: a new decider (a new baseline) for every workspace, so switching never sounds.
  let decide = createChimeDecider(() => meId.value)
  watch(wsId, () => (decide = createChimeDecider(() => meId.value)))
  watch([() => offers.data.value, () => mine.data.value], ([o, c]) => {
    if (!o || !c) return
    const open = route.path.startsWith('/inbox/') ? route.params.id : undefined
    const due = decide(
      { offers: o, conversations: c },
      {
        now: Date.now(),
        openConversationId: typeof open === 'string' ? open : undefined,
        visible: visible.value,
      },
    )
    if (due && sound.on) chime()
  })

  // What the list says has arrived (an open thread reports its own messages exactly).
  watch(
    () => mine.data.value,
    (list) => {
      for (const c of unreadConversations(list ?? [], meId.value)) received(c.id, c.lastMessageSeq)
    },
    { immediate: true },
  )

  // The tab title keeps `(n) ` in front while n > 0, also after the route sets a new title.
  const apply = () => {
    const title = titleWithCount(document.title, count.value)
    if (title !== document.title) document.title = title
  }
  const observer = new MutationObserver(apply)
  const titleEl = document.querySelector('title')
  if (titleEl) observer.observe(titleEl, { childList: true, characterData: true, subtree: true })
  watch(count, apply, { immediate: true })

  onScopeDispose(() => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisibility)
    stopUnlock()
    observer.disconnect()
    chatAlertCount.value = 0
    document.title = titleWithCount(document.title, 0)
  })
  return { count, workspaceId: wsId, offers: computed(() => offers.data.value ?? []) }
}
