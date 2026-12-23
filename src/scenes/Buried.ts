// Buried — algo gigante enterrado que se va descubriendo (idea aprobada por Pat para probar, 23 dic).
//
// Entre los jefes 3 y 4 del mundo 1 (donde más gente se va) el túnel pasa junto a pedazos de algo enorme: la cola,
// luego las costillas, luego una garra. Nada lo explica: es el dragón que espera al final como guardián.
//
// · Solo decoración: sin choque, sin toque, sin texto y sin animación (una imagen quieta por pedazo).
// · Los metros son fijos (PARTS): no dependen de dónde quede el guardián, que cambia con cada jugador.
//   Dejan libres los jefes (125 y 237 m) y las rocas blindadas (80 y 40 m antes del jefe 4).
// · En esos metros no salen rocas sueltas (DigTest.rollRockRow), para que haya un momento de calma para mirar.
// · Arte PROVISIONAL con los colores del dragón de Pat (arte/generar_enterrado_provisional.py). Para poner el final,
//   reemplazar static/assets/enterrado/{cola,costillas,garra}.png (se dibujan a ×4, centrados en el túnel; el borde
//   de arriba va en `row`). Se cargan con el paisaje del mundo 1 (theme0 en lazy-asset-pack.json).

import Phaser from "phaser";
import { GAME_W } from "./Screen";

interface Part { tex: string; row: number; rows: number; }

const T = 40;
const PX = 4;                 // tamaño del píxel, como el terreno
const DEPTH = 5.505;          // sobre la oscuridad (5,5) y bajo las gemas (5,6), el taladro (10) y el HUD
const PARTS: Part[] = [
	{ tex: "buried_tail", row: 135, rows: 20 },
	{ tex: "buried_ribs", row: 165, rows: 28 },
	{ tex: "buried_claw", row: 205, rows: 25 },
];

/** ¿Esta fila cae en un pedazo (con un margen para que no quede una roca pegada al borde)? */
export const inBuried = (row: number) => PARTS.some(p => row >= p.row - 3 && row <= p.row + p.rows);

const AHEAD = 8;              // m por debajo del borde de la pantalla donde se arma cada pedazo: nunca aparece a la vista

export class Buried {
	private live = new Map<Part, { img: Phaser.GameObjects.Image; felt: boolean }>();

	/** onReach: la punta llega al pedazo (una vez por pedazo). */
	constructor(private scene: Phaser.Scene, private tipY: number, private onReach: () => void) {}

	/**
	 * cam = px de mundo en el borde de arriba; viewH = alto de la PANTALLA entera (a los lados del tablero también se ve
	 * el túnel); stopRow = desde esta fila ya no salen (-1: sin límite). Puede haber dos pedazos a la vez: el que se va
	 * por arriba y el que viene por abajo.
	 */
	update(cam: number, viewH: number, stopRow: number) {
		for (const p of PARTS) {
			const y = p.row * T - cam, o = this.live.get(p);
			const inside = y < viewH + AHEAD * T && y + p.rows * T > 0;
			if (!o) {
				if (!inside || (stopRow >= 0 && p.row + p.rows >= stopRow) || !this.scene.textures.exists(p.tex)) continue;
				this.scene.textures.get(p.tex).setFilter(Phaser.Textures.FilterMode.NEAREST);
				const img = this.scene.add.image(GAME_W / 2, y, p.tex).setOrigin(0.5, 0).setScale(PX).setDepth(DEPTH);
				this.live.set(p, { img, felt: y < this.tipY - 4 * T });   // al retomar con el pedazo ya pasado, sin temblor
				continue;
			}
			if (!inside) { o.img.destroy(); this.live.delete(p); continue; }
			o.img.setY(y);
			if (!o.felt && y < this.tipY - T) { o.felt = true; this.onReach(); }
		}
	}
}
