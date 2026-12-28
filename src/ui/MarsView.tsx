import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import * as THREE from 'three'
import { OrbitView, type View } from '../mars/camera'
import { Hills } from '../mars/hills'
import type { IceMap } from '../mars/ice'
import { localFrame, overlaps, lonLatToTile, RADIUS, toXYZ } from '../mars/geo'
import type { Trip } from '../missions/missions'
import { PathView } from '../missions/PathView'
import { useMissions } from '../missions/store'
import { skyAt, type Light } from '../mars/light'
import { Planet, sunFor } from '../mars/planet'
import type { Sources } from '../mars/sources'
import { CATALOG, title, type Placed } from '../plan/catalog'
import { metresApart, type GroundOf, type Warning } from '../plan/checks'
import { useHand, type Hand } from '../plan/hand'
import { type Link } from '../plan/links'
import { LinkView } from '../plan/LinkView'
import { NEW, PlanView } from '../plan/PlanView'
import { blend, camAt, clock, posed, sceneOf, usePlay, type Cam } from '../plan/play'
import type { Profile } from '../plan/route'
import { usePlan } from '../plan/store'
import { siteOf } from '../plan/useGround'
import type { Frame } from './Markers'
import { covers, walk as along } from '../plan/route'
import { solid } from '../walk/find'
import { Extra } from '../walk/extra'
import { useWalk } from '../walk/store'

/** Which part of the plan has landed, for the year being looked at. */
export interface Now { later: Map<string, number>; links: Link[]; building: Set<string>; /** What isn't there yet has no name either. */ quiet?: boolean }

const FOV = 48
/** Left, top, right and bottom, in pixels on the map. */
type Box = [number, number, number, number]
/** Parts of the page that lie over the map, where no name should go. */
const COVERS = '.tools > div, main:not(.exploring) .open-explore, .corner > *, .explore'
/** Things can only be placed from closer than this, in metres. */
export const PLACE_RANGE = 60000
/** Up to this far from anything placed, the view may come as close as at the base, in metres. */
const AROUND = 3000
/** Smaller than this on the screen, in pixels, a drag moves the map and not the object. */
const GRIP = 14

export interface Reading { lon: number; lat: number; height: number; slope: number; level: number; range: number; heading: number; tilt: number; busy: boolean; ready: boolean; failed: number }

interface Props { /** Double-clicking an object or its name. */ onNear?: (p: Placed) => void; src: Sources; orbit: OrbitView; onRead: (r: Reading) => void; ground: GroundOf; warnings: Map<string, Warning[]>; onModelError: () => void; steep: (l: Link) => Profile | null | undefined; ice: { map: IceMap; depth: number } | null; now: Now; /** A chosen time of day at a place, or null for the usual light. */ light: { at: Light; lon: number; lat: number; haze: number } | null; onStop: (i: number) => void; /** Told where things are on every frame, for the markers. */ onFrame: RefObject<((f: Frame) => void) | null>; children: ReactNode }
type Boxes = { pins: React.RefObject<HTMLDivElement | null>; marks: React.RefObject<HTMLDivElement | null> }

function Scene({ onNear, src, orbit, onRead, ground, onModelError, ice, steep, light, now: { later, links }, onStop, onFrame, pins, marks }: Omit<Props, 'children'> & Boxes) {
  const { camera, gl, scene, size, invalidate } = useThree()
  const items = usePlan((s) => s.items), selected = usePlan((s) => s.selected), tool = usePlan((s) => s.tool), hand = useHand((s) => s.hand)
  const hidden = useMemo(() => new Set(later.keys()), [later])
  const step = usePlay(sceneOf), running = usePlay((s) => s.running)
  /** Where the view went on its own while the play was paused, so that it comes back gently. */
  const back = useRef<{ from: Cam; since: number } | null>(null), before = useRef(0)
  /** The lines from before this step. */
  const older = useMemo(() => (step ? links.filter((l) => !step.freshLinks.has(l.id)) : links), [step, links])
  const planet = useMemo(() => new Planet(src, innerWidth < 800 ? 320 : 700, Math.min(8, gl.capabilities.getMaxAnisotropy())), [src, gl])
  const plan = useMemo(() => new PlanView(gl, scene), [gl, scene])
  const playing = usePlay((s) => !!s.list)
  useEffect(() => { if (playing) plan.prepare([...new Set(usePlan.getState().items.map((p) => p.kind))], gl, camera, scene).catch(() => {}) }, [playing, plan, gl, camera, scene])
  const lines = useMemo(() => new LinkView(plan.sun), [plan])
  const route = useMemo(() => new PathView(), []), way = useMemo(() => new PathView(), []), extra = useMemo(() => new Extra(), []), hills = useMemo(() => new Hills(), [])
  const walk = useWalk()
  /** The route on foot, drawn like a rover's path, with a dot at each end. */
  const foot = useMemo((): Trip | null => {
    const ends = [walk.from, walk.to].filter((s) => s !== null)
    if (!ends.length || !(walk.picking || walk.to)) return null
    const path = walk.route ? along(walk.route.path, Math.max(4, walk.route.length / 600)).map(({ at }) => [at.lon, at.lat] as [number, number]) : []
    const [a, b] = [path[0], path.at(-1)], stops = a && b ? [{ lon: a[0], lat: a[1] }, { lon: b[0], lat: b[1] }] : ends
    return { path, stops: stops.map((s, i) => ({ id: `${i}`, sol: 0, ...s })) as unknown as Trip['stops'], refs: [] }
  }, [walk.from, walk.to, walk.route, walk.picking])
  const { open, trip, stop } = useMissions()
  const last = useRef(0)
  /** Where the mouse is, while something new follows it. */
  const mouse = useRef<[number, number] | null>(null)
  const v = useMemo(() => new THREE.Vector3(), []), there = useMemo(() => new THREE.PerspectiveCamera(), [])

  useEffect(() => {
    planet.onChange = orbit.onChange = plan.onChange = lines.onChange = route.onChange = way.onChange = () => invalidate()
    plan.onError = lines.onError = onModelError
    orbit.ground = (lon, lat) => planet.groundAt(lon, lat)?.height ?? null
    orbit.minRange = (lon, lat) => {
      const t = lonLatToTile(lon, lat, 14)
      if (overlaps(t, src.siteBox) || usePlan.getState().items.some((p) => metresApart(p, { lon, lat }) < AROUND)) return 12
      if (src.zones.some((z) => overlaps(t, z.box))) return 40
      return src.streaming || overlaps(t, src.ctxBox) ? 150 : 300000
    }
    const off = orbit.attach(gl.domElement, FOV)
    invalidate()
    return () => { off(); planet.dispose(); plan.dispose(); lines.dispose(); route.dispose(); way.dispose(); extra.dispose(); hills.dispose() }
  }, [planet, plan, lines, route, way, extra, hills, orbit, gl, invalidate, src, onModelError])

  useEffect(() => {
    if (ice) planet.marks.uIce.value = ice.map.texture
    planet.marks.uIceDepth.value = ice?.depth ?? -1
    invalidate()
  }, [ice?.map, ice?.depth, planet, invalidate])

  const sky = useMemo(() => light && skyAt(light.at, light.lon, light.lat, light.haze), [light])
  useEffect(() => { invalidate() }, [sky, items, links, hidden, step, running, selected, tool, hand, ground, steep, open, trip, stop, foot, walk.on, walk.made, invalidate])
  useEffect(() => { orbit.solid = (lon, lat) => items.some((p) => !hidden.has(p.id) && solid(p) && covers(p, { lon, lat }, 0.7)) }, [orbit, items, hidden])

  /** The way through a pixel, from the camera. */
  const through = useCallback((x: number, y: number): [number, number, number] => {
    const d = new THREE.Vector3((x / size.width) * 2 - 1, 1 - (y / size.height) * 2, 0.5).unproject(camera).normalize()
    return [d.x, d.y, d.z]
  }, [camera, size])
  /** New objects turn their front towards you, to the nearest 15 degrees. */
  const facing = useCallback(() => (Math.round(orbit.view.heading / 15) * 15 + 540) % 360, [orbit])

  /** Puts what is in the hand at a pixel, and measures the ground there: one spot at a time, always ending with the newest. */
  const carry = useMemo(() => {
    let busy = false, known = ''
    const key = (h: Hand) => `${h.kind} ${h.lon} ${h.lat}`
    const measure = () => {
      const h = useHand.getState().hand
      if (busy || !h || (key(h) === known && h.ground !== undefined)) return
      busy = true
      const done = (ground?: Hand['ground']) => {
        busy = false
        known = key(h)
        const { hand, set } = useHand.getState()
        if (!hand) return
        if (ground !== undefined && hand.kind === h.kind) set({ ...hand, ground })
        if (key(hand) !== known) measure()
      }
      siteOf(src).under(h).then(done, () => done())
    }
    return (hand: Omit<Hand, 'ground'>, x: number, y: number) => {
      const at = planet.hit(orbit.position, through(x, y)), { hand: old, set } = useHand.getState()
      const same = !!old && old.id === hand.id && old.kind === hand.kind, far = at && old ? metresApart(old, at) : Infinity
      if (!at || (same && far < Math.max(0.02, orbit.view.range * 2e-5))) return
      // The last answer stands while the next is on its way, so that the colour doesn't flicker.
      set({ ...hand, lon: at.lon, lat: at.lat, ground: same && far < 100 ? old.ground : undefined })
      measure()
    }
  }, [src, planet, orbit, through])

  // Something new follows the mouse. A finger has nothing to follow before it taps.
  useEffect(() => {
    const el = gl.domElement
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const t = usePlan.getState().tool, b = el.getBoundingClientRect()
      mouse.current = t && !('draw' in t) ? [e.clientX - b.left, e.clientY - b.top] : null
      if (mouse.current) invalidate()
    }
    const leave = () => { mouse.current = null; if (usePlan.getState().tool) useHand.getState().set(null) }
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', leave)
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave) }
  }, [gl, invalidate])
  useEffect(() => { useHand.getState().set(null); mouse.current = null }, [tool])

  useEffect(() => {
    let held: { p: Placed; dx: number; dy: number } | null = null
    /** The object under a pixel, or whose name was pressed. */
    const under = (x: number, y: number, target: EventTarget | null) => {
      const id = (target instanceof Element ? target.closest<HTMLElement>('.pins [data-id]')?.dataset.id : undefined) ?? plan.hit(orbit.position, through(x, y))
      return id ? plan.shown.find((s) => s.p.id === id) : undefined
    }
    orbit.onHold = (x, y, target) => {
      held = null
      if (useWalk.getState().picking || usePlay.getState().list || usePlan.getState().tool || route.hit(x, y, camera, size) !== null) return false
      const s = under(x, y, target)
      if (!s || hidden.has(s.p.id)) return false
      const { radius, height } = CATALOG[s.p.kind], away = Math.hypot(...s.rel)
      if ((Math.max(radius * 2, height) * size.height) / (2 * Math.tan((FOV * Math.PI) / 360) * away) < GRIP) return false
      // Kept as far from the cursor as it was, so that it doesn't jump when it is picked up.
      const q = new THREE.Vector3(...s.rel).project(camera)
      held = { p: s.p, dx: ((q.x + 1) / 2) * size.width - x, dy: ((1 - q.y) / 2) * size.height - y }
      return true
    }
    orbit.onCarry = (x, y) => { if (held) carry({ kind: held.p.kind, id: held.p.id, lon: 0, lat: 0, heading: held.p.heading }, x + held.dx, y + held.dy) }
    orbit.onDrop = (ok) => {
      const { hand, set } = useHand.getState(), s = usePlan.getState()
      if (ok && held && hand?.id === held.p.id) { s.moveTo(held.p.id, { lon: hand.lon, lat: hand.lat }); s.select(held.p.id) }
      held = null
      set(null)
    }
    orbit.onDouble = (x, y, target) => {
      const s = usePlan.getState().tool || orbit.walker ? undefined : under(x, y, target)
      if (s) onNear?.(s.p)
    }
    return () => { orbit.onHold = () => false; orbit.onCarry = () => {}; orbit.onDrop = () => {}; orbit.onDouble = () => {} }
  }, [orbit, plan, route, camera, size, through, carry, hidden, onNear])

  useEffect(() => {
    orbit.onTap = (x, y) => {
      if (usePlay.getState().list) { usePlay.getState().run(false); return }
      const s = usePlan.getState(), eye = orbit.position, dir = through(x, y), w = useWalk.getState()
      if (w.picking || orbit.walker) {
        const at = planet.hit(eye, dir)
        if (!at) return
        if (w.picking) w.tap(at)
        // Nearly level with the ground, a small slip of the finger would lead very far away.
        else if (metresApart(orbit.walker!, at) < 1500) orbit.walkTo([at])
        return
      }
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
      const high = !!s.tool && orbit.view.range > PLACE_RANGE, at = planet.hit(eye, dir)
      if (!at) return
      if (high) {
        // A Starship may land anywhere: the first tap goes there, the next one lands it.
        if ('place' in s.tool! && s.tool.place === 'starship') orbit.flyTo({ lon: at.lon, lat: at.lat, range: Math.max(450, orbit.minRange(at.lon, at.lat)), heading: 0, tilt: 60 })
        return
      }
      s.tapGround(at, facing())
    }
  }, [orbit, plan, lines, route, planet, camera, size, onStop, through, facing])

  useFrame(() => {
    const cam = camera as THREE.PerspectiveCamera
    const now = performance.now()
    const show = usePlay.getState(), still = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (show.list && show.running) {
      // A slow picture makes the play wait, so that nothing ever jumps.
      show.tick(before.current ? Math.min(50, now - before.current) : 0)
      // It begins from wherever the view is, also when it plays again.
      if (!before.current && !usePlay.getState().at && !clock.ms) usePlay.setState({ first: orbit.now })
      const { list, at, first } = usePlay.getState(), here = list![at], tall = size.height / size.width
      /** On a tall screen everything has to be further off, and higher up because of the card below. */
      const fit = (c: Cam, wide = false): Cam => { const k = wide ? Math.max(1.15, tall * 1.45) : Math.min(1.75, Math.max(1, tall * 0.85)); return k === 1 ? c : { ...c, range: c.range * k, up: c.up - c.range * k * (wide && tall < 1 ? 0.05 : 0.13) } }
      let to = still ? fit(here.cam(here.ms), here.wide) : camAt(list!.map((s) => ({ ...s, cam: (ms: number) => fit(s.cam(ms), s.wide) })), at, clock.ms, first)
      if (!before.current && clock.ms > 0) back.current = { from: orbit.now, since: now }
      if (back.current && !still) {
        const t = (now - back.current.since) / 1400
        if (t >= 1) back.current = null
        else to = blend(back.current.from, to, t)
      }
      // The next step's ground starts loading while this one ends.
      const next = list![at + 1]
      orbit.lead(to, clock.ms < 2200 ? fit(here.cam(2200), here.wide) : next && clock.ms > here.ms - 3500 ? fit(next.cam(1500), next.wide) : null)
      before.current = now
    } else before.current = 0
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
    if (tool && !('draw' in tool)) {
      const moved = 'move' in tool ? items.find((p) => p.id === tool.move) : undefined, kind = moved?.kind ?? ('place' in tool ? tool.place : null)
      if (range > PLACE_RANGE || !kind) { if (hand) useHand.getState().set(null) }
      else if (mouse.current) carry({ kind, id: moved?.id ?? null, lon: 0, lat: 0, heading: moved?.heading ?? (kind === 'solar' ? 0 : facing()) }, ...mouse.current)
    }
    const held = useHand.getState().hand
    const chosen = tool && 'move' in tool ? tool.move : held?.id ?? selected
    const focus = tool && 'place' in tool ? tool.place : items.find((p) => p.id === chosen)?.kind ?? null
    // The clock may just have moved on to a step that the page has not drawn yet.
    const scene = sceneOf(usePlay.getState()), going = !!show.list && usePlay.getState().running, moment = still && scene ? scene.ms : clock.ms
    const things = scene ? posed(items, usePlay.getState().list!, usePlay.getState().at, moment) : items, unseen = scene ? new Set(items.filter((p) => !scene.shown.has(p.id)).map((p) => p.id)) : hidden
    const nearest = plan.update(planet, eye, sun, sky, things, ground, focus, chosen, unseen, held)
    if (scene?.marks.length) plan.ring(planet, eye, scene.marks, Math.min(260, Math.max(45, orbit.view.range / 45)))
    lines.update(planet, eye, sky, orbit.altitude, items, unseen.size || held ? plan.shown.filter((s) => !unseen.has(s.p.id) && s.p.id !== NEW) : plan.shown, scene && moment < scene.linesAt ? older : links, steep, selected, tool && 'draw' in tool ? { kind: tool.draw, from: tool.from, pts: tool.pts } : null)
    route.update(planet, eye, open ? trip : null, range, size, gl.getPixelRatio())
    extra.update(planet, eye, walk.made ? orbit.walker : null, items, links, now)
    hills.update(eye, orbit.walker, sun, () => planet.reader(), planet.version, now, planet.idle)
    if (hills.busy) invalidate()
    way.near = !!orbit.walker
    way.update(planet, eye, foot, range, size, gl.getPixelRatio())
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
        const fronts = -(v.x * n[0] + v.y * n[1] + v.z * n[2]) > 0
        v.project(cam)
        const ok = fronts && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1, x = ((v.x + 1) / 2) * size.width, y = ((1 - v.y) / 2) * size.height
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
    if (orbit.moving || going) invalidate()
    ;(window as unknown as { mars: object }).mars = {
      idle: !hills.busy && planet.ready && planet.idle && !orbit.moving && !going && lines.settled && plan.settled, tiles: planet.tileCount, failed: planet.failed, altitude: orbit.altitude, draws: gl.info.render.calls, triangles: gl.info.render.triangles,
      /** The picture is complete, also while Play runs. */
      sharp: planet.ready && planet.idle && lines.settled && plan.settled,
      fly: (to: View) => orbit.flyTo(to, 0),
      play: usePlay, clock,
      orbit, walk: useWalk,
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
  return <><primitive object={planet.group} /><primitive object={plan.group} /><primitive object={lines.group} /><primitive object={route.group} /><primitive object={way.group} /><primitive object={extra.group} /></>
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
        {items.map((p) => !(props.now.quiet && (later.has(p.id) || CATALOG[p.kind].mobile)) && (
          <button key={p.id} data-id={p.id} className={`${p.kind}${p.id === selected ? ' on' : ''}${props.warnings.get(p.id)?.some((w) => w.type !== 'link' && w.type !== 'unknown') ? ' bad' : ''}${later.has(p.id) ? ' later' : building.has(p.id) ? ' building' : ''}`} onClick={() => (usePlay.getState().list ? usePlay.getState().run(false) : select(p.id))}>
            <span>{title(p)}{later.has(p.id) && ` · ${later.get(p.id)}`}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
