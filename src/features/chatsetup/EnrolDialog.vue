<script setup lang="ts">
import {
  PFormDialog,
  PFormField,
  PInput,
  PSelect,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref, watch } from 'vue'
import { capacityProblem, MAX_CAPACITY } from '@/api/areas/chatSetup'
import { useEnrolAgent } from '@/queries/chatSetup'
import { setupError } from './chatsetup'

/** Enrols a workspace member as an agent (`candidates`), or changes the capacity of one (`agent`). */
const props = defineProps<{
  workspaceId: string
  candidates: Array<{ userId: string; name: string }>
  agent?: { userId: string; name: string; maxConcurrent: number }
}>()
const open = defineModel<boolean>('open', { required: true })

const userId = ref<string | undefined>()
const capacity = ref('3')
const personError = ref('')
const capacityError = ref('')
const enrol = useEnrolAgent(() => props.workspaceId)
const { notify } = usePlatformToast()

const items = computed(() => props.candidates.map((c) => ({ label: c.name, value: c.userId })))
const personLabel = computed(() => items.value.find((i) => i.value === userId.value)?.label ?? '')

watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    userId.value = props.agent?.userId ?? items.value[0]?.value
    capacity.value = String(props.agent?.maxConcurrent ?? 3)
    personError.value = capacityError.value = ''
  },
  { immediate: true },
)
watch(capacity, () => (capacityError.value = ''))

function submit() {
  if (enrol.isPending.value) return
  const raw = String(capacity.value ?? '').trim()
  const n = raw === '' ? Number.NaN : Number(raw)
  capacityError.value = capacityProblem(n) ?? ''
  personError.value = userId.value ? '' : 'Choose a person.'
  if (capacityError.value || personError.value) return
  const who = props.agent?.name ?? personLabel.value
  enrol.mutate(
    { userId: userId.value!, maxConcurrent: n },
    {
      onSuccess: () => {
        open.value = false
        announce(props.agent ? `Capacity of ${who} set to ${n}` : `${who} enrolled as an agent`)
      },
      onError: (e) => notify({ title: 'Not saved', description: setupError(e) }),
    },
  )
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    :title="agent ? 'Change capacity' : 'Enrol agent'"
    :description="
      agent
        ? `How many conversations ${agent.name} may handle at once. 0 pauses new ones.`
        : 'An agent is a workspace member who answers chat conversations.'
    "
    :submit-label="agent ? 'Save' : 'Enrol agent'"
    :busy="enrol.isPending.value"
    @submit="submit"
  >
    <PFormField v-if="!agent" class="bf-field" label="Person" :error="personError || undefined">
      <p v-if="items.length === 0" class="team-muted">
        Every active member of this workspace is already an agent.
      </p>
      <PSelect
        v-else
        v-model="userId"
        :items="items"
        value-key="value"
        :search-input="false"
        :aria-label="`Person: ${personLabel}`"
      />
    </PFormField>
    <PFormField
      class="bf-field"
      label="Capacity"
      :help="`Conversations at once, 0 to ${MAX_CAPACITY}.`"
      :error="capacityError || undefined"
    >
      <PInput
        v-model="capacity"
        class="bf-input bf-input-lg"
        name="agent-capacity"
        type="number"
        min="0"
        :max="MAX_CAPACITY"
        autocomplete="off"
        aria-required="true"
      />
    </PFormField>
  </PFormDialog>
</template>
