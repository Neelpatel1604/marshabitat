/** Bases saved on the website, so that a link opens them on any device. The server is cloudflare/bases.js. */
const URL_ = '/api/bases'

const MESSAGES = {
  off: 'Saving online isn’t switched on here.',
  busy: 'Online saving is busy. Try again in a minute.',
  gone: 'That base isn’t online any more.',
  big: 'This base is too big to save online. Save it to a file instead.',
  refused: 'This browser can’t change that online base.',
  network: 'Couldn’t reach the website. Check your connection and try again.',
} as const
export type OnlineWhy = keyof typeof MESSAGES
export class OnlineError extends Error {
  readonly why: OnlineWhy
  constructor(why: OnlineWhy) { super(MESSAGES[why]); this.name = 'OnlineError'; this.why = why }
}

const WHY: Record<number, OnlineWhy> = { 403: 'refused', 404: 'gone', 413: 'big', 429: 'busy' }

async function ask(method: string, path = '', key = '', plan?: string): Promise<unknown> {
  let r: Response
  try {
    r = await fetch(URL_ + path, {
      method, cache: 'no-store', headers: { ...(plan !== undefined && { 'Content-Type': 'application/json' }), ...(key && { Authorization: `Bearer ${key}` }) },
      // Without the spaces and new lines of a file.
      body: plan === undefined ? undefined : JSON.stringify({ plan: JSON.parse(plan) }),
      signal: AbortSignal.timeout(20000),
    })
  } catch { throw new OnlineError('network') }
  // A site without the server part answers with its own page, or with nothing.
  const body: unknown = r.status === 204 ? null : await r.json().catch(() => undefined)
  if (r.ok && body !== undefined) return body
  const said = (body as { error?: string } | undefined)?.error
  throw new OnlineError(body === undefined || said === 'off' ? 'off' : WHY[r.status] ?? 'busy')
}
const at = (id: string) => `/${encodeURIComponent(id)}`

export const createOnline = (planText: string) => ask('POST', '', '', planText) as Promise<{ id: string; key: string }>
export async function readOnline(id: string): Promise<{ name: string; plan: string; updated: number }> {
  const b = await ask('GET', at(id)) as { name: string; plan: unknown; updated: number }
  return { ...b, plan: JSON.stringify(b.plan) }
}
export const updateOnline = async (id: string, key: string, planText: string): Promise<void> => { await ask('PUT', at(id), key, planText) }
export const deleteOnline = async (id: string, key: string): Promise<void> => { await ask('DELETE', at(id), key) }
