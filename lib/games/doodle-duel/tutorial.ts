// Hướng dẫn chơi: a guided practice match against the dummy. Pure: the battle
// screen feeds engine events in and asks which step it is on; it also does the
// side effects a step needs (deal the right card, make the dummy throw).

import type { GameEvent } from './engine'

export type TutorialStepId = 'draw' | 'throw' | 'shield' | 'eat' | 'done'

export interface TutorialStep {
  id: TutorialStepId
  emoji: string
  title: string
  /** Touch / mouse wording. */
  touch: string
  /** Real-hand (camera) wording. */
  hand: string
  /** The card this step needs in hand. */
  weaponId: string | null
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'draw',
    emoji: '✍️',
    title: 'Vẽ bùa',
    touch: 'Vẽ hình tròn ⭕ lên màn hình (giống lá Quả Cầu Lửa) để triệu hồi nó.',
    hand: 'Chỉ 1 ngón trỏ ☝️ rồi vẽ hình tròn ⭕ trong không khí, nắm tay ✊ để kết thúc.',
    weaponId: 'fireball',
  },
  {
    id: 'throw',
    emoji: '🔥',
    title: 'Ném!',
    touch: 'Chạm vào quả cầu lửa rồi kéo vút lên về phía bù nhìn và thả tay.',
    hand: 'Vung mạnh bàn tay về phía bù nhìn — quả cầu bay đi ở lúc vung nhanh nhất.',
    weaponId: null,
  },
  {
    id: 'shield',
    emoji: '🛡️',
    title: 'Đỡ đòn',
    touch: 'Bù nhìn sắp ném trả! Vẽ tam giác 🔺 (Khiên Sao), rồi kéo khiên chắn đường bay.',
    hand: 'Bù nhìn sắp ném trả! Vẽ tam giác 🔺 (Khiên Sao), rồi giơ tay chắn đường bay.',
    weaponId: 'star-shield',
  },
  {
    id: 'eat',
    emoji: '🥖',
    title: 'Hồi máu',
    touch: 'Bạn hơi xước rồi. Vẽ một nét sổ dọc | (Bánh Mì), rồi kéo xuống dưới màn hình để ăn.',
    hand: 'Bạn hơi xước rồi. Vẽ một nét sổ dọc | (Bánh Mì), rồi đưa tay xuống sát mép dưới như đưa lên miệng.',
    weaponId: 'banh-mi',
  },
  {
    id: 'done',
    emoji: '🎉',
    title: 'Xong rồi!',
    touch: 'Bạn đã biết vẽ, ném, đỡ và ăn. Mỗi món đồ dùng một kiểu — đọc dòng gợi ý khi cầm món mới nhé!',
    hand: 'Bạn đã biết vẽ, ném, đỡ và ăn. Mỗi món đồ dùng một kiểu — đọc dòng gợi ý khi cầm món mới nhé!',
    weaponId: null,
  },
]

export const TUTORIAL_STEP_BY_ID = Object.fromEntries(TUTORIAL_STEPS.map((s) => [s.id, s])) as Record<TutorialStepId, TutorialStep>

/** Steps that count towards "Bước n/N" (not the closing screen). */
export const TUTORIAL_COUNT = TUTORIAL_STEPS.length - 1

export function stepIndex(id: TutorialStepId): number {
  return TUTORIAL_STEPS.findIndex((s) => s.id === id)
}

/** Health the player is set to when the eat step starts, so eating shows. */
export const TUTORIAL_HURT_HP = 70

/** How long after the shield step starts (or after a miss) the dummy throws. */
export const DUMMY_THROW_DELAY_MS = 3200

/**
 * Feed one batch of engine events; returns the step to be on afterwards.
 * `me` / `dummy` are the fighter ids.
 */
export function advanceTutorial(step: TutorialStepId, events: GameEvent[], me: string, dummy: string): TutorialStepId {
  let cur = step
  for (const e of events) {
    if (cur === 'draw' && e.type === 'cast' && e.fighterId === me && e.weaponId === 'fireball') cur = 'throw'
    else if (cur === 'throw' && e.type === 'hit' && e.ownerId === me && e.targetId === dummy) cur = 'shield'
    // Missed, or let it fade: draw another one.
    else if (cur === 'throw' && ((e.type === 'miss' && e.ownerId === me) || (e.type === 'held-expired' && e.fighterId === me))) cur = 'draw'
    else if (cur === 'shield' && (e.type === 'blocked' || e.type === 'reflected') && e.targetId === me) cur = 'eat'
    else if (cur === 'eat' && e.type === 'heal' && e.fighterId === me && e.amount > 0) cur = 'done'
  }
  return cur
}

export const TUTORIAL_DONE_KEY = 'doodle-duel-tutorial-done'
