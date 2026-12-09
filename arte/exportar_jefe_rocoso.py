#!/usr/bin/env python3
"""
Exporta arte/jefeRocoso1.aseprite -> static/assets/jefes/jefeRocoso.png (sin Aseprite, solo Python 3).
- Une todas las capas visibles del primer frame (modo normal).
- Quita el borde verde que deja un fondo verde recortado (píxeles verdes pegados a la transparencia).
Uso (desde la raíz del proyecto): python3 arte/exportar_jefe_rocoso.py [entrada.aseprite] [salida.png]
"""
import os, struct, sys, zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "arte", "jefeRocoso1.aseprite")
DST = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "static", "assets", "jefes", "jefeRocoso.png")


def parse(path):
    d = open(path, "rb").read()
    _, magic, nframes, W, H, depth = struct.unpack_from("<IHHHHH", d, 0)
    if magic != 0xA5E0: raise SystemExit("no es un .aseprite")
    if depth != 32: raise SystemExit("el sprite debe estar en modo RGBA")
    off, layers, frames = 128, [], []
    for _ in range(nframes):
        fbytes, _, oldch, _ = struct.unpack_from("<IHHH", d, off)
        nch = struct.unpack_from("<I", d, off + 12)[0] or oldch
        p, cels = off + 16, []
        for _ in range(nch):
            size, ctype = struct.unpack_from("<IH", d, p)
            body = d[p + 6:p + size]
            if ctype == 0x2004:
                flags, ltype = struct.unpack_from("<HH", body, 0)
                opacity = body[12]
                layers.append(dict(visible=bool(flags & 1), group=ltype != 0, opacity=opacity))
            elif ctype == 0x2005:
                li, x, y, op, ct = struct.unpack_from("<HhhBH", body, 0)
                b = body[16:]
                if ct in (0, 2):
                    w, h = struct.unpack_from("<HH", b, 0)
                    px = zlib.decompress(b[4:]) if ct == 2 else b[4:4 + w * h * 4]
                    cels.append(dict(layer=li, x=x, y=y, op=op, w=w, h=h, px=px))
            p += size
        frames.append(cels)
        off += fbytes
    return W, H, layers, frames


def main():
    W, H, layers, frames = parse(SRC)
    out = bytearray(W * H * 4)
    for c in sorted(frames[0], key=lambda c: c["layer"]):
        L = layers[c["layer"]]
        if not L["visible"] or L["group"]: continue
        k = c["op"] * L["opacity"] / (255 * 255)
        for j in range(c["h"]):
            for i in range(c["w"]):
                X, Y = c["x"] + i, c["y"] + j
                if not (0 <= X < W and 0 <= Y < H): continue
                s = (j * c["w"] + i) * 4
                r, g, b, a = c["px"][s:s + 4]
                a = a * k / 255
                if a <= 0: continue
                t = (Y * W + X) * 4
                da = out[t + 3] / 255
                oa = a + da * (1 - a)
                for n, v in enumerate((r, g, b)):
                    out[t + n] = round((v * a + out[t + n] * da * (1 - a)) / oa)
                out[t + 3] = round(oa * 255)
    # borde verde del fondo recortado
    def green(t): return out[t + 3] and out[t + 1] > out[t] + 18 and out[t + 1] > out[t + 2] + 18
    for _ in range(3):
        kill = []
        for y in range(H):
            for x in range(W):
                t = (y * W + x) * 4
                if not green(t): continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    X, Y = x + dx, y + dy
                    if not (0 <= X < W and 0 <= Y < H) or out[(Y * W + X) * 4 + 3] == 0:
                        kill.append(t); break
        for t in kill: out[t:t + 4] = b"\0\0\0\0"
    # PNG
    raw = b"".join(b"\0" + bytes(out[y * W * 4:(y + 1) * W * 4]) for y in range(H))
    def chunk(tag, data): return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xffffffff)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    os.makedirs(os.path.dirname(DST), exist_ok=True)
    open(DST, "wb").write(png)
    print(f"{DST} ({W}x{H})")


if __name__ == "__main__":
    main()
