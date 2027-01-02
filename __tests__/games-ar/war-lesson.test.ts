/** @jest-environment node */
import { LESSONS, teach } from '@/lib/games/ar/war-lesson'
import { War, type Snap } from '@/lib/games/ar/war-room'

const none = new Set<string>()
function fresh(): Snap {
  const w = new War({ length: 1.35, level: 'de', map: 'dong', mode: 'thanh', budget: 1200 })
  w.close()
  return { ...w.snap, stage: 'play' }
}

it('bài đầu tiên là thợ mỏ; mua rồi thì sang bài mua lính', () => {
  const s = fresh()
  expect(teach(s, 0, none, none).next).toMatchObject({ id: 'mo', glow: 'mo' })
  s.camps[0].queue = ['mo']
  expect(teach(s, 0, none, none)).toMatchObject({ fresh: ['mo'], next: { id: 'linh' } })
})

it('chỉ nhắc khi làm được: chưa có lính thì chưa dạy kéo, địch chưa tới thì chưa dạy bắn', () => {
  const s = fresh()
  const learned = new Set(['mo', 'linh'])
  expect(teach(s, 0, none, learned).next).toBeNull()
  s.units = [{ id: 1, side: 0, kind: 'kiem', age: 0, x: -8, z: 0, hp: 1, boss: false, doing: 'walk' }]
  expect(teach(s, 0, none, learned).next?.id).toBe('move')
  expect(teach(s, 0, new Set(['move']), learned).fresh).toEqual(['move'])
  s.units.push({ id: 2, side: 1, kind: 'kiem', age: 0, x: -5, z: 0, hp: 1, boss: false, doing: 'walk' })
  expect(teach(s, 0, none, new Set([...Array.from(learned), 'move'])).next?.id).toBe('fire')
})

it('học hết hoặc chưa vào trận thì không nói gì', () => {
  const s = fresh()
  expect(teach(s, 0, none, new Set(LESSONS.map((l) => l.id)))).toEqual({ fresh: [], next: null })
  expect(teach({ ...s, stage: 'count' }, 0, none, none).next).toBeNull()
})
