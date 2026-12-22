// FinalGem — dibujo de la gema final (la del láser) y su color en cada mundo (Pat, 22 dic: vitrina de gemas finales).
// La usan la excavación (DigTest) y la vitrina del taller (Vitrina.ts).

import Phaser from "phaser";
import { ERA_WORLDS } from "./Eras";

/** Color de la piedra en cada mundo de la vuelta (los 17 de Eras.PLANETS, en orden). El mundo 1 es el rosa del dibujo de Pat. */
const COLORS = [
	0xf23aae, 0xf0642a, 0x9a5cf0, 0x4fb84a,             // Gemas: rosa, ceniza ardiente, cristal violeta, musgo
	0x9fb4d8, 0xd42c4a, 0xd0a040, 0x2fc4ee,             // Estelar: luna, carmesí, asteroide, velocidad de la luz
	0xff9ccb, 0xb8a0ff, 0xff5f8c, 0x38d8a0,             // Marshmallow: malvavisco, algodón, chicle, gomita
	0x96603a, 0xff4a3c, 0xc01838, 0x4a78ff, 0xffc830,   // Cake: chocolate, frutilla, cereza, glaseado y el Corazón (oro)
];

/** Puesto del mundo en la vitrina (0..16): en las eras siguientes se repiten los mismos. */
export const gemSlotOf = (world: number) => (Math.max(1, world) - 1) % ERA_WORLDS;
export const finalGemColor = (world: number) => COLORS[gemSlotOf(world)];

const css = (c: number) => "#" + c.toString(16).padStart(6, "0");
const shade = (c: number, f: number) => {
	const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * f)));
	return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
/** Mezcla hacia blanco (0 = igual, 1 = blanco). */
const mix = (c: number, k: number) => {
	const ch = (s: number) => { const v = (c >> s) & 255; return Math.round(v + (255 - v) * k); };
	return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** Textura 66×66 de la gema final de un puesto de la vitrina (se dibuja la primera vez). */
export function finalGemTexture(scene: Phaser.Scene, slot: number): string {
	const key = `finalGem_${slot}`;
	if (scene.textures.exists(key)) return key;
	const tex = scene.textures.createCanvas(key, 66, 66)!;
	paintFinalGem(tex.getContext(), COLORS[slot]);
	tex.refresh();
	tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
	return key;
}

/**
 * Gema final en pixel art como las demás, con la idea del dibujo de Pat: hexágono tallado dentro de un marco de
 * metal con soportes de bronce, bobinas de cobre y un núcleo de luz con anillo de bronce en el centro.
 * 66×66, sin engarce de era (ya trae su marco).
 */
export function paintFinalGem(out: CanvasRenderingContext2D, STONE: number) {
	const S = 66, C = 33;
	const px = (x: number, y: number, c: number | string) => { out.fillStyle = typeof c === "number" ? css(c) : c; out.fillRect(x, y, 1, 1); };
	const METAL = 0x8d939c, BRONZE = 0xc98a3a, COPPER = 0xc0602c, DARK = 0x1c1418, GLINT = mix(STONE, 0.8);
	const N = [0, 1, 2].map(k => [Math.cos(k * Math.PI / 3), Math.sin(k * Math.PI / 3)]);
	const hexR = (x: number, y: number) => Math.max(...N.map(([a, b]) => Math.abs(x * a + y * b))) / Math.cos(Math.PI / 6);
	// lado del hexágono (0..5) por ángulo: lados centrados en 0°, 60°, …
	const side = (x: number, y: number) => ((Math.round(Math.atan2(y, x) / (Math.PI / 3)) % 6) + 6) % 6;
	const lightOf = (s: number) => { const a = s * Math.PI / 3; return -(Math.cos(a) * 0.62 + Math.sin(a) * 0.78); };
	const faceF = (l: number) => l > 0.6 ? 1.42 : l > 0.2 ? 1.2 : l > -0.2 ? 1.0 : l > -0.6 ? 0.8 : 0.64;
	const RO = 31, RF = 25, RT = 13;   // borde exterior, interior del marco, mesa
	for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
		const dx = x + 0.5 - C, dy = y + 0.5 - C, h = hexR(dx, dy), s = side(dx, dy), l = lightOf(s);
		if (h > RO) continue;
		if (h > RO - 1.2) { px(x, y, DARK); continue; }
		if (h > RF + 1) {   // marco de metal
			let f = faceF(l) * 0.95;
			if (h > RO - 2.2) f = l > -0.1 ? 1.5 : 0.75;   // filo exterior
			if (h < RF + 2) f = l > -0.1 ? 0.6 : 1.25;      // filo interior (invertido: hundido)
			px(x, y, shade(METAL, f)); continue;
		}
		if (h > RF) { px(x, y, DARK); continue; }
		// piedra: corona con facetas, mesa clara
		if (h > RT + 1) {
			let f = faceF(l);
			if (h > RF - 1) f = l > -0.1 ? 1.65 : 0.5;
			px(x, y, shade(STONE, f));
		} else if (h > RT) px(x, y, shade(STONE, 1.75));
		else {
			const rim = (dx * 0.62 + dy * 0.78) / RT;
			px(x, y, shade(STONE, rim < -0.25 ? 1.3 : rim < 0.15 ? 1.17 : 1.06));
		}
	}
	// aristas de la corona: líneas claras de los vértices de la mesa a los del marco
	for (let k = 0; k < 6; k++) {
		const a = -Math.PI / 2 + k * Math.PI / 3;
		for (let r = RT + 1; r < RF - 0.5; r += 0.5) {
			const x = Math.floor(C + r * Math.cos(a)), y = Math.floor(C + r * Math.sin(a));
			px(x, y, shade(STONE, lightOf(((k * 2 + 9) / 2) % 6) > -0.2 ? 1.7 : 1.35));
		}
	}
	// destello en cruz arriba a la izquierda (como en las demás gemas)
	{ const sx = C - 13, sy = C - 12; px(sx, sy, 0xffffff); px(sx - 1, sy, GLINT); px(sx + 1, sy, GLINT); px(sx, sy - 1, GLINT); px(sx, sy + 1, GLINT); }
	// núcleo: anillo de bronce + luz del color de la gema
	for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
		const dx = x + 0.5 - C, dy = y + 0.5 - C, r = Math.hypot(dx, dy);
		if (r > 9) continue;
		if (r > 8) { px(x, y, DARK); continue; }
		const l = -(dx * 0.62 + dy * 0.78) / Math.max(r, 1);
		if (r > 5) { px(x, y, shade(BRONZE, r > 7 ? (l > 0 ? 1.35 : 0.7) : r < 6 ? (l > 0 ? 0.6 : 1.2) : 1.0)); continue; }
		if (r > 4) { px(x, y, DARK); continue; }
		px(x, y, r < 1.6 ? 0xffffff : r < 2.8 ? mix(STONE, 0.72) : STONE);
	}
	// soportes de bronce en los 6 vértices del marco, con remache
	for (let k = 0; k < 6; k++) {
		const a = -Math.PI / 2 + k * Math.PI / 3, rr = (RO + RF) / 2 - 0.5;
		const cx = Math.round(C + rr * Math.cos(a) - 0.5), cy = Math.round(C + rr * Math.sin(a) - 0.5);
		for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
			const edge = Math.abs(i) === 2 || Math.abs(j) === 2;
			const f = edge ? 0 : (i + j < -1 ? 1.35 : i + j > 1 ? 0.75 : 1.0);
			px(cx + i, cy + j, edge ? DARK : shade(BRONZE, f));
		}
		px(cx, cy, DARK); px(cx - 1, cy - 1, shade(BRONZE, 1.6));
	}
	// bobinas de cobre en el medio de cada lado (cruzan el marco)
	for (const k of [0, 3]) {
		const a = k * Math.PI / 3, tx = -Math.sin(a), ty = Math.cos(a);
		const rr = (RO + RF) / 2 * Math.cos(Math.PI / 6) + 0.3;
		for (let t = -2; t <= 2; t++) for (let r = -3; r <= 3; r++) {
			const x = Math.floor(C + (rr + r) * Math.cos(a) + t * tx), y = Math.floor(C + (rr + r) * Math.sin(a) + t * ty);
			px(x, y, Math.abs(t) === 2 ? DARK : (r & 1) ? shade(COPPER, 0.6) : shade(COPPER, t < 0 ? 1.45 : 1.1));
		}
	}
}
