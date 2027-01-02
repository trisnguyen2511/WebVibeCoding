import { roadText } from '@/components/games/ar/net-road'
import type { NetLook } from '@/lib/games/room-net'

const look = (o: Partial<NetLook>): NetLook => ({ host: true, choice: 'tu', up: true, lines: [], ...o })
const line = (road: 'socket' | 'direct', lost = false, ms: number | null = 12) => ({ road, lost, ms })

it('nói đúng hai máy đang nối kiểu gì', () => {
  expect(roadText(look({})).text).toMatch('chờ bạn vào')
  expect(roadText(look({ lines: [line('direct')] })).text).toBe('Đang nối thẳng hai máy, 12 ms')
  expect(roadText(look({ lines: [line('socket', false, null)] })).text).toBe('Đang đi qua Internet')
  expect(roadText(look({ lines: [line('socket', true)] })).good).toBe(false)
  // The server is gone, but nobody needs it.
  expect(roadText(look({ up: false, lines: [line('direct')] })).good).toBe(true)
  expect(roadText(look({ up: false })).good).toBe(false)
})

it('chọn Cùng Wi-Fi mà chưa nối thẳng được thì chỉ cách sửa', () => {
  expect(roadText(look({ choice: 'wifi', lines: [line('socket')] })).tip).toMatch('chung một Wi-Fi')
  expect(roadText(look({ choice: 'tu', lines: [line('socket')] })).tip).toBeUndefined()
})
