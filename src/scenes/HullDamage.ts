// HullDamage — capa de daño del casco del taladro (abolladuras, rayones, hollín, óxido, agujeros).
//
// Arte: static/assets/vehiculo/danio_casco.png (clave "hullDamage"): tira de 4 cuadros de 80×202
// (el lienzo del vehículo), etapas 1 leve · 2 medio · 3 grave · 4 crítico, cada una con lo de la anterior.
// Neutro y semitransparente: va encima de cualquier pintura. El de ahora es de PRUEBA
// (arte/vehiculo/generar_danio_casco.py); para cambiarlo basta con reemplazar ese PNG.
//
// Como la cabina, el cuerpo superior y el inferior se mueven por separado, la tira se reparte
// sola entre ellos según la silueta de cada capa de "vehiculo" (texturas hullDmg_<capa>_<etapa>).
// Con el casco sano no se ve nada; dentro de una etapa la siguiente va apareciendo con alpha.

import Phaser from "phaser";

export const HULL_PARTS = ["cuerpoinferior", "cuerpoSuperior", "cabina"] as const;
const STAGES = 4, FW = 80, FH = 202;
/** Vida del casco (0..1) en la que se completa cada etapa: 1 a 70 %, 2 a 45 %, 3 a 22 %, 4 a 5 %. */
const STAGE_AT = [1, 0.7, 0.45, 0.22, 0.05];

/** Crea (una vez) las texturas por capa y etapa. Devuelve false si no hay arte de daño cargado. */
export function ensureHullTextures(scene: Phaser.Scene): boolean {
	if (!scene.textures.exists("hullDamage") || !scene.textures.exists("vehiculo")) return false;
	if (scene.textures.exists(`hullDmg_cabina_${STAGES}`)) return true;
	const dmgImg = scene.textures.get("hullDamage").getSourceImage() as HTMLImageElement;
	const veh = scene.textures.get("vehiculo");
	const vehImg = veh.getSourceImage() as HTMLImageElement;
	const read = (img: CanvasImageSource, sx: number, sy: number) => {
		const cv = document.createElement("canvas"); cv.width = FW; cv.height = FH;
		const ctx = cv.getContext("2d", { willReadFrequently: true })!;
		ctx.drawImage(img, sx, sy, FW, FH, 0, 0, FW, FH);
		return ctx.getImageData(0, 0, FW, FH).data;
	};
	// dueño de cada píxel: la capa de más arriba que lo pinta (cabina > superior > inferior)
	const masks = HULL_PARTS.map(p => { const f = veh.get(`${p}_0`); return read(vehImg, f.cutX, f.cutY); });
	const own = new Int8Array(FW * FH).fill(-1);
	for (let i = 0; i < FW * FH; i++) {
		for (let k = HULL_PARTS.length - 1; k >= 0; k--) if (masks[k][i * 4 + 3] > 0) { own[i] = k; break; }
	}
	for (let s = 1; s <= STAGES; s++) {
		const src = read(dmgImg, (s - 1) * FW, 0);
		HULL_PARTS.forEach((p, k) => {
			const cv = document.createElement("canvas"); cv.width = FW; cv.height = FH;
			const ctx = cv.getContext("2d", { willReadFrequently: true })!;
			const out = ctx.createImageData(FW, FH);
			for (let i = 0; i < FW * FH; i++) {
				if (own[i] !== k) continue;
				out.data.set(src.subarray(i * 4, i * 4 + 4), i * 4);
			}
			ctx.putImageData(out, 0, 0);
			scene.textures.addCanvas(`hullDmg_${p}_${s}`, cv)!.setFilter(Phaser.Textures.FilterMode.NEAREST);
		});
	}
	return true;
}

/** Qué mostrar para una vida de casco: etapa completa (0 = ninguna) y la siguiente con alpha f. */
export function hullStage(hp: number): { full: number; next: number; f: number } {
	hp = Phaser.Math.Clamp(hp, 0, 1);
	for (let s = 1; s <= STAGES; s++) {
		if (hp > STAGE_AT[s]) {
			const f = (STAGE_AT[s - 1] - hp) / (STAGE_AT[s - 1] - STAGE_AT[s]);
			return { full: s - 1, next: s, f: Phaser.Math.Clamp(f, 0, 1) };
		}
	}
	return { full: STAGES, next: 0, f: 0 };
}

/**
 * Las capas de daño de un vehículo: 2 imágenes por pieza (etapa completa + la siguiente apareciendo).
 * Se agregan al mismo contenedor justo encima de cada pieza; sync() copia la posición de las piezas.
 */
export class HullSkin {
	private imgs: { part: Phaser.GameObjects.Image; full: Phaser.GameObjects.Image; next: Phaser.GameObjects.Image }[] = [];
	private shown = -1;

	/** parts: las imágenes del vehículo de las capas HULL_PARTS, en ese orden. */
	constructor(scene: Phaser.Scene, box: Phaser.GameObjects.Container, parts: Phaser.GameObjects.Image[]) {
		if (!ensureHullTextures(scene)) return;
		parts.forEach((part, k) => {
			const mk = () => scene.add.image(part.x, part.y, `hullDmg_${HULL_PARTS[k]}_1`)
				.setOrigin(part.originX, part.originY).setScale(part.scaleX, part.scaleY).setVisible(false);
			const full = mk(), next = mk();
			box.addAt(next, box.getIndex(part) + 1);
			box.addAt(full, box.getIndex(part) + 1);
			this.imgs.push({ part, full, next });
		});
	}

	/** Vida del casco 0..1 → etapas visibles. Barato si no cambió. */
	set(hp: number) {
		const q = Math.round(hp * 200);
		if (q === this.shown || !this.imgs.length) return;
		this.shown = q;
		const st = hullStage(hp);
		this.imgs.forEach(({ full, next }, k) => {
			const p = HULL_PARTS[k];
			full.setVisible(st.full > 0);
			if (st.full > 0) full.setTexture(`hullDmg_${p}_${st.full}`);
			next.setVisible(st.next > 0 && st.f > 0.01);
			if (st.next > 0) next.setTexture(`hullDmg_${p}_${st.next}`).setAlpha(st.f);
		});
	}

	/** Copia la posición de cada pieza (que se mueve con la animación del vehículo). */
	sync() {
		for (const { part, full, next } of this.imgs) {
			full.setPosition(part.x, part.y); next.setPosition(part.x, part.y);
		}
	}

	destroy() { this.imgs.forEach(i => { i.full.destroy(); i.next.destroy(); }); this.imgs = []; }
}
