import { bffConfigured } from '@/api/bff'

/** Counts the chimes on `window` in the mock build, so a browser test can see that one sounded (nobody hears audio there). */
declare global {
  interface Window {
    __bfChimes?: number
  }
}

let context: AudioContext | undefined

/** One AudioContext, made on first use. Browsers keep it suspended until the person has interacted with the page. */
function audio(): AudioContext | undefined {
  if (context) return context
  const Ctor = window.AudioContext
  if (!Ctor) return undefined
  context = new Ctor()
  return context
}

/** Wakes the audio on the first click or key press, which is what the autoplay rules ask for. Returns the way to stop. */
export function unlockAudioOnGesture(): () => void {
  const unlock = () =>
    void audio()
      ?.resume()
      .catch(() => undefined)
  const events = ['pointerdown', 'keydown'] as const
  for (const e of events) window.addEventListener(e, unlock, { once: true, passive: true })
  return () => events.forEach((e) => window.removeEventListener(e, unlock))
}

/** A short, soft two-note chime (E5 then A5), made with Web Audio: no sound file. */
export function playChimeSound(): void {
  const ctx = audio()
  if (!ctx || ctx.state !== 'running') return
  const start = ctx.currentTime
  for (const [i, freq] of [659.25, 880].entries()) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const t = start + i * 0.16
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35)
    osc.connect(gain).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.4)
  }
}

/** What the alerts call; a test can replace it. */
let player: () => void = playChimeSound
export const setChimePlayer = (fn: () => void) => void (player = fn)

export function chime(): void {
  if (!bffConfigured) window.__bfChimes = (window.__bfChimes ?? 0) + 1
  player()
}
