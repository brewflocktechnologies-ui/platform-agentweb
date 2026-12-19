import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** A stand-in for the browser's audio: it records what was played and never makes a sound. */
function fakeAudio(state: 'running' | 'suspended' = 'running') {
  const oscillators: Array<{ frequency: { value: number }; start: ReturnType<typeof vi.fn> }> = []
  const resume = vi.fn().mockResolvedValue(undefined)
  class FakeAudioContext {
    state = state
    currentTime = 1
    destination = {}
    resume = resume
    createOscillator() {
      const osc = {
        type: '',
        frequency: { value: 0 },
        connect: vi.fn(() => ({ connect: vi.fn() })),
        start: vi.fn(),
        stop: vi.fn(),
      }
      oscillators.push(osc)
      return osc
    }
    createGain() {
      return {
        gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
      }
    }
  }
  Object.defineProperty(window, 'AudioContext', {
    value: FakeAudioContext,
    configurable: true,
    writable: true,
  })
  return { oscillators, resume }
}

/** The module keeps one audio context, so each test loads it fresh. */
async function load() {
  vi.resetModules()
  return import('@/utils/chime')
}

beforeEach(() => {
  delete window.__bfChimes
})
afterEach(() => {
  Reflect.deleteProperty(window, 'AudioContext')
})

describe('playChimeSound', () => {
  it('plays two notes, E5 then A5', async () => {
    const { oscillators } = fakeAudio()
    const { playChimeSound } = await load()
    playChimeSound()
    expect(oscillators.map((o) => o.frequency.value)).toEqual([659.25, 880])
    for (const o of oscillators) expect(o.start).toHaveBeenCalledTimes(1)
  })

  it('stays silent while the browser keeps the audio suspended', async () => {
    const { oscillators } = fakeAudio('suspended')
    const { playChimeSound } = await load()
    playChimeSound()
    expect(oscillators).toHaveLength(0)
  })

  it('stays silent where there is no audio at all', async () => {
    const { playChimeSound } = await load()
    expect(() => playChimeSound()).not.toThrow()
  })
})

describe('chime', () => {
  it('counts itself on the mock and calls the player', async () => {
    const { chime, setChimePlayer } = await load()
    const player = vi.fn()
    setChimePlayer(player)
    chime()
    chime()
    expect(player).toHaveBeenCalledTimes(2)
    expect(window.__bfChimes).toBe(2)
  })

  it('plays the real sound unless a test replaced the player', async () => {
    const { oscillators } = fakeAudio()
    const { chime } = await load()
    chime()
    expect(oscillators).toHaveLength(2)
  })
})

describe('unlockAudioOnGesture', () => {
  it('wakes the audio on the first click, once', async () => {
    const { resume } = fakeAudio()
    const { unlockAudioOnGesture } = await load()
    const stop = unlockAudioOnGesture()
    window.dispatchEvent(new Event('pointerdown'))
    window.dispatchEvent(new Event('pointerdown'))
    await Promise.resolve()
    expect(resume).toHaveBeenCalledTimes(1)
    stop()
  })

  it('wakes the audio on a key press', async () => {
    const { resume } = fakeAudio()
    const { unlockAudioOnGesture } = await load()
    const stop = unlockAudioOnGesture()
    window.dispatchEvent(new Event('keydown'))
    await Promise.resolve()
    expect(resume).toHaveBeenCalledTimes(1)
    stop()
  })

  it('stops listening when asked', async () => {
    const { resume } = fakeAudio()
    const { unlockAudioOnGesture } = await load()
    unlockAudioOnGesture()()
    window.dispatchEvent(new Event('pointerdown'))
    window.dispatchEvent(new Event('keydown'))
    await Promise.resolve()
    expect(resume).not.toHaveBeenCalled()
  })

  it('does nothing where there is no audio', async () => {
    const { unlockAudioOnGesture } = await load()
    const stop = unlockAudioOnGesture()
    expect(() => window.dispatchEvent(new Event('pointerdown'))).not.toThrow()
    stop()
  })
})
