/** @jest-environment node */
import { createCipheriv, randomBytes, scryptSync } from 'crypto'
import { NOT_ENCRYPTED, WRONG_PASSWORD, decrypt, encrypt, scrypt } from '@/lib/aes'

it('derives the same key as Node', async () => {
  for (const [password, salt] of [['pleaseletmein', 'SodiumChloride'], ['mật khẩu 🔑', 'webvibe-static-salt'], ['x'.repeat(200), 'a']]) {
    expect(Buffer.from(await scrypt(password, new TextEncoder().encode(salt))).toString('hex')).toBe(scryptSync(password, salt, 32).toString('hex'))
  }
})

it('round-trips, differently every time', async () => {
  const text = 'Tiếng Việt 🎉\nxuống dòng'
  const [a, b] = await Promise.all([encrypt(text, 'pw'), encrypt(text, 'pw')])
  expect(a).not.toBe(b)
  expect(a).toMatch(/^wv2:[A-Za-z0-9+/]+=*$/)
  expect(await decrypt(`  ${a.slice(0, 30)}\n${a.slice(30)} `, 'pw')).toBe(text)
  expect((await decrypt(await encrypt('y'.repeat(300_000), 'pw'), 'pw')).length).toBe(300_000)
})

it('still opens text encrypted by the server before', async () => {
  const iv = randomBytes(16)
  const cipher = createCipheriv('aes-256-cbc', scryptSync('cũ', 'webvibe-static-salt', 32), iv)
  const old = `${iv.toString('hex')}:${Buffer.concat([cipher.update('bí mật cũ', 'utf8'), cipher.final()]).toString('hex')}`
  expect(await decrypt(old, 'cũ')).toBe('bí mật cũ')
  await expect(decrypt(old, 'sai')).rejects.toThrow(WRONG_PASSWORD)
})

it('says what is wrong', async () => {
  const code = await encrypt('a', 'pw')
  await expect(decrypt(code, 'PW')).rejects.toThrow(WRONG_PASSWORD)
  await expect(decrypt(code.slice(0, -6) + (code.slice(-6, -5) === 'A' ? 'B' : 'A') + code.slice(-5), 'pw')).rejects.toThrow(WRONG_PASSWORD)
  for (const bad of ['hello', 'wv2:', 'wv2:!!!!', 'wv2:AAAA', 'abcd:1234']) await expect(decrypt(bad, 'pw')).rejects.toThrow(NOT_ENCRYPTED)
})
