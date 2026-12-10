// Garage — TALLER entre partidas: se gastan monedas en mejoras del taladro y en piezas estéticas.
// Se ve dentro del hangar de lanzamiento (el mismo de la superficie). Arriba, las eras como planetas.
// Aparece al abrir el juego (después de Preload) y entre mundos (antes de empezar el siguiente).
// Nunca durante la excavación. Los datos viven en Upgrades.ts (Store.ts); la partida en curso, en Progress.ts.

import Phaser from "phaser";
import { sfx } from "./Sfx";
import { BITS, PAINTS, UPGRADES, UpgId, effectLabel, save, vehicleKey } from "./Upgrades";
import { progress } from "./Progress";
import { ERAS, ERA_WORLDS, LAST_ERA, eraOf, shownEra } from "./Eras";
import { FONT, fs } from "./Fonts";

const W = 720, H = 1280;
const GOLD = 0xf2c94c, PANEL = 0x222c3a, SLOT = 0x131a24, EDGE = 0xa9bccf;
const RIG_S = 1.75, RIG_Y = 178;     // taladro de muestra: escala y arriba (80×202 → 140×354, la punta entra al agujero)
const HOLE_Y = 526;                  // y en pantalla del piso del hangar (fila HOLE_ROW del arte base_fondo)
const HOLE_ROW = 1400, BASE_ROWS = 1494;
const PLANET_Y = 46, COIN_Y = 136;
const css = (c: number) => "#" + c.toString(16).padStart(6, "0");
const PAINT_COLS = 6;   // pinturas por fila en el taller
const fmt = (n: number) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const txt = (size: number, color = "#ffffff", stroke = "#0a0e14") => ({
	fontFamily: FONT, fontStyle: "bold", fontSize: fs(size), color, stroke, strokeThickness: Math.round(size / 6)
});

interface UpgCard { id: UpgId; box: Phaser.GameObjects.Container; pips: Phaser.GameObjects.Graphics; price: Phaser.GameObjects.Text; coin: Phaser.GameObjects.Image; eff: Phaser.GameObjects.Text; }
interface SkinBtn { kind: "bit" | "paint"; id: string; box: Phaser.GameObjects.Container; ring: Phaser.GameObjects.Graphics; price: Phaser.GameObjects.Text; coin: Phaser.GameObjects.Image; check: Phaser.GameObjects.Text; lock: Phaser.GameObjects.Graphics; w: number; h: number; }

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
	private landed = false;              // el taladro ya aterrizó (antes de eso cae desde arriba)

	constructor() { super("Garage"); }

	create(data?: any) {
		this.carry = data && data.world ? data : null;
		this.cards = []; this.skins = []; this.rig = []; this.landed = false;
		if (this.carry && typeof this.carry.coins === "number") save.flush(this.carry.coins);
		// guardado: si se cierra aquí, al volver se retoma en el taller (con lo que pasa al mundo siguiente)
		const carry = this.carry;
		progress.setSource(carry ? () => ({ stage: "garage", carry: { ...carry, coins: save.get().coins } }) : null);
		progress.flush();
		this.coinShown = save.get().coins;
		sfx.attach(this);

		this.cameras.main.setBackgroundColor(0x15171c);
		if (this.textures.exists("loaderTile")) this.add.tileSprite(0, 0, W, H, "loaderTile").setOrigin(0, 0).setAlpha(0.18).setDepth(-3);
		this.buildHangar();
		const fade = this.add.graphics().setDepth(-1.4);
		fade.fillGradientStyle(0x15171c, 0x15171c, 0x15171c, 0x15171c, 0, 0, 0.95, 0.95);
		fade.fillRect(0, 528, W, H - 528);

		if (!this.textures.exists("gpx")) {
			const g = this.make.graphics({}, false); g.fillStyle(0xffffff, 1); g.fillRect(0, 0, 6, 6); g.generateTexture("gpx", 6, 6); g.destroy();
		}
		this.sparkle = this.add.particles(0, 0, "gpx", {
			speed: { min: 120, max: 320 }, lifespan: 520, scale: { start: 1.2, end: 0 }, gravityY: 500, emitting: false
		}).setDepth(50);

		this.buildEras();
		this.buildCoins();
		this.buildPreview();
		this.buildUpgrades();
		this.buildSkins();
		this.buildPlay();
		this.refresh();
		this.cameras.main.fadeIn(300, 0, 0, 0);
		this.dropRig();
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
		if (this.landed) this.rigBox.y = RIG_Y + Math.round(Math.sin(this.time.now / 450) * 2) * 3;
	}

	// ------------------------------------------------------------------ monedas

	private buildCoins() {
		this.textures.get("coinHud").setFilter(Phaser.Textures.FilterMode.NEAREST);
		this.coinIcon = this.add.image(0, COIN_Y - 2, "coinHud").setDepth(20).setScale(0.85);
		this.coinText = this.add.text(0, COIN_Y, fmt(this.coinShown), txt(48)).setOrigin(0, 0.5).setDepth(20);
		this.layoutCoins();
	}

	private layoutCoins() {
		const iw = this.coinIcon.displayWidth, total = iw + 14 + this.coinText.width, x0 = W / 2 - total / 2;
		this.coinIcon.setX(x0 + iw / 2); this.coinText.setX(x0 + iw + 14);
	}

	private bumpCoins() {
		this.tweens.killTweensOf(this.coinIcon); this.coinIcon.setScale(0.85);
		this.tweens.add({ targets: this.coinIcon, scale: 1.02, duration: 70, yoyo: true });
	}

	// ------------------------------------------------------------------ taladro de muestra

	private buildPreview() {
		this.rigBox = this.add.container(W / 2, RIG_Y).setDepth(-1.6);
		this.buildRig();
		// borde delantero del agujero del hangar: tapa la punta de la broca, como al empezar a excavar
		if (this.textures.exists("launchBaseFront")) {
			const s = W / this.textures.get("launchBase").getSourceImage().width;
			this.add.image(W / 2, HOLE_Y + (BASE_ROWS - HOLE_ROW) * s, "launchBaseFront").setOrigin(0.5, 1).setScale(s).setDepth(-1.5);
		} else {
			const plate = this.add.graphics().setDepth(-1.7);
			plate.fillStyle(0x000000, 0.35); plate.fillEllipse(W / 2, HOLE_Y + 8, 300, 40);
			plate.fillStyle(0x2a3444, 1); plate.fillEllipse(W / 2, HOLE_Y, 280, 34);
		}
	}

	/** Fondo: el hangar de lanzamiento (arte "launchBase"), con el piso a la altura de la punta del taladro. */
	private buildHangar() {
		if (!this.textures.exists("launchBase")) return;
		const img = this.add.image(W / 2, 0, "launchBase").setOrigin(0.5, 1).setDepth(-2);
		const s = W / img.width;
		img.setScale(s).setY(HOLE_Y + (BASE_ROWS - HOLE_ROW) * s);
		// los planetas y las monedas van encima: una sombra suave arriba para que se lean
		const top = this.add.graphics().setDepth(-1.8);
		top.fillGradientStyle(0x0b0e14, 0x0b0e14, 0x0b0e14, 0x0b0e14, 0.75, 0.75, 0, 0);
		top.fillRect(0, 0, W, 190);
	}

	// ------------------------------------------------------------------ eras (planetas)

	/** Fila de planetas: una por era. Hechas con ✔, la actual grande y brillando (con sus 4 mundos), las que vienen con candado. */
	private buildEras() {
		const world = this.carry ? this.carry.world : 1;
		const era = eraOf(world), cur = shownEra(era);
		const n = ERAS.length, GAP = 88, x0 = W / 2 - (GAP * (n - 1)) / 2, y = PLANET_Y;
		const panel = this.add.graphics().setDepth(18);
		panel.fillStyle(0x0b0e14, 0.6); panel.fillRoundedRect(x0 - 40, y - 34, GAP * (n - 1) + 80, 68, 34);
		panel.lineStyle(2, EDGE, 0.25); panel.strokeRoundedRect(x0 - 40, y - 34, GAP * (n - 1) + 80, 68, 34);
		// órbita que los une: dorada hasta la era actual
		const orbit = this.add.graphics().setDepth(19);
		for (let i = 0; i < n - 1; i++) {
			const a = x0 + i * GAP, b = a + GAP, done = i < cur;
			for (let x = a + 22; x < b - 22; x += 12) {
				orbit.fillStyle(done ? GOLD : 0x5a6474, done ? 0.95 : 0.7);
				orbit.fillCircle(x + 3, y, done ? 3 : 2.5);
			}
		}
		ERAS.forEach((info, i) => {
			const x = x0 + i * GAP, state = i < cur ? "done" : i === cur ? "now" : "locked";
			const r = state === "now" ? 27 : 19;
			if (state === "now") {
				const halo = this.add.graphics().setPosition(x, y).setDepth(19).setBlendMode(Phaser.BlendModes.ADD);
				halo.fillStyle(info.glow, 0.35); halo.fillCircle(0, 0, r + 12);
				halo.fillStyle(info.glow, 0.25); halo.fillCircle(0, 0, r + 6);
				this.tweens.add({ targets: halo, scale: 1.18, alpha: 0.5, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
			}
			const g = this.add.graphics().setPosition(x, y).setDepth(20);
			this.drawPlanet(g, i, r);
			if (state === "locked") {
				g.fillStyle(0x0b0e14, 0.62); g.fillCircle(0, 0, r + 1);
				// candado
				g.lineStyle(3, 0xcfd9e6, 0.9); g.beginPath(); g.arc(0, -3, 6, Math.PI, 0); g.strokePath();
				g.fillStyle(0xcfd9e6, 0.95); g.fillRoundedRect(-8, -3, 16, 12, 3);
				g.fillStyle(0x0b0e14, 1); g.fillRect(-1, 1, 2, 5);
			} else if (state === "done") {
				const ck = this.add.graphics().setPosition(x + 14, y + 13).setDepth(21);
				ck.fillStyle(0x0f3a1a, 1); ck.fillCircle(0, 0, 10);
				ck.fillStyle(0x4cc864, 1); ck.fillCircle(0, 0, 8);
				ck.lineStyle(3, 0xffffff, 1); ck.beginPath(); ck.moveTo(-4, 0); ck.lineTo(-1, 3); ck.lineTo(4, -3); ck.strokePath();
				if (this.carry?.newEra && i === cur - 1) {   // era recién terminada: el ✔ aparece de golpe
					ck.setScale(0);
					this.tweens.add({ targets: ck, scale: 1, delay: 450, duration: 380, ease: "Back.easeOut" });
				}
			} else {
				if (this.carry?.newEra) {   // era nueva: el planeta crece al entrar
					g.setScale(0.4);
					this.tweens.add({ targets: g, scale: 1, delay: 650, duration: 500, ease: "Back.easeOut", onComplete: () => sfx.play("discover") });
				}
				// nombre y los 4 mundos de la era (hechos / el siguiente)
				const laps = era - LAST_ERA;   // después de Cake se repite: CAKE 2, CAKE 3…
				const name = info.name.toUpperCase() + (laps > 0 ? ` ${laps + 1}` : "");
				this.add.text(x, y + r + 10, name, txt(17, css(info.planet[2]))).setOrigin(0.5, 0).setDepth(21);
				const k = (world - 1) % ERA_WORLDS;
				const pips = this.add.graphics().setDepth(21);
				for (let m = 0; m < ERA_WORLDS; m++) {
					const px = x - 27 + m * 18, py = y + r + 38;
					pips.fillStyle(m < k ? GOLD : m === k ? 0xffffff : 0x6a7484, 1);
					pips.fillCircle(px, py, m === k ? 5 : 4);
				}
			}
		});
	}

	/** Un planeta pixelado para cada era (radio r, centrado en 0,0). */
	private drawPlanet(g: Phaser.GameObjects.Graphics, era: number, r: number) {
		const [dk, md, lt] = ERAS[era].planet, glow = ERAS[era].glow;
		const u = r / 19;   // los detalles están pensados para r = 19
		if (era === 2) {   // Oro: anillo por detrás
			g.lineStyle(4 * u, 0x8a5a10, 1); g.strokeEllipse(0, 2 * u, r * 2.9, r * 0.9);
		}
		g.fillStyle(0x000000, 0.4); g.fillCircle(2 * u, 3 * u, r);
		g.fillStyle(dk, 1); g.fillCircle(0, 0, r);
		g.fillStyle(md, 1); g.fillCircle(-2 * u, -2 * u, r - 3 * u);
		if (era === 0) {          // continentes verdes sobre mar azul
			g.fillStyle(0x3a7ad0, 1); g.fillCircle(-2 * u, -2 * u, r - 3 * u);
			g.fillStyle(md, 1); g.fillCircle(-7 * u, -4 * u, 6 * u); g.fillCircle(5 * u, 5 * u, 5 * u); g.fillCircle(6 * u, -8 * u, 3 * u);
		} else if (era === 1) {   // Acero: cráteres y remaches
			g.fillStyle(dk, 1); g.fillCircle(-5 * u, 4 * u, 4 * u); g.fillCircle(6 * u, -3 * u, 3 * u); g.fillCircle(2 * u, 9 * u, 2 * u);
		} else if (era === 3) {   // Obsidiana: grietas que brillan
			g.lineStyle(2 * u, glow, 0.9); g.lineBetween(-9 * u, -2 * u, -1 * u, 3 * u); g.lineBetween(-1 * u, 3 * u, 4 * u, -6 * u); g.lineBetween(-1 * u, 3 * u, 3 * u, 10 * u);
		} else if (era === 4) {   // Estelar: destellos
			g.fillStyle(0xffffff, 1);
			for (const [sx, sy, sz] of [[-6, -5, 2], [5, 4, 1.5], [3, -9, 1.2], [-3, 8, 1.2]]) {
				g.fillRect((sx - sz * 2) * u, (sy - sz / 2) * u, sz * 4 * u, sz * u); g.fillRect((sx - sz / 2) * u, (sy - sz * 2) * u, sz * u, sz * 4 * u);
			}
		} else if (era === 5) {   // Marshmallow: bultos esponjosos
			g.fillStyle(lt, 1);
			for (const [bx, by, br] of [[-7, -6, 5], [3, -8, 4], [7, 2, 5], [-4, 5, 4]]) g.fillCircle(bx * u, by * u, br * u);
			g.fillStyle(0xff8cc0, 1); g.fillCircle(1 * u, -1 * u, 2 * u);
		} else if (era === 6) {   // Cake: crema que chorrea, chispitas y cereza arriba
			g.fillStyle(lt, 1);
			g.slice(0, 0, r, Math.PI, 0, false); g.fillPath();
			for (const [dx, dl] of [[-12, 6], [-4, 9], [5, 5], [12, 7]]) { g.fillRect((dx - 2) * u, -1, 4 * u, dl * u); g.fillCircle(dx * u, dl * u - 1, 2 * u); }
			const SPR = [0xff5a8a, 0x5ad0ff, 0xffd84a, 0x7ce07c];
			[[-8, -8], [0, -12], [8, -6], [-2, -4]].forEach(([sx, sy], k) => { g.fillStyle(SPR[k], 1); g.fillRect(sx * u, sy * u, 3 * u, 1.6 * u); });
			g.fillStyle(glow, 1); g.fillCircle(0, -r - 2 * u, 5 * u);
			g.fillStyle(0xffffff, 0.9); g.fillCircle(-2 * u, -r - 4 * u, 1.6 * u);
			g.lineStyle(2 * u, 0x3c7a2c, 1); g.lineBetween(1 * u, -r - 6 * u, 5 * u, -r - 11 * u);
		}
		// luz arriba a la izquierda
		g.fillStyle(0xffffff, 0.28); g.fillCircle(-r * 0.4, -r * 0.42, r * 0.32);
		if (era === 2) {   // Oro: el anillo por delante
			g.lineStyle(4 * u, glow, 1); g.beginPath();
			for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16; const ex = Math.cos(a) * r * 1.45, ey = 2 * u + Math.sin(a) * r * 0.45; k ? g.lineTo(ex, ey) : g.moveTo(ex, ey); }
			g.strokePath();
		}
	}

	/** Al entrar, el taladro llega cayendo desde arriba (viene del viaje anterior): sombra que crece, golpe, polvo y temblor. */
	private dropRig() {
		const RIG_H = 202 * RIG_S, FROM = -RIG_H - 120, DELAY = 280, FALL = 640;
		this.rigBox.setY(FROM);
		const shadow = this.add.ellipse(W / 2, HOLE_Y + 4, 220, 34, 0x000000, 0.45).setDepth(-1.65).setScale(0.15).setAlpha(0);
		this.tweens.add({ targets: shadow, scale: 1, alpha: 1, delay: DELAY, duration: FALL, ease: "Quad.easeIn" });
		this.tweens.add({
			targets: this.rigBox, y: RIG_Y, delay: DELAY, duration: FALL, ease: "Quad.easeIn",
			onComplete: () => {
				sfx.play("land");
				this.cameras.main.shake(320, 0.006);
				this.dust();
				// aplastón contra el piso y rebote, apoyado en la base (la punta no se despega del agujero)
				const squash = { k: 0 };
				this.tweens.add({
					targets: squash, k: 1, duration: 120, yoyo: true, ease: "Quad.easeOut",
					onUpdate: () => {
						const sy = 1 - 0.14 * squash.k;
						this.rigBox.setScale(1 + 0.1 * squash.k, sy).setY(RIG_Y + RIG_H * (1 - sy));
					},
					onComplete: () => {
						this.rigBox.setScale(1).setY(RIG_Y);
						this.tweens.add({
							targets: this.rigBox, y: RIG_Y - 18, duration: 130, yoyo: true, ease: "Quad.easeOut",
							onComplete: () => { this.rigBox.setY(RIG_Y); this.landed = true; }
						});
					}
				});
				this.tweens.add({ targets: shadow, alpha: 0, duration: 500, delay: 300, onComplete: () => shadow.destroy() });
			}
		});
	}

	/** Nube de polvo y piedritas a los lados de la base, y una onda en el piso. */
	private dust() {
		const y = HOLE_Y - 6;
		const puffs = [[W / 2 - 70, 195, 250], [W / 2 + 70, 290, 345]].map(([x, a0, a1]) => {
			const e = this.add.particles(0, 0, "gpx", {
				speed: { min: 90, max: 340 }, angle: { min: a0, max: a1 }, lifespan: { min: 500, max: 900 },
				scale: { start: 2.6, end: 0.4 }, alpha: { start: 0.85, end: 0 }, gravityY: 260,
				tint: [0xa8977c, 0x8a7b66, 0xc9b99a, 0x6e6252], emitting: false
			}).setDepth(-1.45);
			e.explode(22, x, y);
			return e;
		});
		const ring = this.add.ellipse(W / 2, HOLE_Y + 4, 200, 30).setStrokeStyle(4, 0xd8c8a8, 0.8).setDepth(-1.45);
		this.tweens.add({ targets: ring, scaleX: 2.6, scaleY: 1.8, alpha: 0, duration: 420, ease: "Quad.easeOut", onComplete: () => ring.destroy() });
		this.time.delayedCall(1200, () => puffs.forEach(e => e.destroy()));
	}

	private buildRig() {
		this.rig.forEach(r => r.destroy());
		const key = vehicleKey(this);
		const S = RIG_S;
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
			// blindaje: escudo de acero con remaches sobre la punta de una broca
			g.fillStyle(0x5b6068, 1); g.fillTriangle(-10, 14, 10, 14, 0, 34);
			g.fillStyle(c, 1);
			g.fillRoundedRect(-24, -30, 48, 30, 6); g.fillTriangle(-24, -2, 24, -2, 0, 28);
			g.fillStyle(0x2a3a4a, 0.55); g.fillRoundedRect(-3, -26, 6, 44, 3);
			g.fillStyle(0xffffff, 0.8);
			for (const [x, y] of [[-15, -21], [15, -21], [-12, 2], [12, 2]]) g.fillCircle(x, y, 3);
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
			{ kind: "paint", y: 1028, list: PAINTS },   // pinturas: botones chicos en 2 filas de PAINT_COLS
		];
		for (const row of rows) {
			// icono de la fila (broca / pincel), a la izquierda
			const small = row.kind === "paint";
			const ri = this.add.graphics().setPosition(52, row.y);
			ri.fillStyle(SLOT, 1); ri.fillCircle(0, 0, 30);
			if (row.kind === "bit") { ri.fillStyle(0xc9ced6, 1); ri.fillTriangle(-14, -14, 14, -14, 0, 20); }
			else {
				ri.fillStyle(0x8b5a2b, 1); ri.fillRect(-4, -2, 8, 22);
				ri.fillStyle(0xc9ced6, 1); ri.fillRect(-7, -9, 14, 8);
				ri.fillStyle(0xe0443a, 1); ri.fillTriangle(-7, -9, 7, -9, 0, -24);
			}
			const S = small ? 86 : 128, SH = small ? 68 : 112, GAP = small ? 8 : 10, x0 = 112, R = small ? 14 : 18;
			row.list.forEach((it, k) => {
				const col = small ? k % PAINT_COLS : k, line = small ? Math.floor(k / PAINT_COLS) : 0;
				const x = x0 + col * (S + GAP) + S / 2, y = small ? row.y - (SH + GAP) / 2 + line * (SH + GAP) : row.y;
				const bg = this.add.graphics();
				bg.fillStyle(PANEL, 1); bg.fillRoundedRect(-S / 2, -SH / 2, S, SH, R);
				const ring = this.add.graphics();
				const parts: Phaser.GameObjects.GameObject[] = [bg];
				if (row.kind === "bit") {
					// la broca de verdad, recortada del vehículo con esa pieza
					const img = this.add.image(0, -14, vehicleKey(this, it.id, "amarillo"), "broca_0").setScale(0.95).setOrigin(0.5, 0.82);
					img.setCrop(0, 126, 80, 76);
					parts.push(img);
				} else {
					const sw = this.add.graphics();
					sw.fillStyle(0x000000, 0.35); sw.fillCircle(2, -9, 19);
					sw.fillStyle(it.swatch, 1); sw.fillCircle(0, -11, 19);
					sw.fillStyle(0xffffff, 0.35); sw.fillCircle(-6, -17, 6);
					parts.push(sw);
				}
				const py = small ? 20 : 34;
				const coin = this.add.image(small ? -18 : -22, py, "coinHud").setScale(small ? 0.32 : 0.42);
				const price = this.add.text(small ? -6 : -6, py + 1, fmt(it.price), txt(small ? 19 : 24, "#f2c94c", "#3a2a05")).setOrigin(0, 0.5);
				const check = this.add.text(0, py, "✔", txt(small ? 22 : 30, "#7cf07c")).setOrigin(0.5);
				// bloqueada (broca cuya anterior aún no compraste): velo oscuro y candado, como los planetas
				const lock = this.add.graphics();
				lock.fillStyle(0x0b0e14, 0.62); lock.fillRoundedRect(-S / 2, -SH / 2, S, SH, R);
				lock.lineStyle(5, 0xcfd9e6, 0.9); lock.beginPath(); lock.arc(0, -8, 12, Math.PI, 0); lock.strokePath();
				lock.fillStyle(0xcfd9e6, 0.95); lock.fillRoundedRect(-17, -8, 34, 26, 5);
				lock.fillStyle(0x0b0e14, 1); lock.fillRect(-2, 0, 4, 10);
				parts.push(coin, price, check, lock, ring);
				const box = this.add.container(x, y, parts).setSize(S, SH).setInteractive({ useHandCursor: true });
				const btn: SkinBtn = { kind: row.kind, id: it.id, box, ring, price, coin, check, lock, w: S, h: SH };
				box.on("pointerdown", () => this.pickSkin(btn));
				this.skins.push(btn);
			});
		}
	}

	private pickSkin(b: SkinBtn) {
		if (save.equipped(b.kind) === b.id) return;
		const had = save.owns(b.kind, b.id);
		if (!had && !save.unlocked(b.kind, b.id)) return this.deny(b.box, b.price);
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
			const locked = !owned && !save.unlocked(b.kind, b.id);
			b.lock.setVisible(locked);
			b.coin.setVisible(!owned && !locked); b.price.setVisible(!owned && !locked);
			b.price.setColor(coins >= item.price ? "#f2c94c" : "#8a6f3a");
			b.check.setVisible(on);
			b.ring.clear();
			b.ring.lineStyle(on ? 5 : 3, on ? GOLD : EDGE, on ? 1 : 0.35);
			b.ring.strokeRoundedRect(-b.w / 2, -b.h / 2, b.w, b.h, b.w < 100 ? 14 : 18);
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
