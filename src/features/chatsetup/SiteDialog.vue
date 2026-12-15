<script setup lang="ts">
import {
  PFormDialog,
  PFormField,
  PInput,
  PSelect,
  PSwitch,
  PTextarea,
  announce,
  usePlatformToast,
} from '@brewflocktechnologies-ui/ui-kit'
import { computed, ref, watch } from 'vue'
import type { ChatInbox, ChatSite } from '@/api'
import { nameProblem, originsProblem, parseOrigins } from '@/api/areas/chatSetup'
import { useCreateSite, useUpdateSite } from '@/queries/chatSetup'
import { setupError } from './chatsetup'

/** Creates a widget site (in an active inbox), or edits the one given. */
const props = defineProps<{ workspaceId: string; inboxes: ChatInbox[]; site?: ChatSite }>()
const open = defineModel<boolean>('open', { required: true })

const name = ref('')
const inboxId = ref<string | undefined>()
const origins = ref('')
const anonymous = ref(true)
const nameError = ref('')
const inboxError = ref('')
const originsError = ref('')
const create = useCreateSite(() => props.workspaceId)
const update = useUpdateSite(() => props.workspaceId)
const { notify } = usePlatformToast()

const items = computed(() =>
  props.inboxes.filter((i) => i.status === 'ACTIVE').map((i) => ({ label: i.name, value: i.id })),
)
const inboxLabel = computed(() => items.value.find((i) => i.value === inboxId.value)?.label ?? '')

watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    name.value = props.site?.name ?? ''
    inboxId.value = items.value[0]?.value
    origins.value = props.site?.allowedOrigins.join('\n') ?? ''
    anonymous.value = props.site?.allowAnonymous ?? true
    nameError.value = inboxError.value = originsError.value = ''
  },
  { immediate: true },
) // mounted already open when editing, so it must also run once now
watch(name, () => (nameError.value = ''))
watch(origins, () => (originsError.value = ''))

function submit() {
  if (create.isPending.value || update.isPending.value) return
  const list = parseOrigins(origins.value)
  nameError.value = nameProblem(name.value) ?? ''
  originsError.value = originsProblem(list) ?? ''
  inboxError.value = props.site || inboxId.value ? '' : 'Create and activate an inbox first.'
  if (nameError.value || originsError.value || inboxError.value) return
  const done = (message: string) => ({
    onSuccess: () => {
      open.value = false
      announce(message)
    },
    onError: (e: unknown) => notify({ title: 'Not saved', description: setupError(e) }),
  })
  const common = { name: name.value.trim(), allowedOrigins: list, allowAnonymous: anonymous.value }
  if (props.site) update.mutate({ id: props.site.id, patch: common }, done(`${common.name} saved`))
  else
    create.mutate(
      { ...common, inboxId: inboxId.value! },
      done(`Widget site ${common.name} created`),
    )
}
</script>

<template>
  <PFormDialog
    v-model:open="open"
    :title="site ? 'Edit widget site' : 'New widget site'"
    description="A widget site is a website where the chat widget may be shown."
    :submit-label="site ? 'Save' : 'Create site'"
    :busy="create.isPending.value || update.isPending.value"
    @submit="submit"
  >
    <PFormField class="bf-field" label="Name" :error="nameError || undefined">
      <PInput
        v-model="name"
        class="bf-input bf-input-lg"
        name="site-name"
        autocomplete="off"
        aria-required="true"
      />
    </PFormField>
    <PFormField
      v-if="!site"
      class="bf-field"
      label="Inbox"
      help="Conversations from this site wait here."
      :error="inboxError || undefined"
    >
      <PSelect
        v-model="inboxId"
        :items="items"
        value-key="value"
        :search-input="false"
        :aria-label="`Inbox: ${inboxLabel}`"
      />
    </PFormField>
    <PFormField
      class="bf-field"
      label="Allowed origins"
      help="One per line or separated by commas, like https://help.example.com or http://localhost:3000. Lower case, no path. Up to 20."
      :error="originsError || undefined"
    >
      <PTextarea
        v-model="origins"
        class="bf-input"
        name="site-origins"
        :rows="3"
        aria-required="true"
      />
    </PFormField>
    <PSwitch v-model="anonymous" label="Allow anonymous visitors" name="site-anonymous" />
  </PFormDialog>
</template>
