import Phaser from "phaser";
import { sfx } from "./Sfx";

/**
 * Forja de gemas (Pat, 21 dic): el premio al azar de la cadena larga de fusiones.
 * Antes era una tragamonedas; Pat la cambió para que no parezca un juego de casino (Poki no acepta "gambling"):
 * ahora es un yunque con 3 moldes de metal fundido. En cada molde burbujean gemas del tablero
 * y un martillo golpea uno por uno: la gema que queda en el molde es la que sale.
 * Solo la parte visual; DigTest decide el resultado y transforma el tablero. Sin textos.
 */

export const SLOT_W = 380, SLOT_H = 250;      // caja que ocupa la forja (para ubicarla y los botones de abajo)
const SOCK_Y = 6;                             // centro de los moldes (relativo a la forja)
const SOCK_X = [-112, 0, 112];
const SOCK_R = 44;
const GEM_SC = 1.15;
const HAMMER_L = 150;                         // del eje del mango al centro de la cabeza
const HAMMER_REST = 58, HAMMER_UP = 75;       // ángulos (grados): en reposo y al tomar impulso
const STOP_FIRST = 950, STOP_GAP = 480;       // cuándo cae el martillo en cada molde (ms)
const FLICKER_MS = 95;                        // las gemas burbujean cambiando así de rápido
const IRON = 0x3a3f48, IRON_HI = 0x5d646d, IRON_DARK = 0x1c1f24;
const MOLTEN = 0xff8a1e, MOLTEN_HOT = 0xffd23f;

type Socket = { gem: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Arc; live: boolean; final: number; acc: number; ph: number };

export class GemSlot {
	readonly box: Phaser.GameObjects.Container;
	private socks: Socket[] = [];
	private hammer: Phaser.GameObjects.Container;
	private rings: Phaser.GameObjects.Graphics;
	private halo: Phaser.GameObjects.Ellipse;
	private embers: Phaser.GameObjects.Particles.ParticleEmitter;
	private sparks: Phaser.GameObjects.Particles.ParticleEmitter;
	private pool: number[] = [];
	private bubbleAcc = 0;
	private btns: Phaser.GameObjects.Container[] = [];
	private alive = true;

	constructor(private scene: Phaser.Scene, x: number, y: number, depth: number, private texOf: (gem: number) => string) {
		const s = scene;
		this.box = s.add.container(x, y).setDepth(depth);
		// resplandor de fragua detrás
		this.halo = s.add.ellipse(0, SOCK_Y + 10, SLOT_W + 40, 190, MOLTEN, 0.22).setBlendMode(Phaser.BlendModes.ADD);
		this.box.add(this.halo);
		s.tweens.add({ targets: this.halo, alpha: 0.5, scaleX: 0.94, duration: 520, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
		// yunque
		const g = s.add.graphics();
		const top = SOCK_Y - 26, face = 60;
		g.fillStyle(0x000000, 0.35); g.fillEllipse(6, top + 168, 300, 34);
		// pie y cintura
		g.fillStyle(IRON_DARK, 1);
		g.fillRoundedRect(-120, top + 118, 240, 40, 8);
		g.fillTriangle(-70, top + face, 70, top + face, 100, top + 122); g.fillTriangle(-70, top + face, -100, top + 122, 100, top + 122);
		g.fillStyle(IRON, 1);
		g.fillRoundedRect(-116, top + 120, 232, 32, 7);
		g.fillTriangle(-64, top + face, 64, top + face, 92, top + 122); g.fillTriangle(-64, top + face, -92, top + 122, 92, top + 122);
		// cara de arriba con cuerno a la izquierda
		g.fillStyle(IRON_DARK, 1);
		g.fillRoundedRect(-172, top - 4, 344, face + 8, 12);
		g.fillTriangle(-172, top - 4, -172, top + face + 4, -215, top + 6);
		g.fillStyle(IRON, 1);
		g.fillRoundedRect(-168, top, 336, face, 10);
		g.fillTriangle(-168, top, -168, top + face - 14, -208, top + 8);
		g.fillStyle(IRON_HI, 1); g.fillRoundedRect(-160, top + 4, 320, 10, 5);
		// moldes con metal fundido
		for (const sx of SOCK_X) {
			g.fillStyle(IRON_DARK, 1); g.fillCircle(sx, SOCK_Y, SOCK_R + 7);
			g.fillStyle(0x7a2a08, 1); g.fillCircle(sx, SOCK_Y, SOCK_R + 2);
			g.fillStyle(MOLTEN, 1); g.fillCircle(sx, SOCK_Y, SOCK_R - 2);
			g.fillStyle(MOLTEN_HOT, 1); g.fillCircle(sx - 8, SOCK_Y - 8, SOCK_R - 20);
		}
		// remaches
		g.fillStyle(IRON_HI, 1);
		for (const rx of [-100, 100]) g.fillCircle(rx, top + 138, 5);
		this.box.add(g);
		// gemas burbujeando en los moldes
		SOCK_X.forEach((sx, i) => {
			const glow = s.add.circle(sx, SOCK_Y, SOCK_R - 4, 0xffffff, 0).setBlendMode(Phaser.BlendModes.ADD);
			const gem = s.add.image(sx, SOCK_Y, texOf(0)).setScale(GEM_SC).setAlpha(0.85);
			this.box.add([glow, gem]);
			this.socks.push({ gem, glow, live: false, final: 0, acc: 0, ph: i * 2.1 });
		});
		this.rings = s.add.graphics();
		this.box.add(this.rings);
		// martillo: el eje está en la punta del mango (derecha); la cabeza a HAMMER_L a la izquierda
		const hg = s.add.graphics();
		hg.fillStyle(0x6b4423, 1); hg.fillRoundedRect(-HAMMER_L + 20, -8, HAMMER_L - 4, 16, 7);   // mango de madera
		hg.fillStyle(0x8a5a2e, 1); hg.fillRect(-HAMMER_L + 20, -8, HAMMER_L - 10, 5);
		hg.fillStyle(0x2a1a0e, 1); hg.fillRoundedRect(-14, -10, 18, 20, 5);                    // empuñadura
		hg.fillStyle(IRON_DARK, 1); hg.fillRoundedRect(-HAMMER_L - 30, -44, 60, 88, 8);         // cabeza
		hg.fillStyle(IRON_HI, 1); hg.fillRoundedRect(-HAMMER_L - 26, -40, 52, 80, 6);
		hg.fillStyle(0xc4c6d0, 1); hg.fillRoundedRect(-HAMMER_L - 26, -40, 14, 80, 5);
		hg.fillStyle(0x9a9daa, 1); hg.fillRect(-HAMMER_L - 26, 30, 52, 10);                      // cara de golpe (abajo)
		this.hammer = s.add.container(SOCK_X[1] + HAMMER_L, this.hammerY(), [hg]).setAngle(HAMMER_REST);
		this.box.add(this.hammer);
		// brasas que suben y chispas del golpe (fuera del contenedor, en coordenadas de pantalla)
		this.embers = s.add.particles(0, 0, "px", {
			x: { min: x - 150, max: x + 150 }, y: y + SOCK_Y, speedY: { min: -120, max: -50 }, speedX: { min: -20, max: 20 },
			lifespan: { min: 600, max: 1100 }, scale: { start: 1.6, end: 0 }, tint: [MOLTEN, MOLTEN_HOT, 0xff5030],
			blendMode: Phaser.BlendModes.ADD, frequency: 60
		}).setDepth(depth + 0.05);
		this.sparks = s.add.particles(0, 0, "px", {
			speed: { min: 160, max: 460 }, angle: { min: 190, max: 350 }, gravityY: 900, lifespan: { min: 300, max: 650 },
			scale: { start: 1.6, end: 0 }, tint: [0xffffff, MOLTEN_HOT, MOLTEN], blendMode: Phaser.BlendModes.ADD, emitting: false
		}).setDepth(depth + 0.2);
	}

	/** Altura del eje del martillo para que la cara de golpe caiga justo sobre la gema. */
	private hammerY() { return SOCK_Y - 72; }

	popIn() {
		this.box.setScale(0.2).setAlpha(0);
		this.scene.tweens.add({ targets: this.box, scale: 1, alpha: 1, duration: 320, ease: "Back.easeOut" });
	}

	/** Las gemas de `pool` burbujean en los moldes; el martillo golpea cada uno y deja `result`. Luego `onStop`. */
	spin(pool: number[], result: number[], onStop: () => void, delay = 380) {
		this.pool = pool.length ? pool : [0];
		this.hideButtons();
		this.rings.clear();
		this.embers.start();
		this.scene.time.delayedCall(delay, () => {
			if (!this.alive) return;
			this.socks.forEach((k, i) => {
				k.live = true; k.final = result[i];
				k.gem.setAlpha(0.85).setScale(GEM_SC);
				this.scene.time.delayedCall(STOP_FIRST + i * STOP_GAP, () => this.strike(i, i === 2 ? onStop : undefined));
			});
		});
	}

	/** El martillo va al molde `i`, toma impulso y golpea: la gema queda fija. */
	private strike(i: number, done?: () => void) {
		if (!this.alive) return;
		const s = this.scene, h = this.hammer, k = this.socks[i];
		s.tweens.killTweensOf(h);
		s.tweens.add({ targets: h, x: SOCK_X[i] + HAMMER_L, angle: HAMMER_UP, duration: 170, ease: "Sine.easeOut", onComplete: () => {
			sfx.play("slotPull");
			s.tweens.add({ targets: h, angle: 0, duration: 90, ease: "Quad.easeIn", onComplete: () => {
				if (!this.alive) return;
				k.live = false;
				k.gem.setTexture(this.texOf(k.final)).setAlpha(1).setScale(GEM_SC * 0.7);
				s.tweens.add({ targets: k.gem, scale: GEM_SC, duration: 220, ease: "Back.easeOut" });
				k.glow.setFillStyle(0xffffff, 0.7);
				s.tweens.add({ targets: k.glow, fillAlpha: 0, duration: 260 });
				sfx.play("slotStop");
				const p = this.winPos(i);
				this.sparks.explode(22, p.x, p.y - 20);
				s.tweens.add({ targets: this.box, y: this.box.y + 5, duration: 50, yoyo: true });
				s.tweens.add({ targets: h, angle: HAMMER_REST, duration: 220, ease: "Quad.easeOut", delay: 60 });
				if (done) s.time.delayedCall(360, done);
			} });
		} });
	}

	update(delta: number) {
		if (!this.alive) return;
		let any = false;
		for (const k of this.socks) {
			if (!k.live) continue;
			any = true;
			k.acc += delta;
			if (k.acc >= FLICKER_MS) {
				k.acc = 0;
				k.gem.setTexture(this.texOf(Phaser.Utils.Array.GetRandom(this.pool)));
			}
			const t = this.scene.time.now / 120 + k.ph;
			k.gem.setScale(GEM_SC * (0.9 + 0.08 * Math.sin(t)), GEM_SC * (0.9 + 0.08 * Math.cos(t)));
		}
		if (any) { this.bubbleAcc += delta; if (this.bubbleAcc > 140) { this.bubbleAcc = 0; sfx.play("slotTick"); } }
	}

	/** Moldes con la gema del premio: anillo del color del premio. Gran premio: onda y lluvia de chispas. */
	celebrate(kind: "jackpot" | "win" | "miss", wins: number[], color: number) {
		const s = this.scene;
		this.rings.clear();
		for (const i of wins) {
			this.rings.lineStyle(8, color, 1); this.rings.strokeCircle(SOCK_X[i], SOCK_Y, SOCK_R + 6);
			s.tweens.add({ targets: this.socks[i].gem, scale: GEM_SC * 1.3, duration: 150, yoyo: true, repeat: 2 });
		}
		if (wins.length) s.tweens.add({ targets: this.rings, alpha: { from: 1, to: 0.35 }, duration: 170, yoyo: true, repeat: 5 });
		if (kind === "jackpot") {
			this.halo.setFillStyle(color, 0.45);
			const wave = s.add.circle(this.box.x, this.box.y + SOCK_Y, 40, color, 0).setStrokeStyle(10, color, 0.9).setDepth(this.box.depth + 0.3);
			s.tweens.add({ targets: wave, scale: 6, alpha: 0, duration: 600, ease: "Cubic.easeOut", onComplete: () => wave.destroy() });
			this.sparks.explode(60, this.box.x, this.box.y + SOCK_Y - 20);
			s.tweens.add({ targets: this.box, scale: 1.08, duration: 120, yoyo: true, repeat: 2 });
		} else if (kind === "win") {
			s.tweens.add({ targets: this.box, scale: 1.05, duration: 120, yoyo: true });
		} else {
			// sin premio: las gemas se apagan y se vuelven chispas (DigTest las convierte en monedas)
			this.embers.stop();
			for (const k of this.socks) s.tweens.add({ targets: k.gem, alpha: 0.25, scale: GEM_SC * 0.7, duration: 300 });
			this.sparks.explode(30, this.box.x, this.box.y + SOCK_Y);
		}
	}

	/** Posición en pantalla del molde i. */
	winPos(i: number) { return { x: this.box.x + SOCK_X[i] * this.box.scaleX, y: this.box.y + SOCK_Y * this.box.scaleY }; }

	/**
	 * Botones de abajo (Poki): violeta con claqueta = ver anuncio y forjar otra vez; verde con flecha = seguir.
	 * El verde es más grande que el del anuncio. Si no toca nada en `ms`, sigue solo.
	 */
	showAdButton(ms: number, onAd: () => void, onContinue: () => void) {
		const s = this.scene, BW = 150, BH = 90, y = this.box.y + SLOT_H / 2 + 40, d = this.box.depth + 0.1;
		// --- anuncio (violeta, nunca verde)
		const g = s.add.graphics();
		g.fillStyle(0x5a3aa8, 1); g.fillRoundedRect(-BW / 2, -BH / 2, BW, BH, 22);
		g.fillStyle(0x8a64e0, 1); g.fillRoundedRect(-BW / 2, -BH / 2, BW, BH - 12, 22);
		g.lineStyle(4, 0x2a1660, 1); g.strokeRoundedRect(-BW / 2, -BH / 2, BW, BH, 22);
		g.lineStyle(3, 0xd8c8ff, 0.7); g.strokeRoundedRect(-BW / 2 + 5, -BH / 2 + 5, BW - 10, BH - 22, 17);
		const ic = s.add.graphics();
		ic.fillStyle(0x1a0f33, 1); ic.fillRoundedRect(-56, -16, 52, 30, 4);                  // claqueta de cine
		ic.fillStyle(0xffffff, 1); ic.fillRoundedRect(-53, -13, 46, 24, 3);
		ic.fillStyle(0x1a0f33, 1); ic.fillTriangle(-37, -8, -37, 7, -24, 0);
		ic.save(); ic.translateCanvas(-56, -18); ic.rotateCanvas(-0.32);
		ic.fillStyle(0x1a0f33, 1); ic.fillRect(0, -10, 54, 10);
		ic.fillStyle(0xffffff, 1);
		for (let k = 0; k < 4; k++) ic.fillTriangle(5 + k * 13, -10, 12 + k * 13, -10, 7 + k * 13, 0);
		ic.restore();
		// martillito: otra vez a la forja
		ic.save(); ic.translateCanvas(32, -2); ic.rotateCanvas(-0.6);
		ic.fillStyle(0x8a5a2e, 1); ic.fillRect(-3, -4, 6, 30);
		ic.fillStyle(0xffe066, 1); ic.fillRoundedRect(-16, -16, 32, 16, 4);
		ic.restore();
		const timer = s.add.graphics();
		const ad = s.add.container(this.box.x - 88, y, [g, ic, timer]).setSize(BW, BH).setDepth(d);
		// --- seguir (verde, más grande)
		const GW = 166, GH = 98;
		const gg = s.add.graphics();
		gg.fillStyle(0x2f8a24, 1); gg.fillRoundedRect(-GW / 2, -GH / 2, GW, GH, 24);
		gg.fillStyle(0x5cc93f, 1); gg.fillRoundedRect(-GW / 2, -GH / 2, GW, GH - 12, 24);
		gg.lineStyle(4, 0x163a0e, 1); gg.strokeRoundedRect(-GW / 2, -GH / 2, GW, GH, 24);
		gg.lineStyle(3, 0xd6ffc4, 0.7); gg.strokeRoundedRect(-GW / 2 + 5, -GH / 2 + 5, GW - 10, GH - 22, 19);
		gg.fillStyle(0xffffff, 1);                                                             // flecha "seguir"
		gg.fillRect(-30, -16, 34, 20); gg.fillTriangle(4, -30, 4, 18, 34, -6);
		const go = s.add.container(this.box.x + 92, y, [gg]).setSize(GW, GH).setDepth(d);
		this.btns = [ad, go];
		for (const b of this.btns) {
			b.setInteractive({ useHandCursor: true }).setScale(0.3);
			s.tweens.add({ targets: b, scale: 1, duration: 260, ease: "Back.easeOut" });
		}
		const left = { k: 1 };
		const tw = s.tweens.add({
			targets: left, k: 0, duration: ms, ease: "Linear",
			onUpdate: () => {
				timer.clear();
				timer.fillStyle(0x2a1660, 0.85); timer.fillRoundedRect(-BW / 2 + 12, BH / 2 - 10, BW - 24, 6, 3);
				timer.fillStyle(0xffe066, 1); timer.fillRoundedRect(-BW / 2 + 12, BH / 2 - 10, (BW - 24) * left.k, 6, 3);
			},
			onComplete: () => { if (this.btns[0] === ad) { this.hideButtons(); onContinue(); } },
		});
		ad.once("pointerdown", () => { tw.stop(); this.hideButtons(); onAd(); });
		go.once("pointerdown", () => { tw.stop(); sfx.play("click"); this.hideButtons(); onContinue(); });
	}

	hideButtons() {
		const bs = this.btns;
		this.btns = [];
		for (const b of bs) {
			b.disableInteractive();
			this.scene.tweens.killTweensOf(b);
			this.scene.tweens.add({ targets: b, scale: 0, duration: 160, onComplete: () => b.destroy() });
		}
	}

	close(done?: () => void) {
		this.hideButtons();
		this.embers.stop();
		this.scene.tweens.add({
			targets: this.box, scale: 0.2, alpha: 0, y: this.box.y - 60, duration: 260, ease: "Back.easeIn",
			onComplete: () => { this.destroy(); done?.(); },
		});
	}

	destroy() {
		this.alive = false;
		this.embers.destroy();
		const sp = this.sparks;
		this.scene.time.delayedCall(800, () => sp.destroy());
		this.box.destroy();
	}
}
