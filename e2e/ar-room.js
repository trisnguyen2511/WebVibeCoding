// A pretend phone for e2e/ar.mjs: a cluttered room drawn by three.js, filmed by a moving camera, with the motion
// sensor readings that go with that movement. Everything is computed from one path, so picture and sensors agree.
import * as THREE from '/__fake/three.module.js'

const SHORT = 480
const LONG = 640
/** Held sideways: the camera picture turns with the screen, the sensors stay with the phone. */
const sideways = () => window.innerWidth > window.innerHeight
const LONG_FOV = 64
const SIDE = 7

export async function install(sheetUrl) {
  const canvas = document.createElement('canvas')
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(SHORT, LONG, false)
  const scene = new THREE.Scene()
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const clutter = (base) => {
    const c = document.createElement('canvas')
    c.width = c.height = 1024
    const g = c.getContext('2d')
    g.fillStyle = base
    g.fillRect(0, 0, 1024, 1024)
    for (let i = 0; i < 500; i++) {
      g.fillStyle = `hsl(${rnd() * 360} ${rnd() * 40}% ${20 + rnd() * 60}%)`
      const s = 6 + rnd() * 60
      g.save()
      g.translate(rnd() * 1024, rnd() * 1024)
      g.rotate(rnd() * 3)
      g.fillRect(0, 0, s, s * (0.3 + rnd()))
      g.restore()
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }
  const wall = (x, y, z, rx, ry, sx, sy, color) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), new THREE.MeshBasicMaterial({ map: clutter(color) }))
    m.position.set(x, y, z)
    m.rotation.set(rx, ry, 0)
    scene.add(m)
  }
  const h = SIDE / 2
  wall(0, 0, 0, -Math.PI / 2, 0, SIDE, SIDE, '#aa9988')
  wall(0, 2.8, 0, Math.PI / 2, 0, SIDE, SIDE, '#cccccc')
  wall(0, 1.4, -h, 0, 0, SIDE, 2.8, '#99aabb')
  wall(0, 1.4, h, 0, Math.PI, SIDE, 2.8, '#bbaa99')
  wall(-h, 1.4, 0, 0, Math.PI / 2, SIDE, 2.8, '#99bb99')
  wall(h, 1.4, 0, 0, -Math.PI / 2, SIDE, 2.8, '#bbbb88')
  /** `null`: a room without the sheet. */
  if (sheetUrl) {
    const sheet = await new THREE.TextureLoader().loadAsync(sheetUrl)
    sheet.colorSpace = THREE.SRGBColorSpace
    sheet.anisotropy = 8
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.297), new THREE.MeshBasicMaterial({ map: sheet }))
    paper.rotation.x = -Math.PI / 2
    paper.position.y = 0.004
    scene.add(paper)
  }

  const focal = LONG / 2 / Math.tan((LONG_FOV * Math.PI) / 360)
  const camera = new THREE.PerspectiveCamera(LONG_FOV, SHORT / LONG, 0.02, 50)
  const hold = () => {
    const [w, h] = sideways() ? [LONG, SHORT] : [SHORT, LONG]
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.fov = (Math.atan(h / 2 / focal) * 360) / Math.PI
    camera.updateProjectionMatrix()
  }
  window.addEventListener('resize', hold)
  const t0 = performance.now()
  const now = () => (performance.now() - t0) / 1000

  // Path: glide from wherever the camera is to the next spot, gently.
  let leg = { from: { eye: [-0.25, 0.75, 0.55], at: [0, 0, 0] }, to: { eye: [-0.25, 0.75, 0.55], at: [0, 0, 0] }, start: 0, seconds: 1 }
  const spot = (t) => {
    const u = Math.min(1, Math.max(0, (t - leg.start) / leg.seconds))
    const k = u * u * u * (u * (u * 6 - 15) + 10)
    const lerp = (a, b) => a.map((v, i) => v + (b[i] - v) * k)
    // __still: the phone lies on something; otherwise a hand holds it.
    const sway = window.__still ? [0, 0, 0] : [0.008 * Math.sin(t * 1.3), 0.006 * Math.sin(t * 1.9 + 1), 0.008 * Math.cos(t * 1.1)]
    return { eye: lerp(leg.from.eye, leg.to.eye).map((v, i) => v + sway[i]), at: lerp(leg.from.at, leg.to.at) }
  }
  window.__go = (eye, at, seconds) => {
    const here = spot(now())
    leg = { from: here, to: { eye, at }, start: now(), seconds }
    return new Promise((done) => setTimeout(done, seconds * 1000))
  }
  const look = (t) => {
    const p = spot(t)
    camera.position.set(...p.eye)
    camera.lookAt(...p.at)
    return { p: camera.position.clone(), q: camera.quaternion.clone() }
  }
  const draw = () => {
    const { p, q } = look(now())
    // For whoever wants to compare the game's idea of the camera with the truth.
    window.__truth = { p: p.toArray(), q: q.toArray(), t: now() }
    renderer.autoClear = true
    renderer.render(scene, camera)
    if (window.__grain) {
      grain.t.offset.set(Math.random(), Math.random())
      renderer.autoClear = false
      renderer.render(grain.film, grain.eye)
    }
  }
  // Cameras are never quite sure: a little grain, different in every picture (off unless asked for).
  const grain = (() => {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const g = c.getContext('2d')
    const d = g.createImageData(256, 256)
    for (let i = 0; i < d.data.length; i += 4) {
      d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255
      d.data[i + 3] = 255 * (window.__grain ?? 0)
    }
    g.putImageData(d, 0, 0)
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(SHORT / 256, LONG / 256)
    t.magFilter = THREE.NearestFilter
    const film = new THREE.Scene()
    film.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false })))
    return { film, t, eye: new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1) }
  })()
  setInterval(draw, 66)
  draw()
  let rate = 30
  // Every time anew, as a phone does: the engine stops the one it had when a game is left.
  const film = () => {
    const stream = canvas.captureStream(15)
    // The switch to 60 pictures a second only shows on cameras that can.
    const track = stream.getVideoTracks()[0]
    /** As when a phone call takes the camera away. */
    window.__cut = () => track.stop()
    track.getCapabilities = () => ({ frameRate: { min: 1, max: 60 } })
    track.getSettings = () => ({ width: sideways() ? LONG : SHORT, height: sideways() ? SHORT : LONG, frameRate: rate })
    track.applyConstraints = async (c) => { window.__filmed = c; rate = c.frameRate.ideal }
    return stream
  }
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: async () => film(),
      enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'fake', groupId: 'g', label: 'camera2 0, facing back' }],
      getSupportedConstraints: () => ({ facingMode: true, width: true, height: true }),
      addEventListener() {},
      removeEventListener() {},
    },
  })
  window.__asked = 0
  for (const E of [DeviceMotionEvent, DeviceOrientationEvent]) E.requestPermission = async () => { window.__asked++; return 'granted' }

  const DEG = 180 / Math.PI
  const upright = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2).invert()
  // Turned to the left: the top of the phone points to the left of the picture.
  const quarter = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2)
  const phone = (t) => {
    const at = look(t)
    if (sideways()) at.q.multiply(quarter)
    return at
  }
  setInterval(() => {
    const t = now()
    const d = 0.02
    const a = phone(t - d)
    const b = phone(t)
    const c = phone(t + d)
    const back = b.q.clone().invert()
    const acc = a.p.clone().add(c.p).addScaledVector(b.p, -2).divideScalar(d * d)
    const own = acc.clone().applyQuaternion(back)
    const felt = acc.add(new THREE.Vector3(0, 9.81, 0)).applyQuaternion(back)
    const turn = a.q.clone().invert().multiply(c.q)
    if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w)
    const k = (2 / (2 * d)) * DEG
    window.dispatchEvent(new DeviceMotionEvent('devicemotion', {
      acceleration: { x: own.x, y: own.y, z: own.z },
      accelerationIncludingGravity: { x: felt.x, y: felt.y, z: felt.z },
      rotationRate: { alpha: turn.x * k, beta: turn.y * k, gamma: turn.z * k },
      interval: 16,
    }))
    const e = new THREE.Euler().setFromQuaternion(b.q.clone().multiply(upright), 'YXZ')
    window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: (e.y * DEG + 360) % 360, beta: e.x * DEG, gamma: -e.z * DEG }))
  }, 16)
}
