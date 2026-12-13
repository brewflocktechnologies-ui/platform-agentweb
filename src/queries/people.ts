import { useQuery } from '@tanstack/vue-query'
import { api } from '@/api'
import { queryKeys } from './keys'

export const usePeopleQuery = () =>
  useQuery({ queryKey: queryKeys.people, queryFn: () => api.listPeople() })
