<script setup lang="ts">
import { PBreadcrumb, PButton } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import NotificationsMenu from '@/features/notifications/NotificationsMenu.vue'
import { useSessionStore } from '@/stores/session'
import ThemeButton from './ThemeButton.vue'

const route = useRoute()
const session = useSessionStore()
const crumbs = computed(() => [{ label: 'Workspace' }, { label: route.meta.title ?? '' }])
</script>

<template>
  <header class="topbar">
    <div class="topbar-start">
      <slot name="start" />
      <PBreadcrumb class="bf-breadcrumbs" :items="crumbs">
        <template #separator>&gt;</template>
      </PBreadcrumb>
    </div>
    <div class="topbar-actions">
      <PButton
        class="status-pill"
        :class="{ offline: !session.online }"
        color="neutral"
        variant="ghost"
        :aria-label="`Your status: ${session.online ? 'Online' : 'Offline'}. Change`"
        @click="session.toggleOnline()"
      >
        <span class="status-pill-dot" aria-hidden="true" />
        {{ session.online ? 'Online' : 'Offline' }}
      </PButton>
      <ThemeButton />
      <NotificationsMenu />
    </div>
  </header>
</template>

<style scoped>
.topbar {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 60px;
  padding: 0 28px;
  background: var(--ui-bg);
  border-bottom: 1px solid var(--ui-border);
}
.topbar-start {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.topbar-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.status-pill {
  display: inline-flex;
  gap: 7px;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--bf-primary-container);
  color: var(--bf-on-primary-container);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.status-pill:hover {
  background: var(--bf-primary-container);
}
.status-pill.offline {
  background: var(--ui-bg-elevated);
  color: var(--ui-text-muted);
}
.status-pill-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--bf-online);
}
.status-pill.offline .status-pill-dot {
  background: var(--ui-border-accented);
}
@media (max-width: 979px) {
  .topbar {
    padding: 0 12px;
  }
}
/* Very narrow: only the page's own name, so the actions fit. */
@media (max-width: 479px) {
  .topbar-actions {
    gap: 6px;
  }
  .topbar-start :deep(li:nth-child(-n + 2)) {
    display: none;
  }
}
</style>
