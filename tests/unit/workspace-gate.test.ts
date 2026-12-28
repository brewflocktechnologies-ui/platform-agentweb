import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, type FunctionalComponent } from 'vue'
import { ApiError } from '@/api'
import { setActiveTenant } from '@/api/context'
import WorkspaceGate from '@/components/WorkspaceGate.vue'
import { useWorkspaceStore } from '@/stores/workspace'
import { mountPanel } from './dialog-helper'
import { fakeShell, workspace, type ShellFakes } from './shell-helper'

afterEach(() => {
  setActiveTenant(null)
  vi.restoreAllMocks()
})

/** The gate around a line that shows which workspace it was given. */
const Gated: FunctionalComponent<{ permission?: string; hideSwitcher?: boolean }> = (props) =>
  h(WorkspaceGate, props, {
    default: ({ workspaceId }: { workspaceId: string }) => h('p', `inside ${workspaceId}`),
  })

async function mountGate(
  fakes: ShellFakes = {},
  props: { permission?: string; hideSwitcher?: boolean } = {},
) {
  const shell = fakeShell(fakes)
  const wrapper = await mountPanel(Gated, props)
  await flushPromises()
  return { wrapper, ...shell }
}
const named = (wrapper: VueWrapper, label: string) =>
  wrapper.findAll('button').find((b) => b.text() === label)

describe('WorkspaceGate', () => {
  it('shows what it wraps, given the first workspace, when everything holds', async () => {
    const { wrapper } = await mountGate()
    expect(wrapper.text()).toContain('inside w-1')
    expect(useWorkspaceStore().activeId).toBe('w-1')
  })

  it('shows a switcher only when there is more than one workspace, and switches', async () => {
    const one = await mountGate()
    expect(one.wrapper.findComponent({ name: 'PSelect' }).exists()).toBe(false)
    const two = await mountGate({ workspaces: [workspace('w-1'), workspace('w-2')] })
    const select = two.wrapper.findComponent({ name: 'PSelect' })
    expect(select.exists()).toBe(true)
    select.vm.$emit('update:modelValue', 'w-2')
    await vi.waitFor(() => expect(two.wrapper.text()).toContain('inside w-2'))
    select.vm.$emit('update:modelValue', undefined)
    await flushPromises()
    expect(useWorkspaceStore().activeId).toBeNull()
  })

  it('hides the switcher when the screen asks', async () => {
    const { wrapper } = await mountGate(
      { workspaces: [workspace('w-1'), workspace('w-2')] },
      { hideSwitcher: true },
    )
    expect(wrapper.findComponent({ name: 'PSelect' }).exists()).toBe(false)
  })

  it('says the person is in no workspace', async () => {
    const { wrapper } = await mountGate({ workspaces: [] })
    expect(wrapper.text()).toContain('You are not a member of any workspace')
    expect(wrapper.text()).not.toContain('inside w-')
  })

  it('says the plan has no chat', async () => {
    const { wrapper } = await mountGate({ chat: false })
    expect(wrapper.text()).toContain('Chat is not included in this plan')
    expect(wrapper.text()).not.toContain('inside w-')
  })

  it('says the person is not a member of the chosen workspace', async () => {
    const { wrapper } = await mountGate({ permissions: new ApiError(403, 'no') })
    expect(wrapper.text()).toContain('You are not a member of this workspace')
  })

  it('asks for the permission a screen needs', async () => {
    const without = await mountGate(
      { permissions: ['chat.agent'] },
      { permission: 'chat.supervise' },
    )
    expect(without.wrapper.text()).toContain('You do not have access to this')
    const withIt = await mountGate(
      { permissions: ['chat.supervise'] },
      { permission: 'chat.supervise' },
    )
    expect(withIt.wrapper.text()).toContain('inside w-1')
  })

  it('offers to try again when the workspaces cannot be loaded', async () => {
    const { wrapper, workspaces } = await mountGate({ workspaces: new ApiError(500, 'down') })
    expect(wrapper.text()).toContain('Your workspaces could not be loaded.')
    workspaces.mockResolvedValue({ items: [workspace('w-1')], page: 0, size: 20, total: 1 })
    await named(wrapper, 'Try again')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('inside w-1'))
  })

  it('says the person is in no tenant, before anything about workspaces', async () => {
    const { wrapper } = await mountGate({ role: null })
    expect(wrapper.text()).toContain('You are not a member of any tenant')
  })
})
