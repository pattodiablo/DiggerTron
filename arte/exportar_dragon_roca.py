#!/usr/bin/env python3
"""
Exporta arte/dragonRoca.png (dragón de roca de Pat, pixel art sobre verde croma) -> static/assets/jefes/:
  dragonRoca.png         dragón completo (fondo transparente): medidas, grietas y trozos
  dragonRoca_cuerpo.png  cuerpo sin alas ni cola (mismo lienzo)
  dragonRoca_patas.png   alas y cola (mismo lienzo)
  dragonRoca_patas.json  rectángulo, pivote y tipo ("wing"/"tail") de cada pieza
Las alas y la cola se separan con polígonos a mano (en px del arte ya reducido, 182×330 aprox.).
Uso (desde la raíz): python3 arte/exportar_dragon_roca.py
Requiere Pillow y numpy.
"""
import json, os
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "arte", "dragonRoca.png")
OUT = os.path.join(ROOT, "static", "assets", "jefes")
NAME = "dragonRoca"
DOWN = 4

a = np.asarray(Image.open(SRC).convert("RGB")).astype(np.float32)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
green = g - np.maximum(r, b)
alpha = np.clip((110 - green) / 60, 0, 1)
edge = alpha < 1
g2 = np.where(edge | (green > 25), np.minimum(g, np.maximum(r, b) + 8), g)
rgb = np.stack([r, g2, b], -1)
H, W = alpha.shape
h, w = H // DOWN, W // DOWN
pm = (rgb * alpha[..., None])[:h * DOWN, :w * DOWN].reshape(h, DOWN, w, DOWN, 3).mean((1, 3))
al = alpha[:h * DOWN, :w * DOWN].reshape(h, DOWN, w, DOWN).mean((1, 3))
solid = al > 0.55
col = np.where(solid[..., None], pm / np.maximum(al, 1e-3)[..., None], 0)
col[..., 1] = np.minimum(col[..., 1], np.maximum(col[..., 0], col[..., 2]) + 6)

ys, xs = np.nonzero(solid)
M = 2
y0, y1, x0, x1 = max(ys.min() - M, 0), min(ys.max() + M + 1, h), max(xs.min() - M, 0), min(xs.max() + M + 1, w)
solid, col = solid[y0:y1, x0:x1], col[y0:y1, x0:x1]
h, w = solid.shape
cx = w / 2


def poly_mask(pts):
    im = Image.new("L", (w, h), 0)
    ImageDraw.Draw(im).polygon(pts, fill=255)
    return np.asarray(im) > 0


def keep_biggest(m):
    # solo el trozo más grande (las astillas de brazo/pata que caen en el polígono vuelven al cuerpo)
    from collections import deque
    lab = np.zeros(m.shape, int); n = 0; sizes = [0]
    for y, x in zip(*np.nonzero(m)):
        if lab[y, x]: continue
        n += 1; lab[y, x] = n; q = deque([(y, x)]); c = 0
        while q:
            cy, cx2 = q.popleft(); c += 1
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ny, nx = cy + dy, cx2 + dx
                    if 0 <= ny < m.shape[0] and 0 <= nx < m.shape[1] and m[ny, nx] and not lab[ny, nx]:
                        lab[ny, nx] = n; q.append((ny, nx))
        sizes.append(c)
    return lab == int(np.argmax(sizes))


# ala izquierda (y su espejo); la cola desde la cadera
WING_L = [(0, 76), (32, 76), (58, 121), (61, 150), (46, 165), (31, 170), (29, 212), (0, 212)]
WING_R = [(w - 1 - x, y) for x, y in WING_L]
TAIL_Y = 236
parts = [
    ("wing", -1, poly_mask(WING_L), (58, 132)),
    ("wing", 1, poly_mask(WING_R), (w - 1 - 58, 132)),
    ("tail", 1, None, (cx, TAIL_Y)),
]
legs = np.zeros_like(solid)
info = []
for kind, side, m, (px, py) in parts:
    if m is None:
        m = np.zeros_like(solid); m[TAIL_Y:, :] = True
    m = keep_biggest(m & solid)
    legs |= m
    yy, xx = np.nonzero(m)
    info.append(dict(x=int(xx.min()), y=int(yy.min()), w=int(xx.max() - xx.min() + 1), h=int(yy.max() - yy.min() + 1),
                     px=round(float(px) + 0.5, 1), py=round(float(py) + 0.5, 1), side=side, mode=kind))
body = solid & ~legs


def save(mask, name):
    out = np.zeros((h, w, 4), np.uint8)
    out[..., :3] = np.clip(col, 0, 255).astype(np.uint8)
    out[..., 3] = np.where(mask, 255, 0)
    out[~mask, :3] = 0
    Image.fromarray(out, "RGBA").save(os.path.join(OUT, name))


os.makedirs(OUT, exist_ok=True)
save(solid, f"{NAME}.png")
save(body, f"{NAME}_cuerpo.png")
save(legs, f"{NAME}_patas.png")
json.dump({"w": w, "h": h, "legs": info}, open(os.path.join(OUT, f"{NAME}_patas.json"), "w"), indent=1)
print(f"{w}x{h}, piezas: {[i['mode'] for i in info]}")
