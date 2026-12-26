const files = (all: Record<string, string>) => Object.fromEntries(Object.entries(all).map(([k, v]) => [k.replace(/^.*\/|\.webp$/g, ''), v]))

/** One real picture for each mission, by its id. Made by pipeline/build_places.py. */
export const COVERS: Record<string, string | undefined> = files(import.meta.glob<string>('../explore/covers/*.webp', { query: '?url&no-inline', import: 'default', eager: true }))
/** Mars Trek's own pictures of the land around Jezero. */
export const LANDS: Record<string, string | undefined> = files(import.meta.glob<string>('../explore/lands/*.webp', { query: '?url&no-inline', import: 'default', eager: true }))
/** Views of well-known places and base sites, taken from this map. Made by scripts/places.mjs. */
export const VIEWS: Record<string, string | undefined> = files(import.meta.glob<string>('../explore/views/*.webp', { query: '?url&no-inline', import: 'default', eager: true }))
