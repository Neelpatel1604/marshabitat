import { CATALOG, GROUPS, type Kind } from '../plan/catalog'
import { LINK_KINDS, LINKS, type LinkKind } from '../plan/links'
import { Icon } from './Icons'

const PICTURES = import.meta.glob<string>('../plan/pictures/*.webp', { query: '?url&no-inline', import: 'default', eager: true })

/** The objects in one group, with a picture of each. Connect holds roads, cables and pipes. */
export function BuildPicker({ group, onPick, onClose }: { group: string; onPick: (k: Kind | LinkKind) => void; onClose: () => void }) {
  const list = group === 'Connect'
    ? LINK_KINDS.map((k) => ({ k, name: LINKS[k].name, picture: `line-${k}` }))
    : GROUPS.find((g) => g.name === group)!.kinds.map((k) => ({ k, name: CATALOG[k].name, picture: k }))
  return (
    <section className="card" aria-label={`${group} objects`}>
      <div className="top"><h2>{group}</h2><button className="x" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
      <div className="picker">
        {list.map(({ k, name, picture }) => (
          <button key={k} onClick={() => onPick(k)} aria-label={name}>
            <img src={PICTURES[`../plan/pictures/${picture}.webp`]} alt="" width={96} height={70} />{name}
          </button>
        ))}
      </div>
    </section>
  )
}
