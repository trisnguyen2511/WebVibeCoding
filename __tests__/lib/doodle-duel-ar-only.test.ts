import {
  AR_ONLY_BADGE,
  arOnlyBattleNotice,
  arOnlyPlayerStatus,
  arOnlyStartCheck,
  inputAllowed,
  readArOnly,
  readCaps,
} from '@/lib/games/doodle-duel/ar-only'
import { NET_CAPS, NET_VERSION, NetMessage } from '@/lib/games/doodle-duel/netcode'

describe('doodle-duel AR-only room: input rule', () => {
  it('off: camera and touch both play', () => {
    expect(inputAllowed(false, 'camera')).toBe(true)
    expect(inputAllowed(false, 'touch')).toBe(true)
  })

  it('on: only the camera hand plays, touch is ignored', () => {
    expect(inputAllowed(true, 'camera')).toBe(true)
    expect(inputAllowed(true, 'touch')).toBe(false)
  })

  it('badge text', () => {
    expect(AR_ONLY_BADGE).toBe('📷 Chỉ cam AR')
  })
})

describe('doodle-duel AR-only room: messages from the other phone', () => {
  it('only a real `true` switches the rule on (missing / odd values = off)', () => {
    expect(readArOnly(true)).toBe(true)
    for (const v of [undefined, null, false, 'true', 1, {}]) expect(readArOnly(v)).toBe(false)
  })

  it('capabilities: unknown entries and non-arrays are dropped (an older build sends none)', () => {
    expect(readCaps(['ar-only'])).toEqual(['ar-only'])
    expect(readCaps(['ar-only', 'teleport', 3])).toEqual(['ar-only'])
    expect(readCaps(undefined)).toEqual([])
    expect(readCaps('ar-only')).toEqual([])
  })

  it('stays wire-compatible: the version is not bumped, the new fields are optional', () => {
    expect(NET_VERSION).toBe(1)
    expect(NET_CAPS).toContain('ar-only')
    // An old host's start (no arOnly) and an old guest's hello (no caps) still type-check.
    const oldStart: NetMessage = { t: 'start', seed: 1, hazards: true }
    const oldHello: NetMessage = { t: 'hello', v: 1, player: { name: 'A', avatar: '🧙', glove: 'classic' } }
    expect(oldStart.t === 'start' && readArOnly(oldStart.arOnly)).toBe(false)
    expect(oldHello.t === 'hello' && readCaps(oldHello.caps)).toEqual([])
  })
})

describe('doodle-duel AR-only room: lobby', () => {
  it("player status: nothing to say when off or already on camera; touch players are told they'll switch", () => {
    expect(arOnlyPlayerStatus({ arOnly: false, input: 'touch', cameraFailed: false })).toEqual({ status: 'off', message: null })
    expect(arOnlyPlayerStatus({ arOnly: true, input: 'camera', cameraFailed: false })).toEqual({ status: 'camera', message: null })
    const sw = arOnlyPlayerStatus({ arOnly: true, input: 'touch', cameraFailed: false })
    expect(sw.status).toBe('switch-to-camera')
    expect(sw.message).toMatch(/camera/)
  })

  it('a camera that would not open: explained, and the way out (permission or ask the host)', () => {
    const r = arOnlyPlayerStatus({ arOnly: true, input: 'camera', cameraFailed: true })
    expect(r.status).toBe('camera-failed')
    expect(r.message).toMatch(/quyền camera/)
    expect(r.message).toMatch(/chủ phòng/)
  })

  it('host start check: off always ok; no hello yet ok; old build or camera refused blocks with a reason', () => {
    expect(arOnlyStartCheck({ arOnly: false, rivalName: 'Lan', rivalCaps: [], rivalCam: false })).toEqual({ ok: true, reason: null })
    expect(arOnlyStartCheck({ arOnly: true, rivalName: 'Lan', rivalCaps: null, rivalCam: null }).ok).toBe(true)
    expect(arOnlyStartCheck({ arOnly: true, rivalName: 'Lan', rivalCaps: ['ar-only'], rivalCam: true }).ok).toBe(true)
    const old = arOnlyStartCheck({ arOnly: true, rivalName: 'Lan', rivalCaps: [], rivalCam: null })
    expect(old.ok).toBe(false)
    expect(old.reason).toMatch(/Lan.*bản game cũ/)
    const noCam = arOnlyStartCheck({ arOnly: true, rivalName: 'Lan', rivalCaps: ['ar-only'], rivalCam: false })
    expect(noCam.ok).toBe(false)
    expect(noCam.reason).toMatch(/Lan không mở được camera/)
  })
})

describe('doodle-duel AR-only room: battle', () => {
  it('a notice only when the room is AR-only and the camera hand is not usable', () => {
    expect(arOnlyBattleNotice({ arOnly: false, cameraUsable: false })).toBeNull()
    expect(arOnlyBattleNotice({ arOnly: true, cameraUsable: true })).toBeNull()
    expect(arOnlyBattleNotice({ arOnly: true, cameraUsable: false })).toMatch(/không vẽ được/)
  })
})
