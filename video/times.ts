/** Prints when the big moments of the longer video come, in frames, for the music. */
import { LENGTH, TIMED } from './src/tour-script.ts'
const at = (id: string) => TIMED.find((s) => s.id === id)!, parts = at('parts'), last = at('curious')
console.log(JSON.stringify([at('real').from, parts.from, at('grow').from, last.from, last.from + last.lines.at(-1)!.to + 8, LENGTH, ...parts.cuts.slice(1).map((c) => parts.from + c.from)]))
