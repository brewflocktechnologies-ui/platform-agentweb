<script setup lang="ts">
import { PButton, PPopover, PSkeleton, PTabs, announce } from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import IconBell from '@/components/icons/IconBell.vue'
import { useNotificationActions, useNotificationsQuery } from '@/queries/notifications'
import { shortAge } from '@/utils/format'

const open = ref(false)
const tab = ref<'all' | 'unread'>('all')
const tabs = [
  { label: 'All', value: 'all' },
  { label: 'Unread', value: 'unread' },
]

const { data, isPending, isError, refetch } = useNotificationsQuery()
const { markAllRead, clearAll } = useNotificationActions()

const hasUnread = computed(() => data.value?.some((n) => n.unread) ?? false)
const shown = computed(() => (data.value ?? []).filter((n) => tab.value === 'all' || n.unread))

function markRead() {
  markAllRead.mutate(undefined, { onSuccess: () => announce('All notifications marked as read') })
}

function clear() {
  clearAll.mutate(undefined, { onSuccess: () => announce('Notifications cleared') })
}
</script>

<template>
  <PPopover v-model:open="open" :content="{ align: 'end', alignOffset: -12, sideOffset: 21 }">
    <PButton
      class="bf-icon-btn"
      color="neutral"
      variant="ghost"
      title="Notifications"
      :aria-label="hasUnread ? 'Notifications, unread' : 'Notifications'"
    >
      <IconBell width="16" height="16" />
      <span v-if="hasUnread" class="notif-badge" aria-hidden="true" />
    </PButton>

    <template #content>
      <section class="bf-popover notif-drawer" aria-label="Notifications">
        <header class="notif-head">
          <strong>Notifications</strong>
          <PButton
            class="bf-icon-btn bf-icon-btn-sm"
            color="neutral"
            variant="ghost"
            aria-label="Close notifications"
            @click="open = false"
          >
            ✕
          </PButton>
        </header>
        <div class="notif-controls">
          <PTabs v-model="tab" class="bf-tabs" :items="tabs" :content="false" />
          <div class="notif-actions">
            <PButton class="bf-link-btn" variant="link" @click="markRead">Mark all read</PButton>
            <PButton class="bf-link-btn bf-link-btn-muted" variant="link" @click="clear">
              Clear all
            </PButton>
          </div>
        </div>
        <div v-if="isPending" class="notif-list" role="status">
          <span class="sr-only">Loading notifications</span>
          <PSkeleton v-for="n in 3" :key="n" class="h-14 w-full" />
        </div>
        <div v-else-if="isError" class="notif-empty">
          <p>Notifications could not be loaded.</p>
          <PButton class="bf-link-btn" variant="link" @click="refetch()">Try again</PButton>
        </div>
        <p v-else-if="!data?.length" class="notif-empty">All caught up!</p>
        <p v-else-if="!shown.length" class="notif-empty">No unread notifications.</p>
        <ul v-else class="notif-list">
          <li v-for="item in shown" :key="item.id" :class="['notif-item', { unread: item.unread }]">
            <strong>{{ item.title }}</strong>
            <span>
              {{ shortAge(item.at) }} ago · {{ item.source }}
              <span v-if="item.unread" class="sr-only">, unread</span>
            </span>
          </li>
        </ul>
      </section>
    </template>
  </PPopover>
</template>

<style scoped>
.notif-badge {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--ui-primary);
}
.notif-drawer {
  display: flex;
  flex-direction: column;
  width: min(378px, calc(100vw - 32px));
  max-height: calc(100vh - 92px);
}
.notif-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 18px;
  border-bottom: 1px solid var(--ui-border);
}
.notif-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 18px;
  border-bottom: 1px solid var(--ui-border);
  font-size: 12px;
}
.notif-actions {
  display: flex;
  gap: 10px;
}
.notif-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  overflow-y: auto;
}
.notif-item {
  padding: 12px;
  border: 1px solid transparent;
  border-radius: 12px;
  background: var(--ui-bg-muted);
}
.notif-item.unread {
  border-color: var(--bf-primary-container);
}
.notif-item strong {
  display: block;
  margin-bottom: 3px;
  font-size: 13px;
}
.notif-item span {
  font-size: 11.5px;
  color: var(--ui-text-muted);
}
.notif-empty {
  padding: 24px;
  text-align: center;
  font-size: 13px;
  color: var(--ui-text-muted);
}
</style>
