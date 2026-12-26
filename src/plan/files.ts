import { planText, type Plan } from './store'

interface Downloads { save(r: { filename: string; data: string }): Promise<unknown> }
type Host = { use?: (name: string) => Promise<unknown> }
const host = typeof window === 'undefined' ? undefined : (window as unknown as { claude?: Host }).claude
/** Inside Claude a page can't start a download itself and has to ask. The answer can take a while, so ask early. */
const asked: Promise<Downloads | null> | null = host?.use ? host.use('downloads').then((d) => d as Downloads | null, () => null) : null

export const fileName = (p: Plan) => `mars-plan${p.name ? `-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}` : ''}.json`.replace('-.json', '.json')

/** Offers the plan as a file. 'cant' means this page can't save files here. */
export async function saveFile(p: Plan): Promise<'saved' | 'declined' | 'cant'> {
  const filename = fileName(p), data = planText(p)
  if (asked) {
    const d = await Promise.race([asked, new Promise<null>((r) => setTimeout(() => r(null), 4000))])
    if (!d) return 'cant'
    try { await d.save({ filename, data }); return 'saved' } catch (e) { return ['declined', 'rate_limited'].includes((e as { code?: string }).code ?? '') ? 'declined' : 'cant' }
  }
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' })), a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return 'saved'
}
