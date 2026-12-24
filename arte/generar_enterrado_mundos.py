#!/usr/bin/env python3
"""Arte PROVISIONAL de los gigantes enterrados de los mundos 2 a 17 (src/scenes/Buried.ts).

Cada mundo tiene 3 pedazos de su guardián (a, b, c), con sus colores, en el mismo estilo que el dragón del mundo 1
(generar_enterrado_provisional.py): static/assets/enterrado/m<mundo>_{a,b,c}.png. 1 píxel de aquí = 4 px de juego.
Para poner el arte final de Pat basta con reemplazar el PNG: 236 de ancho, centrado en el túnel, fondo transparente.
Alto máximo: a 260, b 280, c 300 (lo que cabe entre jefes y rocas blindadas). El taladro tapa la franja x 88-148.

Uso: python3 generar_enterrado_mundos.py [mundo ...]
"""
import math, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw

W, CX = 236, 118
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "static", "assets", "enterrado")


def ramp(*hexes): return np.array([[int(h[i:i + 2], 16) for i in (0, 2, 4)] for h in hexes], float)


STONE = ramp("1c1712", "3b342c", "5c5246", "7e7262", "a2947e")
LAVA = ramp("5a1606", "b83408", "f06a10", "ffa828", "ffe070")
CRYSTAL = ramp("16304e", "2c6aa0", "52a8d8", "9adcf4", "e4fbff")
VIOLET = ramp("241848", "4a3490", "7c64cc", "b0a0f0", "e4dcff")
WOOD = ramp("20140a", "46301a", "6c4c2a", "94703e", "bc985a")
LEAF = ramp("12260c", "284a16", "447024", "6a9a34", "98c452")
STEEL = ramp("10141c", "2a323e", "465262", "687888", "98a8b4")
RED = ramp("3a0808", "7c1014", "bc2420", "ee5038", "ffa078")
GOLD = ramp("3c2806", "7c5a10", "b88c22", "e6be48", "fff0a0")
OLIVE = ramp("16160e", "36362a", "565644", "7a7a62", "a4a48a")
FLESH = ramp("380c04", "7c220a", "b84414", "e27428", "ffb45a")
PINK = ramp("5a1838", "a84070", "dc78a0", "f6aac4", "ffdce8")
CREAM = ramp("6a4a34", "ae8a66", "dcc098", "f2e0c0", "fffaea")
FUR = ramp("28123e", "4e2870", "7844a0", "a26ac8", "cc9ee8")
JELLY = ramp("5c0e1a", "a82838", "e05058", "f88880", "ffd0c4")
JGREEN = ramp("32440c", "648018", "98b830", "c4de5c", "eeffa8")
JYEL = ramp("5c3806", "a86c10", "e4a428", "f8cc58", "fff0ac")
COOKIE = ramp("402410", "805228", "b88448", "dcac6a", "f4d49c")
CHOC = ramp("180a06", "3a1a0e", "5e2e1a", "88482a", "b87a50")
MAROON = ramp("200a0c", "44181a", "6c2a26", "904438", "b8684c")
BONE = ramp("342220", "705040", "a47c60", "ceac82", "eed6ac")
RAINBOW = [ramp("4a0c10", "9c2024", "dc4040", "f47868", "ffc0ac"), ramp("4c2806", "a45c10", "e89028", "f8b858", "ffe4a8"),
           ramp("4a4006", "988410", "dcc428", "f4e25c", "fffab0"), ramp("0e3c14", "207c30", "44b458", "80dc88", "c8f8c8"),
           ramp("0c2850", "2058a0", "4090dc", "80c0f4", "c8e8ff"), ramp("2c104c", "5c2c94", "9058cc", "bc90ec", "e8d0ff")]


class Art:
    """Lienzo donde se dibuja en tonos 0..4 de una paleta; 0 es el borde oscuro."""

    def __init__(self, h, seed):
        self.h = h
        self.rgb = np.zeros((h, W, 3)); self.on = np.zeros((h, W), bool); self.glow = np.zeros((h, W), bool)
        self.rng = np.random.default_rng(seed)
        self.y, self.x = np.mgrid[0:h, 0:W].astype(float)
        self.dith = ((self.x + self.y) % 2) * .35 - .17

    # ---- máscaras ----
    def poly(self, *pts):
        im = Image.new("1", (W, self.h)); ImageDraw.Draw(im).polygon([tuple(p) for p in pts], fill=1)
        return np.array(im)

    def ell(self, cx, cy, rx, ry=None): return ((self.x - cx) / rx) ** 2 + ((self.y - cy) / (ry or rx)) ** 2 <= 1

    # ---- pintar ----
    def put(self, m, tone, pal, glow=False, edge=True):
        """Pinta la máscara con esos tonos; borde oscuro y filo de luz arriba a la izquierda."""
        tone = np.broadcast_to(np.asarray(tone, float), m.shape).copy()
        if edge:
            p = np.pad(m, 2)
            inner = p[1:-3, 2:-2] & p[3:-1, 2:-2] & p[2:-2, 1:-3] & p[2:-2, 3:-1]
            lit = m & ~(p[0:-4, 2:-2] & p[2:-2, 0:-4]); low = m & ~(p[4:, 2:-2] & p[2:-2, 4:])
            tone[low] -= .8; tone[lit] += .8
            tone = np.clip(tone, 1, 4); tone[m & ~inner] = 0
        idx = np.clip(np.rint(tone + self.dith * (tone > .5)), 0, 4).astype(int)
        self.rgb[m] = pal[idx][m]; self.on |= m; self.glow[m] = glow

    def ball(self, cx, cy, rx, pal, ry=None, glow=False):
        ry = ry or rx; m = self.ell(cx, cy, rx, ry)
        u, v = (self.x - cx) / rx, (self.y - cy) / ry
        z = np.sqrt(np.clip(1 - u * u - v * v, 0, 1))
        self.put(m, .5 + 3.2 * np.clip(-.45 * u - .6 * v + .66 * z, 0, 1), pal, glow)

    def jelly(self, cx, cy, r, pal, pal2=None):
        self.ball(cx, cy, r, pal)
        if pal2 is not None:
            m = self.ell(cx, cy, r - 2) & (self.y + .3 * (self.x - cx) > cy + 2)
            self.put(m, 2.2 - (self.y - cy) / r * .9, pal2, edge=False)
        self.put(self.ell(cx - r * .4, cy - r * .45, r * .22, r * .14), 4, pal, edge=False)
        for _ in range(int(r * .6)):      # azúcar
            a, d = self.rng.random() * 6.28, r * .85 * self.rng.random() ** .5
            self.put(self.ell(cx + d * math.cos(a), cy + d * math.sin(a), 1.2), 4, pal, edge=False)

    def slab(self, pts, pal, tone=2.2): self.put(self.poly(*pts), tone, pal)

    def gem(self, bx, by, ang, ln, wd, pal=CRYSTAL):
        """Cristal: prisma con punta, mitad clara y mitad oscura."""
        d = np.array([math.cos(ang), math.sin(ang)]); n = np.array([-d[1], d[0]]); b = np.array([bx, by])
        q = lambda s, t: tuple(b + d * s * ln + n * t * wd)
        self.slab([q(0, -.7), q(.72, -1), q(1, 0), q(.72, 1), q(0, .7)], pal, 2)
        lit, dim = (-1, 1) if n[0] * .55 + n[1] * .83 > 0 else (1, -1)
        self.put(self.poly(q(.03, 0), q(.72, 0), q(.95, 0), q(.7, lit * .82), q(.03, lit * .55)), 3.2, pal, edge=False)
        self.put(self.poly(q(.03, 0), q(.72, 0), q(.95, 0), q(.7, dim * .82), q(.03, dim * .55)), 1.4, pal, edge=False)
        self.put(self.poly(q(.72, 0), q(.95, 0), q(.72, lit * .8)), 4, pal, edge=False)

    def cobble(self, m, cell, pal, vein=None, p=.35, gap=1.7, shade=None):
        """Llena la máscara de bloques irregulares; algunas juntas brillan (vein)."""
        gx, gy = W // cell + 3, self.h // cell + 3
        px = (np.arange(gx)[None] + self.rng.random((gy, gx)) * .8 - 1) * cell
        py = (np.arange(gy)[:, None] + self.rng.random((gy, gx)) * .8 - 1) * cell
        pts = np.stack([px.ravel(), py.ravel()], 1)
        d = np.sqrt((self.x[..., None] - pts[:, 0]) ** 2 + (self.y[..., None] - pts[:, 1]) ** 2)
        o = np.argsort(d, axis=2)[..., :2]
        d1, d2 = np.take_along_axis(d, o[..., :1], 2)[..., 0], np.take_along_axis(d, o[..., 1:], 2)[..., 0]
        c = pts[o[..., 0]]
        tone = 2.1 - ((self.x - c[..., 0]) * .55 + (self.y - c[..., 1]) * .8) / cell * 1.7 + (self.rng.random(len(pts)) * .8 - .4)[o[..., 0]]
        if shade is not None: tone = tone + shade
        joint = d2 - d1 < gap
        tone[joint] = 0
        self.put(m, tone, pal)
        if vein is not None:
            key = (np.minimum(o[..., 0], o[..., 1]) * 7919 + np.maximum(o[..., 0], o[..., 1]) * 104729) % 1000
            self.put(m & joint & (key < p * 1000), 2.6, vein, glow=True, edge=False)

    def tube(self, pts, radius, pal, plate=0, spikes=0, stripes=None, vein=None, fur=0, sag=0, ring=0, flat=0):
        """Tubo a lo largo de una curva de Bézier. plate = escamas; stripes = (paleta, ancho); ring = anillos; fur = pelo."""
        r = radius if callable(radius) else (lambda t: radius + 0 * t)
        t = np.linspace(0, 1, 600); p = [np.outer(np.ones_like(t), q) for q in np.array(pts, float)]
        while len(p) > 1: p = [a + (b - a) * t[:, None] for a, b in zip(p, p[1:])]
        c = p[0]; s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(c, axis=0).T))])
        k = np.linspace(0, s[-1], int(s[-1] * 2) + 2)
        tt = np.interp(k, s, t); cx, cy = np.interp(k, s, c[:, 0]), np.interp(k, s, c[:, 1])
        dx, dy = np.gradient(cx), np.gradient(cy); n = np.hypot(dx, dy) + 1e-9; dx, dy = dx / n, dy / n
        nx, ny = -dy, dx
        rr = np.array([r(q) for q in tt], float)
        if spikes: rr = rr + np.clip(1 - (k % spikes) / spikes * 2.2, 0, 1) * rr * .38
        if ring: rr = rr * (1 + .1 * np.cos(k / ring * 6.283))
        vmax = rr.max(); u = np.linspace(-1, 1, int(vmax * 4) + 3)
        K, U = np.meshgrid(np.arange(len(k)), u, indexing="ij")
        R = rr[K]
        if fur: R = R * (1 + fur * self.rng.random(K.shape) * (np.abs(U) > .8))
        X = np.rint(cx[K] + nx[K] * U * R).astype(int); Y = np.rint(cy[K] + ny[K] * U * R).astype(int)
        lit = -(nx * .55 + ny * .83)[K]; S = k[K]
        tone = 2 + 1.65 * U * lit * (1 - flat) + .5 * (1 - U * U)
        g = np.zeros(K.shape, bool)
        if plate:
            f = ((S + np.abs(U) * plate * .45) % plate) / plate
            tone = np.where(f < .14, .3, np.where(f < .34, tone + .9, np.where(f > .8, tone - .8, tone)))
        if ring: tone = np.where((S % ring) / ring < .16, .4, tone)
        if fur: tone = tone + (self.rng.random(K.shape) - .5) * .5 + .9 * np.sin(S * .55 + np.sin(U * 5) * 2.4) * .7
        tone = np.where(np.abs(U) > 1 - 1.6 / np.maximum(R, 2), 0, tone)
        tone = tone + ((X + Y) % 2) * .35 - .17
        idx = np.clip(np.rint(tone), 0, 4).astype(int)
        col = pal[idx]
        if stripes is not None:
            pal2, wd = stripes; z = ((S + U * R * .8) % (2 * wd)) < wd
            col = np.where(z[..., None], pal2[idx], col)
        if vein is not None:
            w = np.abs(U - .45 * np.sin(S * .11) - .15 * np.sin(S * .31)) < 1.1 / np.maximum(R, 1.5)
            w &= np.abs(U) < .8; col = np.where(w[..., None], vein[3], col); g |= w
        ok = (X >= 0) & (X < W) & (Y >= 0) & (Y < self.h)
        # la máscara primero, para que no queden agujeros por redondeo
        self.rgb[Y[ok], X[ok]] = col[ok]; self.on[Y[ok], X[ok]] = True; self.glow[Y[ok], X[ok]] = g[ok]

    def both(self, f):
        """Dibuja a los dos lados del taladro: f(s) con s = -1 izquierda, 1 derecha."""
        f(-1); f(1)

    def drip(self, y0, amp, pal, x0=0, x1=W, thick=16, seed=0, tone=2.6):
        """Glaseado que chorrea: borde de arriba recto y de abajo con gotas."""
        b = y0 + thick + amp * (.5 + .5 * np.sin(self.x * .19 + seed) * np.sin(self.x * .071 + seed * 2.1)) ** 1.6
        m = (self.y >= y0 + 3 * np.sin(self.x * .05 + seed)) & (self.y <= b) & (self.x >= x0) & (self.x < x1)
        self.put(m, tone - (self.y - y0) / (thick + amp) * .9, pal)
        self.put(m & (np.abs(self.y - y0 - 5) < 1.2), 4, pal, edge=False)

    def rivets(self, pts, pal):
        for x, y in pts: self.ball(x, y, 2.6, pal)

    def noise(self, n):
        g = self.rng.random((self.h // n + 2, W // n + 2)); y, x = self.y / n, self.x / n
        i, j = y.astype(int), x.astype(int); fy, fx = y - i, x - j
        return (g[i, j] * (1 - fx) + g[i, j + 1] * fx) * (1 - fy) + (g[i + 1, j] * (1 - fx) + g[i + 1, j + 1] * fx) * fy

    def save(self, name, dirt=.79):
        """Medio tapado de tierra, apagado y con sombra alrededor: no debe parecer enemigo ni roca (igual que el dragón)."""
        w, h = W, self.h
        edge = np.minimum.reduce([self.x, w - 1 - self.x, self.y, h - 1 - self.y]) / 24
        solid = self.on & ((.65 * self.noise(20) + .35 * self.noise(6)) < np.minimum(dirt, .05 + edge * .75))
        lum = (self.rgb @ [.35, .5, .15])[..., None]
        out = np.where(self.glow[..., None], self.rgb * [.78, .72, .7], (self.rgb * .62 + lum * .38) * .56 + [10, 8, 15])
        near = np.zeros_like(solid); p = np.pad(solid, 3)
        for dy in range(-3, 4):
            for dx in range(-3, 4):
                if dx * dx + dy * dy <= 10: near |= p[3 + dy:3 + dy + h, 3 + dx:3 + dx + w]
        img = np.zeros((h, w, 4), np.uint8)
        img[near] = (8, 6, 10, 150)
        img[solid, :3] = np.clip(out, 0, 255)[solid]; img[solid, 3] = 255
        os.makedirs(OUT, exist_ok=True)
        path = os.path.join(OUT, name + ".png")
        Image.fromarray(img).quantize(64, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(path, optimize=True)
        return os.path.getsize(path)


taper = lambda a, b, e=1.: (lambda t: a + (b - a) * t ** e)
R = {}


def part(world, k, h):
    def deco(f): R[(world, k)] = (h, f); return f
    return deco


# ---------- 2 Valle de Ceniza: volcán ----------
@part(2, "a", 230)
def _(a):       # pata de piedra con dedos
    leg = a.poly((150, 0), (236, 0), (226, 70), (176, 128), (104, 132), (96, 84))
    for b, m, t in [((110, 116), (50, 104), (28, 150)), ((120, 124), (76, 150), (66, 196)), ((146, 124), (128, 170), (128, 214)), ((168, 118), (200, 150), (194, 200))]:
        a.tube([b, m, t], taper(20, 13), STONE, ring=26); a.gem(t[0], t[1] - 4, math.pi / 2, 22, 9, STONE)
    a.cobble(leg, 30, STONE, LAVA, .45)

@part(2, "b", 270)
def _(a):       # lomo de rocas con ríos de lava
    a.cobble(a.ell(CX, 135, 104, 128), 34, STONE, LAVA, .42, 2.6)
    a.tube([(CX - 34, 14), (40, 80), (100, 150), (48, 250)], lambda t: 5 + 2 * math.sin(t * 9), LAVA)
    a.tube([(CX + 36, 20), (206, 90), (140, 160), (196, 244)], lambda t: 4 + 2 * math.sin(t * 8), LAVA)
    a.glow |= np.all(a.rgb == LAVA[3], axis=2) | np.all(a.rgb == LAVA[2], axis=2)

@part(2, "c", 280)
def _(a):       # cráter: el taladro entra por la boca
    a.cobble(a.ell(CX, 150, 108, 122), 32, STONE, LAVA, .3)
    hole = a.ell(CX, 128, 74, 84)
    a.put(hole, 1.6 + 1.6 * a.noise(12), LAVA, glow=False)
    a.put(hole & (a.noise(9) > .74), 2.6, LAVA, glow=True, edge=False)
    for i in range(15):
        g = i / 15 * 6.283; x, y = CX + 82 * math.cos(g), 132 + 92 * math.sin(g)
        a.gem(x, y, g + math.pi, 24 + 8 * (i % 3), 13, STONE)


# ---------- 3 Cuevas de Cristal: reina de cristal ----------
@part(3, "a", 240)
def _(a):       # racimo de cristales
    for x, y, g, l, w, p in [(20, 230, -1.2, 110, 14, VIOLET), (206, 236, -2.0, 130, 15, VIOLET), (60, 234, -1.75, 190, 19, CRYSTAL), (176, 236, -1.35, 200, 20, CRYSTAL),
                             (38, 236, -2.0, 90, 13, CRYSTAL), (92, 236, -1.45, 130, 15, VIOLET), (146, 238, -1.7, 120, 14, VIOLET), (200, 238, -1.1, 80, 12, CRYSTAL)]:
        a.gem(x, y, g, l, w, p)
    a.cobble(a.poly((0, 240), (0, 214), (50, 204), (110, 216), (180, 206), (236, 216), (236, 240)), 20, STONE)

@part(3, "b", 270)
def _(a):       # caparazón de piedra con hileras de cristal
    a.cobble(a.ell(CX, 140, 104, 126), 30, STONE, CRYSTAL, .3, 2.2)
    for y in (62, 128, 194):
        for s in (-1, 1):
            for i, d in enumerate((44, 76)):
                a.gem(CX + s * d, y + 20 - i * 10, -math.pi / 2 + s * (.25 + .2 * i), 46 - 6 * i, 11, CRYSTAL if (i + y) % 4 else VIOLET)

@part(3, "c", 280)
def _(a):       # corona: cristales que apuntan al taladro
    a.cobble(a.ell(CX, 150, 110, 122) & ~a.ell(CX, 138, 84, 96), 24, STONE, VIOLET, .4)
    for i in range(16):
        g = i / 16 * 6.283 + .2; x, y = CX + 96 * math.cos(g), 146 + 108 * math.sin(g)
        a.gem(x, y, g + math.pi, 50 if i % 2 else 34, 12, CRYSTAL if i % 2 else VIOLET)


# ---------- 4 Reino Musgoso: árbol guardián ----------
def leaves(a, cx, cy, r):
    for i in range(9):
        g = i / 9 * 6.283; a.ball(cx + r * .62 * math.cos(g), cy + r * .55 * math.sin(g), r * .48, LEAF)
    a.ball(cx - 2, cy - 3, r * .6, LEAF)

@part(4, "a", 230)
def _(a):       # raíces que bajan buscando
    for p, r0 in [([(236, 10), (150, 40), (60, 60), (40, 150), (74, 214)], 20), ([(236, 40), (190, 100), (120, 110), (120, 200)], 17),
                  ([(236, 60), (200, 120), (210, 170), (180, 220)], 16), ([(120, 58), (60, 40), (16, 70), (20, 120)], 10), ([(60, 110), (30, 130), (36, 170), (14, 200)], 7)]:
        a.tube(p, taper(r0, 2.5, .9), WOOD, fur=0, ring=0, vein=None, plate=0)
    for x, y in [(66, 74), (150, 52), (50, 142), (196, 132)]: a.ball(x, y, 7, LEAF); a.ball(x + 8, y + 4, 5, LEAF)

@part(4, "b", 280)
def _(a):       # tronco con ramas como costillas
    def ribs(s):
        for i in range(6):
            y = 26 + i * 40; l = 74 + 14 * math.sin(math.pi * (i + 1) / 7)
            a.tube([(CX, y), (CX + s * l * .8, y - 16), (CX + s * l * 1.2, y + 24), (CX + s * l * .8, y + 58)], taper(9, 2, .8), WOOD)
            a.tube([(CX + s * l * .8, y + 6), (CX + s * l * 1.1, y - 6), (CX + s * l * 1.2, y - 18)], taper(4, 1.5), WOOD)
            if i % 2 == 0: a.ball(CX + s * l * .95, y + 22, 8, LEAF); a.ball(CX + s * l * .86, y + 28, 6, LEAF)
    a.both(ribs)
    a.tube([(CX, -10), (CX - 8, 140), (CX, 290)], lambda t: 26 + 3 * math.sin(t * 14), WOOD)
    for dx in (-15, -5, 7, 17): a.tube([(CX + dx, -5), (CX + dx - 9, 140), (CX + dx, 285)], 1.6, WOOD[:1].repeat(5, 0))

@part(4, "c", 290)
def _(a):       # mano de ramas con copas de hojas
    def hand(s):
        a.tube([(CX + s * 20, 250), (CX + s * 96, 262), (CX + s * 100, 170), (CX + s * 74, 120)], taper(20, 6), WOOD)
        a.tube([(CX + s * 14, 236), (CX + s * 64, 200), (CX + s * 66, 110), (CX + s * 40, 50)], taper(18, 5), WOOD)
        a.tube([(CX + s * 88, 190), (CX + s * 108, 170), (CX + s * 104, 150)], taper(7, 3), WOOD)
        leaves(a, CX + s * 46, 50, 28); leaves(a, CX + s * 82, 122, 25)
    a.both(hand)
    a.ball(CX, 214, 40, WOOD, 20)
    a.tube([(CX, 216), (CX - 4, 250), (CX, 300)], lambda t: 40 - 8 * math.sin(t * 3), WOOD)
    for dx in (-24, -10, 6, 20): a.tube([(CX + dx, 212), (CX + dx + 5, 250), (CX + dx, 295)], 1.7, WOOD[:1].repeat(5, 0))


# ---------- naves: chapas y costillas de metal ----------
def ribcage(a, pal, spine, glow, n=6, hazard=False):
    """Esqueleto de nave: cuadernas dobladas con remaches y una viga central."""
    def side(s):
        for i in range(n):
            y = 20 + i * (a.h - 60) / (n - 1); l = 76 + 12 * math.sin(math.pi * (i + 1) / (n + 1))
            p = [(CX + s * 12, y - 8), (CX + s * l * .72, y - 14), (CX + s * l, y + 4), (CX + s * (l - 4), y + 32), (CX + s * (l - 14), y + 34), (CX + s * (l - 13), y + 12), (CX + s * l * .66, y), (CX + s * 12, y + 7)]
            a.slab(p, pal, 2.4)
            a.rivets([(CX + s * 34, y - 3), (CX + s * (l - 9), y + 13)], pal)
            if i < n - 1 and i % 2 == 0: a.tube([(CX + s * (l - 10), y + 32), (CX + s * (l - 20), y + 44), (CX + s * (l - 12), y + 56)], 2.2, glow)
    a.both(side)
    a.slab([(CX - 20, -5), (CX + 20, -5), (CX + 20, a.h + 5), (CX - 20, a.h + 5)], spine, 2.2)
    for y in range(6, a.h, 24):
        a.put(a.poly((CX - 14, y), (CX + 14, y), (CX + 10, y + 14), (CX - 10, y + 14)), 1.4, spine)
        if y % 48 == 6: a.put(a.poly((CX - 7, y + 4), (CX + 7, y + 4), (CX + 5, y + 10), (CX - 5, y + 10)), 2.8, glow, glow=True)

def circuit(a, pts, pal):
    for p, q in zip(pts, pts[1:]): a.put(a.poly((p[0] - 1, p[1] - 1), (p[0] + 1, p[1] + 1), (q[0] + 1, q[1] + 1), (q[0] - 1, q[1] - 1)), 2.6, pal, True, False)
    a.ball(*pts[-1], 3.4, pal, glow=True)

# 5 Nave nodriza
@part(5, "a", 240)
def _(a):       # punta de un ala blindada
    a.slab([(40, 14), (64, 22), (78, 84), (150, 116), (236, 150), (236, 240), (150, 218), (62, 176), (22, 110)], STEEL, 2.1)
    a.slab([(44, 28), (58, 32), (70, 86), (52, 104), (32, 104)], STEEL, 2.8)
    a.slab([(74, 96), (146, 126), (138, 160), (66, 122)], STEEL, 2.5)
    a.slab([(154, 130), (230, 158), (230, 186), (148, 164)], STEEL, 1.7)
    circuit(a, [(60, 134), (92, 152), (126, 176), (126, 192)], RED); circuit(a, [(236, 206), (190, 196), (168, 176)], RED)
    a.rivets([(50, 58), (62, 110), (112, 122), (200, 168)], STEEL)

@part(5, "b", 270)
def _(a): ribcage(a, STEEL, STEEL, RED)

@part(5, "c", 290)
def _(a):       # los dos cuernos de la nave, abiertos a los lados
    def horn(s):
        X = lambda *p: [(CX + s * x, y) for x, y in p]
        a.slab(X((62, 12), (78, 16), (98, 100), (98, 214), (52, 288), (0, 288), (0, 222), (40, 206), (56, 130)), STEEL, 2)
        a.slab(X((66, 26), (75, 30), (90, 104), (74, 132), (62, 122)), STEEL, 2.9)
        a.slab(X((74, 142), (92, 118), (92, 206), (72, 226)), STEEL, 1.6)
        a.slab(X((40, 216), (64, 226), (46, 276), (20, 276)), STEEL, 2.6)
        circuit(a, X((94, 110), (68, 150), (66, 200)), RED); circuit(a, X((84, 240), (60, 262), (44, 246)), RED)
    a.both(horn)
    a.slab([(CX - 30, 222), (CX, 206), (CX + 30, 222), (CX + 18, 276), (CX - 18, 276)], RED, 2.4)

# 6 Nave dorada
@part(6, "a", 230)
def _(a):       # ala dorada
    a.slab([(20, 70), (44, 50), (236, 120), (236, 200), (120, 170), (54, 130), (46, 204), (30, 208)], GOLD, 2.3)
    for i in range(5):
        x = 64 + i * 36; a.slab([(x, 74 + i * 12), (x + 28, 84 + i * 12), (x + 24, 120 + i * 12), (x + 2, 108 + i * 12)], GOLD, 3 if i % 2 else 1.7)
    a.put(a.poly((30, 96), (40, 92), (40, 160), (32, 164)), 3, CRYSTAL, True)
    circuit(a, [(236, 176), (170, 160), (130, 142)], CRYSTAL)

@part(6, "b", 270)
def _(a): ribcage(a, GOLD, GOLD, CRYSTAL)

@part(6, "c", 290)
def _(a):       # tobera: anillos de oro alrededor del taladro
    for r, p, t in [(106, GOLD, 2.2), (92, GOLD, 1.3), (80, GOLD, 3)]:
        a.put(a.ell(CX, 146, r, r * 1.28) & ~a.ell(CX, 146, r - 12, (r - 12) * 1.28), t - (a.y - 146) / 150, p)
    for i in range(18):
        g = i / 18 * 6.283; x, y = CX + 93 * math.cos(g), 146 + 119 * math.sin(g)
        a.slab([(x - 6, y - 8), (x + 6, y - 8), (x + 5, y + 8), (x - 5, y + 8)], GOLD, 3)
        if i % 3 == 0: a.ball(x, y, 4, CRYSTAL, glow=True)
    a.put(a.ell(CX, 146, 68, 87), 1 + a.noise(14), ramp("06121e", "0c2438", "184464", "2c7098", "58a8cc"))

# 7 Nave tenaza
@part(7, "a", 240)
def _(a):       # cable grueso con gancho
    a.tube([(236, 6), (150, 20), (150, 100), (70, 90)], 13, OLIVE, ring=12)
    a.slab([(84, 66), (96, 116), (50, 128), (38, 84)], OLIVE, 2.6)
    for i in range(3): a.put(a.poly((50 + i * 14, 84 - i * 4), (57 + i * 14, 82 - i * 4), (66 + i * 13, 118 - i * 3), (59 + i * 13, 120 - i * 3)), 2.6, GOLD, edge=False)
    a.tube([(58, 112), (10, 150), (30, 226), (110, 220), (110, 176)], taper(14, 5), OLIVE, ring=0)
    a.rivets([(48, 92), (88, 82), (60, 122), (90, 108)], OLIVE)

@part(7, "b", 270)
def _(a):
    ribcage(a, OLIVE, OLIVE, FLESH)
    for y in range(8, 262, 44):
        for i in range(-1, 2): a.put(a.poly((CX + i * 12 - 5, y + 18), (CX + i * 12 + 1, y + 18), (CX + i * 12 + 7, y + 30), (CX + i * 12 + 1, y + 30)), 2.8, GOLD, edge=False)

@part(7, "c", 290)
def _(a):       # la tenaza abierta
    def arm(s):
        X = lambda *p: [(CX + s * x, y) for x, y in p]
        a.slab(X((44, 20), (64, 14), (98, 90), (100, 190), (60, 256), (16, 270), (10, 236), (50, 214), (70, 170), (68, 100)), OLIVE, 2.1)
        a.slab(X((60, 24), (90, 92), (82, 104), (72, 96)), OLIVE, 3); a.slab(X((78, 112), (94, 104), (94, 182), (78, 176)), OLIVE, 2.7)
        a.slab(X((72, 190), (88, 196), (62, 240), (48, 230)), OLIVE, 1.6)
        for i in range(4): a.put(a.poly(*X((70, 116 + i * 14), (77, 110 + i * 14), (77, 117 + i * 14), (70, 123 + i * 14))), 2.8, GOLD, edge=False)
        a.ball(CX + s * 82, 204, 7, FLESH, glow=True); a.rivets(X((68, 40), (86, 120), (86, 168), (38, 246)), OLIVE)
    a.both(arm)
    a.ball(CX, 256, 30, OLIVE); a.ball(CX, 256, 14, FLESH)

# 8 Esfera de tentáculos
def tentacle(a, p, r0, suck=1):
    a.tube(p, taper(r0, 2, .85), FLESH, vein=None)
    t = np.linspace(.04, .82, int(r0 * .75) + 4); q = [np.outer(np.ones_like(t), v) for v in np.array(p, float)]
    while len(q) > 1: q = [u + (v - u) * t[:, None] for u, v in zip(q, q[1:])]
    c = q[0]; d = np.gradient(c, axis=0); d /= np.hypot(*d.T)[:, None] + 1e-9
    for (x, y), (dx, dy), k in zip(c, d, t):
        r = (r0 + (2 - r0) * k ** .85); a.ball(x - dy * r * .45 * suck, y + dx * r * .45 * suck, max(1.6, r * .3), JYEL)

@part(8, "a", 240)
def _(a):       # un tentáculo solo
    tentacle(a, [(240, 226), (120, 236), (30, 180), (40, 60), (110, 40), (84, 84)], 27)
    tentacle(a, [(240, 120), (190, 110), (170, 60), (200, 30)], 12)

@part(8, "b", 280)
def _(a):       # casco redondo reventado, con tentáculos saliendo
    a.cobble(a.ell(CX, 140, 98, 132), 40, OLIVE, FLESH, .5, 2.4)
    for i in range(9): a.put(a.ell(CX, 140, 98, 132) & ~a.ell(CX, 140, 88, 121) & (np.floor((a.x + a.y) / 12) % 2 == 0), 2.6, GOLD, edge=False)
    def out(s):
        for y, l in [(50, 50), (110, 66), (170, 62), (226, 44)]:
            a.ball(CX + s * 44, y, 17, FLESH); tentacle(a, [(CX + s * 40, y), (CX + s * (40 + l), y - 26), (CX + s * (44 + l), y + 26), (CX + s * (24 + l), y + 40)], 12, s)
    a.both(out)

@part(8, "c", 300)
def _(a):       # tentáculos que suben a los lados
    def side(s):
        tentacle(a, [(CX + s * 20, 290), (CX + s * 120, 270), (CX + s * 96, 130), (CX + s * 60, 90), (CX + s * 96, 60)], 20, s)
        tentacle(a, [(CX + s * 14, 270), (CX + s * 70, 230), (CX + s * 74, 110), (CX + s * 40, 20), (CX + s * 74, 14)], 18, -s)
        tentacle(a, [(CX + s * 10, 280), (CX + s * 50, 250), (CX + s * 40, 190)], 12, s)
    a.both(side); a.ball(CX, 280, 46, FLESH, 40)


# ---------- 9 Torta con velas ----------
def candle(a, x, y0, y1, r, pal2=PINK, flame=True):
    a.tube([(x, y1), (x, y0)], r, CREAM, stripes=(pal2, r * 1.1))
    a.ball(x, y0, r, CREAM, r * .45)
    a.drip(y0, r * 1.4, CREAM, x - r, x + r, 5, x)
    if flame:
        a.tube([(x, y0), (x, y0 - r * .8)], 1.4, CHOC)
        a.put(a.poly((x, y0 - r * 3.6), (x + r * .75, y0 - r * 1.6), (x + r * .4, y0 - r * .6), (x - r * .4, y0 - r * .6), (x - r * .75, y0 - r * 1.6)), 2.4, LAVA, True)
        a.put(a.ell(x, y0 - r * 1.3, r * .34, r * .6), 4, LAVA, True, False)

@part(9, "a", 250)
def _(a):       # velas gigantes
    candle(a, 196, 104, 260, 17, JYEL); candle(a, 50, 82, 260, 21); candle(a, 150, 150, 260, 15); candle(a, 92, 170, 260, 14, JYEL)

@part(9, "b", 280)
def _(a):       # pisos con crema y perlas
    a.put(a.poly((14, 10), (222, 10), (222, 270), (14, 270)), 2.3, CREAM)
    for k, y in enumerate((10, 98, 186)):
        a.put((a.y > y + 48) & (a.y < y + 62) & (a.x > 14) & (a.x < 222), 2.2, JELLY)
        a.drip(y + 6, 26, PINK, 14, 222, 16, k * 2.3)
        for i in range(11): a.ball(22 + i * 19.4, y + 6, 11, PINK); a.ball(20 + i * 19.4, y + 2, 5, PINK)
        for i in range(13): a.ball(22 + i * 16, y + 74 + 5 * math.sin(i * .8), 6, PINK if i % 2 else CREAM)

@part(9, "c", 290)
def _(a):       # ronda de velas alrededor del taladro
    a.put(a.ell(CX, 190, 106, 90), 2.4, PINK)
    a.put(a.ell(CX, 184, 92, 76), 2.8 - (a.y - 180) / 200, CREAM)
    for i in range(20):
        g = i / 20 * 6.283; a.ball(CX + 97 * math.cos(g), 188 + 82 * math.sin(g), 13, PINK)
    for x, y, c in [(52, 74, PINK), (184, 74, JYEL), (32, 122, JYEL), (204, 122, PINK)]: candle(a, x, y, y + 104, 14, c)
    for _ in range(26):
        x, y = a.rng.uniform(44, 192), a.rng.uniform(200, 250); a.ball(x, y, 5, RAINBOW[a.rng.integers(6)], 3.4)


# ---------- 10 Monstruo de algodón ----------
def claw(a, p, r): a.tube(p, lambda t: r * (1 - t) ** .7 + .8, BONE)

@part(10, "a", 240)
def _(a):       # brazo peludo con una garra
    claw(a, [(64, 92), (10, 110), (30, 214)], 15); claw(a, [(92, 110), (56, 150), (84, 226)], 13)
    a.tube([(240, 60), (150, 40), (110, 70), (62, 90)], lambda t: 40 - 10 * t, FUR, fur=.22)

@part(10, "b", 280)
def _(a):       # panza a rayas, como costillas de pelo
    for i in range(7):
        y = 26 + i * 38; l = 78 + 18 * math.sin(math.pi * (i + 1) / 8)
        a.tube([(CX - l, y + 22), (CX - l * .6, y - 8), (CX, y - 14), (CX + l * .6, y - 8), (CX + l, y + 22)], lambda t: 20 * (1 - (2 * t - 1) ** 6 * .6), FUR if i % 2 else CREAM, fur=.22)
    def spikes(s):
        for i in range(6): claw(a, [(CX + s * 90, 60 + i * 38), (CX + s * 104, 52 + i * 38), (CX + s * 108, 36 + i * 38)], 6)
    a.both(spikes)

@part(10, "c", 290)
def _(a):       # abrazo: dos brazos con garras que se cierran
    def arm(s):
        for y, k in [(84, 0), (60, 1), (44, 2)]: claw(a, [(CX + s * (92 - k * 12), y + 26), (CX + s * (96 - k * 18), y - 26), (CX + s * (56 - k * 12), y - 34 + k * 6)], 11)
        a.tube([(CX + s * 10, 262), (CX + s * 80, 268), (CX + s * 100, 180), (CX + s * 80, 84)], lambda t: 34 - 10 * t ** 2 - 10 * max(0, t - .85) / .15, FUR, fur=.2)
    a.both(arm); a.tube([(CX - 50, 262), (CX, 274), (CX + 50, 262)], 24, CREAM, fur=.2)


# ---------- 11 Gusano de gomitas ----------
@part(11, "a", 230)
def _(a):       # la cola: bolitas que crecen
    for x, y, r, p, q in [(38, 34, 12, JELLY, None), (54, 62, 19, JGREEN, JELLY), (82, 98, 28, JELLY, JYEL), (134, 132, 36, JYEL, JELLY), (196, 172, 46, JGREEN, JELLY)]: a.jelly(x, y, r, p, q)

@part(11, "b", 280)
def _(a):       # el cuerpo zigzaguea por detrás
    for i, (x, y) in enumerate([(56, 40), (112, 72), (172, 104), (186, 160), (128, 190), (66, 206), (60, 250)]):
        a.jelly(x, y, 38, [JELLY, JYEL, JGREEN][i % 3], [JYEL, JELLY, JELLY][i % 3])

@part(11, "c", 300)
def _(a):       # enroscado alrededor del taladro
    n = 13
    for i in range(n):
        g = -1.2 + i / n * 5.6; a.jelly(CX + 80 * math.cos(g), 152 + 108 * math.sin(g), 25 + i * .55, [JGREEN, JELLY, JYEL][i % 3], [JELLY, JYEL, JELLY][i % 3])


# ---------- 12 Galleta ----------
def chip(a, x, y, r): a.ball(x, y, r, CHOC, r * .78)

@part(12, "a", 220)
def _(a):       # migas y un pedazo mordido
    a.cobble(a.ell(214, 130, 104, 92) & ~a.ell(104, 90, 34) & ~a.ell(118, 150, 26), 44, COOKIE, None, gap=1.5)
    for x, y, r in [(166, 76, 13), (198, 126, 15), (150, 180, 12), (214, 190, 11)]: chip(a, x, y, r)
    for x, y, r in [(54, 56, 20), (34, 116, 13), (76, 134, 16), (50, 176, 21), (98, 196, 9), (86, 28, 9)]:
        a.cobble(a.ell(x, y, r, r * .85), 15, COOKIE); chip(a, x + r * .2, y, r * .32)

@part(12, "b", 280)
def _(a):       # la galleta entera, rajada
    a.cobble(a.ell(CX, 140, 106, 130), 58, COOKIE, FLESH, .55, 2.2, shade=.5 * a.noise(8) - .2)
    for x, y, r in [(48, 80, 14), (76, 40, 12), (170, 50, 15), (192, 108, 13), (44, 152, 13), (66, 212, 15), (182, 178, 16), (158, 236, 12), (74, 126, 10), (164, 134, 10)]: chip(a, x, y, r)

@part(12, "c", 290)
def _(a):       # boca de galleta: mordida con dientes de chocolate
    a.cobble(a.ell(CX, 150, 108, 130) & ~a.ell(CX, 134, 70, 92), 36, COOKIE, FLESH, .35)
    for i in range(14):
        g = i / 14 * 6.283 + .1; a.gem(CX + 78 * math.cos(g), 136 + 100 * math.sin(g), g + math.pi, 28, 12, CHOC)
    for x, y, r in [(22, 130, 9), (214, 120, 9), (30, 212, 11), (204, 214, 12), (76, 262, 10), (160, 264, 11)]: chip(a, x, y, r)


# ---------- 13 Charco de chocolate ----------
def melt(a, p, r, drops=()):
    a.tube(p, r, CHOC)
    for x, y, l, w in drops: a.tube([(x, y), (x, y + l)], taper(w * .6, w), CHOC); a.ball(x, y + l, w * 1.15, CHOC)

@part(13, "a", 240)
def _(a):       # gotas y una mano que se hunde
    for b, m, t in [((108, 150), (40, 150), (30, 84)), ((112, 136), (66, 110), (64, 44)), ((130, 130), (110, 80), (112, 28)), ((150, 136), (164, 90), (158, 46)), ((160, 158), (206, 150), (206, 104))]:
        melt(a, [b, m, t], taper(15, 9)); a.ball(*t, 11, CHOC)
    melt(a, [(134, 130), (136, 180), (140, 250)], lambda t: 34 + 6 * t, [(98, 160, 40, 6), (172, 166, 30, 7)])
    for x, y, r in [(36, 176, 13), (60, 214, 9), (204, 196, 14), (186, 34, 8), (30, 38, 9)]: a.ball(x, y, r, CHOC)

@part(13, "b", 280)
def _(a):       # costillas de chocolate que chorrean
    def ribs(s):
        for i in range(6):
            y = 24 + i * 42; l = 76 + 14 * math.sin(math.pi * (i + 1) / 7)
            melt(a, [(CX + s * 10, y), (CX + s * l * .8, y - 14), (CX + s * l * 1.2, y + 20), (CX + s * l * .84, y + 50)], taper(10, 4), [(CX + s * l * .55, y + 4, 16 + (i * 7) % 13, 3.4), (CX + s * l * .85, y + 12, 12 + (i * 5) % 11, 3)])
    a.both(ribs); a.tube([(CX, -10), (CX + 5, 140), (CX, 290)], lambda t: 21 + 2 * math.sin(t * 20), CHOC, ring=36)

@part(13, "c", 290)
def _(a):       # la mano de chocolate, abierta
    for s in (-1, 1):
        for b, m, t, r in [((26, 206), (94, 196), (80, 104), 16), ((14, 190), (56, 150), (46, 44), 17)]:
            melt(a, [(CX + s * b[0], b[1]), (CX + s * m[0], m[1]), (CX + s * t[0], t[1])], taper(r, r * .6), [(CX + s * (t[0] + 4), t[1] + 26, 22, 4)])
            claw(a, [(CX + s * t[0], t[1] + 5), (CX + s * (t[0] + 4), t[1] - 24), (CX + s * (t[0] - 16), t[1] - 34)], r * .55)
    melt(a, [(CX, 180), (CX, 240), (CX, 300)], lambda t: 42 - 6 * math.sin(t * 3), [(CX - 44, 220, 34, 7), (CX + 46, 214, 42, 7)])
    for r in (104, 92): a.put(a.ell(CX, 270, r, 20) & ~a.ell(CX, 270, r - 6, 15) & (np.abs(a.x - CX) > 34), 3, CHOC, edge=False)


# ---------- 14 Frutilla robot ----------
def seeds(a, m, step=26):
    for j, y in enumerate(range(16, a.h, step)):
        for x in range(12 + (j % 2) * step // 2, W, step):
            if m[min(a.h - 1, y), min(W - 1, x)]: a.put(a.ell(x, y, 3, 5), 3, JYEL)

@part(14, "a", 230)
def _(a):       # la punta de la frutilla con su corona de hojas redondas y una tobera
    m = a.ell(214, 126, 116, 96)
    a.put(m, 2.9 - (a.x - 110) / 110 - (a.y - 60) / 200, RED); seeds(a, m)
    for g, l, w in [(1.75, 58, 22), (2.3, 66, 25), (2.85, 72, 27), (3.45, 72, 27), (4.0, 66, 25), (4.55, 58, 22)]:
        x, y = 206 + 104 * math.cos(g), 126 + 86 * math.sin(g); h = g + (.5 if g < 3.14 else -.5) * .5
        d, n = (math.cos(h), math.sin(h)), (-math.sin(h), math.cos(h))
        q = lambda u, v: (x + d[0] * (u * l - 14) + n[0] * v * w, y + d[1] * (u * l - 14) + n[1] * v * w)
        edge = [(u, math.sin(math.pi * u ** .8) ** .7) for u in np.linspace(0, 1, 14)]
        a.slab([q(u, v) for u, v in edge] + [q(u, -v) for u, v in reversed(edge)], LEAF, 2.3)
        a.put(a.poly(*[q(u, v) for u, v in edge], q(1, 0), q(0, 0)), 2.9, LEAF, edge=False)
    a.tube([(98, 126), (62, 128), (26, 116)], taper(17, 21), STEEL, ring=12); a.ball(26, 116, 15, STEEL, 21); a.ball(24, 116, 9, FLESH, 14)

@part(14, "b", 280)
def _(a):       # piel de frutilla con parches de metal
    m = a.ell(CX, 120, 104, 150) & (a.y > 10) & (a.y < 268)
    a.put(m, 2.8 - (a.x - 60) / 130 - (a.y - 100) / 260, RED); seeds(a, m)
    def plate(s):
        X = lambda *p: [(CX + s * x, y) for x, y in p]
        a.slab(X((40, 24), (84, 40), (94, 96), (52, 92)), STEEL, 2.4); a.rivets(X((50, 36), (76, 48), (84, 86), (58, 82)), STEEL)
        a.slab(X((50, 180), (92, 164), (84, 224), (46, 236)), STEEL, 1.9); a.rivets(X((58, 190), (82, 180), (76, 214), (56, 224)), STEEL)
        a.ball(CX + s * 72, 66, 8, JYEL); a.ball(CX + s * 70, 204, 9, RED, glow=True)
    a.both(plate)

@part(14, "c", 290)
def _(a):       # dos puños de robot
    def fist(s):
        X = lambda *p: [(CX + s * x, y) for x, y in p]
        a.tube(X((14, 268), (70, 286), (74, 200)), 15, STEEL, ring=16)
        a.slab(X((46, 124), (100, 124), (96, 214), (52, 214)), STEEL, 2); a.slab(X((62, 140), (84, 140), (82, 200), (64, 200)), JYEL, 1.8)
        a.slab(X((40, 62), (102, 56), (104, 128), (46, 132)), STEEL, 1.8)
        for i in range(4):
            x = 44 + i * 15.5; a.slab(X((x, 34), (x + 14, 34), (x + 14, 84), (x, 86)), STEEL, 2.8); a.slab(X((x + 1, 58), (x + 13, 58), (x + 13, 84), (x + 1, 84)), STEEL, 2.1); a.ball(CX + s * (x + 7), 36, 8.5, STEEL, 9)
        a.slab(X((40, 92), (76, 90), (78, 112), (44, 116)), STEEL, 3); a.rivets(X((54, 206), (94, 206), (52, 134), (94, 134)), STEEL)
    a.both(fist); a.ball(CX, 262, 34, RED)


# ---------- 15 Rey Cacao ----------
def cherry(a, x, y, r):
    a.tube([(x, y - r * .8), (x + r * .4, y - r * 1.8), (x + r, y - r * 2.2)], 1.8, LEAF); a.ball(x, y, r, RED); a.put(a.ell(x - r * .4, y - r * .4, r * .2, r * .16), 4, RED, edge=False)

@part(15, "a", 250)
def _(a):       # el cetro con la cereza
    a.tube([(66, 74), (130, 150), (240, 240)], 11, GOLD, ring=22)
    for t, r in ((.0, 19), (.34, 16), (.68, 16)): a.ball(74 + 166 * t, 84 + 156 * t, r, GOLD)
    for g in (2.4, 3.3, 4.2, 5.1, 6.0): a.gem(66 + 26 * math.cos(g), 70 + 26 * math.sin(g), g, 20, 7, GOLD)
    cherry(a, 62, 66, 32)

@part(15, "b", 280)
def _(a):       # el trono: marco dorado y tapizado rojo
    a.put(a.poly((22, 14), (214, 14), (208, 268), (28, 268)), 1.8, RED)
    for j in range(8):
        for i in range(6): a.ball(38 + i * 32 + (j % 2) * 16, 34 + j * 31, 16, RED)
    for j in range(8):
        for i in range(7): a.ball(22 + i * 32 + (j % 2) * 16, 34 + j * 31, 3.6, GOLD)
    a.tube([(24, 0), (18, 140), (28, 290)], 13, GOLD, ring=30); a.tube([(212, 0), (218, 140), (208, 290)], 13, GOLD, ring=30)
    for y in (30, 90, 150, 210, 262): a.ball(23, y, 15, GOLD); a.ball(213, y, 15, GOLD); a.ball(23, y, 6, RED); a.ball(213, y, 6, RED)

@part(15, "c", 290)
def _(a):       # la corona, y el taladro en el medio
    a.put(a.ell(CX, 196, 104, 60), 1, GOLD)
    a.slab([(14, 190), (22, 70), (52, 142), (74, 36), (100, 140), (118, 50), (136, 140), (162, 36), (184, 142), (214, 70), (222, 190), (206, 236), (160, 258), (CX, 264), (76, 258), (30, 236)], GOLD, 2.3)
    a.put(a.ell(CX, 178, 88, 34) , 1.2 + a.noise(10), CHOC)
    for x, y in [(22, 66), (74, 32), (162, 32), (214, 66)]: a.ball(x, y, 12, RED)
    for i in range(9):
        g = math.pi * (.08 + i / 8 * .84); a.ball(CX + 98 * math.cos(g), 192 + 56 * math.sin(g), 8 if i % 2 else 10, CRYSTAL if i % 2 else RED)
    a.tube([(16, 204), (60, 282), (176, 282), (220, 204)], 5, GOLD, ring=9)


# ---------- 16 Torta arcoíris ----------
@part(16, "a", 250)
def _(a):       # vela a rayas y chispas de colores
    candle(a, 56, 96, 260, 23, RAINBOW[0]); candle(a, 188, 134, 260, 19, RAINBOW[4])
    a.drip(214, 20, CREAM, 0, W, 20, 1)
    for _ in range(46):
        x, y, g = a.rng.uniform(16, 220), a.rng.uniform(150, 226), a.rng.random() * 3.1; d = (6 * math.cos(g), 6 * math.sin(g))
        a.tube([(x - d[0], y - d[1]), (x + d[0], y + d[1])], 3.2, RAINBOW[a.rng.integers(6)])

@part(16, "b", 280)
def _(a):       # pisos con glaseado de colores
    a.put(a.poly((14, 10), (222, 10), (222, 270), (14, 270)), 2.3, COOKIE)
    for k in range(3):
        y = 12 + k * 88; a.put((a.y > y + 58) & (a.y < y + 70) & (a.x > 14) & (a.x < 222), 3, CREAM)
        for j in range(5, -1, -1): a.drip(y + j * 6, 24, RAINBOW[j], 14, 222, 8, k * 1.7)

@part(16, "c", 290)
def _(a):       # aros de arcoíris alrededor del taladro
    for j in range(6):
        r = 108 - j * 9; a.put(a.ell(CX, 150, r, r * 1.22) & ~a.ell(CX, 150, r - 10, (r - 10) * 1.22), 2.7 - (a.y - 150) / 160, RAINBOW[j])
    def side(s):
        for y, r in [(236, 26), (262, 22), (212, 18)]: a.ball(CX + s * (40 + (262 - y) * .9), y, r, CREAM)
    a.both(side); a.ball(CX, 262, 34, CREAM, 24)
    candle(a, 34, 78, 150, 12, RAINBOW[2]); candle(a, 202, 78, 150, 12, RAINBOW[5])


# ---------- 17 Corazón del planeta ----------
def artery(a, p, r0, r1=None, mouth=False):
    a.tube(p, taper(r0, r1 or r0), MAROON, ring=17, vein=LAVA)
    if mouth: x, y = p[-1]; a.ball(x, y, (r1 or r0) * 1.2, MAROON, (r1 or r0) * .8); a.put(a.ell(x, y, (r1 or r0) * .75, (r1 or r0) * .45), 1, ramp("080304", "180608", "2c0c0c", "401412", "581e18"))

@part(17, "a", 250)
def _(a):       # arterias cortadas
    artery(a, [(240, 230), (150, 220), (130, 120), (54, 130), (52, 50)], 25, 17, True)
    artery(a, [(240, 150), (190, 150), (170, 90), (188, 44)], 18, 13, True); artery(a, [(120, 176), (60, 190), (34, 214)], 11, 6)

@part(17, "b", 280)
def _(a):       # jaula de costillas de piedra con lava por dentro
    a.cobble(a.ell(CX, 140, 66, 126), 28, MAROON, LAVA, .6, 2.6)
    def ribs(s):
        for i in range(7):
            y = 16 + i * 36; l = 72 + 16 * math.sin(math.pi * (i + 1) / 8)
            a.tube([(CX + s * 14, y), (CX + s * l * .8, y - 14), (CX + s * l * 1.25, y + 26), (CX + s * l * .84, y + 58)], lambda t: 8 * (1 - t) ** .55 + 1, BONE)
    a.both(ribs); artery(a, [(CX, -10), (CX - 6, 140), (CX, 290)], 20)

@part(17, "c", 300)
def _(a):       # arterias que envuelven el taladro
    def side(s):
        artery(a, [(CX + s * 16, 286), (CX + s * 116, 280), (CX + s * 92, 160), (CX + s * 78, 96)], 21, 14, True)
        artery(a, [(CX + s * 10, 262), (CX + s * 62, 230), (CX + s * 66, 120), (CX + s * 42, 34)], 17, 11, True)
        artery(a, [(CX + s * 88, 200), (CX + s * 108, 186), (CX + s * 104, 150)], 8, 5)
    a.both(side); a.cobble(a.ell(CX, 270, 56, 40), 24, MAROON, LAVA, .7, 2.6)


def run(key):
    w, k = key; h, f = R[key]
    a = Art(h, w * 10 + ord(k)); f(a)
    return w, k, h, a.save(f"m{w}_{k}")


if __name__ == "__main__":
    want = {int(x) for x in sys.argv[1:]}
    with Pool() as pool: res = pool.map(run, [k for k in R if not want or k[0] in want], 1)
    print(len(res), "dibujos,", sum(r[3] for r in res) // 1024, "KB; el más pesado", max(r[3] for r in res))
