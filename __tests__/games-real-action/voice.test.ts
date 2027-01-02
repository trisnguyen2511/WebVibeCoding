import { aloud, hush, pickVoice, say } from '@/lib/games/real-action/voice'

describe('the voice of the TV', () => {
  it('a trap sounds like an order without "Mochi bảo"', () => {
    expect(aloud({ move: 'trai', trap: false })).toBe('Mochi bảo: nghiêng trái!')
    expect(aloud({ move: 'trai', trap: true })).toBe('Nghiêng trái!')
  })
  it('only a Vietnamese voice will do, best one that lives in the machine', () => {
    const en = { lang: 'en-US', localService: true }, net = { lang: 'vi-VN', localService: false }, own = { lang: 'vi_VN', localService: true }
    expect(pickVoice([en])).toBeNull()
    expect(pickVoice([en, net])).toBe(net)
    expect(pickVoice([en, net, own])).toBe(own)
  })
  it('a TV without one goes on', () => { expect(() => { say('Nhảy!'); hush() }).not.toThrow() })
})
