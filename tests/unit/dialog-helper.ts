import { VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { h, type Component, type FunctionalComponent } from 'vue'
import { useTenantStore } from '@/stores/tenant'
import { newClient } from './hooks-helper'

/**
 * Mounts a dialog that takes `v-model:open`, closed, then opens it. A dialog is teleported to the end of the page,
 * so what it shows is found on `document`, not on the wrapper. `open` follows the dialog's own `update:open`.
 */
export async function openDialog(
  component: Component,
  props: Record<string, unknown> = {},
  tenantId: string | null = null,
) {
  setActivePinia(createPinia())
  if (tenantId) useTenantStore().select(tenantId)
  const wrapper = mount(component, {
    props: {
      open: false,
      'onUpdate:open': (value: boolean) => void wrapper.setProps({ open: value }),
      ...props,
    },
    attachTo: document.body,
    global: { plugins: [[VueQueryPlugin, { queryClient: newClient() }]] },
  })
  await wrapper.setProps({ open: true })
  await flushPromises()
  return wrapper
}

export const field = (name: string) =>
  document.querySelector<HTMLInputElement>(`input[name="${name}"]`)

export async function type(name: string, value: string) {
  const input = field(name)
  if (!input) throw new Error(`No field "${name}" in the dialog`)
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}

export async function submit() {
  document.querySelector('form')!.dispatchEvent(new Event('submit'))
  await flushPromises()
}

/** The button inside the open dialog (or page) whose visible text is `label`. */
export const button = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (b) => b.textContent?.trim() === label,
  )

/** The button whose text contains part (for labels with a separator character). */
export const buttonWith = (part: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
    b.textContent?.includes(part),
  )

export async function pressWith(part: string) {
  const target = buttonWith(part)
  if (!target) throw new Error(`No button containing "${part}" on the page`)
  target.click()
  await flushPromises()
}

export async function press(label: string) {
  const target = button(label)
  if (!target) throw new Error(`No button "${label}" on the page`)
  target.click()
  await flushPromises()
}

export const pageText = () => document.body.textContent ?? ''

/** The kit's timestamp shows a tooltip, which needs the app shell's provider that a mounted part does not have. */
const PTimestamp: FunctionalComponent<{ value?: number }> = (props) =>
  h('time', String(props.value ?? 0))

/** Nuxt UI's tooltip also needs the app shell's provider; the stub just shows what it wraps. */
const TooltipStub: Component = {
  setup:
    (_props, { slots }) =>
    () =>
      slots.default?.(),
}

/** Mounts a screen part that is not a dialog, signed into `tenantId`, and returns the wrapper. */
export async function mountPanel(
  component: Component,
  props: Record<string, unknown> = {},
  tenantId = 't-acme',
) {
  setActivePinia(createPinia())
  useTenantStore().select(tenantId)
  const wrapper = mount(component, {
    props,
    attachTo: document.body,
    global: {
      plugins: [[VueQueryPlugin, { queryClient: newClient() }]],
      stubs: { PTimestamp, Tooltip: TooltipStub, UTooltip: TooltipStub },
    },
  })
  await flushPromises()
  return wrapper
}
