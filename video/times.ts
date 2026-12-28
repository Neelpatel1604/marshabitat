/** Prints when the big moments of the longer video come, in frames, for the music. With "words", what the voice has to read. */
import { LENGTH, read, SCENES, TIMED } from './src/tour-script.ts'
const at = (id: string) => TIMED.find((s) => s.id === id)!, parts = at('parts'), last = at('end')
console.log(JSON.stringify(process.argv[2] === 'words' ? Object.fromEntries(SCENES.map((s) => [s.id, read(s)]))
  : [at('real').from, parts.from, at('grow').from, last.from, last.from + last.lines.at(-1)!.to + 8, LENGTH, ...parts.cuts.slice(1).map((c) => parts.from + c.from)]))
