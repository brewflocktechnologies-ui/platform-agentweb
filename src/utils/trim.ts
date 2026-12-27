/**
 * Trim a character from the start and/or end of a string with plain loops. These replace the regular expressions
 * `/^-+|-+$/g` and `/\/+$/`, which backtrack in super-linear time on a long run of the character.
 */
export function trimChar(value: string, char: string, side: 'both' | 'end' = 'both'): string {
  let start = 0
  let end = value.length
  if (side === 'both') while (start < end && value[start] === char) start++
  while (end > start && value[end - 1] === char) end--
  return value.slice(start, end)
}
