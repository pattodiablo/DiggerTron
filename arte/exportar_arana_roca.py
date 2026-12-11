#!/usr/bin/env python3
"""
Exporta arte/aranaRoca.jpg (pixel art sobre verde croma, JPEG) -> static/assets/jefes/:
  aranaRoca.png         araña completa (fondo transparente), para trozos/medidas
  aranaRoca_cuerpo.png  solo cuerpo (mismo lienzo)
  aranaRoca_patas.png   solo patas (mismo lienzo)
  aranaRoca_patas.json  rectángulo y pivote (unión con el cuerpo) de cada pata, para animarlas
Quita el verde con un margen para el halo de compresión (y lo "des-tiñe" en los bordes).
Uso (desde la raíz): python3 arte/exportar_arana_roca.py [entrada] [carpeta_salida] [nombre] [radio_cuerpo]
  Sirve también para otros bichos con patas: p. ej. el tardígrado
  python3 arte/exportar_arana_roca.py arte/tardigradoRoca.png static/assets/jefes tardigradoRoca 12
Requiere Pillow y numpy.
"""
import json, os, sys
from collections import deque
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "arte", "aranaRoca.jpg")
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "static", "assets", "jefes")
NAME = sys.argv[3] if len(sys.argv) > 3 else "aranaRoca"
RAD = int(sys.argv[4]) if len(sys.argv) > 4 else 7      # más grande = patas más gruesas se separan del cuerpo
DOWN = 4          # el JPEG viene con píxeles de ~8 px: se deja a la mitad de esa resolución


def shift(m, dx, dy):
    o = np.zeros_like(m)
    h, w = m.shape
    o[max(dy, 0):h + min(dy, 0), max(dx, 0):w + min(dx, 0)] = m[max(-dy, 0):h + min(-dy, 0), max(-dx, 0):w + min(-dx, 0)]
    return o


def disk(r):
    return [(dx, dy) for dy in range(-r, r + 1) for dx in range(-r, r + 1) if dx * dx + dy * dy <= r * r]


def erode(m, r):
    o = m.copy()
    for dx, dy in disk(r): o &= shift(m, dx, dy)
    return o


def dilate(m, r):
    o = m.copy()
    for dx, dy in disk(r): o |= shift(m, dx, dy)
    return o


def components(m):
    h, w = m.shape
    lab = np.zeros((h, w), int)
    n = 0
    for y in range(h):
        for x in range(w):
            if m[y, x] and not lab[y, x]:
                n += 1
                q = deque([(x, y)]); lab[y, x] = n
                while q:
                    cx, cy = q.popleft()
                    for dx in (-1, 0, 1):
                        for dy in (-1, 0, 1):
                            nx, ny = cx + dx, cy + dy
                            if 0 <= nx < w and 0 <= ny < h and m[ny, nx] and not lab[ny, nx]:
                                lab[ny, nx] = n; q.append((nx, ny))
    return lab, n


a = np.asarray(Image.open(SRC).convert("RGB")).astype(np.float32)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
green = g - np.maximum(r, b)                 # cuánto "verde croma" tiene
alpha = np.clip((110 - green) / 60, 0, 1)    # >110 fondo, <50 sólido; entre medio, halo
# des-teñir: el verde del borde no puede superar al canal más fuerte de los otros dos
edge = alpha < 1
g2 = np.where(edge | (green > 25), np.minimum(g, np.maximum(r, b) + 8), g)
rgb = np.stack([r, g2, b], -1)

# reducir con alfa premultiplicado
H, W = alpha.shape
h, w = H // DOWN, W // DOWN
pm = (rgb * alpha[..., None])[:h * DOWN, :w * DOWN].reshape(h, DOWN, w, DOWN, 3).mean((1, 3))
al = alpha[:h * DOWN, :w * DOWN].reshape(h, DOWN, w, DOWN).mean((1, 3))
solid = al > 0.55
col = np.where(solid[..., None], pm / np.maximum(al, 1e-3)[..., None], 0)
# segunda pasada contra el verde en el contorno ya reducido
rr, gg, bb = col[..., 0], col[..., 1], col[..., 2]
col[..., 1] = np.minimum(gg, np.maximum(rr, bb) + 6)
# quitar pelusas sueltas (grupos pequeños)
lab, n = components(solid)
for i in range(1, n + 1):
    if (lab == i).sum() < 12: solid[lab == i] = False

# recorte con margen
ys, xs = np.nonzero(solid)
M = 2
y0, y1, x0, x1 = max(ys.min() - M, 0), min(ys.max() + M + 1, h), max(xs.min() - M, 0), min(xs.max() + M + 1, w)
solid, col = solid[y0:y1, x0:x1], col[y0:y1, x0:x1]
h, w = solid.shape

# cuerpo = lo que sobrevive a una apertura gruesa (las patas son finas)
body = dilate(erode(solid, RAD), RAD) & solid
lab, n = components(body)
if n > 1:   # quedarse con lo grande
    sizes = [(lab == i).sum() for i in range(1, n + 1)]
    keep = 1 + int(np.argmax(sizes))
    body = lab == keep
body = dilate(body, 1) & solid
legs = solid & ~body
lab, n = components(legs)
legs_info = []
bodyNear = dilate(body, 2)
for i in range(1, n + 1):
    m = lab == i
    if m.sum() < 20:
        body |= m; legs &= ~m; continue
    yy, xx = np.nonzero(m)
    touch = np.nonzero(m & bodyNear)
    if len(touch[0]):
        py, px = float(touch[0].mean()), float(touch[1].mean())
    else:   # pata suelta: pivote en su punto más cercano al centro
        k = int(np.argmin((xx - w / 2) ** 2 + (yy - h / 2) ** 2)); py, px = float(yy[k]), float(xx[k])
    legs_info.append(dict(x=int(xx.min()), y=int(yy.min()), w=int(xx.max() - xx.min() + 1), h=int(yy.max() - yy.min() + 1),
                          px=round(px + 0.5, 1), py=round(py + 0.5, 1), side=-1 if px < w / 2 else 1))
legs_info.sort(key=lambda L: (L["side"], L["py"]))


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
json.dump({"w": w, "h": h, "legs": legs_info}, open(os.path.join(OUT, f"{NAME}_patas.json"), "w"), indent=1)
print(f"{w}x{h}, {len(legs_info)} patas")
