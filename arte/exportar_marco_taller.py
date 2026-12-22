"""Marco morado de los paneles del taller (vitrina y colores): recorta el arte de Pat (fondo negro) para el juego.

  python3 arte/exportar_marco_taller.py

Entrada: arte/taller/marco_panel.jpg. Salida: static/assets/taller/marco.png (404 de ancho; en pantalla 218).
El interior también es negro: se corta por la silueta (polígono), no por color.
"""
import os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "static", "assets", "taller")
W = 404
SILUETA = [(222, 230), (807, 230), (835, 265), (918, 348), (918, 448), (905, 456), (905, 508), (891, 516), (891, 1364), (912, 1368),
           (919, 1385), (919, 1548), (858, 1613), (770, 1613), (766, 1627), (250, 1627), (246, 1613), (170, 1613), (110, 1548),
           (110, 1385), (120, 1368), (140, 1364), (140, 516), (127, 508), (127, 456), (115, 448), (115, 348), (196, 265)]


def main():
    os.makedirs(OUT, exist_ok=True)
    im = Image.open(os.path.join(HERE, "taller", "marco_panel.jpg")).convert("RGB")
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).polygon(SILUETA, fill=255)
    im = im.convert("RGBA")
    im.putalpha(m)
    im = im.crop(m.getbbox())
    im = im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)
    im.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG) \
        .save(os.path.join(OUT, "marco.png"), optimize=True)
    print("marco", im.size)


if __name__ == "__main__":
    main()
