"""Reads the script of the longer video aloud, one file for each sentence, with the free Kokoro voice (Apache 2.0).

Needs kokoro-onnx, kokoro-v1.0.onnx and voices-v1.0.bin. Run: node video/times.ts words | python video/voice.py <folder with the two files> [voice] [speed]
"""
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

HERE = Path(__file__).resolve().parent
folder, voice, speed = Path(sys.argv[1]), (sys.argv[2:3] or ["af_heart"])[0], float((sys.argv[3:4] or [1])[0])
out = HERE / "public" / "voice"
out.mkdir(parents=True, exist_ok=True)
kokoro, times = Kokoro(str(folder / "kokoro-v1.0.onnx"), str(folder / "voices-v1.0.bin")), {}
for scene, lines in json.loads(sys.stdin.buffer.read().decode("utf-8")).items():
    times[scene] = []
    for i, text in enumerate(lines):
        x, rate = kokoro.create(text, voice=voice, speed=speed, lang="en-us")
        loud = np.flatnonzero(np.abs(x) > .01)
        x = x[max(0, loud[0] - rate // 50):loud[-1] + rate // 12]      # without the silence around it
        x = x * (.09 / np.sqrt((x ** 2).mean()))                       # every sentence equally loud
        x = np.clip(x, -.97, .97)
        n = rate // 100
        x[:n] *= np.linspace(0, 1, n); x[-n * 3:] *= np.linspace(1, 0, n * 3)
        sf.write(out / f"{scene}-{i}.wav", x, rate)
        times[scene].append(round(len(x) / rate, 2))
        print(scene, i, times[scene][-1], text)
rows = "\n".join(f"  {k}: {json.dumps(v)}," for k, v in times.items())
(HERE / "src" / "voice.ts").write_text("/** How long each spoken sentence takes, in seconds. Written by video/voice.py. Empty means no voice. */\nexport const VOICE: Record<string, number[]> = {\n" + rows + "\n}\n", encoding="utf-8", newline="\n")
