// ArmorShine — brillitos arcoíris sobre la broca que muestran el Blindaje (mejora "tank").
// Sin nivel no sale nada; con cada nivel salen más destellos y más grandes, y cada tanto una pasada de brillo
// arcoíris recorre la broca de arriba abajo. Lo usan DigTest (en el juego) y Garage (taladro de muestra).

import Phaser from "phaser";

const KEY = "armorStar";

/** Geometría de la broca en pantalla: punta (x, y) y px de pantalla por px del sprite (cono ~68 de alto, 25 de medio ancho arriba). */
export interface BitPose { x: number; y: number; s: number; }

export class ArmorShine {
	private t = 0;
	private sweep = -1;      // 0..1 mientras pasa el brillo; -1 = esperando
	private sweepWait = 1.5;

	constructor(private scene: Phaser.Scene, private depth: number) {
		if (!scene.textures.exists(KEY)) {
			// destello de 4 puntas con halo suave (blanco: se tiñe de arcoíris)
			const c = document.createElement("canvas"); c.width = c.height = 32;
			const ctx = c.getContext("2d", { willReadFrequently: true })!;
			const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 12);
			g.addColorStop(0, "rgba(255,255,255,0.7)"); g.addColorStop(1, "rgba(255,255,255,0)");
			ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32);
			ctx.fillStyle = "#ffffff";
			ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(18.5, 13.5); ctx.lineTo(32, 16); ctx.lineTo(18.5, 18.5);
			ctx.lineTo(16, 32); ctx.lineTo(13.5, 18.5); ctx.lineTo(0, 16); ctx.lineTo(13.5, 13.5); ctx.closePath(); ctx.fill();
			scene.textures.addCanvas(KEY, c);
		}
	}

	private hue(off = 0) {
		const c = Phaser.Display.Color.HSVToRGB(((this.scene.time.now / 1400 + off) % 1 + 1) % 1, 0.7, 1) as Phaser.Types.Display.ColorObject;
		return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
	}

	/** Un punto al azar dentro del cono de la broca, con la altura relativa h (0 = arriba, 1 = punta). */
	private point(p: BitPose, h: number) {
		const half = 23 * (1 - h) * p.s;
		return { x: p.x + Phaser.Math.FloatBetween(-half, half), y: p.y - (66 - 64 * h) * p.s };
	}

	private star(x: number, y: number, scale: number, tint: number, life: number) {
		const img = this.scene.add.image(x, y, KEY).setDepth(this.depth).setTint(tint).setScale(0)
			.setBlendMode(Phaser.BlendModes.ADD).setAngle(Phaser.Math.Between(0, 45));
		this.scene.tweens.add({ targets: img, scale, angle: img.angle + 45, duration: life * 0.4, ease: "Quad.easeOut",
			yoyo: true, hold: life * 0.2, onComplete: () => img.destroy() });
	}

	/** Cada frame. level 0..5 (nivel de Blindaje); pose = dónde está la broca; visible = false para no emitir. */
	update(dt: number, level: number, pose: BitPose, visible = true) {
		if (level <= 0 || !visible) { this.sweep = -1; return; }
		const big = (0.55 + 0.12 * level) * pose.s / 3;   // en el juego (s = 3): lv1 ~21 px … lv5 ~37 px
		// destellos sueltos: lv1 ~1,7/s … lv5 ~8/s
		this.t -= dt;
		if (this.t <= 0) {
			this.t = 0.6 / level * Phaser.Math.FloatBetween(0.6, 1.4);
			const q = this.point(pose, Math.random() * 0.9);
			this.star(q.x, q.y, big * Phaser.Math.FloatBetween(0.8, 1.25), this.hue(Math.random() * 0.3), Phaser.Math.Between(380, 620));
		}
		// pasada de brillo arcoíris de arriba abajo (cada ~4 s; más seguido con más nivel)
		if (this.sweep < 0) {
			this.sweepWait -= dt;
			if (this.sweepWait <= 0) { this.sweep = 0; this.sweepWait = 4.6 - 0.5 * level; }
		} else {
			const prev = this.sweep;
			this.sweep = Math.min(1, this.sweep + dt * 2.2);
			const step = 0.07;
			for (let h = Math.ceil(prev / step) * step; h < this.sweep; h += step) {
				const q = this.point(pose, h);
				this.star(q.x, q.y, big * 0.75, this.hue(h * 0.6), 320);
			}
			if (this.sweep >= 1) this.sweep = -1;
		}
	}
}
