/** Where the map tiles are: the folder next to the app, or VITE_TILES_URL. The phone version always uses its own. */
export function tilesUrl(env: { VITE_BUNDLED?: string; VITE_TILES_URL?: string }): string {
  const url = env.VITE_TILES_URL?.trim().replace(/\/+$/, '')
  if (!url || env.VITE_BUNDLED === '1') return './tiles'
  // "tiles.example.com" without https:// would be read as a folder of this site.
  return /^(https?:\/\/|[./])/i.test(url) ? url : `https://${url}`
}

export const TILES = tilesUrl({ VITE_BUNDLED: import.meta.env.VITE_BUNDLED, VITE_TILES_URL: import.meta.env.VITE_TILES_URL })
