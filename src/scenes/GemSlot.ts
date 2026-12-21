import Phaser from "phaser";
import { sfx } from "./Sfx";

/**
 * Slot de gemas (Pat): el premio al azar de la cadena larga de fusiones.
 * 19 dic: tragamonedas; 21 dic: forja (a Pat no le gustó); 21 dic (Pat): vuelve el slot, pero como parte de la
 * maquinaria interna del vehículo: panel naranja de metal con marco gris y remaches, 3 tubos de vidrio verticales
 * donde corren las gemas, tuberías y un manómetro. Sin palanca, sin luces de casino y sin textos.
 * Solo la parte visual; DigTest decide el resultado y transforma el tablero.
 */

export const SLOT_W = 420, SLOT_H = 250;      // tamaño del panel
const TUBE_W = 84, TUBE_H = 150, TUBE_GAP = 26;
const TUBE_Y = -4;                            // centro vertical de los tubos (relativo al panel)
const TUBE_X = [-(TUBE_W + TUBE_GAP), 0, TUBE_W + TUBE_GAP];
const STEP = 68;                              // distancia entre gemas de un mismo tubo
const GEM_SC = 1.05;
const SHOW_Y = TUBE_H / 2 - 18;               // más allá de esto la gema queda bajo las tapas de bronce
const SPIN_PX_S = 1300;                       // velocidad de giro (px/s)
const STOP_FIRST = 950, STOP_GAP = 420;       // cuándo para cada tubo (ms)
// paleta: naranja del vehículo + metal gris del HUD
const ORANGE = 0xf0a024, ORANGE_HI = 0xffc24a, ORANGE_DARK = 0xb36a10, ORANGE_SH = 0x7a4608;
const STEEL = 0x8e969f, STEEL_DARK = 0x3a3f48, STEEL_HI = 0xc4c9d0, WELL = 0x12161c;
const BRASS = 0xc98a2e, BRASS_HI = 0xf2c94c, BRASS_DARK = 0x6b4a14;

type Reel = { imgs: Phaser.GameObjects.Image[]; off: number; spinning: boolean; final: number; cx: number };

export class GemSlot {
	readonly box: Phaser.GameObjects.Container;
	private reels: Reel[] = [];
	private glows: Phaser.GameObjects.Graphics;
	private needle: Phaser.GameObjects.Graphics;
	private button: Phaser.GameObjects.Container;
	private pool: number[] = [];
	private tickAcc = 0;
	private needleK = 0;
	private btns: Phaser.GameObjects.Container[] = [];
	private alive = true;

	constructor(private scene: Phaser.Scene, x: number, y: number, depth: number, private texOf: (gem: number) => string) {
		const s = scene;
		this.box = s.add.container(x, y).setDepth(depth);
		const L = -SLOT_W / 2, T = -SLOT_H / 2, R = SLOT_W / 2, B = SLOT_H / 2;
		const tt = TUBE_Y - TUBE_H / 2, tb = TUBE_Y + TUBE_H / 2;
		const winL = TUBE_X[0] - TUBE_W / 2 - 16, winR = TUBE_X[2] + TUBE_W / 2 + 16;

		// ---------- atrás: tuberías que entran y salen, y el hueco oscuro de la ventana
		const back = s.add.graphics();
		back.fillStyle(0x000000, 0.35); back.fillRoundedRect(L + 8, T + 12, SLOT_W, SLOT_H, 20);
		for (const tx of TUBE_X) {   // tubos de vidrio que siguen arriba y abajo del panel
			back.fillStyle(0x9fd8ff, 0.25); back.fillRect(tx - 18, T - 34, 36, 40); back.fillRect(tx - 18, B - 6, 36, 40);
			back.lineStyle(3, STEEL_HI, 0.6); back.strokeRect(tx - 18, T - 34, 36, 40); back.strokeRect(tx - 18, B - 6, 36, 40);
		}
		// caños grises a los costados
		back.fillStyle(STEEL_DARK, 1); back.fillRect(L - 34, TUBE_Y - 16, 40, 32); back.fillRect(R - 6, TUBE_Y - 16, 40, 32);
		back.fillStyle(STEEL, 1); back.fillRect(L - 34, TUBE_Y - 12, 40, 24); back.fillRect(R - 6, TUBE_Y - 12, 40, 24);
		back.fillStyle(ORANGE_DARK, 1); back.fillRoundedRect(L - 46, TUBE_Y - 30, 22, 60, 6); back.fillRoundedRect(R + 24, TUBE_Y - 30, 22, 60, 6);
		back.fillStyle(ORANGE, 1); back.fillRoundedRect(L - 44, TUBE_Y - 26, 16, 52, 5); back.fillRoundedRect(R + 28, TUBE_Y - 26, 16, 52, 5);
		back.fillStyle(WELL, 1); back.fillRect(winL, tt - 8, winR - winL, TUBE_H + 16);
		// interior de los tubos (vidrio sobre fondo oscuro)
		for (const tx of TUBE_X) {
			back.fillStyle(0x1d3442, 1); back.fillRect(tx - TUBE_W / 2, tt, TUBE_W, TUBE_H);
			back.fillStyle(0x2c5468, 1); back.fillRect(tx - TUBE_W / 2 + 8, tt, TUBE_W - 16, TUBE_H);
		}
		this.box.add(back);

		// ---------- gemas que corren dentro de los tubos
		for (let k = 0; k < 3; k++) {
			const cx = TUBE_X[k];
			const imgs = [0, 1, 2].map(() => s.add.image(cx, TUBE_Y, texOf(0)).setScale(GEM_SC));
			this.box.add(imgs);
			this.reels.push({ imgs, off: 0, spinning: false, final: 0, cx });
		}
		this.glows = s.add.graphics();
		this.box.add(this.glows);

		// ---------- vidrio, abrazaderas y tapas de bronce
		const glass = s.add.graphics();
		for (const tx of TUBE_X) {
			const l = tx - TUBE_W / 2;
			glass.fillStyle(0xffffff, 0.22); glass.fillRect(l + 8, tt, 9, TUBE_H);        // reflejo
			glass.fillStyle(0xffffff, 0.1); glass.fillRect(l + 22, tt, 5, TUBE_H);
			glass.fillStyle(0x000000, 0.2); glass.fillRect(l + TUBE_W - 12, tt, 12, TUBE_H);
			glass.lineStyle(3, 0xbfe6ff, 0.55); glass.strokeRect(l, tt, TUBE_W, TUBE_H);
			// tapas arriba y abajo
			for (const cy of [tt, tb]) {
				glass.fillStyle(BRASS_DARK, 1); glass.fillRoundedRect(l - 8, cy - 14, TUBE_W + 16, 28, 6);
				glass.fillStyle(BRASS, 1); glass.fillRoundedRect(l - 6, cy - 12, TUBE_W + 12, 22, 5);
				glass.fillStyle(BRASS_HI, 1); glass.fillRect(l - 2, cy - 10, TUBE_W + 4, 5);
			}
			// anillos finos de la línea de premio (arriba y abajo de la gema del centro)
			for (const dy of [-40, 40]) {
				glass.fillStyle(BRASS_DARK, 1); glass.fillRect(l - 4, TUBE_Y + dy - 5, TUBE_W + 8, 10);
				glass.fillStyle(BRASS_HI, 1); glass.fillRect(l - 4, TUBE_Y + dy - 5, TUBE_W + 8, 3);
			}
			// pestañas a los lados de la gema del centro
			glass.fillStyle(BRASS_HI, 1);
			glass.fillTriangle(l - 2, TUBE_Y - 9, l - 2, TUBE_Y + 9, l + 9, TUBE_Y);
			glass.fillTriangle(l + TUBE_W + 2, TUBE_Y - 9, l + TUBE_W + 2, TUBE_Y + 9, l + TUBE_W - 9, TUBE_Y);
		}
		// ejes entre tubos
		for (let k = 0; k < 2; k++) {
			const ax = TUBE_X[k] + TUBE_W / 2 + 4;
			glass.fillStyle(STEEL_DARK, 1); glass.fillRect(ax, TUBE_Y - 8, TUBE_GAP - 8, 16);
			glass.fillStyle(STEEL_HI, 1); glass.fillRect(ax, TUBE_Y - 8, TUBE_GAP - 8, 4);
		}

		// ---------- panel naranja con la ventana (se dibuja alrededor de la ventana)
		const front = s.add.graphics();
		const wt = tt - 22, wb = tb + 22, wl = winL - 6, wr = winR + 6;
		const body = (c: number, i: number) => {
			front.fillStyle(c, 1);
			front.fillRoundedRect(L + i, T + i, SLOT_W - i * 2, wt - T - i, { tl: 18, tr: 18, bl: 0, br: 0 });
			front.fillRoundedRect(L + i, wb, SLOT_W - i * 2, B - wb - i, { tl: 0, tr: 0, bl: 18, br: 18 });
			front.fillRect(L + i, wt, wl - L - i, wb - wt);
			front.fillRect(wr, wt, R - i - wr, wb - wt);
		};
		body(STEEL_DARK, 0);
		body(STEEL, 4);
		body(ORANGE_SH, 10);
		body(ORANGE, 13);
		front.fillStyle(ORANGE_HI, 1); front.fillRoundedRect(L + 22, T + 17, SLOT_W - 44, 7, 3);
		// marco gris de la ventana
		front.lineStyle(10, STEEL_DARK, 1); front.strokeRoundedRect(wl, wt, wr - wl, wb - wt, 10);
		front.lineStyle(5, STEEL, 1); front.strokeRoundedRect(wl, wt, wr - wl, wb - wt, 10);
		front.lineStyle(2, STEEL_HI, 1); front.strokeRoundedRect(wl + 3, wt + 3, wr - wl - 6, wb - wt - 6, 8);
		// remaches
		const rivet = (rx: number, ry: number) => {
			front.fillStyle(ORANGE_SH, 1); front.fillCircle(rx + 1, ry + 1, 6);
			front.fillStyle(STEEL, 1); front.fillCircle(rx, ry, 5);
			front.fillStyle(STEEL_HI, 1); front.fillCircle(rx - 1.5, ry - 1.5, 2);
		};
		for (const [rx, ry] of [[L + 24, T + 36], [R - 24, T + 36], [L + 24, B - 24], [R - 24, B - 24], [wl + 8, wt - 4], [wr - 8, wt - 4], [wl + 8, wb + 4], [wr - 8, wb + 4]]) rivet(rx, ry);
		// rejilla de ventilación a la izquierda
		front.fillStyle(STEEL_DARK, 1); front.fillRoundedRect(L + 16, TUBE_Y + 18, 26, 44, 4);
		front.fillStyle(STEEL, 1);
		for (let k = 0; k < 5; k++) front.fillRect(L + 20, TUBE_Y + 23 + k * 8, 18, 3);
		this.box.add([glass, front]);

		// ---------- manómetro arriba a la derecha (la aguja sube mientras gira)
		const gx = R - 26, gy = TUBE_Y - 52;
		const gauge = s.add.graphics();
		gauge.fillStyle(STEEL_DARK, 1); gauge.fillCircle(gx, gy, 19);
		gauge.fillStyle(STEEL, 1); gauge.fillCircle(gx, gy, 17);
		gauge.fillStyle(0xf4eee0, 1); gauge.fillCircle(gx, gy, 13);
		gauge.lineStyle(3, 0xd02a2a, 1); gauge.beginPath(); gauge.arc(gx, gy, 10, Math.PI * 1.75, Math.PI * 2.1); gauge.strokePath();
		this.needle = s.add.graphics().setPosition(gx, gy);
		this.needle.fillStyle(0x1a1a1a, 1); this.needle.fillTriangle(-2, 0, 2, 0, 0, -11); this.needle.fillCircle(0, 0, 2.5);
		this.needle.setRotation(-2.2);
		// botón redondo amarillo abajo a la derecha (se hunde al girar; no hay palanca)
		const bg = s.add.graphics();
		bg.fillStyle(STEEL_DARK, 1); bg.fillCircle(0, 0, 20);
		bg.fillStyle(STEEL, 1); bg.fillCircle(0, 0, 18);
		const cap = s.add.graphics();
		cap.fillStyle(ORANGE_SH, 1); cap.fillCircle(0, 2, 13);
		cap.fillStyle(BRASS_HI, 1); cap.fillCircle(0, 0, 13);
		cap.fillStyle(0xfff2a0, 1); cap.fillCircle(-4, -4, 4);
		this.button = s.add.container(R - 26, TUBE_Y + 50, [bg, cap]);
		this.box.add([gauge, this.needle, this.button]);
	}

	popIn() {
		this.box.setScale(0.2).setAlpha(0);
		this.scene.tweens.add({ targets: this.box, scale: 1, alpha: 1, duration: 320, ease: "Back.easeOut" });
	}

	/** Gira: los tubos muestran gemas de `pool` y paran en `result` (3 tipos de gema). Llama a `onStop` al terminar. */
	spin(pool: number[], result: number[], onStop: () => void, delay = 380) {
		this.pool = pool.length ? pool : [0];
		this.hideButtons();
		this.glows.clear();
		const cap = this.button.list[1] as Phaser.GameObjects.Graphics;
		this.scene.tweens.add({ targets: cap, scale: 0.8, duration: 110, yoyo: true, delay: Math.max(0, delay - 200) });
		this.scene.time.delayedCall(Math.max(0, delay - 200), () => sfx.play("slotPull"));
		this.scene.time.delayedCall(delay, () => {
			if (!this.alive) return;
			this.reels.forEach((r, k) => {
				r.spinning = true; r.final = result[k];
				r.imgs.forEach(im => im.setTexture(this.texOf(Phaser.Utils.Array.GetRandom(this.pool))).setVisible(true));
				this.scene.time.delayedCall(STOP_FIRST + k * STOP_GAP, () => this.stopReel(k, k === 2 ? onStop : undefined));
			});
		});
	}

	private stopReel(k: number, done?: () => void) {
		if (!this.alive) return;
		const r = this.reels[k];
		r.spinning = false;
		// la gema final entra desde arriba con un rebote; abajo asoma otra
		const [a, b, c] = r.imgs;
		b.setTexture(this.texOf(r.final)).setY(TUBE_Y - STEP).setScale(GEM_SC).setVisible(true);
		c.setTexture(this.texOf(Phaser.Utils.Array.GetRandom(this.pool))).setY(TUBE_Y).setScale(GEM_SC).setVisible(true);
		a.setTexture(this.texOf(Phaser.Utils.Array.GetRandom(this.pool))).setY(TUBE_Y - STEP * 2).setScale(GEM_SC).setVisible(true);
		this.scene.tweens.add({
			targets: [a, b, c], y: `+=${STEP}`, duration: 260, ease: "Back.easeOut",
			onUpdate: () => { for (const im of [a, b, c]) im.setVisible(Math.abs(im.y - TUBE_Y) < SHOW_Y + 6); },
		});
		sfx.play("slotStop");
		this.scene.tweens.add({ targets: this.box, y: this.box.y + 4, duration: 60, yoyo: true });
		if (done) this.scene.time.delayedCall(320, done);
	}

	update(delta: number) {
		if (!this.alive) return;
		let any = false;
		for (const r of this.reels) {
			if (!r.spinning) continue;
			any = true;
			r.off += SPIN_PX_S * delta / 1000;
			r.imgs.forEach((im, i) => {
				const y = ((i * STEP + r.off) % (STEP * 3)) - STEP * 1.5;
				const prev = im.y - TUBE_Y;
				if (y < prev - STEP) im.setTexture(this.texOf(Phaser.Utils.Array.GetRandom(this.pool)));   // dio la vuelta
				im.setY(TUBE_Y + y).setScale(GEM_SC, GEM_SC * 1.12).setVisible(Math.abs(y) < SHOW_Y + 6);
			});
		}
		if (any) { this.tickAcc += delta; if (this.tickAcc > 70) { this.tickAcc = 0; sfx.play("slotTick"); } }
		// manómetro: sube mientras gira, baja cuando para
		this.needleK += ((any ? 1 : 0) - this.needleK) * Math.min(1, delta / 250);
		this.needle.setRotation(-2.2 + this.needleK * 3.2 + (any ? Math.sin(this.scene.time.now / 40) * 0.08 : 0));
	}

	/** Resalta los tubos ganadores (índices) con el color del premio. */
	celebrate(kind: "jackpot" | "win" | "miss", wins: number[], color: number) {
		const s = this.scene;
		this.glows.clear();
		for (const k of wins) {
			const cx = TUBE_X[k];
			this.glows.fillStyle(color, 0.25); this.glows.fillRect(cx - TUBE_W / 2, TUBE_Y - 36, TUBE_W, 72);
			this.glows.lineStyle(6, color, 1); this.glows.strokeRect(cx - TUBE_W / 2 + 3, TUBE_Y - 34, TUBE_W - 6, 68);
		}
		if (wins.length) s.tweens.add({ targets: this.glows, alpha: { from: 1, to: 0.35 }, duration: 180, yoyo: true, repeat: 5 });
		for (const k of wins) s.tweens.add({ targets: this.reels[k].imgs[1], scale: GEM_SC * 1.25, duration: 150, yoyo: true, repeat: 2 });
		if (kind === "miss") {
			s.tweens.add({ targets: this.box, x: this.box.x + 6, duration: 50, yoyo: true, repeat: 3 });
			// escape de vapor
			for (let i = 0; i < 6; i++) {
				const p = s.add.circle(this.box.x + (i % 2 ? 1 : -1) * (SLOT_W / 2 + 20), this.box.y + TUBE_Y, 10, 0xffffff, 0.5).setDepth(this.box.depth + 0.1);
				s.tweens.add({ targets: p, y: p.y - 70, scale: 3, alpha: 0, duration: 700, delay: i * 60, onComplete: () => p.destroy() });
			}
		} else s.tweens.add({ targets: this.box, scale: 1.08, duration: 120, yoyo: true, repeat: kind === "jackpot" ? 2 : 0 });
	}

	/** Posición (en pantalla) del tubo k, para que vuelen cosas desde ahí. */
	winPos(k: number) { return { x: this.box.x + TUBE_X[k] * this.box.scaleX, y: this.box.y + TUBE_Y * this.box.scaleY }; }

	/**
	 * Botones de abajo (Poki): violeta con claqueta = ver anuncio y girar otra vez; verde con flecha = seguir.
	 * El verde es más grande que el del anuncio. Si no toca nada en `ms`, sigue solo.
	 */
	showAdButton(ms: number, onAd: () => void, onContinue: () => void) {
		const s = this.scene, BW = 150, BH = 90, y = this.box.y + SLOT_H / 2 + 62, d = this.box.depth + 0.1;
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
		// flecha circular (girar otra vez)
		ic.lineStyle(7, 0xffe066, 1); ic.beginPath(); ic.arc(30, -2, 18, -Math.PI * 0.85, Math.PI * 0.6); ic.strokePath();
		const ax = 30 + 18 * Math.cos(Math.PI * 0.6), ay = -2 + 18 * Math.sin(Math.PI * 0.6);
		ic.fillStyle(0xffe066, 1); ic.fillTriangle(ax - 12, ay - 4, ax + 8, ay - 10, ax + 2, ay + 10);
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
