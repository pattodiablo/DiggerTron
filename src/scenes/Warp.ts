// Warp — viaje a la velocidad de la luz (era Estelar, pedido de Pat 18 dic 2026).
//
// Estrellas estiradas en líneas que pasan hacia arriba (el taladro baja): quieto se ven como puntitos
// que flotan; cuanto más rápido va el taladro, más largas, más rápidas y más brillantes.
// Barato para los FPS: un pool fijo de imágenes con una textura chica y blend ADD, nada se redibuja.
// La usa DigTest en los mundos con `warp: true` (ver STAR_WORLDS).

import Phaser from "phaser";

const KEY = "warpStreak";
const COUNT = 46;
const TEX_W = 12, TEX_H = 128;
const COLORS = [0xffffff, 0xbfeaff, 0x9fd8ff, 0xd6c4ff, 0x8ff6ff];

interface Streak { img: Phaser.GameObjects.Image; z: number; }   // z 0.35..1: lejos/cerca (velocidad y tamaño)

export class WarpField {
	private streaks: Streak[] = [];
	private burst = 0;   // 0..1: empujón extra al entrar al mundo (salto al hiperespacio)

	/** @param x0 borde izquierdo visible  @param w ancho visible  @param bottom hasta dónde bajan (borde del tablero) */
	constructor(private scene: Phaser.Scene, private x0: number, private w: number, private bottom: number, depth: number) {
		if (!scene.textures.exists(KEY)) {
			const tex = scene.textures.createCanvas(KEY, TEX_W, TEX_H)!;
			const ctx = tex.getContext();
			// cabeza brillante arriba, estela que se apaga hacia abajo; halo suave a los lados
			const line = (x: number, w: number, a: number) => {
				const g = ctx.createLinearGradient(0, 0, 0, TEX_H);
				g.addColorStop(0, `rgba(255,255,255,${a})`);
				g.addColorStop(0.1, `rgba(255,255,255,${a * 0.8})`);
				g.addColorStop(1, "rgba(255,255,255,0)");
				ctx.fillStyle = g; ctx.fillRect(x, 0, w, TEX_H);
			};
			line(0, TEX_W, 0.18); line(3, TEX_W - 6, 0.4); line(5, TEX_W - 10, 1);
			ctx.fillStyle = "rgba(255,255,255,1)"; ctx.fillRect(4, 0, TEX_W - 8, 4);   // la estrella (cabeza)
			tex.refresh();
		}
		for (let i = 0; i < COUNT; i++) {
			const z = Phaser.Math.FloatBetween(0.35, 1);
			const img = scene.add.image(0, 0, KEY).setOrigin(0.5, 0).setDepth(depth)
				.setBlendMode(Phaser.BlendModes.ADD).setTint(COLORS[i % COLORS.length]);
			const s: Streak = { img, z };
			this.place(s, Phaser.Math.FloatBetween(0, bottom));
			this.streaks.push(s);
		}
	}

	private place(s: Streak, y: number) {
		s.z = Phaser.Math.FloatBetween(0.35, 1);
		s.img.setPosition(this.x0 + Phaser.Math.FloatBetween(0, this.w), y).setScale(0.45 + 0.75 * s.z, 1);
	}

	/** Al entrar al mundo: un par de segundos a tope, como un salto al hiperespacio. */
	jump() { this.burst = 1; }

	/** @param feel 0..1 sensación de velocidad del taladro (la misma de las líneas de velocidad) */
	update(dt: number, feel: number) {
		this.burst = Math.max(0, this.burst - dt * 0.45);
		const f = Math.min(1, Math.max(feel, this.burst));
		const v = 40 + 2600 * f * f;                 // px/s
		const len = 0.04 + 2.4 * f;                  // escala vertical (0.04 → puntito)
		const alpha = 0.45 + 0.5 * f;
		for (const s of this.streaks) {
			const img = s.img;
			img.y -= v * s.z * dt;
			img.scaleY = len * (0.5 + 0.5 * s.z);
			img.alpha = alpha * (0.45 + 0.55 * s.z);
			if (img.y + img.displayHeight < 0) this.place(s, this.bottom + Phaser.Math.FloatBetween(0, 120));
		}
	}
}
