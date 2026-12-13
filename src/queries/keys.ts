export const queryKeys = {
  agents: ['agents'] as const,
  kpis: ['kpis'] as const,
  people: ['people'] as const,
  inbox: ['inbox'] as const,
  messages: (conversationId: string) => ['messages', conversationId] as const,
  notifications: ['notifications'] as const,
}
