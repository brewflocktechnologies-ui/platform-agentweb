<script setup lang="ts">
import {
  PAccountMenu,
  usePlatformToast,
  type AccountMenuItem,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useSessionStore } from '@/stores/session'

defineProps<{ collapsed: boolean }>()

const session = useSessionStore()
const router = useRouter()
const { notify } = usePlatformToast()

const items = computed<AccountMenuItem[]>(() => [
  {
    id: 'status',
    label: session.online ? "You're online" : "You're offline",
    hint: session.online ? 'Go offline' : 'Go online',
    keepOpen: true,
  },
  { id: 'settings', label: 'User Settings', divider: true },
  { id: 'logout', label: 'Log out', tone: 'danger' },
])

async function choose(id: string) {
  if (id === 'status') {
    session.toggleOnline()
  } else if (id === 'settings') {
    notify({ title: 'Coming soon', description: 'User settings are not part of this version.' })
  } else {
    await session.signOut()
    await router.push('/login')
  }
}
</script>

<template>
  <PAccountMenu
    :name="session.user?.name ?? ''"
    :detail="`${session.user?.role ?? ''} · ${session.online ? 'Online' : 'Offline'}`"
    :status="session.online ? 'online' : 'offline'"
    :items="items"
    :compact="collapsed"
    @select="choose"
  />
</template>
