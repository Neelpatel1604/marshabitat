import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Sources } from '../mars/sources'
import type { Placed } from './catalog'
import type { Ground, GroundOf } from './checks'
import { SiteGround } from './ground'

const key = (p: Placed) => `${p.kind} ${p.lon} ${p.lat}`

/** Measures the ground under every object, and again whenever one moves. */
export function useGround(src: Sources | null, items: Placed[]): GroundOf {
  const site = useMemo(() => src && new SiteGround(src.heights), [src])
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
