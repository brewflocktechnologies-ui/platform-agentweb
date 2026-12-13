import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { api, type User } from '@/api'
import { queryClient } from '@/queries/client'
import { readStored, writeStored } from './storage'

const KEY = 'bf-session'

/**
 * Who is using the app. This is a stand-in until there is a backend: it accepts any sign-in and is not a
 * security boundary. No password is ever stored.
 */
export const useSessionStore = defineStore('session', () => {
  const saved = readStored<{ user: User | null; online: boolean }>(KEY, {
    user: null,
    online: true,
  })
  const user = ref<User | null>(saved.user)
  const online = ref(saved.online)
  const signedIn = computed(() => user.value !== null)

  watch([user, online], () => writeStored(KEY, { user: user.value, online: online.value }), {
    deep: true,
  })

  async function signIn() {
    user.value = await api.getCurrentUser()
    online.value = true
  }

  function signOut() {
    user.value = null
    // Nothing fetched for this person may reach whoever signs in next.
    queryClient.clear()
  }

  function toggleOnline() {
    online.value = !online.value
  }

  return { user, online, signedIn, signIn, signOut, toggleOnline }
})
