#!/usr/bin/env python3
"""
Quita el verde croma de un bicho de Pat (pixel art) y lo deja a su resolución de píxel.
Uso (desde la raíz): python3 arte/exportar_bicho_croma.py arte/escarabajoBrasa.png static/assets/bichos/escarabajoBrasa.png [DOWN] [ANCHO]
DOWN: tamaño aproximado de cada "píxel" del dibujo en la imagen (por defecto 8).
STRICT=1 (variable de entorno): quita también el vapor o humo verdoso semitransparente.
FILL="x,y;…" (variable de entorno): el fondo se rellena desde las esquinas (y esos puntos, p. ej. huecos cerrados) hasta el contorno; para verdes del dibujo iguales al fondo.
BG=r,g,b (variable de entorno): fondo verde claro u otro tono, recorta por distancia a ese color.
KEEP_GREEN=1 (variable de entorno): no apaga los verdes del dibujo (hojas, tallos), solo el borde.
ANCHO: si se da, reduce al final a ese ancho (el escarabajo brasa va a 66 px, como bug.png). Requiere Pillow y numpy.
"""
import os, sys
import numpy as np
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
DOWN = int(sys.argv[3]) if len(sys.argv) > 3 else 8
a = np.asarray(Image.open(src).convert("RGB")).astype(np.float32)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
green = g - np.maximum(r, b)
alpha = np.clip((110 - green) / 60, 0, 1)
KEEP = os.environ.get("KEEP_GREEN") == "1" or os.environ.get("FILL") is not None   # verdes propios (hojas, franjas): solo se limpia el borde
if os.environ.get("STRICT") == "1": alpha = np.clip((45 - green) / 30, 0, 1)   # vapor/humo semitransparente: fuera
if KEEP and os.environ.get("FILL") is None: alpha = np.clip((150 - green) / 50, 0, 1)
FILL = os.environ.get("FILL")   # "x,y;x,y": fondo = relleno desde las esquinas (y estos puntos) hasta el contorno oscuro
if FILL is not None:
    from PIL import ImageDraw
    im0 = Image.open(src).convert("RGB")
    Wd, Hd = im0.size
    seeds = [(1, 1), (Wd - 2, 1), (1, Hd - 2), (Wd - 2, Hd - 2)] + [tuple(int(v) for v in p.split(",")) for p in FILL.split(";") if p]
    for p in seeds: ImageDraw.floodfill(im0, p, (255, 0, 255), thresh=70)
    f = np.asarray(im0)
    alpha = np.where((f[..., 0] == 255) & (f[..., 1] == 0) & (f[..., 2] == 255), 0.0, 1.0)
BG = os.environ.get("BG")   # "r,g,b": fondo verde de otro tono; se recorta por distancia a ese color
if BG:
    bg = np.array([float(v) for v in BG.split(",")])
    alpha = np.clip((np.sqrt(((a - bg) ** 2).sum(-1)) - 35) / 35, 0, 1)
g2 = np.where((alpha < 1) | ((green > 25) & (not KEEP)), np.minimum(g, np.maximum(r, b) + 8), g)
rgb = np.stack([r, g2, b], -1)
H, W = alpha.shape
h, w = H // DOWN, W // DOWN
pm = (rgb * alpha[..., None])[:h * DOWN, :w * DOWN].reshape(h, DOWN, w, DOWN, 3).mean((1, 3))
al = alpha[:h * DOWN, :w * DOWN].reshape(h, DOWN, w, DOWN).mean((1, 3))
solid = al > 0.5
col = np.where(solid[..., None], pm / np.maximum(al, 1e-3)[..., None], 0)
if not KEEP: col[..., 1] = np.minimum(col[..., 1], np.maximum(col[..., 0], col[..., 2]) + 6)
ys, xs = np.nonzero(solid)
M = 1
y0, y1, x0, x1 = max(ys.min() - M, 0), ys.max() + M + 1, max(xs.min() - M, 0), xs.max() + M + 1
solid, col = solid[y0:y1, x0:x1], col[y0:y1, x0:x1]
o = np.zeros(solid.shape + (4,), np.uint8)
o[..., :3] = np.clip(col, 0, 255).astype(np.uint8)
o[..., 3] = np.where(solid, 255, 0)
o[~solid, :3] = 0
import os; os.makedirs(os.path.dirname(out), exist_ok=True)
im = Image.fromarray(o, "RGBA")
if len(sys.argv) > 4:
    nw = int(sys.argv[4]); im = im.resize((nw, round(im.height * nw / im.width)), Image.LANCZOS)
im.save(out)
o = np.asarray(im)
print(out, o.shape[1], "x", o.shape[0])
