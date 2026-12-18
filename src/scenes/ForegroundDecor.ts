// ForegroundDecor — objetos decorativos en PRIMER PLANO a los lados de la pantalla
// (rocas, esqueleto, araña, cristales, raíces). Van por delante del terreno y del taladro
// pero por detrás del HUD, y nunca entran en el canal central (la acción).
//
// · Aparecen de vez en cuando (cada FG_GAP_MIN..FG_GAP_MAX px de descenso), salen desde
//   debajo del tablero y suben un poco más rápido que el terreno (FG_PARALLAX) para dar
//   sensación de profundidad.
// · Se oscurecen con la profundidad igual que el mundo.
// · ARTE: cada tipo usa la textura `fgDecor_<id>`. Si Preload ya cargó una imagen con esa
//   clave (asset-pack.json), se usa esa y no se dibuja el placeholder. El arte se dibuja
//   para el LADO IZQUIERDO, pegado al borde; en el lado derecho se refleja solo.

import Phaser from "phaser";
import { GAME_H, GAME_W, SIDE } from "./Screen";

const W = GAME_W, H = GAME_H;
export const FG_DEPTH = 20;            // por encima del taladro (10) y por debajo del HUD (21+)
const FG_GAP_MIN = 480;                // px de descenso entre objetos (12 m)…
const FG_GAP_MAX = 1200;               // …a 30 m
const FG_FIRST = 1000;                 // px antes del primero (25 m: que no asome en el cielo)
const FG_MAX_IN = 175;                 // como mucho entra esto desde el borde (el canal empieza en 240)
const FG_PARALLAX = 1.15;              // sube un 15 % más rápido que el terreno
const FG_MAX_ON_SCREEN = 2;

interface FgKind {
	id: string;
	/** "wall": pegado al borde (origen en el borde); "hang": cuelga desde arriba (araña). */
	mode: "wall" | "hang";
	/** dibuja el placeholder; devuelve [ancho, alto] en px */
	size: [number, number];
	draw: (ctx: CanvasRenderingContext2D) => void;
	/** cuánto sobresale del borde hacia fuera (px, se esconde fuera de pantalla) */
	out?: number;
}

interface FgItem { img: Phaser.GameObjects.Image; kind: FgKind; side: 1 | -1; y0: number; d0: number; x: number; seed: number; }

const texKey = (id: string) => `fgDecor_${id}`;

// ---------- helpers de pixel art ----------

type Grid = (string | null)[][];
const grid = (w: number, h: number): Grid => Array.from({ length: h }, () => Array(w).fill(null));
const paint = (ctx: CanvasRenderingContext2D, g: Grid, P: number) =>
	g.forEach((row, y) => row.forEach((c, x) => { if (c) { ctx.fillStyle = c; ctx.fillRect(x * P, y * P, P, P); } }));
/** pinta un dibujo hecho con letras sobre la rejilla */
const stamp = (g: Grid, rows: string[], pal: Record<string, string>, ox: number, oy: number) =>
	rows.forEach((r, y) => [...r].forEach((ch, x) => {
		const c = pal[ch]; if (c && g[oy + y] && ox + x < g[0].length && ox + x >= 0) g[oy + y][ox + x] = c;
	}));

/**
 * Masa rocosa pegada al borde izquierdo (x = 0): elipse irregular, borde oscuro,
 * luz arriba y en el lado que da al centro (el faro del taladro).
 */
function rockMass(g: Grid, seed: string, cx: number, cy: number, rx: number, ry: number, pal: string[]) {
	const rng = new Phaser.Math.RandomDataGenerator([seed]);
	const bumps = Array.from({ length: 14 }, () => rng.realInRange(-0.14, 0.14));
	const h = g.length, w = g[0].length;
	const inside = (x: number, y: number) => {
		if (x < 0 || y < 0 || x >= w || y >= h) return false;
		const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
		const a = Math.atan2(ny, nx), k = Math.floor(((a + Math.PI) / (2 * Math.PI)) * 14) % 14;
		return nx * nx + ny * ny <= 1 + bumps[k];
	};
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
		if (!inside(x, y)) continue;
		let c = pal[1];
		if (!inside(x, y - 1)) c = pal[3];                       // luz de arriba
		else if (!inside(x + 1, y) || !inside(x + 1, y - 1)) c = pal[2];   // borde que mira al centro
		else if (!inside(x, y + 2)) c = pal[0];                  // sombra de abajo
		if (!inside(x, y + 1) || (!inside(x + 1, y) && x > 0) || (!inside(x - 1, y) && x > 0)) c = pal[0];
		g[y][x] = c;
	}
	// grietas / motas
	for (let k = 0; k < 6; k++) {
		const x = rng.between(1, w - 2), y = rng.between(1, h - 2);
		if (g[y][x] === pal[1]) { g[y][x] = pal[0]; if (g[y][x + 1] === pal[1]) g[y][x + 1] = pal[2]; }
	}
	return inside;
}

const ROCK_PAL = ["#15161b", "#2b2d36", "#454855", "#61646f"];
const DIRT_PAL = ["#1a120c", "#3a281a", "#563c27", "#6f5034"];

const SKULL = [
	"..oooooo..",
	".owwwwwwo.",
	"owwwwwwwwo",
	"owkkwwkkwo",
	"owkkwwkkwo",
	"owwwkkwwwo",
	".owwwwwwo.",
	"..owtwto..",
	"...oooo...",
];
const BONE = [
	".oo........oo.",
	"owwoooooooowwo",
	".owwwwwwwwwwo.",
	"owwoooooooowwo",
	".oo........oo.",
];
const RIBS = [
	"o.o.o.o",
	"w.w.w.w",
	"w.w.w.w",
	".w.w.w.",
];
const BONE_PAL = { o: "#2a2620", w: "#d9d2bc", k: "#141210", t: "#8c8470" };

const SPIDER = [
	"..l.......l..",
	"...l.....l...",
	"l...l.b.l...l",
	".l..lbhbl..l.",
	"..llbbbbbll..",
	"...lbbbbbl...",
	"..llbrbrbll..",
	".l..lbbbl..l.",
	"l...l...l...l",
];
const SPIDER_PAL = { l: "#14101a", b: "#3a2a4a", h: "#6a4e86", r: "#ff4a3a" };
const SPIDER_THREAD = 22;   // píxeles de hilo por encima del cuerpo

// ---------- tipos ----------

export const FG_KINDS: FgKind[] = [
	{
		id: "roca", mode: "wall", size: [32 * 5, 26 * 5], out: 15,
		draw: ctx => { const g = grid(32, 26); rockMass(g, "fg-roca", 2, 13, 27, 11.5, ROCK_PAL); paint(ctx, g, 5); },
	},
	{
		id: "esqueleto", mode: "wall", size: [34 * 5, 24 * 5], out: 10,
		draw: ctx => {
			const g = grid(34, 24);
			rockMass(g, "fg-esq", 0, 15, 30, 9.5, DIRT_PAL);
			stamp(g, BONE, BONE_PAL, 3, 13);
			stamp(g, RIBS, BONE_PAL, 9, 8);
			stamp(g, SKULL, BONE_PAL, 18, 4);
			stamp(g, BONE, BONE_PAL, 14, 17);
			paint(ctx, g, 5);
		},
	},
	{
		id: "arana", mode: "hang", size: [13 * 6, (SPIDER_THREAD + 9) * 6],
		draw: ctx => {
			// hilo que se desvanece hacia arriba
			for (let y = 0; y < SPIDER_THREAD + 3; y++) {
				ctx.fillStyle = `rgba(220,225,235,${0.1 + 0.6 * (y / SPIDER_THREAD)})`;
				ctx.fillRect(6 * 6 + 2, y * 6, 2, 6);
			}
			const g = grid(13, SPIDER_THREAD + 9);
			stamp(g, SPIDER, SPIDER_PAL, 0, SPIDER_THREAD);
			paint(ctx, g, 6);
		},
	},
	{
		id: "cristales", mode: "wall", size: [30 * 5, 30 * 5], out: 10,
		draw: ctx => {
			const g = grid(30, 30);
			rockMass(g, "fg-cri", 0, 23, 24, 7, ROCK_PAL);
			// cristales: prismas con punta, cara clara a la izquierda y oscura a la derecha
			const crystal = (bx: number, by: number, h: number, pal: string[]) => {
				for (let y = 0; y < h; y++) {
					const hw = Math.min(2, Math.floor(y / 1.5));
					for (let x = -hw - 1; x <= hw + 1; x++) {
						const edge = Math.abs(x) === hw + 1 || y === 0;
						const c = edge ? pal[0] : x < 0 ? pal[3] : x === 0 ? pal[2] : pal[1];
						const gx = bx + x, gy = by - h + y;
						if (g[gy] && gx >= 0 && gx < 30) g[gy][gx] = c;
					}
				}
			};
			const cyan = ["#0d2a33", "#1f7d93", "#49c6dc", "#b8f6ff"];
			const lila = ["#1e1433", "#5a3fa0", "#8f74e0", "#d9ccff"];
			crystal(5, 20, 12, lila);
			crystal(12, 18, 16, cyan);
			crystal(19, 21, 10, cyan);
			paint(ctx, g, 5);
		},
	},
	{
		id: "raices", mode: "wall", size: [30 * 5, 36 * 5], out: 5,
		draw: ctx => {
			const g = grid(30, 36);
			const rng = new Phaser.Math.RandomDataGenerator(["fg-raices"]);
			const pal = ["#120c07", "#3b2a1a", "#5c4129", "#7d5c3c"];
			for (let s = 0; s < 4; s++) {
				let x = 0, y = rng.between(2, 10), thick = rng.between(3, 4);
				const len = rng.between(20, 34);
				for (let k = 0; k < len; k++) {
					for (let t = 0; t < thick; t++) {
						const yy = y + t; if (!g[yy] || x >= 30) continue;
						g[yy][x] = t === 0 ? pal[3] : t === thick - 1 ? pal[0] : pal[2];
					}
					// las raíces van hacia el centro y caen
					if (rng.frac() < 0.6) x++;
					if (rng.frac() < 0.45 + k / len * 0.4) y++;
					if (k > len * 0.45 && thick > 2 && rng.frac() < 0.12) thick--;
				}
			}
			// tierra pegada al borde de donde salen
			rockMass(g, "fg-rai", 0, 8, 10, 10, DIRT_PAL);
			paint(ctx, g, 5);
		},
	},
];

// ---------- gestor ----------

export class ForegroundDecor {
	private items: FgItem[] = [];
	private nextAt = FG_FIRST;
	private lastKind = -1;
	private lastSide: 1 | -1 = 1;
	private rng = new Phaser.Math.RandomDataGenerator([`fg-${Date.now()}`]);

	/** @param bottom y de pantalla desde donde salen (debajo del borde del tablero) */
	/** @param only ids de FG_KINDS permitidos en este mundo (p. ej. en el espacio solo rocas y cristales); sin él, todos */
	constructor(private scene: Phaser.Scene, private bottom = H + 20, private only?: string[]) {
		for (const k of FG_KINDS) {
			const key = texKey(k.id);
			if (scene.textures.exists(key)) continue;   // arte cargado o ya dibujado (reinicio de mundo)
			const tex = scene.textures.createCanvas(key, k.size[0], k.size[1])!;
			k.draw(tex.getContext());
			tex.refresh();
			tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
		}
	}

	/**
	 * @param depthPx profundidad recorrida (px)
	 * @param dark 0..1 oscuridad del mundo
	 * @param quiet true = no crear nuevos (p. ej. con el jefe final a la vista)
	 */
	update(depthPx: number, time: number, dark: number, quiet = false) {
		if (depthPx >= this.nextAt) {
			this.nextAt = depthPx + this.rng.between(FG_GAP_MIN, FG_GAP_MAX);
			if (!quiet && this.items.length < FG_MAX_ON_SCREEN) this.spawn(depthPx);
		}
		const shade = Math.round(255 * (1 - 0.62 * dark));
		const tint = Phaser.Display.Color.GetColor(shade, shade, Math.min(255, shade + 8));
		this.items = this.items.filter(it => {
			const y = it.y0 - (depthPx - it.d0) * FG_PARALLAX;
			if (y + it.img.displayHeight < -40) { it.img.destroy(); return false; }
			it.img.setY(y).setTint(tint);
			if (it.kind.mode === "hang") {
				// la araña se balancea y sube/baja un poco por su hilo
				it.img.setAngle(Math.sin(time / 700 + it.seed) * 7);
				it.img.setY(y + Math.sin(time / 1100 + it.seed) * 14);
			}
			return true;
		});
	}

	private spawn(depthPx: number) {
		const pool = FG_KINDS.map((_, i) => i).filter(i => !this.only || this.only.includes(FG_KINDS[i].id));
		let j = this.rng.between(0, pool.length - 1);
		if (pool[j] === this.lastKind && pool.length > 1) j = (j + 1) % pool.length;
		const k = pool[j];
		this.lastKind = k;
		// casi siempre alterna de lado
		const side: 1 | -1 = this.rng.frac() < 0.75 ? (this.lastSide === 1 ? -1 : 1) : this.lastSide;
		this.lastSide = side;
		const kind = FG_KINDS[k];
		const img = this.scene.add.image(0, 0, texKey(kind.id)).setDepth(FG_DEPTH);
		// si el arte reemplazado es más grande, se escala para no pasar de FG_MAX_IN
		const scale = Math.min(1, FG_MAX_IN / Math.max(1, img.width - (kind.out ?? 0)));
		img.setScale(scale).setFlipX(side === 1);
		let x: number;
		if (kind.mode === "wall") {
			const out = (kind.out ?? 0) * scale;
			// origen en el borde: izquierda → origen 0; derecha → origen 1 (reflejado)
			img.setOrigin(side === -1 ? 0 : 1, 0);
			x = side === -1 ? -SIDE - out : W + SIDE + out;   // pantallas anchas: al borde visible
		} else {
			img.setOrigin(0.5, 0);
			// izquierda: libre hasta el núcleo; derecha: entre el canal y el minimapa (se balancea ±20 px)
			x = SIDE > 0 ? (side === -1 ? -SIDE + this.rng.between(70, 170) : W + SIDE - this.rng.between(70, 170))
				: side === -1 ? this.rng.between(45, 110) : W - this.rng.between(180, 190);
		}
		img.setX(x);
		const y0 = this.bottom;
		this.items.push({ img, kind, side, y0, d0: depthPx, x, seed: this.rng.frac() * 10 });
		img.setY(y0);
	}
}
