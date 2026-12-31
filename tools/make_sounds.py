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
a = t(.16); save('edge', sum(g * np.sin(2 * np.pi * f * a) * np.exp(-a * d) for f, g, d in ((1750, 1, 95), (2900, .7, 130), (720, .4, 70))) + band(rng.normal(size=a.size), 2000, 7000) * np.exp(-a * 220) * .7, .7)
a = t(.4); save('wall', np.sin(2 * np.pi * 92 * a) * np.exp(-a * 22) + band(rng.normal(size=a.size), 90, 900) * np.exp(-a * 38) * .9, .75)
a = t(.9); save('roll', band(rng.normal(size=a.size), 120, 700) * (1 + .4 * np.sin(2 * np.pi * 13 * a)) * np.minimum(a / .08, 1) * np.exp(-a * 3.2), .3)
a = t(.2); save('catch', band(rng.normal(size=a.size), 250, 2600) * np.exp(-a * 55) + np.sin(2 * np.pi * 190 * a) * np.exp(-a * 45) * .8, .85)
a = t(.28); save('whoosh', band(rng.normal(size=a.size), 500, 2400) * np.sin(np.pi * a / .28) ** 3, .3)
a = t(.05); save('tap', np.sin(2 * np.pi * 880 * a) * np.exp(-a * 90), .35)
bell = lambda f, s, n: np.where(n > s, (np.sin(2 * np.pi * f * (n - s)) + .4 * np.sin(4 * np.pi * f * (n - s)) + .15 * np.sin(6 * np.pi * f * (n - s))) * np.exp(-np.maximum(n - s, 0) * 5) * np.minimum(np.maximum(n - s, 0) / .006, 1), 0)
a = t(1.1); save('four', sum(bell(f, s, a) for f, s in ((392, 0), (523.25, .11), (659.25, .22))), .55)
a = t(1.7); save('six', sum(bell(f, s, a) for f, s in ((392, 0), (523.25, .1), (659.25, .2), (783.99, .3), (1046.5, .42), (1318.5, .42))), .6)
# A quiet campus afternoon: far voices, wind that comes and goes in the leaves, mynas, traffic on the ring road and a horn now and then. The end fades into the start, so it loops.
def loop(x, s): n = int(s * R); k = np.linspace(0, 1, n); x[:n] = x[:n] * k + x[-n:] * (1 - k); return x[:-n]
a = t(13); air = band(rng.normal(size=a.size), 90, 420) * .5 + sum(band(rng.normal(size=a.size), f, f * 1.4) * np.clip(np.sin(2 * np.pi * r * a + p), 0, 1) ** 2 * .35 for f, r, p in ((320, .31, 0), (560, .23, 2), (820, .41, 4)))
for s in (1.2, 1.45, 4.8, 7.1, 7.3, 7.52, 10.6): n = np.clip(a - s, 0, .14); air += np.sin(2 * np.pi * (3100 * n + 4200 * n * n)) * np.sin(np.pi * n / .14) ** 2 * .35
own = np.random.default_rng(9); gust = np.clip(np.sin(2 * np.pi * a / 13 - 1) * .5 + .3 * np.sin(2 * np.pi * a / 5.2) + .5, .1, 1.3); air += band(own.normal(size=a.size), 1400, 5200) * gust ** 2 * .5 + band(own.normal(size=a.size), 45, 110) * .5
for s, f in ((2.6, 2300), (2.78, 2700), (2.95, 2200), (6.1, 1900), (6.24, 2500), (9.4, 2600), (9.55, 2100), (9.72, 2750)): n = np.clip(a - s, 0, .11); air += np.sin(2 * np.pi * (f * n + 260 / 40 * np.sin(2 * np.pi * 40 * n) / (2 * np.pi))) * np.sin(np.pi * n / .11) ** 2 * .16
for s in (5.3, 5.62): n = np.clip(a - s, 0, .2); air += (np.sin(2 * np.pi * 415 * n) + .7 * np.sin(2 * np.pi * 523 * n)) * np.sin(np.pi * n / .2) ** .5 * .035
save('campus', loop(air, 1), .3)
# Menu music: hand drum and plucked string in D, 100 beats a minute, four bars twice.
beat = .6; bars = 8; a = t(beat * 4 * bars); song = np.zeros(a.size)
def put(x, s): i = int(s * R); n = min(len(x), song.size - i); song[i:i + n] += x[:n]; rest = len(x) - n; song[:max(0, rest)] += x[n:]
def pluck(f, s=1.4):
    n = int(R / f); line = rng.uniform(-1, 1, n); out = np.empty(int(s * R))
    for i in range(out.size): out[i] = line[i % n]; line[i % n] = .497 * (line[i % n] + line[(i + 1) % n])
    return out
q = t(.5); low = np.sin(2 * np.pi * (72 + 40 * np.exp(-q * 30)) * q) * np.exp(-q * 9); high = (np.sin(2 * np.pi * 335 * q) + .5 * np.sin(2 * np.pi * 502 * q)) * np.exp(-q * 32) + band(rng.normal(size=q.size), 2000, 6000) * np.exp(-q * 160) * .3
D = {'D': 146.83, 'E': 164.81, 'F#': 185, 'A': 220, 'B': 246.94, 'd': 293.66, 'e': 329.63, 'f#': 369.99, 'a': 440}; tune = ['D A d A f# d A d', 'B d f# d e d B A', 'E B e B d e B A', 'A e a e f# e d B']
for b in range(bars):
    at = b * 4 * beat
    for i, n in enumerate(tune[b % 4].split()): put(pluck(D[n]) * (.42 if i % 4 else .55), at + i * beat / 2)
    for i in (0, 3, 4, 7): put(low * (.8 if i in (0, 4) else .45), at + i * beat / 2)
    for i in (1, 2, 3, 5, 6, 6.5, 7): put(high * (.3 if i % 1 == 0 else .18), at + i * beat / 2)
save('music', song, .5)

# Added for the full match. Left and right versions stand in for position, because expo-audio can't pan.
def sides(name, x, peak):
    lag = int(.0005 * R); far = np.concatenate([np.zeros(lag), x[:-lag]]) * .3
    for end, pair in (('l', (x, far)), ('r', (far, x))):
        both = np.stack(pair, 1); both = both / abs(both).max() * peak
        with wave.open(str(OUT / f'{name}-{end}.wav'), 'wb') as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(R); f.writeframes((both * 32767).astype('<i2').tobytes())


def load(name):
    with wave.open(str(OUT / f'{name}.wav'), 'rb') as f: return np.frombuffer(f.readframes(f.getnframes()), '<i2') / 32767


sides('wall', load('wall'), .75); sides('catch', load('catch'), .85)
a = t(.9); save('rim', sum(g * np.sin(2 * np.pi * f * a) * np.exp(-a * d) for f, g, d in ((523, 1, 6), (1187, .6, 8), (1911, .4, 11), (2790, .25, 15))) + band(rng.normal(size=a.size), 800, 4000) * np.exp(-a * 120) * .8, .6)
a = t(.12); save('step', band(rng.normal(size=a.size), 120, 900) * np.exp(-a * 70) + np.sin(2 * np.pi * 85 * a) * np.exp(-a * 60) * .7, .35)
sides('step', load('step'), .35)
own = np.random.default_rng(12); a = t(.75); links = np.zeros(a.size)       # wire netting: a soft thump, then the links shaking against the posts
for s in own.exponential(.09, 70): i = int(s * R); n = min(500, a.size - i); links[i:i + n] += (np.sin(2 * np.pi * own.uniform(1700, 4600) * a[:n]) * np.exp(-a[:n] * 130) * own.uniform(.2, 1) * np.exp(-s * 5)) if n > 0 else 0
save('fence', links + np.sin(2 * np.pi * 120 * a) * np.exp(-a * 28) * 1.2 + band(own.normal(size=a.size), 900, 3800) * np.exp(-a * 14) * .5, .6)
a = t(.45); save('board', sum(g * np.sin(2 * np.pi * f * a) * np.exp(-a * d) for f, g, d in ((138, 1, 16), (297, .6, 24), (512, .3, 40))) + band(own.normal(size=a.size), 300, 2400) * np.exp(-a * 80) * .6, .8)
