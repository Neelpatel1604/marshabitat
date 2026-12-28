import { Composition } from 'remotion'
import { Demo, DEMO } from './Demo'
import { Intro } from './Intro'
import { FPS, LENGTH } from './script'
import { LENGTH as LONG } from './tour-script'
import { Tour } from './Tour'

export const Root = () => (
  <>
    <Composition id="Wide" component={Intro} durationInFrames={LENGTH} fps={FPS} width={1920} height={1080} />
    <Composition id="Tall" component={Intro} durationInFrames={LENGTH} fps={FPS} width={1080} height={1920} />
    <Composition id="TourWide" component={Tour} durationInFrames={LONG} fps={FPS} width={1920} height={1080} />
    <Composition id="TourTall" component={Tour} durationInFrames={LONG} fps={FPS} width={1080} height={1920} />
    <Composition id="Demo" component={Demo} durationInFrames={DEMO} fps={FPS} width={1920} height={1080} />
  </>
)
