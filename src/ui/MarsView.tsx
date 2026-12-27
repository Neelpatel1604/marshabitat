import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import * as THREE from 'three'
import { OrbitView, type View } from '../mars/camera'
import type { IceMap } from '../mars/ice'
import { localFrame, overlaps, lonLatToTile, RADIUS, toXYZ } from '../mars/geo'
import { PathView } from '../missions/PathView'
import { useMissions } from '../missions/store'
import { skyAt, type Light } from '../mars/light'
import { Planet, sunFor } from '../mars/planet'
import type { Sources } from '../mars/sources'
import { CATALOG, title } from '../plan/catalog'
import type { GroundOf, Warning } from '../plan/checks'
import { type Link } from '../plan/links'
import { LinkView } from '../plan/LinkView'
import { PlanView } from '../plan/PlanView'
import type { Profile } from '../plan/route'
import { usePlan } from '../plan/store'
import type { Frame } from './Markers'

/** Which part of the plan has landed, for the year being looked at. */
export interface Now { later: Map<string, number>; links: Link[]; building: Set<string> }

const FOV = 48
/** Left, top, right and bottom, in pixels on the map. */
type Box = [number, number, number, number]
/** Parts of the page that lie over the map, where no name should go. */
const COVERS = '.tools > div, main:not(.exploring) .open-explore, .corner > *, .explore'
/** Things can only be placed from closer than this, in metres. */
export const PLACE_RANGE = 60000

export interface Reading { lon: number; lat: number; height: number; slope: number; level: number; range: number; heading: number; tilt: number; busy: boolean; ready: boolean; failed: number }

interface Props { src: Sources; orbit: OrbitView; onRead: (r: Reading) => void; ground: GroundOf; warnings: Map<string, Warning[]>; onModelError: () => void; steep: (l: Link) => Profile | null | undefined; ice: { map: IceMap; depth: number } | null; now: Now; /** A chosen time of day at a place, or null for the usual light. */ light: { at: Light; lon: number; lat: number; haze: number } | null; onStop: (i: number) => void; /** Told where things are on every frame, for the markers. */ onFrame: RefObject<((f: Frame) => void) | null>; children: ReactNode }
type Boxes = { pins: React.RefObject<HTMLDivElement | null>; marks: React.RefObject<HTMLDivElement | null> }

function Scene({ src, orbit, onRead, ground, onModelError, ice, steep, light, now: { later, links }, onStop, onFrame, pins, marks }: Omit<Props, 'children'> & Boxes) {
  const { camera, gl, scene, size, invalidate } = useThree()
  const items = usePlan((s) => s.items), selected = usePlan((s) => s.selected), tool = usePlan((s) => s.tool)
  const hidden = useMemo(() => new Set(later.keys()), [later])
  const planet = useMemo(() => new Planet(src, innerWidth < 800 ? 320 : 700, Math.min(8, gl.capabilities.getMaxAnisotropy())), [src, gl])
  const plan = useMemo(() => new PlanView(gl, scene), [gl, scene])
  const lines = useMemo(() => new LinkView(plan.sun), [plan])
  const route = useMemo(() => new PathView(), [])
  const { open, trip, stop } = useMissions()
  const last = useRef(0)
  const v = useMemo(() => new THREE.Vector3(), []), there = useMemo(() => new THREE.PerspectiveCamera(), [])

  useEffect(() => {
    planet.onChange = orbit.onChange = plan.onChange = lines.onChange = route.onChange = () => invalidate()
    plan.onError = lines.onError = onModelError
    orbit.ground = (lon, lat) => planet.groundAt(lon, lat)?.height ?? null
    orbit.minRange = (lon, lat) => {
      const t = lonLatToTile(lon, lat, 14)
      if (overlaps(t, src.siteBox)) return 12
      if (overlaps(t, src.ctxBox)) return 700
      if (src.zones.some((z) => overlaps(t, z.box))) return 40
      return src.streaming ? 2500 : 300000
    }
    const off = orbit.attach(gl.domElement, FOV)
    invalidate()
    return () => { off(); planet.dispose(); plan.dispose(); lines.dispose(); route.dispose() }
  }, [planet, plan, lines, route, orbit, gl, invalidate, src, onModelError])

  useEffect(() => {
    if (ice) planet.marks.uIce.value = ice.map.texture
    planet.marks.uIceDepth.value = ice?.depth ?? -1
    invalidate()
  }, [ice?.map, ice?.depth, planet, invalidate])

  const sky = useMemo(() => light && skyAt(light.at, light.lon, light.lat, light.haze), [light])
  useEffect(() => { invalidate() }, [sky, items, links, hidden, selected, tool, ground, steep, open, trip, stop, invalidate])

  useEffect(() => {
    orbit.onTap = (x, y) => {
      const s = usePlan.getState(), eye = orbit.position
      const d = new THREE.Vector3((x / size.width) * 2 - 1, 1 - (y / size.height) * 2, 0.5).unproject(camera).normalize()
      const dir: [number, number, number] = [d.x, d.y, d.z]
      if (!s.tool) {
        const near = route.hit(x, y, camera, size)
        if (near !== null) { onStop(near); return }
      }
      const id = s.tool && !('draw' in s.tool) ? null : plan.hit(eye, dir)
      const drawing = !!s.tool && 'draw' in s.tool
      if (drawing) {
        // Rovers and robots move about, so taps go past them to the ground.
        const p = orbit.view.range <= PLACE_RANGE && s.items.find((o) => o.id === id)
        if (p && !CATALOG[p.kind].mobile) { s.tapObject(p.id); return }
      } else if (id) { s.select(id); return }
      if (!s.tool && orbit.view.range < 1.5e5) {
        const line = lines.hit(x, y, eye, camera, size)
        if (line) { s.select(line); return }
      }
      if (s.tool && orbit.view.range > PLACE_RANGE) return
      const at = planet.hit(eye, dir)
      // New objects turn their front towards you, to the nearest 15 degrees.
      if (at) s.tapGround(at, (Math.round(orbit.view.heading / 15) * 15 + 540) % 360)
    }
  }, [orbit, plan, lines, route, planet, camera, size, onStop])

  useFrame(() => {
    const cam = camera as THREE.PerspectiveCamera
    const now = performance.now()
    const { eye, target, up } = orbit.update(now)
    cam.position.set(0, 0, 0)
    cam.up.set(...up)
    cam.lookAt(target[0] - eye[0], target[1] - eye[1], target[2] - eye[2])
    const alt = Math.max(1.8, orbit.altitude)
    cam.far = Math.sqrt((RADIUS + alt) ** 2 - (RADIUS - 8200) ** 2) + 9e5
    const { lon, lat, range, heading, tilt } = orbit.view
    // From far out the sun sits higher, so most of the planet in view is lit.
    const far = Math.min(1, Math.max(0, Math.log10(range / 3e5) / 1.2))
    const sun = sky?.sun ?? sunFor(lon, lat, 34 + far * 28)
    const chosen = tool && 'move' in tool ? tool.move : selected
    const focus = tool && 'place' in tool ? tool.place : items.find((p) => p.id === chosen)?.kind ?? null
    const nearest = plan.update(planet, eye, sun, sky, items, ground, focus, chosen, hidden)
    lines.update(planet, eye, sky, orbit.altitude, items, hidden.size ? plan.shown.filter((s) => !hidden.has(s.p.id)) : plan.shown, links, steep, selected, tool && 'draw' in tool ? { kind: tool.draw, from: tool.from, pts: tool.pts } : null)
    route.update(planet, eye, open ? trip : null, range, size, gl.getPixelRatio())
    // Objects can stand much closer to the camera than the ground below it.
    cam.near = Math.max(0.3, Math.min(alt * (links.length ? 0.06 : 0.12), Math.max(0.5, nearest - 70)))
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    const end = orbit.ahead
    if (end) {
      there.copy(cam)
      there.up.set(...end.up)
      there.lookAt(end.target[0] - end.eye[0], end.target[1] - end.eye[1], end.target[2] - end.eye[2])
      there.near = 0.3
      there.updateProjectionMatrix()
      there.updateMatrixWorld()
    }
    planet.update(cam, eye, sun, size.height * gl.getPixelRatio(), sky, orbit.view, end && { camera: there, eye: end.eye, focus: end.focus })

    onFrame.current?.({
      lon, lat, range, width: size.width, height: size.height,
      at: (lo, la) => {
        const p = toXYZ(lo, la, planet.groundAt(lo, la)?.height ?? 0), n = localFrame(lo, la).up
        v.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2])
        if (v.x * n[0] + v.y * n[1] + v.z * n[2] > 0) return null
        v.project(cam)
        return v.z < 1 && Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.98 ? [((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height] : null
      },
    })
    const pinBox = pins.current
    // Names keep clear of the edges, the buttons and the panels, and of each other.
    const corner = gl.domElement.getBoundingClientRect(), taken: Box[] = [...document.querySelectorAll(COVERS)].map((e) => e.getBoundingClientRect()).map((r) => [r.left - corner.left, r.top - corner.top, r.right - corner.left, r.bottom - corner.top])
    const clear = (b: Box, own?: Box) => b[0] > 3 && b[2] < size.width - 3 && taken.every((k) => k === own || b[2] < k[0] || b[0] > k[2] || b[3] < k[1] || b[1] > k[3])
    // The chosen object's name comes first, then larger objects. Names that would cover those are left out.
    const order = pinBox ? [...plan.shown].sort((a, b) => Number(b.p.id === chosen) - Number(a.p.id === chosen) || Number(hidden.has(a.p.id)) - Number(hidden.has(b.p.id)) || CATALOG[b.p.kind].radius - CATALOG[a.p.kind].radius) : []
    if (pinBox) for (const s of order) {
      const el = pinBox.querySelector<HTMLElement>(`[data-id="${s.p.id}"]`)
      if (!el) continue
      const p = s.p.kind === 'pad' ? s.base : s.top
      v.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2])
      const facing = -(v.x * s.up[0] + v.y * s.up[1] + v.z * s.up[2]) > -60
      v.project(cam)
      // Up close the object itself can be tapped, so its name gets out of the way.
      const away = Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2])
      const big = (CATALOG[s.p.kind].radius * 2 * size.height) / away > 110 && s.p.id !== chosen
      const px = ((v.x + 1) / 2) * size.width, py = ((1 - v.y) / 2) * size.height + (s.p.kind === 'pad' ? 6 : -30), half = (title(s.p).length + (hidden.has(s.p.id) ? 7 : 0)) * 4.2 + 10
      const near = !(CATALOG[s.p.kind].mobile || hidden.has(s.p.id)) || away < 1500 || s.p.id === chosen
      const show = near && !big && facing && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && range < 1.5e5
        && (s.p.id === chosen || clear([px - half, py - 1, px + half, py + 25]))
      if (show) taken.push([px - half, py - 1, px + half, py + 25])
      el.style.visibility = show ? 'visible' : 'hidden'
      if (show) el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px)`
    }
    const markBox = marks.current
    if (markBox && trip) {
      const els = [...markBox.children] as HTMLElement[]
      const first = (el: HTMLElement) => Number(el.classList.contains('on'))
      const dots: { el: HTMLElement; x: number; y: number; dot: Box }[] = []
      for (const el of els.sort((a, b) => first(b) - first(a))) {
        const i = Number(el.dataset.i)
        const m = trip.stops[i], p = toXYZ(m.lon, m.lat, planet.groundAt(m.lon, m.lat)?.height ?? 0), n = localFrame(m.lon, m.lat).up
        v.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2])
        const facing = -(v.x * n[0] + v.y * n[1] + v.z * n[2]) > 0
        v.project(cam)
        const ok = facing && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1, x = ((v.x + 1) / 2) * size.width, y = ((1 - v.y) / 2) * size.height
        el.style.visibility = ok ? 'visible' : 'hidden'
        if (!ok) continue
        el.style.transform = `translate(${x}px, ${y}px)`
        dots.push({ el, x, y, dot: [x - 7, y - 7, x + 7, y + 7] })
      }
      // The dot always shows. Its name only where there is room, on the right or on the left.
      taken.push(...dots.map((d) => d.dot))
      for (const { el, x, y, dot } of dots) {
        const wide = (el.textContent ?? '').length * 7.6 + 20, near = first(el) ? 20 : 12
        const sides: Box[] = [[x + near, y - 13, x + near + wide, y + 13], [x - near - wide, y - 13, x - near, y + 13]]
        // The chosen stop is always named.
        const side = sides.find((b) => clear(b, dot)) ?? (first(el) ? sides[x > size.width / 2 ? 1 : 0] : undefined)
        if (side) taken.push(side)
        el.classList.toggle('bare', !side)
        el.classList.toggle('left', !!side && side[0] < x)
      }
    }
    const busy = !planet.idle
    if (now - last.current > 120 || !busy) {
      last.current = now
      const g = planet.groundAt(lon, lat)
      onRead({ lon, lat, range, heading, tilt, height: g?.height ?? NaN, slope: g?.slope ?? NaN, level: g?.level ?? 0, busy: busy || orbit.moving, ready: planet.ready, failed: planet.failed })
    }
    if (orbit.moving) invalidate()
    ;(window as unknown as { mars: object }).mars = {
      idle: planet.ready && planet.idle && !orbit.moving && lines.settled && plan.settled, tiles: planet.tileCount, failed: planet.failed, altitude: orbit.altitude, draws: gl.info.render.calls, triangles: gl.info.render.triangles,
      fly: (to: View) => orbit.flyTo(to, 0),
      view: orbit.view, sky, path: route.state, shown: () => planet.shownAt(orbit.view.lon, orbit.view.lat),
      /** Place on the ground under a pixel, for tests. */
      under: (x: number, y: number) => {
        const d = new THREE.Vector3((x / size.width) * 2 - 1, 1 - (y / size.height) * 2, 0.5).unproject(cam).normalize()
        return planet.hit(orbit.position, [d.x, d.y, d.z])
      },
      /** Pixel position of a place on the ground, for tests. */
      at: (lo: number, la: number) => {
        const p = toXYZ(lo, la, planet.groundAt(lo, la)?.height ?? 0), q = new THREE.Vector3(p[0] - orbit.position[0], p[1] - orbit.position[1], p[2] - orbit.position[2]).project(cam)
        return [((q.x + 1) / 2) * size.width, ((1 - q.y) / 2) * size.height]
      },
    }
  })
  return <><primitive object={planet.group} /><primitive object={plan.group} /><primitive object={lines.group} /><primitive object={route.group} /></>
}

export function MarsView({ children, ...props }: Props) {
  const pins = useRef<HTMLDivElement>(null), marks = useRef<HTMLDivElement>(null)
  const { open, mission, trip, stop } = useMissions()
  const items = usePlan((s) => s.items), selected = usePlan((s) => s.selected), tool = usePlan((s) => s.tool), select = usePlan((s) => s.select), { later, building } = props.now
  return (
    <div className="map">
      <Canvas
        frameloop="demand" flat dpr={[1, innerWidth < 800 ? 2 : 1.75]} camera={{ fov: FOV, position: [0, 0, 0] }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.setClearColor('#000')
          gl.domElement.tabIndex = 0
          gl.domElement.setAttribute('role', 'application')
          gl.domElement.setAttribute('aria-label', 'Map of Mars. Arrow keys move, plus and minus zoom.')
        }}
      >
        <Scene {...props} pins={pins} marks={marks} />
      </Canvas>
      {children}
      <div className={tool ? 'marks off' : 'marks'} ref={marks}>
        {open && trip && mission
          && trip.stops.map((s, i) => (s.name || i === stop) && <button key={s.id} data-i={i} className={i === stop ? 'on' : ''} onClick={() => props.onStop(i)}><span>{s.name ?? `Day ${s.sol}`}</span></button>)}
      </div>
      <div className={tool ? 'pins off' : 'pins'} ref={pins}>
        {items.map((p) => (
          <button key={p.id} data-id={p.id} className={`${p.kind}${p.id === selected ? ' on' : ''}${props.warnings.get(p.id)?.some((w) => w.type !== 'link') ? ' bad' : ''}${later.has(p.id) ? ' later' : building.has(p.id) ? ' building' : ''}`} onClick={() => select(p.id)}>
            <span>{title(p)}{later.has(p.id) && ` · ${later.get(p.id)}`}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
