import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { api, type NewAgent } from '@/api'
import { queryKeys } from './keys'

export const useAgentsQuery = () =>
  useQuery({ queryKey: queryKeys.agents, queryFn: () => api.listAgents() })

export const useKpisQuery = () =>
  useQuery({ queryKey: queryKeys.kpis, queryFn: () => api.listKpis() })

export function useCreateAgent() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: NewAgent) => api.createAgent(input),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.agents }),
        client.invalidateQueries({ queryKey: queryKeys.kpis }),
      ]),
  })
}
