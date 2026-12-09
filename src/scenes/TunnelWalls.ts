// TunnelWalls — paredes "con profundidad" a los lados del túnel (pedido de Pat, dic 2026).
//
// Vista desde arriba de una zanja: el terreno sin excavar es la cara de ARRIBA (con un borde
// más claro, "capas más claras arriba") y entre ese borde y el fondo del túnel se ve la PARED
// en bisel, más oscura cuanto más abajo. Al final del túnel (donde está la punta) la pared del
// frente cierra la zanja con esquinas en inglete, como en el boceto.
//
// · Va en depth 0.5: encima del terreno (tilemap, 0) y debajo de la base (1), la decoración
//   lateral (1.5), rocas (3), taladro (10), ForegroundDecor (20) y HUD.
// · Colores sacados de la capa (band) de cada fila: sigue la paleta de cada mundo sola.
// · Pixel art en unidades de 4 px, como el terreno.

import Phaser from "phaser";

export interface WallBand { base: number; dark: number; light: number; }

const T = 40, PX = 4;
const SHAFT_L = 6, SHAFT_R = 11;
const FLOOR_IN = 2;          // unidades: el fondo empieza 8 px dentro del canal (tapa casi todo el borde dentado)
const BEVEL = 12;            // unidades de ancho de la pared en bisel (48 px): asoma por fuera del taladro
const LIP = 1;               // unidades del borde claro de arriba
const LIP_SOFT = 4;          // unidades de luz suave sobre la cara de arriba (se desvanece hacia afuera)
const LIP_SOFT_ALPHA = 0.42;
const FRONT = 7;             // unidades de alto de la pared del frente (bajo la punta)
const DEPTH = 0.5;

const shade = (c: number, f: number) => {
	const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * f)));
	return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
const mix = (a: number, b: number, t: number) => {
	const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
	return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
const hash = (a: number, b: number) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) >>> 0;

/** Colores de pared de una capa: [cerca del borde, medio, cerca del fondo] + borde claro. */
function wallColors(b: WallBand, side: number) {
	const k = side < 0 ? 1 : 0.88;   // luz desde la izquierda: la pared izquierda (mira a la derecha) brilla algo más
	return {
		face: [shade(mix(b.base, b.dark, 0.3), 0.95 * k), shade(b.dark, 0.8 * k), shade(b.dark, 0.6 * k)],
		lip: mix(b.light, 0xffffff, 0.28),
		soft: b.light,
	};
}

export class TunnelWalls {
	private g: Phaser.GameObjects.Graphics;
	private camY = 0;   // cam (px): para que las motas queden fijas al terreno

	constructor(scene: Phaser.Scene, private bandAt: (row: number) => WallBand) {
		this.g = scene.add.graphics().setDepth(DEPTH);
	}

	/** cam = depthPx - TIP_Y (px de mundo en el borde superior de la pantalla); dugRows = filas excavadas. */
	update(cam: number, dugRows: number, viewH: number) {
		const g = this.g;
		g.clear();
		this.camY = cam;
		if (dugRows <= 0) return;
		const floorL = SHAFT_L * T + FLOOR_IN * PX, floorR = (SHAFT_R + 1) * T - FLOOR_IN * PX;
		const first = Math.max(0, Math.floor(cam / T));
		const endY = dugRows * T - cam;                       // fin del túnel en pantalla
		const last = Math.min(dugRows - 1, Math.floor((cam + viewH) / T));

		// paredes laterales, fila a fila (dos medias filas con borde distinto: más orgánico)
		for (let row = first; row <= last; row++) {
			const band = this.bandAt(row);
			for (let half = 0; half < 2; half++) {
				const y = row * T - cam + half * (T / 2);
				let h = T / 2;
				if (y >= endY) continue;
				if (y + h > endY) h = endY - y;
				for (const side of [-1, 1]) {
					const jag = row >= dugRows - 1 ? 0 : (hash(row * 2 + half, side + 7) % 3) - 1;   // -1..1 unidades (recto al final: casa con el frente)
					this.sideStrip(g, band, side, y, h, floorL, floorR, BEVEL + jag);
				}
			}
		}

		// pared del frente bajo la punta, con esquinas en inglete
		if (endY < viewH + FRONT * PX) {
			const band = this.bandAt(dugRows);
			const c = wallColors(band, -1);
			for (let k = 0; k < FRONT; k++) {
				const y = endY + k * PX;
				const t = k / FRONT;   // 0 junto al fondo, 1 junto al borde
				const xl = floorL - Math.round(k * BEVEL / FRONT) * PX, xr = floorR + Math.round(k * BEVEL / FRONT) * PX;
				const col = t < 0.34 ? c.face[2] : t < 0.67 ? c.face[1] : c.face[0];
				g.fillStyle(shade(col, 1.08), 1).fillRect(xl, y, xr - xl, PX);
				// laterales en inglete hasta el borde de arriba
				for (const side of [-1, 1]) {
					const cs = wallColors(band, side);
					const lipX = side < 0 ? floorL - BEVEL * PX : floorR;
					const w = BEVEL * PX - Math.round(k * BEVEL / FRONT) * PX;
					const x0 = side < 0 ? lipX : xr;
					this.faceBands(g, cs, side, x0, y, w, PX, BEVEL - Math.round(k * BEVEL / FRONT));
				}
			}
			// borde claro alrededor del frente (laterales + abajo)
			const yLip = endY + FRONT * PX;
			const lx = floorL - BEVEL * PX, rx = floorR + BEVEL * PX;
			const cl = wallColors(band, -1);
			g.fillStyle(cl.lip, 1).fillRect(lx - LIP * PX, endY, LIP * PX, FRONT * PX).fillRect(rx, endY, LIP * PX, FRONT * PX);
			g.fillRect(lx - LIP * PX, yLip, rx - lx + 2 * LIP * PX, LIP * PX);
			for (let i = 0; i < LIP_SOFT; i++) {
				g.fillStyle(cl.soft, LIP_SOFT_ALPHA * (1 - i / LIP_SOFT));
				g.fillRect(lx - (LIP + i + 1) * PX, endY, PX, FRONT * PX + LIP * PX + i * PX);
				g.fillRect(rx + (LIP + i) * PX, endY, PX, FRONT * PX + LIP * PX + i * PX);
				g.fillRect(lx - (LIP + i) * PX, yLip + (LIP + i) * PX, rx - lx + 2 * (LIP + i) * PX, PX);
			}
		}
	}

	/** Una franja de pared + borde claro en un lado. bevel en unidades. */
	private sideStrip(g: Phaser.GameObjects.Graphics, band: WallBand, side: number, y: number, h: number,
		floorL: number, floorR: number, bevel: number) {
		const c = wallColors(band, side);
		const w = bevel * PX;
		const x0 = side < 0 ? floorL - w : floorR;
		this.faceBands(g, c, side, x0, y, w, h, bevel);
		// motas de textura (fijas por fila): un poco de grano como el resto del terreno
		const seed = hash(Math.round(y + this.camY), side + 3);
		for (let i = 0; i < 3; i++) {
			const v = hash(seed, i);
			const u = v % bevel, yy = y + ((v >>> 8) % Math.max(1, Math.floor(h / PX))) * PX;
			const t = side < 0 ? u / bevel : 1 - u / bevel;   // 0 junto al borde, 1 junto al fondo
			const col = (v >>> 16) % 2 ? shade(c.face[t < 0.33 ? 0 : t < 0.66 ? 1 : 2], 0.78) : c.face[t < 0.33 ? 0 : 1];
			g.fillStyle(col, 1).fillRect(x0 + u * PX, yy, PX, PX);
		}
		// borde claro (cara de arriba)
		const lipX = side < 0 ? x0 - LIP * PX : x0 + w;
		g.fillStyle(c.lip, 1).fillRect(lipX, y, LIP * PX, h);
		for (let i = 0; i < LIP_SOFT; i++) {
			const sx = side < 0 ? lipX - (i + 1) * PX : lipX + (LIP + i) * PX;
			g.fillStyle(c.soft, LIP_SOFT_ALPHA * (1 - i / LIP_SOFT)).fillRect(sx, y, PX, h);
		}
	}

	/** Relleno de la pared en tres tonos: claro junto al borde, oscuro junto al fondo. */
	private faceBands(g: Phaser.GameObjects.Graphics, c: ReturnType<typeof wallColors>, side: number,
		x0: number, y: number, w: number, h: number, units: number) {
		if (w <= 0 || units <= 0) return;
		// reparto de unidades: borde / medio / fondo
		const a = Math.max(1, Math.round(units * 0.3)), b = Math.max(0, Math.round(units * 0.35)), d = Math.max(0, units - a - b);
		const parts = side < 0 ? [[a, c.face[0]], [b, c.face[1]], [d, c.face[2]]] : [[d, c.face[2]], [b, c.face[1]], [a, c.face[0]]];
		let x = x0;
		for (const [n, col] of parts) {
			if (n <= 0) continue;
			g.fillStyle(col, 1).fillRect(x, y, n * PX, h);
			x += n * PX;
		}
	}
}
