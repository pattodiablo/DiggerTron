// Rocas pequeñas propias de cada mundo (Pat, 21 dic): 2 variantes por mundo, y cada una aparece girada.
// Se dibujan por código al entrar al mundo (no pesan en la descarga) y solo viven las del mundo actual.
//
// Cada roca es una lista de piezas en coordenadas propias (−1…1, y hacia abajo). Para girarla se gira la FORMA y se
// vuelve a pintar: el pixel art queda nítido y la luz sigue viniendo de arriba a la izquierda.
//
// Los mundos van por paisaje (Eras.worldSlot): 0–3 piedra, 4–7 estelar, 8–11 malvavisco, 12 Corazón, 13–16 pasteles.

/** Píxel del dibujo en px de textura y tamaño máximo de la rejilla (35×31 → 105×93 px). */
const P = 3, GW = 35, GH = 31;
const LIGHT = [-0.5, -0.68, 0.54];

/** Rampa de color: [contorno, sombra, medio, claro, brillo]. */
type Ramp = [string, string, string, string, string];
type Vec = [number, number];
/** Punto de una pieza: normal (para la luz), rampa propia o un color directo. */
interface Hit { n?: [number, number, number]; pal?: Ramp; c?: string }
interface Piece {
	pal: Ramp;
	at(x: number, y: number): Hit | null;
	/** dibuja su propio borde (separa piezas encimadas) */
	line?: boolean;
	/** grano de la superficie (0 = lisa) */
	grain?: number;
}
interface RockDesign {
	pieces: Piece[];
	/** giros en los que aparece (grados) */
	angles: number[];
	/** colores de los trozos al romperse */
	bits: number[];
}

// ---------- utilidades ----------
const TAU = Math.PI * 2;
/** Azar propio con semilla: la misma roca sale siempre igual. */
const rand = (seed: number) => () => {
	seed = (seed + 0x6d2b79f5) | 0;
	let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hash = (x: number, y: number) => {
	const h = Math.imul((x * 73856093) ^ (y * 19349663), 0x5bd1e995);
	return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
const dome = (nx: number, ny: number): [number, number, number] => [nx, ny, Math.sqrt(Math.max(0.02, 1 - nx * nx - ny * ny))];
const inPoly = (pts: Vec[], x: number, y: number) => {
	let inside = false;
	for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
		const [xi, yi] = pts[i], [xj, yj] = pts[j];
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
	}
	return inside;
};

// ---------- piezas ----------
/** Piedra tallada: contorno irregular y caras planas (cada cara recibe la luz entera). */
const stone = (seed: number, rx: number, ry: number, pal: Ramp, faces = 11, rough = 0.12, cx = 0, cy = 0): Piece => {
	const rnd = rand(seed);
	const corners = 11, rad = Array.from({ length: corners }, () => 1 - rnd() * rough * 2);
	const pts = rad.map((r, k): Vec => {
		const a = (k + (rnd() - 0.5) * 0.5) / corners * TAU;
		return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r];
	});
	const cells = Array.from({ length: faces }, (_, k) => {
		const a = k * 2.4 + rnd(), r = Math.sqrt((k + 0.4) / faces);
		return { x: Math.cos(a) * r, y: Math.sin(a) * r, n: dome(Math.cos(a) * r * 0.9 + (rnd() - 0.5) * 0.4, Math.sin(a) * r * 0.9 + (rnd() - 0.5) * 0.4) };
	});
	return {
		pal, line: true, grain: 0.1,
		at: (x, y) => {
			if (!inPoly(pts, x, y)) return null;
			const u = (x - cx) / rx, v = (y - cy) / ry;
			let best = cells[0], bd = 9;
			for (const c of cells) { const d = (c.x - u) ** 2 + (c.y - v) ** 2; if (d < bd) { bd = d; best = c; } }
			return { n: best.n };
		},
	};
};
/** Bola u óvalo liso, girado `rot` grados; `lumps` le hace bultos al borde (nube, algodón). */
const ball = (cx: number, cy: number, rx: number, ry: number, pal: Ramp, o: { rot?: number; line?: boolean; grain?: number; lumps?: number } = {}): Piece => {
	const a = ((o.rot ?? 0) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
	return {
		pal, line: o.line ?? true, grain: o.grain ?? 0,
		at: (x, y) => {
			const dx = x - cx, dy = y - cy;
			const u = (dx * ca + dy * sa) / rx, v = (-dx * sa + dy * ca) / ry;
			const lim = o.lumps ? 0.96 + 0.04 * Math.cos(Math.atan2(v, u) * o.lumps) : 1;
			const d = Math.hypot(u, v) / lim;
			return d > 1 ? null : { n: dome((u * ca - v * sa) / lim * 0.98, (u * sa + v * ca) / lim * 0.98) };
		},
	};
};
/** Cristal de seis lados: sale de (x, y) hacia `deg` (0 = arriba), con punta y tres caras. */
const crystal = (x0: number, y0: number, deg: number, len: number, wid: number, pal: Ramp): Piece => {
	const a = (deg * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a), sx = -dy, sy = dx;
	const tip = wid * 1.25;
	return {
		pal, line: true,
		at: (x, y) => {
			const t = (x - x0) * dx + (y - y0) * dy, s = (x - x0) * sx + (y - y0) * sy;
			if (t < 0 || t > len) return null;
			const half = t > len - tip ? (wid * (len - t)) / tip : wid;
			if (Math.abs(s) > half) return null;
			const k = s / wid, side = t > len - tip ? s / Math.max(0.01, half) : k;
			const f = side < -0.3 ? -0.85 : side > 0.4 ? 0.85 : 0.05, up = t > len - tip ? 0.45 : 0;
			return { n: dome(sx * f * 0.9 + dx * up, sy * f * 0.9 + dy * up) };
		},
	};
};
/** Bloque con esquinas redondeadas: tapa clara y canto oscuro del lado de abajo (`depth`). */
const slab = (cx: number, cy: number, hw: number, hh: number, r: number, pal: Ramp, o: { bevel?: number; grain?: number } = {}): Piece => ({
	pal, line: true, grain: o.grain ?? 0.06,
	at: (x, y) => {
		const qx = Math.abs(x - cx) - (hw - r), qy = Math.abs(y - cy) - (hh - r);
		const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
		if (d > 0) return null;
		const b = o.bevel ?? 0.16;
		if (d < -b) return { n: [-0.12, -0.12, 0.98] };
		const k = 0.85 * (1 + d / b);
		return qx > qy ? { n: dome(Math.sign(x - cx) * k, 0) } : { n: dome(0, Math.sign(y - cy) * k) };
	},
});
/** Aro (rosquilla). */
const ring = (cx: number, cy: number, r: number, w: number, pal: Ramp, grain = 0): Piece => ({
	pal, line: true, grain,
	at: (x, y) => {
		const d = Math.hypot(x - cx, y - cy), k = (d - r) / w;
		if (Math.abs(k) > 1) return null;
		return { n: dome((x - cx) / (d || 1) * k * 0.95, (y - cy) / (d || 1) * k * 0.95) };
	},
});
/** Repinta parte de lo que ya hay debajo: otra rampa (misma luz) o un color directo. */
const over = (test: (x: number, y: number) => Ramp | string | null | false | undefined): Piece => ({
	pal: ["", "", "", "", ""],
	at: (x, y) => {
		const p = test(x, y);
		return !p ? null : typeof p === "string" ? { c: p } : { pal: p };
	},
});
/** Puntos sueltos de colores (chispitas, pepitas, estrellas). */
const dots = (seed: number, n: number, spread: number, size: number, colors: string[], o: { long?: number; min?: number } = {}): Piece => {
	const rnd = rand(seed);
	const list = Array.from({ length: n }, (_, k) => {
		const a = k * 2.4 + rnd() * 0.7, r = (o.min ?? 0) + (spread - (o.min ?? 0)) * Math.sqrt((k + 0.5) / n), t = rnd() * Math.PI;
		return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.85, ca: Math.cos(t), sa: Math.sin(t), c: colors[k % colors.length] };
	});
	return over((x, y) => list.find(d => {
		const dx = x - d.x, dy = y - d.y;
		return Math.abs(dx * d.ca + dy * d.sa) < size * (o.long ?? 1) && Math.abs(-dx * d.sa + dy * d.ca) < size;
	})?.c);
};
/** Vetas quebradas que nacen cerca del centro (lava, energía): borde oscuro/medio y corazón brillante. */
const veins = (seed: number, arms: number, len: number, w: number, core: string, rim: string): Piece => {
	const rnd = rand(seed), segs: [Vec, Vec][] = [];
	for (let k = 0; k < arms; k++) {
		let a = ((k + rnd() * 0.6) / arms) * TAU, p: Vec = [Math.cos(a) * 0.05, Math.sin(a) * 0.05];
		for (let s = 0; s < 4; s++) {
			a += (rnd() - 0.5) * 1.5;
			const q: Vec = [p[0] + (Math.cos(a) * len) / 4, p[1] + (Math.sin(a) * len) / 4];
			segs.push([p, q]); p = q;
		}
	}
	return over((x, y) => {
		let d = 9;
		for (const [[ax, ay], [bx, by]] of segs) {
			const ux = bx - ax, uy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy)));
			d = Math.min(d, Math.hypot(x - ax - ux * t, y - ay - uy * t));
		}
		return d < w * 0.5 ? core : d < w ? rim : null;
	});
};
/** Cráter: hueco en sombra con el borde de abajo iluminado (la luz se invierte dentro). */
const crater = (cx: number, cy: number, r: number, pal: Ramp): Piece => ({
	pal, line: false,
	at: (x, y) => {
		const u = (x - cx) / r, v = (y - cy) / (r * 0.85), d = Math.hypot(u, v);
		return d > 1 ? null : { n: dome(-u * 0.95, -v * 0.95) };
	},
});

// ---------- colores ----------
const BROWN: Ramp = ["#2c1a10", "#6b4527", "#94663c", "#ba8a58", "#deb685"];
const SAND: Ramp = ["#35241a", "#8a6a48", "#b8946a", "#d8b98e", "#f2dcb8"];
const GREY: Ramp = ["#23242c", "#53565f", "#7d818c", "#a7abb6", "#d3d6de"];
const GRASS: Ramp = ["#1c3512", "#3c7a2c", "#5aa83f", "#7fd35a", "#b4f08a"];
const BASALT: Ramp = ["#120d0e", "#2f2629", "#4a3d40", "#6a585a", "#93807f"];
const ASH: Ramp = ["#241a1a", "#5a4a48", "#80706c", "#a89892", "#d0c4bc"];
const CYAN: Ramp = ["#0c3444", "#1f7f96", "#43b9cc", "#8ae8ee", "#e8ffff"];
const VIOLET: Ramp = ["#28124a", "#5f36a0", "#8f5cd6", "#c094f6", "#f0dcff"];
const MOSS: Ramp = ["#142410", "#33551f", "#4f7d2c", "#76a83e", "#aed868"];
const WOOD: Ramp = ["#24140a", "#553317", "#7c4f26", "#a5713a", "#c99656"];
const WOODCUT: Ramp = ["#5a3a1c", "#a87a44", "#cfa066", "#e8c48c", "#fbe4b8"];
const RED: Ramp = ["#3c0a10", "#931c26", "#cc3236", "#ee5e52", "#ffb8a4"];
const MOON: Ramp = ["#2a2d3a", "#6c7184", "#989db0", "#c4c8d6", "#f2f4fa"];
const BLUE: Ramp = ["#0a1c4a", "#2150ac", "#3f86e4", "#7cc0ff", "#e0f6ff"];
const MAGENTA: Ramp = ["#3c0830", "#9a1f72", "#d93f9c", "#ff80c4", "#ffe0f2"];
const NIGHT: Ramp = ["#10081c", "#2f1c44", "#4c3066", "#6e4a8c", "#9c74bc"];
const RUST: Ramp = ["#24140e", "#5c3a28", "#875b40", "#b08260", "#d8b08c"];
const ICE: Ramp = ["#0e3048", "#3c86ac", "#74bfdc", "#b2e8f6", "#ffffff"];
const NAVY: Ramp = ["#04081c", "#142058", "#223a90", "#3c64cc", "#7cacff"];
const WHITE: Ramp = ["#7a5268", "#d4b4cc", "#f2dcea", "#fff4fa", "#ffffff"];
const PINK: Ramp = ["#7c2850", "#dc6c9c", "#f898be", "#ffc0d8", "#ffeaf4"];
const LILAC: Ramp = ["#4c3080", "#9674cc", "#b89ae6", "#d8c2f8", "#f6ecff"];
const SKY: Ramp = ["#24547c", "#6caed8", "#98d0ee", "#c4eafc", "#f6fdff"];
const YELLOW: Ramp = ["#7c4c0a", "#dc9a20", "#fac83c", "#ffe47c", "#fffad0"];
const MINT: Ramp = ["#145440", "#38ac80", "#64d8a4", "#a0f4cc", "#ecfff6"];
const ORANGE: Ramp = ["#742808", "#dc641c", "#fa9238", "#ffbe70", "#ffeac4"];
const CHOCO: Ramp = ["#200e06", "#4a2512", "#6e3c20", "#925634", "#c08458"];
const COOKIE: Ramp = ["#4c280e", "#a86c30", "#d29850", "#ecbe7c", "#fce4b4"];
const CREAM: Ramp = ["#7c6448", "#dcc4a0", "#f6e6cc", "#fffaec", "#ffffff"];
const MAGMA: Ramp = ["#6a1404", "#d8400c", "#fa7c14", "#ffbe34", "#fff6b0"];
const CANDY = ["#ff5a8a", "#ffd84a", "#5ad0ff", "#7ee08a", "#b48cff", "#ffffff"];

const ROUND = [0, 50, 105, 165, 220, 290];           // rocas redondeadas: cualquier lado sirve
const WIDE = [0, 24, -24, 180, 156, 204];            // rocas anchas: acostadas, para que tapen el canal

const sugar = (seed: number, n = 16) => dots(seed, n, 0.8, 0.035, ["#ffffff"]);
const swirl = (cx: number, cy: number, r: number, turns: number, a: Ramp, b: Ramp) => over((x, y) => {
	const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) / r;
	if (d > 1) return null;
	const k = (Math.atan2(dy, dx) / TAU) * turns + d * 0.9;
	return k - Math.floor(k) < 0.5 ? a : b;
});

// ---------- las 2 rocas de cada paisaje ----------
const DESIGNS: Record<number, () => [RockDesign, RockDesign]> = {
	// Tierra Firme: pedrusco de tierra con pasto pegado y piedra con un caracol fósil
	0: () => [
		{ angles: ROUND, bits: [0x94663c, 0xba8a58, 0x5aa83f], pieces: [
			stone(11, 1, 0.84, BROWN), stone(4, 0.4, 0.3, GREY, 6, 0.1, 0.38, 0.3), stone(6, 0.2, 0.17, GREY, 5, 0.1, -0.5, 0.42),
			over((x, y) => y < -0.42 + 0.13 * Math.sin(x * 11) + 0.07 * Math.sin(x * 23) ? GRASS : null)] },
		{ angles: ROUND, bits: [0xb8946a, 0xd8b98e, 0x8a6a48], pieces: [
			stone(23, 1, 0.84, GREY), ball(0, 0.02, 0.6, 0.56, SAND),
			over((x, y) => {
				const d = Math.hypot(x, y - 0.02), a = Math.atan2(y - 0.02, x) / TAU, k = Math.pow(d / 0.6, 0.75) * 2.6 - a;
				return d < 0.57 && k - Math.floor(k) < 0.24 ? "#5c4028" : null;
			})] },
	],
	// Valle de Ceniza: basalto con vetas de lava y piedra pómez con brasas en los huecos
	1: () => [
		{ angles: ROUND, bits: [0x4a3d40, 0x6a585a, 0xff7a1c], pieces: [stone(31, 1, 0.84, BASALT), veins(5, 5, 0.9, 0.085, "#ffd84a", "#f0541a")] },
		{ angles: ROUND, bits: [0x80706c, 0xa89892, 0xff9a3c], pieces: [
			stone(37, 1, 0.82, ASH), ...([[-0.42, -0.2, 0.24], [0.3, -0.32, 0.18], [0.42, 0.2, 0.25], [-0.15, 0.36, 0.2], [-0.66, 0.2, 0.11], [0.04, -0.02, 0.12]] as const)
				.flatMap(([x, y, r]) => [crater(x, y, r, BASALT), ball(x, y + r * 0.2, r * 0.55, r * 0.45, MAGMA, { line: false })])] },
	],
	// Cuevas de Cristal: racimo de cristales y geoda partida
	2: () => [
		{ angles: [0, 28, -28, 180, 150, 205], bits: [0x43b9cc, 0x8ae8ee, 0x8f5cd6], pieces: [
			crystal(0.1, 0.35, 62, 1.05, 0.2, VIOLET), crystal(-0.1, 0.35, -62, 1.05, 0.2, VIOLET), crystal(0.12, 0.4, 32, 1.12, 0.22, CYAN),
			crystal(-0.12, 0.4, -34, 1.1, 0.22, CYAN), crystal(0, 0.5, -2, 1.3, 0.25, CYAN), stone(41, 0.78, 0.3, GREY, 8, 0.1, 0, 0.5)] },
		{ angles: ROUND, bits: [0x7d818c, 0x8f5cd6, 0xc094f6], pieces: [
			stone(43, 1, 0.84, GREY), ball(0, 0, 0.74, 0.58, WHITE), ball(0, 0, 0.64, 0.49, ["#28124a", "#28124a", "#3a1c68", "#4a2880", "#5f36a0"], { line: false }),
			...[0, 51, 103, 154, 206, 257, 309].map(d => { const a = (d * Math.PI) / 180; return crystal(Math.sin(a) * 0.62, -Math.cos(a) * 0.46, d + 180, 0.4, 0.13, VIOLET); })] },
	],
	// Reino Musgoso: roca con musgo y hongos, y tronco petrificado con anillos
	3: () => [
		{ angles: [0, 30, -30, 62, -62, 180], bits: [0x4f7d2c, 0x76a83e, 0x7d818c], pieces: [
			stone(53, 1, 0.72, GREY, 11, 0.1, 0, 0.12), over((x, y) => y < -0.1 + 0.17 * Math.sin(x * 7 + 1) + 0.06 * Math.sin(x * 19) || Math.hypot(x - 0.5, y - 0.42) < 0.17 ? MOSS : null),
			slab(-0.36, -0.4, 0.13, 0.26, 0.05, CREAM), slab(0.4, -0.3, 0.1, 0.2, 0.05, CREAM), ball(-0.36, -0.66, 0.38, 0.23, RED), ball(0.4, -0.5, 0.27, 0.18, RED),
			over((x, y) => Math.hypot(x + 0.5, y + 0.68) < 0.075 || Math.hypot(x + 0.24, y + 0.74) < 0.065 || Math.hypot(x - 0.42, y + 0.53) < 0.065 ? "#fff4e0" : null)] },
		{ angles: ROUND, bits: [0x7c4f26, 0xcfa066, 0x4f7d2c], pieces: [
			ball(0, 0, 1, 0.88, WOOD, { lumps: 9, grain: 0.35 }), ball(0, 0, 0.74, 0.64, WOODCUT, { line: true }),
			over((x, y) => { const d = Math.hypot(x / 0.74, y / 0.64) + 0.03 * Math.sin(Math.atan2(y, x) * 5); return d < 0.86 && (d * 4.2) % 1 < 0.32 ? "#9a6a36" : null; }),
			over((x, y) => Math.hypot(x, y) > 0.74 && Math.atan2(y, x) < -0.7 && Math.atan2(y, x) > -2 ? MOSS : null)] },
	],
	// Órbita Lunar: roca de luna con cráteres y roca de luna con cristales azules
	4: () => [
		{ angles: ROUND, bits: [0x989db0, 0xc4c8d6, 0x6c7184], pieces: [
			ball(0, 0, 1, 0.88, MOON, { lumps: 7, grain: 0.18 }), crater(-0.36, -0.22, 0.28, MOON), crater(0.4, 0.14, 0.34, MOON), crater(-0.2, 0.46, 0.2, MOON), crater(0.24, -0.5, 0.16, MOON), crater(-0.68, 0.22, 0.12, MOON)] },
		{ angles: ROUND, bits: [0x989db0, 0x3f86e4, 0x7cc0ff], pieces: [
			crystal(0.3, -0.25, 40, 0.72, 0.22, BLUE), crystal(-0.35, -0.1, -58, 0.68, 0.22, BLUE), crystal(0.3, 0.2, 118, 0.66, 0.2, BLUE), stone(61, 0.9, 0.78, MOON), crystal(-0.12, 0.3, 8, 0.68, 0.17, BLUE), crystal(0.14, 0.34, 48, 0.46, 0.13, BLUE), crystal(-0.2, 0.34, -46, 0.4, 0.12, BLUE)] },
	],
	// Nebulosa Carmesí: estrella de cristal rosa y roca oscura con gas brillante dentro
	5: () => [
		{ angles: [0, 18, 36, 54, 12, 42], bits: [0xd93f9c, 0xff80c4, 0xfff0c0], pieces: [
			...[36, 108, 180, 252, 324].map(d => crystal(0, 0, d, 0.78, 0.17, VIOLET)), ...[72, 144, 216, 288, 0].map(d => crystal(0, 0, d, 1, 0.23, MAGENTA)), ball(0, 0, 0.27, 0.27, YELLOW)] },
		{ angles: ROUND, bits: [0x4c3066, 0xff80c4, 0x6e4a8c], pieces: [
			stone(71, 1, 0.84, NIGHT), over((x, y) => {
				const d = Math.hypot(x, y / 0.85), a = Math.atan2(y / 0.85, x), k = (a / TAU) * 2 + d * 1.5, f = k - Math.floor(k);
				return d < 0.12 ? "#fff4fb" : d < 0.76 && f < 0.36 ? (f > 0.1 && f < 0.24 ? "#ffb4dc" : "#d93f9c") : null;
			}), dots(72, 7, 0.8, 0.04, ["#ffffff", "#ffd6f0"], { min: 0.3 })] },
	],
	// Cinturón de Asteroides: asteroide con hierro y asteroide de hielo
	6: () => [
		{ angles: WIDE, bits: [0x875b40, 0xb08260, 0x5c3a28], pieces: [
			stone(81, 1, 0.7, RUST, 14, 0.16), crater(-0.46, -0.12, 0.25, RUST), crater(0.2, 0.26, 0.2, RUST), crater(0.5, -0.2, 0.17, RUST), stone(83, 0.2, 0.15, GREY, 5, 0.1, 0.02, -0.26), stone(84, 0.14, 0.11, GREY, 4, 0.1, -0.2, 0.42)] },
		{ angles: ROUND, bits: [0x74bfdc, 0xb2e8f6, 0x875b40], pieces: [
			stone(87, 1, 0.84, ICE, 9, 0.16), stone(88, 0.32, 0.26, RUST, 6, 0.1, -0.36, 0.26), stone(89, 0.22, 0.18, RUST, 5, 0.1, 0.42, -0.24), over((x, y) => Math.abs(y + x * 0.7 - 0.12 * Math.sin(x * 9)) < 0.035 && x > -0.1 ? "#ffffff" : null)] },
	],
	// Velocidad de la Luz: astillas de energía y púlsar en su cáscara rota
	7: () => [
		{ angles: [0, 28, -28, 180, 150, 208], bits: [0x3c64cc, 0x5ad0ff, 0xffffff], pieces: [
			crystal(0, 0.1, -68, 1, 0.25, NAVY), crystal(0, 0.1, 70, 1, 0.25, NAVY), crystal(0, 0.3, 150, 0.66, 0.24, NAVY), crystal(0, 0.3, 208, 0.6, 0.22, NAVY), crystal(0, 0.4, -30, 1.15, 0.24, NAVY), crystal(0, 0.4, 32, 1.1, 0.24, NAVY), crystal(0, 0.55, 0, 1.4, 0.26, BLUE), over((x, y) => Math.abs(y - 0.42 + Math.abs(x) * 0.5) < 0.05 ? "#ffffff" : Math.abs(y - 0.42 + Math.abs(x) * 0.5) < 0.1 ? "#5ad0ff" : null)] },
		{ angles: ROUND, bits: [0x223a90, 0xc06aff, 0xffffff], pieces: [
			stone(93, 1, 0.84, NAVY), ball(0, 0, 0.6, 0.52, ["#4a1490", "#7a34d0", "#b060ff", "#e0a8ff", "#ffffff"]), ball(-0.02, -0.02, 0.27, 0.24, ["#e0a8ff", "#f0d0ff", "#ffffff", "#ffffff", "#ffffff"], { line: false }),
			over((x, y) => { const v = y + x * 0.5; return Math.abs(v) < 0.055 && Math.hypot(x, y) > 0.3 ? "#5ad0ff" : null; })] },
	],
	// Nubes de Malvavisco: torre de malvaviscos y malvavisco trenzado
	8: () => [
		{ angles: ROUND, bits: [0xffffff, 0xf898be, 0xffc0d8], pieces: [
			slab(-0.45, 0.32, 0.5, 0.42, 0.2, PINK), slab(0.48, 0.34, 0.48, 0.4, 0.2, WHITE), slab(0.02, -0.36, 0.56, 0.42, 0.2, WHITE),
			over((x, y) => Math.abs(x - 0.02) < 0.54 && Math.abs(y + 0.36) < 0.08 ? PINK : null), over((x, y) => Math.abs(x - 0.48) < 0.44 && Math.abs(y - 0.36) < 0.07 ? SKY : null)] },
		{ angles: [0, 22, -22, 40, -40, 180], bits: [0xffffff, 0xf898be, 0x98d0ee, 0xfac83c], pieces: [
			slab(0, 0, 1, 0.56, 0.3, WHITE, { bevel: 0.4 }), over((x, y) => { const k = (x * 1.25 + y * 0.9 + 3) % 1; return k < 0.25 ? PINK : k < 0.5 ? YELLOW : k < 0.75 ? SKY : null; }),
			over((x, y) => { const k = (x * 1.25 + y * 0.9 + 3) % 0.25; return k < 0.035 && Math.abs(y) < 0.52 ? "#c890ac" : null; })] },
	],
	// Bosque de Algodón: copo de algodón de azúcar y caramelo envuelto
	9: () => [
		{ angles: ROUND, bits: [0x98d0ee, 0xf898be, 0xffffff], pieces: [
			ball(-0.5, 0.18, 0.46, 0.42, SKY, { grain: 0.3 }), ball(0.5, 0.2, 0.48, 0.42, PINK, { grain: 0.3 }), ball(-0.28, -0.34, 0.46, 0.42, PINK, { grain: 0.3 }), ball(0.34, -0.32, 0.44, 0.4, SKY, { grain: 0.3 }), ball(0, 0.16, 0.5, 0.46, LILAC, { grain: 0.3 }), sugar(101, 14)] },
		{ angles: [0, 26, -26, 45, -45, 90], bits: [0xffffff, 0x6070d8, 0x98d0ee], pieces: [
			...([-1, 1] as const).map((s): Piece => ({ pal: LILAC, line: true, at: (x, y) => { const t = (x * s - 0.5) / 0.52; return t < 0 || t > 1 || Math.abs(y) > 0.12 + t * 0.4 - (Math.sin(y * 22) > 0 && t > 0.88 ? 0.2 : 0) ? null : { n: dome(0.2 * s, Math.sin(y * 16) * 0.7) }; } })),
			ball(0, 0, 0.66, 0.62, WHITE), swirl(0, 0, 0.6, 6, BLUE, WHITE)] },
	],
	// Valle Chicle: montón de bolas de chicle y caramelo en espiral
	10: () => [
		{ angles: ROUND, bits: [0xf898be, 0xfac83c, 0x64d8a4, 0x98d0ee], pieces: [
			ball(-0.62, 0.32, 0.38, 0.38, MINT), ball(0.62, 0.34, 0.38, 0.38, YELLOW), ball(-0.38, -0.32, 0.4, 0.4, YELLOW), ball(0.4, -0.34, 0.4, 0.4, SKY), ball(0, 0.4, 0.42, 0.42, ORANGE), ball(0, -0.02, 0.42, 0.42, PINK)] },
		{ angles: ROUND, bits: [0xee5e52, 0xffffff, 0xf898be], pieces: [ball(0, 0, 1, 0.92, PINK), ball(0, 0, 0.88, 0.8, WHITE, { line: false }), swirl(0, 0, 0.88, 5, RED, WHITE)] },
	],
	// Lago de Gomitas: gomitas con azúcar y aro de goma
	11: () => [
		{ angles: ROUND, bits: [0x64d8a4, 0xff80c4, 0xfa9238], pieces: [
			...([[-0.5, 0.3, 0.52, MINT], [0.52, 0.3, 0.5, ORANGE], [0, -0.32, 0.56, MAGENTA]] as [number, number, number, Ramp][]).map(([cx, cy, r, pal]) => slab(cx, cy, r, r * 0.92, r * 0.62, pal, { bevel: 0.34, grain: 0.1 })), sugar(111, 26)] },
		{ angles: ROUND, bits: [0xb89ae6, 0xfac83c, 0xffffff], pieces: [
			ring(0, 0, 0.64, 0.36, LILAC, 0.08), over((x, y) => x + y * 0.4 > 0.05 ? YELLOW : null), dots(112, 22, 0.9, 0.035, ["#ffffff"], { min: 0.36 })] },
	],
	// Corazón del planeta: costra con magma dentro y obsidiana con cristales de fuego
	12: () => [
		{ angles: ROUND, bits: [0x4a3d40, 0xff7a1c, 0xffd84a], pieces: [
			stone(121, 1, 0.84, BASALT), stone(122, 0.6, 0.5, MAGMA, 8, 0.2), ball(0, 0, 0.25, 0.2, ["#fff6b0", "#fff6b0", "#fff6b0", "#ffffff", "#ffffff"], { line: false }), veins(13, 6, 1.15, 0.07, "#ffbe34", "#d8400c")] },
		{ angles: [0, 28, -28, 180, 152, 208], bits: [0x2f2629, 0xfa7c14, 0xffbe34], pieces: [
			crystal(0.1, 0.3, 66, 1, 0.24, BASALT), crystal(-0.1, 0.3, -66, 1, 0.24, BASALT), crystal(0.1, 0.4, 34, 1.1, 0.22, MAGMA), crystal(-0.1, 0.4, -34, 1.1, 0.24, BASALT), crystal(0, 0.5, 0, 1.28, 0.24, MAGMA), stone(127, 0.8, 0.32, BASALT, 9, 0.1, 0, 0.46), over((x, y) => Math.abs(y - 0.46 - 0.08 * Math.sin(x * 12)) < 0.035 && Math.abs(x) < 0.5 ? "#fa7c14" : null)] },
	],
	// Pastel de Chocolate: tableta partida y galleta con chispas
	13: () => [
		{ angles: [0, 20, -20, 160, 200, 180], bits: [0x6e3c20, 0x925634, 0x4a2512], pieces: [
			slab(0, 0, 1, 0.76, 0.06, CHOCO), ...[-0.62, 0, 0.62].flatMap(x => [-0.35, 0.35].map(y => slab(x, y, 0.29, 0.31, 0.05, CHOCO, { bevel: 0.1 })))] },
		{ angles: ROUND, bits: [0xd29850, 0xecbe7c, 0x4a2512], pieces: [
			ball(0, 0, 1, 0.9, COOKIE, { lumps: 11, grain: 0.3 }), ...([[-0.4, -0.34], [0.28, -0.46], [0.58, 0.06], [0.1, 0.06], [-0.58, 0.18], [-0.16, 0.5], [0.4, 0.5]] as Vec[]).map(([x, y], k) => stone(130 + k, 0.17, 0.15, CHOCO, 4, 0.1, x, y))] },
	],
	// Torta de Frutilla: frutilla y macarrón
	14: () => [
		{ angles: [0, 40, -40, 95, -95, 180], bits: [0xcc3236, 0xee5e52, 0x5aa83f], pieces: [
			{ pal: RED, line: true, at: (x, y) => { const t = (y + 0.7) / 1.65; if (t < 0 || t > 1) return null; const w = 0.92 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.55) * 0.93 + 0.12), 0.75); const u = x / w; return Math.abs(u) > 1 ? null : { n: dome(u * 0.9, (t - 0.45) * 1.2) }; } },
			dots(141, 20, 0.85, 0.045, ["#ffe08a"], { long: 1.3 }), ...[-72, -36, 0, 36, 72].map(d => ball(Math.sin((d * Math.PI) / 180) * 0.34, -0.72 + Math.abs(d) * 0.0022, 0.13, 0.3, GRASS, { rot: d }))] },
		{ angles: WIDE, bits: [0xf898be, 0xffc0d8, 0xffffff], pieces: [
			slab(0, 0.4, 0.98, 0.36, 0.3, PINK, { bevel: 0.3 }), ball(0, 0.08, 0.94, 0.22, CREAM, { lumps: 13 }), { ...ball(0, 0.02, 1, 0.8, PINK, { grain: 0.06 }), at: (x, y) => { const v = (y - 0.02) / 0.76; return v > 0 || Math.hypot(x, v) > 1 ? null : { n: dome(x * 0.9, v * 0.9) }; } }, over((x, y) => y < 0.05 && y > -0.05 && Math.sin(x * 26) > 0 ? "#fffaec" : null)] },
	],
	// Selva Negra: cerezas con crema y trufa de chocolate
	15: () => [
		{ angles: [0, 25, -25, 50, -50, 180], bits: [0xcc3236, 0xffffff, 0x6e3c20], pieces: [
			ball(-0.6, 0.42, 0.42, 0.36, CREAM), ball(0.6, 0.42, 0.42, 0.36, CREAM), ball(0, 0.46, 0.48, 0.4, CREAM), over((x, y) => y > 0.52 + 0.05 * Math.sin(x * 14) ? CHOCO : null), ball(-0.38, -0.06, 0.44, 0.42, RED), ball(0.4, -0.1, 0.44, 0.42, RED),
			over((x, y) => Math.hypot(x + 0.52, y + 0.22) < 0.07 || Math.hypot(x - 0.26, y + 0.26) < 0.07 ? "#ffffff" : null),
			{ pal: GRASS, line: false, at: (x, y) => (y < -0.38 && y > -0.86 && (Math.abs(x + 0.38 - (y + 0.42) * -0.7) < 0.05 || Math.abs(x - 0.4 - (y + 0.42) * 0.75) < 0.05) ? { c: "#4a7a2c" } : null) }] },
		{ angles: ROUND, bits: [0x4a2512, 0x6e3c20, 0xffffff], pieces: [
			ball(0, 0, 1, 0.9, CHOCO, { lumps: 8, grain: 0.35 }), dots(152, 16, 0.86, 0.05, ["#fffaec", "#c08458", "#24100a"], { long: 3 })] },
	],
	// Torta Arcoíris: rosquilla con chispitas y porción de torta de colores
	16: () => [
		{ angles: ROUND, bits: [0xf898be, 0xd29850, 0x5ad0ff, 0xffd84a], pieces: [
			ring(0, 0, 0.62, 0.38, COOKIE), over((x, y) => { const d = Math.hypot(x, y), w = 0.05 * Math.sin(Math.atan2(y, x) * 7); return d < 0.9 + w && d > 0.34 ? PINK : null; }), dots(161, 20, 0.82, 0.045, CANDY, { long: 2.2, min: 0.42 })] },
		{ angles: [0, 18, -18, 162, 198, 180], bits: [0xffc0d8, 0xfac83c, 0x98d0ee, 0xb89ae6], pieces: [
			slab(0, 0.06, 0.98, 0.72, 0.12, WHITE), over((x, y) => { const k = Math.floor((y + 0.42) / 0.24); return Math.abs(x) > 0.92 ? null : y < -0.42 || y > 0.7 ? null : [PINK, ORANGE, YELLOW, MINT, SKY][Math.min(4, k)]; }),
			over((x, y) => Math.abs(x) < 0.92 && y > -0.36 && y < 0.7 && (y + 0.42) % 0.24 < 0.05 ? "#fffaec" : null), ball(-0.6, -0.66, 0.22, 0.18, CREAM), ball(0, -0.7, 0.24, 0.2, RED), ball(0.6, -0.66, 0.22, 0.18, CREAM), over((x, y) => Math.hypot(x + 0.07, y + 0.77) < 0.06 ? "#ffffff" : null)] },
	],
};

// ---------- pintado ----------
interface Painted { w: number; h: number; px: (string | null)[][]; }

/** Pinta una roca girada `deg` grados en la rejilla de píxeles, recortada arriba y abajo. */
export function paintRock(d: RockDesign, deg: number): Painted {
	const a = (deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
	// tamaño de la forma ya girada
	let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
	const solid = d.pieces.filter(p => p.pal[0]);
	for (let v = -1.5; v <= 1.5; v += 0.05) for (let u = -1.5; u <= 1.5; u += 0.05) {
		const lx = u * ca + v * sa, ly = -u * sa + v * ca;
		if (!solid.some(p => p.at(lx, ly))) continue;
		x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v);
	}
	const s = Math.min((GW - 1) / (x1 - x0 + 0.05), (GH - 1) / (y1 - y0 + 0.05));
	const sx = Math.min((GW - 1) / (x1 - x0 + 0.05), s * 1.2);      // de pie quedan angostas: se ensanchan un poco para tapar el canal
	const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
	const hits: ({ p: number; pal: Ramp; n: [number, number, number]; grain: number; c?: string } | null)[][] = [];
	for (let gy = 0; gy < GH; gy++) {
		hits.push([]);
		for (let gx = 0; gx < GW; gx++) {
			const u = cx + (gx + 0.5 - GW / 2) / sx, v = cy + (gy + 0.5 - GH / 2) / s;
			const lx = u * ca + v * sa, ly = -u * sa + v * ca;
			let cell: (typeof hits)[0][0] = null;
			d.pieces.forEach((p, i) => {
				const h = p.at(lx, ly);
				if (!h) return;
				if (!p.pal[0]) {              // repinta lo de abajo
					if (cell) cell = { ...cell, pal: h.pal ?? cell.pal, c: h.c };
					return;
				}
				const n = h.n ?? [0, 0, 1];
				cell = { p: i, pal: p.pal, n: [n[0] * ca - n[1] * sa, n[0] * sa + n[1] * ca, n[2]], grain: p.grain ?? 0, c: h.c };
			});
			hits[gy].push(cell);
		}
	}
	const px: (string | null)[][] = hits.map((row, y) => row.map((h, x) => {
		if (!h) return null;
		const near = [hits[y - 1]?.[x], hits[y + 1]?.[x], row[x - 1], row[x + 1]];
		if (near.some(k => !k)) return h.pal[0];                                    // contorno
		if (d.pieces[h.p].line && near.some(k => k!.p < h.p && d.pieces[k!.p].pal[0])) return h.pal[0];   // borde entre piezas
		if (h.c) return h.c;
		const l = h.n[0] * LIGHT[0] + h.n[1] * LIGHT[1] + h.n[2] * LIGHT[2] + (hash(x, y) - 0.5) * h.grain * 2;
		return h.pal[l > 0.86 ? 4 : l > 0.52 ? 3 : l > 0.12 ? 2 : 1];
	}));
	const used = px.map((r, y) => (r.some(c => c) ? y : -1)).filter(y => y >= 0);
	const cut = px.slice(used[0], used[used.length - 1] + 1);     // el borde de arriba de la textura es el de la roca (ahí apoya la broca)
	return { w: GW, h: cut.length, px: cut };
}

// ---------- texturas ----------
const PREFIX = "wrock_";
let current = -1;
let count: number[] = [];

/** Clave de una roca del mundo actual: variante (0/1) y giro. */
const rockKey = (v: number, turn: number) => `${PREFIX}${v}_${turn}`;
/** Roca del mundo actual para tarjetas y demostraciones (sin girar). */
export const plainRock = (v: number) => rockKey(v % 2, 0);
/** Elige una roca al azar del mundo actual: variante y giro. */
export const pickRock = (rng: Phaser.Math.RandomDataGenerator) => { const v = rng.between(0, 1); return rockKey(v, Math.floor(rng.frac() * count[v])); };
/** Grietas de la etapa 1–3 para una textura: las rocas de mundo tienen las suyas, ajustadas a su silueta. */
export const crackKey = (scene: Phaser.Scene, tex: string, stage: number) => {
	const k = `${tex}_c${stage}`;
	return scene.textures.exists(k) ? k : `crack${stage}`;
};

/** Colores de los trozos de las rocas del paisaje. */
export const rockBits = (slot: number) => (DESIGNS[slot] ?? DESIGNS[0])().flatMap(d => d.bits);

/** Dibuja las rocas del paisaje (y sus grietas) en lugar de las del mundo anterior. */
export function buildWorldRocks(scene: Phaser.Scene, slot: number) {
	const tx = scene.textures;
	if (current === slot && tx.exists(rockKey(0, 0))) return;
	for (const k of tx.getTextureKeys()) if (k.startsWith(PREFIX)) tx.remove(k);
	current = slot;
	const bake = (key: string, w: number, h: number, draw: (put: (x: number, y: number, c: string) => void) => void) => {
		const t = tx.createCanvas(key, w * P, h * P)!, ctx = t.getContext();
		draw((x, y, c) => { ctx.fillStyle = c; ctx.fillRect(x * P, y * P, P, P); });
		t.refresh();
		t.setFilter(Phaser.Textures.FilterMode.NEAREST);
	};
	const designs = (DESIGNS[slot] ?? DESIGNS[0])();
	count = designs.map(d => d.angles.length);
	designs.forEach((d, v) => d.angles.forEach((deg, turn) => {
		const key = rockKey(v, turn), r = paintRock(d, deg);
		bake(key, r.w, r.h, put => r.px.forEach((row, y) => row.forEach((c, x) => c && put(x, y, c))));
		for (let st = 1; st <= 3; st++) bake(`${key}_c${st}`, r.w, r.h, put => cracks(r, st).forEach(([x, y]) => put(x, y, "#17121a")));
	}));
}

/** Grietas que bajan desde donde pega la broca; cada etapa agrega ramas y las alarga. */
function cracks(r: Painted, stage: number): Vec[] {
	const rnd = rand(7), out: Vec[] = [];
	for (let l = 0; l < 6; l++) {
		let x = r.w / 2 + (l - 2.5) * 2.2, y = 1;
		const lean = (l - 2.5) * 0.42 + (rnd() - 0.5) * 0.5, reach = r.h * (0.3 + 0.2 * stage) * (0.7 + rnd() * 0.4);
		const steps = Array.from({ length: r.h }, () => rnd());
		if (l % 3 >= stage) continue;
		for (let k = 0; k < reach; k++) {
			const gx = Math.round(x), gy = Math.round(y);
			if (r.px[gy]?.[gx]) { out.push([gx, gy]); if (stage > 1 && k < reach * 0.4 && r.px[gy][gx + 1]) out.push([gx + 1, gy]); }
			x += lean + (steps[k] - 0.5) * 2; y += 1;
		}
	}
	return out;
}
