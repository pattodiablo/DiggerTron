// Buried — algo gigante enterrado que se va descubriendo (idea aprobada por Pat para probar, 23 dic).
//
// Entre los jefes 3 y 4 del mundo 1 (donde más gente se va) el túnel pasa junto a pedazos de algo enorme: la cola,
// luego las costillas, luego una garra. Nada lo explica: es el dragón que espera al final como guardián.
//
// · Solo decoración: sin choque, sin toque, sin texto y sin animación (una imagen quieta por pedazo, una sola a la vez).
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

export class Buried {
	private img?: Phaser.GameObjects.Image;
	private part?: Part;
	private felt = false;

	/** onReach: la punta llega al pedazo (una vez por pedazo). */
	constructor(private scene: Phaser.Scene, private tipY: number, private onReach: () => void) {}

	/** cam = px de mundo en el borde de arriba; viewH = alto visible sobre el tablero; stopRow = desde esta fila ya no salen (-1: sin límite). */
	update(cam: number, viewH: number, stopRow: number) {
		const top = cam / T, bottom = (cam + viewH) / T;
		const p = PARTS.find(q => q.row < bottom && q.row + q.rows > top && (stopRow < 0 || q.row + q.rows < stopRow));
		if (p !== this.part) {
			this.clear();
			if (!p) return;
			this.part = p;
			if (!this.scene.textures.exists(p.tex)) return;
			this.scene.textures.get(p.tex).setFilter(Phaser.Textures.FilterMode.NEAREST);
			this.img = this.scene.add.image(GAME_W / 2, 0, p.tex).setOrigin(0.5, 0).setScale(PX).setDepth(DEPTH);
			this.felt = p.row * T - cam < this.tipY - 4 * T;   // al retomar la partida con el pedazo ya pasado, sin temblor
		}
		if (!p || !this.img) return;
		const y = p.row * T - cam;
		this.img.setY(y);
		if (!this.felt && y < this.tipY - T) { this.felt = true; this.onReach(); }
	}

	private clear() {
		this.img?.destroy();
		this.img = undefined; this.part = undefined;
	}
}
