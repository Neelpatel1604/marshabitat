interface Env { VITE_BUNDLED?: string; VITE_TILES?: string; VITE_TILES_URL?: string }

/**
 * Where the map tiles are. VITE_TILES=local, or nothing, is the folder next to the app. VITE_TILES=cloud is the
 * address in VITE_TILES_URL. The phone version always uses its own files.
 */
export function tilesUrl(env: Env): string {
  const url = env.VITE_TILES_URL?.trim().replace(/\/+$/, '')
  if (env.VITE_BUNDLED === '1' || env.VITE_TILES?.trim().toLowerCase() !== 'cloud') return './tiles'
  if (!url) throw new Error('VITE_TILES is cloud, but VITE_TILES_URL is empty. Put the address there, or set VITE_TILES=local.')
  // "tiles.example.com" without https:// would be read as a folder of this site.
  return /^(https?:\/\/|[./])/i.test(url) ? url : `https://${url}`
}

const { VITE_BUNDLED, VITE_TILES, VITE_TILES_URL } = import.meta.env
export const TILES = tilesUrl({ VITE_BUNDLED, VITE_TILES, VITE_TILES_URL })
