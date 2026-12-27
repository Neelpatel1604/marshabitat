import * as THREE from 'three'
import { CATALOG, type Kind } from '../plan/catalog'
import { modelFile } from '../plan/models/files'
import { readModel } from '../plan/models/library'
import { look, picturesReady } from '../plan/models/surfaces'

const RAD = Math.PI / 180, FOV = 28, SHADOW = 1024
/** Models have soil that reaches deep into the ground, for slopes. Everything below this height is left out. */
const GROUND = -0.15
/** Radians a second when it turns by itself. */
const TURN = 0.35

/** A dusty sky over red ground, for metal and glass to reflect. Simpler than the map’s. */
function surroundings(gl: THREE.WebGLRenderer) {
  const g = new THREE.SphereGeometry(10, 32, 24), s = new THREE.Scene()
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vD;
      void main() {
        vec3 d = normalize(vD);
        float sun = max(dot(d, normalize(vec3(0.6, 0.6, 0.55))), 0.0);
        vec3 sky = mix(vec3(1.02, 0.70, 0.44), vec3(0.42, 0.29, 0.20), smoothstep(0.0, 0.75, d.y)) + vec3(0.95, 0.80, 0.62) * (pow(sun, 6.0) * 0.55 + pow(sun, 60.0) * 1.2);
        gl_FragColor = vec4(mix(vec3(0.72, 0.38, 0.24), sky, smoothstep(-0.03, 0.05, d.y)), 1.0);
      }`,
  })
  s.add(new THREE.Mesh(g, m))
  const gen = new THREE.PMREMGenerator(gl), t = gen.fromScene(s, 0.01)
  gen.dispose(); g.dispose(); m.dispose()
  return t
}

/** One object on its own small canvas. Everything here belongs to this view, so that closing it leaves nothing behind and the map is not touched. */
export class ModelView {
  readonly canvas = document.createElement('canvas')
  private gl: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 1000)
  private table = new THREE.Group()
  private sun = new THREE.DirectionalLight(0xfff0dc, 6.1)
  private trash: { dispose(): void }[] = []
  private watch: ResizeObserver
  private wide = 1
  private tall = 1
  private yaw = -0.6
  private pitch = 0.3
  private auto = !matchMedia('(prefers-reduced-motion: reduce)').matches
  private frame = 0
  private last = 0
  private ready = false
  private gone = false
  private grab: { id: number; x: number; y: number } | null = null

  constructor(private host: HTMLElement, kind: Kind, private onReady: () => void, private onFail: () => void) {
    this.gl = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true })
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = THREE.PCFShadowMap
    // Its steel side first, not the black heat shield.
    if (kind === 'starship') this.yaw += Math.PI
    host.append(this.canvas)
    const env = surroundings(this.gl)
    this.trash.push(env)
    this.scene.environment = env.texture
    this.scene.environmentIntensity = 0.62
    this.scene.add(this.table, this.sun, this.sun.target)
    this.canvas.addEventListener('webglcontextlost', this.lost)
    host.addEventListener('pointerdown', this.down)
    host.addEventListener('pointermove', this.move)
    host.addEventListener('pointerup', this.up)
    host.addEventListener('pointercancel', this.up)
    host.addEventListener('keydown', this.key)
    this.watch = new ResizeObserver(() => this.draw())
    this.watch.observe(host)
    this.load(kind).catch((e: Error) => { if (!this.gone) { console.warn(e); this.onFail() } })
  }

  private async load(kind: Kind) {
    // The middle version is sharp enough at this size. The map uses the same file, so the browser often has it already.
    const poses = [...(await readModel(modelFile(kind, 1), `${kind}/preview`)).values()]
    // The lift is a model of its own, because it moves.
    if (kind === 'starship') poses[0] = [...poses[0], ...[...(await readModel(modelFile('lift', 1), 'lift/preview')).values()][0]]
    for (const pieces of poses) for (const p of pieces) this.trash.push(p.geometry)
    while (!picturesReady() && !this.gone) await new Promise((r) => setTimeout(r, 60))
    if (this.gone) { this.empty(); return }
    // Own copies of the shared surfaces and pictures. Freeing them then can't disturb the map.
    const pictures = new Map<THREE.Texture, THREE.Texture>(), made = new Map<THREE.Material, THREE.Material>()
    const picture = (t: THREE.Texture | null) => {
      if (!t) return null
      let c = pictures.get(t)
      if (!c) { c = t.clone(); if (t.image) c.needsUpdate = true; pictures.set(t, c); this.trash.push(c) }
      return c
    }
    const surface = (from: THREE.Material) => {
      let m = made.get(from) as THREE.MeshStandardMaterial | undefined
      if (!m) {
        const old = from as THREE.MeshStandardMaterial
        m = old.clone()
        m.defines = { ...old.defines }
        m.map = picture(old.map); m.normalMap = picture(old.normalMap); m.emissiveIntensity = 1
        m.customProgramCacheKey = old.customProgramCacheKey
        const grunge = picture(look.uGrunge.value)
        m.onBeforeCompile = (p, gl) => { old.onBeforeCompile(p, gl); p.uniforms.uGrunge = { value: grunge }; p.uniforms.uNight = { value: 0 } }
        made.set(from, m); this.trash.push(m)
      }
      return m
    }
    ;(CATALOG[kind].parts ?? [[0, 0, 0]]).forEach(([x, z, turn], i) => {
      const stand = new THREE.Matrix4().makeRotationY(-turn * RAD).setPosition(x, 0, z)
      for (const p of poses[i % poses.length]) {
        const mesh = new THREE.Mesh(p.geometry, surface(p.material))
        mesh.matrixAutoUpdate = false
        mesh.matrix.multiplyMatrices(stand, p.matrix)
        mesh.castShadow = p.casts; mesh.receiveShadow = true
        this.table.add(mesh)
      }
    })
    this.measure()
    this.gl.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -GROUND)]
    const reach = Math.max(this.wide, this.tall) * 1.25, cam = this.sun.shadow.camera
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(SHADOW, SHADOW)
    this.sun.shadow.normalBias = (reach * 2 / SHADOW) * 1.4
    cam.left = cam.bottom = -reach; cam.right = cam.top = reach; cam.near = 0.1; cam.far = reach * 5
    this.sun.target.position.set(0, this.tall * 0.4, 0)
    this.sun.position.set(0.62, 0.72, 0.58).normalize().multiplyScalar(reach * 2.5).add(this.sun.target.position)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(reach * 3, 48), new THREE.ShadowMaterial({ opacity: 0.42 }))
    floor.rotation.x = -Math.PI / 2; floor.position.y = GROUND + 0.01; floor.receiveShadow = true
    this.scene.add(floor); this.trash.push(floor.geometry, floor.material)
    this.place()
    await this.gl.compileAsync(this.scene, this.camera)
    if (this.gone) return
    this.ready = true
    this.draw()
    this.onReady()
  }

  /** Finds the size of what is above the ground, and puts its middle where it turns. */
  private measure() {
    const v = new THREE.Vector3(), box = new THREE.Box3()
    const each = (f: (v: THREE.Vector3) => void) => {
      for (const m of this.table.children as THREE.Mesh[]) {
        const at = m.geometry.getAttribute('position')
        for (let i = 0; i < at.count; i += 2) if (v.fromBufferAttribute(at, i).applyMatrix4(m.matrix).y > GROUND) f(v)
      }
    }
    each((p) => box.expandByPoint(p))
    const mid = box.getCenter(new THREE.Vector3())
    let wide = 0
    each((p) => { wide = Math.max(wide, Math.hypot(p.x - mid.x, p.z - mid.z)) })
    this.wide = wide || 1; this.tall = box.max.y || 1
    const shift = new THREE.Matrix4().makeTranslation(-mid.x, 0, -mid.z)
    for (const m of this.table.children) m.matrix.premultiply(shift)
  }

  /** Puts the camera just far enough away to see all of it, whichever way it is turned. */
  private place() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1, { wide, tall, camera } = this
    const now = this.gl.getSize(new THREE.Vector2())
    if (now.x !== w || now.y !== h) this.gl.setSize(w, h, false)
    camera.aspect = w / h
    const up = Math.tan((FOV / 2) * RAD) * 0.93, side = up * camera.aspect, c = Math.cos(this.pitch), s = Math.sin(this.pitch)
    let far = 0
    for (let i = 0; i < 24; i++) for (const y of [-tall / 2, tall / 2]) {
      const x = Math.cos(i * 15 * RAD) * wide, z = Math.sin(i * 15 * RAD) * wide
      far = Math.max(far, z * c + y * s + Math.max(Math.abs(x) / side, Math.abs(y * c - z * s) / up))
    }
    const mid = tall / 2
    camera.position.set(0, mid + far * s, far * c)
    camera.lookAt(0, mid, 0)
    camera.near = far / 50; camera.far = far * 6
    camera.updateProjectionMatrix()
    this.table.rotation.y = this.yaw
  }

  private draw = () => { if (!this.gone && this.ready && !this.frame) this.frame = requestAnimationFrame(this.tick) }
  private tick = (t: number) => {
    this.frame = 0
    if (this.gone) return
    if (this.auto) this.yaw += TURN * Math.min(0.1, this.last ? (t - this.last) / 1000 : 0)
    this.last = t
    this.place()
    this.gl.render(this.scene, this.camera)
    if (this.auto) this.draw()
  }

  private turn(yaw: number, pitch: number) {
    this.auto = false
    this.yaw += yaw
    this.pitch = Math.min(1.2, Math.max(0.05, this.pitch + pitch))
    this.draw()
  }
  private down = (e: PointerEvent) => {
    if (e.button || this.grab) return
    this.grab = { id: e.pointerId, x: e.clientX, y: e.clientY }
    this.host.setPointerCapture(e.pointerId)
  }
  private move = (e: PointerEvent) => {
    if (this.grab?.id !== e.pointerId) return
    this.turn((e.clientX - this.grab.x) * 0.011, (e.clientY - this.grab.y) * 0.007)
    this.grab = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }
  private up = (e: PointerEvent) => { if (this.grab?.id === e.pointerId) this.grab = null }
  private key = (e: KeyboardEvent) => {
    const by = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key]
    if (!by) return
    e.preventDefault(); e.stopPropagation()
    this.turn(by[0], by[1])
  }
  private lost = () => { if (!this.gone) this.onFail() }

  private empty() { for (const t of this.trash) t.dispose(); this.trash = [] }

  dispose() {
    if (this.gone) return
    this.gone = true
    cancelAnimationFrame(this.frame)
    this.watch.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.lost)
    const { host } = this
    host.removeEventListener('pointerdown', this.down); host.removeEventListener('pointermove', this.move)
    host.removeEventListener('pointerup', this.up); host.removeEventListener('pointercancel', this.up); host.removeEventListener('keydown', this.key)
    this.sun.dispose()
    this.empty()
    this.gl.dispose()
    // Browsers allow only a few of these at once, and would drop the map's if they piled up.
    this.gl.forceContextLoss()
    this.canvas.remove()
  }
}
