<script setup lang="ts">
import {
  PFormDialog,
  PFormField,
  PInput,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref, watch } from 'vue'
import type { UnitKind } from '@/api'
import { useCreateOrganization, useCreateWorkspace, useRenameUnit } from '@/queries/orgs'
import { NOUN, orgsError } from './orgs'

/** Creates an organization, creates a workspace in `parentId`, or renames the unit `id`. */
const props = defineProps<{
  unit: UnitKind
  intent: 'create' | 'rename'
  /** The organization a new workspace goes into. */
  parentId?: string
  id?: string
  currentName?: string
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ created: [id: string] }>()

const name = ref('')
const error = ref('')
// One key per opening: pressing the button twice, or again after a lost answer, creates it once.
const idempotencyKey = ref(crypto.randomUUID())
const createOrganization = useCreateOrganization()
const createWorkspace = useCreateWorkspace()
const rename = useRenameUnit()
const { notify } = usePlatformToast()

const noun = computed(() => NOUN[props.unit])
const title = computed(() =>
  props.intent === 'create' ? `New ${noun.value}` : `Rename ${noun.value}`,
)
const busy = computed(
  () =>
    createOrganization.isPending.value || createWorkspace.isPending.value || rename.isPending.value,
)

watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = props.intent === 'rename' ? (props.currentName ?? '') : ''
  error.value = ''
  idempotencyKey.value = crypto.randomUUID()
})
watch(name, (value) => {
  if (value.trim()) error.value = ''
})

function submit() {
  if (busy.value) return
  const trimmed = name.value.trim()
  if (!trimmed) {
    error.value = `Enter a name for the ${noun.value}.`
    return
  }
  if (trimmed.length > 200) {
    error.value = 'Use at most 200 characters.'
    return
  }
  const handlers = {
    onError: (e: unknown) =>
      notify({
        title: props.intent === 'create' ? `${title.value} not created` : 'Not renamed',
        description: orgsError(e, 'Please try again.'),
      }),
  }
  if (props.intent === 'rename' && props.id) {
    rename.mutate(
      { unit: props.unit, id: props.id, name: trimmed },
      {
        ...handlers,
        onSuccess: () => {
          open.value = false
          announce(`Renamed to ${trimmed}`)
        },
      },
    )
  } else if (props.unit === 'organizations') {
    createOrganization.mutate(
      { name: trimmed, key: idempotencyKey.value },
      {
        ...handlers,
        onSuccess: (created) => {
          open.value = false
          announce(`${trimmed} created`)
          emit('created', created.id)
        },
      },
    )
  } else if (props.parentId) {
    createWorkspace.mutate(
      { organizationId: props.parentId, name: trimmed, key: idempotencyKey.value },
      {
        ...handlers,
        onSuccess: (created) => {
          open.value = false
          announce(`${trimmed} created`)
          emit('created', created.id)
        },
      },
    )
  }
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    :title="title"
    :submit-label="intent === 'create' ? `Create ${noun}` : 'Rename'"
    :busy="busy"
    @submit="submit"
  >
    <PFormField
      class="bf-field"
      :label="`${noun[0]?.toUpperCase()}${noun.slice(1)} name`"
      :error="error || undefined"
    >
      <PInput
        v-model="name"
        class="bf-input bf-input-lg"
        name="unit-name"
        autocomplete="off"
        aria-required="true"
      />
    </PFormField>
  </PFormDialog>
</template>
