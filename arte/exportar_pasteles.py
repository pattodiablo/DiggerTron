#!/usr/bin/env python3
"""Enemigos del planeta Cake (arte de Pat, verde croma) -> static/assets/jefes/<nombre>.png.
Uso (desde la raíz): python3 arte/exportar_pasteles.py   (usa arte/exportar_bicho_croma.py, píxel ~4)"""
import subprocess, sys
ARTE = {   # archivo en arte/pasteles/ -> nombre en jefes/ (clave "rk_<nombre>")
    "chispaChocolate.jpg": "chispaChocolate",   # mundo 13, enemigo rocoso
    "charcoChocolate.jpg": "charcoChocolate",   # mundo 13, guardián
    "copaHelado.jpg": "copaHelado",             # mundo 13, enemigo rocoso 2
    "reyCacao.jpg": "reyCacao",                 # mundo 15, guardián (Selva Negra): rey en su trono
    "frutillaOjo.jpg": "frutillaOjo",           # mundo 14, enemigo rocoso (Torta de Frutilla)
    "frutillaRobot.jpg": "frutillaRobot",       # mundo 14, guardián (Torta de Frutilla)
    "reinaMerengue.jpg": "reinaMerengue",       # mundo 14, enemigo rocoso 2
    "cerezaBomba.jpg": "cerezaBomba",           # mundo 15, enemigo rocoso (Selva Negra)
    "cuervoCaramelo.jpg": "cuervoCaramelo",     # mundo 15, enemigo rocoso 2
    "donaArcoiris.jpg": "donaArcoiris",         # mundo 16, enemigo rocoso (Torta Arcoíris)
    "tortaArcoiris.jpg": "tortaArcoiris",       # mundo 16, guardián: torta de 3 pisos con vela
    "gotaGlaseado.jpg": "gotaGlaseado",         # mundo 16, enemigo rocoso 2 (franja verde igual al fondo: FILL)
    "tortaSelvaNegra.jpg": "tortaSelvaNegra",   # torta de chocolate con cerezas: sin mundo todavía (¿guardián del 16?)
}
KEEP_GREEN = {"frutillaOjo", "frutillaRobot", "reinaMerengue", "donaArcoiris", "tortaArcoiris"}   # tienen verdes propios
BG = {"tortaArcoiris": "112,238,77"}   # fondo verde claro (imagen 2384 px: píxel ~9)
DOWN = {"tortaArcoiris": "9", "gotaGlaseado": "8"}
FILL = {"gotaGlaseado": "725,2110"}   # relleno desde afuera + el hueco de la espiral de la cola
STRICT = {"cuervoCaramelo"}   # vapor y burbujas semitransparentes sobre el verde
NO_SHADOW = {"cerezaBomba": 735}   # sombra en el piso desde esta fila (en el túnel no hay piso): se pinta de verde

def sin_sombra(src, y0):
    import numpy as np
    from PIL import Image
    a = np.asarray(Image.open(src).convert("RGB")).astype(int)
    sat = a.max(-1) - a.min(-1)
    m = (sat < 45) & (a.max(-1) < 120)
    m[:y0] = False
    a[m] = (0, 255, 0)
    out = "/tmp/" + os.path.basename(src) + ".png"
    Image.fromarray(a.astype("uint8")).save(out)
    return out

import os
for src, name in ARTE.items():
    src = "arte/pasteles/" + src
    if name in NO_SHADOW: src = sin_sombra(src, NO_SHADOW[name])
    env = dict(os.environ, KEEP_GREEN="1" if name in KEEP_GREEN else "0", STRICT="1" if name in STRICT else "0", BG=BG.get(name, ""))
    if name in FILL: env["FILL"] = FILL[name]
    subprocess.run([sys.executable, "arte/exportar_bicho_croma.py", src, f"static/assets/jefes/{name}.png", DOWN.get(name, "4")], check=True, env=env)
    print(name)
