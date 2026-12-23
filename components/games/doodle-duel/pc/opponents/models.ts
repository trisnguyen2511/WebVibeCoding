// Look → model builders, and the per-scene cache: every model's mesh + skin is
// baked once, the first time a look appears, then shared by every opponent
// (and seat) using it. Freed with the layer.

import type * as pc from 'playcanvas'
import { pinMesh } from '../geo'
import type { ModelId } from './cast'
import type { CharModel } from './rig'
import { buildOrinMesh } from './orin'
import { buildSloth } from './sloth'
import { buildRobot } from './robot'
import { buildOgre } from './ogre'
import { buildLich } from './lich'
import { buildDummy } from './dummy'
import { buildSnowman } from './snowman'
import { buildLandlady } from './landlady'
import { buildProctor } from './proctor'
import { buildDragon } from './dragon'
import { buildAlchemist } from './alchemist'
import { buildSnowQueen } from './snowqueen'
import { buildTaoQuan } from './taoquan'
import { buildChiHang } from './chihang'

/** A Record, so a new ModelId fails to compile until it has a builder. */
export const MODEL_BUILDERS: Record<ModelId, (device: pc.GraphicsDevice) => CharModel> = {
  orin: buildOrinMesh,
  sloth: buildSloth,
  robot: buildRobot,
  ogre: buildOgre,
  lich: buildLich,
  dummy: buildDummy,
  snowman: buildSnowman,
  landlady: buildLandlady,
  proctor: buildProctor,
  dragon: buildDragon,
  alchemist: buildAlchemist,
  snowqueen: buildSnowQueen,
  taoquan: buildTaoQuan,
  chihang: buildChiHang,
}

export class ModelCache {
  private models = new Map<ModelId, CharModel>()
  constructor(
    private device: pc.GraphicsDevice,
    private stats: { tris: number }
  ) {}

  get(id: ModelId): CharModel {
    let m = this.models.get(id)
    if (!m) {
      m = MODEL_BUILDERS[id](this.device)
      pinMesh(m.mesh)
      this.stats.tris += m.tris
      this.models.set(id, m)
    }
    return m
  }

  destroy() {
    this.models.forEach((m) => m.mesh.destroy())
    this.models.clear()
  }
}
