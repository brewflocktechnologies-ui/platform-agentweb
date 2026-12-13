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
    for (const person of await api.listPeople()) {
      expect(['online', 'away']).toContain(person.presence)
      expect(['Admin', 'Lead', 'Agent']).toContain(person.role)
      expect(person.liveLoad).toBeLessThanOrEqual(person.capacity)
    }
    const { conversations } = await api.getInbox()
    for (const c of conversations) {
      expect(['ai', 'waiting', 'assigned', 'resolved']).toContain(c.state)
      const messages = await api.listMessages(c.id)
      expect(messages.length).toBeGreaterThan(0)
      for (const m of messages) expect(['customer', 'ai', 'agent']).toContain(m.author)
      // The list preview is the last message of the thread.
      expect(messages.at(-1)!.text).toBe(c.preview)
    }
  })

  it('shows the times the design shows', async () => {
    const { conversations } = await make().getInbox()
    expect(conversations.map((c) => (NOW - c.lastAt) / 60_000)).toEqual([2, 8, 14])
  })
})

describe('mock API', () => {
  it('adds an agent and counts it', async () => {
    const api = make()
    await api.createAgent({ name: 'Onboarding Agent', description: 'Guides new users.' })
    expect(await api.listAgents()).toHaveLength(5)
    expect((await api.listKpis())[0]!.value).toBe('5')
  })

  it('takes over a conversation and records a reply', async () => {
    const api = make()
    await api.takeOver('sarah-jenkins', 'u-alex')
    await api.sendMessage('sarah-jenkins', 'Hello')
    const { conversations } = await api.getInbox()
    expect(conversations[0]).toMatchObject({
      state: 'assigned',
      aiHandling: false,
      assigneeId: 'u-alex',
      preview: 'Hello',
    })
    expect((await api.listMessages('sarah-jenkins')).at(-1)).toMatchObject({ author: 'agent' })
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
