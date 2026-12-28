/** One set of simple line drawings, 24 by 24. Kept as text, so that map markers can use them too. */
const line = (d: string) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
const dot = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="currentColor" stroke-width="2"/>`

export const ICONS = {
  explore: dot(12, 12, 9) + '<path d="m16 8-2.4 5.6L8 16l2.4-5.6z" fill="currentColor"/>',
  search: dot(10.5, 10.5, 6.5) + line('m15.5 15.5 5 5'),
  rover: dot(6, 18, 2.2) + dot(12.5, 18, 2.2) + dot(19, 18, 2.2) + line('M4 13h16v-2.5H4zM15 10.500V5m-2.500 0h5'),
  lander: line('M7 9h10l1.500 5h-13zM8 14l-3 6m11-6 3 6M3.500 20h3m11 0h3M12 9V4M9 4h6'),
  helicopter: line('M3 5h18M5 8h14M12 4v7M9.500 11h5v4h-5zM9.500 15l-3 5m8-5 3 5'),
  site: line('M6 21V4m0 0h11l-2.500 4L17 12H6'),
  base: line('M3 19h18M5 19v-3a7 7 0 0 1 14 0v3m-9 0v-4h4v4'),
  zone: dot(12, 12, 8.5) + '<circle cx="12" cy="12" r="2.500" fill="currentColor"/>',
  ice: line('M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500'),
  glacier: line('M5 5c4 0 3 5 7 5s3 9 7 9M4 10c3 0 2 5 5 5s2 4 4 4M11 4c4 0 3 5 8 6'),
  name: line('m3 19 6.500-11 4 6.500 2-3L21 19z'),
  sharp: line('M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5') + '<circle cx="12" cy="12" r="2.500" fill="currentColor"/>',
  layers: line('m12 4 9 5-9 5-9-5zM3.500 13.500 12 18.500l8.500-5'),
  sun: dot(12, 12, 4) + line('M12 3v1.500m0 15V21m9-9h-1.500m-15 0H3m15.400-6.400-1.100 1.100M6.700 17.300l-1.100 1.100m12.800 0-1.100-1.100M6.700 6.700 5.600 5.600'),
  planet: dot(12, 12, 6) + line('M6.500 14.500C3.500 16.500 2 18.200 2.700 19.200c1.100 1.600 6.300-.6 11.500-4.300s8.500-7.700 7.300-9.300c-.7-1-2.900-.6-5.500.6'),
  landing: line('M12 3c2.500 2 3.500 4.500 3.500 7.500V16h-7v-5.500C8.500 7.500 9.500 5 12 3zM8.500 12 6 15v3l2.500-2m7-4 2.500 3v3l-2.500-2M4 21h16'),
  living: line('M3 19h18M5 19v-3a7 7 0 0 1 14 0v3m-9 0v-4h4v4'),
  power: line('M13 3 5.500 13.500H11L10 21l8-11h-5.500z'),
  supplies: line('M12 3.500c3.500 4.300 5.500 7.300 5.500 10.200a5.500 5.500 0 0 1-11 0C6.500 10.800 8.500 7.800 12 3.500z'),
  robots: line('M6 9h12v9H6zM12 9V5m-2 0h4M3.500 12v3m17-3v3') + '<circle cx="9.800" cy="13" r="1.300" fill="currentColor"/><circle cx="14.200" cy="13" r="1.300" fill="currentColor"/>',
  connect: dot(5.5, 18.5, 2.5) + dot(18.5, 5.5, 2.5) + line('M8 18.500h6a3.500 3.500 0 0 0 0-7h-4a3.500 3.500 0 0 1 0-7h6'),
  walk: dot(12.5, 4.5, 1.8) + line('M12 9l-1.500 5.500L14 17l1.500 4M10.500 14.500 7.500 21M12 9 8.500 11 7.500 14M12 9l3 3 2.500.5'),
  route: dot(6, 18.5, 2) + line('M8 18.500h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h5') + '<path d="m13.500 3 5 3.500-5 3.500z" fill="currentColor"/>',
  undo: line('M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3'),
  redo: line('m16 5 4 4-4 4m4-4H10a6 6 0 0 0 0 12h3'),
  plus: line('M12 5v14M5 12h14'),
  minus: line('M5 12h14'),
  close: line('m6 6 12 12M18 6 6 18'),
  back: line('m14.500 5-7 7 7 7'),
  next: line('m9.500 5 7 7-7 7'),
  down: line('m5 9 7 7 7-7'),
  up: line('m5 15 7-7 7 7'),
}
export type IconName = keyof typeof ICONS
export const Icon = ({ name }: { name: IconName }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
