<script setup lang="ts">
import {
  PBadge,
  PButton,
  PEmptyState,
  PSkeleton,
  PTable,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import type { ChatInbox } from '@/api'
import LoadError from '@/components/LoadError.vue'
import { setupError } from './chatsetup'
import { useInboxesQuery, useUpdateInbox } from '@/queries/chatSetup'
import ConfirmDialog from './ConfirmDialog.vue'
import InboxDialog from './InboxDialog.vue'

const props = defineProps<{ workspaceId: string }>()
const inboxes = useInboxesQuery(() => props.workspaceId)
const update = useUpdateInbox(() => props.workspaceId)
const { notify } = usePlatformToast()

const COLUMNS = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'code', header: 'Code' },
  { accessorKey: 'status', header: 'Status' },
  { id: 'actions', header: 'Actions' },
]
const inboxOf = (row: unknown) => (row as { original: ChatInbox }).original

const creating = ref(false)
const renaming = ref<ChatInbox | null>(null)
const deactivating = ref<ChatInbox | null>(null)
const closable = (target: typeof renaming) =>
  computed({
    get: () => target.value !== null,
    set: (value) => {
      if (!value) target.value = null
    },
  })
const renameOpen = closable(renaming)
const deactivateOpen = closable(deactivating)

function setStatus(inbox: ChatInbox, status: 'ACTIVE' | 'INACTIVE') {
  if (update.isPending.value) return
  update.mutate(
    { id: inbox.id, patch: { status } },
    {
      onSuccess: () => {
        deactivating.value = null
        announce(`${inbox.name} ${status === 'ACTIVE' ? 'activated' : 'deactivated'}`)
      },
      onError: (e) => notify({ title: 'Not changed', description: setupError(e) }),
    },
  )
}
</script>

<template>
  <div class="chatsetup-toolbar">
    <PButton class="bf-btn bf-btn-primary" label="New inbox" @click="creating = true" />
  </div>
  <LoadError
    v-if="inboxes.isError.value"
    message="The inboxes could not be loaded."
    @retry="inboxes.refetch()"
  />
  <div v-else-if="inboxes.isPending.value" class="table-loading" role="status">
    <span class="sr-only">Loading the inboxes</span>
    <PSkeleton v-for="n in 2" :key="n" class="h-14 w-full" />
  </div>
  <template v-else-if="inboxes.data.value">
    <PEmptyState
      v-if="inboxes.data.value.length === 0"
      kind="no-results"
      title="No inboxes yet"
      description="Create an inbox before adding widget sites and agents."
    />
    <PTable v-else class="bf-table" :data="inboxes.data.value" :columns="COLUMNS" caption="Inboxes">
      <template #caption><span class="sr-only">Inboxes</span></template>
      <template #code-cell="{ row }"
        ><code>{{ inboxOf(row).code }}</code></template
      >
      <template #status-cell="{ row }">
        <PBadge
          class="bf-badge"
          :class="{ 'bf-badge-tertiary': inboxOf(row).status !== 'ACTIVE' }"
          :label="inboxOf(row).status === 'ACTIVE' ? 'Active' : 'Inactive'"
        />
      </template>
      <template #actions-cell="{ row }">
        <span class="chatsetup-actions">
          <PButton
            color="neutral"
            variant="outline"
            label="Rename"
            :aria-label="`Rename ${inboxOf(row).name}`"
            @click="renaming = inboxOf(row)"
          />
          <PButton
            v-if="inboxOf(row).status === 'ACTIVE'"
            color="error"
            variant="outline"
            label="Deactivate"
            :aria-label="`Deactivate ${inboxOf(row).name}`"
            @click="deactivating = inboxOf(row)"
          />
          <PButton
            v-else
            color="neutral"
            variant="outline"
            label="Activate"
            :aria-label="`Activate ${inboxOf(row).name}`"
            @click="setStatus(inboxOf(row), 'ACTIVE')"
          />
        </span>
      </template>
    </PTable>
  </template>
  <InboxDialog v-model:open="creating" :workspace-id="workspaceId" />
  <InboxDialog
    v-if="renaming"
    v-model:open="renameOpen"
    :workspace-id="workspaceId"
    :inbox="renaming"
  />
  <ConfirmDialog
    v-if="deactivating"
    v-model:open="deactivateOpen"
    title="Deactivate inbox"
    :description="`${deactivating.name} stops receiving new conversations at once. Conversations already in it continue. You can activate it again later.`"
    submit-label="Deactivate"
    :busy="update.isPending.value"
    @confirm="setStatus(deactivating, 'INACTIVE')"
  />
</template>

<style scoped>
.chatsetup-toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 0.75rem;
}
.chatsetup-actions {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}
</style>
