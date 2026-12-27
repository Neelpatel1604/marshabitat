# Intro video

60 seconds, in 16:9 and 9:16. Words and timing live in `video/src/script.ts`. Run steps 1 to 3 from the main folder.

1. `python video/music.py video/public/music.wav` makes the music.
2. `blender --background --factory-startup --python video/blender/showcase.py -- data/video/studio <name> fast` draws a model shot.
3. Start the app, then `node video/film.mjs http://localhost:5173/ wide data/video/wide` films it. Use `tall` for 9:16.
4. In the `video` folder: `npm install`, `bash encode.sh`, then `npm run wide` and `npm run tall`.
