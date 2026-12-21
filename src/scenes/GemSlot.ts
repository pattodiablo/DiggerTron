import Phaser from "phaser";
import { sfx } from "./Sfx";

/**
 * Tragamonedas de gemas (Pat, 19 dic): la máquina que sale con una cadena de fusiones larga.
 * Solo la parte visual: gabinete dibujado, 3 rodillos con gemas, palanca, luces, festejo y el botón
 * "girar otra vez con anuncio". DigTest decide el resultado y transforma el tablero.
 * Sin textos: todo se entiende con las gemas, las luces y los sonidos.
 */

export const SLOT_W = 400, SLOT_H = 236;      // tamaño del gabinete
const WIN_W = 104, WIN_H = 104, WIN_GAP = 14; // ventanas de los rodillos
const WIN_Y = -6;                             // centro vertical de las ventanas (relativo al gabinete)
const STEP = 86;                              // distancia entre gemas de un mismo rodillo
const GEM_SC = 1.2;                           // escala de las gemas en los rodillos
const SPIN_PX_S = 1500;                       // velocidad de giro (px/s)
const STOP_FIRST = 950, STOP_GAP = 420;       // cuándo para cada rodillo (ms)
const BODY = 0xa3142f, BODY_DARK = 0x5e0a1a, BODY_HI = 0xd23a52;
const TRIM = 0xf2c94c, TRIM_DARK = 0x8a6416;
const LIGHT_ON = [0xfff2a0, 0xffffff, 0xff6b9d, 0x6fe3ff];

type Reel = { imgs: Phaser.GameObjects.Image[]; off: number; spinning: boolean; final: number; cx: number };

export class GemSlot {
	readonly box: Phaser.GameObjects.Container;
	private reels: Reel[] = [];
	private lights: Phaser.GameObjects.Arc[] = [];
	private glows: Phaser.GameObjects.Graphics;
	private leverStick: Phaser.GameObjects.Graphics;
	private leverBall: Phaser.GameObjects.Arc;
	private pool: number[] = [];
	private lightT = 0;
	private lightMode: "idle" | "spin" | "win" | "jackpot" | "miss" = "idle";
	private tickAcc = 0;
	private adBtn?: Phaser.GameObjects.Container;
	private adRing?: Phaser.GameObjects.Graphics;
	private alive = true;

	constructor(private scene: Phaser.Scene, x: number, y: number, depth: number, private texOf: (gem: number) => string) {
		const s = scene;
		this.box = s.add.container(x, y).setDepth(depth);
		// sombra + fondo de las ventanas (detrás de los rodillos)
		const back = s.add.graphics();
		back.fillStyle(0x000000, 0.35); back.fillRoundedRect(-SLOT_W / 2 + 6, -SLOT_H / 2 + 10, SLOT_W, SLOT_H, 26);
		for (let k = 0; k < 3; k++) {
			const cx = this.winX(k);
			back.fillStyle(0xf4eee0, 1); back.fillRect(cx - WIN_W / 2, WIN_Y - WIN_H / 2, WIN_W, WIN_H);
			back.fillStyle(0xd9cfb8, 1); back.fillRect(cx - WIN_W / 2, WIN_Y - WIN_H / 2, WIN_W, 16);
			back.fillRect(cx - WIN_W / 2, WIN_Y + WIN_H / 2 - 16, WIN_W, 16);
		}
		this.box.add(back);
		// rodillos: 3 gemas por rodillo que bajan y se reciclan
		for (let k = 0; k < 3; k++) {
			const cx = this.winX(k);
			const imgs = [0, 1, 2].map(() => s.add.image(cx, WIN_Y, texOf(0)).setScale(GEM_SC));
			this.box.add(imgs);
			this.reels.push({ imgs, off: 0, spinning: false, final: 0, cx });
		}
		this.glows = s.add.graphics();
		this.box.add(this.glows);
		// frente del gabinete: tapa todo lo que sale de las ventanas
		const front = s.add.graphics();
		const L = -SLOT_W / 2, T = -SLOT_H / 2, R = SLOT_W / 2, B = SLOT_H / 2;
		const wt = WIN_Y - WIN_H / 2, wb = WIN_Y + WIN_H / 2;
		const drawBody = (col: number, inset: number) => {
			front.fillStyle(col, 1);
			front.fillRoundedRect(L + inset, T + inset, SLOT_W - inset * 2, wt - T - inset, { tl: 22, tr: 22, bl: 0, br: 0 });
			front.fillRoundedRect(L + inset, wb, SLOT_W - inset * 2, B - wb - inset, { tl: 0, tr: 0, bl: 22, br: 22 });
			front.fillRect(L + inset, wt, this.winX(0) - WIN_W / 2 - L - inset, WIN_H);
			front.fillRect(this.winX(2) + WIN_W / 2, wt, R - inset - this.winX(2) - WIN_W / 2, WIN_H);
			for (let k = 0; k < 2; k++) front.fillRect(this.winX(k) + WIN_W / 2, wt, WIN_GAP, WIN_H);
		};
		drawBody(BODY_DARK, 0);
		drawBody(BODY, 6);
		front.lineStyle(10, TRIM_DARK, 1); front.strokeRoundedRect(L, T, SLOT_W, SLOT_H, 24);
		front.lineStyle(5, TRIM, 1); front.strokeRoundedRect(L, T, SLOT_W, SLOT_H, 24);
		front.fillStyle(BODY_HI, 1); front.fillRoundedRect(L + 18, T + 14, SLOT_W - 36, 10, 5);
		// marquesina: franja dorada con tres gemas pintadas (diamante, estrella, diamante)
		front.fillStyle(TRIM_DARK, 1); front.fillRoundedRect(-120, T + 30, 240, 34, 10);
		front.fillStyle(TRIM, 1); front.fillRoundedRect(-117, T + 33, 234, 28, 8);
		const diamond = (dx: number, dy: number, r: number, c: number) => {
			front.fillStyle(c, 1); front.fillTriangle(dx - r, dy, dx, dy - r, dx + r, dy); front.fillTriangle(dx - r, dy, dx, dy + r, dx + r, dy);
		};
		for (const [dx, c] of [[-70, 0xff4f7a], [0, 0x4fc3ff], [70, 0x6fd16f]] as [number, number][]) { diamond(dx, T + 47, 12, BODY_DARK); diamond(dx, T + 46, 9, c); }
		// marcos dorados de las ventanas
		for (let k = 0; k < 3; k++) {
			const cx = this.winX(k);
			front.lineStyle(6, TRIM_DARK, 1); front.strokeRect(cx - WIN_W / 2 - 3, wt - 3, WIN_W + 6, WIN_H + 6);
			front.lineStyle(3, TRIM, 1); front.strokeRect(cx - WIN_W / 2 - 3, wt - 3, WIN_W + 6, WIN_H + 6);
		}
		// flechas de la línea de premio
		front.fillStyle(TRIM, 1);
		front.fillTriangle(L + 12, WIN_Y - 12, L + 12, WIN_Y + 12, L + 28, WIN_Y);
		front.fillTriangle(R - 12, WIN_Y - 12, R - 12, WIN_Y + 12, R - 28, WIN_Y);
		// bandeja de abajo
		front.fillStyle(BODY_DARK, 1); front.fillRoundedRect(-90, B - 52, 180, 30, 10);
		front.fillStyle(0x1a0a0e, 1); front.fillRoundedRect(-80, B - 46, 160, 16, 6);
		this.box.add(front);
		// vidrio: brillo diagonal sobre cada ventana
		const glass = s.add.graphics();
		for (let k = 0; k < 3; k++) {
			const cx = this.winX(k);
			glass.fillStyle(0xffffff, 0.18); glass.fillRect(cx - WIN_W / 2, wt, WIN_W, 10);
			glass.fillStyle(0x000000, 0.14); glass.fillRect(cx - WIN_W / 2, wb - 10, WIN_W, 10);
		}
		this.box.add(glass);
		// luces alrededor
		const lp: [number, number][] = [];
		for (let k = 0; k < 9; k++) lp.push([L + 30 + k * (SLOT_W - 60) / 8, T + 10]);
		for (let k = 0; k < 9; k++) lp.push([L + 30 + k * (SLOT_W - 60) / 8, B - 10]);
		for (const [lx, ly] of lp) {
			const c = s.add.circle(lx, ly, 6, 0x6a4a10);
			c.setStrokeStyle(2, TRIM_DARK);
			this.lights.push(c); this.box.add(c);
		}
		// palanca a la derecha
		const base = s.add.graphics();
		base.fillStyle(TRIM_DARK, 1); base.fillRoundedRect(R - 2, WIN_Y + 4, 26, 44, 8);
		base.fillStyle(TRIM, 1); base.fillRoundedRect(R, WIN_Y + 7, 20, 38, 6);
		this.leverStick = s.add.graphics();
		this.leverStick.fillStyle(0xc4c6d0, 1); this.leverStick.fillRoundedRect(-4, -92, 8, 92, 4);
		this.leverStick.fillStyle(0x6b6e7a, 1); this.leverStick.fillRect(2, -92, 2, 92);
		this.leverStick.setPosition(R + 10, WIN_Y + 22);
		this.leverBall = s.add.circle(R + 10, WIN_Y + 22 - 96, 15, 0xff3050).setStrokeStyle(3, 0x6b0a18);
		this.box.add([base, this.leverStick, this.leverBall]);
	}

	private winX(k: number) { return (k - 1) * (WIN_W + WIN_GAP) - 10; }

	/** Entra con un salto desde chico. */
	popIn() {
		this.box.setScale(0.2).setAlpha(0);
		this.scene.tweens.add({ targets: this.box, scale: 1, alpha: 1, duration: 320, ease: "Back.easeOut" });
	}

	/** Gira: los rodillos muestran gemas de `pool` y paran en `result` (3 tipos de gema). Llama a `onStop` al terminar. */
	spin(pool: number[], result: number[], onStop: () => void, delay = 380) {
		this.pool = pool.length ? pool : [0];
		this.hideAdButton();
		this.glows.clear();
		this.lightMode = "spin";
		// la palanca baja sola
		this.scene.tweens.add({ targets: this.leverStick, scaleY: -0.25, duration: 170, yoyo: true, ease: "Quad.easeIn", delay: delay - 200 });
		this.scene.tweens.add({ targets: this.leverBall, y: WIN_Y + 22 + 30, duration: 170, yoyo: true, ease: "Quad.easeIn", delay: delay - 200 });
		this.scene.time.delayedCall(Math.max(0, delay - 200), () => sfx.play("slotPull"));
		this.scene.time.delayedCall(delay, () => {
			if (!this.alive) return;
			this.reels.forEach((r, k) => {
				r.spinning = true; r.final = result[k];
				r.imgs.forEach(im => im.setTexture(this.texOf(Phaser.Utils.Array.GetRandom(this.pool))));
				this.scene.time.delayedCall(STOP_FIRST + k * STOP_GAP, () => this.stopReel(k, k === 2 ? onStop : undefined));
			});
		});
	}

	private stopReel(k: number, done?: () => void) {
		if (!this.alive) return;
		const r = this.reels[k];
		r.spinning = false;
		// la gema final entra desde arriba con un rebote; las vecinas quedan asomadas
		const [a, b, c] = r.imgs;
		b.setTexture(this.texOf(r.final)).setY(WIN_Y - STEP * 0.8).setScale(GEM_SC).setVisible(true);
		c.setTexture(this.texOf(Phaser.Utils.Array.GetRandom(this.pool))).setY(WIN_Y + STEP * 0.2).setScale(GEM_SC).setVisible(true);
		a.setVisible(false);
		this.scene.tweens.add({ targets: [b, c], y: `+=${STEP * 0.8}`, duration: 260, ease: "Back.easeOut" });
		sfx.play("slotStop");
		this.scene.tweens.add({ targets: this.box, y: this.box.y + 4, duration: 60, yoyo: true });
		if (done) this.scene.time.delayedCall(320, done);
	}

	/** Cada frame. */
	update(delta: number) {
		if (!this.alive) return;
		let any = false;
		for (const r of this.reels) {
			if (!r.spinning) continue;
			any = true;
			r.off += SPIN_PX_S * delta / 1000;
			r.imgs.forEach((im, i) => {
				const y = ((i * STEP + r.off) % (STEP * 3)) - STEP * 1.5;
				const prev = im.y - WIN_Y;
				if (y < prev - STEP) im.setTexture(this.texOf(Phaser.Utils.Array.GetRandom(this.pool)));   // dio la vuelta
				// fuera de la ventana la tapa el frente del gabinete; más allá se esconde (no asoma por arriba ni abajo)
				im.setY(WIN_Y + y).setScale(GEM_SC, GEM_SC * 1.12).setVisible(Math.abs(y) < STEP);
			});
		}
		if (any) { this.tickAcc += delta; if (this.tickAcc > 70) { this.tickAcc = 0; sfx.play("slotTick"); } }
		// luces
		this.lightT += delta;
		const n = this.lights.length;
		this.lights.forEach((l, i) => {
			let on = false, col = LIGHT_ON[0];
			const t = this.lightT;
			if (this.lightMode === "idle") on = (i + Math.floor(t / 300)) % 3 === 0;
			else if (this.lightMode === "spin") on = (i + Math.floor(t / 70)) % 4 === 0;
			else if (this.lightMode === "win") { on = Math.floor(t / 130) % 2 === (i % 2); col = LIGHT_ON[1]; }
			else if (this.lightMode === "jackpot") { on = Math.floor(t / 80) % 2 === (i % 2); col = LIGHT_ON[(i + Math.floor(t / 160)) % LIGHT_ON.length]; }
			else on = false;
			l.setFillStyle(on ? col : 0x6a4a10);
			void n;
		});
	}

	/** Resalta las ventanas ganadoras (índices) con el color del premio. */
	celebrate(kind: "jackpot" | "win" | "miss", wins: number[], color: number) {
		this.lightMode = kind;
		this.glows.clear();
		const wt = WIN_Y - WIN_H / 2;
		for (const k of wins) {
			const cx = this.winX(k);
			this.glows.lineStyle(8, color, 0.95); this.glows.strokeRect(cx - WIN_W / 2 + 4, wt + 4, WIN_W - 8, WIN_H - 8);
			this.glows.fillStyle(color, 0.18); this.glows.fillRect(cx - WIN_W / 2, wt, WIN_W, WIN_H);
		}
		if (wins.length) this.scene.tweens.add({ targets: this.glows, alpha: { from: 1, to: 0.35 }, duration: 180, yoyo: true, repeat: 5 });
		for (const k of wins) this.scene.tweens.add({ targets: this.reels[k].imgs[1], scale: GEM_SC * 1.25, duration: 150, yoyo: true, repeat: 2 });
		if (kind === "miss") this.scene.tweens.add({ targets: this.box, x: this.box.x + 6, duration: 50, yoyo: true, repeat: 3 });
		else this.scene.tweens.add({ targets: this.box, scale: 1.08, duration: 120, yoyo: true, repeat: kind === "jackpot" ? 2 : 0 });
	}

	/** Posición (en pantalla) de la ventana k, para que vuelen cosas desde ahí. */
	winPos(k: number) { return { x: this.box.x + this.winX(k) * this.box.scaleX, y: this.box.y + WIN_Y * this.box.scaleY }; }

	/**
	 * Botón violeta "girar otra vez" (anuncio con recompensa) debajo del gabinete; se vacía en `ms`.
	 * Estilo Poki: violeta (nunca verde) y con claqueta de cine.
	 */
	showAdButton(ms: number, onPress: () => void, onTimeout: () => void) {
		const s = this.scene, BW = 150, BH = 86;
		const g = s.add.graphics();
		g.fillStyle(0x5a3aa8, 1); g.fillRoundedRect(-BW / 2, -BH / 2, BW, BH, 22);
		g.fillStyle(0x8a64e0, 1); g.fillRoundedRect(-BW / 2, -BH / 2, BW, BH - 12, 22);
		g.lineStyle(4, 0x2a1660, 1); g.strokeRoundedRect(-BW / 2, -BH / 2, BW, BH, 22);
		g.lineStyle(3, 0xd8c8ff, 0.7); g.strokeRoundedRect(-BW / 2 + 5, -BH / 2 + 5, BW - 10, BH - 22, 17);
		const ic = s.add.graphics();
		// claqueta de cine
		ic.fillStyle(0x1a0f33, 1); ic.fillRoundedRect(-56, -16, 52, 30, 4);
		ic.fillStyle(0xffffff, 1); ic.fillRoundedRect(-53, -13, 46, 24, 3);
		ic.fillStyle(0x1a0f33, 1); ic.fillTriangle(-37, -8, -37, 7, -24, 0);
		ic.save(); ic.translateCanvas(-56, -18); ic.rotateCanvas(-0.32);
		ic.fillStyle(0x1a0f33, 1); ic.fillRect(0, -10, 54, 10);
		ic.fillStyle(0xffffff, 1);
		for (let k = 0; k < 4; k++) ic.fillTriangle(5 + k * 13, -10, 12 + k * 13, -10, 7 + k * 13, 0);
		ic.restore();
		// flecha circular (girar otra vez)
		ic.lineStyle(7, 0xffe066, 1); ic.beginPath(); ic.arc(30, -2, 20, -Math.PI * 0.85, Math.PI * 0.6); ic.strokePath();
		const ax = 30 + 20 * Math.cos(Math.PI * 0.6), ay = -2 + 20 * Math.sin(Math.PI * 0.6);
		ic.fillStyle(0xffe066, 1); ic.fillTriangle(ax - 12, ay - 4, ax + 8, ay - 10, ax + 2, ay + 10);
		this.adRing = s.add.graphics();
		// fuera del gabinete (contenedor propio en la escena): la entrada no llega bien a contenedores anidados
		const box = s.add.container(this.box.x, this.box.y + SLOT_H / 2 + 56, [g, ic, this.adRing]).setSize(BW, BH).setDepth(this.box.depth + 0.1);
		box.setInteractive({ useHandCursor: true });
		this.adBtn = box;
		box.setScale(0.3);
		s.tweens.add({ targets: box, scale: 1, duration: 260, ease: "Back.easeOut",
			onComplete: () => s.tweens.add({ targets: box, scale: 1.06, duration: 420, yoyo: true, repeat: -1, ease: "Sine.easeInOut" }) });
		const left = { k: 1 };
		const tw = s.tweens.add({
			targets: left, k: 0, duration: ms, ease: "Linear",
			onUpdate: () => {
				const r = this.adRing; if (!r) return;
				r.clear();
				r.fillStyle(0x2a1660, 0.85); r.fillRoundedRect(-BW / 2 + 12, BH / 2 - 10, BW - 24, 6, 3);
				r.fillStyle(0xffe066, 1); r.fillRoundedRect(-BW / 2 + 12, BH / 2 - 10, (BW - 24) * left.k, 6, 3);
			},
			onComplete: () => { if (this.adBtn === box) { this.hideAdButton(); onTimeout(); } },
		});
		box.once("pointerdown", () => { tw.stop(); this.hideAdButton(); onPress(); });
	}

	hideAdButton() {
		const b = this.adBtn;
		this.adBtn = undefined; this.adRing = undefined;
		if (!b) return;
		b.disableInteractive();
		this.scene.tweens.killTweensOf(b);
		this.scene.tweens.add({ targets: b, scale: 0, duration: 160, onComplete: () => b.destroy() });
	}

	/** Se va: se achica y sube. */
	close(done?: () => void) {
		this.hideAdButton();
		this.scene.tweens.add({
			targets: this.box, scale: 0.2, alpha: 0, y: this.box.y - 60, duration: 260, ease: "Back.easeIn",
			onComplete: () => { this.destroy(); done?.(); },
		});
	}

	destroy() {
		this.alive = false;
		this.box.destroy();
	}
}
