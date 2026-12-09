// Garage — TALLER entre partidas: se gastan monedas en mejoras del taladro y en piezas estéticas.
// Aparece al abrir el juego (después de Preload) y entre mundos (antes de empezar el siguiente).
// Nunca durante la excavación. Los datos viven en Upgrades.ts (Store.ts); la partida en curso, en Progress.ts.

import Phaser from "phaser";
import { sfx } from "./Sfx";
import { BITS, PAINTS, UPGRADES, UpgId, effectLabel, save, vehicleKey } from "./Upgrades";
import { progress } from "./Progress";

const W = 720, H = 1280;
const GOLD = 0xf2c94c, PANEL = 0x222c3a, SLOT = 0x131a24, EDGE = 0xa9bccf;
const fmt = (n: number) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const txt = (size: number, color = "#ffffff", stroke = "#0a0e14") => ({
	fontFamily: "Arial", fontStyle: "bold", fontSize: `${size}px`, color, stroke, strokeThickness: Math.round(size / 6)
});

interface UpgCard { id: UpgId; box: Phaser.GameObjects.Container; pips: Phaser.GameObjects.Graphics; price: Phaser.GameObjects.Text; coin: Phaser.GameObjects.Image; eff: Phaser.GameObjects.Text; }
interface SkinBtn { kind: "bit" | "paint"; id: string; box: Phaser.GameObjects.Container; ring: Phaser.GameObjects.Graphics; price: Phaser.GameObjects.Text; coin: Phaser.GameObjects.Image; check: Phaser.GameObjects.Text; }

export default class Garage extends Phaser.Scene {

	private carry: any = null;           // datos del mundo siguiente (si venimos de un jefe final)
	private coinText!: Phaser.GameObjects.Text;
	private coinIcon!: Phaser.GameObjects.Image;
	private coinShown = 0;
	private cards: UpgCard[] = [];
	private skins: SkinBtn[] = [];
	private rig: Phaser.GameObjects.Image[] = [];
	private rigBox!: Phaser.GameObjects.Container;
	private bitPhase = 0;
	private sparkle!: Phaser.GameObjects.Particles.ParticleEmitter;

	constructor() { super("Garage"); }

	create(data?: any) {
		this.carry = data && data.world ? data : null;
		this.cards = []; this.skins = []; this.rig = [];
		if (this.carry && typeof this.carry.coins === "number") save.flush(this.carry.coins);
		// guardado: si se cierra aquí, al volver se retoma en el taller (con lo que pasa al mundo siguiente)
		const carry = this.carry;
		progress.setSource(carry ? () => ({ stage: "garage", carry: { ...carry, coins: save.get().coins } }) : null);
		progress.flush();
		this.coinShown = save.get().coins;
		sfx.attach(this);

		this.cameras.main.setBackgroundColor(0x15171c);
		if (this.textures.exists("loaderTile")) this.add.tileSprite(0, 0, W, H, "loaderTile").setOrigin(0, 0).setAlpha(0.18);
		const fade = this.add.graphics();
		fade.fillGradientStyle(0x15171c, 0x15171c, 0x15171c, 0x15171c, 0.2, 0.2, 0.95, 0.95);
		fade.fillRect(0, 520, W, H - 520);

		if (!this.textures.exists("gpx")) {
			const g = this.make.graphics({}, false); g.fillStyle(0xffffff, 1); g.fillRect(0, 0, 6, 6); g.generateTexture("gpx", 6, 6); g.destroy();
		}
		this.sparkle = this.add.particles(0, 0, "gpx", {
			speed: { min: 120, max: 320 }, lifespan: 520, scale: { start: 1.2, end: 0 }, gravityY: 500, emitting: false
		}).setDepth(50);

		this.buildCoins();
		this.buildPreview();
		this.buildUpgrades();
		this.buildSkins();
		this.buildPlay();
		this.refresh();
		this.cameras.main.fadeIn(300, 0, 0, 0);
		if (process.env.NODE_ENV === "development") {
			(window as any).__garage = this;
			// dev: C da 500 monedas, R borra el guardado (monedas, tienda y partida)
			this.input.keyboard!.on("keydown-C", () => { save.flush(save.get().coins + 500); this.refresh(); });
			this.input.keyboard!.on("keydown-R", () => { save.reset(); progress.reset(); this.scene.restart(this.carry ?? undefined); });
		}
	}

	update(_t: number, delta: number) {
		// contador animado
		const target = save.get().coins;
		if (this.coinShown !== target) {
			const d = target - this.coinShown;
			const step = Math.max(1, Math.abs(d) * Math.min(1, delta / 100));
			this.coinShown = d > 0 ? Math.min(target, this.coinShown + step) : Math.max(target, this.coinShown - step);
			this.coinText.setText(fmt(this.coinShown));
			this.layoutCoins();
		}
		// la broca gira despacio y el taladro "respira"
		this.bitPhase += delta * 0.012;
		this.rig[0]?.setFrame(`broca_${Math.floor(this.bitPhase) % 8}`);
		this.rigBox.y = 108 + Math.round(Math.sin(this.time.now / 450) * 2) * 3;
	}

	// ------------------------------------------------------------------ monedas

	private buildCoins() {
		this.textures.get("coinHud").setFilter(Phaser.Textures.FilterMode.NEAREST);
		this.coinIcon = this.add.image(0, 58, "coinHud").setDepth(20);
		this.coinText = this.add.text(0, 60, fmt(this.coinShown), txt(56)).setOrigin(0, 0.5).setDepth(20);
		this.layoutCoins();
	}

	private layoutCoins() {
		const iw = this.coinIcon.displayWidth, total = iw + 14 + this.coinText.width, x0 = W / 2 - total / 2;
		this.coinIcon.setX(x0 + iw / 2); this.coinText.setX(x0 + iw + 14);
	}

	private bumpCoins() {
		this.tweens.killTweensOf(this.coinIcon); this.coinIcon.setScale(1);
		this.tweens.add({ targets: this.coinIcon, scale: 1.2, duration: 70, yoyo: true });
	}

	// ------------------------------------------------------------------ taladro de muestra

	private buildPreview() {
		const plate = this.add.graphics();
		plate.fillStyle(0x000000, 0.35); plate.fillEllipse(W / 2, 520, 300, 40);
		plate.fillStyle(0x2a3444, 1); plate.fillEllipse(W / 2, 512, 280, 34);
		plate.lineStyle(3, EDGE, 0.5); plate.strokeEllipse(W / 2, 512, 280, 34);
		this.rigBox = this.add.container(W / 2, 108).setDepth(5);
		this.buildRig();
	}

	private buildRig() {
		this.rig.forEach(r => r.destroy());
		const key = vehicleKey(this);
		const S = 2;   // 80×202 → 160×404
		this.rig = ["broca", "cuerpoinferior", "cuerpoSuperior", "cabina"].map(l =>
			this.add.image(-40.5 * S, 0, key, `${l}_0`).setOrigin(0, 0).setScale(S));
		this.rigBox.add(this.rig);
	}

	// ------------------------------------------------------------------ mejoras

	private buildUpgrades() {
		const CW = 332, CH = 140, GX = 20, X0 = (W - CW * 2 - GX) / 2, Y0 = 536;
		UPGRADES.forEach((u, k) => {
			const x = X0 + (k % 2) * (CW + GX) + CW / 2, y = Y0 + Math.floor(k / 2) * (CH + 12) + CH / 2;
			const bg = this.add.graphics();
			bg.fillStyle(0x000000, 0.4); bg.fillRoundedRect(-CW / 2 + 5, -CH / 2 + 7, CW, CH, 22);
			bg.fillStyle(PANEL, 1); bg.fillRoundedRect(-CW / 2, -CH / 2, CW, CH, 22);
			bg.lineStyle(3, EDGE, 0.55); bg.strokeRoundedRect(-CW / 2, -CH / 2, CW, CH, 22);
			bg.fillStyle(SLOT, 1); bg.fillCircle(-CW / 2 + 62, -14, 42);
			bg.lineStyle(3, u.color, 0.9); bg.strokeCircle(-CW / 2 + 62, -14, 42);
			const icon = this.add.graphics().setPosition(-CW / 2 + 62, -14).setScale(0.92);
			this.drawUpgIcon(icon, u.id, u.color);
			const name = this.add.text(-CW / 2 + 62, CH / 2 - 20, u.name, txt(20, "#cfd9e6")).setOrigin(0.5);
			const eff = this.add.text(-CW / 2 + 126, -CH / 2 + 18, "", txt(30, "#ffffff")).setOrigin(0, 0);
			const pips = this.add.graphics().setPosition(-CW / 2 + 128, -CH / 2 + 66);
			const coin = this.add.image(-CW / 2 + 150, CH / 2 - 34, "coinHud").setScale(0.55);
			const price = this.add.text(-CW / 2 + 172, CH / 2 - 32, "", txt(30, "#f2c94c", "#3a2a05")).setOrigin(0, 0.5);
			const box = this.add.container(x, y, [bg, icon, name, eff, pips, coin, price]).setSize(CW, CH)
				.setInteractive({ useHandCursor: true });
			box.on("pointerdown", () => this.buyUpgrade(card));
			const card: UpgCard = { id: u.id, box, pips, price, coin, eff };
			this.cards.push(card);
		});
	}

	private drawUpgIcon(g: Phaser.GameObjects.Graphics, id: UpgId, c: number) {
		g.clear();
		if (id === "power") {
			// broca: cono con espiral
			g.fillStyle(0xc9ced6, 1); g.fillTriangle(-22, -20, 22, -20, 0, 30);
			g.fillStyle(0x5b6068, 1);
			for (let k = 0; k < 4; k++) { const y = -14 + k * 11, w = 20 - k * 5; g.fillTriangle(-w, y, w, y - 4, w, y + 1); }
			g.fillStyle(c, 1); g.fillRoundedRect(-26, -32, 52, 13, 4);
		} else if (id === "tank") {
			// gota de combustible
			g.fillStyle(c, 1); g.fillCircle(0, 8, 21); g.fillTriangle(-19, 0, 19, 0, 0, -32);
			g.fillStyle(0xffffff, 0.75); g.fillCircle(-8, 6, 6);
		} else if (id === "heat") {
			// termómetro + copo (enfría)
			g.fillStyle(0xeef1f5, 1); g.fillRoundedRect(-18, -30, 16, 44, 8); g.fillCircle(-10, 18, 13);
			g.fillStyle(0xff5a4a, 1); g.fillRect(-13, -6, 6, 22); g.fillCircle(-10, 18, 8);
			g.lineStyle(4, c, 1);
			for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; g.lineBetween(16 - Math.cos(a) * 13, -6 - Math.sin(a) * 13, 16 + Math.cos(a) * 13, -6 + Math.sin(a) * 13); }
		} else {
			// trébol de 4 hojas
			g.fillStyle(c, 1);
			for (const [dx, dy] of [[-11, -11], [11, -11], [-11, 11], [11, 11]]) g.fillCircle(dx, dy - 4, 12);
			g.fillStyle(0xffffff, 0.9); g.fillCircle(0, -4, 5);
			g.lineStyle(5, c, 1); g.lineBetween(0, 6, 8, 30);
		}
	}

	private buyUpgrade(card: UpgCard) {
		const p = save.nextPrice(card.id);
		if (p < 0) return;
		if (!save.buyLevel(card.id)) return this.deny(card.box, card.price);
		sfx.play("merge");
		this.bumpCoins();
		const u = UPGRADES.find(x => x.id === card.id)!;
		this.sparkle.setParticleTint(u.color);
		this.sparkle.explode(18, card.box.x, card.box.y);
		this.tweens.add({ targets: card.box, scale: 1.06, duration: 90, yoyo: true });
		this.refresh();
	}

	// ------------------------------------------------------------------ estética

	private buildSkins() {
		const rows: { kind: "bit" | "paint"; y: number; list: { id: string; price: number; swatch: number }[] }[] = [
			{ kind: "bit", y: 896, list: BITS },
			{ kind: "paint", y: 1022, list: PAINTS },
		];
		for (const row of rows) {
			// icono de la fila (broca / pincel), a la izquierda
			const ri = this.add.graphics().setPosition(52, row.y);
			ri.fillStyle(SLOT, 1); ri.fillCircle(0, 0, 30);
			if (row.kind === "bit") { ri.fillStyle(0xc9ced6, 1); ri.fillTriangle(-14, -14, 14, -14, 0, 20); }
			else {
				ri.fillStyle(0x8b5a2b, 1); ri.fillRect(-4, -2, 8, 22);
				ri.fillStyle(0xc9ced6, 1); ri.fillRect(-7, -9, 14, 8);
				ri.fillStyle(0xe0443a, 1); ri.fillTriangle(-7, -9, 7, -9, 0, -24);
			}
			const S = 128, x0 = 112;
			row.list.forEach((it, k) => {
				const x = x0 + k * (S + 10) + S / 2;
				const bg = this.add.graphics();
				bg.fillStyle(PANEL, 1); bg.fillRoundedRect(-S / 2, -56, S, 112, 18);
				const ring = this.add.graphics();
				const parts: Phaser.GameObjects.GameObject[] = [bg];
				if (row.kind === "bit") {
					// la broca de verdad, recortada del vehículo con esa pieza
					const img = this.add.image(0, -14, vehicleKey(this, it.id, "amarillo"), "broca_0").setScale(0.95).setOrigin(0.5, 0.82);
					img.setCrop(0, 126, 80, 76);
					parts.push(img);
				} else {
					const sw = this.add.graphics();
					sw.fillStyle(0x000000, 0.35); sw.fillCircle(3, -10, 30);
					sw.fillStyle(it.swatch, 1); sw.fillCircle(0, -13, 30);
					sw.fillStyle(0xffffff, 0.35); sw.fillCircle(-10, -23, 9);
					parts.push(sw);
				}
				const coin = this.add.image(-22, 34, "coinHud").setScale(0.42);
				const price = this.add.text(-6, 35, fmt(it.price), txt(24, "#f2c94c", "#3a2a05")).setOrigin(0, 0.5);
				const check = this.add.text(0, 34, "✔", txt(30, "#7cf07c")).setOrigin(0.5);
				parts.push(coin, price, check, ring);
				const box = this.add.container(x, row.y, parts).setSize(S, 112).setInteractive({ useHandCursor: true });
				const btn: SkinBtn = { kind: row.kind, id: it.id, box, ring, price, coin, check };
				box.on("pointerdown", () => this.pickSkin(btn));
				this.skins.push(btn);
			});
		}
	}

	private pickSkin(b: SkinBtn) {
		if (save.equipped(b.kind) === b.id) return;
		const had = save.owns(b.kind, b.id);
		if (!save.buyOrEquip(b.kind, b.id)) return this.deny(b.box, b.price);
		sfx.play(had ? "click" : "discover");
		if (!had) { this.bumpCoins(); this.sparkle.setParticleTint(GOLD); this.sparkle.explode(16, b.box.x, b.box.y); }
		this.buildRig();
		this.tweens.add({ targets: this.rigBox, scaleX: { from: 1.08, to: 1 }, scaleY: { from: 0.94, to: 1 }, duration: 260, ease: "Back.easeOut" });
		this.tweens.add({ targets: b.box, scale: 1.08, duration: 90, yoyo: true });
		this.refresh();
	}

	// ------------------------------------------------------------------ jugar

	private buildPlay() {
		const BW = 420, BH = 112, y = 1180;
		const bg = this.add.graphics();
		bg.fillStyle(0x000000, 0.45); bg.fillRoundedRect(-BW / 2 + 6, -BH / 2 + 9, BW, BH, 30);
		bg.fillStyle(0x2f9e4a, 1); bg.fillRoundedRect(-BW / 2, -BH / 2, BW, BH, 30);
		bg.fillStyle(0x4cc864, 1); bg.fillRoundedRect(-BW / 2, -BH / 2, BW, BH - 12, 30);
		bg.lineStyle(4, 0x0f3a1a, 1); bg.strokeRoundedRect(-BW / 2, -BH / 2, BW, BH, 30);
		// icono ▼ taladrar
		const ic = this.add.graphics();
		ic.fillStyle(0xffffff, 1); ic.fillTriangle(-150, -26, -106, -26, -128, 22);
		const label = this.carry ? `MUNDO ${this.carry.world}` : "EXCAVAR";
		const t = this.add.text(30, -4, label, txt(46, "#ffffff", "#0f3a1a")).setOrigin(0.5);
		const box = this.add.container(W / 2, y, [bg, ic, t]).setSize(BW, BH).setInteractive({ useHandCursor: true }).setDepth(10);
		this.tweens.add({ targets: box, scale: 1.04, duration: 650, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
		box.on("pointerdown", () => {
			box.disableInteractive();
			sfx.play("lever");
			const next = this.carry ? { ...this.carry, coins: save.get().coins } : undefined;
			this.cameras.main.fadeOut(260, 0, 0, 0);
			this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start("DigTest", next));
		});
	}

	// ------------------------------------------------------------------ estado

	private refresh() {
		const coins = save.get().coins;
		for (const c of this.cards) {
			const u = UPGRADES.find(x => x.id === c.id)!, lv = save.level(c.id), p = save.nextPrice(c.id);
			c.eff.setText(lv ? effectLabel(c.id, lv)! : "—");
			c.pips.clear();
			for (let k = 0; k < u.max; k++) {
				c.pips.fillStyle(k < lv ? u.color : SLOT, 1); c.pips.fillRoundedRect(k * 36, 0, 30, 18, 6);
				c.pips.lineStyle(2, k < lv ? 0xffffff : EDGE, k < lv ? 0.6 : 0.35); c.pips.strokeRoundedRect(k * 36, 0, 30, 18, 6);
			}
			const max = p < 0;
			c.coin.setVisible(!max);
			c.price.setText(max ? "MAX" : fmt(p)).setX(max ? -166 + 126 : -166 + 172)
				.setColor(max ? "#7cf07c" : coins >= p ? "#f2c94c" : "#8a6f3a");
			c.box.setAlpha(max ? 0.85 : 1);
		}
		for (const b of this.skins) {
			const owned = save.owns(b.kind, b.id), on = save.equipped(b.kind) === b.id;
			const item = (b.kind === "bit" ? BITS : PAINTS).find(x => x.id === b.id)!;
			b.coin.setVisible(!owned); b.price.setVisible(!owned);
			b.price.setColor(coins >= item.price ? "#f2c94c" : "#8a6f3a");
			b.check.setVisible(on);
			b.ring.clear();
			b.ring.lineStyle(on ? 5 : 3, on ? GOLD : EDGE, on ? 1 : 0.35);
			b.ring.strokeRoundedRect(-64, -56, 128, 112, 18);
		}
	}

	/** No alcanza: el botón tiembla y el precio parpadea en rojo. */
	private deny(box: Phaser.GameObjects.Container, price: Phaser.GameObjects.Text) {
		sfx.play("nope");
		this.tweens.killTweensOf(box);
		const x0 = box.x;
		this.tweens.add({ targets: box, x: { from: x0 - 10, to: x0 }, duration: 260, ease: "Elastic.easeOut", onComplete: () => box.setX(x0) });
		price.setColor("#ff5a4a");
		this.time.delayedCall(380, () => this.refresh());
		this.tweens.add({ targets: this.coinText, scale: 1.12, duration: 80, yoyo: true });
	}
}
