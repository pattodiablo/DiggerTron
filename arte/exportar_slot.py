"""Slot de gemas: recorta el arte de Pat (fondo verde croma) para el juego.

  python3 arte/exportar_slot.py

Entrada: arte/slot/slot_panel_croma.png (panel con ventana) y arte/slot/slot_tubo_croma.png (tubo de vidrio).
Salida (al doble del tamaño en pantalla; el juego los muestra a 0,5):
  static/assets/slot/slot_panel.png    panel, ventana transparente
  static/assets/slot/slot_tubo.png     tubo entero; el vidrio queda semitransparente (deja ver un tinte, no el verde)
  static/assets/slot/slot_tapas.png    solo las tapas de bronce (van delante de las gemas)
"""
import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "static", "assets", "slot")
PANEL_W = 1040            # ancho del panel exportado (pantalla: 520)
TUBE_W = 160              # ancho del tubo exportado (pantalla: 80)
CAP_TOP, CAP_BOT = 232, 935   # filas del original: el vidrio va entre estas dos


def key(path):
    """Quita el verde: alfa según cuánto domina el verde y se le saca el verde que queda (despill)."""
    a = np.array(Image.open(path).convert("RGB")).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    dom = g - np.maximum(r, b)
    alpha = np.clip(1 - (dom - 30) / (215 - 30), 0, 1)
    g2 = np.minimum(g, np.maximum(r, b) + 18)          # despill
    out = np.dstack([r, g2, b, alpha * 255]).clip(0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def crop_scale(im, width):
    box = im.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox()
    im = im.crop(box)
    h = round(im.height * width / im.width)
    return im.resize((width, h), Image.LANCZOS), box


def main():
    os.makedirs(OUT, exist_ok=True)
    panel, pbox = crop_scale(key(os.path.join(HERE, "slot", "slot_panel_croma.png")), PANEL_W)
    panel.save(os.path.join(OUT, "slot_panel.png"))
    print("panel", panel.size, "recorte", pbox)
    tube_full = key(os.path.join(HERE, "slot", "slot_tubo_croma.png"))
    caps = tube_full.copy()
    px = np.array(caps)
    px[CAP_TOP:CAP_BOT, :, 3] = 0                      # sin vidrio ni anillo del medio: solo tapas
    caps = Image.fromarray(px, "RGBA")
    tube, tbox = crop_scale(tube_full, TUBE_W)
    tube.save(os.path.join(OUT, "slot_tubo.png"))
    caps = caps.crop(tbox).resize(tube.size, Image.LANCZOS)
    caps.save(os.path.join(OUT, "slot_tapas.png"))
    print("tubo", tube.size, "recorte", tbox)


if __name__ == "__main__":
    main()
