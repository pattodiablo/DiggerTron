// Dibujo de los planetas (taller y vitrina).

import Phaser from "phaser";
import { ERAS } from "./Eras";

/** Un planeta pixelado para cada era (radio r, centrado en 0,0). */
export function drawPlanet(g: Phaser.GameObjects.Graphics, era: number, r: number) {
	const [dk, md, lt] = ERAS[era].planet, glow = ERAS[era].glow;
	const u = r / 19;   // los detalles están pensados para r = 19
	if (era === 2) {   // Oro: anillo por detrás
		g.lineStyle(4 * u, 0x8a5a10, 1); g.strokeEllipse(0, 2 * u, r * 2.9, r * 0.9);
	}
	g.fillStyle(0x000000, 0.4); g.fillCircle(2 * u, 3 * u, r);
	g.fillStyle(dk, 1); g.fillCircle(0, 0, r);
	g.fillStyle(md, 1); g.fillCircle(-2 * u, -2 * u, r - 3 * u);
	if (era === 0) {          // continentes verdes sobre mar azul
		g.fillStyle(0x3a7ad0, 1); g.fillCircle(-2 * u, -2 * u, r - 3 * u);
		g.fillStyle(md, 1); g.fillCircle(-7 * u, -4 * u, 6 * u); g.fillCircle(5 * u, 5 * u, 5 * u); g.fillCircle(6 * u, -8 * u, 3 * u);
	} else if (era === 1) {   // Acero: cráteres y remaches
		g.fillStyle(dk, 1); g.fillCircle(-5 * u, 4 * u, 4 * u); g.fillCircle(6 * u, -3 * u, 3 * u); g.fillCircle(2 * u, 9 * u, 2 * u);
	} else if (era === 3) {   // Obsidiana: grietas que brillan
		g.lineStyle(2 * u, glow, 0.9); g.lineBetween(-9 * u, -2 * u, -1 * u, 3 * u); g.lineBetween(-1 * u, 3 * u, 4 * u, -6 * u); g.lineBetween(-1 * u, 3 * u, 3 * u, 10 * u);
	} else if (era === 4) {   // Estelar: destellos
		g.fillStyle(0xffffff, 1);
		for (const [sx, sy, sz] of [[-6, -5, 2], [5, 4, 1.5], [3, -9, 1.2], [-3, 8, 1.2]]) {
			g.fillRect((sx - sz * 2) * u, (sy - sz / 2) * u, sz * 4 * u, sz * u); g.fillRect((sx - sz / 2) * u, (sy - sz * 2) * u, sz * u, sz * 4 * u);
		}
	} else if (era === 5) {   // Marshmallow: bultos esponjosos
		g.fillStyle(lt, 1);
		for (const [bx, by, br] of [[-7, -6, 5], [3, -8, 4], [7, 2, 5], [-4, 5, 4]]) g.fillCircle(bx * u, by * u, br * u);
		g.fillStyle(0xff8cc0, 1); g.fillCircle(1 * u, -1 * u, 2 * u);
	} else if (era === 6) {   // Cake: crema que chorrea, chispitas y cereza arriba
		g.fillStyle(lt, 1);
		g.slice(0, 0, r, Math.PI, 0, false); g.fillPath();
		for (const [dx, dl] of [[-12, 6], [-4, 9], [5, 5], [12, 7]]) { g.fillRect((dx - 2) * u, -1, 4 * u, dl * u); g.fillCircle(dx * u, dl * u - 1, 2 * u); }
		const SPR = [0xff5a8a, 0x5ad0ff, 0xffd84a, 0x7ce07c];
		[[-8, -8], [0, -12], [8, -6], [-2, -4]].forEach(([sx, sy], k) => { g.fillStyle(SPR[k], 1); g.fillRect(sx * u, sy * u, 3 * u, 1.6 * u); });
		g.fillStyle(glow, 1); g.fillCircle(0, -r - 2 * u, 5 * u);
		g.fillStyle(0xffffff, 0.9); g.fillCircle(-2 * u, -r - 4 * u, 1.6 * u);
		g.lineStyle(2 * u, 0x3c7a2c, 1); g.lineBetween(1 * u, -r - 6 * u, 5 * u, -r - 11 * u);
	}
	// luz arriba a la izquierda
	g.fillStyle(0xffffff, 0.28); g.fillCircle(-r * 0.4, -r * 0.42, r * 0.32);
	if (era === 2) {   // Oro: el anillo por delante
		g.lineStyle(4 * u, glow, 1); g.beginPath();
		for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16; const ex = Math.cos(a) * r * 1.45, ey = 2 * u + Math.sin(a) * r * 0.45; k ? g.lineTo(ex, ey) : g.moveTo(ex, ey); }
		g.strokePath();
	}
}
