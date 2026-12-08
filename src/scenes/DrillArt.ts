// DrillArt — el vehículo taladro en pixel art, dibujado por código y separado en capas
// para animarlo. Rejilla lógica de 80 × 200 "píxeles" (DP = 3 px cada uno).
//
// Capas (filas lógicas):            textura
//   cabina (domo + piloto)  0..23   dr_cabin
//   cuerpo (banda + bloque) 20..82  dr_body
//   orugas (6 cuadros)      28..82  dr_tread0..5
//   pistones                80..99  dr_joint
//   carcasa inferior        96..126 dr_lower
//   collar + broca (8 cuad.)124..200 dr_bit0..7

import Phaser from "phaser";

export const DP = 3;                 // tamaño de cada "píxel" lógico
export const DW = 80;                // ancho lógico
export const DH = 200;               // alto lógico (la punta de la broca está en la fila 200)
export const PART_ROWS = {
	cabin: [0, 23], body: [20, 82], tread: [28, 82], joint: [80, 99], lower: [96, 126], bit: [124, 200],
} as const;
export const TREAD_FRAMES = 6, BIT_FRAMES = 8;
export const PORTHOLE = { x: 40, y: 54 };   // centro del ojo de buey (lógico)

const OUT = "#1c1f24";
const C = {
	yellow: ["#c98a1c", "#f2b632", "#ffd35a", "#fff0a8"],
	orange: ["#a94e10", "#e07a1f", "#f29a3f", "#ffc27a"],
	gray: ["#3d4148", "#5b6068", "#8b9199", "#c9ced6", "#eef1f5"],
	glassG: ["#2f6a3a", "#4f9a55", "#7cc879", "#c8f2c0"],
	glassB: ["#6f98a8", "#a9d3e2", "#d6f0f8", "#ffffff"],
	steel: ["#4a5058", "#6b7078", "#9aa3ad", "#c9ced6", "#eef2f6"],
};

type Px = (x: number, y: number, c: string) => void;

function makeCanvas(scene: Phaser.Scene, key: string, rows: readonly [number, number], draw: (px: Px) => void) {
	if (scene.textures.exists(key)) scene.textures.remove(key);
	const h = rows[1] - rows[0];
	const tex = scene.textures.createCanvas(key, DW * DP, h * DP)!;
	const ctx = tex.getContext();
	const px: Px = (x, y, c) => {
		const yy = y - rows[0];
		if (x < 0 || x >= DW || yy < 0 || yy >= h) return;
		ctx.fillStyle = c; ctx.fillRect(Math.round(x) * DP, Math.round(yy) * DP, DP, DP);
	};
	draw(px);
	tex.refresh();
	tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

/** Rellena una región (función de pertenencia) con contorno oscuro y sombreado por bordes. */
function shape(px: Px, x0: number, y0: number, x1: number, y1: number, inside: (x: number, y: number) => boolean,
	shadeAt: (x: number, y: number, edgeL: boolean, edgeR: boolean, edgeT: boolean, edgeB: boolean) => string) {
	for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
		if (!inside(x, y)) continue;
		const l = !inside(x - 1, y), r = !inside(x + 1, y), t = !inside(x, y - 1), b = !inside(x, y + 1);
		if (l || r || t || b) { px(x, y, OUT); continue; }
		const l2 = !inside(x - 2, y), r2 = !inside(x + 2, y), t2 = !inside(x, y - 2), b2 = !inside(x, y + 2);
		px(x, y, shadeAt(x, y, l2, r2, t2, b2));
	}
}

const rrect = (x0: number, y0: number, x1: number, y1: number, c = 2) => (x: number, y: number) => {
	if (x < x0 || x > x1 || y < y0 || y > y1) return false;
	const dx = Math.min(x - x0, x1 - x), dy = Math.min(y - y0, y1 - y);
	return dx + dy >= c;   // esquinas achaflanadas
};

export function buildDrillArt(scene: Phaser.Scene) {

	// ---------- cabina: domo de vidrio con marco amarillo y el piloto ----------
	makeCanvas(scene, "dr_cabin", PART_ROWS.cabin, px => {
		const cx = 39.5, cy = 21;
		const dome = (x: number, y: number) => y <= cy && ((x - cx) / 15.5) ** 2 + ((y - cy) / 19) ** 2 <= 1;
		const glass = (x: number, y: number) => y <= cy - 1 && ((x - cx) / 12.5) ** 2 + ((y - cy) / 16) ** 2 <= 1;
		shape(px, 20, 0, 59, 22, dome, (x, y, l, r, t) => (l || t) ? C.yellow[2] : r ? C.yellow[0] : C.yellow[1]);
		for (let y = 3; y <= cy - 1; y++) for (let x = 25; x <= 54; x++) {
			if (!glass(x, y)) continue;
			const edge = !glass(x - 1, y) || !glass(x + 1, y) || !glass(x, y - 1);
			px(x, y, edge ? OUT : x < cx - 4 ? C.glassG[2] : x > cx + 6 ? C.glassG[0] : C.glassG[1]);
		}
		// reflejo del vidrio
		for (let k = 0; k < 5; k++) px(29 + k, 8 - k + 2, C.glassG[3]);
		px(30, 12, C.glassG[3]); px(31, 11, C.glassG[3]);
		// piloto: casco, cara, ojos, chaqueta
		for (let x = 36; x <= 43; x++) px(x, 9, OUT);
		for (let x = 35; x <= 44; x++) { px(x, 10, "#8a5a2b"); px(x, 11, x < 38 ? "#a8743c" : "#8a5a2b"); }
		for (let x = 34; x <= 45; x++) px(x, 12, "#6b4220");
		for (let y = 13; y <= 16; y++) for (let x = 36; x <= 43; x++) px(x, y, x === 36 ? "#f3c79c" : "#e8b48a");
		px(38, 14, OUT); px(41, 14, OUT); px(39, 16, "#c98a6a"); px(40, 16, "#c98a6a");
		for (let y = 17; y <= 20; y++) for (let x = 33 + (20 - y > 1 ? 1 : 0); x <= 46 - (20 - y > 1 ? 1 : 0); x++) px(x, y, x === 39 || x === 40 ? "#9aa3ad" : "#2f3540");
		// base del domo con rejilla
		for (let x = 24; x <= 55; x++) { px(x, 21, OUT); px(x, 22, x % 3 === 0 ? OUT : C.gray[2]); }
	});

	// ---------- cuerpo: banda naranja con rejilla + bloque amarillo con ojo de buey ----------
	makeCanvas(scene, "dr_body", PART_ROWS.body, px => {
		// bloque amarillo
		shape(px, 13, 26, 66, 81, rrect(13, 26, 66, 81, 2), (x, y, l, r, t, b) =>
			l ? C.yellow[2] : r ? C.yellow[0] : b ? C.yellow[0]
				: (x + y === 52 || x + y === 55) && x < 30 ? C.yellow[2] : C.yellow[1]);   // reflejo arriba-izquierda
		// banda superior naranja
		shape(px, 7, 20, 72, 31, rrect(7, 20, 72, 31, 3), (x, y, l, r, t, b) =>
			t ? C.orange[3] : l ? C.orange[2] : r || b ? C.orange[0] : C.orange[1]);
		for (let x = 30; x <= 49; x++) { px(x, 24, OUT); px(x, 26, x % 2 ? OUT : C.orange[0]); px(x, 27, OUT); }
		for (let y = 32; y <= 34; y++) for (let x = 20; x <= 59; x++) px(x, y, C.orange[y === 32 ? 0 : 1]);   // sombra de la banda
		// remaches
		for (const [x, y] of [[17, 37], [62, 37], [17, 77], [62, 77]]) { px(x, y, C.yellow[3]); px(x + 1, y, C.yellow[0]); px(x, y + 1, C.yellow[0]); }
		// ojo de buey
		const { x: ox, y: oy } = PORTHOLE;
		for (let y = oy - 13; y <= oy + 13; y++) for (let x = ox - 13; x <= ox + 13; x++) {
			const d = Math.hypot(x - ox, y - oy);
			if (d > 12.5) continue;
			if (d > 11.5) { px(x, y, OUT); continue; }
			if (d > 8.5) { const lit = (x - ox) + (y - oy) < 0; px(x, y, d > 10.6 ? (lit ? C.gray[3] : C.gray[1]) : (lit ? C.gray[4] : C.gray[2])); continue; }
			if (d > 7.6) { px(x, y, OUT); continue; }
			const lit = (x - ox) * 0.7 + (y - oy) * 0.7;
			px(x, y, lit < -3 ? C.glassB[2] : lit > 3 ? C.glassB[0] : C.glassB[1]);
		}
		for (let k = 0; k < 4; k++) px(ox - 4 + k, oy - 5 + (k > 1 ? 1 : 0), C.glassB[3]);
		px(ox - 5, oy - 3, C.glassB[3]); px(ox - 5, oy - 2, C.glassB[2]);
	});

	// ---------- orugas laterales (6 cuadros: los tacos avanzan) ----------
	for (let f = 0; f < TREAD_FRAMES; f++) {
		makeCanvas(scene, `dr_tread${f}`, PART_ROWS.tread, px => {
			for (const [x0, x1] of [[2, 13], [66, 77]]) {
				const inside = rrect(x0, 29, x1, 81, 3);
				for (let y = 29; y <= 81; y++) for (let x = x0; x <= x1; x++) {
					if (!inside(x, y)) continue;
					const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
					if (edge) { px(x, y, OUT); continue; }
					const ph = ((y + f) % 6 + 6) % 6;    // tacos cada 6 filas, se desplazan con el cuadro
					const outer = x0 === 2 ? x <= x0 + 2 : x >= x1 - 2;
					let c = ph < 4 ? (ph === 0 ? C.gray[3] : ph === 3 ? C.gray[0] : C.gray[2]) : C.gray[0];
					if (!outer && (x === x0 + 4 || x === x1 - 4)) c = OUT;      // canal interior
					else if (!outer && ph < 4) c = ph === 0 ? C.gray[2] : C.gray[1];
					px(x, y, c);
				}
			}
		});
	}

	// ---------- pistones ----------
	makeCanvas(scene, "dr_joint", PART_ROWS.joint, px => {
		shape(px, 20, 80, 59, 98, rrect(20, 80, 59, 98, 1), () => "#2b2e34");
		for (const x0 of [24, 35, 46]) {
			shape(px, x0, 80, x0 + 9, 98, rrect(x0, 80, x0 + 9, 98, 0), (x, y, l, r) =>
				l ? C.gray[4] : r ? C.gray[1] : x < x0 + 4 ? C.gray[3] : C.gray[2]);
			for (const yy of [85, 92]) for (let x = x0 + 1; x <= x0 + 8; x++) px(x, yy, C.gray[1]);
		}
	});

	// ---------- carcasa inferior: naranja al centro, placas amarillas y orugas cortas ----------
	makeCanvas(scene, "dr_lower", PART_ROWS.lower, px => {
		for (const [x0, x1] of [[5, 13], [66, 74]]) {
			shape(px, x0, 98, x1, 124, rrect(x0, 98, x1, 124, 2), (x, y) => ((y % 5) < 3 ? C.gray[2] : C.gray[0]));
		}
		shape(px, 11, 97, 68, 125, rrect(11, 97, 68, 125, 3), (x, y, l, r, t, b) =>
			t ? C.yellow[2] : l ? C.yellow[2] : r || b ? C.yellow[0] : C.yellow[1]);
		shape(px, 21, 97, 58, 119, rrect(21, 97, 58, 119, 4), (x, y, l, r, t, b) =>
			t || l ? C.orange[2] : r || b ? C.orange[0] : C.orange[1]);
		// emblema en T
		for (let x = 36; x <= 43; x++) { px(x, 103, OUT); px(x, 104, C.gray[3]); px(x, 105, C.gray[2]); px(x, 106, OUT); }
		for (let y = 106; y <= 113; y++) { px(38, y, OUT); px(39, y, C.gray[3]); px(40, y, C.gray[2]); px(41, y, OUT); }
		for (let x = 38; x <= 41; x++) px(x, 114, OUT);
		// franja inferior oscura
		for (let x = 13; x <= 66; x++) px(x, 121, C.yellow[0]);
	});

	// ---------- collar + broca en espiral (8 cuadros: la espiral avanza) ----------
	for (let f = 0; f < BIT_FRAMES; f++) {
		makeCanvas(scene, `dr_bit${f}`, PART_ROWS.bit, px => {
			// collar
			shape(px, 12, 124, 67, 133, rrect(12, 124, 67, 133, 2), (x, y, l, r, t, b) =>
				t ? C.steel[4] : b ? C.steel[1] : l ? C.steel[3] : r ? C.steel[1] : C.steel[2]);
			for (let x = 15; x <= 64; x += 5) px(x, 129, C.steel[0]);
			// cono
			const cx = 39.5, top = 133, tip = 199;
			const hw = (y: number) => 25 * Math.pow(Math.max(0, (tip - y) / (tip - top)), 0.85) + 0.6;
			const inside = (x: number, y: number) => y >= top && y <= tip && Math.abs(x - cx) <= hw(y);
			const period = 11, phase = (f / BIT_FRAMES) * period;
			for (let y = top; y <= tip; y++) for (let x = 0; x < DW; x++) {
				if (!inside(x, y)) continue;
				const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y + 1);
				if (edge) { px(x, y, OUT); continue; }
				const rel = (x - cx) / Math.max(1, hw(y));                         // -1..1 a lo ancho
				// la espiral: bandas diagonales que se curvan con el cono (desplazadas por el cuadro)
				const u = ((y - top) + rel * 7 + rel * rel * 3 - phase) % period;
				const uu = (u + period) % period;
				let c: string;
				if (uu < 1.6) c = C.steel[0];                                          // surco
				else if (uu < 3) c = rel < 0.25 ? C.steel[4] : C.steel[3];            // filo brillante
				else c = rel < -0.45 ? C.steel[3] : rel < 0.2 ? C.steel[2] : rel < 0.6 ? C.steel[1] : C.steel[0];
				px(x, y, c);
			}
		});
	}
}
