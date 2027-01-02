// Domino Quanh Phòng — the puzzles: ring every bell with as few pieces as possible.
import type { Kind, Wall } from './domino'

type Point = readonly [number, number]
export interface Level {
  id: string
  name: string
  text: string
  /** Where the first domino stands and which way it looks. */
  start: readonly [number, number, number]
  things: readonly { kind: Exclude<Kind, 'quan'>; x: number; z: number }[]
  walls: readonly Wall[]
  /** Pieces there are, and how many may be used for three and for two stars. */
  stock: number
  par: readonly [number, number]
  /** One way of doing it: strokes of the finger. */
  way: readonly (readonly Point[])[]
}
const EAST = Math.PI / 2
const wall = (x0: number, z0: number, x1: number, z1: number): Wall => ({ x0, z0, x1, z1 })
const pond = (x0: number, z0: number, x1: number, z1: number): Wall => ({ x0, z0, x1, z1, low: true })
const bell = (x: number, z: number) => ({ kind: 'chuong' as const, x, z })
const vase = (x: number, z: number) => ({ kind: 'binh' as const, x, z })
const ball = (x: number, z: number) => ({ kind: 'bong' as const, x, z })

export const LEVELS: readonly Level[] = [
  { id: 'd1', name: 'Chiếc chuông đầu tiên', text: 'Vuốt từ quân trắng tới cái chuông rồi bấm Đẩy', start: [-3, 0, EAST], things: [bell(3, 0)], walls: [], stock: 30, par: [12, 16], way: [[[-3, 0], [2.6, 0]]] },
  { id: 'd2', name: 'Vòng qua tường', text: 'Domino không đi xuyên tường được. Vẽ một đường cong', start: [-3, 0, EAST], things: [bell(3, 0)], walls: [wall(-0.3, -1.6, 0.3, 4)], stock: 40, par: [15, 20], way: [[[-3, 0], [-1.5, -1.4], [0, -2.4], [1.5, -1.6], [2.8, -0.2]]] },
  { id: 'd3', name: 'Một chia hai', text: 'Vuốt từ giữa hàng ra ngoài để rẽ nhánh, rung cả hai chuông', start: [-3.5, 0, EAST], things: [bell(3, -2.4), bell(3, 2.4)], walls: [], stock: 50, par: [23, 29], way: [[[-3.5, 0], [-1, 0], [1, 1.2], [2.8, 2.2]], [[-1, -0.3], [1, -1.2], [2.8, -2.2]]] },
  { id: 'd4', name: 'Cẩn thận bình hoa', text: 'Rung chuông mà không làm đổ bình hoa nào', start: [-4, 0, EAST], things: [vase(-1, 0), vase(1, -1.8), vase(1, 1.8), bell(4, 0)], walls: [], stock: 50, par: [17, 22], way: [[[-4, 0], [-2.6, 0.6], [-1, 1.3], [0.4, 0.6], [2, 0], [3.6, 0]]] },
  { id: 'd5', name: 'Qua vũng nước', text: 'Không đặt domino lên nước được, nhưng quả bóng thì lăn qua', start: [-4, 0, EAST], things: [ball(-0.9, 0), bell(4, 0)], walls: [pond(-0.4, -4, 1.9, 4)], stock: 30, par: [9, 13], way: [[[-4, 0], [-1.4, 0]], [[2.4, 0], [3.6, 0]]] },
  { id: 'd6', name: 'Chữ S', text: 'Luồn qua hai bức tường', start: [-4, -2, EAST], things: [bell(4, 2)], walls: [wall(-1.6, -4, -1.1, 1), wall(1.1, -1, 1.6, 4)], stock: 60, par: [27, 35], way: [[[-4, -2], [-2.8, -0.6], [-2.2, 1], [-1.2, 1.8], [-0.2, 1], [0.2, -0.8], [1.2, -1.9], [2.4, -1], [3, 0.6], [3.8, 1.7]]] },
  { id: 'd7', name: 'Ba tiếng chuông', text: 'Một cú đẩy, ba chiếc chuông', start: [-4, 0, EAST], things: [bell(0, -3), bell(4, 0), bell(0, 3)], walls: [], stock: 60, par: [28, 36], way: [[[-4, 0], [3.6, 0]], [[-2, -0.3], [-1.2, -1.4], [-0.2, -2.7]], [[-1.5, 0.3], [-0.9, 1.4], [-0.1, 2.7]]] },
  { id: 'd8', name: 'Vườn bình hoa', text: 'Bình hoa khắp nơi. Đi vòng ngoài thì xa, đi giữa thì dễ vỡ', start: [-4, 3, EAST], things: [vase(-2.4, 1.2), vase(-0.6, 2.8), vase(-0.4, -0.2), vase(1.6, 1), vase(1.4, -2.2), vase(3.4, -0.6), bell(4, -3)], walls: [], stock: 60, par: [21, 28], way: [[[-4, 3], [-2.4, 2.8], [-1, 1.2], [0.6, 0.6], [1.5, -0.6], [2.4, -1.4], [3.6, -2.7]]] },
  { id: 'd9', name: 'Hai bờ', text: 'Bên kia nước có hai chuông. Bóng chỉ có một', start: [-4.5, 0, EAST], things: [ball(-1.6, 0), bell(4.5, -2.4), bell(4.5, 2.4)], walls: [pond(-1.1, -4, 1.1, 4)], stock: 50, par: [19, 25], way: [[[-4.5, 0], [-2.1, 0]], [[1.6, 0], [2.6, 0.5], [4.2, 2.2]], [[2.1, -0.3], [3, -1.1], [4.2, -2.2]]] },
  { id: 'd10', name: 'Cỗ máy', text: 'Tường, nước, bóng, bình hoa và ba chiếc chuông', start: [-5, -3, EAST], things: [vase(-2.1, 0.3), ball(-0.6, 1.8), bell(-1, -3), vase(4.6, 0), bell(5, 3.2), bell(4.6, -3)], walls: [wall(-3, -1.8, 0.4, -1.3), pond(-0.1, -1.2, 1.7, 4)], stock: 80, par: [37, 46], way: [[[-5, -3], [-1.5, -3]], [[-4, -2.7], [-4, -1], [-3.9, 0.4], [-3.3, 1.5], [-2.4, 1.8], [-1.1, 1.8]], [[2.2, 1.8], [3.4, 2], [4.6, 3]], [[3.2, 1.5], [3.5, 0.4], [3.5, -1], [4.4, -2.7]]] },
  { id: 'd11', name: 'Hai con sông', text: 'Hai vũng nước, hai quả bóng. Giữa hai bờ vẫn phải xếp cho bóng thứ hai chạy', start: [-5.5, 0, EAST], things: [ball(-3.1, 0), ball(1.3, 0), bell(5.5, 1.8)], walls: [pond(-2.6, -4, -0.9, 4), pond(1.8, -4, 3.3, 4)], stock: 32, par: [12, 16], way: [[[-5.5, 0], [-3.6, 0]], [[-0.4, 0], [0.8, 0]], [[3.8, 0], [4.5, 0.5], [5.2, 1.5]]] },
  { id: 'd12', name: 'Cành cây', text: 'Một thân, bốn cành, bốn chiếc chuông. Cành ngắn thì đỡ tốn quân', start: [-5, 0, EAST], things: [bell(-1.4, -2.6), bell(0.4, 2.6), bell(2.6, -2.6), bell(5, 1.2)], walls: [], stock: 70, par: [38, 48], way: [[[-5, 0], [3, 0], [4.7, 1]], [[-3.4, -0.3], [-2.6, -1.2], [-1.6, -2.3]], [[-1.6, 0.3], [-0.8, 1.2], [0.2, 2.3]], [[0.6, -0.3], [1.4, -1.2], [2.4, -2.3]]] },
  { id: 'd13', name: 'Ốc sên', text: 'Chuông nằm giữa vỏ ốc, chỉ có một lối vào', start: [-4, -3.4, EAST], things: [bell(0, 0)], walls: [wall(-2.2, -2.2, 2.2, -1.7), wall(-2.2, -1.7, -1.7, 3.2), wall(1.7, -1.7, 2.2, 1), wall(-1.7, 2.7, 1.4, 3.2)], stock: 65, par: [32, 41], way: [[[-4, -3.4], [2, -3.4], [3.3, -2.4], [3.5, 0.6], [2.6, 2], [1, 1.9], [0.2, 0.5]]] },
  { id: 'd14', name: 'Người gác cổng', text: 'Khe cửa nào cũng có bình hoa đứng canh. Lách thật sát', start: [-5, 1.5, EAST], things: [vase(-2.2, 0.3), vase(-0.7, -2.2), vase(1.3, 1.9), vase(3.4, 0.2), bell(5, 2.6)], walls: [wall(-1.7, 0.2, -1.2, 4), wall(-1.7, -4, -1.2, -2), wall(2, -4, 2.5, -0.4), wall(2, 1.9, 2.5, 4)], stock: 55, par: [25, 32], way: [[[-5, 1.5], [-3.9, 0.9], [-3, -0.6], [-1.5, -1], [0.2, -0.2], [1.4, 0.7], [2.4, 1.1], [3.6, 1.6], [4.7, 2.4]]] },
  { id: 'd15', name: 'Đại nhạc hội', text: 'Năm chiếc chuông, hai quả bóng, một cú đẩy', start: [-5.5, 0, EAST], things: [bell(-3, -3), bell(-3, 3), ball(0, 1.6), ball(0, -1.6), vase(-0.2, 0), bell(5.2, -2.8), bell(5.2, 2.8), bell(5.4, 0)], walls: [pond(0.5, -4, 2.3, 4)], stock: 85, par: [45, 56], way: [[[-5.5, 0], [-3, 0], [-1.8, 1], [-0.5, 1.6]], [[-3.6, -0.3], [-2.8, -1], [-1.6, -1.6], [-0.5, -1.6]], [[-4.6, 0.3], [-4, 1.4], [-3.2, 2.7]], [[-4.6, -0.3], [-4, -1.4], [-3.2, -2.7]], [[2.8, 1.6], [3.8, 1.8], [5, 2.6]], [[2.8, -1.6], [3.8, -1.8], [5, -2.6]], [[3.4, 1.4], [4, 0.6], [5, 0.1]]] },
]
export const PER_LEVEL = 3
