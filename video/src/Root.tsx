import { Composition } from 'remotion'
import { Intro } from './Intro'
import { FPS, LENGTH } from './script'

export const Root = () => (
  <>
    <Composition id="Wide" component={Intro} durationInFrames={LENGTH} fps={FPS} width={1920} height={1080} />
    <Composition id="Tall" component={Intro} durationInFrames={LENGTH} fps={FPS} width={1080} height={1920} />
  </>
)
