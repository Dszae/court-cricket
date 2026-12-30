"""Make every sound from noise and sine waves, so there is nothing to license.   python tools/make_sounds.py"""
import wave
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt

OUT, R = Path(__file__).resolve().parents[1] / 'assets/sound', 22050
rng = np.random.default_rng(4)
t = lambda s: np.arange(int(s * R)) / R
band = lambda x, a, b: sosfilt(butter(2, [a, b], 'band', fs=R, output='sos'), x)


def save(name, x, peak):
    x = x / abs(x).max() * peak
    with wave.open(str(OUT / f'{name}.wav'), 'wb') as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(R); f.writeframes((x * 32767).astype('<i2').tobytes())


a = t(.35); knock = sum(g * np.sin(2 * np.pi * f * a) * np.exp(-a * d) for f, g, d in ((410, 1, 38), (780, .7, 55), (1460, .5, 80), (2300, .3, 110)))
save('bat', knock + band(rng.normal(size=a.size), 900, 5000) * np.exp(-a * 160) * .9, .95)
a = t(.22); save('bounce', np.sin(2 * np.pi * (150 - 160 * a) * a) * np.exp(-a * 34) + band(rng.normal(size=a.size), 200, 1500) * np.exp(-a * 90) * .5, .6)
a = t(.7); rattle = sum(np.where(a > s, np.sin(2 * np.pi * f * (a - s)) * np.exp(-np.maximum(a - s, 0) * 30), 0) for s, f in ((0, 900), (.03, 1240), (.09, 760), (.17, 1050), (.27, 880)))
save('stumps', rattle + band(rng.normal(size=a.size), 700, 5000) * np.exp(-a * 60) * .6, .9)
a = t(3.2); crowd = sum(band(rng.normal(size=a.size), f, f * 1.5) * (1 + .5 * np.sin(2 * np.pi * r * a + p)) for f, r, p in ((420, 3.1, 0), (700, 4.3, 1), (1100, 5.2, 2), (1700, 2.7, 3)))
claps = np.zeros(a.size)
for s in rng.uniform(.1, 2.9, 150):
    i = int(s * R); n = min(400, a.size - i); claps[i:i + n] += band(rng.normal(size=400), 900, 4000)[:n] * np.exp(-np.arange(n) / 60) * rng.uniform(.3, 1)
save('cheer', (crowd * .5 + claps * 1.6) * np.minimum(a / .25, 1) * np.clip((3.2 - a) / 1.4, 0, 1), .8)
a = t(1.3); save('groan', sum(band(rng.normal(size=a.size), f, f * 1.35) for f in (230, 380, 610)) * np.minimum(a / .15, 1) * np.exp(-a * 2.6), .6)
