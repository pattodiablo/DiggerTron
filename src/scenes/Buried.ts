// Buried — algo gigante enterrado que se va descubriendo (idea aprobada por Pat, 23 dic; todos los mundos, 24 dic).
//
// En cada mundo el túnel pasa junto a tres pedazos de algo enorme. Nada lo explica: es el guardián que espera al final.
// Mundo 1: cola, costillas y garra del dragón, entre los jefes 3 y 4 (donde más gente se va). Los demás, entre los jefes 1 y 2.
//
// · Solo decoración: sin choque, sin toque, sin texto y sin animación (una imagen quieta por pedazo).
// · Los metros son fijos: no dependen de dónde quede el guardián, que cambia con cada jugador. Dejan libres los jefes y
//   las rocas blindadas, que son deterministas: mundo 1 en 125, 157, 197 y 237 m; los demás en 60, 114, 154 y 203 m.
// · En esos metros no salen rocas sueltas (DigTest.rollRockRow), para que haya un momento de calma para mirar.
// · Arte PROVISIONAL con los colores de cada guardián (arte/generar_enterrado_provisional.py el mundo 1,
//   arte/generar_enterrado_mundos.py los demás). Para poner el final, reemplazar el PNG en static/assets/enterrado/
//   (cola, costillas y garra; m<mundo>_a, _b y _c): se dibujan a ×4, centrados en el túnel. Cada uno se carga con el
//   paisaje de su mundo (lazy-asset-pack.json); si todavía no llegó, no sale.

import Phaser from "phaser";
import { GAME_W } from "./Screen";

interface Part { tex: string; row: number; rows: number; }

const T = 40;
const PX = 4;                 // tamaño del píxel, como el terreno
const DEPTH = 5.505;          // sobre la oscuridad (5,5) y bajo las gemas (5,6), el taladro (10) y el HUD
const FIRST: Part[] = [
	{ tex: "buried_tail", row: 135, rows: 20 },
	{ tex: "buried_ribs", row: 165, rows: 28 },
	{ tex: "buried_claw", row: 205, rows: 25 },
];

// mundos 2 en adelante: altos máximos 26, 28 y 30 m (260, 280 y 300 px de arte)
const LATER: { row: number; rows: number }[] = [{ row: 74, rows: 26 }, { row: 121, rows: 28 }, { row: 162, rows: 30 }];

/** Pedazos de un mundo. slot = paisaje (Eras.worldSlot); en las vueltas siguientes el dragón usa los metros de los demás. */
const partsOf = (world: number, slot: number): Part[] => world === 1 ? FIRST
	: LATER.map((p, i) => ({ ...p, tex: slot === 0 ? FIRST[i].tex : `buried_${slot}_${"abc"[i]}` }));

/** ¿Esta fila cae en un pedazo (con un margen para que no quede una roca pegada al borde)? */
export const inBuried = (row: number, world: number) => (world === 1 ? FIRST : LATER).some(p => row >= p.row - 3 && row <= p.row + p.rows);

const AHEAD = 8;              // m por debajo del borde de la pantalla donde se arma cada pedazo: nunca aparece a la vista

export class Buried {
	private parts: Part[];
	private started = false;
	private live = new Map<Part, { img: Phaser.GameObjects.Image; felt: boolean }>();

	/** onReach: la punta llega al pedazo (una vez por pedazo). */
	constructor(private scene: Phaser.Scene, world: number, slot: number, private tipY: number, private onReach: () => void) {
		this.parts = partsOf(world, slot);
	}

	/**
	 * cam = px de mundo en el borde de arriba; viewH = alto de la PANTALLA entera (a los lados del tablero también se ve
	 * el túnel); stopRow = desde esta fila ya no salen (-1: sin límite). Puede haber dos pedazos a la vez: el que se va
	 * por arriba y el que viene por abajo.
	 */
	update(cam: number, viewH: number, stopRow: number) {
		for (const p of this.parts) {
			const y = p.row * T - cam, o = this.live.get(p);
			const inside = y < viewH + AHEAD * T && y + p.rows * T > 0;
			if (!o) {
				// si el arte llega tarde con el pedazo ya a la vista, no se lo hace aparecer de golpe (al retomar sí: es el primer cuadro)
				if (!inside || (this.started && y < viewH) || (stopRow >= 0 && p.row + p.rows >= stopRow) || !this.scene.textures.exists(p.tex)) continue;
				this.scene.textures.get(p.tex).setFilter(Phaser.Textures.FilterMode.NEAREST);
				const img = this.scene.add.image(GAME_W / 2, y, p.tex).setOrigin(0.5, 0).setScale(PX).setDepth(DEPTH);
				this.live.set(p, { img, felt: y < this.tipY - 4 * T });   // al retomar con el pedazo ya pasado, sin temblor
				continue;
			}
			if (!inside) { o.img.destroy(); this.live.delete(p); continue; }
			o.img.setY(y);
			if (!o.felt && y < this.tipY - T) { o.felt = true; this.onReach(); }
		}
		this.started = true;
	}
}
