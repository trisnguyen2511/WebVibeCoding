// Per-frame vertex updates (glove, cloth, banners, foam) without Mesh.update.
// Mesh.update rebuilds a VertexIterator and one accessor per vertex element on
// every call, writes vertex by vertex, and re-uploads the whole buffer: the top
// per-frame allocator of a match (your glove alone redid it every frame). This
// writes the changed float streams straight into the mesh's vertex buffer and
// uploads only the byte range they cover.
// Use after the mesh's first full update (that creates the buffer); build the
// mesh with dynamic vertices (MeshBuilder.build({ dynamic: true }) or
// mesh.clear(true, false) first) so the GPU buffer is meant to change.
// The mesh's bounding box is not touched: pad it once for moving geometry.

import * as pc from 'playcanvas'

interface Stream {
  /** In floats: start of vertex 0, step between vertices, components. */
  off: number
  step: number
  comps: number
  /** In bytes: where the stream starts and ends in the buffer. */
  b0: number
  b1: number
}

export class MeshStreams {
  private readonly vb: pc.VertexBuffer
  private readonly f32: Float32Array
  private readonly streams = new Map<string, Stream>()
  private lo = Infinity
  private hi = 0

  private constructor(vb: pc.VertexBuffer, buf: ArrayBuffer) {
    this.vb = vb
    this.f32 = new Float32Array(buf, 0, buf.byteLength >> 2)
    const n = vb.getNumVertices()
    for (const e of vb.format.elements) {
      if (e.dataType !== pc.TYPE_FLOAT32 || e.offset % 4 !== 0 || e.stride % 4 !== 0) continue
      const b0 = e.offset as number
      this.streams.set(e.name, { off: b0 / 4, step: e.stride / 4, comps: e.numComponents, b0, b1: b0 + (n - 1) * e.stride + e.size })
    }
  }

  /** Writer for `mesh`, or null when one of `semantics` is not a float stream of its buffer (then keep Mesh.update). */
  static for(mesh: pc.Mesh, semantics: readonly string[]): MeshStreams | null {
    const vb = mesh.vertexBuffer
    const buf = vb?.lock()
    if (!vb || !(buf instanceof ArrayBuffer)) return null
    const w = new MeshStreams(vb, buf)
    for (const s of semantics) if (!w.streams.has(s)) return null
    return w
  }

  /** Copy `count` vertices of `semantic` from a tightly packed array (as passed to setPositions / setNormals / setColors). */
  write(semantic: string, src: ArrayLike<number>, count: number) {
    const s = this.streams.get(semantic)
    if (!s) return
    const d = this.f32
    const c = s.comps
    const n = Math.min(count, Math.floor(src.length / c))
    let o = s.off
    let i = 0
    for (let v = 0; v < n; v++) {
      for (let k = 0; k < c; k++) d[o + k] = src[i + k]
      o += s.step
      i += c
    }
    if (s.b0 < this.lo) this.lo = s.b0
    if (s.b1 > this.hi) this.hi = s.b1
  }

  /** Send what was written since the last upload to the GPU. */
  upload() {
    if (this.hi <= this.lo) return
    const lo = this.lo - (this.lo % 4)
    const hi = Math.min(this.f32.byteLength, Math.ceil(this.hi / 4) * 4)
    this.vb.unlock(lo, hi - lo)
    this.lo = Infinity
    this.hi = 0
  }
}

/**
 * This frame's positions (and normals / colours) of a moving mesh: straight into its vertex
 * buffer when possible, else the old Mesh.update path. `slot.streams` caches the writer.
 */
export function writeMoving(slot: { streams?: MeshStreams | null }, mesh: pc.Mesh, pos: Float32Array, nrm: Float32Array | null, col: Float32Array | null = null) {
  if (slot.streams === undefined) {
    const sem: string[] = [pc.SEMANTIC_POSITION]
    if (nrm) sem.push(pc.SEMANTIC_NORMAL)
    if (col) sem.push(pc.SEMANTIC_COLOR)
    slot.streams = MeshStreams.for(mesh, sem)
  }
  const w = slot.streams
  const n = Math.floor(pos.length / 3)
  if (w) {
    w.write(pc.SEMANTIC_POSITION, pos, n)
    if (nrm) w.write(pc.SEMANTIC_NORMAL, nrm, n)
    if (col) w.write(pc.SEMANTIC_COLOR, col, n)
    w.upload()
    return
  }
  mesh.setPositions(pos)
  if (nrm) mesh.setNormals(nrm)
  if (col) mesh.setColors(col)
  mesh.update(pc.PRIMITIVE_TRIANGLES, false)
}
