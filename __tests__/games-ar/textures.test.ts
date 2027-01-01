import { blockSkins } from '@/components/games/ar/textures'
import { BLOCKS } from '@/lib/games/ar/world'

beforeAll(() => { HTMLCanvasElement.prototype.getContext = () => null })

test('every block has its pictures', () => {
  expect(blockSkins()).toHaveLength(BLOCKS.length)
})
