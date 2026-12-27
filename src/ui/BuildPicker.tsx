import { CATALOG, GROUPS, type Kind } from '../plan/catalog'
import { LINK_KINDS, LINKS, type LinkKind } from '../plan/links'
import { LAND_FIRST } from '../plan/store'
import { Icon } from './Icons'

const PICTURES = import.meta.glob<string>('../plan/pictures/*.webp', { query: '?url&no-inline', import: 'default', eager: true })

/** The objects in one group, with a picture of each. Connect holds roads, cables and pipes. */
export function BuildPicker({ group, locked, onPick, onClose }: { group: string; /** Until a Starship has landed, there is no cargo to build with. */ locked: boolean; onPick: (k: Kind | LinkKind) => void; onClose: () => void }) {
  const list = group === 'Connect'
    ? LINK_KINDS.map((k) => ({ k, name: LINKS[k].name, picture: `line-${k}` }))
    : GROUPS.find((g) => g.name === group)!.kinds.map((k) => ({ k, name: CATALOG[k].name, picture: k }))
  return (
    <section className="card" aria-label={`${group} objects`}>
      <div className="top"><h2>{group}</h2><button className="x" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
      {locked && <p>{LAND_FIRST}</p>}
      {locked && group !== 'Landing' && <div className="row"><button className="main" onClick={() => onPick('starship')}>Land a Starship</button></div>}
      <div className="picker">
        {list.map(({ k, name, picture }) => (
          <button key={k} onClick={() => onPick(k)} disabled={locked && k !== 'starship'} aria-label={name}>
            <img src={PICTURES[`../plan/pictures/${picture}.webp`]} alt="" width={96} height={70} />{name}
          </button>
        ))}
      </div>
    </section>
  )
}
