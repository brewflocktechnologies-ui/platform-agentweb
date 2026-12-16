<script setup lang="ts">
import { PButton, PGlyph, announce } from '@brewflocktechnologies-ui/ui-kit'
import { useSoundStore } from '@/stores/sound'

const sound = useSoundStore()

function toggle() {
  sound.toggle()
  announce(sound.on ? 'New chat sound on' : 'New chat sound off')
}
</script>

<template>
  <PButton
    class="bf-icon-btn sound-toggle"
    color="neutral"
    variant="ghost"
    aria-label="New chat sound"
    :aria-pressed="sound.on"
    :title="sound.on ? 'New chat sound: on' : 'New chat sound: off'"
    @click="toggle"
  >
    <PGlyph name="bell" :size="18" />
  </PButton>
</template>

<style scoped>
/* Off: the bell is struck through, so the state is not shown by opacity or colour alone. */
.sound-toggle {
  position: relative;
}
.sound-toggle[aria-pressed='false']::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: 22px;
  height: 2px;
  background: currentColor;
  transform: translate(-50%, -50%) rotate(-45deg);
}
</style>
