// Cheap readability tricks for the duel lane (no post-processing passes):
// a silhouette edge patched into existing materials, and one shared soft-dot
// texture for contact shadows, ground dots and projectile glows.

import * as THREE from 'three'

export interface RimUniforms {
  uRim: { value: THREE.Vector3 }
  uRimK: { value: number }
}

export function makeRimUniforms(rim: [number, number, number], strength: number): RimUniforms {
  return { uRim: { value: new THREE.Vector3(...rim) }, uRimK: { value: strength } }
}

/**
 * Mix an edge colour into a lit material where the surface turns away from
 * the camera (fresnel). Done at the very end of the shader in output colour
 * space, so a dark colour reads as an ink outline on bright arenas and a
 * bright one as a rim light on dark arenas. Zero extra draw calls.
 */
function patchMaterial(m: THREE.Material, u: RimUniforms) {
  if (!(m instanceof THREE.MeshStandardMaterial) || m.userData.ddSilhouette) return
  m.userData.ddSilhouette = true
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = u.uRim
    shader.uniforms.uRimK = u.uRimK
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 uRim;\nuniform float uRimK;\nvoid main() {')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float ddRim = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uRim, uRimK * smoothstep(0.32, 0.9, ddRim));`
      )
  }
  m.customProgramCacheKey = () => 'dd-silhouette'
  m.needsUpdate = true
}

/** Patch every lit material currently under `root`. */
export function applySilhouette(root: THREE.Object3D, u: RimUniforms) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    for (const m of mats) patchMaterial(m, u)
  })
}

let dot: THREE.CanvasTexture | null = null

/** A white radial falloff (opaque centre → transparent edge), shared by everyone. */
export function softDotTexture(): THREE.CanvasTexture {
  if (dot) return dot
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.5, 'rgba(255,255,255,0.78)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  }
  dot = new THREE.CanvasTexture(c)
  return dot
}

/**
 * Frees the shared textures' GPU copies when a scene unmounts. Each renderer that used a
 * module-level texture registers a dispose listener on it, so without this every finished
 * match's renderer (and its canvas + WebGL context) stays reachable. The texture itself
 * stays cached and is simply re-uploaded by the next scene.
 */
export function releaseSharedTextures() {
  dot?.dispose()
}
