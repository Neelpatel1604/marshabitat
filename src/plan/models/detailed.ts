/** Files for full detail. The phone version of the app is built without them, see vite.config.ts. */
export const large = import.meta.glob<string>('./surfaces/*.webp', { query: '?url&no-inline', import: 'default', eager: true })
export const full = import.meta.glob<string>('./*.full.bin', { query: '?url&no-inline', import: 'default', eager: true })
