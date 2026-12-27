import { Fragment } from 'react'
import type { Ref } from '../explore/cite'

/** Links to where a fact comes from. */
export const From = ({ refs, what = 'Source' }: { refs: readonly Ref[]; what?: string }) => refs.length > 0 && (
  <p className="from">{what}: {refs.map(([url, text], i) => <Fragment key={url}>{i > 0 && ', '}<a href={url} target="_blank" rel="noreferrer">{text}</a></Fragment>)}</p>
)
