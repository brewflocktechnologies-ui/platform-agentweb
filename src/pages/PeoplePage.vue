<script setup lang="ts">
import {
  PBadge,
  PButton,
  PEmptyState,
  PIdentity,
  PInput,
  PPageHeader,
  PSkeleton,
  PTable,
  PTabs,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref } from 'vue'
import type { Person } from '@/api'
import LoadError from '@/components/LoadError.vue'
import { usePeopleQuery } from '@/queries/people'

const people = usePeopleQuery()
const { notify } = usePlatformToast()

const search = ref('')
const tab = ref('people')
const TABS = [
  { label: 'People', value: 'people' },
  { label: 'Teams', value: 'teams' },
  { label: 'Roles', value: 'roles' },
]
const COLUMNS = [
  { accessorKey: 'name', header: 'Agent' },
  { accessorKey: 'presence', header: 'Status' },
  { accessorKey: 'role', header: 'Role' },
  { accessorKey: 'teams', header: 'Teams' },
  { accessorKey: 'liveLoad', header: 'Live load' },
  { accessorKey: 'resolved', header: 'Resolved' },
]

const matches = computed(() => {
  const needle = search.value.trim().toLowerCase()
  const all = people.data.value ?? []
  if (!needle) return all
  return all.filter((person) =>
    [person.name, person.email, person.role, ...person.teams].some((text) =>
      text.toLowerCase().includes(needle),
    ),
  )
})

const personOf = (row: unknown) => (row as { original: Person }).original

function invite() {
  notify({
    title: 'Invite link copied for new agent!',
    description: 'Demo only: no link was created.',
  })
}
</script>

<template>
  <section class="screen-page">
    <PPageHeader
      title="Human Agents"
      description="The people behind your AI — who picks up when a conversation needs a human."
    >
      <template #actions>
        <PInput
          v-model="search"
          class="bf-input search-box"
          type="search"
          name="people-search"
          autocomplete="off"
          placeholder="Search people..."
          aria-label="Search people"
        />
        <PButton class="bf-btn bf-btn-primary" @click="invite">+ Invite agent</PButton>
      </template>
    </PPageHeader>

    <PTabs v-model="tab" class="bf-tabs people-tabs" :items="TABS">
      <template #content="{ item }">
        <template v-if="item.value === 'people'">
          <LoadError
            v-if="people.isError.value"
            message="People could not be loaded."
            @retry="people.refetch()"
          />
          <div v-else-if="people.isPending.value" class="table-loading" role="status">
            <span class="sr-only">Loading people</span>
            <PSkeleton v-for="n in 4" :key="n" class="h-14 w-full" />
          </div>
          <PTable
            v-else
            class="bf-table"
            :data="matches"
            :columns="COLUMNS"
            caption="Human agents"
            empty="No people match your search."
          >
            <template #caption><span class="sr-only">Human agents</span></template>
            <template #name-cell="{ row }">
              <PIdentity :name="personOf(row).name" :detail="personOf(row).email" />
            </template>
            <template #presence-cell="{ row }">
              <PBadge
                class="bf-badge"
                :class="{ 'bf-badge-tertiary': personOf(row).presence === 'away' }"
              >
                {{ personOf(row).presence === 'online' ? 'Online' : 'Away' }}
              </PBadge>
            </template>
            <template #teams-cell="{ row }">{{ personOf(row).teams.join(', ') }}</template>
            <template #liveLoad-cell="{ row }">
              {{ personOf(row).liveLoad }} / {{ personOf(row).capacity }} chats
            </template>
            <template #resolved-cell="{ row }">
              <strong>{{ personOf(row).resolved }}</strong>
            </template>
          </PTable>
        </template>
        <PEmptyState
          v-else
          kind="no-results"
          :title="`The ${item.label} view is not part of this version yet`"
          description=""
        />
      </template>
    </PTabs>

    <p class="sr-only" aria-live="polite">
      {{ search.trim() && people.data.value ? `${matches.length} people match` : '' }}
    </p>
  </section>
</template>

<style scoped>
.search-box {
  width: 260px;
}
.people-tabs {
  width: 100%;
  gap: 18px;
}
.table-loading {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
@media (max-width: 599px) {
  .search-box {
    width: 100%;
  }
}
</style>
