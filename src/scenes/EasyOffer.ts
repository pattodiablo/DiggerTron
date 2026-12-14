// EasyOffer — tarjeta que ofrece el modo fácil (EasyMode.ts). Se lanza encima de DigTest (que queda en pausa).
// Pensada para niños que no leen: arriba una mini animación en loop (la manito TOCA una gema y esta salta sola
// a su igual y se fusionan), debajo dos botones grandes: ✓ verde (sí) y ✗ gris (no). Poco texto.

import Phaser from "phaser";
import { GAME_W, GAME_H, SIDE, FULL_W, centerView } from "./Screen";
import { sfx } from "./Sfx";
import { t as tl } from "./I18n";
import { FONT, fs } from "./Fonts";

export interface EasyOfferData {
	gems: string[];                    // texturas de gema: [nivel 1, nivel 2]
	onClose: (yes: boolean) => void;
}

const BTN_READY_MS = 900;   // los botones no responden antes (un toque que venía de antes no la cierra)
const CW = 560, CH = 300;   // "televisor" con la animación

export default class EasyOffer extends Phaser.Scene {
	private d!: EasyOfferData;
	private shownAt = 0;
	private closing = false;
	private stage!: Phaser.GameObjects.Container;
	private yesBtn!: Phaser.GameObjects.Container;
	private loop?: Phaser.Time.TimerEvent;

	constructor() { super("EasyOffer"); }

	init(d: EasyOfferData) { this.d = d; this.closing = false; }

	create() {
		const cx = GAME_W / 2, cy = Math.round(GAME_H * 0.4);
		this.shownAt = this.time.now;
		centerView(this);
		this.add.rectangle(-SIDE, 0, FULL_W, GAME_H, 0x05080d, 0.74).setOrigin(0).setInteractive();

		const title = this.add.text(cx, cy - CH / 2 - 70, tl("¿Modo fácil?"), {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(48), color: "#ffd23f", stroke: "#0a0e14", strokeThickness: 8
		}).setOrigin(0.5);
		title.setScale(Math.min(1, (GAME_W - 60) / title.width));

		// marco
		const g = this.add.graphics();
		g.fillStyle(0x000000, 0.45).fillRoundedRect(cx - CW / 2 + 6, cy - CH / 2 + 10, CW, CH, 22);
		g.fillStyle(0x4a5361, 1).fillRoundedRect(cx - CW / 2, cy - CH / 2, CW, CH, 22);
		g.fillStyle(0x1b2029, 1).fillRoundedRect(cx - CW / 2 + 14, cy - CH / 2 + 14, CW - 28, CH - 28, 14);
		this.stage = this.add.container(cx, cy);

		const sub = this.add.text(cx, cy + CH / 2 + 34, tl("Toca una gema y se une sola"), {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(26), color: "#e6e9ec", stroke: "#0a0e14", strokeThickness: 5
		}).setOrigin(0.5);
		sub.setScale(Math.min(1, (GAME_W - 60) / sub.width));

		// botones: ✓ verde grande (sí) · ✗ gris (no)
		const by = cy + CH / 2 + 150;
		this.yesBtn = this.button(cx + 110, by, 70, 0x4cc864, 0x1f6b2e, "yes");
		const no = this.button(cx - 130, by, 52, 0x6b7585, 0x2a3240, "no");
		this.yesBtn.on("pointerup", () => this.close(true));
		no.on("pointerup", () => this.close(false));
		for (const b of [this.yesBtn, no]) { b.setAlpha(0); this.tweens.add({ targets: b, alpha: 1, duration: 300, delay: BTN_READY_MS - 200 }); }

		for (const o of [g, title, sub]) { o.setAlpha(0); this.tweens.add({ targets: o, alpha: 1, duration: 220 }); }
		sfx.play("pickup");
		this.restart();
	}

	update(time: number) {
		if (this.yesBtn.alpha > 0.5) this.yesBtn.setScale(1 + 0.06 * Math.sin(time / 170));
	}

	private button(x: number, y: number, r: number, face: number, lip: number, kind: "yes" | "no") {
		const ring = this.add.circle(0, 4, r + 4, 0x000000, 0.4);
		const base = this.add.circle(0, 4, r, lip);
		const disc = this.add.circle(0, -2, r, face).setStrokeStyle(5, 0x0a0e14);
		const ic = this.add.graphics();
		ic.lineStyle(Math.round(r * 0.22), 0xffffff, 1);
		if (kind === "yes") {
			ic.beginPath(); ic.moveTo(-r * 0.42, 0); ic.lineTo(-r * 0.1, r * 0.32); ic.lineTo(r * 0.45, -r * 0.34); ic.strokePath();
		} else {
			const k = r * 0.34;
			ic.lineBetween(-k, -k - 2, k, k - 2); ic.lineBetween(k, -k - 2, -k, k - 2);
		}
		return this.add.container(x, y, [ring, base, disc, ic]).setSize(r * 2 + 20, r * 2 + 20).setInteractive({ useHandCursor: true });
	}

	private close(yes: boolean) {
		if (this.closing || this.time.now - this.shownAt < BTN_READY_MS) return;
		this.closing = true;
		sfx.play(yes ? "merge" : "drop");
		this.loop?.remove(false);
		this.scene.stop();
		this.d.onClose(yes);
	}

	/** Loop: dos gemas iguales; la manito toca la de la izquierda, salta a la otra y se fusionan. */
	private restart() {
		this.stage.list.forEach(o => this.tweens.killTweensOf(o));
		this.stage.removeAll(true);
		const [g1, g2] = this.d.gems;
		const ax = -120, bx = 120, y = 10;
		const well = (x: number) => {
			const w = this.add.graphics();
			w.fillStyle(0x0e1219, 1).fillRoundedRect(x - 56, y - 56, 112, 112, 16);
			w.lineStyle(3, 0x3a4456, 1).strokeRoundedRect(x - 56, y - 56, 112, 112, 16);
			this.stage.add(w);
		};
		well(ax); well(bx);
		const S = 96;
		const fit = (img: Phaser.GameObjects.Image) => img.setScale(S / Math.max(img.width, img.height));
		const a = fit(this.add.image(ax, y, g1));
		const b = fit(this.add.image(bx, y, g1));
		const res = fit(this.add.image(bx, y, g2)).setAlpha(0);
		const sa = a.scale;
		const hand = this.add.image(ax + 10, y + 70, "tapHand").setOrigin(0.4, 0).setScale(1.3).setAlpha(0);
		const ring = this.add.circle(ax, y, 40).setStrokeStyle(5, 0xfff2a8, 1).setAlpha(0);
		this.stage.add([a, b, res, ring, hand]);
		// la manito llega y toca
		this.tweens.add({ targets: hand, alpha: 1, y: y + 14, duration: 300, delay: 200, ease: "Cubic.easeOut" });
		this.tweens.add({ targets: hand, scale: 1.12, duration: 110, delay: 600, yoyo: true });
		this.tweens.add({ targets: ring, alpha: { from: 1, to: 0 }, scale: { from: 0.6, to: 1.6 }, duration: 400, delay: 640 });
		this.tweens.add({ targets: a, scale: sa * 1.2, duration: 110, delay: 640, yoyo: true });
		// la gema salta sola hasta la otra (arco)
		const hop = { t: 0 };
		this.tweens.add({
			targets: hop, t: 1, duration: 520, delay: 900, ease: "Sine.easeInOut",
			onUpdate: () => { a.x = ax + (bx - ax) * hop.t; a.y = y - Math.sin(hop.t * Math.PI) * 90; },
		});
		this.tweens.add({ targets: hand, alpha: 0, duration: 250, delay: 1000 });
		// fusión: destello y la gema nueva
		this.time.delayedCall(1420, () => {
			if (!this.scene.isActive()) return;
			a.setVisible(false); b.setVisible(false);
			const flash = this.add.circle(bx, y, 30, 0xffffff, 0.9);
			this.stage.add(flash);
			this.tweens.add({ targets: flash, scale: 3, alpha: 0, duration: 380, onComplete: () => flash.destroy() });
			res.setAlpha(1).setScale(res.scale * 0.4);
			this.tweens.add({ targets: res, scale: res.scale / 0.4 * 1.15, duration: 300, ease: "Back.easeOut" });
			for (let k = 0; k < 8; k++) {
				const s = this.add.star(bx, y, 4, 4, 10, 0xffd23f);
				this.stage.add(s);
				const ang = k * Math.PI / 4;
				this.tweens.add({ targets: s, x: bx + Math.cos(ang) * 110, y: y + Math.sin(ang) * 90, alpha: 0, duration: 600, onComplete: () => s.destroy() });
			}
		});
		this.loop = this.time.delayedCall(3200, () => this.restart());
	}
}
