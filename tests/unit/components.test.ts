import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import CreateAgentDialog from '@/features/agents/CreateAgentDialog.vue'
import PeoplePage from '@/pages/PeoplePage.vue'

beforeEach(() => setActivePinia(createPinia()))

const plugins = () => [
  [VueQueryPlugin, { queryClient: new QueryClient() }] as [typeof VueQueryPlugin, object],
]

/** The mock API answers on a timer, so wait for the screen rather than for a tick. */
const until = (check: () => void) => vi.waitFor(check, { timeout: 2000 })

describe('CreateAgentDialog', () => {
  const open = async () => {
    const wrapper = mount(CreateAgentDialog, {
      props: { open: false },
      attachTo: document.body,
      global: { plugins: plugins() },
    })
    await wrapper.setProps({ open: true })
    await flushPromises()
    return wrapper
  }
  // The dialog is teleported to the end of the page.
  const field = (name: string) =>
    document.querySelector<HTMLInputElement>(`input[name="${name}"]`) as HTMLInputElement
  const type = async (name: string, value: string) => {
    field(name).value = value
    field(name).dispatchEvent(new Event('input'))
    await flushPromises()
  }
  const submit = async () => {
    document.querySelector('form')!.dispatchEvent(new Event('submit'))
    await flushPromises()
  }

  it('asks for a name', async () => {
    const create = vi.spyOn(api, 'createAgent')
    await open()
    await type('agent-name', '   ')
    await submit()
    expect(document.body.textContent).toContain('Enter a name for the agent.')
    expect(create).not.toHaveBeenCalled()
    create.mockRestore()
  })

  it('creates the agent, with a default description, and closes', async () => {
    const create = vi.spyOn(api, 'createAgent')
    const wrapper = await open()
    await type('agent-name', '  Onboarding Agent ')
    await submit()
    await until(() => expect(wrapper.emitted('update:open')).toEqual([[false]]))
    expect(create).toHaveBeenCalledWith({
      name: 'Onboarding Agent',
      description: 'Custom autonomous workspace assistant.',
    })
    create.mockRestore()
  })
})

describe('PeoplePage', () => {
  it('searches by name, email, role and team', async () => {
    const wrapper = mount(PeoplePage, { global: { plugins: plugins() } })
    const rows = () => wrapper.findAll('tbody tr').map((row) => row.text())
    await until(() => expect(rows()).toHaveLength(4))
    const search = wrapper.find('input[type="search"]')

    for (const [needle, name] of [
      ['elena', 'Elena Vance'],
      ['marcus@', 'Marcus Chen'],
      ['lead', 'Jordan Taylor'],
      ['triage', 'Alex Morgan'],
    ] as const) {
      await search.setValue(needle)
      expect(rows()).toHaveLength(1)
      expect(rows()[0]).toContain(name)
    }

    await search.setValue('nobody at all')
    expect(rows()).toEqual(['No people match your search.'])
  })
})
