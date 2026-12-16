#!/usr/bin/env python3
"""
Jefes del mundo 2 (Valle de Ceniza), arte de Pat sobre verde croma -> static/assets/jefes/:
  golemCeniza.png (+ _cuerpo, _patas.png/.json: los brazos se mueven aparte)  jefe de roca
  volcanGuardian.png                                                          guardián (sin piezas: se quitan las brasas sueltas)
Y del mundo 3 (Cuevas de Cristal):
  cangrejoCuarzo.png (+ _cuerpo, _patas: 8 patas aparte, las 2 de arriba son pinzas)  jefe de roca
  reinaCristal.png                                                            guardián (una pieza; quedan los cristales de la corona)
Uso (desde la raíz): python3 arte/exportar_jefes_mundo2.py
Requiere Pillow y numpy.
"""
import json, os
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "static", "assets", "jefes")
DOWN = 4


def load(name):
    a = np.asarray(Image.open(os.path.join(ROOT, "arte", name + ".png")).convert("RGB")).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    green = g - np.maximum(r, b)
    alpha = np.clip((110 - green) / 60, 0, 1)
    g2 = np.where((alpha < 1) | (green > 25), np.minimum(g, np.maximum(r, b) + 8), g)
    rgb = np.stack([r, g2, b], -1)
    H, W = alpha.shape
    h, w = H // DOWN, W // DOWN
    pm = (rgb * alpha[..., None])[:h * DOWN, :w * DOWN].reshape(h, DOWN, w, DOWN, 3).mean((1, 3))
    al = alpha[:h * DOWN, :w * DOWN].reshape(h, DOWN, w, DOWN).mean((1, 3))
    solid = al > 0.55
    col = np.where(solid[..., None], pm / np.maximum(al, 1e-3)[..., None], 0)
    col[..., 1] = np.minimum(col[..., 1], np.maximum(col[..., 0], col[..., 2]) + 6)
    return solid, col


def comps(m):
    lab = np.zeros(m.shape, int); n = 0; sizes = [0]
    for y, x in zip(*np.nonzero(m)):
        if lab[y, x]: continue
        n += 1; lab[y, x] = n; q = deque([(y, x)]); c = 0
        while q:
            cy, cx = q.popleft(); c += 1
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < m.shape[0] and 0 <= nx < m.shape[1] and m[ny, nx] and not lab[ny, nx]:
                        lab[ny, nx] = n; q.append((ny, nx))
        sizes.append(c)
    return lab, sizes


def biggest(m):
    lab, sizes = comps(m)
    return lab == int(np.argmax(sizes))


def crop(solid, col, M=2):
    ys, xs = np.nonzero(solid)
    y0, y1, x0, x1 = max(ys.min() - M, 0), ys.max() + M + 1, max(xs.min() - M, 0), xs.max() + M + 1
    return solid[y0:y1, x0:x1], col[y0:y1, x0:x1]


def save(mask, col, name):
    h, w = mask.shape
    out = np.zeros((h, w, 4), np.uint8)
    out[..., :3] = np.clip(col, 0, 255).astype(np.uint8)
    out[..., 3] = np.where(mask, 255, 0)
    out[~mask, :3] = 0
    Image.fromarray(out, "RGBA").save(os.path.join(OUT, name))


def poly(shape, pts):
    h, w = shape
    im = Image.new("L", (w, h), 0); ImageDraw.Draw(im).polygon(pts, fill=255)
    return np.asarray(im) > 0


os.makedirs(OUT, exist_ok=True)

# --- gólem: brazos aparte (pivote en el hombro); coordenadas en px del arte reducido, antes de recortar
solid, col = load("golemCeniza")
solid = biggest(solid)
solid, col = crop(solid, col)
h, w = solid.shape
ARMS = [  # (polígono, pivote, lado)
    ([(0, 0), (75, 0), (62, 60), (55, 100), (45, 125), (30, 140), (0, 140)], (42, 122), -1),
    ([(w, 0), (140, 0), (150, 60), (156, 100), (166, 124), (182, 146), (w, 146)], (168, 128), 1),
]
legs = np.zeros_like(solid); info = []
for pts, (px, py), side in ARMS:
    m = biggest(poly(solid.shape, pts) & solid)
    legs |= m
    yy, xx = np.nonzero(m)
    info.append(dict(x=int(xx.min()), y=int(yy.min()), w=int(xx.max() - xx.min() + 1), h=int(yy.max() - yy.min() + 1),
                     px=px + 0.5, py=py + 0.5, side=side, mode="arm"))
save(solid, col, "golemCeniza.png")
save(solid & ~legs, col, "golemCeniza_cuerpo.png")
save(legs, col, "golemCeniza_patas.png")
json.dump({"w": w, "h": h, "legs": info}, open(os.path.join(OUT, "golemCeniza_patas.json"), "w"), indent=1)
print("gólem", w, "x", h)

# --- volcán: una sola pieza, sin las brasas que flotan
solid, col = load("volcanGuardian")
solid = biggest(solid)
solid, col = crop(solid, col)
save(solid, col, "volcanGuardian.png")
print("volcán", solid.shape[1], "x", solid.shape[0])

# --- reina de cristal (mundo 3): una pieza; se quitan solo pelusas (los cristales de la corona pueden ir sueltos)
solid, col = load("reinaCristal")
lab, sizes = comps(solid)
for i, n in enumerate(sizes):
    if i and n < 12: solid[lab == i] = False
solid, col = crop(solid, col)
save(solid, col, "reinaCristal.png")
print("reina", solid.shape[1], "x", solid.shape[0])

# --- cangrejo de cuarzo (mundo 3, jefe de roca): cada pata es una pieza aparte (lo que queda fuera de un óvalo
# algo más grande que el caparazón; el arranque de la pata queda pintado en el cuerpo y la pata gira sobre él).
# Las dos patas de arriba son las PINZAS (mode "claw"): DigTest las hace romper con un toque.
solid, col = load("cangrejoCuarzo")
lab, sizes = comps(solid)
for i, n in enumerate(sizes):
    if i and n < 12: solid[lab == i] = False
solid, col = crop(solid, col)
h, w = solid.shape
yy, xx = np.mgrid[0:h, 0:w]
CX, CY, RX, RY = w / 2, 120, 66, 72          # óvalo del caparazón en px del arte reducido y recortado
e = ((xx - CX) / RX) ** 2 + ((yy - CY) / RY) ** 2
lab, sizes = comps(solid & (e > 1.2))
info = []; legs = np.zeros_like(solid)
for i, n in enumerate(sizes):
    if not i or n < 200: continue            # la puntita de abajo del caparazón se queda en el cuerpo
    m = lab == i
    py_, px_ = np.nonzero(m)
    d = (px_ - CX) ** 2 + (py_ - CY) ** 2
    k0, k1 = int(np.argmin(d)), int(np.argmax(d))
    info.append(dict(x=int(px_.min()), y=int(py_.min()), w=int(px_.max() - px_.min() + 1), h=int(py_.max() - py_.min() + 1),
                     px=float(px_[k0]) + 0.5, py=float(py_[k0]) + 0.5, tx=float(px_[k1]) + 0.5, ty=float(py_[k1]) + 0.5,
                     side=1 if px_[k0] > CX else -1))
    legs |= m
for j in sorted(range(len(info)), key=lambda j: info[j]["ty"])[:2]: info[j]["mode"] = "claw"
save(solid, col, "cangrejoCuarzo.png")
save(solid & ~legs, col, "cangrejoCuarzo_cuerpo.png")
save(legs, col, "cangrejoCuarzo_patas.png")
json.dump({"w": w, "h": h, "legs": info}, open(os.path.join(OUT, "cangrejoCuarzo_patas.json"), "w"), indent=1)
print("cangrejo", w, "x", h, "patas", len(info), [(round(L["tx"]), round(L["ty"]), L.get("mode")) for L in info])

# (el malvavisco gigante, arte/malvaviscoGuardian.png, pasó a ser el bicho chico "malvavisco saltarín":
#  python3 arte/exportar_bicho_croma.py arte/malvaviscoGuardian.png static/assets/bichos/malvaviscoSaltarin.png 8 66)

# --- osito de malvavisco (era Marshmallow, Nubes de Malvavisco): jefe de roca de una pieza
solid, col = load("ositoMalvavisco")
solid = biggest(solid)
solid, col = crop(solid, col)
save(solid, col, "ositoMalvavisco.png")
print("osito", solid.shape[1], "x", solid.shape[0])

# --- torta con velas (era Marshmallow, Nubes de Malvavisco): guardián; se quitan solo pelusas (las llamas pueden ir sueltas)
solid, col = load("tortaGuardian")
lab, sizes = comps(solid)
for i, n in enumerate(sizes):
    if i and n < 12: solid[lab == i] = False
solid, col = crop(solid, col)
save(solid, col, "tortaGuardian.png")
print("torta", solid.shape[1], "x", solid.shape[0])
