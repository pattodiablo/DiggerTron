#!/usr/bin/env python3
"""Iconos de las 4 mejoras del taller (arte de Pat, fondo verde croma) → static/assets/upgrade_icons.png.

Hoja de 4 cuadros de 60×92 (el tamaño exacto en que se ven en la tarjeta), en el orden de UPGRADES:
Potencia, Blindaje, Calor, Láser.   Uso: python3 arte/exportar_iconos_mejoras.py
"""
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "arte/ui/iconos_mejoras_croma.png"
OUT = ROOT / "static/assets/upgrade_icons.png"
CUTS = [(0, 350), (350, 670), (670, 990), (990, 1344)]   # franja de cada icono en la hoja
FW, FH = 60, 92

im = np.asarray(Image.open(SRC).convert("RGB")).astype(np.float32)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
# el verde que sobra sobre rojo/azul es fondo: da el alfa (también en los brillos) y se resta del color
a = 1 - np.clip((g - np.maximum(r, b)) / 255, 0, 1)
a = np.clip((a - 0.12) / 0.88, 0, 1)
g = np.minimum(g, np.maximum(r, b))
# el resplandor rosa del láser se mezcló con el croma y quedaba verde oliva: se devuelve a rosa
olive = (g > b * 1.05) & (r > 40)
olive[:, :CUTS[3][0]] = False
b = np.where(olive, np.maximum(b, r * 0.8), b)
g = np.where(olive, np.minimum(g, r * 0.3), g)
pre = np.dstack([np.stack([r, g, b], -1) / 255 * (a[..., None] > 0), a])
pre[..., :3] = np.minimum(pre[..., :3], a[..., None])   # premultiplicado: evita halo al achicar

sheet = Image.new("RGBA", (FW * len(CUTS), FH))
for k, (x0, x1) in enumerate(CUTS):
    p = pre[:, x0:x1]
    solid = p[..., 3] > 0.5
    # recorte por lo sólido: ignora destellos sueltos de pocos píxeles
    xs = np.where(solid.sum(0) > 6)[0]
    ys = np.where(solid.sum(1) > 6)[0]
    p = p[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1]
    h, w = p.shape[:2]
    s = min(FW / w, FH / h)
    nw, nh = round(w * s), round(h * s)
    ch = [np.asarray(Image.fromarray(p[..., i]).resize((nw, nh), Image.BOX)) for i in range(4)]
    al = np.clip(ch[3], 0, 1)
    rgb = np.stack(ch[:3], -1) / np.maximum(al, 1e-3)[..., None]
    out = np.dstack([np.clip(rgb, 0, 1), al]) * 255
    sheet.paste(Image.fromarray(out.round().astype(np.uint8), "RGBA"), (k * FW + (FW - nw) // 2, (FH - nh) // 2))
    print(k, (w, h), "->", (nw, nh))
# paleta de 160 colores: se ve igual y pesa la cuarta parte (carga inicial de Poki)
sheet.quantize(160, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(OUT, optimize=True)
print(OUT, OUT.stat().st_size)
