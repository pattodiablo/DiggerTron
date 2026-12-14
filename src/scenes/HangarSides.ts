// HangarSides — en pantallas anchas (PC horizontal) el hangar del arte "launchBase" sigue a los lados:
// se repiten las torres de andamios de sus bordes (espejadas una sí y otra no, así las uniones calzan)
// y se oscurecen un poco hacia afuera para que la atención quede en el centro.
// En móvil vertical (SIDE = 0) no hace nada.

import Phaser from "phaser";
import { GAME_W, SIDE } from "./Screen";

const STRIP = 150;   // px del arte (701 de ancho) que mide cada torre de andamios del borde
const FLOOR_ROW = 1400;   // fila del piso del hangar en el arte (1494 de alto): debajo es tierra, que ya pone el terreno

export class HangarSides {
	private imgs: Phaser.GameObjects.Image[] = [];
	private cut = 0;   // px de pantalla entre el borde de abajo del arte y el piso

	/** floor: con el piso de tierra del arte (taller); sin él (excavando) se ve el pasto del terreno. */
	constructor(scene: Phaser.Scene, private base: Phaser.GameObjects.Image, floor = false) {
		if (SIDE <= 0) return;
		const tex = scene.textures.get(base.texture.key);
		const src = tex.getSourceImage() as { width: number; height: number };
		const w = src.width, h = src.height;
		const rows = floor ? h : FLOOR_ROW, fl = floor ? "F" : "";
		this.cut = (h - rows) * base.scaleY;
		if (!tex.has("sideL" + fl)) tex.add("sideL" + fl, 0, 0, 0, STRIP, rows);
		if (!tex.has("sideR" + fl)) tex.add("sideR" + fl, 0, w - STRIP, 0, STRIP, rows);
		const s = base.scaleX, sw = STRIP * s;
		const n = Math.ceil(SIDE / sw);
		for (let k = 1; k <= n; k++) {
			const shade = Math.round(255 * Math.max(0.5, 1 - 0.12 * k));
			const tint = (shade << 16) | (shade << 8) | shade;
			// izquierda: la primera copia (k = 1) espejada pega con el borde izquierdo del arte
			const l = scene.add.image(-(k - 1) * sw, 0, base.texture.key, "sideL" + fl).setOrigin(1, 1)
				.setScale(s).setFlipX(k % 2 === 1).setTint(tint).setDepth(base.depth);
			const r = scene.add.image(GAME_W + (k - 1) * sw, 0, base.texture.key, "sideR" + fl).setOrigin(0, 1)
				.setScale(s).setFlipX(k % 2 === 1).setTint(tint).setDepth(base.depth);
			this.imgs.push(l, r);
		}
		this.sync();
	}

	/** Copia la altura y visibilidad del arte central. */
	sync() {
		for (const img of this.imgs) img.setY(this.base.y - this.cut).setVisible(this.base.visible);
	}
}
