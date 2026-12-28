/** @jest-environment node */
import { DEFAULT_PASSWORD, DEFAULT_PHRASE, characterSets, makePassword, makePhrase, makePin, makeUuid, passwordBits, phraseBits, randomInt, strength } from '@/lib/password'
import { VI_WORDS } from '@/lib/vi-words'

const many = <T,>(n: number, f: () => T) => Array.from({ length: n }, f)

it('draws evenly', () => {
  const seen = new Array(7).fill(0)
  many(70_000, () => seen[randomInt(7)]++)
  // Ten thousand expected in each; six standard deviations is about 555.
  for (const n of seen) expect(Math.abs(n - 10_000)).toBeLessThan(600)
  expect(randomInt(1)).toBe(0)
})

it('makes passwords with every chosen kind and nothing else', () => {
  for (const p of many(500, () => makePassword({ ...DEFAULT_PASSWORD, length: 8 }))) {
    expect(p).toHaveLength(8)
    for (const kind of [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/]) expect(p).toMatch(kind)
    expect(p).not.toMatch(/[Il1O0o\s]/)
  }
  expect(makePassword({ length: 64, upper: false, digits: false, symbols: false, clear: false })).toMatch(/^[a-z]{64}$/)
  expect(characterSets({ ...DEFAULT_PASSWORD, clear: false }).join('')).toHaveLength(26 + 26 + 10 + 13)
})

it('makes phrases from the word list', () => {
  expect(new Set(VI_WORDS).size).toBe(VI_WORDS.length)
  expect(VI_WORDS.length).toBeGreaterThan(600)
  for (const w of VI_WORDS) expect(w).toMatch(/^[a-z]{2,6}$/)
  for (const p of many(200, () => makePhrase(DEFAULT_PHRASE))) {
    expect(p.replace(/[^0-9]/g, '')).toHaveLength(1)
    const words = p.replace(/[0-9]/g, '').split('-')
    expect(words).toHaveLength(6)
    for (const w of words) expect(VI_WORDS).toContain(w.toLowerCase())
  }
  expect(makePhrase({ words: 4, capital: false, number: false, separator: ' ' })).toMatch(/^[a-z]+( [a-z]+){3}$/)
})

it('makes PINs and valid UUIDs', () => {
  expect(makePin(12)).toMatch(/^\d{12}$/)
  for (const id of many(200, () => makeUuid(4))) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  const at = Date.UTC(2026, 11, 28)
  const v7 = makeUuid(7, at)
  expect(v7).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  expect(parseInt(v7.replace(/-/g, '').slice(0, 12), 16)).toBe(at)
  expect(makeUuid(7, at + 1).slice(0, 13) > v7.slice(0, 13)).toBe(true)
})

it('rates the default settings honestly', () => {
  expect(passwordBits({ length: 10, upper: false, digits: false, symbols: false, clear: false })).toBeCloseTo(47, 0)
  expect(strength(passwordBits(DEFAULT_PASSWORD)).level).toBe(4)
  expect(strength(phraseBits(DEFAULT_PHRASE)).level).toBe(3)
  expect(strength(phraseBits({ ...DEFAULT_PHRASE, words: 4, number: false })).level).toBe(1)
})
