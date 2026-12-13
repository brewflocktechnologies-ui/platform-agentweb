import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { readStored, writeStored } from './storage'

const KEY = 'bf-ui'

export type InboxFilter = 'open' | 'mine' | 'waiting' | 'mentions' | 'ai' | 'resolved-ai' | 'web'
export type InboxSort = 'newest' | 'oldest'

/** How the person has arranged the screen. Server data lives in TanStack Query, never here. */
export const useUiStore = defineStore('ui', () => {
  const sidebarCollapsed = ref(readStored(KEY, { sidebarCollapsed: false }).sidebarCollapsed)
  const inboxFilter = ref<InboxFilter>('open')
  const inboxSort = ref<InboxSort>('newest')

  watch(sidebarCollapsed, (value) => writeStored(KEY, { sidebarCollapsed: value }))

  return { sidebarCollapsed, inboxFilter, inboxSort }
})
