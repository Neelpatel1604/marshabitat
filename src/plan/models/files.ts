/** Phones get smaller pictures and lighter models. The phone version of the app holds only those. */
export const LIGHT = import.meta.env.VITE_BUNDLED === '1' || innerWidth < 800

const small = import.meta.glob<string>('./surfaces/small/*.webp', { query: '?url&no-inline', import: 'default', eager: true })
const light = import.meta.glob<string>('./*.{mid,far}.bin', { query: '?url&no-inline', import: 'default', eager: true })
const large = import.meta.glob<string>('./surfaces/*.webp', { query: '?url&no-inline', import: 'default', eager: true })
const full = import.meta.glob<string>('./*.full.bin', { query: '?url&no-inline', import: 'default', eager: true })

// Objects that still wait for their new model.
const old = import.meta.glob<string>('./*.glb', { query: '?url&no-inline', import: 'default', eager: true })

const byName = (files: Record<string, string>) => Object.fromEntries(Object.entries(files).map(([k, v]) => [k.split('/').pop()!.replace('.webp', ''), v]))
export const PICTURES = byName(LIGHT ? small : large)

/** 0 is for close up, 1 for the middle distance, 2 for far away. */
export const modelFile = (name: string, level: number) => (level ? light[`./${name}.${level === 1 ? 'mid' : 'far'}.bin`] : full[`./${name}.full.bin`]) ?? old[`./${name}.glb`]
