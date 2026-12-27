import { useEffect, useRef, type RefObject } from 'react'
import type { Item, Kind } from '../explore/places'
import { FAMOUS, missionItem, sites } from '../explore/places'
import { useExplore } from '../explore/store'
import { useMissions } from '../missions/store'
import { ICONS, type IconName } from './Icons'

/** What the map says on every frame it draws. */
export interface Frame { /** Pixel of a place on the ground, or null when it is out of sight. */ at: (lon: number, lat: number) => [x: number, y: number] | null; lon: number; lat: number; range: number; width: number; height: number }

export const LOOK: Record<Kind, IconName> = { mission: 'rover', site: 'site', zone: 'zone', name: 'name', ice: 'ice', glacier: 'glacier', land: 'name', target: 'zone', spot: 'zone' }
export const lookOf = (i: Item): IconName => (i.id === 'base' ? 'base' : i.kind === 'mission' ? i.mission!.kind : LOOK[i.kind])

const MANY: Record<Kind, string> = { mission: 'rovers and landers', site: 'places for a base', zone: 'NASA ideas', name: 'places', ice: 'icy craters', glacier: 'glacier-like shapes', land: 'parts of Jezero', target: 'planned landing areas', spot: 'places' }
const RAD = Math.PI / 180
/** Markers nearer to each other than this many pixels become one. */
const CLOSE = 36
/** Parts of one crater only show from this near, in metres. */
const LANDS_FROM = 2.5e5
/** From nearer than this the base itself is in sight, and its marker would lie on top of the buildings. */
const BASE_FROM = 2e4
/** Parts of the page that lie over the map, where no name should go. */
const COVERS = '.tools > div, .open-explore, .hint, .corner > *, .explore'
const unit = (lon: number, lat: number) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)]

interface Spot { items: Item[]; x: number; y: number }

/** Markers for everything that Explore can show. Ones that would overlap become a single marker with a number. */
export function Markers({ link, base, off, panels, onItem, onGroup, redraw }: { link: RefObject<((f: Frame) => void) | null>; /** Where the user's own plan stands. */ base: { lon: number; lat: number } | null; off: boolean; /** Changes whenever a panel opens or closes, so that names move out from under it. */ panels: string; onItem: (i: Item) => void; onGroup: (i: Item[]) => void; /** Asks the map to draw again. */ redraw: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const { layers, places, pages, open } = useExplore(), { all, mission } = useMissions()
  const top = pages[pages.length - 1], chosen = open && top.at === 'item' ? top.item : null
  const calls = useRef({ onItem, onGroup, redraw }); calls.current = { onItem, onGroup, redraw }
  const lon = base?.lon, lat = base?.lat, checked = useRef(0)

  useEffect(() => {
    const root = box.current!, made = new Map<string, HTMLButtonElement>(), shown = new Map<string, Spot>()
    // The chosen one comes first, so that others join it and its name shows.
    const list: Item[] = mission ? [] : [
      ...(chosen && chosen.kind !== 'mission' ? [chosen] : []),
      ...(lon !== undefined && lat !== undefined ? [{ id: 'base', kind: 'spot', name: 'Your base', lon, lat, line: 'The plan you are working on' } as Item] : []),
      ...(layers.missions ? all.map(missionItem) : []), ...(layers.sites ? sites : []),
      ...(layers.ice && places ? places.ice : []), ...(layers.zones && places ? places.zones : []), ...(layers.glaciers && places ? places.glaciers : []), ...(layers.names && places ? places.lands.slice(1) : []),
    ].filter((i, n) => !n || i.id !== chosen?.id)
    // The best known names get their place first, then the largest.
    // Light and dark areas are only patches of dust, so their names stay off the map.
    const names = layers.names && places && !mission ? places.names.filter((n) => n.id !== chosen?.id && !n.line.startsWith('Light')).map((n) => ({ n, u: unit(n.lon, n.lat), known: FAMOUS.includes(n.id) })).sort((a, b) => Number(b.known) - Number(a.known)) : []
    let covered: number[][] = []
    checked.current = 0
    const open = (s: Spot) => { if (s.items.length > 1) calls.current.onGroup(s.items); else calls.current.onItem(s.items[0]) }

    const draw = (key: string, spot: Spot, name: string, look: string, icon: string, bare: boolean) => {
      let el = made.get(key)
      if (!el) {
        el = document.createElement('button'); el.type = 'button'
        el.append(document.createElement('i'), document.createElement('span'))
        el.onclick = () => { const s = shown.get(key); if (s) open(s) }
        made.set(key, el); root.append(el)
      }
      const cls = `${look}${bare ? ' bare' : ''}`
      if (el.className !== cls) el.className = cls
      if (el.dataset.name !== name || el.dataset.icon !== icon) {
        el.dataset.name = name; el.dataset.icon = icon
        el.ariaLabel = spot.items.length > 1 ? `${spot.items.length} places close together: ${spot.items.slice(0, 4).map((i) => i.name).join(', ')}` : spot.items[0].name
        el.firstElementChild!.innerHTML = icon; el.lastElementChild!.textContent = name
      }
      el.style.transform = `translate(${spot.x}px, ${spot.y}px)`
      shown.set(key, spot)
    }

    link.current = (f) => {
      shown.clear()
      const spots: Spot[] = [], eye = unit(f.lon, f.lat), limit = 3396190 / (3396190 + f.range) - 0.1
      for (const i of list) {
        if (i.kind === 'land' && f.range > LANDS_FROM && i.id !== chosen?.id) continue
        if (i.id === 'base' && f.range < BASE_FROM) continue
        const u = unit(i.lon, i.lat)
        if (u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2] < limit) continue
        const p = f.at(i.lon, i.lat)
        if (!p) continue
        const near = spots.find((s) => Math.hypot(s.x - p[0], s.y - p[1]) < CLOSE)
        if (near) near.items.push(i); else spots.push({ items: [i], x: p[0], y: p[1] })
      }
      const now = performance.now()
      if (now - checked.current > 200) {
        const o = root.getBoundingClientRect(); checked.current = now
        covered = [...document.querySelectorAll(COVERS)].map((e) => e.getBoundingClientRect()).map((r) => [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top])
      }
      const taken = [...spots.map((s) => [s.x - 18, s.y - 17, s.x + 18, s.y + 17]), ...covered]
      const free = (l: number, t: number, r: number, b: number, own = -1) => l > 4 && r < f.width - 4 && taken.every((k, n) => n === own || r < k[0] || l > k[2] || b < k[1] || t > k[3])
      spots.forEach((s, n) => {
        if (covered.some((k) => s.x > k[0] && s.x < k[2] && s.y > k[1] && s.y < k[3])) return
        const first = s.items[0], many = s.items.length, name = many < 2 ? first.name : first.kind !== 'mission' && s.items.every((i) => i.kind === first.kind) ? `${many} ${MANY[first.kind]}` : `${first.name} +${many - 1}`
        const w = name.length * 7.4 + 16, sides = first.kind === 'glacier' ? [] : [s.x + 17, s.x - 17 - w], l = sides.find((x) => free(x, s.y - 12, x + w, s.y + 12, n)), room = l !== undefined
        if (room) taken.push([l, s.y - 12, l + w, s.y + 12])
        draw(first.id, s, name, `${first.id === 'base' ? 'base' : first.kind}${many > 1 ? ' many' : ''}${first.id === chosen?.id ? ' on' : ''}${room && l < s.x ? ' left' : ''}`, many > 1 ? String(many) : `<svg viewBox="0 0 24 24">${ICONS[lookOf(first)]}</svg>`, !room)
      })
      let count = 0
      // From far out only the best known and largest places are named.
      const most = f.range > 4e6 ? (f.width < 700 ? 5 : 9) : f.width < 700 ? 8 : 14, least = f.range > 4e6 ? 110 : 34
      const across = f.range * 2 * Math.tan(24 * RAD)
      for (const { n, u, known } of names) {
        if (count >= most) break
        const wide = (n.size! * 1000 * f.height) / across
        if (wide > f.height * 1.4) continue
        // They come largest first, so all the rest are too small as well.
        if (wide < (known ? 18 : least)) { if (known) continue; break }
        if (u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2] < limit) continue
        const p = f.at(n.lon, n.lat)
        if (!p) continue
        const w = n.name.length * 7.6 + 8, l = p[0] - w / 2
        if (!free(l, p[1] - 11, l + w, p[1] + 11)) continue
        taken.push([l, p[1] - 11, l + w, p[1] + 11]); count++
        draw(n.id, { items: [n], x: p[0], y: p[1] }, n.name, 'name', '', false)
      }
      for (const [key, el] of made) if (!shown.has(key)) { el.remove(); made.delete(key) }
    }
    calls.current.redraw()
    return () => { link.current = null; root.replaceChildren() }
  }, [layers, places, all, mission, chosen, lon, lat, link])
  useEffect(() => { checked.current = 0; calls.current.redraw() }, [panels])

  return <div className={off ? 'markers off' : 'markers'} ref={box} role="group" aria-label="Places on the map" />
}
