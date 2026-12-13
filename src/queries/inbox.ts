import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { api, type Message } from '@/api'
import { queryKeys } from './keys'

export const useInboxQuery = () =>
  useQuery({ queryKey: queryKeys.inbox, queryFn: () => api.getInbox() })

export function useMessagesQuery(conversationId: MaybeRefOrGetter<string | undefined>) {
  return useQuery({
    queryKey: computed(() => queryKeys.messages(toValue(conversationId) ?? '')),
    queryFn: ({ queryKey }) => api.listMessages(queryKey[1]),
    enabled: () => !!toValue(conversationId),
  })
}

export function useSendMessage() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { conversationId: string; text: string }) =>
      api.sendMessage(input.conversationId, input.text),
    // Shows the reply at once and takes it back if sending fails.
    onMutate: async ({ conversationId, text }) => {
      const key = queryKeys.messages(conversationId)
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<Message[]>(key)
      const pending: Message = {
        id: `pending-${Date.now()}`,
        author: 'agent',
        text,
        at: Date.now(),
      }
      client.setQueryData<Message[]>(key, [...(previous ?? []), pending])
      return { key, previous }
    },
    onError: (_error, _input, context) => {
      if (context) client.setQueryData(context.key, context.previous)
    },
    onSettled: (_data, _error, { conversationId }) =>
      Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.messages(conversationId) }),
        client.invalidateQueries({ queryKey: queryKeys.inbox }),
      ]),
  })
}

export function useTakeOver() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { conversationId: string; userId: string }) =>
      api.takeOver(input.conversationId, input.userId),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.inbox }),
  })
}
