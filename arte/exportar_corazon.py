#!/usr/bin/env python3
"""
Corazón del planeta (jefe final, mundo 17) con el arte de Pat: 3 fases (piedra, nave, caramelo), verde croma.
arte/corazon/corazon{Piedra,Nave,Caramelo}.jpg -> static/assets/jefes/corazon1/2/3.png (mismo lienzo, alineadas por el
ojo central, así el cambio de fase se ve como una transformación). Uso (desde la raíz): python3 arte/exportar_corazon.py
"""
import os, subprocess, sys
import numpy as np
from PIL import Image
FASES = [("corazonPiedra.jpg", 4), ("corazonNave.jpg", 6), ("corazonCaramelo.jpg", 6)]   # (archivo, tamaño de píxel)
ims, eyes = [], []
for i, (src, down) in enumerate(FASES):
    tmp = f"/tmp/corazon{i + 1}.png"
    subprocess.run([sys.executable, "arte/exportar_bicho_croma.py", "arte/corazon/" + src, tmp, str(down)], check=True)
    im = Image.open(tmp).convert("RGBA")
    a = np.asarray(im).astype(int)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    H, W = al.shape
    yy, xx = np.mgrid[0:H, 0:W]
    # pupila/iris: naranja muy brillante cerca del centro
    eye = (al > 0) & (r > 220) & (g > 110) & (b < 90) & (abs(xx - W / 2) < W * 0.2) & (yy > H * 0.35) & (yy < H * 0.75)
    ey, ex = yy[eye].mean(), xx[eye].mean()
    ims.append(im); eyes.append((ex, ey))
    print(src, im.size, "ojo", round(ex), round(ey))
left = max(ex for ex, _ in eyes); top = max(ey for _, ey in eyes)
right = max(im.width - ex for im, (ex, _) in zip(ims, eyes)); bottom = max(im.height - ey for im, (_, ey) in zip(ims, eyes))
W, H = int(round(left + right)) + 1, int(round(top + bottom)) + 1
for i, (im, (ex, ey)) in enumerate(zip(ims, eyes)):
    c = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    c.alpha_composite(im, (int(round(left - ex)), int(round(top - ey))))
    out = f"static/assets/jefes/corazon{i + 1}.png"
    c.save(out); print(out, c.size)
