<script setup lang="ts">
import { PEmptyState, PSelect, PSkeleton } from '@brewflocktechnologies-ui/ui-kit'
import { computed, watch } from 'vue'
import LoadError from '@/components/LoadError.vue'
import TenantGate from '@/components/TenantGate.vue'
import { useChatContext } from '@/composables/useChatContext'

/**
 * The frame of every chat screen: a tenant, a workspace to work in (chosen here), human chat in the plan, and the
 * permission the screen needs. The slot gets `workspaceId` only when all of those hold.
 */
const props = defineProps<{ permission?: string; hideSwitcher?: boolean }>()
const chat = useChatContext()

watch(
  () => chat.workspaces.value,
  (list) => list.length > 0 && chat.ensure(list.map((w) => w.id)),
  { immediate: true },
)

const items = computed(() => chat.workspaces.value.map((w) => ({ label: w.name, value: w.id })))
const selected = computed({
  get: () => chat.workspaceId.value ?? undefined,
  set: (id) => chat.select(id ?? null),
})
</script>

<template>
  <TenantGate>
    <LoadError
      v-if="chat.isError.value"
      message="Your workspaces could not be loaded."
      @retry="chat.refetch()"
    />
    <div v-else-if="chat.isPending.value" class="table-loading" role="status">
      <span class="sr-only">Loading your workspaces</span>
      <PSkeleton v-for="n in 2" :key="n" class="h-14 w-full" />
    </div>
    <PEmptyState
      v-else-if="chat.workspaces.value.length === 0"
      kind="no-results"
      title="You are not a member of any workspace"
      description="Chat works inside a workspace. Ask a tenant owner to add you to one."
    />
    <template v-else>
      <div v-if="!props.hideSwitcher && items.length > 1" class="workspace-switcher">
        <PSelect
          v-model="selected"
          :items="items"
          value-key="value"
          :aria-label="`Workspace: ${chat.workspace.value?.name ?? ''}`"
        />
      </div>
      <PEmptyState
        v-if="chat.chatEnabled.value === false"
        kind="no-results"
        title="Chat is not included in this plan"
        description="Ask a tenant administrator to upgrade the plan."
      />
      <div v-else-if="chat.contextPending.value" class="table-loading" role="status">
        <span class="sr-only">Loading your permissions</span>
        <PSkeleton v-for="n in 2" :key="n" class="h-14 w-full" />
      </div>
      <PEmptyState
        v-else-if="chat.notMember.value"
        kind="no-results"
        title="You are not a member of this workspace"
        description="Ask a workspace administrator to add you, then reload."
      />
      <PEmptyState
        v-else-if="props.permission && !chat.can(props.permission)"
        kind="no-results"
        title="You do not have access to this"
        description="Your role in this workspace does not allow it."
      />
      <slot v-else :workspace-id="chat.workspaceId.value!" />
    </template>
  </TenantGate>
</template>
