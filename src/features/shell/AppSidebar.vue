<script setup lang="ts">
import { PSideNav, type SideNavItem } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import ProfileMenu from '@/features/profile/ProfileMenu.vue'
import { useSessionStore } from '@/stores/session'
import { useUiStore } from '@/stores/ui'

defineProps<{
  /** Icons only. */
  collapsed: boolean
  /** Shown inside the small-screen drawer, where it closes instead of collapsing. */
  drawer?: boolean
}>()
const emit = defineEmits<{ navigate: [] }>()

const route = useRoute()
const ui = useUiStore()
const session = useSessionStore()

const PAGES: SideNavItem[] = [
  { label: 'AI Agents', to: '/agents', glyph: 'chat' },
  { label: 'Human Agents', to: '/people', glyph: 'people' },
  { label: 'Inbox', to: '/inbox', glyph: 'mail' },
]
// Tenants are for platform administrators
const ADMIN_PAGES: SideNavItem[] = [{ label: 'Tenants', to: '/tenants', glyph: 'people' }]

const items = computed(() =>
  [...PAGES, ...(session.platformAdmin ? ADMIN_PAGES : [])].map((page) => ({
    ...page,
    active: route.path === page.to || route.path.startsWith(`${page.to}/`),
  })),
)
</script>

<template>
  <PSideNav
    :brand="{ mark: 'B', name: 'Brewflock' }"
    label="Workspace"
    section-label="WORKSPACE"
    :items="items"
    :collapsed="collapsed"
    :drawer="drawer"
    @toggle="ui.sidebarCollapsed = !ui.sidebarCollapsed"
    @close="emit('navigate')"
    @select="emit('navigate')"
  >
    <template #footer>
      <ProfileMenu :collapsed="collapsed" />
    </template>
  </PSideNav>
</template>
