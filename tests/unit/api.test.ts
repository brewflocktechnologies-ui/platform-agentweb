import { describe, expect, it } from 'vitest'
import { createMockApi } from '@/api/mock'

const NOW = Date.UTC(2026, 0, 1, 12)
const make = () => createMockApi({ delay: 0, now: () => NOW })

describe('dummy data files', () => {
  it('has the fields and allowed values the types expect', async () => {
    const api = make()
    for (const agent of await api.listAgents()) {
      expect(agent).toMatchObject({ id: expect.any(String), name: expect.any(String) })
      expect(agent.status).toBe('active')
    }
    for (const note of await api.listNotifications()) {
      expect(note).toMatchObject({ id: expect.any(String), title: expect.any(String) })
    }
  })
})

describe('mock API', () => {
  it('adds an agent and counts it', async () => {
    const api = make()
    await api.createAgent({ name: 'Onboarding Agent', description: 'Guides new users.' })
    expect(await api.listAgents()).toHaveLength(5)
    expect((await api.listKpis())[0]!.value).toBe('5')
  })

  it('marks notifications read and clears them', async () => {
    const api = make()
    await api.markAllNotificationsRead()
    expect((await api.listNotifications()).some((n) => n.unread)).toBe(false)
    await api.clearNotifications()
    expect(await api.listNotifications()).toEqual([])
  })

  it('does not let a caller change its data', async () => {
    const api = make()
    ;(await api.listAgents())[0]!.name = 'Changed'
    expect((await api.listAgents())[0]!.name).toBe('Research Agent')
  })
})
