// PaintGem — gema tallada (pixel art) del color de una pintura del chasis, para el selector del taller (boceto de Pat, 22 dic).
// Las exclusivas del cofre diario llevan su dibujo: arcoíris, rayas de tigre, luna y estrellas.

import Phaser from "phaser";
import { PAINTS } from "./Upgrades";

const GW = 34, GH = 40;
type RGB = [number, number, number];
const rgb = (c: number): RGB => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const RAINBOW = [0xff4a4a, 0xff9a2a, 0xffe03a, 0x4ad84a, 0x3a9aff, 0x9a5aff].map(rgb);
const STARS = [[-8, -9], [5, -13], [9, 3], [-3, 2], [-10, 9], [4, 12], [2, -5]];

/** Color de la piedra en un punto (desde el centro), con el dibujo de las exclusivas. */
function stone(id: string, base: RGB, x: number, y: number): RGB {
	if (id === "arcoiris") return RAINBOW[Math.max(0, Math.min(5, Math.floor((y + x * 0.4 + 24) / 8)))];
	if (id === "tigre" && Math.sin(x * 0.75 + Math.sin(y * 0.35) * 1.4) > 0.5) return [58, 26, 10];
	if (id === "medianoche" && Math.hypot(x, y + 1) < 8 && Math.hypot(x - 4, y + 3) > 6.5) return [250, 236, 160];
	return base;
}

/** Textura de la gema de una pintura (se dibuja la primera vez). */
export function paintGemTexture(scene: Phaser.Scene, id: string): string {
	const key = `paintGem_${id}`;
	if (scene.textures.exists(key)) return key;
	const base = rgb(PAINTS.find(p => p.id === id)?.swatch ?? 0xffffff);
	const tex = scene.textures.createCanvas(key, GW, GH)!, ctx = tex.getContext();
	const put = (x: number, y: number, c: RGB, f: number) => {
		// f > 1 aclara hacia blanco; f < 1 oscurece
		const v = c.map(n => Math.round(f > 1 ? n + (255 - n) * Math.min(1, f - 1) : n * f));
		ctx.fillStyle = `rgb(${v[0]},${v[1]},${v[2]})`; ctx.fillRect(x, y, 1, 1);
	};
	for (let py = 0; py < GH; py++) for (let px = 0; px < GW; px++) {
		const x = px + 0.5 - GW / 2, y = py + 0.5 - GH / 2;
		// octógono alargado: h = 1 en el borde; la faceta es el lado que manda
		const ax = Math.abs(x) / (GW / 2), ay = Math.abs(y) / (GH / 2), diag = (ax + ay) / 1.45;
		const h = Math.max(ax, ay, diag);
		if (h > 1) continue;
		const c = stone(id, base, x, y);
		if (h > 0.93) { put(px, py, c, 0.22); continue; }
		const nx = h === ay ? 0 : Math.sign(x), ny = h === ax ? 0 : Math.sign(y), n = Math.hypot(nx, ny) || 1;
		const light = -(nx * 0.6 + ny * 0.8) / n;        // luz desde arriba a la izquierda
		if (h > 0.87) put(px, py, c, light > -0.1 ? 1.5 : 0.75);          // filo
		else if (h > 0.62) put(px, py, c, light > 0.6 ? 1.3 : light > 0.1 ? 1.12 : light > -0.5 ? 0.82 : 0.6);   // corona
		else if (h > 0.55) put(px, py, c, 1.55);                          // borde de la mesa
		else put(px, py, c, x + y < -9 ? 1.35 : x + y > 9 ? 1.18 : 1);    // mesa
	}
	if (id === "galaxia") for (const [x, y] of STARS) put(GW / 2 + x, GH / 2 + y, [255, 255, 255], 1);
	ctx.fillStyle = "#ffffff";   // destello
	ctx.fillRect(9, 9, 3, 1); ctx.fillRect(10, 8, 1, 3);
	tex.refresh();
	tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
	return key;
}
