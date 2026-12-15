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
import type { ChatSite } from '@/api'
import LoadError from '@/components/LoadError.vue'
import { useInboxesQuery, useSitesQuery, useUpdateSite } from '@/queries/chatSetup'
import { inboxName, setupError } from './chatsetup'
import ConfirmDialog from './ConfirmDialog.vue'
import SiteDialog from './SiteDialog.vue'
import SiteKeyDialog from './SiteKeyDialog.vue'

const props = defineProps<{ workspaceId: string }>()
const sites = useSitesQuery(() => props.workspaceId)
const inboxes = useInboxesQuery(() => props.workspaceId)
const update = useUpdateSite(() => props.workspaceId)
const { notify } = usePlatformToast()

const COLUMNS = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'inboxId', header: 'Inbox' },
  { accessorKey: 'allowedOrigins', header: 'Origins' },
  { accessorKey: 'allowAnonymous', header: 'Anonymous' },
  { accessorKey: 'enabled', header: 'Status' },
  { id: 'actions', header: 'Actions' },
]
const siteOf = (row: unknown) => (row as { original: ChatSite }).original

function retry() {
  void sites.refetch()
  void inboxes.refetch()
}

const creating = ref(false)
const editing = ref<ChatSite | null>(null)
const showing = ref<ChatSite | null>(null)
const disabling = ref<ChatSite | null>(null)
const closable = (target: typeof editing) =>
  computed({
    get: () => target.value !== null,
    set: (value) => {
      if (!value) target.value = null
    },
  })
const editOpen = closable(editing)
const keyOpen = closable(showing)
const disableOpen = closable(disabling)

function setEnabled(site: ChatSite, enabled: boolean) {
  if (update.isPending.value) return
  update.mutate(
    { id: site.id, patch: { enabled } },
    {
      onSuccess: () => {
        disabling.value = null
        announce(`${site.name} ${enabled ? 'enabled' : 'disabled'}`)
      },
      onError: (e) => notify({ title: 'Not changed', description: setupError(e) }),
    },
  )
}
</script>

<template>
  <div class="chatsetup-toolbar">
    <PButton class="bf-btn bf-btn-primary" label="New site" @click="creating = true" />
  </div>
  <LoadError
    v-if="sites.isError.value || inboxes.isError.value"
    message="The widget sites could not be loaded."
    @retry="retry"
  />
  <div
    v-else-if="sites.isPending.value || inboxes.isPending.value"
    class="table-loading"
    role="status"
  >
    <span class="sr-only">Loading the widget sites</span>
    <PSkeleton v-for="n in 2" :key="n" class="h-14 w-full" />
  </div>
  <template v-else-if="sites.data.value && inboxes.data.value">
    <PEmptyState
      v-if="sites.data.value.length === 0"
      kind="no-results"
      title="No widget sites yet"
      description="A site says which websites may show the chat widget, and which inbox their conversations go to."
    />
    <PTable
      v-else
      class="bf-table"
      :data="sites.data.value"
      :columns="COLUMNS"
      caption="Widget sites"
    >
      <template #caption><span class="sr-only">Widget sites</span></template>
      <template #inboxId-cell="{ row }">
        {{ inboxName(inboxes.data.value, siteOf(row).inboxId) }}
      </template>
      <template #allowedOrigins-cell="{ row }">
        <span class="chatsetup-origins">
          <code v-for="o in siteOf(row).allowedOrigins" :key="o">{{ o }}</code>
        </span>
      </template>
      <template #allowAnonymous-cell="{ row }">
        {{ siteOf(row).allowAnonymous ? 'Allowed' : 'Not allowed' }}
      </template>
      <template #enabled-cell="{ row }">
        <PBadge
          class="bf-badge"
          :class="{ 'bf-badge-tertiary': !siteOf(row).enabled }"
          :label="siteOf(row).enabled ? 'Enabled' : 'Disabled'"
        />
      </template>
      <template #actions-cell="{ row }">
        <span class="chatsetup-actions">
          <PButton
            color="neutral"
            variant="outline"
            label="Key"
            :aria-label="`Widget key of ${siteOf(row).name}`"
            @click="showing = siteOf(row)"
          />
          <PButton
            color="neutral"
            variant="outline"
            label="Edit"
            :aria-label="`Edit ${siteOf(row).name}`"
            @click="editing = siteOf(row)"
          />
          <PButton
            v-if="siteOf(row).enabled"
            color="error"
            variant="outline"
            label="Disable"
            :aria-label="`Disable ${siteOf(row).name}`"
            @click="disabling = siteOf(row)"
          />
          <PButton
            v-else
            color="neutral"
            variant="outline"
            label="Enable"
            :aria-label="`Enable ${siteOf(row).name}`"
            @click="setEnabled(siteOf(row), true)"
          />
        </span>
      </template>
    </PTable>
  </template>
  <SiteDialog
    v-model:open="creating"
    :workspace-id="workspaceId"
    :inboxes="inboxes.data.value ?? []"
  />
  <SiteDialog
    v-if="editing"
    v-model:open="editOpen"
    :workspace-id="workspaceId"
    :inboxes="inboxes.data.value ?? []"
    :site="editing"
  />
  <SiteKeyDialog v-if="showing" v-model:open="keyOpen" :site="showing" />
  <ConfirmDialog
    v-if="disabling"
    v-model:open="disableOpen"
    title="Disable widget site"
    :description="`${disabling.name} stops accepting visitors at once: its widget cannot start new conversations. You can enable it again later.`"
    submit-label="Disable"
    :busy="update.isPending.value"
    @confirm="setEnabled(disabling, false)"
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
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
}
.chatsetup-origins {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
</style>
