"""The soundtrack of the 30-second demo: music.py with the demo's cuts, one second longer at the front so that it begins at full sound.
Run: python video/demo-music.py"""
import json, math, os, subprocess, sys, wave
import numpy as np
here = os.path.dirname(os.path.abspath(__file__)); path = os.path.join(here, "public", "music-demo.wav")
times = [62, 108, 228, 768, 769, 900, 420, 492, 564, 636, 708]
subprocess.run([sys.executable, os.path.join(here, "music.py"), path, "times"], input=json.dumps([x + 30 for x in times]), text=True, check=True)
with wave.open(path) as w:
    sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), "<i2").reshape(-1, 2) / 32768
x = x[sr:sr * 31].copy(); x[:900] *= np.linspace(0, 1, 900)[:, None]
def loud(x):
    """Integrated loudness, as in BS.1770."""
    f = np.fft.rfftfreq(len(x), 1 / sr); z = np.exp(2j * np.pi * f / sr)
    def shelf(f0, q, g=None):
        k = math.tan(math.pi * f0 / sr); a = 1 + k / q + k * k; d = [1, 2 * (k * k - 1) / a, (1 - k / q + k * k) / a]
        if g is None: n = [1, -2, 1]
        else: h = 10 ** (g / 20); b = h ** .4996667741545416; n = [(h + b * k / q + k * k) / a, 2 * (k * k - h) / a, (h - b * k / q + k * k) / a]
        return (n[0] + n[1] / z + n[2] / z ** 2) / (d[0] + d[1] / z + d[2] / z ** 2)
    y = np.fft.irfft(np.fft.rfft(x, axis=0) * (shelf(1681.974450955533, .7071752369554196, 3.999843853973347) * shelf(38.13547087602444, .5003270373238773))[:, None], len(x), axis=0)
    p = np.array([(y[i:i + int(.4 * sr)] ** 2).mean(0).sum() for i in range(0, len(y) - int(.4 * sr) + 1, int(.1 * sr))])
    l = -.691 + 10 * np.log10(p + 1e-12); p = p[l > -70]; l = l[l > -70]; return -.691 + 10 * math.log10(p[l > -.691 + 10 * math.log10(p.mean()) - 10].mean())
def limit(x, top):
    """Turns the loudest moments down smoothly, a little ahead of time."""
    n = 220; need = np.minimum(1, top / np.maximum(np.abs(x).max(1), 1e-9)); pad = np.pad(need, n, mode="edge")
    low = np.lib.stride_tricks.sliding_window_view(pad, 2 * n + 1).min(1); g = np.convolve(np.pad(low, n, mode="edge"), np.hanning(2 * n + 1) / np.hanning(2 * n + 1).sum(), "valid"); return x * g[:, None]
gain = 1.0
for _ in range(6): y = limit(x * gain, 10 ** (-1.8 / 20)); gain *= 10 ** ((-14 - loud(y)) / 20)
up = np.fft.irfft(np.fft.rfft(y, axis=0), len(y) * 4, axis=0) * 4
print("loudness", round(loud(y), 2), "true peak", round(20 * math.log10(np.abs(up).max()), 2), "seconds", len(y) / sr)
with wave.open(path, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((y * 32767).astype("<i2").tobytes())
