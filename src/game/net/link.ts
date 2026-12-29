/** A room code: 6 letters and digits, without 0, O, 1, I or L. */
const CODE = '([2-9A-HJKMNP-Z]{6})'
/** Reads the code from a link, from the part after #, or from a code that somebody typed. */
export function roomFrom(hash: string): string | null {
  const t = hash.trim().toUpperCase()
  return (t.match(new RegExp(`[#&]PLAY=${CODE}(?:&|$)`)) ?? t.match(new RegExp(`^${CODE}$`)))?.[1] ?? null
}
export const linkTo = (at: { origin: string; pathname: string }, code: string) => `${at.origin}${at.pathname}#play=${code}`
