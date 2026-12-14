// RockSides — en pantallas anchas, a los lados de la tienda (taller) y de la base de salida solo se ven capas de roca pixeladas
// (pedido de Pat, 14 dic: el hangar queda del ancho de la zona de compra, sin estirarlo a los lados).
// Pixel art de 8 px: estratos horizontales ondulados, piedritas y grietas, más oscuro hacia afuera y con
// una sombra junto a la tienda. Un solo dibujo para el lado izquierdo; el derecho es el mismo reflejado.

import Phaser from "phaser";
import { GAME_W, SIDE } from "./Screen";

const PX = 8;
// tonos de roca de arriba hacia abajo (se repiten): tierra, arcilla, piedra gris, piedra oscura
const LAYERS = [0x4a3527, 0x5b4030, 0x3f3a3a, 0x4d4338, 0x353036, 0x56483a, 0x2f2a2e];

const shade = (c: number, f: number) => {
	const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * f)));
	return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
const css = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

/** Devuelve las dos imágenes (izquierda, derecha), con el borde de arriba en y = 0. */
export function buildRockSides(scene: Phaser.Scene, height: number, depth: number): Phaser.GameObjects.Image[] {
	if (SIDE <= 0) return [];
	const key = `rockSides_${height}`;
	if (!scene.textures.exists(key)) {
		const cols = Math.ceil(SIDE / PX), rows = Math.ceil(height / PX);
		const tex = scene.textures.createCanvas(key, cols * PX, rows * PX)!;
		const ctx = tex.getContext();
		const rng = new Phaser.Math.RandomDataGenerator(["rockSides"]);
		// bordes de los estratos: cada uno ondula un poco columna a columna (paseo al azar)
		const bounds: number[][] = [];
		let y = rng.between(4, 9);
		while (y < rows + 6) {
			const line: number[] = [];
			let v = y;
			for (let c = 0; c < cols; c++) { if (rng.frac() < 0.35) v += rng.pick([-1, 1]); v = Phaser.Math.Clamp(v, y - 3, y + 3); line.push(v); }
			bounds.push(line);
			y += rng.between(7, 15);
		}
		for (let c = 0; c < cols; c++) {
			// 0 junto a la tienda (borde derecho del dibujo) … 1 en el borde exterior
			const out = 1 - c / Math.max(1, cols - 1);
			for (let r = 0; r < rows; r++) {
				let layer = 0;
				while (layer < bounds.length && r >= bounds[layer][c]) layer++;
				let col = LAYERS[layer % LAYERS.length];
				const n = rng.frac();
				let f = 0.92 + n * 0.16;                                  // grano
				if (layer < bounds.length && r === bounds[layer][c] - 1) f *= 0.62;   // sombra bajo cada estrato
				if (layer > 0 && r === bounds[layer - 1][c]) f *= 1.22;              // filo claro arriba de cada estrato
				if (n > 0.985) f *= 1.45;                                 // piedrita
				else if (n < 0.012) f *= 0.5;                             // hueco
				f *= 0.85 - 0.4 * out;                                    // más oscuro hacia afuera
				col = shade(col, f);
				ctx.fillStyle = css(col);
				ctx.fillRect(c * PX, r * PX, PX, PX);
			}
		}
		// sombra junto a la tienda
		const sw = 6 * PX, gr = ctx.createLinearGradient(cols * PX - sw, 0, cols * PX, 0);
		gr.addColorStop(0, "rgba(5,7,10,0)"); gr.addColorStop(1, "rgba(5,7,10,0.7)");
		ctx.fillStyle = gr; ctx.fillRect(cols * PX - sw, 0, sw, rows * PX);
		tex.refresh();
		tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
	}
	return [
		scene.add.image(0, 0, key).setOrigin(1, 0).setDepth(depth),
		scene.add.image(GAME_W, 0, key).setOrigin(0, 0).setFlipX(true).setDepth(depth),
	];
}
