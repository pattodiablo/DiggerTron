#!/usr/bin/env python3
"""Arte PROVISIONAL de los pedazos del dragón enterrado (mundo 1, src/scenes/Buried.ts).

Dibuja cola, costillas y garra gigantes con los colores del dragón de Pat y las guarda en
static/assets/enterrado/{cola,costillas,garra}.png. 1 píxel de aquí = 4 px de juego.
Para poner el arte final de Pat basta con reemplazar esos tres PNG (centrados en el túnel, fondo transparente).
"""
import math, os
import numpy as np
from PIL import Image

W = 236                                   # 944 px de juego: sobra a los lados de la columna de 720
OUT = os.path.join(os.path.dirname(__file__), "..", "static", "assets", "enterrado")
SCALE = [(44, 14, 14), (84, 30, 26), (128, 48, 38), (166, 72, 50), (206, 112, 74)]      # escamas
BONE = [(52, 34, 30), (112, 78, 62), (164, 124, 94), (206, 172, 130), (238, 214, 172)]  # hueso y uñas
EMBER = (255, 140, 40)
rng = np.random.default_rng(7)


def noise(w, h, n):
    g = rng.random((h // n + 2, w // n + 2))
    y, x = np.mgrid[0:h, 0:w] / n
    i, j = y.astype(int), x.astype(int); fy, fx = y - i, x - j
    return (g[i, j] * (1 - fx) + g[i, j + 1] * fx) * (1 - fy) + (g[i + 1, j] * (1 - fx) + g[i + 1, j + 1] * fx) * fy


def bezier(p, t):
    p = [np.array(q, float) for q in p]
    while len(p) > 1:
        p = [a + (b - a) * t for a, b in zip(p, p[1:])]
    return p[0]


def tube(a, pts, radius, ramp, plate=0, spikes=0, ember=0.0):
    """Tubo a lo largo de una curva: borde oscuro, luz desde arriba a la izquierda y, si plate > 0, placas en punta."""
    h, w = a.shape[:2]
    cs = [bezier(pts, k / 300) for k in range(301)]
    length = sum(math.dist(p, q) for p, q in zip(cs, cs[1:]))
    n = int(length * 2)
    for k in range(n + 1):
        t = k / n
        c, d = bezier(pts, t), bezier(pts, min(1, t + .004)) - bezier(pts, max(0, t - .004))
        d /= np.hypot(*d) + 1e-9
        nx, ny = -d[1], d[0]
        r = radius(t); s = t * length
        lit = -(nx * .55 + ny * .83)             # qué lado mira a la luz
        if spikes:
            f = (s % spikes) / spikes
            r += max(0, 1 - f * 2.2) * r * .38
        for v in np.arange(-r, r + .01, .5):
            u = v / max(r, .5)
            x, y = int(round(c[0] + nx * v)), int(round(c[1] + ny * v))
            if not (0 <= x < w and 0 <= y < h): continue
            tone = 2 + 1.5 * u * lit * 1.1 + .5 * (1 - u * u)
            if plate:
                f = ((s + abs(u) * plate * .45) % plate) / plate
                if f < .14: tone = 0.3
                elif f < .34: tone += .9
                elif f > .8: tone -= .8
            if abs(u) > 1 - 1.6 / max(r, 2): tone = 0
            tone += ((x + y) % 2) * .35 - .17
            col = ramp[int(np.clip(round(tone), 0, 4))]
            if ember and plate and f < .14 and abs(u) < .6 and (int(s / plate) * 7919 % 10) < ember * 10: col = EMBER
            a[y, x, :3] = col; a[y, x, 3] = 255


def finish(a, name, dirt=.77):
    """Piedra en penumbra: apagado, medio tapado de tierra y con sombra alrededor (no debe parecer enemigo ni roca)."""
    h, w = a.shape[:2]
    solid = a[..., 3] > 0
    # hacia los bordes del lienzo la tierra lo va tapando del todo: nunca se ve un corte recto (pantallas anchas)
    y, x = np.mgrid[0:h, 0:w]
    edge = np.minimum.reduce([x, w - 1 - x, y, h - 1 - y]) / 26
    solid &= (.65 * noise(w, h, 20) + .35 * noise(w, h, 6)) < np.minimum(dirt, .05 + edge * .75)
    rgb = a[..., :3].astype(float)
    lum = (rgb @ [.35, .5, .15])[..., None]
    ember = np.all(a[..., :3] == EMBER, axis=2)[..., None]
    out = np.where(ember, rgb * [.75, .6, .5], (rgb * .5 + lum * .5) * .62 + [10, 8, 16])
    near = np.zeros_like(solid)
    for dy in range(-3, 4):
        for dx in range(-3, 4):
            if dx * dx + dy * dy <= 10: near |= np.pad(solid, 3)[3 + dy:3 + dy + h, 3 + dx:3 + dx + w]
    img = np.zeros((h, w, 4), np.uint8)
    img[near] = (8, 6, 10, 150)
    img[solid, :3] = np.clip(out, 0, 255)[solid]; img[solid, 3] = 255
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + ".png")
    Image.fromarray(img).quantize(64, method=Image.Quantize.FASTOCTREE).save(path, optimize=True)
    print(name, w, h, os.path.getsize(path))


def cola():
    a = np.zeros((200, W, 4), np.uint8)
    # la punta asoma arriba a la izquierda, cruza el túnel y se pierde enorme abajo a la derecha
    path = [(58, 26), (14, 100), (120, 74), (130, 140), (260, 160)]
    for q in ((30, 26), (92, 22), (54, 4)):
        tube(a, [(58, 40), q], lambda t: 6 * (1 - t) + .6, BONE)
    tube(a, path, lambda t: 5 + 31 * t ** .8, SCALE, plate=13, spikes=26, ember=.3)
    finish(a, "cola")


def costillas():
    a = np.zeros((280, W, 4), np.uint8)
    for i in range(7):
        y = 14 + i * 34
        ln = 66 + 16 * math.sin(math.pi * (i + 1) / 8)
        for s in (-1, 1):
            tube(a, [(W / 2 + s * 14, y), (W / 2 + s * ln * .8, y - 14), (W / 2 + s * ln * 1.25, y + 26), (W / 2 + s * ln * .86, y + 66)],
                 lambda t: 7.5 * (1 - t) ** .6 + 1, BONE)
    tube(a, [(W / 2, -10), (W / 2 - 5, 140), (W / 2, 292)], lambda t: 19, SCALE, plate=17, spikes=34, ember=.3)
    finish(a, "costillas", .8)


def garra():
    a = np.zeros((250, W, 4), np.uint8)
    tube(a, [(120, 178), (150, 225), (226, 262)], lambda t: 34 + 6 * t, SCALE, plate=15, spikes=30, ember=.3)
    # dedos: abiertos a los dos lados del taladro, como si fuera a agarrarlo
    for base, mid, tip, claw, r in [
        ((96, 184), (34, 190), (40, 112), (68, 74), 14),
        ((104, 168), (62, 124), (74, 72), (98, 36), 14),
        ((134, 164), (174, 122), (166, 70), (142, 34), 14),
        ((146, 184), (204, 180), (198, 112), (172, 74), 14)]:
        ox = tip[0] + (tip[0] - mid[0]) * .25; oy = tip[1] - 26
        tube(a, [(tip[0], tip[1] + 6), (ox, oy), claw], lambda t: (r - 3) * (1 - t) ** .75 + .8, BONE)
        tube(a, [base, mid, tip], lambda t: r + 3 * math.cos(t * 9) - 1, SCALE, plate=12, ember=.25)
    tube(a, [(120, 148), (120, 205)], lambda t: 30 + 8 * math.sin(t * 3.1), SCALE, plate=15, ember=.4)
    finish(a, "garra")


cola(); costillas(); garra()
