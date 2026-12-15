import { defineStore } from 'pinia'
import { ref } from 'vue'
import { readStored, writeStored } from './storage'

const KEY = 'bf-workspace'

/**
 * The workspace the chat screens work in: its id only. A workspace belongs to one tenant, so choosing another tenant
 * forgets it (the tenant store calls `select(null)`).
 */
export const useWorkspaceStore = defineStore('workspace', () => {
  const activeId = ref<string | null>(readStored<{ id: string | null }>(KEY, { id: null }).id)

  function select(id: string | null) {
    if (id === activeId.value) return
    activeId.value = id
    if (id === null) {
      try {
        localStorage.removeItem(KEY)
      } catch {
        /* nothing was kept */
      }
    } else {
      writeStored(KEY, { id })
    }
  }

  /** After the person's workspaces arrive: keep the chosen one while they still have it, else the first. */
  function ensure(ids: string[]) {
    if (activeId.value && ids.includes(activeId.value)) return
    select(ids[0] ?? null)
  }

  return { activeId, select, ensure }
})
