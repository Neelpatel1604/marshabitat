import { CATALOG, GROUPS, type Kind } from '../plan/catalog'

const PICTURES = import.meta.glob<string>('../plan/pictures/*.webp', { query: '?url&no-inline', import: 'default', eager: true })

/** The objects in one group, with a picture of each. */
export function BuildPicker({ group, onPick, onClose }: { group: string; onPick: (k: Kind) => void; onClose: () => void }) {
  return (
    <section className="card" aria-label={`${group} objects`}>
      <div className="top"><h2>{group}</h2><button className="x" onClick={onClose} aria-label="Close">×</button></div>
      <div className="picker">
        {GROUPS.find((g) => g.name === group)!.kinds.map((k) => (
          <button key={k} onClick={() => onPick(k)} aria-label={CATALOG[k].name}>
            <img src={PICTURES[`../plan/pictures/${k}.webp`]} alt="" width={96} height={70} />{CATALOG[k].name}
          </button>
        ))}
      </div>
    </section>
  )
}
