import Phaser from "phaser";
import { sfx } from "./Sfx";

/**
 * Slot de gemas (Pat): el premio al azar de la cadena larga de fusiones.
 * 19 dic: tragamonedas; 21 dic: forja (a Pat no le gustó); 21 dic (Pat): vuelve el slot como parte de la
 * maquinaria del vehículo, con ARTE DE PAT: panel naranja con ventana (slot_panel) y 3 tubos de vidrio
 * (slot_tubo detrás de las gemas y slot_tubo_frente delante, con el vidrio semitransparente: las gemas se ven adentro). Recortados con `python3 arte/exportar_slot.py`.
 * Sin palanca, sin luces de casino y sin textos. Solo la parte visual; DigTest decide el resultado.
 */

export const SLOT_KEYS = { panel: "slotPanel", tube: "slotTube", front: "slotTubeFront" };
const ART = 0.5;                              // el arte se exporta al doble
export const SLOT_W = 520, SLOT_H = 322;      // tamaño del panel en pantalla
const WIN = { x: 0, y: -3, w: 247, h: 129 };  // ventana del panel (relativa a su centro)
const TUBE_SC = 0.88;                         // los tubos, un poco más chicos para no tapar los recuadros de abajo
const TUBE_Y = WIN.y;                         // centro de los tubos
const TUBE_X = [-84, 0, 84];
const GLASS_DY = -1.4 * TUBE_SC;              // el vidrio está un poquito más arriba que el centro del tubo
const GLASS_H = 154 * TUBE_SC;                // alto del vidrio visible
const STEP = 52;                              // distancia entre gemas de un mismo tubo
const GEM_SC = 0.88;
const GY = TUBE_Y + GLASS_DY;                 // centro del vidrio (línea de premio)
const GLASS_W = 60 * TUBE_SC;
const SHOW_Y = GLASS_H / 2 + 6;               // más allá de esto la gema queda bajo las tapas
const SPIN_PX_S = 1100;                       // velocidad de giro (px/s)
const STOP_FIRST = 950, STOP_GAP = 420;       // cuándo para cada tubo (ms)
const BUTTON = { x: 177, y: 88, r: 22 };      // botón amarillo del arte (se ilumina al arrancar)
const SLOTS_Y = 112, SLOTS_X = [-82, 0, 83];  // recuadros oscuros de abajo: muestran chiquita la gema de cada tubo

type Reel = { imgs: Phaser.GameObjects.Image[]; off: number; spinning: boolean; final: number; cx: number; mini: Phaser.GameObjects.Image };

export class GemSlot {
	readonly box: Phaser.GameObjects.Container;
	private reels: Reel[] = [];
	private glows: Phaser.GameObjects.Graphics;
	private press: Phaser.GameObjects.Arc;
	private pool: number[] = [];
	private tickAcc = 0;
	private btns: Phaser.GameObjects.Container[] = [];
	private alive = true;

	constructor(private scene: Phaser.Scene, x: number, y: number, depth: number, private texOf: (gem: number) => string) {
		const s = scene;
		this.box = s.add.container(x, y).setDepth(depth);
		const shadow = s.add.image(8, 12, SLOT_KEYS.panel).setScale(ART).setTint(0x000000).setTintMode(Phaser.TintModes.FILL).setAlpha(0.35);
		const well = s.add.rectangle(WIN.x, WIN.y, WIN.w, WIN.h, 0x0d1117);
		const panel = s.add.image(0, 0, SLOT_KEYS.panel).setScale(ART);
		this.box.add([shadow, well, panel]);
		// tubos (detrás de las gemas)
		for (const tx of TUBE_X) this.box.add(s.add.image(tx, TUBE_Y, SLOT_KEYS.tube).setScale(ART * TUBE_SC));
		// gemas que corren dentro de los tubos
		for (let k = 0; k < 3; k++) {
			const cx = TUBE_X[k];
			const imgs = [0, 1, 2].map(() => s.add.image(cx, GY, texOf(0)).setScale(GEM_SC));
			const mini = s.add.image(SLOTS_X[k], SLOTS_Y, texOf(0)).setScale(0.34).setVisible(false);
			this.box.add([...imgs, mini]);
			this.reels.push({ imgs, off: 0, spinning: false, final: 0, cx, mini });
		}
		// el vidrio y las tapas delante de las gemas: se ven dentro del tubo
		for (const tx of TUBE_X) this.box.add(s.add.image(tx, TUBE_Y, SLOT_KEYS.front).setScale(ART * TUBE_SC));
		this.glows = s.add.graphics();
		this.box.add(this.glows);
		// el botón amarillo del arte se ilumina al arrancar
		this.press = s.add.circle(BUTTON.x, BUTTON.y, BUTTON.r, 0xfff2a0, 0).setBlendMode(Phaser.BlendModes.ADD);
		this.box.add(this.press);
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
		this.press.setFillStyle(0xfff2a0, 0);
		this.scene.tweens.add({ targets: this.press, fillAlpha: 0.75, duration: 110, yoyo: true, delay: Math.max(0, delay - 200) });
		for (const r of this.reels) r.mini.setVisible(false);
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
		r.mini.setTexture(this.texOf(r.final)).setVisible(true).setScale(0.15);
		this.scene.tweens.add({ targets: r.mini, scale: 0.34, duration: 220, ease: "Back.easeOut" });
		b.setTexture(this.texOf(r.final)).setY(GY - STEP).setScale(GEM_SC).setVisible(true);
		c.setTexture(this.texOf(Phaser.Utils.Array.GetRandom(this.pool))).setY(GY).setScale(GEM_SC).setVisible(true);
		a.setTexture(this.texOf(Phaser.Utils.Array.GetRandom(this.pool))).setY(GY - STEP * 2).setScale(GEM_SC).setVisible(true);
		this.scene.tweens.add({
			targets: [a, b, c], y: `+=${STEP}`, duration: 260, ease: "Back.easeOut",
			onUpdate: () => { for (const im of [a, b, c]) im.setVisible(Math.abs(im.y - GY) < SHOW_Y); },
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
				const prev = im.y - GY;
				if (y < prev - STEP) im.setTexture(this.texOf(Phaser.Utils.Array.GetRandom(this.pool)));   // dio la vuelta
				im.setY(GY + y).setScale(GEM_SC, GEM_SC * 1.12).setVisible(Math.abs(y) < SHOW_Y);
			});
		}
		if (any) { this.tickAcc += delta; if (this.tickAcc > 70) { this.tickAcc = 0; sfx.play("slotTick"); } }
	}

	/** Resalta los tubos ganadores (índices) con el color del premio. */
	celebrate(kind: "jackpot" | "win" | "miss", wins: number[], color: number) {
		const s = this.scene;
		this.glows.clear();
		for (const k of wins) {
			const cx = TUBE_X[k];
			this.glows.fillStyle(color, 0.3); this.glows.fillRect(cx - GLASS_W / 2, GY - STEP / 2, GLASS_W, STEP);
			this.glows.lineStyle(5, color, 1); this.glows.strokeRect(cx - GLASS_W / 2 + 2, GY - STEP / 2, GLASS_W - 4, STEP);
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
	winPos(k: number) { return { x: this.box.x + TUBE_X[k] * this.box.scaleX, y: this.box.y + GY * this.box.scaleY }; }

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
