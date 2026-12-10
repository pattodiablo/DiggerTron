#!/usr/bin/env python3
"""Arte de PRUEBA de la capa de daño del casco (abolladuras, rayones, hollín, óxido y agujeros).

Genera arte/vehiculo/danio_casco.png: una tira de 4 cuadros de 80×202 (el mismo lienzo que el
.aseprite del vehículo), uno por etapa: 1 leve · 2 medio · 3 grave · 4 crítico. Cada etapa incluye
lo de la anterior. Los colores son neutros y semitransparentes, así sirve para cualquier pintura.

Para reemplazarlo por arte propio: en Aseprite, una capa "danio" con 4 cuadros sobre el vehículo,
exportar solo esa capa como tira horizontal a static/assets/vehiculo/danio_casco.png
(4 × 80 = 320 px de ancho, 202 de alto). El juego la reparte solo entre cabina / cuerpo superior /
cuerpo inferior según la silueta de cada capa (no hace falta separar nada).

Uso:  python3 arte/vehiculo/generar_danio_casco.py
"""
import json, math, os, random
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
VEH = os.path.join(ROOT, "static/assets/vehiculo")
W, H, STAGES = 80, 202, 4
PORTHOLE = (39.6, 57.4, 12.5)   # ojo de buey (la gema del núcleo): sin daño encima

sheet = Image.open(os.path.join(VEH, "vehiculo.png")).convert("RGBA")
frames = json.load(open(os.path.join(VEH, "vehiculo.json")))["frames"]


def layer(name):
    f = frames[name + "_0"]["frame"]
    return sheet.crop((f["x"], f["y"], f["x"] + W, f["y"] + H)).load()


parts = {n: layer(n) for n in ("cuerpoinferior", "cuerpoSuperior", "cabina")}


def owner(x, y):
    """Capa visible en ese píxel (la de más arriba), o None."""
    for n in ("cabina", "cuerpoSuperior", "cuerpoinferior"):
        if parts[n][x, y][3] > 0:
            return n
    return None


def is_glass(x, y):
    r, g, b, a = parts["cabina"][x, y]
    return a > 0 and g > r + 15 and g > b + 15 and 70 < g < 160


def inside(x, y):
    """Dentro del casco, sin el contorno (1 px), sin el ojo de buey ni el vidrio."""
    if not (1 <= x < W - 1 and 1 <= y < H - 1):
        return False
    o = owner(x, y)
    if o is None or o == "cuerpoinferior" and y > 133:
        return False
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        if owner(x + dx, y + dy) is None:
            return False
    px, py, pr = PORTHOLE
    if (x - px) ** 2 + (y - py) ** 2 < pr * pr:
        return False
    return not is_glass(x, y)


cells = [(x, y) for y in range(H) for x in range(W) if inside(x, y)]
rnd = random.Random(7)
img = Image.new("RGBA", (W, H))
px = img.load()


def put(x, y, c):
    if 0 <= x < W and 0 <= y < H and inside(x, y):
        px[x, y] = c


def over(x, y, c):
    """Mezcla c sobre lo que ya hay en la capa de daño."""
    if not (0 <= x < W and 0 <= y < H and inside(x, y)):
        return
    r, g, b, a = px[x, y]
    ca = c[3] / 255
    na = ca + a / 255 * (1 - ca)
    if na <= 0:
        return
    mix = lambda s, d: round((s * ca + d * a / 255 * (1 - ca)) / na)
    px[x, y] = (mix(c[0], r), mix(c[1], g), mix(c[2], b), round(na * 255))


LIGHT = (236, 232, 222, 210)     # brillo de metal rayado
SHADOW = (24, 20, 18, 150)
SOOT = (22, 17, 14)
RUST = [(122, 58, 26, 200), (158, 82, 38, 190), (92, 44, 22, 210)]


def scratch(n):
    """Zarpazos: 2–3 rayas paralelas (metal claro con sombra debajo)."""
    for _ in range(n):
        x, y = rnd.choice(cells)
        ang = rnd.choice([-0.45, 0.45, 2.7]) + rnd.uniform(-0.12, 0.12)
        ln = rnd.randint(5, 10)
        for j in range(rnd.randint(2, 3)):
            for k in range(ln - j):
                sx, sy = round(x + j * 2 + math.cos(ang) * k), round(y + math.sin(ang) * k)
                put(sx, sy, LIGHT)
                over(sx, sy + 1, SHADOW)


def dent(n, rmin=1.6, rmax=2.8):
    for _ in range(n):
        cx, cy = rnd.choice(cells)
        r = rnd.uniform(rmin, rmax)
        for y in range(int(cy - r - 1), int(cy + r + 2)):
            for x in range(int(cx - r - 1), int(cx + r + 2)):
                d = math.hypot(x - cx, y - cy)
                if d > r:
                    continue
                # luz arriba a la izquierda: borde de arriba-izq oscuro (hundido), abajo-der con brillo
                side = ((x - cx) + (y - cy)) / max(0.1, d)
                if d > r - 1.2 and side < -0.2:
                    over(x, y, (16, 12, 10, 215))
                elif d > r - 1.2 and side > 0.45:
                    over(x, y, (246, 242, 232, 200))
                else:
                    over(x, y, (34, 26, 22, 115 - 50 * side))


def soot(n, rmin=3, rmax=6, alpha=(60, 130), bias_low=True):
    for _ in range(n):
        cx, cy = rnd.choice(cells)
        if bias_low:   # más hollín hacia los bordes y abajo de cada pieza (donde sale el humo)
            cx = min(W - 2, max(1, cx + rnd.choice([-1, 1]) * rnd.randint(0, 8)))
        r = rnd.uniform(rmin, rmax)
        for y in range(int(cy - r), int(cy + r + 1)):
            for x in range(int(cx - r), int(cx + r + 1)):
                d = math.hypot(x - cx, (y - cy) * 1.3) / r
                if d >= 1:
                    continue
                a = (1 - d) * rnd.uniform(*alpha)
                if d > 0.6 and (x + y) % 2:   # borde tramado (pixel art)
                    continue
                over(x, y, (*SOOT, round(a)))


def rust(n, size=(2, 5)):
    """Manchas de óxido que chorrean hacia abajo."""
    for _ in range(n):
        x0, y0 = rnd.choice(cells)
        for _ in range(rnd.randint(*size)):
            x, y = x0 + rnd.randint(-2, 2), y0 + rnd.randint(-1, 1)
            for _ in range(rnd.randint(1, 4)):
                put(x, y, rnd.choice(RUST))
                y += 1


def hole(n):
    for _ in range(n):
        cx, cy = rnd.choice([c for c in cells if 10 < c[0] < 70])
        r = rnd.uniform(1.8, 2.6)
        for y in range(int(cy - r - 2), int(cy + r + 3)):
            for x in range(int(cx - r - 2), int(cx + r + 3)):
                d = math.hypot(x - cx, y - cy) + rnd.uniform(-0.5, 0.5)
                if d < r:
                    put(x, y, (8, 6, 6, 255))
                elif d < r + 1:
                    put(x, y, (176, 172, 164, 255) if (x + y) % 3 else (70, 64, 60, 255))   # chapa rota
        put(round(cx), round(cy), (255, 120, 40, 255))       # brasa / cable adentro
        put(round(cx) + 1, round(cy) - 1, (255, 196, 80, 255))
        soot(1, 4, 6, (90, 150), False)


def glass_crack():
    """Grieta en el vidrio de la cabina (etapa grave)."""
    glass = [(x, y) for y in range(H) for x in range(W) if is_glass(x, y)]
    if not glass:
        return
    xs = [g[0] for g in glass]; ys = [g[1] for g in glass]
    x, y = (min(xs) + max(xs)) // 2 + 4, min(ys) + 2
    for _ in range(9):
        if is_glass(x, y):
            px[x, y] = (230, 245, 240, 230)
        x += rnd.choice([-1, 0, 1]); y += 1
    x, y = (min(xs) + max(xs)) // 2 + 4, min(ys) + 4
    for _ in range(5):
        if is_glass(x, y):
            px[x, y] = (230, 245, 240, 200)
        x += 1; y += rnd.choice([0, 1])


out = Image.new("RGBA", (W * STAGES, H))
recipes = [
    lambda: (scratch(4), dent(3, 2.2, 3.2), soot(3, 4, 6, (70, 120))),
    lambda: (scratch(4), dent(4, 2.5, 3.6), soot(5, 4, 8, (90, 150)), rust(4, (3, 6))),
    lambda: (scratch(3), dent(4, 3, 4.4), soot(7, 5, 9, (110, 180)), rust(7, (4, 8)), glass_crack(), hole(1)),
    lambda: (scratch(2), dent(3, 3, 4.6), soot(9, 6, 11, (130, 210)), rust(8, (5, 9)), hole(3)),
]
for s, make in enumerate(recipes):
    make()
    out.paste(img, (s * W, 0))

dst = os.path.join(VEH, "danio_casco.png")
out.save(dst)
print("ok", dst)

# vista previa ×3 sobre el vehículo (para revisar), no la usa el juego
comp = Image.new("RGBA", (W, H))
for n in ("broca", "cuerpoinferior", "cuerpoSuperior", "cabina"):
    f = frames[n + "_0"]["frame"]
    comp.alpha_composite(sheet.crop((f["x"], f["y"], f["x"] + W, f["y"] + H)))
prev = Image.new("RGBA", (W * (STAGES + 1), H), (40, 44, 52, 255))
prev.alpha_composite(comp, (0, 0))
for s in range(STAGES):
    c = comp.copy(); c.alpha_composite(out.crop((s * W, 0, s * W + W, H)))
    prev.alpha_composite(c, ((s + 1) * W, 0))
prev.resize((prev.width * 3, H * 3), Image.NEAREST).save(os.path.join(HERE, "preview_danio_casco.png"))
