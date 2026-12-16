import { endPresence } from '@/queries/presence'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { api, type User } from '@/api'
import { bff, bffConfigured, type BffSession } from '@/api/bff'
import { queryClient } from '@/queries/client'
import { readStored, writeStored } from './storage'
import { useTenantStore } from './tenant'

const KEY = 'bf-session'

/**
 * Who is using the app. On the mock (no `VITE_BFF_BASE`) this is a stand-in that accepts anyone and is not a
 * security boundary. With the BFF, the person is whoever it says is signed in: the browser holds no token, only the
 * BFF's HttpOnly cookie, and nothing about the person goes to storage, so a reload asks the BFF (`restore`).
 */
export const useSessionStore = defineStore('session', () => {
  const saved = bffConfigured
    ? { user: null, online: true }
    : readStored<{ user: User | null; online: boolean }>(KEY, { user: null, online: true })
  const user = ref<User | null>(saved.user)
  const online = ref(saved.online)
  const signedIn = computed(() => user.value !== null)
  // The mock stands in for a platform administrator; with the BFF it is what the session says.
  const platformAdmin = ref(bffConfigured ? false : saved.user !== null)

  if (!bffConfigured) {
    watch([user, online], () => writeStored(KEY, { user: user.value, online: online.value }), {
      deep: true,
    })
  }

  function apply(s: BffSession) {
    user.value =
      s.authenticated && s.user
        ? { ...s.user, role: s.platformAdmin ? 'Platform administrator' : 'Agent' }
        : null
    platformAdmin.value = user.value !== null && s.platformAdmin === true
  }

  let restoring: Promise<void> | undefined
  /** Asks the BFF who is signed in, once; a reload keeps the session through its cookie. */
  function restore() {
    restoring ??= bff.session().then(apply, () => undefined) // BFF unreachable: stay signed out
    return restoring
  }

  async function signIn(credentials?: { username: string; password: string }) {
    if (bffConfigured && credentials) {
      apply(await bff.login(credentials)) // a 401 throws ApiError with the server's detail
    } else {
      user.value = await api.getCurrentUser()
      platformAdmin.value = true
    }
    online.value = true
  }

  /** Forget the person and everything fetched for them, without telling the BFF (its session already ended). */
  function expire() {
    user.value = null
    platformAdmin.value = false
    queryClient.clear()
    useTenantStore().reset()
  }

  async function signOut() {
    // The request leaves at once; only a real BFF session has to be kept open until it is answered
    const ending = endPresence()
    if (bffConfigured) {
      await ending.catch(() => undefined)
      await bff.logout().catch(() => undefined)
    }
    expire()
  }

  function toggleOnline() {
    online.value = !online.value
  }

  return { user, online, signedIn, platformAdmin, restore, signIn, expire, signOut, toggleOnline }
})
