import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { OrbitView, type View } from '../mars/camera'
import { localFrame, overlaps, lonLatToTile, RADIUS, toXYZ } from '../mars/geo'
import { Planet, sunFor } from '../mars/planet'
import type { Sources } from '../mars/sources'
import { LABELS } from '../places'

const FOV = 48

export interface Reading { lon: number; lat: number; height: number; slope: number; level: number; range: number; heading: number; tilt: number; busy: boolean; ready: boolean; failed: number }

function Scene({ src, orbit, onRead, labels }: { src: Sources; orbit: OrbitView; onRead: (r: Reading) => void; labels: React.RefObject<HTMLDivElement | null> }) {
  const { camera, gl, size, invalidate } = useThree()
  const planet = useMemo(() => new Planet(src, innerWidth < 800 ? 320 : 700, Math.min(8, gl.capabilities.getMaxAnisotropy())), [src, gl])
  const last = useRef(0)
  const v = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    planet.onChange = orbit.onChange = () => invalidate()
    orbit.ground = (lon, lat) => planet.groundAt(lon, lat)?.height ?? null
    orbit.minRange = (lon, lat) => {
      const t = lonLatToTile(lon, lat, 14)
      if (overlaps(t, src.siteBox)) return 12
      if (overlaps(t, src.ctxBox)) return 700
      return src.streaming ? 2500 : 300000
    }
    const off = orbit.attach(gl.domElement, FOV)
    invalidate()
    return () => { off(); planet.dispose() }
  }, [planet, orbit, gl, invalidate, src])

  useFrame(() => {
    const cam = camera as THREE.PerspectiveCamera
    const now = performance.now()
    const { eye, target, up } = orbit.update(now)
    cam.position.set(0, 0, 0)
    cam.up.set(...up)
    cam.lookAt(target[0] - eye[0], target[1] - eye[1], target[2] - eye[2])
    const alt = Math.max(1.8, orbit.altitude)
    cam.near = Math.max(0.3, alt * 0.12)
    cam.far = Math.sqrt((RADIUS + alt) ** 2 - (RADIUS - 8200) ** 2) + 9e5
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    const { lon, lat, range, heading, tilt } = orbit.view
    // From far out the sun sits higher, so most of the planet in view is lit.
    const far = Math.min(1, Math.max(0, Math.log10(range / 3e5) / 1.2))
    planet.update(cam, eye, sunFor(lon, lat, 34 + far * 28), size.height * gl.getPixelRatio())

    const box = labels.current
    if (box) {
      LABELS.forEach((l, i) => {
        const el = box.children[i] as HTMLElement
        const p = toXYZ(l.lon, l.lat, planet.groundAt(l.lon, l.lat)?.height ?? 0)
        const n = localFrame(l.lon, l.lat).up
        v.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2])
        const facing = -(v.x * n[0] + v.y * n[1] + v.z * n[2]) > 0
        v.project(cam)
        const show = facing && v.z < 1 && Math.abs(v.x) < 0.96 && Math.abs(v.y) < 0.96 && range < l.max && range > (l.min ?? 0)
        el.style.opacity = show ? '1' : '0'
        if (show) el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px)`
      })
    }
    const busy = !planet.idle
    if (now - last.current > 120 || !busy) {
      last.current = now
      const g = planet.groundAt(lon, lat)
      onRead({ lon, lat, range, heading, tilt, height: g?.height ?? NaN, slope: g?.slope ?? NaN, level: g?.level ?? 0, busy: busy || orbit.moving, ready: planet.ready, failed: planet.failed })
    }
    if (orbit.moving) invalidate()
    ;(window as unknown as { mars: object }).mars = {
      idle: planet.ready && planet.idle && !orbit.moving, tiles: planet.tileCount, failed: planet.failed, altitude: orbit.altitude, draws: gl.info.render.calls,
      fly: (to: View) => orbit.flyTo(to, 0),
    }
  })
  return <primitive object={planet.group} />
}

export function MarsView(props: { src: Sources; orbit: OrbitView; onRead: (r: Reading) => void }) {
  const labels = useRef<HTMLDivElement>(null)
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
        <Scene {...props} labels={labels} />
      </Canvas>
      <div className="labels" ref={labels} aria-hidden="true">
        {LABELS.map((l) => <span key={l.name} className={l.site ? 'site' : ''}><b>{l.name}</b></span>)}
      </div>
    </div>
  )
}
