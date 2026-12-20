import {
  JOIN_TIMEOUT_MS,
  RoomSnapshot,
  SIGNAL_TIMEOUT_MS,
  checkRoomCode,
  cleanRoomInput,
  formatElapsed,
  inviteText,
  linkBadge,
  phaseInfo,
  phaseIsBusy,
  roomPhase,
  roomSteps,
} from '@/lib/games/doodle-duel/online-room-ui'

const snap = (p: Partial<RoomSnapshot> = {}): RoomSnapshot => ({
  role: 'host',
  status: 'waiting',
  signal: 'ready',
  peerSeen: false,
  hasRival: false,
  hadRival: false,
  rivalReady: false,
  meReady: false,
  versionMismatch: false,
  elapsedMs: 0,
  ...p,
})

describe('cleanRoomInput', () => {
  it('upper-cases and drops spaces / dashes / junk', () => {
    expect(cleanRoomInput(' ab-c d3 ')).toBe('ABCD3')
  })
  it('pulls the code out of a pasted invite link', () => {
    expect(cleanRoomInput('https://x.vn/tools/games/doodle-duel?room=k7mpq&net=local')).toBe('K7MPQ')
    expect(cleanRoomInput('Vào đấu! https://x.vn/a?b=1&room=ABCDE')).toBe('ABCDE')
  })
  it('caps the length', () => {
    expect(cleanRoomInput('ABCDEFGHJKMN')).toHaveLength(8)
  })
})

describe('checkRoomCode', () => {
  it('empty and short codes explain what is missing', () => {
    expect(checkRoomCode('').state).toBe('empty')
    const c = checkRoomCode('AB')
    expect(c.state).toBe('short')
    expect(c.message).toContain('3')
    expect(c.code).toBeNull()
  })
  it('accepts a valid code', () => {
    expect(checkRoomCode('abcde')).toMatchObject({ state: 'ok', code: 'ABCDE' })
  })
  it('fixes look-alike characters and says so', () => {
    const c = checkRoomCode('AB0DE')
    expect(c.state).toBe('ok')
    expect(c.code).not.toBe('AB0DE')
    expect(c.message).toContain(c.code as string)
  })
  it('accepts a whole invite link', () => {
    expect(checkRoomCode('http://x/doodle-duel?room=XYZ23').code).toBe('XYZ23')
  })
})

describe('roomPhase', () => {
  it('host: creating → waiting → connecting → connected → ready', () => {
    expect(roomPhase(snap({ signal: 'pending' }))).toBe('creating')
    expect(roomPhase(snap())).toBe('waiting')
    expect(roomPhase(snap({ status: 'connecting' }))).toBe('connecting')
    expect(roomPhase(snap({ status: 'open' }))).toBe('connecting') // channel up, no hello yet
    expect(roomPhase(snap({ status: 'open', hasRival: true, hadRival: true }))).toBe('connected')
    expect(roomPhase(snap({ status: 'relay', hasRival: true, hadRival: true, rivalReady: true }))).toBe('ready')
  })
  it('guest: searching until someone answers, then not-found after the timeout', () => {
    const g = { role: 'guest' as const, status: 'connecting' as const }
    expect(roomPhase(snap({ ...g, signal: 'pending' }))).toBe('searching')
    expect(roomPhase(snap({ ...g }))).toBe('searching')
    expect(roomPhase(snap({ ...g, elapsedMs: JOIN_TIMEOUT_MS }))).toBe('not-found')
    expect(roomPhase(snap({ ...g, peerSeen: true, elapsedMs: JOIN_TIMEOUT_MS * 2 }))).toBe('connecting')
  })
  it('guest readiness comes from my own ready flag, not the rival one', () => {
    const g = snap({ role: 'guest', status: 'open', hasRival: true, hadRival: true, peerSeen: true, rivalReady: true })
    expect(roomPhase(g)).toBe('connected')
    expect(roomPhase({ ...g, meReady: true })).toBe('ready')
  })
  it('a closed guest link before any rival means the room was full', () => {
    expect(roomPhase(snap({ role: 'guest', status: 'closed', peerSeen: true }))).toBe('full')
    expect(roomPhase(snap({ role: 'guest', status: 'closed', peerSeen: true, hadRival: true }))).toBe('left')
    expect(roomPhase(snap({ status: 'closed', hadRival: true }))).toBe('left')
  })
  it('server problems: failed or stuck signalling', () => {
    expect(roomPhase(snap({ signal: 'failed' }))).toBe('signal-error')
    expect(roomPhase(snap({ signal: 'pending', elapsedMs: SIGNAL_TIMEOUT_MS }))).toBe('signal-error')
    expect(roomPhase(snap({ signal: 'pending', elapsedMs: SIGNAL_TIMEOUT_MS - 1 }))).toBe('creating')
  })
  it('lost link and version mismatch', () => {
    expect(roomPhase(snap({ status: 'lost', hasRival: true }))).toBe('unstable')
    expect(roomPhase(snap({ status: 'open', hasRival: true, versionMismatch: true }))).toBe('version')
  })
})

describe('phaseInfo', () => {
  it('steps line up with the role', () => {
    expect(roomSteps('host')).toHaveLength(4)
    expect(roomSteps('guest')).toHaveLength(3)
    expect(phaseInfo('waiting', 'host').step).toBe(1)
    expect(phaseInfo('connected', 'host').step).toBe(3)
    expect(phaseInfo('connected', 'guest').step).toBe(2)
    expect(phaseInfo('ready', 'guest').complete).toBe(true)
  })
  it('every phase has Vietnamese text and a valid step', () => {
    const phases = ['creating', 'waiting', 'searching', 'not-found', 'connecting', 'connected', 'ready', 'unstable', 'full', 'left', 'signal-error', 'version'] as const
    for (const role of ['host', 'guest'] as const)
      for (const p of phases) {
        const i = phaseInfo(p, role, 'Lan')
        expect(i.title.length).toBeGreaterThan(3)
        expect(i.hint.length).toBeGreaterThan(3)
        expect(i.step).toBeGreaterThanOrEqual(0)
        expect(i.step).toBeLessThan(roomSteps(role).length)
      }
  })
  it('dead ends offer a retry that fits the role', () => {
    expect(phaseInfo('left', 'host').retry).toBe('reopen')
    expect(phaseInfo('left', 'guest').retry).toBe('rejoin')
    expect(phaseInfo('not-found', 'guest').retry).toBe('rejoin')
    expect(phaseInfo('signal-error', 'host').retry).toBe('reopen')
    expect(phaseInfo('waiting', 'host').retry).toBeNull()
    expect(phaseInfo('connected', 'host', 'Lan').hint).toContain('Lan')
  })
  it('busy phases', () => {
    expect(phaseIsBusy('searching')).toBe(true)
    expect(phaseIsBusy('ready')).toBe(false)
    expect(phaseIsBusy('waiting')).toBe(false)
  })
})

describe('small formatters', () => {
  it('formatElapsed', () => {
    expect(formatElapsed(0)).toBe('0:00')
    expect(formatElapsed(7400)).toBe('0:07')
    expect(formatElapsed(65000)).toBe('1:05')
    expect(formatElapsed(-5)).toBe('0:00')
  })
  it('linkBadge', () => {
    expect(linkBadge('waiting', null)).toBeNull()
    expect(linkBadge('open', 42)).toBe('Trực tiếp · 42ms')
    expect(linkBadge('relay', null)).toBe('Qua máy chủ')
  })
  it('inviteText carries the code', () => {
    expect(inviteText('ABCDE')).toContain('ABCDE')
  })
})
