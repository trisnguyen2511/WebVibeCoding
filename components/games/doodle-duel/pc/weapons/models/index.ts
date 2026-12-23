// Every weapon's model, by weapon id (see ./common.ts for what a spec holds).

import { ATTACK } from './attack'
import type { ModelTable } from './common'
import { CREATURES } from './creatures'
import { FOOD } from './food'
import { FUSION } from './fusion'
import { HEROES } from './heroes'
import { SHIELDS } from './shields'

export const MODEL_BUILDERS: ModelTable = { ...ATTACK, ...SHIELDS, ...FOOD, ...CREATURES, ...HEROES, ...FUSION }

export type { ModelSpec, ModelTable, Motion, ItemFxCtx, RigSpec, BonePose } from './common'
