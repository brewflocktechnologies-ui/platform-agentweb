<script setup lang="ts">
import {
  PEmptyState,
  PFormDialog,
  PFormField,
  PSelect,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref, watch } from 'vue'
import type { UnitKind, UnitRole } from '@/api'
import { useAddUnitMember, useCandidatesQuery } from '@/queries/orgs'
import { isUnitRole, NOUN, orgsError, ROLE_ITEMS, ROLE_LABEL } from './orgs'

const props = defineProps<{
  unit: UnitKind
  id: string
  /** The organization a workspace belongs to: its active members are the people who can be added. */
  organizationId?: string
  /** People who are already active members. */
  present: ReadonlySet<string>
}>()
const open = defineModel<boolean>('open', { required: true })

const userId = ref<string | undefined>()
const role = ref<UnitRole>('MEMBER')
const error = ref('')
const add = useAddUnitMember()
const candidates = useCandidatesQuery(props.unit, () => props.organizationId, open)
const { notify } = usePlatformToast()

const items = computed(() =>
  (candidates.data.value ?? [])
    .filter((p) => !props.present.has(p.userId))
    .map((p) => ({
      label: p.displayName ? `${p.displayName} · ${p.email ?? ''}` : (p.email ?? p.userId),
      value: p.userId,
    })),
)

watch(open, (isOpen) => {
  if (!isOpen) return
  userId.value = undefined
  role.value = 'MEMBER'
  error.value = ''
})
watch(userId, () => (error.value = ''))

function submit() {
  if (add.isPending.value) return
  const chosen = items.value.find((i) => i.value === userId.value)
  if (!userId.value || !chosen) {
    error.value = 'Choose a person.'
    return
  }
  add.mutate(
    { unit: props.unit, id: props.id, userId: userId.value, role: role.value },
    {
      onSuccess: () => {
        open.value = false
        announce(`${chosen.label.split(' · ')[0]} added as ${ROLE_LABEL[role.value]}`)
      },
      onError: (e) =>
        notify({ title: 'Not added', description: orgsError(e, 'Please try again.') }),
    },
  )
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    title="Add member"
    :description="
      unit === 'organizations'
        ? 'Choose someone from this tenant\'s team.'
        : 'Choose someone who is already a member of the organization.'
    "
    submit-label="Add member"
    :busy="add.isPending.value"
    @submit="submit"
  >
    <p v-if="candidates.isPending.value" role="status">Loading people</p>
    <p v-else-if="candidates.isError.value" role="alert">The people could not be loaded.</p>
    <PEmptyState
      v-else-if="items.length === 0"
      kind="no-results"
      title="No one to add"
      :description="`Everyone who can join this ${NOUN[unit]} is already in it.`"
    />
    <template v-else>
      <PFormField class="bf-field" label="Person" :error="error || undefined">
        <PSelect
          v-model="userId"
          :items="items"
          value-key="value"
          :search-input="false"
          placeholder="Choose a person"
          :aria-label="`Person: ${items.find((i) => i.value === userId)?.label ?? 'Choose a person'}`"
        />
      </PFormField>
      <PFormField class="bf-field" label="Role">
        <PSelect
          :model-value="role"
          :items="ROLE_ITEMS"
          value-key="value"
          :search-input="false"
          :aria-label="`Role: ${ROLE_LABEL[role]}`"
          @update:model-value="(v: unknown) => isUnitRole(v) && (role = v)"
        />
      </PFormField>
    </template>
  </PFormDialog>
</template>
