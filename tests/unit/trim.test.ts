import { describe, expect, it } from 'vitest'
import { trimChar } from '@/utils/trim'
import { keyFromName } from '@/features/tenants/tenants'

describe('trimChar', () => {
  it('trims both ends', () => {
    expect(trimChar('--a-b--', '-')).toBe('a-b')
    expect(trimChar('---', '-')).toBe('')
    expect(trimChar('', '-')).toBe('')
  })

  it('trims only the end when asked', () => {
    expect(trimChar('//a/b///', '/', 'end')).toBe('//a/b')
    expect(trimChar('///', '/', 'end')).toBe('')
    expect(trimChar('http://x', '/', 'end')).toBe('http://x')
  })

  it('stays fast on a long run of the character', () => {
    const long = '/'.repeat(200_000) + 'a'
    const t = performance.now()
    expect(trimChar(long, '/', 'end')).toBe(long)
    expect(trimChar(long, '/')).toBe('a')
    expect(performance.now() - t).toBeLessThan(500)
  })
})

describe('keyFromName after the trim change', () => {
  it('still builds the same keys', () => {
    expect(keyFromName('  Nova Health!! ')).toBe('nova-health')
    expect(keyFromName('--x--')).toBe('x')
    expect(keyFromName('123 abc')).toBe('')
    expect(keyFromName('a'.repeat(70))).toBe('a'.repeat(63))
  })
})
