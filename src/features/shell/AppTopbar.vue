<script setup lang="ts">
import { PPresenceToggle, PThemeToggle, PTopBar } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import NotificationsMenu from '@/features/notifications/NotificationsMenu.vue'
import ChatSoundToggle from './ChatSoundToggle.vue'
import TenantSwitcher from './TenantSwitcher.vue'
import { useSessionStore } from '@/stores/session'

const route = useRoute()
const session = useSessionStore()
const crumbs = computed(() => [{ label: 'Workspace' }, { label: route.meta.title ?? '' }])
</script>

<template>
  <PTopBar :crumbs="crumbs">
    <template #start>
      <slot name="start" />
    </template>
    <template #actions>
      <TenantSwitcher />
      <PPresenceToggle
        :status="session.online ? 'online' : 'offline'"
        @toggle="session.toggleOnline()"
      />
      <ChatSoundToggle />
      <PThemeToggle />
      <NotificationsMenu />
    </template>
  </PTopBar>
</template>
