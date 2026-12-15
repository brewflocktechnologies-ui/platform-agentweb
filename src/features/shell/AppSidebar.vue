<script setup lang="ts">
import { PSideNav, type SideNavItem } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import ProfileMenu from '@/features/profile/ProfileMenu.vue'
import { useActiveTenant } from '@/composables/useActiveTenant'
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
const tenant = useActiveTenant()

const PAGES: SideNavItem[] = [
  { label: 'AI Agents', to: '/agents', glyph: 'chat' },
  { label: 'Human Agents', to: '/people', glyph: 'people' },
  { label: 'Inbox', to: '/inbox', glyph: 'mail' },
]
// What the person manages in the tenant they work in, by their role there
const TENANT_PAGES = computed<SideNavItem[]>(() => {
  if (!tenant.hasTenant.value) return []
  const pages: SideNavItem[] = []
  if (tenant.can('member.manage')) pages.push({ label: 'Team', to: '/team', glyph: 'user' })
  pages.push({ label: 'Organizations', to: '/organizations', glyph: 'people' })
  // Chat setup and supervision are for those who manage workspaces (the workspace role decides inside the page)
  if (tenant.can('workspace.manage')) {
    pages.push({ label: 'Chat setup', to: '/chat/setup', glyph: 'chat' })
    pages.push({ label: 'Supervise chat', to: '/chat/supervise', glyph: 'people' })
  }
  pages.push({ label: 'Plan & support', to: '/plan', glyph: 'lock' })
  return pages
})
// Tenants are for platform administrators
const ADMIN_PAGES: SideNavItem[] = [{ label: 'Tenants', to: '/tenants', glyph: 'people' }]

const items = computed(() =>
  [...PAGES, ...TENANT_PAGES.value, ...(session.platformAdmin ? ADMIN_PAGES : [])].map((page) => ({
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
