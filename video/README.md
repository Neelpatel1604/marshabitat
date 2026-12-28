# Intro video

60 seconds, in 16:9 and 9:16. Words and timing live in `video/src/script.ts`. Run steps 1 to 3 from the main folder.

1. `python video/music.py video/public/music.wav` makes the music.
2. `blender --background --factory-startup --python video/blender/showcase.py -- data/video/studio <name> fast` draws a model shot.
3. Start the app, then `node video/film.mjs http://localhost:5173/ wide data/video/wide` films it. Use `tall` for 9:16.
4. In the `video` folder: `npm install`, `bash encode.sh`, then `npm run wide` and `npm run tall`.

## The longer video

About 2 minutes 18 seconds, with a voice. Words, order and lengths live in `video/src/tour-script.ts`.

1. Draw every model named there with step 2 above.
2. Start the app, then `node video/film-tour.mjs http://localhost:5173/ wide data/video/tour-wide`. Use `tall` and `tour-tall` for 9:16. Finished pictures are kept, so it can stop and go on.
3. In the `video` folder: `bash encode.sh`. Put four pictures cut from the scenes in `public/cards`: `maps`, `ice`, `landing-sites` and `rover-paths`, all `.jpg`.
4. For the voice, from the main folder: `node video/times.ts words | python video/voice.py <folder with the Kokoro files>`. It also writes how long each sentence takes to `src/voice.ts`, and every scene follows that.
5. For the music, from the main folder: `node video/times.ts | python video/music.py video/public/music-tour.wav times`.
6. In the `video` folder: `npm run tour` and `npm run tour-tall`.

## The 30-second demo

Captions and music, no voice. Words and cuts are in `video/src/Demo.tsx`. It uses the shots of the longer video.

1. From the main folder: `python video/demo-music.py`.
2. In the `video` folder: `npm run demo`.
