import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { readStored, writeStored } from './storage'

const KEY = 'bf-chat-sound'

/** Whether a new chat or message plays the chime (on by default). A setting of this browser, kept in localStorage. */
export const useSoundStore = defineStore('sound', () => {
  const on = ref(readStored(KEY, { on: true }).on === true)
  watch(on, (value) => writeStored(KEY, { on: value }))
  return { on, toggle: () => (on.value = !on.value) }
})
