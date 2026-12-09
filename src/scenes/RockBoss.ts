import Phaser from "phaser";

/**
 * Jefe rocoso (bicho de roca) para los jefes rojos de media profundidad.
 *
 * Arte: arte/jefeRocoso1.aseprite → static/assets/jefes/jefeRocoso.png (arte/exportar_jefe_rocoso.py),
 * cargado en el asset-pack con la clave ROCK_BOSS_TEX. Si la textura no existe, los jefes siguen
 * siendo rocas rojas como antes.
 *
 * Todo se anima por código sobre una sola imagen:
 * - respiración (escala suave, se pausa durante los golpes),
 * - grietas naranjas (píxeles naranjas del arte) que laten y brillan más cuanto menos vida le queda,
 * - temblor y destello blanco al recibir toques / golpes en el punto débil,
 * - parpadeo de color mientras el taladro lo muele (rojo en fase roja, verde en fase verde),
 * - las grietas de punto débil aparecen sobre las grietas naranjas del arte,
 * - al romperse se parte en trozos que salen volando.
 */
export const ROCK_BOSS_TEX = "rockBoss";
const GLOW_TEX = "rockBoss_glow";
const PIECES_TEX = "rockBoss_pieces";   // misma imagen, con un frame por trozo (no se tocan los frames del arte)
const PIECE_COLS = 4, PIECE_ROWS = 7;
const BODY_W = 250;        // ancho en pantalla del cuerpo con patas (sin márgenes transparentes)

interface Parts {
	glow: Phaser.GameObjects.Image;
	white: Phaser.GameObjects.Image;
	phase: number;
	flash: number; flashAt: number;
	shake: number; shakeUntil: number;
}

/** Lo que este módulo necesita de una roca de DigTest. */
export interface BossRockLike {
	img: Phaser.GameObjects.Image; crack: Phaser.GameObjects.Image;
	hp: number; maxHp: number; green: boolean; hitT: number; scale: number;
}

export class RockBossFx {
	private parts = new Map<Phaser.GameObjects.Image, Parts>();
	private cracks: { x: number; y: number }[] = [];   // píxeles naranjas, en px del arte
	private pieces: { name: string; cx: number; cy: number }[] = [];
	private w = 0; private h = 0; private headTop = 0; private contentW = 0;

	constructor(private scene: Phaser.Scene) {
		this.bake();
	}

	get available() { return this.w > 0; }

	/** Escala para que el bicho ocupe BODY_W px de ancho (patas sobre las paredes del canal). */
	get scale() { return BODY_W / Math.max(1, this.contentW); }

	isBoss(img: Phaser.GameObjects.Image) { return this.parts.has(img); }

	/** Lee el arte una vez: grietas naranjas, máscara de brillo, cabeza y trozos para romperlo. */
	private bake() {
		const tm = this.scene.textures;
		if (!tm.exists(ROCK_BOSS_TEX)) return;
		const tex = tm.get(ROCK_BOSS_TEX);
		const src = tex.getSourceImage() as HTMLImageElement;
		const w = src.width, h = src.height;
		const cv = document.createElement("canvas");
		cv.width = w; cv.height = h;
		const c2 = cv.getContext("2d", { willReadFrequently: true })!;
		c2.drawImage(src, 0, 0);
		const d = c2.getImageData(0, 0, w, h).data;
		const a = (x: number, y: number) => d[(y * w + x) * 4 + 3];
		let minX = w, maxX = -1;
		this.headTop = -1;
		this.cracks = [];
		for (let y = 0; y < h; y++) {
			let n = 0;
			for (let x = 0; x < w; x++) {
				const i = (y * w + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
				if (!d[i + 3]) continue;
				n++; minX = Math.min(minX, x); maxX = Math.max(maxX, x);
				if (r > 150 && r - b > 90 && r > g + 30) this.cracks.push({ x, y });
			}
			if (this.headTop < 0 && n > 20) this.headTop = y;   // primera fila "gorda": la cabeza (encima solo antenas)
		}
		this.w = w; this.h = h;
		this.contentW = maxX - minX + 1;
		if (this.headTop < 0) this.headTop = 0;

		// brillo: cada píxel naranja con un halo de 1 px
		if (tm.exists(GLOW_TEX)) tm.remove(GLOW_TEX);
		const glow = tm.createCanvas(GLOW_TEX, w, h)!;
		const g = glow.getContext();
		g.fillStyle = "rgba(255,110,20,0.45)";
		for (const p of this.cracks) g.fillRect(p.x - 1, p.y - 1, 3, 3);
		g.fillStyle = "rgb(255,215,110)";
		for (const p of this.cracks) g.fillRect(p.x, p.y, 1, 1);
		glow.refresh();
		glow.setFilter(Phaser.Textures.FilterMode.NEAREST);

		// trozos para el estallido (solo celdas con algo pintado)
		this.pieces = [];
		if (tm.exists(PIECES_TEX)) tm.remove(PIECES_TEX);
		const ptex = tm.addImage(PIECES_TEX, src)!;
		ptex.setFilter(Phaser.Textures.FilterMode.NEAREST);
		const cw = Math.ceil(w / PIECE_COLS), ch = Math.ceil(h / PIECE_ROWS);
		for (let j = 0; j < PIECE_ROWS; j++) for (let i = 0; i < PIECE_COLS; i++) {
			const x0 = i * cw, y0 = j * ch, x1 = Math.min(w, x0 + cw), y1 = Math.min(h, y0 + ch);
			let filled = 0;
			for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (a(x, y)) filled++;
			if (filled < 25) continue;
			const name = `piece${i}_${j}`;
			ptex.add(name, 0, x0, y0, x1 - x0, y1 - y0);
			this.pieces.push({ name, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
		}
		tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
	}

	/** Convierte una roca roja recién creada en el bicho. Devuelve las filas que ocupa por debajo de su fila. */
	dress(img: Phaser.GameObjects.Image, rowPx: number) {
		const oy = this.headTop / this.h;
		img.setTexture(ROCK_BOSS_TEX).setOrigin(0.5, oy).setScale(this.scale).clearTint();
		const glow = this.scene.add.image(img.x, img.y, GLOW_TEX).setOrigin(0.5, oy).setDepth(img.depth + 0.05)
			.setBlendMode(Phaser.BlendModes.ADD);
		const white = this.scene.add.image(img.x, img.y, ROCK_BOSS_TEX).setOrigin(0.5, oy).setDepth(img.depth + 0.06)
			.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL).setAlpha(0);
		const parts: Parts = { glow, white, phase: Math.random() * 6, flash: 0, flashAt: 0, shake: 0, shakeUntil: 0 };
		this.parts.set(img, parts);
		img.once(Phaser.GameObjects.Events.DESTROY, () => { glow.destroy(); white.destroy(); this.parts.delete(img); });
		return Math.ceil(img.displayHeight * (1 - oy) / rowPx);
	}

	/** Cada frame, después de que DigTest colocó la imagen. */
	update(r: BossRockLike, time: number) {
		const p = this.parts.get(r.img);
		if (!p) return;
		const img = r.img;
		r.crack.setAlpha(0);    // las grietas genéricas no van sobre el bicho: brillan las suyas
		// temblor al recibir golpes
		if (time < p.shakeUntil) img.x += Phaser.Math.FloatBetween(-p.shake, p.shake);
		// respiración (sin pisar el aplastón de los toques)
		if (!this.scene.tweens.isTweening(img)) {
			const s = Math.sin(time / 520 + p.phase);
			img.setScale(r.scale * (1 + 0.012 * s), r.scale * (1 + 0.028 * s));
		}
		// color: fase roja algo cálida, fase verde verdosa; parpadea mientras lo muelen
		const grinding = time - r.hitT < 110;
		const blink = grinding && Math.floor(time / 90) % 2 === 1;
		img.setTint(r.green ? (blink ? 0x8fe39c : 0xc8ffcc) : (blink ? 0xff9a88 : grinding ? 0xffc8bc : 0xffe6de));
		// grietas: laten y brillan más cuanta menos vida
		const lost = 1 - Math.max(0, r.hp / r.maxHp);
		const pulse = 0.5 + 0.5 * Math.sin(time / (260 - 120 * lost) + p.phase);
		p.glow.setAlpha((0.35 + 0.55 * lost) * (0.55 + 0.45 * pulse) + (grinding ? 0.15 : 0));
		// destello blanco
		p.white.setAlpha(p.flash * Math.max(0, 1 - (time - p.flashAt) / 180));
		for (const o of [p.glow, p.white]) {
			o.setPosition(img.x, img.y).setScale(img.scaleX, img.scaleY).setFlipX(img.flipX).setVisible(img.visible);
		}
	}

	/** Toque o golpe en el punto débil (k = fuerza). */
	hit(img: Phaser.GameObjects.Image, k = 1) {
		const p = this.parts.get(img);
		if (!p) return;
		const now = this.scene.time.now;
		p.flash = Math.min(0.9, 0.55 + 0.2 * k); p.flashAt = now;
		p.shake = 3 * k; p.shakeUntil = now + 120 + 60 * k;
	}

	/** Un punto sobre una grieta naranja visible entre y0 e y1 (pantalla), o null. */
	weakPoint(img: Phaser.GameObjects.Image, y0: number, y1: number, xMin: number, xMax: number) {
		if (!this.parts.has(img) || !this.cracks.length) return null;
		const sx = img.scaleX * (img.flipX ? -1 : 1), sy = img.scaleY;
		const ok: { x: number; y: number }[] = [];
		for (const c of this.cracks) {
			const x = img.x + (c.x + 0.5 - this.w * img.originX) * sx;
			const y = img.y + (c.y + 0.5 - this.h * img.originY) * sy;
			if (y >= y0 && y <= y1 && x >= xMin && x <= xMax) ok.push({ x, y });
		}
		return ok.length ? Phaser.Utils.Array.GetRandom(ok) : null;
	}

	/** Se parte en trozos (llamar antes de destruir la imagen). */
	shatter(img: Phaser.GameObjects.Image, maxY: number) {
		const p = this.parts.get(img);
		if (!p) return;
		const sc = this.scene;
		const sx = img.scaleX * (img.flipX ? -1 : 1), sy = img.scaleY;
		const cx = img.x;
		for (const pc of this.pieces) {
			const x = img.x + (pc.cx - this.w * img.originX) * sx;
			const y = img.y + (pc.cy - this.h * img.originY) * sy;
			if (y > maxY + 60) continue;    // lo que queda bajo el panel no se ve
			const piece = sc.add.image(x, y, PIECES_TEX, pc.name).setScale(img.scaleX, img.scaleY).setFlipX(img.flipX)
				.setDepth(img.depth + 0.2).setTint(0xffd2c0);
			const dir = Math.sign(x - cx) || (Math.random() < 0.5 ? -1 : 1);
			const dx = dir * Phaser.Math.Between(60, 220), up = Phaser.Math.Between(40, 160);
			const dur = Phaser.Math.Between(650, 950);
			sc.tweens.add({ targets: piece, x: x + dx, angle: dir * Phaser.Math.Between(90, 320), duration: dur, ease: "Cubic.easeOut" });
			sc.tweens.add({ targets: piece, y: y - up, duration: dur * 0.35, ease: "Quad.easeOut",
				onComplete: () => sc.tweens.add({ targets: piece, y: y + Phaser.Math.Between(120, 320), duration: dur * 0.65, ease: "Quad.easeIn" }) });
			sc.tweens.add({ targets: piece, alpha: 0, scale: img.scaleX * 0.6, delay: dur * 0.55, duration: dur * 0.45,
				onComplete: () => piece.destroy() });
		}
		// las grietas se encienden un instante
		const burst = sc.add.image(img.x, img.y, GLOW_TEX).setOrigin(img.originX, img.originY).setScale(img.scaleX, img.scaleY)
			.setFlipX(img.flipX).setDepth(img.depth + 0.3).setBlendMode(Phaser.BlendModes.ADD);
		sc.tweens.add({ targets: burst, alpha: 0, scaleX: img.scaleX * 1.15, scaleY: img.scaleY * 1.08, duration: 300, onComplete: () => burst.destroy() });
	}
}
