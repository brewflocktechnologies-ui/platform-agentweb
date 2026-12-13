<script setup lang="ts">
import { PButton, PNavigationMenu } from '@brewflocktechnologies-ui/ui-kit'
import { computed, type Component } from 'vue'
import { useRoute } from 'vue-router'
import IconChat from '@/components/icons/IconChat.vue'
import IconMail from '@/components/icons/IconMail.vue'
import IconSidebar from '@/components/icons/IconSidebar.vue'
import IconUserGroup from '@/components/icons/IconUserGroup.vue'
import ProfileMenu from '@/features/profile/ProfileMenu.vue'
import { useUiStore } from '@/stores/ui'

const props = defineProps<{
  /** Icons only. */
  collapsed: boolean
  /** Shown inside the small-screen drawer, where it closes instead of collapsing. */
  drawer?: boolean
}>()
const emit = defineEmits<{ navigate: [] }>()

const route = useRoute()
const ui = useUiStore()

const PAGES: Array<{ label: string; to: string; glyph: Component }> = [
  { label: 'AI Agents', to: '/agents', glyph: IconChat },
  { label: 'Human Agents', to: '/people', glyph: IconUserGroup },
  { label: 'Inbox', to: '/inbox', glyph: IconMail },
]

const items = computed(() =>
  PAGES.map((page) => ({
    ...page,
    active: route.path === page.to || route.path.startsWith(`${page.to}/`),
    'aria-label': props.collapsed ? page.label : undefined,
    onSelect: () => emit('navigate'),
  })),
)
</script>

<template>
  <aside class="sidebar" :class="{ 'is-collapsed': collapsed }" aria-label="Sidebar">
    <div class="sidebar-top">
      <div class="logo-wrap">
        <div class="logo-mark" aria-hidden="true">B</div>
        <span class="logo-text">Brewflock</span>
      </div>
      <PButton
        v-if="drawer"
        class="bf-icon-btn"
        color="neutral"
        variant="ghost"
        aria-label="Close menu"
        @click="emit('navigate')"
      >
        ✕
      </PButton>
      <PButton
        v-else
        class="bf-icon-btn sidebar-toggle"
        color="neutral"
        variant="ghost"
        title="Collapse / Expand Sidebar"
        aria-label="Toggle sidebar"
        :aria-expanded="!collapsed"
        @click="ui.sidebarCollapsed = !ui.sidebarCollapsed"
      >
        <IconSidebar width="16" height="16" />
      </PButton>
    </div>

    <div class="nav-section-label" aria-hidden="true">WORKSPACE</div>
    <PNavigationMenu
      class="bf-nav"
      orientation="vertical"
      aria-label="Workspace"
      :items="items"
      :collapsed="collapsed"
      :tooltip="collapsed"
    >
      <template #item-leading="{ item }">
        <component :is="(item as { glyph: Component }).glyph" />
      </template>
    </PNavigationMenu>

    <ProfileMenu :collapsed="collapsed" />
  </aside>
</template>

<style scoped>
.sidebar {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100%;
  padding: 16px 12px;
  background: var(--ui-bg);
  border-right: 1px solid var(--ui-border);
}
.sidebar-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 6px 16px;
}
.is-collapsed .sidebar-top {
  flex-direction: column;
  gap: 10px;
}
.logo-wrap {
  display: flex;
  align-items: center;
  overflow: hidden;
}
.logo-mark {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--ui-primary);
  color: var(--ui-text-inverted);
  font-size: 16px;
  font-weight: 700;
}
.logo-text {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.02em;
  white-space: nowrap;
  transition:
    opacity 0.2s var(--bf-ease),
    width 0.25s var(--bf-ease);
}
.is-collapsed .logo-text {
  width: 0;
  opacity: 0;
  overflow: hidden;
}
.sidebar-toggle {
  color: var(--ui-text);
}
.nav-section-label {
  padding: 6px 10px 8px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--ui-text-muted);
  white-space: nowrap;
  transition: opacity 0.2s;
}
.is-collapsed .nav-section-label {
  height: 8px;
  padding: 0;
  overflow: hidden;
  opacity: 0;
}
</style>
