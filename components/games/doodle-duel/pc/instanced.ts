// Hardware-instanced copies of one mesh (one draw call for all of them),
// placed from world-space TRS every frame. Used by the glove (finger
// segments, joints), stand-in trails and anything else drawn many times.

import * as pc from 'playcanvas'

export class Instanced {
  readonly entity: pc.Entity
  readonly mi: pc.MeshInstance
  private vb: pc.VertexBuffer
  private data: Float32Array
  private m = new pc.Mat4()
  private n = 0
  readonly max: number

  constructor(device: pc.GraphicsDevice, parent: pc.Entity, mesh: pc.Mesh, material: pc.Material, max: number, opts: { mask?: number; castShadows?: boolean; name?: string } = {}) {
    this.max = max
    this.entity = new pc.Entity(opts.name ?? 'instanced')
    parent.addChild(this.entity)
    this.data = new Float32Array(max * 16)
    this.vb = new pc.VertexBuffer(device, pc.VertexFormat.getDefaultInstancingFormat(device), max, { usage: pc.BUFFER_DYNAMIC, data: this.data })
    const mi = new pc.MeshInstance(mesh, material)
    mi.setInstancing(this.vb)
    mi.instancingCount = 0
    mi.cull = false
    this.entity.addComponent('render', { meshInstances: [mi], castShadows: !!opts.castShadows, receiveShadows: false })
    const placed = this.entity.render?.meshInstances[0] ?? mi
    if (opts.mask !== undefined) placed.mask = opts.mask
    this.mi = placed
  }

  begin() {
    this.n = 0
  }

  /** Add one instance; returns false when full. */
  add(pos: pc.Vec3, rot: pc.Quat, scale: pc.Vec3): boolean {
    if (this.n >= this.max) return false
    this.m.setTRS(pos, rot, scale)
    this.data.set(this.m.data, this.n * 16)
    this.n++
    return true
  }

  end() {
    this.mi.instancingCount = this.n
    if (this.n > 0) this.vb.setData(this.data)
    this.entity.enabled = this.n > 0
  }

  get count() {
    return this.n
  }

  destroy() {
    this.entity.destroy()
    this.vb.destroy()
  }
}
