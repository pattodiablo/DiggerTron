// BitPower — la fuerza del motor se ve en la broca (Pat, 22 dic: la broca ya no crece).
// · Las espirales de la broca se encienden de la punta hacia arriba según la fuerza acumulada.
// · Cada fusión la recorre con un golpe de energía del color de la gema creada.
// Lo usan DigTest (en el juego) y Demo (tarjeta "¡une para más fuerza!").

import Phaser from "phaser";

const FW = 80, VEH_H = 202, Y0 = 122, FH = VEH_H - Y0;   // zona de la broca dentro del cuadro del vehículo
const FRAMES = 8, CX = 40.5, CONE_TOP = 133;             // debajo del collar
/** Nivel del motor con el que queda encendida cada espiral, de la punta hacia arriba (la 1.ª, con la primera fusión). */
const STEPS = [0.3, 2, 4.5, 8, 12.5, 17.5];
/** Hasta qué altura (y del cuadro) llega cada espiral. */
const TOPS = [177, 168, 159, 150, 141, 126];
const HIT_S = 0.55;            // duración del golpe de energía
const HIT_H = 30;              // alto de la franja (px del sprite)

/** Textura con la silueta de la broca (blanca) y sus espirales encendidas, para los 8 cuadros del giro. */
function powerTexture(scene: Phaser.Scene, line: number, glow: number) {
	const key = `bitPower_${glow.toString(16)}`;
	if (scene.textures.exists(key)) return key;
	const src = scene.textures.get("vehiculo"), img = src.getSourceImage() as HTMLImageElement;
	const cv = document.createElement("canvas");
	cv.width = FW * FRAMES; cv.height = FH * (STEPS.length + 1);
	const ctx = cv.getContext("2d", { willReadFrequently: true })!;
	for (let f = 0; f < FRAMES; f++) {
		const fr = src.get(`broca_${f}`);
		ctx.drawImage(img, fr.cutX, fr.cutY + Y0, FW, FH, f * FW, 0, FW, FH);
	}
	const art = ctx.getImageData(0, 0, cv.width, FH).data;
	const out = ctx.createImageData(cv.width, cv.height), px = out.data;
	const put = (x: number, y: number, c: number, a: number) => {
		const i = (y * cv.width + x) * 4;
		if (px[i + 3] >= a) return;
		px[i] = c >> 16; px[i + 1] = (c >> 8) & 255; px[i + 2] = c & 255; px[i + 3] = a;
	};
	const lum = (x: number, y: number) => {
		const i = (y * cv.width + x) * 4;
		return art[i + 3] ? 0.3 * art[i] + 0.59 * art[i + 1] + 0.11 * art[i + 2] : -1;
	};
	// el filo de la espiral es más claro que lo que tiene justo arriba y abajo
	const edge = (x: number, y: number) => {
		if (y < CONE_TOP - Y0 || y > FH - 5) return false;
		const v = lum(x, y), below = lum(x, y + 2);
		return v > 100 && below > 0 && v > below + 20 && v > lum(x, y - 1) + 20;
	};
	for (let f = 0; f < FRAMES; f++) for (let lx = 0; lx < FW; lx++) {
		const x = f * FW + lx;
		for (let y = 0; y < FH; y++) {
			if (lum(x, y) >= 0) put(x, y, 0xffffff, 255);
			if (!edge(x, y)) continue;
			let near = 0;   // un píxel suelto no es parte del filo
			for (let dx = -2; dx <= 2; dx++) for (let dy = -1; dy <= 1; dy++) if ((dx || dy) && edge(x + dx, y + dy)) near++;
			if (near < 2) continue;
			// el corte sigue la inclinación de la espiral: así una vuelta se enciende entera y no parpadea al girar
			const half = 28 * (VEH_H - Y0 - y) / 70, u = y + Y0 + 6 * Phaser.Math.Clamp((lx + 0.5 - CX) / Math.max(1, half), -1, 1);
			TOPS.forEach((top, k) => {
				if (u < top) return;
				const oy = (k + 1) * FH + y;
				put(x, oy, line, 255);
				for (const [d, a] of [[-1, 254], [-2, 235], [1, 215], [-3, 130], [2, 110]]) if (lum(x, y + d) > 40) put(x, oy + d, glow, a);
			});
		}
	}
	ctx.clearRect(0, 0, cv.width, cv.height);
	ctx.putImageData(out, 0, 0);
	const tex = scene.textures.addCanvas(key, cv)!;
	for (let r = 0; r <= STEPS.length; r++) for (let f = 0; f < FRAMES; f++) tex.add(`${r}_${f}`, 0, f * FW, r * FH, FW, FH);
	tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
	return key;
}

export class BitPower {
	/** Para meter en el contenedor del taladro, justo encima de la broca. */
	readonly parts: Phaser.GameObjects.Image[];
	private lit: Phaser.GameObjects.Image;      // espirales encendidas
	private next: Phaser.GameObjects.Image;     // la siguiente, a medio encender
	private wave: Phaser.GameObjects.Image;     // golpe de energía
	private hitT = 1;                           // 0..1 mientras recorre la broca
	private hitK = 0;                           // brillo tras el golpe
	private hitPow = 1;

	/** `s`: px de pantalla por px del sprite. La broca de cristal ya es celeste: sus espirales van en violeta. */
	constructor(scene: Phaser.Scene, vehKey: string, private s: number) {
		const key = vehKey.includes("_cristal_") ? powerTexture(scene, 0xffffff, 0xa02bff) : powerTexture(scene, 0xe6ffff, 0x1fc4ff);
		const mk = (frame: string) => scene.add.image(-CX * s, 0, key, frame).setOrigin(0, 0).setScale(s).setVisible(false);
		this.next = mk("1_0"); this.lit = mk("1_0"); this.wave = mk("0_0");
		this.wave.setTintMode(Phaser.TintModes.FILL);
		this.parts = [this.next, this.lit, this.wave];
	}

	/** Golpe de energía del color de la gema creada. */
	hit(color: number, pow = 1) {
		this.hitT = 0; this.hitK = 1; this.hitPow = pow;
		this.wave.setTint(color);
	}

	/** Cada frame. `vehY`: y del cuadro de la broca; `heat` 0..1: al rojo, las espirales se apagan un poco para que se note. */
	update(dt: number, frame: number, vehY: number, motor: number, heat = 0) {
		const y = vehY + Y0 * this.s;
		const n = STEPS.filter(v => motor >= v).length;
		const from = n ? STEPS[n - 1] : 0, part = n < STEPS.length ? (motor - from) / (STEPS[n] - from) : 0;
		this.hitT = Math.min(1, this.hitT + dt / HIT_S);
		this.hitK *= Math.pow(0.06, dt);
		const dim = 1 - 0.55 * Phaser.Math.Clamp(heat, 0, 1);
		this.lit.setVisible(n > 0).setY(y).setAlpha(dim * Math.min(1, 0.82 + 0.4 * this.hitK));
		if (n) this.lit.setFrame(`${n}_${frame}`);
		this.next.setVisible(part > 0.05).setY(y).setAlpha(dim * Math.min(1, 0.5 * part + 0.6 * this.hitK));
		if (n < STEPS.length) this.next.setFrame(`${n + 1}_${frame}`);
		// la franja sube de la punta al collar y se va apagando
		const on = this.hitT < 1;
		this.wave.setVisible(on);
		if (on) {
			const bottom = Phaser.Math.Linear(FH + HIT_H * 0.3, 0, this.hitT), top = Math.max(0, Math.round(bottom - HIT_H));
			this.wave.setFrame(`0_${frame}`).setY(y).setAlpha(this.hitPow * 0.85 * (1 - 0.5 * this.hitT));
			this.wave.setCrop(0, top, FW, Math.max(1, Math.min(FH, Math.round(bottom)) - top));
		}
	}
}
