<script setup lang="ts">
import {
  PBadge,
  PButton,
  PCard,
  PSkeleton,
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
    <header class="page-head">
      <div>
        <h1>AI Agents</h1>
        <p>Monitor autonomous support, research, and knowledge agents across your workspace.</p>
      </div>
      <PButton class="bf-btn bf-btn-primary" @click="creating = true">+ Create Agent</PButton>
    </header>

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
          <PCard class="bf-card kpi-card">
            <p class="kpi-label">{{ kpi.label }}</p>
            <p class="kpi-value">{{ kpi.value }}</p>
            <p class="kpi-sub">{{ kpi.note }}</p>
          </PCard>
        </li>
      </ul>

      <ul class="agents-grid">
        <li v-for="agent in agents.data.value" :key="agent.id">
          <PCard class="bf-card agent-card">
            <div class="agent-top"><PBadge class="bf-badge badge-active">Active</PBadge></div>
            <h2>{{ agent.name }}</h2>
            <p>{{ agent.description }}</p>
            <div class="agent-foot">
              <span>{{ agent.footnote }}</span>
              <PButton class="bf-link-btn" variant="link" @click="configure(agent.name)">
                Configure →<span class="sr-only"> {{ agent.name }}</span>
              </PButton>
            </div>
          </PCard>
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

.kpi-card {
  box-shadow: var(--bf-shadow-sm);
  transition:
    transform 0.24s var(--bf-ease),
    box-shadow 0.24s var(--bf-ease);
}
.kpi-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--bf-shadow-md);
}
.kpi-card :deep([data-slot='body']) {
  padding: 20px 22px;
}
.kpi-label {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 500;
  color: var(--ui-text-muted);
}
.kpi-value {
  margin-bottom: 6px;
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.kpi-sub {
  font-size: 12px;
  font-weight: 600;
  color: var(--ui-primary);
}

.agent-card {
  transition:
    transform 0.24s var(--bf-ease),
    border-color 0.24s,
    box-shadow 0.24s;
}
.agent-card:hover {
  transform: translateY(-2px);
  border-color: var(--ui-border-accented);
  box-shadow: var(--bf-shadow-md);
}
.agent-card :deep([data-slot='body']) {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  padding: 22px;
}
.agent-top {
  display: flex;
}
.badge-active {
  font-size: 11px;
  font-weight: 700;
  line-height: normal;
}
.agent-card h2 {
  font-size: 16px;
  font-weight: 700;
}
.agent-card p {
  font-size: 13px;
  line-height: 1.5;
  color: var(--ui-text-muted);
}
.agent-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid var(--ui-border);
  font-size: 12px;
  color: var(--ui-text-muted);
}

@media (max-width: 979px) {
  .kpi-grid,
  .agents-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
