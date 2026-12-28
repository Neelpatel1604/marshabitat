"""Makes the soundtrack from nothing but sums, so nobody else owns any of it. 
Run: python video/music.py video/public/music.wav
For the longer video: node video/times.ts | python video/music.py video/public/music-tour.wav times"""
import json
import math
import sys
import wave

import numpy as np

SR, FPS = 44100, 30
DIVE, SHOW, APP, BASE, END, STOP = 165, 450, 930, 1380, 1590, 1800
CUTS = [534, 606, 666, 726, 786, 858]
if "times" in sys.argv:
    DIVE, SHOW, APP, BASE, END, STOP, *CUTS = json.load(sys.stdin)
LONG = STOP / FPS
N = int(SR * LONG)
t = np.arange(N) / SR
rng = np.random.default_rng(4)
at = lambda frame: frame / FPS
hz = lambda n: 440 * 2 ** ((n - 69) / 12)
dry, wet = np.zeros((N, 2)), np.zeros((N, 2))


def low(x, cut):
    """A soft low-pass. cut may be one number, in hertz."""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) / (1 + (f / cut) ** 4) ** .5, len(x))


def high(x, cut):
    return x - low(x, cut)


def put(x, start, gain=1.0, pan=0.0, send=.3):
    i = int(start * SR)
    x = x[:max(0, N - i)]
    both = np.stack([x * np.sqrt((1 - pan) / 2), x * np.sqrt((1 + pan) / 2)], 1) * gain * 1.4
    dry[i:i + len(x)] += both * (1 - send * .5)
    wet[i:i + len(x)] += both * send


def ramp(points):
    x, y = zip(*points)
    return np.interp(t, [at(p) for p in x], y)


# Chords last 3.2 s: D minor, B flat, F, C. The third opens up over the video.
CHORDS = [(38, 50, 57, 62, 65), (34, 50, 58, 62, 65), (41, 48, 57, 60, 65), (36, 48, 55, 64, 67)]
BAR = 3.2
start0 = at(SHOW) - BAR * math.ceil(at(SHOW) / BAR)
level = ramp([(0, 0), (60, .5), (DIVE, .7), (SHOW - 20, .95), (SHOW, .7), (APP, .72), (BASE, .9), (END, 1), (STOP - 80, .8), (STOP - 5, 0)])
for i in range(-1, int(LONG / BAR) + 2):
    s = start0 + i * BAR
    if s + BAR + 1.5 < 0 or s > LONG:
        continue
    chord, d = CHORDS[i % 4], int((BAR + 1.4) * SR)
    x = np.arange(d) / SR
    env = np.minimum(1, x / .9) * np.minimum(1, (BAR + 1.4 - x) / 1.4)
    for k, n in enumerate(chord):
        for cents, pan in ((-7, -.7), (0, 0), (8, .7)):
            f = hz(n) * 2 ** (cents / 1200)
            v = sum(np.sin(2 * np.pi * f * h * x + rng.uniform(0, 6)) / h ** 1.55 for h in range(1, 9)) * env
            a = max(0, int(-s * SR))
            v = v[a:]
            p = max(0.0, s)
            idx = min(N - 1, int((p + 1) * SR))
            put(v, p, (.050 if k else .085) * level[idx], pan * .8, .55)

# A soft plucked pattern, from the first machine to the end of the app part.
step = .2
for i in range(int((at(BASE) - at(SHOW)) / step)):
    s = at(SHOW) + i * step
    chord = CHORDS[int((s - start0) // BAR) % 4]
    n = chord[1:][[0, 2, 1, 3, 2, 3, 1, 2][i % 8]] + (12 if i % 8 in (3, 5) else 0)
    x = np.arange(int(.5 * SR)) / SR
    v = (np.sin(2 * np.pi * hz(n) * x) + .35 * np.sin(4 * np.pi * hz(n) * x) * np.exp(-x * 14)) * np.exp(-x * 8.5) * np.minimum(1, x / .004)
    put(v, s, .105 * (1 if i % 4 == 0 else .7) * (1.15 if s > at(APP) else 1), .5 * np.sin(i * .9), .45)

# Drums.
def kick(size=1.0):
    x = np.arange(int(.5 * SR)) / SR
    return np.sin(2 * np.pi * (44 * x + 9 * (1 - np.exp(-x * 26)))) * np.exp(-x * 8 / size)


def boom():
    """A deep hit for the big cuts."""
    x = np.arange(int(3.2 * SR)) / SR
    body = np.sin(2 * np.pi * (36 * x + 12 * (1 - np.exp(-x * 9)))) * np.exp(-x * 1.7)
    return body + low(rng.normal(0, 1, len(x)), 260) * np.exp(-x * 4) * 1.6


for i in range(int((at(BASE) - at(SHOW)) / .8)):
    put(kick(), at(SHOW) + i * .8, .42, 0, .05)
for i in range(int((at(BASE) - at(APP)) / .4)):
    x = np.arange(int(.09 * SR)) / SR
    put(high(rng.normal(0, 1, len(x)), 6500) * np.exp(-x * 60), at(APP) + (i + .5) * .4, .10, .25 * (-1) ** i, .2)
for f, g in ((DIVE, .35), (SHOW, .75), (APP, .5), (BASE, .6), (END, .75)):
    put(boom(), at(f), g, 0, .5)
for f in CUTS:
    x = np.arange(int(.9 * SR)) / SR
    put(low(rng.normal(0, 1, len(x)), 900) * np.exp(-x * 7) + np.sin(2 * np.pi * 52 * x) * np.exp(-x * 6), at(f), .30, 0, .5)

# Rising wind before the big moments.
for f, d, g in ((SHOW, 4.2, .26), (END, 2.6, .20), (APP, 1.4, .13)):
    x = np.arange(int(d * SR)) / SR
    n, k = rng.normal(0, 1, len(x)), x / d
    v = low(n, 500) * (1 - k) + (low(n, 5000) - low(n, 900)) * k
    put(v * k ** 2.4, at(f) - d, g, 0, .4)

# A large room, made of fading noise.
x = np.arange(int(3.4 * SR)) / SR
size = N + len(x)
for c in range(2):
    room = low(rng.normal(0, 1, len(x)), 4200) * np.exp(-x * 1.9)
    room /= np.sqrt((room ** 2).sum())
    dry[:, c] += np.fft.irfft(np.fft.rfft(wet[:, c], size) * np.fft.rfft(room, size), size)[:N] * .75
out = np.tanh(high(dry[:, 0], 24) * 1.0), np.tanh(high(dry[:, 1], 24) * 1.0)
out = np.stack(out, 1)
out *= np.minimum(1, (LONG - t) / 1.2)[:, None]
out *= .84 / np.abs(out).max()
print("loudness by part", [round(float(20 * np.log10(np.sqrt((out[int(at(a) * SR):int(at(b) * SR)] ** 2).mean()))), 1) for a, b in ((0, DIVE), (DIVE, SHOW), (SHOW, APP), (APP, BASE), (BASE, END), (END, STOP))])
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((out * 32767).astype("<i2").tobytes())
