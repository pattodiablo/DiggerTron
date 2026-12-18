#!/usr/bin/env python3
"""
Enemigos sacados de las hojas de planificación de Pat (18 dic) -> static/assets/jefes/<nombre>.png, sin el verde.
Uso (desde la raíz): python3 arte/exportar_enemigos_hojas.py   (Pillow y numpy)
"""
import sys, os
import numpy as np
from PIL import Image
from collections import deque
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT=os.path.join(ROOT,'static','assets','jefes'); os.makedirs(OUT, exist_ok=True)
def chroma(im, inset=0):
    a=np.asarray(im.convert('RGB')).astype(np.float32)
    if inset: a=a[inset:-inset, inset:-inset]
    r,g,b=a[...,0],a[...,1],a[...,2]
    green=g-np.maximum(r,b)
    alpha=np.clip((80-green)/40,0,1)
    g2=np.where(green>10, np.minimum(g, np.maximum(r,b)+8), g)
    rgb=np.stack([r,g2,b],-1)
    # quita también el blanco de los bordes de la tarjeta (solo conectado al borde)
    al=alpha>0.5
    H,W=al.shape
    white=(r>235)&(g>235)&(b>235)
    seen=np.zeros_like(al); q=deque()
    for y in range(H):
        for x in (0,W-1):
            if white[y,x]: seen[y,x]=1; q.append((y,x))
    for x in range(W):
        for y in (0,H-1):
            if white[y,x] and not seen[y,x]: seen[y,x]=1; q.append((y,x))
    while q:
        y,x=q.popleft()
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
            ny,nx=y+dy,x+dx
            if 0<=ny<H and 0<=nx<W and white[ny,nx] and not seen[ny,nx]: seen[ny,nx]=1; q.append((ny,nx))
    alpha[seen.astype(bool)]=0
    out=np.dstack([np.clip(rgb,0,255),alpha*255]).astype(np.uint8)
    im=Image.fromarray(out,'RGBA')
    bb=im.getchannel('A').point(lambda v:255 if v>40 else 0).getbbox()
    return im.crop(bb) if bb else im
# Recortes de las hojas de planificación de Pat (arte/hojas/): [hoja, caja (x0, y0, x1, y1), archivo]
CUTS = [
 ('hojaPiedra', (60,1342,302,1672), 'caracolMusgo'), ('hojaPiedra', (348,1356,652,1660), 'tortugaMadera'), ('hojaPiedra', (656,1384,1026,1662), 'arbolGuardian'),
 ('hojaNaves', (14,28,390,276), 'naveGema'), ('hojaNaves', (428,22,776,282), 'naveFlecha'), ('hojaNaves', (784,32,1098,274), 'naveNodriza'),
 ('hojaNaves', (2,420,338,698), 'naveOjo'), ('hojaNaves', (362,436,734,688), 'esferaDorada'), ('hojaNaves', (734,460,1120,682), 'naveDorada'),
 ('hojaNaves', (34,844,318,1186), 'capsulaOxidada'), ('hojaNaves', (358,842,770,1174), 'naveTurbina'), ('hojaNaves', (782,898,1114,1146), 'naveTenaza'),
 ('hojaNaves', (40,1390,412,1668), 'naveHelado'), ('hojaNaves', (432,1392,772,1668), 'turbinaHelado'), ('hojaNaves', (812,1374,1086,1704), 'esferaTentaculos'),
 ('hojaCaramelos', (88,478,304,842), 'conejoAlgodon'), ('hojaCaramelos', (370,438,660,884), 'gatoOvillo'), ('hojaCaramelos', (726,490,1056,820), 'monstruoOjo'),
 ('hojaCaramelos', (118,942,306,1280), 'globoChicle'), ('hojaCaramelos', (386,946,670,1260), 'barraChocolate'), ('hojaCaramelos', (764,846,1026,1386), 'gusanoGomitas'),
 ('hojaCaramelos', (60,1496,370,1796), 'gusanoGelatina'), ('hojaCaramelos', (424,1418,658,1796), 'heladoCono'), ('hojaCaramelos', (718,1494,1070,1798), 'galletaGuardian'),
]
for hoja, box, name in CUTS:
    src = Image.open(os.path.join(ROOT, 'arte', 'hojas', hoja + '.png'))
    chroma(src.crop(box), inset=3).save(os.path.join(OUT, name + '.png'))
# los que eran bichos del tablero y pasan a enemigos rocosos (arte final de Pat, más grande)
for f, name in [('escarabajoBrasa.png', 'escarabajoBrasaRoca'), ('erizoCristal.png', 'erizoCristalRoca'), ('malvaviscoGuardian.png', 'malvaviscoRoca')]:
    im = chroma(Image.open(os.path.join(ROOT, 'arte', f)))
    im.thumbnail((300, 300), Image.BOX); im.save(os.path.join(OUT, name + '.png'))
print('ok', len(CUTS) + 3)
