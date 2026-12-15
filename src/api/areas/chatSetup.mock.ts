import { ApiError } from '../errors'
import type { MockEnv, MockWorld } from '../mock/world'
import { chatState } from '../mock/chatWorld'
import {
  capacityProblem,
  codeProblem,
  nameProblem,
  originsProblem,
  type ChatSetupApi,
} from './chatSetup'

/** The chatSetup part of the mock; its state is `chatState(env, world, workspaceId)` from `../mock/chatWorld`. */
export function createChatSetupMock(env: MockEnv, world: MockWorld): ChatSetupApi {
  /** Setup needs chat.configure: in the mock an owner or admin has it, a plain member does not. */
  const guard = (workspaceId: string) => {
    world.require('tenant.read')
    if (world.tenant().role === 'MEMBER')
      throw new ApiError(403, 'You are not allowed to do this in this workspace.', 'CHAT_FORBIDDEN')
    return chatState(env, world, workspaceId)
  }
  const invalid = (problem: string | null) => {
    if (problem) throw new ApiError(400, problem)
  }
  const notFound = () => new ApiError(404, 'Not found', 'CHAT_NOT_FOUND')
  const find = <T extends { id: string }>(all: T[], id: string): T => {
    const found = all.find((x) => x.id === id)
    if (!found) throw notFound()
    return found
  }
  const agentOf = (workspaceId: string, userId: string) => {
    const agent = guard(workspaceId).agents.find((a) => a.userId === userId)
    if (!agent) throw new ApiError(422, 'That person is not an agent here.', 'CHAT_AGENT_INVALID')
    return agent
  }

  return {
    listInboxes: async (ws) => env.reply(guard(ws).inboxes),
    createInbox: async (ws, { code, name }) => {
      const state = guard(ws)
      invalid(codeProblem(code) ?? nameProblem(name))
      const existing = state.inboxes.find((i) => i.code === code)
      if (existing) {
        if (existing.name === name.trim()) return env.reply(existing)
        throw new ApiError(409, 'Another inbox already uses this code.', 'CHAT_INBOX_CODE_TAKEN')
      }
      const inbox = {
        id: env.nextId('inbox'),
        workspaceId: ws,
        code,
        name: name.trim(),
        status: 'ACTIVE' as const,
      }
      state.inboxes.push(inbox)
      return env.reply(inbox)
    },
    updateInbox: async (ws, id, patch) => {
      const inbox = find(guard(ws).inboxes, id)
      if (patch.name !== undefined) invalid(nameProblem(patch.name))
      if (patch.name !== undefined) inbox.name = patch.name.trim()
      if (patch.status) inbox.status = patch.status
      return env.reply(inbox)
    },
    listSites: async (ws) => env.reply(guard(ws).sites),
    createSite: async (ws, input) => {
      const state = guard(ws)
      invalid(nameProblem(input.name) ?? originsProblem(input.allowedOrigins))
      const inbox = state.inboxes.find((i) => i.id === input.inboxId)
      if (!inbox || inbox.status !== 'ACTIVE')
        throw new ApiError(422, 'That inbox is not available.', 'CHAT_INBOX_NOT_AVAILABLE')
      const site = {
        id: env.nextId('site'),
        workspaceId: ws,
        inboxId: input.inboxId,
        name: input.name.trim(),
        publicKey: 'wk_' + Math.random().toString(36).slice(2, 12).padEnd(10, '0'),
        allowedOrigins: [...input.allowedOrigins],
        allowAnonymous: input.allowAnonymous,
        enabled: true,
      }
      state.sites.push(site)
      return env.reply(site)
    },
    updateSite: async (ws, id, patch) => {
      const site = find(guard(ws).sites, id)
      if (patch.name !== undefined) invalid(nameProblem(patch.name))
      if (patch.allowedOrigins) invalid(originsProblem(patch.allowedOrigins))
      if (patch.name !== undefined) site.name = patch.name.trim()
      if (patch.allowedOrigins) site.allowedOrigins = [...patch.allowedOrigins]
      if (patch.allowAnonymous !== undefined) site.allowAnonymous = patch.allowAnonymous
      if (patch.enabled !== undefined) site.enabled = patch.enabled
      return env.reply(site)
    },
    listChatAgents: async (ws) => env.reply(guard(ws).agents),
    enrolAgent: async (ws, userId, maxConcurrent) => {
      const state = guard(ws)
      invalid(capacityProblem(maxConcurrent))
      // ponytail: the mock cannot ask the orgs mock who is in the workspace; any known person counts.
      if (!world.users.some((u) => u.id === userId))
        throw new ApiError(422, 'That person is not a member here.', 'CHAT_AGENT_INVALID')
      const existing = state.agents.find((a) => a.userId === userId)
      if (existing) {
        existing.maxConcurrent = maxConcurrent
        return env.reply(existing)
      }
      const agent = {
        userId,
        status: 'OFFLINE' as const,
        maxConcurrent,
        activeCount: 0,
        reservedCount: 0,
        connected: false,
        inboxIds: [],
      }
      state.agents.push(agent)
      return env.reply(agent)
    },
    setAgentInbox: async (ws, inboxId, userId, enabled) => {
      const inbox = find(guard(ws).inboxes, inboxId)
      const agent = agentOf(ws, userId)
      if (enabled && inbox.status !== 'ACTIVE')
        throw new ApiError(422, 'That inbox is not available.', 'CHAT_INBOX_NOT_AVAILABLE')
      const others = agent.inboxIds.filter((i) => i !== inboxId)
      agent.inboxIds = enabled ? [...others, inboxId] : others
      return env.reply(agent)
    },
  }
}
