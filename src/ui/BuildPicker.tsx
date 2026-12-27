import { useEffect, useRef, useState } from 'react'
import { CATALOG, GROUPS, type Kind } from '../plan/catalog'
import { LINK_KINDS, LINKS, type LinkKind } from '../plan/links'
import { LAND_FIRST } from '../plan/store'
import { Icon } from './Icons'
import { Preview } from './Preview'

const PICTURES = import.meta.glob<string>('../plan/pictures/*.webp', { query: '?url&no-inline', import: 'default', eager: true })

/** The objects in one group, with a picture of each. Tapping one shows it up close first. Connect holds roads, cables and pipes. */
export function BuildPicker({ group, locked, onPick, onClose }: { group: string; /** Until a Starship has landed, there is no cargo to build with. */ locked: boolean; onPick: (k: Kind | LinkKind) => void; onClose: () => void }) {
  const list = group === 'Connect'
    ? LINK_KINDS.map((k) => ({ k, name: LINKS[k].name, picture: `line-${k}` }))
    : GROUPS.find((g) => g.name === group)!.kinds.map((k) => ({ k, name: CATALOG[k].name, picture: k }))
  const [open, setOpen] = useState<Kind | LinkKind | null>(null), grid = useRef<HTMLDivElement>(null), left = useRef<string | null>(null)
  // Another group, or an undo that takes away the last Starship, leads back to the list.
  const shown = list.find((o) => o.k === open && (!locked || o.k === 'starship'))
  useEffect(() => {
    if (shown || !left.current) return
    grid.current?.querySelector<HTMLElement>(`[data-kind="${left.current}"]`)?.focus()
    left.current = null
  }, [shown])
  const source = (picture: string) => PICTURES[`../plan/pictures/${picture}.webp`]
  if (shown) return <Preview kind={shown.k} picture={source(shown.picture)} onPlace={() => onPick(shown.k)} onBack={() => { left.current = shown.k; setOpen(null) }} onClose={onClose} />
  return (
    <section className="card" aria-label={`${group} objects`}>
      <div className="top"><h2>{group}</h2><button className="x" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
      {locked && <p>{LAND_FIRST}</p>}
      {locked && group !== 'Landing' && <div className="row"><button className="main" onClick={() => onPick('starship')}>Land a Starship</button></div>}
      <div className="picker" ref={grid}>
        {list.map(({ k, name, picture }) => (
          <button key={k} data-kind={k} onClick={() => setOpen(k)} disabled={locked && k !== 'starship'} aria-label={name}>
            <img src={source(picture)} alt="" width={96} height={70} />{name}
          </button>
        ))}
      </div>
    </section>
  )
}
