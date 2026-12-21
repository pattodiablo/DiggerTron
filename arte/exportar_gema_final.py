"""Gema final (Diamante Lv.20, carga del láser): recorta el arte de Pat (fondo verde croma).

  python3 arte/exportar_gema_final.py

Entrada: arte/gema_final_croma.png
Salida:  static/assets/gems/gemFinal.png (cuadrada, 264 px; el juego la dibuja en la textura de 66 px de la gema)
"""
import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "static", "assets", "gems", "gemFinal.png")
SIZE = 264


def key(path):
    """Quita el verde: alfa según cuánto domina el verde y se le saca el verde que queda (despill)."""
    a = np.array(Image.open(path).convert("RGB")).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    dom = g - np.maximum(r, b)
    alpha = np.clip(1 - (dom - 30) / (215 - 30), 0, 1)
    g2 = np.minimum(g, np.maximum(r, b) + 18)          # despill
    out = np.dstack([r, g2, b, alpha * 255]).clip(0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def main():
    im = key(os.path.join(HERE, "gema_final_croma.png"))
    box = im.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox()
    im = im.crop(box)
    side = max(im.size)
    sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    sq.resize((SIZE, SIZE), Image.LANCZOS).save(OUT)
    print("gema final", SIZE, "recorte", box)


if __name__ == "__main__":
    main()
