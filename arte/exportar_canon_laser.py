"""Cañón láser del vehículo (arte de Pat, 23 dic: arte/canonLaser.png, sobre verde).

Sale en dos piezas del mismo tamaño, que Cannons.ts dibuja una encima de la otra:
  static/assets/vehiculo/canon.png       el cañón con el rayo del medio apagado
  static/assets/vehiculo/canon_rayo.png  solo el rayo y sus bobinas (se enciende con las fusiones)

uso: python3 arte/exportar_canon_laser.py [px de pantalla por píxel de arte, 1 por defecto]
"""
import sys
import numpy as np
from PIL import Image

PX = float(sys.argv[1]) if len(sys.argv) > 1 else 1
OUT = sys.argv[2] if len(sys.argv) > 2 else "static/assets/vehiculo"
SCALE = 0.232                       # tamaño en el juego (px de pantalla por px del dibujo), medido del montaje de Pat
CX, TOP, BOTTOM, HALF = 432, 84, 1084, 216   # recorte, simétrico alrededor del rayo

im = np.asarray(Image.open("arte/canonLaser.png").convert("RGB")).astype(np.float32)
# recorte del verde: el resplandor rosado entre las puntas queda translúcido y sin verde
r, g, b = im[..., 0], im[..., 1], im[..., 2]
a = 1 - np.clip((g - np.maximum(r, b) - 12) / 243, 0, 1)
a[a < 0.06] = 0
col = np.clip((im - (1 - a[..., None]) * np.array([0, 255, 1])) / np.maximum(a[..., None], 0.06), 0, 255)
col[..., 1] = np.minimum(col[..., 1], np.maximum(col[..., 0], col[..., 2]) + 12)

yy, xx = np.mgrid[:im.shape[0], :im.shape[1]]
hi, lo = col.max(2), col.min(2)
dx = np.abs(xx - CX)
ray = (yy > 455) & (yy < 985) & (((dx < 42) & (hi - lo > 34)) | ((dx < 24) & (yy > 470)))
ray |= (yy > 860) & (yy < 1000) & (dx < 34) & (a < 0.97)

gun, ga = np.clip(col * 1.14, 0, 255), a.copy()   # al achicarlo el contorno lo oscurece
gun[ray] = gun[ray] * 0.2 + np.array([10, 8, 22])
ga[ray & (yy > 860)] = 0            # entre las dos puntas no hay metal
lit = col.copy()
la = np.where(ray, a * np.clip((hi - 30) / 150, 0, 1), 0)


def save(rgb, alpha, name):
    pm = np.dstack([rgb * alpha[..., None], alpha * 255])[TOP:BOTTOM, CX - HALF:CX + HALF]
    size = (round(HALF * 2 * SCALE / PX), round((BOTTOM - TOP) * SCALE / PX))
    ch = [np.asarray(Image.fromarray(pm[..., i]).resize(size, Image.BOX)) for i in range(4)]
    al = ch[3]
    out = np.dstack([np.clip(c / np.maximum(al, 1) * 255, 0, 255) for c in ch[:3]] + [al])
    if name == "canon":
        out[..., 3] = np.where(al > 110, 255, 0)   # borde duro, como el resto del pixel art
    out[out[..., 3] < 6] = 0
    Image.fromarray(out.round().astype(np.uint8), "RGBA").save(f"{OUT}/{name}.png")
    print(name, size)


save(gun, ga, "canon")
save(lit, la, "canon_rayo")
