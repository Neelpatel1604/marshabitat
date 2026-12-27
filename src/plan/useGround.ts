import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Sources } from '../mars/sources'
import type { Placed } from './catalog'
import type { Ground, GroundOf } from './checks'
import { SiteGround } from './ground'
import type { Link } from './links'
import { course, type Profile } from './route'

const key = (p: Placed) => `${p.kind} ${p.lon} ${p.lat}`

/** One reader of ground heights for each map, so that tiles are shared. */
const sites = new WeakMap<Sources, SiteGround>()
export function siteOf(src: Sources) {
  let s = sites.get(src)
  if (!s) sites.set(src, (s = new SiteGround(src.heights, src.relief)))
  return s
}

/** Measures the ground under every object, and again whenever one moves. */
export function useGround(src: Sources | null, items: Placed[]): GroundOf {
  const site = useMemo(() => src && siteOf(src), [src])
  const known = useRef(new Map<string, Ground | null>())
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!site) return
    for (const p of items) {
      const k = key(p)
      if (known.current.get(k)) continue
      site.under(p).then((g) => { known.current.set(k, g); setCount((c) => c + 1) })
    }
  }, [site, items])
  // A new function each time something is measured, so that everything using it updates.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useCallback((p) => known.current.get(key(p)), [count])
}

/** Measures how steep every road is, and again whenever its path changes. undefined means not measured yet. */
export function useRoads(src: Sources | null, links: Link[], items: Placed[]): (l: Link) => Profile | null | undefined {
  const known = useRef(new Map<string, Profile | null>())
  const [count, setCount] = useState(0)
  const path = useCallback((l: Link) => course(l, items), [items])
  useEffect(() => {
    if (!src) return
    for (const l of links) {
      if (l.kind !== 'road') continue
      const c = path(l), k = JSON.stringify(c)
      if (known.current.get(k)) continue
      siteOf(src).road(c).then((p) => { known.current.set(k, p); setCount((n) => n + 1) })
    }
  }, [src, links, path])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useCallback((l) => known.current.get(JSON.stringify(path(l))), [count, path])
}
