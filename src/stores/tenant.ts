import { defineStore } from 'pinia'
import { ref } from 'vue'
import { setActiveTenant } from '@/api/context'
import { endPresence } from '@/queries/presence'
import { queryClient } from '@/queries/client'
import { readStored, writeStored } from './storage'
import { useWorkspaceStore } from './workspace'

const KEY = 'bf-tenant'

/**
 * Which tenant the person is working in: its id only (what they chose is a preference, not their data). Every
 * tenant call sends it as `X-Tenant-ID` from the HTTP client, so no component sets that header. Switching removes the
 * tenant-scoped part of the query cache (keys start with `tenant` and the id), so one tenant's data can never be
 * shown for another.
 */
export const useTenantStore = defineStore('tenant', () => {
  const activeId = ref<string | null>(readStored<{ id: string | null }>(KEY, { id: null }).id)
  setActiveTenant(activeId.value)

  function select(id: string | null) {
    if (id === activeId.value) return
    // First: ending the agent's session needs the tenant it was started in
    void endPresence()
    activeId.value = id
    setActiveTenant(id)
    writeStored(KEY, { id })
    // Everything of the previous tenant goes. Its keys carry its id, so nothing of it could be read for the new one;
    // clear() would also strand screens that are mounted (the tenants list, the other pages) with no data
    queryClient.removeQueries({ queryKey: ['tenant'] })
    // A workspace belongs to one tenant
    useWorkspaceStore().select(null)
  }

  /** After the list of tenants arrives: keep the chosen one if the person still belongs to it, else the first. */
  function ensure(ids: string[]) {
    if (activeId.value && ids.includes(activeId.value)) return
    select(ids[0] ?? null)
  }

  /** Signing out: nothing chosen is left for whoever signs in next. */
  function reset() {
    activeId.value = null
    setActiveTenant(null)
    try {
      localStorage.removeItem(KEY)
    } catch {
      /* nothing was kept */
    }
  }

  return { activeId, select, ensure, reset }
})
