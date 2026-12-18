#!/usr/bin/env python3
"""
Corazón del planeta (gran jefe final, mundo 13) — arte PROVISIONAL por código hasta que Pat dibuje el suyo.
Genera static/assets/jefes/corazon1.png (coraza de piedra), corazon2.png (coraza de naves), corazon3.png (caramelo y núcleo).
Misma silueta en las 3 fases (esfera de 96 px, ×3 sin suavizar). Uso: python3 arte/generar_corazon_provisional.py
"""
import os, math, random
import numpy as np
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "static", "assets", "jefes")
N = 96; R = 44; C = N / 2
yy, xx = np.mgrid[0:N, 0:N] + 0.5
dx, dy = (xx - C) / R, (yy - C) / R
d = np.sqrt(dx ** 2 + dy ** 2)
inside = d <= 1
edge = inside & (d > 0.93)
shade = np.clip(1.15 - 0.55 * (dx * 0.5 + dy * 0.8 + 0.6) * 0.8 - 0.35 * d ** 3, 0.35, 1.2)   # luz arriba a la izquierda

def hexc(h): return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], float)
def put(img, mask, col): img[mask] = col
def eyes(img, col, glow):
    for ex in (-13, 13):
        m = ((xx - (C + ex)) / 6) ** 2 + ((yy - (C - 16)) / 3.2) ** 2 <= 1
        g = ((xx - (C + ex)) / 8) ** 2 + ((yy - (C - 16)) / 5) ** 2 <= 1
        put(img, g & inside, glow); put(img, m, col)
        put(img, ((xx - (C + ex)) / 2) ** 2 + ((yy - (C - 16)) / 1.6) ** 2 <= 1, hexc(0xffffff))

random.seed(7)
pts = np.array([(random.uniform(4, N - 4), random.uniform(4, N - 4)) for _ in range(34)])
dist = np.stack([np.hypot(xx - px, yy - py) for px, py in pts], -1)
srt = np.sort(dist, -1); cell = np.argmin(dist, -1)
seam = (srt[..., 1] - srt[..., 0]) < 1.6

def finish(img, name):
    img = np.clip(img, 0, 255).astype(np.uint8)
    a = np.where(inside, 255, 0).astype(np.uint8)
    out = Image.fromarray(np.dstack([img, a]), "RGBA").resize((N * 3, N * 3), Image.NEAREST)
    out.save(os.path.join(OUT, name)); print(name)

# fase 1: piedra con grietas de lava
img = np.zeros((N, N, 3))
tone = np.array([random.uniform(0.85, 1.1) for _ in pts])[cell]
img[:] = hexc(0x5a5660) * (shade * tone)[..., None]
put(img, inside & seam, hexc(0xff7a1a)); put(img, inside & seam & (srt[..., 1] - srt[..., 0] < 0.7), hexc(0xffd06a))
put(img, edge, hexc(0x221e26))
eyes(img, hexc(0xff8a2a), hexc(0x7a2a10))
finish(img, "corazon1.png")

# fase 2: placas de nave, circuitos celestes y turbina naranja
img = np.zeros((N, N, 3))
img[:] = hexc(0x4a4e58) * shade[..., None]
rings = inside & (np.abs(d * 6 % 1 - 0.5) < 0.07)
put(img, rings, hexc(0x2a2d34))
spokes = inside & (np.abs(((np.arctan2(dy, dx) / (2 * math.pi) * 12) % 1) - 0.5) < 0.05) & (d > 0.35)
put(img, spokes, hexc(0x2a2d34))
circ = inside & (np.abs(d * 6 % 1 - 0.5) > 0.42) & (np.abs(((np.arctan2(dy, dx) / (2 * math.pi) * 24) % 1) - 0.5) < 0.04)
put(img, circ & (d > 0.45), hexc(0x6fd6ff))
t = d < 0.32; put(img, t, hexc(0x3a2a20)); put(img, (d < 0.27) & (np.abs(((np.arctan2(dy, dx) / (2 * math.pi) * 10) % 1) - 0.5) < 0.2), hexc(0xe07a2a))
put(img, d < 0.1, hexc(0xffd06a))
put(img, edge, hexc(0x1a1c22))
eyes(img, hexc(0xff3a3a), hexc(0x5a1010))
finish(img, "corazon2.png")

# fase 3: coraza rota con caramelo rosado que chorrea y el núcleo rojo expuesto
img = np.zeros((N, N, 3))
img[:] = hexc(0x3a3036) * (shade * tone)[..., None]
drip = inside & ((yy - C) / R < -0.15 + 0.22 * np.sin(xx / 4.5) + 0.12 * np.sin(xx / 1.7))
put(img, drip, hexc(0xf6a8c8) * shade[drip][..., None] if False else hexc(0xf6a8c8))
put(img, drip & (dy < -0.75), hexc(0xffe0ee))
rng = np.random.default_rng(3)
for _ in range(40):
    px, py = rng.integers(10, N - 10, 2)
    if inside[py, px] and drip[py, px]:
        img[py, px:px + 2] = hexc(int(rng.choice([0x6fd6ff, 0xffe066, 0x9dff6b, 0xc06aff])))
core = (((xx - C) / 13) ** 2 + ((yy - (C + 16)) / 14) ** 2) <= 1
put(img, (((xx - C) / 17) ** 2 + ((yy - (C + 16)) / 18) ** 2 <= 1) & inside, hexc(0x8a1020))
put(img, core, hexc(0xe0344f)); put(img, core & (xx < C - 2) & (yy < C + 12), hexc(0xff8a9a))
put(img, inside & seam & ~drip & ~core, hexc(0xff4a8a))
put(img, edge, hexc(0x24161e))
eyes(img, hexc(0xff4ad8), hexc(0x6a1050))
teeth = (np.abs(yy - (C - 6)) < 2.5) & (np.abs(xx - C) < 14) & ((xx.astype(int) // 3) % 2 == 0)
put(img, teeth, hexc(0xffffff))
finish(img, "corazon3.png")
