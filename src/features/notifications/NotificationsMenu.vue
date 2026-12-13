<script setup lang="ts">
import { PNotificationCenter, announce } from '@brewflocktechnologies-ui/ui-kit'
import { computed } from 'vue'
import { useNotificationActions, useNotificationsQuery } from '@/queries/notifications'
import { shortAge } from '@/utils/format'

const { data, isPending, isError, refetch } = useNotificationsQuery()
const { markAllRead, clearAll } = useNotificationActions()

const items = computed(() =>
  (data.value ?? []).map((n) => ({
    id: n.id,
    title: n.title,
    detail: `${shortAge(n.at)} ago · ${n.source}`,
    unread: n.unread,
  })),
)

function markRead() {
  markAllRead.mutate(undefined, { onSuccess: () => announce('All notifications marked as read') })
}

function clear() {
  clearAll.mutate(undefined, { onSuccess: () => announce('Notifications cleared') })
}
</script>

<template>
  <PNotificationCenter
    :items="items"
    :state="isPending ? 'loading' : isError ? 'error' : 'ready'"
    @mark-all-read="markRead"
    @clear-all="clear"
    @retry="refetch()"
  />
</template>
