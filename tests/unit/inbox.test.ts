import { describe, expect, it } from 'vitest'
import { createMockApi } from '@/api/mock'
import { filterCounts, listConversations } from '@/features/inbox/inbox'

const load = () => createMockApi({ delay: 0 }).getInbox()
const ALL = { userId: 'u-alex', filter: 'open', sort: 'newest', search: '' } as const

describe('inbox', () => {
  it('counts each filter the way the design shows it', async () => {
    expect(filterCounts(await load(), 'u-alex')).toEqual({
      open: 3,
      mine: 1,
      waiting: 1,
      mentions: 0,
      ai: 2,
      'resolved-ai': 18,
      web: 3,
    })
  })

  it('filters, searches and sorts the list', async () => {
    const { conversations } = await load()
    const names = (options: Partial<Parameters<typeof listConversations>[1]>) =>
      listConversations(conversations, { ...ALL, ...options }).map((c) => c.customer)

    expect(names({})).toEqual(['Sarah Jenkins', 'David Miller', 'Claire Brooks'])
    expect(names({ sort: 'oldest' })).toEqual(['Claire Brooks', 'David Miller', 'Sarah Jenkins'])
    expect(names({ filter: 'waiting' })).toEqual(['David Miller'])
    expect(names({ filter: 'mine' })).toEqual(['Claire Brooks'])
    expect(names({ search: '  mill ' })).toEqual(['David Miller'])
    expect(names({ filter: 'mentions' })).toEqual([])
  })
})
