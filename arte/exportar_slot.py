"""Slot de gemas: recorta el arte de Pat (fondo verde croma) para el juego.

  python3 arte/exportar_slot.py

Entrada: arte/slot/slot_panel_croma.png (panel con ventana) y arte/slot/slot_tubo_croma.png (tubo de vidrio).
Salida (al doble del tamaño en pantalla; el juego los muestra a 0,5):
  static/assets/slot/slot_panel.png    panel, ventana transparente
  static/assets/slot/slot_tubo.png         tubo entero (va DETRÁS de las gemas: fondo celeste del vidrio)
  static/assets/slot/slot_tubo_frente.png  el mismo tubo con el vidrio semitransparente (va DELANTE: las gemas se ven adentro)
"""
import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "static", "assets", "slot")
PANEL_W = 1040            # ancho del panel exportado (pantalla: 520)
TUBE_W = 160              # ancho del tubo exportado (pantalla: 80)
GLASS_ROWS = (245, 896)   # filas del original con vidrio (entre las tapas)
GLASS_COLS = (303, 559)   # columnas del original con vidrio
GLASS_A, SHINE_A = 0.25, 0.55  # opacidad del vidrio delante de las gemas (y de sus brillos)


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
    px = np.array(tube_full).astype(np.float32)
    y0, y1 = GLASS_ROWS; x0, x1 = GLASS_COLS
    g = px[y0:y1, x0:x1]
    lum = g[..., :3].mean(axis=2)
    g[..., 3] *= np.where(lum > 190, SHINE_A, GLASS_A)
    front = Image.fromarray(px.clip(0, 255).astype(np.uint8), "RGBA")
    tube, tbox = crop_scale(tube_full, TUBE_W)
    tube.save(os.path.join(OUT, "slot_tubo.png"))
    front = front.crop(tbox).resize(tube.size, Image.LANCZOS)
    front.save(os.path.join(OUT, "slot_tubo_frente.png"))
    k = TUBE_W / 2 / (tbox[2] - tbox[0])          # original → pantalla
    cy = (tbox[1] + tbox[3]) / 2
    print("tubo", tube.size, "recorte", tbox, "pantalla: ancho", TUBE_W / 2, "alto", round(tube.size[1] / 2, 1))
    print("vidrio en pantalla: alto", round((y1 - y0) * k, 1), "ancho", round((x1 - x0) * k, 1), "centro dy", round(((y0 + y1) / 2 - cy) * k, 1))

if __name__ == "__main__":
    main()
