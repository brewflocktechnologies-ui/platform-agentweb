<script setup lang="ts">
import {
  PBadge,
  PButton,
  PCard,
  PFormDialog,
  PFormField,
  PSelect,
  PSkeleton,
  announce,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref, watch } from 'vue'
import type { CapabilityAccess, SupportMode } from '@/api'
import LoadError from '@/components/LoadError.vue'
import { useActiveTenant } from '@/composables/useActiveTenant'
import { useSetSupportMode, useSupportSettingsQuery } from '@/queries/plan'
import {
  MODE_HELP,
  MODE_ITEMS,
  MODE_LABEL,
  missingFor,
  missingSentence,
  planError,
} from './plan'

const props = defineProps<{ capabilities: CapabilityAccess[] }>()

const tenant = useActiveTenant()
const settings = useSupportSettingsQuery()
const change = useSetSupportMode()
const draft = ref<SupportMode>('HUMAN_ONLY')
const confirming = ref(false)
const refusal = ref('')

watch(
  () => settings.data.value?.mode,
  (mode) => {
    if (mode) draft.value = mode
  },
  { immediate: true },
)
watch([confirming, draft], () => (refusal.value = ''))

const canManage = computed(() => tenant.can('support.manage'))
const draftMissing = computed(() => missingFor(draft.value, props.capabilities))
const unchanged = computed(() => draft.value === settings.data.value?.mode)

function confirm() {
  if (change.isPending.value) return
  const mode = draft.value
  const missing = draftMissing.value
  change.mutate(mode, {
    onSuccess: () => {
      confirming.value = false
      announce(`Support mode changed to ${MODE_LABEL[mode]}`)
    },
    onError: (e) => {
      refusal.value = planError(e, missing)
      // A 409 means the setting moved on: show what it is now.
      void settings.refetch()
    },
  })
}
</script>

<template>
  <PCard title="Support mode" description="How support answers your customers.">
    <LoadError
      v-if="settings.isError.value"
      message="The support mode could not be loaded."
      @retry="settings.refetch()"
    />
    <div v-else-if="settings.isPending.value" class="table-loading" role="status">
      <span class="sr-only">Loading support mode</span>
      <PSkeleton v-for="n in 2" :key="n" class="h-14 w-full" />
    </div>
    <div v-else-if="settings.data.value" class="plan-mode">
      <dl class="plan-facts">
        <div>
          <dt>Current mode</dt>
          <dd>
            <strong>{{ MODE_LABEL[settings.data.value.mode] }}</strong>
            <PBadge
              class="bf-badge"
              :class="{ 'bf-badge-tertiary': !settings.data.value.usable }"
            >
              {{ settings.data.value.usable ? 'Usable' : 'Not usable' }}
            </PBadge>
            <span class="sr-only">. </span>
            {{ MODE_HELP[settings.data.value.mode] }}
          </dd>
        </div>
      </dl>
      <p v-if="!settings.data.value.usable" role="alert">
        {{ missingSentence(settings.data.value.missing) }}
      </p>

      <template v-if="canManage">
        <div class="plan-mode-row">
          <PFormField class="bf-field" label="New support mode" :help="MODE_HELP[draft]">
            <PSelect
              v-model="draft"
              :items="MODE_ITEMS"
              value-key="value"
              :search-input="false"
              :aria-label="`New support mode: ${MODE_LABEL[draft]}`"
            />
          </PFormField>
          <PButton
            class="bf-btn bf-btn-primary"
            label="Change mode"
            :disabled="unchanged"
            @click="confirming = true"
          />
        </div>
        <p v-if="draftMissing.length > 0 && !unchanged">
          {{ missingSentence(draftMissing) }}
        </p>
      </template>
      <p v-else>You can see the support mode, but changing it needs an owner or an admin.</p>
    </div>

    <PFormDialog
      v-model:open="confirming"
      title="Change support mode"
      :description="`Support will answer as: ${MODE_LABEL[draft]}. ${MODE_HELP[draft]}`"
      submit-label="Change mode"
      :busy="change.isPending.value"
      @submit="confirm"
    >
      <p v-if="refusal" role="alert">{{ refusal }}</p>
    </PFormDialog>
  </PCard>
</template>
