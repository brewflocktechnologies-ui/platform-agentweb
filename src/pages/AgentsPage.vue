<script setup lang="ts">
import {
  PAgentCard,
  PButton,
  PPageHeader,
  PSkeleton,
  PStatCard,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { ref } from 'vue'
import LoadError from '@/components/LoadError.vue'
import CreateAgentDialog from '@/features/agents/CreateAgentDialog.vue'
import { useAgentsQuery, useKpisQuery } from '@/queries/agents'

const kpis = useKpisQuery()
const agents = useAgentsQuery()
const creating = ref(false)
const { notify } = usePlatformToast()

function configure(name: string) {
  notify({
    title: 'Coming soon',
    description: `Settings for ${name} are not part of this version.`,
  })
}

function retry() {
  void kpis.refetch()
  void agents.refetch()
}
</script>

<template>
  <section class="screen-page">
    <PPageHeader
      title="AI Agents"
      description="Monitor autonomous support, research, and knowledge agents across your workspace."
    >
      <template #actions>
        <PButton class="bf-btn bf-btn-primary" @click="creating = true">+ Create Agent</PButton>
      </template>
    </PPageHeader>

    <LoadError
      v-if="kpis.isError.value || agents.isError.value"
      message="Your agents could not be loaded."
      @retry="retry"
    />
    <div v-else-if="kpis.isPending.value || agents.isPending.value" role="status">
      <span class="sr-only">Loading agents</span>
      <div class="kpi-grid">
        <PSkeleton v-for="n in 3" :key="n" class="h-30 w-full" />
      </div>
      <div class="agents-grid">
        <PSkeleton v-for="n in 4" :key="n" class="h-40 w-full" />
      </div>
    </div>
    <template v-else>
      <ul class="kpi-grid">
        <li v-for="kpi in kpis.data.value" :key="kpi.id">
          <PStatCard :label="kpi.label" :value="kpi.value" :note="kpi.note" />
        </li>
      </ul>

      <ul class="agents-grid">
        <li v-for="agent in agents.data.value" :key="agent.id">
          <PAgentCard
            :name="agent.name"
            :description="agent.description"
            status="Active"
            :footnote="agent.footnote"
          >
            <template #action>
              <PButton class="bf-link-btn" variant="link" @click="configure(agent.name)">
                Configure →<span class="sr-only"> {{ agent.name }}</span>
              </PButton>
            </template>
          </PAgentCard>
        </li>
      </ul>
    </template>

    <CreateAgentDialog v-model:open="creating" />
  </section>
</template>

<style scoped>
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 22px;
}
.agents-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.kpi-grid > li,
.agents-grid > li {
  display: grid;
}

@media (max-width: 979px) {
  .kpi-grid,
  .agents-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
