// Garage — TALLER entre partidas: se gastan monedas en mejoras del taladro y en piezas estéticas.
// Se ve dentro del hangar de lanzamiento (el mismo de la superficie). Arriba, las eras como planetas.
// Aparece entre mundos (antes de empezar el siguiente). Diseño según el boceto de Pat (dic 2026): planetas arriba,
// pinturas en dos columnas a los lados del taladro, 4 tarjetas de mejoras, brocas abajo, "Mundo N" + anuncio (+200) y ajustes.
// Reparar: tocando el taladro (placa con llave, % y precio al costado): cada toque repara un tramo del casco por monedas, hasta 100 %.
// También se llega aquí remolcado si el casco llega a 0 (data.tow = la partida en curso): al salir se sigue en el mismo lugar.
// Primera visita: mini tutorial con manito + cartel corto (traducido): 1) tocar el taladro para repararlo (si está dañado
// y alcanza), 2) comprar una mejora (la más barata que alcance). No bloquea nada: "Excavar" sigue andando; si se va sin
// comprar, se repite en la próxima visita. Pasos guardados en Tutorial.ts ("repair", "upgrade").
// Nunca durante la excavación. Los datos viven en Upgrades.ts (Store.ts); la partida en curso, en Progress.ts.

import { t as tl, upper } from "./I18n";
import Phaser from "phaser";
import { sfx } from "./Sfx";
import { BITS, PAINTS, UPGRADES, UpgId, effectLabel, save, vehicleKey, adReward, fmtPrice, fmtCoins } from "./Upgrades";
import { HullSkin } from "./HullDamage";
import { progress } from "./Progress";
import { ERAS, PLANETS, locate } from "./Eras";
import { FONT, fs } from "./Fonts";
import { poki } from "./Poki";
import { tut } from "./Tutorial";
import { buildSettingsPanel, SETTINGS_W, SETTINGS_H } from "./SettingsPanel";
import { EXTRA, GAME_H, GAME_W, SIDE, FULL_W, centerView } from "./Screen";
import { buildRockSides } from "./RockSides";
import { ArmorShine } from "./ArmorShine";
import { daily } from "./Daily";
import { Parked, buildChestTextures, drawSwatch, runDailyChest } from "./DailyChest";

const W = GAME_W, H = GAME_H;
const DY = EXTRA;   // alto extra de esta pantalla (Screen.ts): el hangar queda arriba, lo de abajo baja
const GOLD = 0xf2c94c, CARD = 0x1a2230, EDGE = 0xa9bccf, COPPER = 0xa8692e, PIP = 0xf08a3c;
const RIG_S = 1.6, RIG_Y = 162;      // taladro de muestra: escala y arriba (80×202 → 128×323, entre las dos columnas de pinturas)
const HOLE_Y = 478;                  // y en pantalla del piso del hangar (fila HOLE_ROW del arte base_fondo)
const HOLE_ROW = 1400, BASE_ROWS = 1494;
const PLANET_Y = 50, COIN_Y = 134;
const REPAIR = { x: W / 2 + 112, y: 250, r: 26 };   // placa de la llave: al costado del taladro (se repara tocando el taladro)
const HULL_TOW_PATCH = 0.2;          // remolcado sin reparar: sale con un parche gratis hasta 20 %
const PLAY_WAIT = 5000;              // el botón de seguir se habilita a los 5 s de entrar al taller
const css = (c: number) => "#" + c.toString(16).padStart(6, "0");
const fmt = fmtCoins;
const txt = (size: number, color = "#ffffff", stroke = "#0a0e14") => ({
	fontFamily: FONT, fontStyle: "bold", fontSize: fs(size), color, stroke, strokeThickness: Math.round(size / 6)
});

interface UpgCard { id: UpgId; box: Phaser.GameObjects.Container; pips: Phaser.GameObjects.Graphics; price: Phaser.GameObjects.Text; coin: Phaser.GameObjects.Image; eff: Phaser.GameObjects.Text; }
interface SkinBtn { kind: "bit" | "paint"; id: string; box: Phaser.GameObjects.Container; ring: Phaser.GameObjects.Graphics; price: Phaser.GameObjects.Text; coin: Phaser.GameObjects.Image; check: Phaser.GameObjects.Image; lock: Phaser.GameObjects.Graphics; w: number; h: number; }

export default class Garage extends Phaser.Scene {

	private carry: any = null;           // datos del mundo siguiente (si venimos de un jefe final)
	private quit = false;                // llegó desde "Salir" en los ajustes del juego (no por casco roto)
	private tow: any = null;             // partida en curso (DigSnapshot) si llegamos remolcados por casco roto
	private world = 1;
	private hullSkin: HullSkin | null = null;
	private repairBtn!: Phaser.GameObjects.Container;
	private repairRing!: Phaser.GameObjects.Graphics;
	private repairPct!: Phaser.GameObjects.Text;
	private repairPrice!: Phaser.GameObjects.Text;
	private repairCoin!: Phaser.GameObjects.Image;
	private repairPill!: Phaser.GameObjects.Graphics;
	private repairWrench!: Phaser.GameObjects.Graphics;
	private repairHint: Phaser.GameObjects.GameObject[] = [];
	private upgHint: Phaser.GameObjects.GameObject[] = [];
	private tutBanner?: Phaser.GameObjects.Text;
	private tutStep: "" | "repair" | "upgrade" = "";
	private hullShown = 1;
	private coinText!: Phaser.GameObjects.Text;
	private coinIcon!: Phaser.GameObjects.Image;
	private coinShown = 0;
	private cards: UpgCard[] = [];
	private skins: SkinBtn[] = [];
	private rig: Phaser.GameObjects.Image[] = [];
	private rigBox!: Phaser.GameObjects.Container;
	private armorShine!: ArmorShine;
	private bitPhase = 0;
	private sparkle!: Phaser.GameObjects.Particles.ParticleEmitter;
	private landed = false;              // el taladro ya aterrizó (antes de eso cae desde arriba)
	private adBtn!: Phaser.GameObjects.Container;
	private adUsed = false;              // el anuncio con premio ya se vio en esta visita
	private adBusy = false;
	private coinPill!: Phaser.GameObjects.Graphics;
	private resume: any = null;          // partida en curso al llegar desde el arranque (bienvenida con cofre / monedas de ausencia)
	private welcome = false;             // se llegó aquí al abrir el juego (no entre mundos)
	private offline = 0;                 // monedas que trae el taladro "mientras no estabas"
	private parked: Parked[] = [];       // premios del cofre que esperan al taladro
	private raised: Phaser.GameObjects.Container[] = [];
	private touchAt = 0;

	constructor() { super("Garage"); }

	create(data?: any) {
		this.carry = data && data.world ? data : null;
		this.tow = data && data.tow ? data.tow : null;
		this.quit = !!data?.quit;
		this.welcome = !!data?.welcome;
		this.resume = data?.resume ?? null;
		this.offline = Math.max(0, Math.floor(data?.offline ?? 0));
		this.parked = []; this.raised = [];
		this.world = this.carry ? this.carry.world : this.tow ? this.tow.world : this.resume ? this.resume.world : 1;
		this.hullShown = save.hull();
		this.cards = []; this.skins = []; this.rig = []; this.repairHint = []; this.upgHint = []; this.tutBanner = undefined; this.tutStep = ""; this.landed = false; this.adUsed = false; this.adBusy = false;
		poki.gameplayStop();
		// Poki: llegó al taller y por qué (mundo superado, remolcado, salió desde ajustes, al abrir el juego)
		poki.measure("garage", this.carry ? "world" : this.tow ? (this.quit ? "quit" : "tow") : this.welcome ? "welcome" : "other", "visit");
		if (this.carry && typeof this.carry.coins === "number") save.flush(this.carry.coins);
		// guardado: si se cierra aquí, al volver se retoma en el taller (con lo que pasa al mundo siguiente)
		const carry = this.carry;
		const tow = this.tow ?? this.resume;
		progress.setSource(carry ? () => ({ stage: "garage", carry: { ...carry, coins: save.get().coins } })
			: tow ? () => ({ stage: "dig", dig: tow }) : null);
		progress.flush();
		this.coinShown = save.get().coins;
		sfx.attach(this);

		this.cameras.main.setBackgroundColor(0x15171c);
		centerView(this);
		if (this.textures.exists("loaderTile")) this.add.tileSprite(-SIDE, 0, FULL_W, H, "loaderTile").setOrigin(0, 0).setAlpha(0.18).setDepth(-3);
		this.buildHangar();
		const fade = this.add.graphics().setDepth(-1.4);
		fade.fillGradientStyle(0x15171c, 0x15171c, 0x15171c, 0x15171c, 0, 0, 0.9, 0.9);
		fade.fillRect(-SIDE, 600, FULL_W, H - 600);

		if (!this.textures.exists("gpx")) {
			const g = this.make.graphics({}, false); g.fillStyle(0xffffff, 1); g.fillRect(0, 0, 6, 6); g.generateTexture("gpx", 6, 6); g.destroy();
		}
		this.sparkle = this.add.particles(0, 0, "gpx", {
			speed: { min: 120, max: 320 }, lifespan: 520, scale: { start: 1.2, end: 0 }, gravityY: 500, emitting: false
		}).setDepth(50);

		buildChestTextures(this);
		this.buildEras();
		this.buildCoins();
		this.buildPreview();
		this.buildRepair();
		this.buildUpgrades();
		this.buildSkins();
		this.buildPlay();
		this.refresh();
		this.cameras.main.fadeIn(300, 0, 0, 0);
		// cofre diario: aparece ANTES de que caiga el taladro; al abrirlo (y cobrar) recién cae
		if ((!this.tow || this.quit) && daily.available()) {
			this.rigBox.setY(-2000);
			this.time.delayedCall(350, () => this.runChest());
		} else this.dropRig();
		if (process.env.NODE_ENV === "development") {
			(window as any).__garage = this;
			(window as any).__daily = daily;
			// dev: Y deja el cofre listo otra vez (Mayús+Y salta al día 7) y reabre el taller
			this.input.keyboard!.on("keydown-Y", (e: KeyboardEvent) => { daily.devReady(e.shiftKey ? 6 : undefined); this.scene.restart({ ...(data ?? {}) }); });
			// dev: C da 500 monedas, R borra el guardado (monedas, tienda y partida)
			this.input.keyboard!.on("keydown-C", () => { save.flush(save.get().coins + 500); this.refresh(); });
			this.input.keyboard!.on("keydown-R", () => { save.reset(); progress.reset(); this.scene.restart(this.carry ?? undefined); });
		}
	}

	update(_t: number, delta: number) {
		if (this.time.now > this.touchAt) { this.touchAt = this.time.now + 10000; daily.touch(); }
		this.armorShine.update(delta / 1000, save.level("tank"), { x: this.rigBox.x, y: this.rigBox.y + 202 * RIG_S * this.rigBox.scaleY, s: RIG_S * this.rigBox.scaleX }, this.landed);
		// capa de daño del taladro de muestra: se va limpiando al reparar
		const hull = save.hull();
		if (this.hullShown !== hull) {
			this.hullShown += (hull - this.hullShown) * Math.min(1, delta / 120);
			if (Math.abs(hull - this.hullShown) < 0.002) this.hullShown = hull;
			this.hullSkin?.set(this.hullShown);
		}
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

	// ------------------------------------------------------------------ cofre diario y bienvenida

	private runChest() {
		const parkY = RIG_Y + 270;   // sobre el cofre, donde va a quedar el cuerpo del taladro
		runDailyChest({
			scene: this, world: this.world,
			chestY: 660 + Math.round(DY / 3), stripY: 310, parkAt: { x: W / 2, y: parkY },
			coinTarget: () => ({ x: this.coinIcon.x, y: this.coinIcon.y }),
			addCoins: (n, x, y) => { save.flush(save.get().coins + n); sfx.play("pay"); this.flyCoins(x, y); this.refresh(); },
			paintPill: id => {
				const b = this.skins.find(k => k.kind === "paint" && k.id === id);
				if (!b) return null;
				b.box.setDepth(86); this.raised.push(b.box);
				return { x: b.box.x, y: b.box.y };
			},
			onPaint: id => {
				const b = this.skins.find(k => k.kind === "paint" && k.id === id);
				this.buildRig(); this.refresh();
				if (b) this.tweens.add({ targets: b.box, scale: 1.15, duration: 120, yoyo: true, repeat: 1 });
			},
			watchAd: async () => {
				const ok = poki.mode === "poki" ? await poki.rewarded() : await this.fakeAd();
				return ok;
			},
			adButtonBg: (w, h, r) => this.adButtonBg(w, h, r),
			greenButton: (w, h, r) => this.greenButton(w, h, r),
			raiseHud: on => {
				this.coinPill.setDepth(on ? 90 : 19); this.coinIcon.setDepth(on ? 91 : 20); this.coinText.setDepth(on ? 91 : 20);
				if (!on) { this.raised.forEach(b => b.setDepth(0)); this.raised = []; }
			},
		}).then(parked => {
			if (!this.scene.isActive()) return;
			this.parked = parked;
			this.dropRig();
		});
	}

	/** El taladro ya aterrizó: recoge lo que dejó el cofre y suelta las monedas de ausencia. */
	private afterLanding() {
		const cx = W / 2, cy = RIG_Y + 150;
		let wait = 0;
		this.parked.forEach((p, i) => {
			const o = p.obj as any;
			this.tweens.killTweensOf(o);
			this.tweens.add({
				targets: o, x: cx, y: cy, scale: 0.15, alpha: 0.6, delay: 120 + i * 140, duration: 380, ease: "Cubic.easeIn",
				onComplete: () => {
					o.destroy();
					this.sparkle.setParticleTint(p.kind === "hull" ? 0xffd27a : 0x8ff0ff); this.sparkle.explode(20, cx, cy);
					this.tweens.add({ targets: this.rigBox, scaleX: { from: 1.06, to: 1 }, scaleY: { from: 0.95, to: 1 }, duration: 220, ease: "Back.easeOut" });
					if (p.kind === "hull") { save.fullHull(); sfx.play("pay"); this.refreshRepair(); this.clearRepairHint(); }
					else sfx.play("discover");
				}
			});
			wait = 120 + i * 140 + 420;
		});
		this.parked = [];
		if (this.offline > 0) { const n = this.offline; this.offline = 0; this.time.delayedCall(wait + 200, () => this.spillOffline(n)); wait += 3200; }
		// mini tutorial del taller (después de que las monedas llegaron al contador)
		this.time.delayedCall(wait + 500, () => this.tutRepair());
	}

	// ------------------------------------------------------------------ mini tutorial del taller

	/** Paso 1: casco dañado y alcanza para un toque → cartel "¡TOCA PARA REPARAR!" + manito en el taladro. */
	private tutRepair() {
		if (!this.scene.isActive()) return;
		this.ensureTapHand();
		if (tut.done("repair") || save.hull() >= 0.999 || save.get().coins < save.repairPrice(this.world)) return this.tutUpgrade();
		this.tutStep = "repair";
		this.showTutBanner(tl("¡TOCA PARA REPARAR!"));
		this.repairHand();
	}

	/** Paso 2: alguna mejora alcanza → cartel "¡MEJORA TU TALADRO!" + tarjeta brillando + manito tocándola. */
	private tutUpgrade() {
		if (!this.scene.isActive()) return;
		this.tutStep = "";
		// ya compró mejoras antes de que existiera este paso: no hace falta enseñarle
		if (!tut.done("upgrade") && UPGRADES.some(u => save.level(u.id) > 0)) tut.mark("upgrade");
		if (tut.done("upgrade")) return this.hideTutBanner();
		const coins = save.get().coins;
		let best: UpgCard | null = null, bp = Infinity;
		for (const c of this.cards) {
			const p = save.nextPrice(c.id);
			if (p >= 0 && p <= coins && p < bp) { best = c; bp = p; }
		}
		if (!best || !this.textures.exists("tapHand")) return this.hideTutBanner();
		this.tutStep = "upgrade";
		this.showTutBanner(tl("¡MEJORA TU TALADRO!"));
		const { x, y } = best.box, CW = 310, CH = 126;
		const glow = this.add.graphics().setPosition(x, y).setDepth(39).setBlendMode(Phaser.BlendModes.ADD);
		glow.lineStyle(10, GOLD, 0.35); glow.strokeRoundedRect(-CW / 2 - 6, -CH / 2 - 6, CW + 12, CH + 12, 30);
		glow.lineStyle(4, 0xfff3a0, 1); glow.strokeRoundedRect(-CW / 2 - 2, -CH / 2 - 2, CW + 4, CH + 4, 27);
		this.tweens.add({ targets: glow, alpha: { from: 1, to: 0.25 }, duration: 520, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
		const hx = x + 70, hy = y + 6;
		const ring = this.add.circle(hx - 14, hy - 22, 26).setStrokeStyle(5, 0xffffff, 0.9).setDepth(40).setAlpha(0);
		const hand = this.add.image(hx, hy + 30, "tapHand").setOrigin(0.25, 0.05).setDepth(41).setAlpha(0);
		this.upgHint = [glow, hand, ring];
		this.tweens.add({ targets: hand, alpha: 1, y: hy, duration: 300 });
		this.tweens.add({
			targets: hand, y: hy + 10, scale: 0.9, duration: 220, yoyo: true, repeat: -1, repeatDelay: 500, delay: 400,
			onYoyo: () => { ring.setAlpha(1).setScale(0.6); this.tweens.add({ targets: ring, scale: 1.3, alpha: 0, duration: 380 }); }
		});
	}

	/** La manito se dibuja en DigTest; si se abrió el juego directo en el taller todavía no existe: se dibuja igual aquí. */
	private ensureTapHand() {
		if (this.textures.exists("tapHand")) return;
		const tex = this.textures.createCanvas("tapHand", 56, 56);
		if (!tex) return;
		const ctx = tex.getContext();
		const rows = [".....oo.......", "....owwo......", "....owwo......", "....owwo......", "....owwooo....", "....owwowwooo.",
			".oo.owwowwowwo", "owwoowwwwwwwwo", "owwwowwwwwwwwo", ".owwwwwwwwwwwo", "..owwwwwwwwwwo", "...owwwwwwwwo.", "....owwwwwwo..", "....oooooooo.."];
		rows.forEach((row, y) => [...row].forEach((ch, x) => {
			if (ch === ".") return;
			ctx.fillStyle = ch === "o" ? "#1a1a1a" : "#ffffff"; ctx.fillRect(x * 4, y * 4, 4, 4);
		}));
		tex.refresh();
		tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
	}

	private clearUpgHint() {
		this.upgHint.forEach(o => { this.tweens.killTweensOf(o); o.destroy(); });
		this.upgHint = [];
	}

	/** Cartel grande y corto (como "MATCH FOR SPEED!") entre el taladro y las tarjetas de mejoras. */
	private showTutBanner(label: string) {
		const y = 512 + Math.round(DY / 3) - 34;
		const old = this.tutBanner;
		if (old) { this.tweens.killTweensOf(old); old.destroy(); }
		const t = this.add.text(W / 2, y, label, {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(44), color: "#ffe066", stroke: "#0a0e14", strokeThickness: 10, align: "center",
		}).setOrigin(0.5).setDepth(45);
		t.setShadow(0, 5, "#000000", 0, true, true);
		if (t.width > W - 40) t.setScale((W - 40) / t.width);
		const s1 = t.scaleX;
		t.setScale(s1 * 2.2).setAlpha(0);
		this.tweens.add({ targets: t, scale: s1, alpha: 1, duration: 320, ease: "Back.easeOut" });
		this.tweens.add({ targets: t, y: y - 6, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut", delay: 320 });
		this.tutBanner = t;
	}

	private hideTutBanner() {
		const t = this.tutBanner;
		if (!t) return;
		this.tutBanner = undefined;
		this.tweens.killTweensOf(t);
		this.tweens.add({ targets: t, scale: t.scaleX * 1.5, alpha: 0, y: t.y - 30, duration: 380, ease: "Cubic.easeOut", onComplete: () => t.destroy() });
	}

	/** "Mientras no estabas": el taladro suelta una pila de monedas que juntó solo y vuelan al contador. */
	private spillOffline(n: number) {
		const cx = W / 2, cy = RIG_Y + 210, floor = HOLE_Y - 10;
		const N = Phaser.Math.Clamp(8 + Math.round(Math.log10(Math.max(10, n)) * 4), 10, 24);
		sfx.play("bossDrop");
		this.tweens.add({ targets: this.rigBox, scaleX: { from: 1.08, to: 1 }, scaleY: { from: 0.92, to: 1 }, duration: 260, ease: "Back.easeOut" });
		const coins: Phaser.GameObjects.Image[] = [];
		for (let i = 0; i < N; i++) {
			const side = i % 2 ? 1 : -1;
			const tx = cx + side * Phaser.Math.Between(90, 210), ty = floor - Phaser.Math.Between(0, 26);
			const c = this.add.image(cx + side * 30, cy, "coinHud").setScale(0.45).setDepth(30);
			coins.push(c);
			const peak = Math.min(cy, ty) - Phaser.Math.Between(80, 170);
			const p = { t: 0 };
			this.tweens.add({
				targets: p, t: 1, delay: i * 35, duration: 520, ease: "Linear",
				onUpdate: () => {
					const t = p.t, x0 = cx + side * 30;
					c.x = x0 + (tx - x0) * t;
					c.y = (1 - t) * (1 - t) * cy + 2 * (1 - t) * t * peak + t * t * ty;
					c.angle = t * 360 * side;
				},
				onComplete: () => { c.setAngle(0); if (i % 3 === 0) sfx.play("coin"); }
			});
		}
		// un rato en el piso (la pila) y después todas al contador
		const to = { x: this.coinIcon.x, y: this.coinIcon.y };
		this.time.delayedCall(N * 35 + 1300, () => {
			let first = true;
			coins.forEach((c, i) => this.tweens.add({
				targets: c, x: to.x, y: to.y, scale: 0.6, delay: i * 40, duration: 520, ease: "Cubic.easeIn",
				onComplete: () => {
					c.destroy(); this.bumpCoins(); sfx.play("coin");
					if (first) { first = false; save.flush(save.get().coins + n); this.refresh(); }
				}
			}));
		});
	}

	// ------------------------------------------------------------------ monedas

	private buildCoins() {
		this.textures.get("coinHud").setFilter(Phaser.Textures.FilterMode.NEAREST);
		if (this.textures.exists("checkIcon")) this.textures.get("checkIcon").setFilter(Phaser.Textures.FilterMode.NEAREST);
		this.coinIcon = this.add.image(0, COIN_Y - 2, "coinHud").setDepth(20).setScale(0.7);
		this.coinPill = this.add.graphics().setDepth(19);
		this.coinText = this.add.text(0, COIN_Y, fmt(this.coinShown), txt(40)).setOrigin(0, 0.5).setDepth(20);
		this.layoutCoins();
	}

	private layoutCoins() {
		const iw = this.coinIcon.displayWidth, total = iw + 14 + this.coinText.width, x0 = W / 2 - total / 2;
		this.coinIcon.setX(x0 + iw / 2); this.coinText.setX(x0 + iw + 14);
		this.coinPill.clear();
		this.coinPill.fillStyle(0x0b0e14, 0.8); this.coinPill.fillRoundedRect(x0 - 16, COIN_Y - 24, total + 36, 48, 24);
		this.coinPill.lineStyle(2, EDGE, 0.5); this.coinPill.strokeRoundedRect(x0 - 16, COIN_Y - 24, total + 36, 48, 24);
	}

	private bumpCoins() {
		this.tweens.killTweensOf(this.coinIcon); this.coinIcon.setScale(0.7);
		this.tweens.add({ targets: this.coinIcon, scale: 0.86, duration: 70, yoyo: true });
	}

	// ------------------------------------------------------------------ taladro de muestra

	private buildPreview() {
		this.rigBox = this.add.container(W / 2, RIG_Y).setDepth(-1.6);
		this.armorShine = new ArmorShine(this, -1.55);   // brillitos del Blindaje sobre la broca de muestra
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
		buildRockSides(this, H, -2.5);   // pantallas anchas: a los lados, solo capas de roca (Pat)
		// los planetas y las monedas van encima: una sombra suave arriba para que se lean
		const top = this.add.graphics().setDepth(-1.8);
		top.fillGradientStyle(0x0b0e14, 0x0b0e14, 0x0b0e14, 0x0b0e14, 0.75, 0.75, 0, 0);
		top.fillRect(-SIDE, 0, FULL_W, 190);
	}

	// ------------------------------------------------------------------ eras (planetas)

	/** Fila de planetas (Pat, 20 dic): los 4 planetas del juego, cada uno con sus mundos. Hechos con ✔, el actual grande
	 *  y brillando (con un puntito por mundo), los que vienen con candado. Desde la 2.ª era el juego se repite: "ESTELAR 2". */
	private buildEras() {
		const world = this.world;
		const at = locate(world), cur = at.planet, era = at.lap;
		const n = PLANETS.length, GAP = 140, x0 = W / 2 - (GAP * (n - 1)) / 2, y = PLANET_Y;
		const panel = this.add.graphics().setDepth(18);
		panel.fillStyle(0x0b0e14, 0.82); panel.fillRoundedRect(x0 - 46, y - 38, GAP * (n - 1) + 92, 76, 38);
		panel.lineStyle(3, EDGE, 0.7); panel.strokeRoundedRect(x0 - 46, y - 38, GAP * (n - 1) + 92, 76, 38);
		// órbita que los une: dorada hasta la era actual
		const orbit = this.add.graphics().setDepth(19);
		for (let i = 0; i < n - 1; i++) {
			const a = x0 + i * GAP, b = a + GAP, done = i < cur;
			for (let x = a + 22; x < b - 22; x += 12) {
				orbit.fillStyle(done ? GOLD : 0x5a6474, done ? 0.95 : 0.7);
				orbit.fillCircle(x + 3, y, done ? 3 : 2.5);
			}
		}
		PLANETS.forEach((info, i) => {
			const x = x0 + i * GAP, state = i < cur ? "done" : i === cur ? "now" : "locked";
			const r = state === "now" ? 27 : 19;
			if (state === "now") {
				const halo = this.add.graphics().setPosition(x, y).setDepth(19).setBlendMode(Phaser.BlendModes.ADD);
				halo.fillStyle(info.glow, 0.35); halo.fillCircle(0, 0, r + 12);
				halo.fillStyle(info.glow, 0.25); halo.fillCircle(0, 0, r + 6);
				this.tweens.add({ targets: halo, scale: 1.18, alpha: 0.5, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
			}
			const g = this.add.graphics().setPosition(x, y).setDepth(20);
			this.drawPlanet(g, info.look, r);
			if (state === "locked") {
				g.fillStyle(0x0b0e14, 0.62); g.fillCircle(0, 0, r + 1);
				// candado
				g.lineStyle(3, 0xcfd9e6, 0.9); g.beginPath(); g.arc(0, -3, 6, Math.PI, 0); g.strokePath();
				g.fillStyle(0xcfd9e6, 0.95); g.fillRoundedRect(-8, -3, 16, 12, 3);
				g.fillStyle(0x0b0e14, 1); g.fillRect(-1, 1, 2, 5);
			} else if (state === "done") {
				const ck = this.add.image(x + 13, y + 12, "checkIcon").setDepth(21).setScale(0.75);
				if (this.carry?.newEra && i === cur - 1) {   // era recién terminada: el ✔ aparece de golpe
					ck.setScale(0);
					this.tweens.add({ targets: ck, scale: 1, delay: 450, duration: 380, ease: "Back.easeOut" });
				}
			} else {
				if (this.carry?.newEra) {   // era nueva: el planeta crece al entrar
					g.setScale(0.4);
					this.tweens.add({ targets: g, scale: 1, delay: 650, duration: 500, ease: "Back.easeOut", onComplete: () => sfx.play("discover") });
				}
				// nombre y los mundos del planeta (hechos / el actual)
				const name = upper(tl(info.name)) + (era > 0 ? ` ${era + 1}` : "");   // era nueva: el juego se repite (ESTELAR 2…)
				this.add.text(x, y + r + 6, name, txt(15, css(info.planet[2]))).setOrigin(0.5, 0).setDepth(21);
				const k = at.idx, count = info.worlds.length;
				const pips = this.add.graphics().setDepth(21);
				const step = 18;
				for (let m = 0; m < count; m++) {
					const px = x - step * (count - 1) / 2 + m * step, py = y + r + 30;
					pips.fillStyle(m < k ? GOLD : m === k ? 0xffffff : 0x6a7484, 1);
					pips.fillCircle(px, py, m === k ? 4 : 3);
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
							onComplete: () => { this.rigBox.setY(RIG_Y); this.landed = true; this.afterLanding(); }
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
		// capa de daño del casco encima de la pintura
		this.hullSkin?.destroy();
		this.hullSkin = new HullSkin(this, this.rigBox, this.rig.slice(1));
		this.hullSkin.set(this.hullShown);
	}

	// ------------------------------------------------------------------ reparar el casco

	/**
	 * Se repara tocando el propio taladro (Pat: el botón tapaba la punta). Con el casco dañado aparece al costado
	 * una placa chica con una llave, el % del casco y el precio de un tramo (HULL_REPAIR_STEP); la primera vez,
	 * la manito toca el taladro. Cada toque: chispas de soldadura donde se tocó, "-precio" flotando y el daño se limpia.
	 */
	private buildRepair() {
		// zona tocable: el cuerpo del taladro de muestra (sin la punta, que tapa el borde del agujero)
		const zone = this.add.zone(W / 2, RIG_Y + 8 + 128, 150, 256).setDepth(14).setInteractive({ useHandCursor: true });
		zone.on("pointerdown", (p: Phaser.Input.Pointer) => this.repairOnce(p.worldX, p.y));
		// placa al costado derecho, entre el taladro y la columna de pinturas
		const { x, y, r } = REPAIR;
		const bg = this.add.graphics();
		bg.fillStyle(0x000000, 0.45); bg.fillCircle(2, 4, r + 4);
		bg.fillStyle(0x0b0e14, 0.92); bg.fillCircle(0, 0, r + 4);
		bg.fillStyle(0x2a3442, 1); bg.fillCircle(0, 0, r - 4);
		this.repairRing = this.add.graphics();
		this.repairWrench = this.add.graphics().setScale(0.55);
		this.drawWrench(this.repairWrench);
		this.repairPct = this.add.text(0, r + 14, "", txt(18, "#ffffff", "#0b0e14")).setOrigin(0.5);
		this.repairPill = this.add.graphics();
		this.repairCoin = this.add.image(0, r + 42, "coinHud").setScale(0.32);
		this.repairPrice = this.add.text(0, r + 43, "", txt(18, "#f2c94c", "#3a2a05")).setOrigin(0, 0.5);
		this.repairBtn = this.add.container(x, y, [bg, this.repairRing, this.repairWrench, this.repairPct, this.repairPill, this.repairCoin, this.repairPrice])
			.setDepth(15).setSize(r * 2 + 8, r * 2 + 70)
			.setInteractive({ useHandCursor: true });
		this.repairBtn.on("pointerdown", () => this.repairOnce());
		this.tweens.add({ targets: this.repairWrench, angle: { from: -12, to: 12 }, duration: 600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
		this.tweens.add({ targets: this.repairBtn, y: y - 6, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
		this.refreshRepair();
		// primera vez con el casco dañado: la manito toca el taladro (mini tutorial, cuando el taladro ya aterrizó)
	}

	/** Manito que toca el taladro un par de veces (pista de "tócalo para repararlo"). */
	private repairHand() {
		if (tut.done("repair") || save.hull() >= 0.999 || !this.textures.exists("tapHand")) return;
		const hx = W / 2 + 20, hy = RIG_Y + 150;
		const ring = this.add.circle(hx - 14, hy - 22, 26).setStrokeStyle(5, 0xffffff, 0.9).setDepth(40).setAlpha(0);
		const hand = this.add.image(hx, hy + 30, "tapHand").setOrigin(0.25, 0.05).setDepth(41).setAlpha(0);
		this.repairHint = [hand, ring];
		this.tweens.add({ targets: hand, alpha: 1, y: hy, duration: 300 });
		this.tweens.add({
			targets: hand, y: hy + 10, scale: 0.9, duration: 220, yoyo: true, repeat: -1, repeatDelay: 500, delay: 400,
			onYoyo: () => { ring.setAlpha(1).setScale(0.6); this.tweens.add({ targets: ring, scale: 1.3, alpha: 0, duration: 380 }); }
		});
	}

	private clearRepairHint() {
		this.repairHint.forEach(o => { this.tweens.killTweensOf(o); o.destroy(); });
		this.repairHint = [];
	}

	/** Llave inglesa en diagonal (cabeza abierta arriba a la derecha). */
	private drawWrench(g: Phaser.GameObjects.Graphics) {
		g.clear();
		const shaft = (c: number, w: number) => {
			g.lineStyle(w, c, 1); g.lineBetween(-16, 16, 9, -9);
		};
		shaft(0x0b0e14, 13); shaft(0xf2a640, 8);
		g.fillStyle(0x0b0e14, 1); g.fillCircle(12, -12, 13);
		g.fillStyle(0xf2a640, 1); g.fillCircle(12, -12, 10);
		g.fillStyle(0x2a3442, 1); g.fillRect(12, -26, 9, 13);              // boca abierta
		g.fillStyle(0x0b0e14, 1); g.fillCircle(-16, 16, 7);
		g.fillStyle(0xf2a640, 1); g.fillCircle(-16, 16, 4.5);
		g.fillStyle(0x2a3442, 1); g.fillCircle(-16, 16, 2);
	}

	/** Placa de la llave: aro con la vida del casco, % y precio. Con el casco entero no se ve. */
	private refreshRepair() {
		if (!this.repairBtn) return;
		const hp = save.hull(), full = hp >= 0.999, price = save.repairPrice(this.world), coins = save.get().coins;
		const { r } = REPAIR;
		if (full && this.repairBtn.visible) {
			this.tweens.add({ targets: this.repairBtn, scale: 0, alpha: 0, duration: 220, ease: "Back.easeIn", onComplete: () => this.repairBtn.setVisible(false) });
		} else if (!full) this.repairBtn.setVisible(true).setAlpha(1).setScale(1);
		const g = this.repairRing;
		g.clear();
		g.lineStyle(5, 0x161b22, 1); g.strokeCircle(0, 0, r);
		const col = hp > 0.5 ? 0x7cf07c : hp > 0.25 ? 0xffb347 : 0xff3b30;
		if (hp > 0.001) {
			g.lineStyle(5, col, 1); g.beginPath();
			g.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, hp)); g.strokePath();
		}
		this.repairPct.setText(`${Math.round(hp * 100)}%`);
		this.repairPrice.setText(fmtPrice(price)).setColor(coins >= price ? "#f2c94c" : "#8a6f3a");
		const iw = this.repairCoin.displayWidth + 4, tw = iw + this.repairPrice.width, x0 = -tw / 2, py = r + 42;
		this.repairCoin.setX(x0 + this.repairCoin.displayWidth / 2);
		this.repairPrice.setX(x0 + iw);
		this.repairPill.clear();
		this.repairPill.fillStyle(0x0b0e14, 0.85); this.repairPill.fillRoundedRect(x0 - 10, py - 14, tw + 20, 28, 14);
	}

	/** Un toque (en el taladro o en la placa): +HULL_REPAIR_STEP de casco por monedas, con chispas de soldadura. */
	private repairOnce(px?: number, py?: number) {
		if (save.hull() >= 0.999) {
			// casco entero: el taladro solo rebota un poco
			if (this.landed) this.tweens.add({ targets: this.rigBox, scaleX: { from: 1.03, to: 1 }, scaleY: { from: 0.98, to: 1 }, duration: 160 });
			return;
		}
		if (!save.repairHull(this.world)) return this.deny(this.repairBtn, this.repairPrice);
		const price = save.repairPrice(this.world);
		tut.mark("repair");
		this.clearRepairHint();
		if (this.tutStep === "repair") { this.tutStep = ""; this.hideTutBanner(); this.time.delayedCall(900, () => this.tutUpgrade()); }
		sfx.play("pay");
		this.time.delayedCall(90, () => sfx.play("merge", Math.round(save.hull() * 4)));
		this.bumpCoins();
		this.tweens.add({ targets: this.repairWrench, angle: { from: -70, to: 0 }, duration: 240, ease: "Back.easeOut" });
		// chispas de soldadura donde se tocó (o en un punto del casco) y el taladro se "asienta"
		const sx = px ?? W / 2 + Phaser.Math.Between(-50, 50), sy = py ?? RIG_Y + Phaser.Math.Between(30, 200);
		this.sparkle.setParticleTint(0xffd27a); this.sparkle.explode(14, sx, sy);
		this.sparkle.setParticleTint(0xffffff); this.sparkle.explode(6, sx, sy);
		const flash = this.add.circle(sx, sy, 16, 0xfff3c0, 0.9).setDepth(49).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: flash, scale: 2.2, alpha: 0, duration: 200, onComplete: () => flash.destroy() });
		// costo flotando
		const cost = this.add.text(sx, sy - 10, `-${fmtPrice(price)}`, txt(26, "#f2c94c", "#3a2a05")).setOrigin(0.5).setDepth(50);
		this.tweens.add({ targets: cost, y: sy - 70, alpha: 0, duration: 800, ease: "Cubic.easeOut", onComplete: () => cost.destroy() });
		if (this.landed) this.tweens.add({ targets: this.rigBox, scaleX: { from: 1.04, to: 1 }, scaleY: { from: 0.97, to: 1 }, duration: 200, ease: "Back.easeOut" });
		this.refresh();
	}

	// ------------------------------------------------------------------ mejoras

	private buildUpgrades() {
		// 2×2 tarjetas grandes (como el boceto): icono en su marco a la izquierda, nombre + efecto, barra de niveles y precio
		const CW = 310, CH = 126, GX = 14, GY = 14, X0 = (W - CW * 2 - GX) / 2, Y0 = 512 + Math.round(DY / 3);
		UPGRADES.forEach((u, k) => {
			const x = X0 + (k % 2) * (CW + GX) + CW / 2, y = Y0 + Math.floor(k / 2) * (CH + GY) + CH / 2;
			const L = -CW / 2, T = -CH / 2;
			const bg = this.add.graphics();
			bg.fillStyle(0x000000, 0.45); bg.fillRoundedRect(L + 4, T + 6, CW, CH, 26);
			bg.fillStyle(CARD, 1); bg.fillRoundedRect(L, T, CW, CH, 26);
			bg.lineStyle(3, EDGE, 0.75); bg.strokeRoundedRect(L, T, CW, CH, 26);
			// marco del icono (borde cobre, como el boceto)
			bg.lineStyle(3, COPPER, 1); bg.strokeRoundedRect(L + 16, T + 12, 66, CH - 24, 22);
			let icon: Phaser.GameObjects.Graphics | Phaser.GameObjects.Image;
			if (u.id === "luck" && this.textures.exists("laserIcon")) {
				// láser: icono dibujado por Pat
				icon = this.add.image(L + 49, 0, "laserIcon").setDisplaySize(62, 62);
			} else {
				icon = this.add.graphics().setPosition(L + 49, 0).setScale(0.78);
				this.drawUpgIcon(icon, u.id, u.color);
			}
			const name = this.add.text(L + 96, T + 12, tl(u.name), txt(24, "#ffffff")).setOrigin(0, 0);
			const eff = this.add.text(-L - 16, T + 12, "", txt(24, "#ffffff")).setOrigin(1, 0);
			const pips = this.add.graphics().setPosition(L + 98, T + 56);
			const coin = this.add.image(L + 112, T + 100, "coinHud").setScale(0.5);
			const price = this.add.text(L + 132, T + 101, "", txt(30, "#f2c94c", "#3a2a05")).setOrigin(0, 0.5);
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
			// blindaje: broca (como Potencia) con un escudo delante y destellos (los brillitos que se ven en la broca)
			g.fillStyle(0xc9ced6, 1); g.fillTriangle(-26, -26, 10, -26, -8, 28);
			g.fillStyle(0x5b6068, 1);
			for (let k = 0; k < 4; k++) { const y = -20 + k * 10, w = 16 - k * 4; g.fillTriangle(-8 - w, y, -8 + w, y - 4, -8 + w, y + 1); }
			g.fillStyle(0x5b6068, 1); g.fillRoundedRect(-30, -36, 44, 11, 4);
			// escudo
			const sx = 12, sy = 4;
			g.fillStyle(0x0b0e14, 1); g.fillRoundedRect(sx - 17, sy - 19, 34, 20, 5); g.fillTriangle(sx - 17, sy - 1, sx + 17, sy - 1, sx, sy + 24);
			g.fillStyle(c, 1); g.fillRoundedRect(sx - 14, sy - 16, 28, 17, 4); g.fillTriangle(sx - 14, sy, sx + 14, sy, sx, sy + 19);
			g.fillStyle(0xffffff, 0.55); g.fillRoundedRect(sx - 11, sy - 13, 9, 12, 3);
			// destellos
			const star = (x: number, y: number, r: number, col: number) => {
				g.fillStyle(col, 1);
				g.fillTriangle(x - r, y, x + r, y, x, y - r * 2.2); g.fillTriangle(x - r, y, x + r, y, x, y + r * 2.2);
				g.fillTriangle(x, y - r, x, y + r, x - r * 2.2, y); g.fillTriangle(x, y - r, x, y + r, x + r * 2.2, y);
			};
			star(-20, 8, 3, 0xff9ad5); star(28, -24, 3.5, 0x9fe8ff); star(-2, -10, 2.5, 0xfff3a0);
		} else if (id === "heat") {
			// termómetro + copo (enfría)
			g.fillStyle(0xeef1f5, 1); g.fillRoundedRect(-18, -30, 16, 44, 8); g.fillCircle(-10, 18, 13);
			g.fillStyle(0xff5a4a, 1); g.fillRect(-13, -6, 6, 22); g.fillCircle(-10, 18, 8);
			g.lineStyle(4, c, 1);
			for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; g.lineBetween(16 - Math.cos(a) * 13, -6 - Math.sin(a) * 13, 16 + Math.cos(a) * 13, -6 + Math.sin(a) * 13); }
		} else {
			// láser: cañón arriba y rayo rosa hacia abajo, con destello en la punta
			g.fillStyle(c, 0.35); g.fillRect(-11, -10, 22, 44);
			g.fillStyle(c, 1); g.fillRect(-6, -10, 12, 44);
			g.fillStyle(0xffffff, 1); g.fillRect(-2, -10, 4, 44);
			g.fillStyle(0x6f7a8c, 1); g.fillRoundedRect(-18, -36, 36, 22, 5);
			g.fillStyle(0xb9c3d1, 1); g.fillRoundedRect(-18, -36, 36, 8, 4);
			g.fillStyle(0x2b313c, 1); g.fillRect(-10, -16, 20, 7);
			g.fillStyle(0xffffff, 1);
			g.fillTriangle(0, 22, -14, 34, 14, 34); g.fillStyle(c, 1); g.fillCircle(0, 32, 6);
		}
	}

	private buyUpgrade(card: UpgCard) {
		const p = save.nextPrice(card.id);
		if (p < 0) return;
		if (!save.buyLevel(card.id)) return this.deny(card.box, card.price);
		poki.measure("upgrade", card.id, "buy");
		tut.mark("upgrade");
		if (this.upgHint.length || this.tutStep === "upgrade") { this.tutStep = ""; this.clearUpgHint(); this.hideTutBanner(); }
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
		// PINTURAS: dos columnas a los lados del taladro. Cada una es una píldora con el precio y una "tapa" del color
		// hacia el taladro (izquierda: precio | color · derecha: color | precio).
		// 8 filas (12 a la venta + 4 exclusivas del cofre diario, que van al final)
		const PW = 176, PH = 42, GAP = 44, Y0 = 180, CAP = 58;
		PAINTS.forEach((it, k) => {
			const right = k % 2 === 1, line = Math.floor(k / 2);
			const x = right ? W - 30 - PW / 2 : 30 + PW / 2, y = Y0 + line * GAP;
			const bg = this.add.graphics();
			bg.fillStyle(0x000000, 0.4); bg.fillRoundedRect(-PW / 2 + 3, -PH / 2 + 4, PW, PH, PH / 2);
			bg.fillStyle(CARD, 0.96); bg.fillRoundedRect(-PW / 2, -PH / 2, PW, PH, PH / 2);
			const cx = right ? -PW / 2 + CAP / 2 : PW / 2 - CAP / 2;   // centro de la tapa de color
			bg.fillStyle(it.swatch, 1); bg.fillRoundedRect(cx - CAP / 2, -PH / 2, CAP, PH, PH / 2);
			if (it.exclusive) this.exclusiveCap(bg, it.id, cx, CAP, PH);
			bg.fillStyle(0xffffff, 0.22); bg.fillRoundedRect(cx - CAP / 2 + 8, -PH / 2 + 5, CAP - 16, 10, 5);
			bg.lineStyle(3, 0xdfe6ee, 0.9); bg.strokeRoundedRect(cx - CAP / 2, -PH / 2, CAP, PH, PH / 2);
			// pincel en la tapa
			bg.fillStyle(0xffffff, 0.95);
			bg.fillRect(cx - 3, -14, 6, 9); bg.fillRect(cx - 9, -6, 18, 5); bg.fillRect(cx - 9, -1, 18, 11);
			bg.fillStyle(it.swatch, 1); bg.fillRect(cx - 4, 3, 2, 7); bg.fillRect(cx + 2, 3, 2, 7);
			const tx = right ? -PW / 2 + CAP + 12 : -PW / 2 + 16;   // zona del precio
			const coin = this.add.image(tx + 12, 0, "coinHud").setScale(0.36);
			const price = this.add.text(tx + 28, 1, fmtPrice(it.price), txt(21, "#ffffff")).setOrigin(0, 0.5);
			const check = this.add.image(tx + 46, 0, "checkIcon").setScale(1.35);
			// Pat (21 dic): colores gratis, se abren de a uno (uno por visita al taller, en orden).
			// Cerrado: velo oscuro + candado. El que toca abrir: candado dorado abierto que late.
			const lock = this.add.graphics();
			const ring = this.add.graphics();
			const parts: Phaser.GameObjects.GameObject[] = [bg, coin, price, check, lock, ring];
			if (!it.exclusive) {
				const lx = tx + 40;
				lock.fillStyle(0x0b0e14, 0.6); lock.fillRoundedRect(-PW / 2, -PH / 2, PW, PH, PH / 2);
				lock.lineStyle(4, 0xcfd9e6, 0.9); lock.beginPath(); lock.arc(lx, -5, 8, Math.PI, 0); lock.strokePath();
				lock.fillStyle(0xcfd9e6, 0.95); lock.fillRoundedRect(lx - 12, -5, 24, 18, 4);
				lock.fillStyle(0x0b0e14, 1); lock.fillRect(lx - 1.5, 0, 3, 7);
				const free = this.add.graphics().setPosition(lx, 2);
				free.lineStyle(4, GOLD, 1); free.beginPath(); free.arc(7, -10, 8, Math.PI, 0); free.strokePath();
				free.fillStyle(GOLD, 1); free.fillRoundedRect(-12, -7, 24, 18, 4);
				free.fillStyle(0x6a4a08, 1); free.fillRect(-1.5, -2, 3, 7);
				parts.push(free);
				(lock as any).free = free;
			}
			if (it.exclusive) {
				// exclusiva: en vez de precio, un cofrecito (solo sale del cofre diario)
				const cb = this.add.image(tx + 30, 9, "chestBody").setOrigin(0.5, 1).setScale(1.5);
				const cl = this.add.image(tx + 30, -18, "chestLid").setOrigin(0.5, 0).setScale(1.5);
				parts.push(cb, cl);
				(lock as any).chest = [cb, cl];
			}
			const box = this.add.container(x, y, parts).setSize(PW, PH).setInteractive({ useHandCursor: true });
			const btn: SkinBtn = { kind: "paint", id: it.id, box, ring, price, coin, check, lock, w: PW, h: PH };
			box.on("pointerdown", () => this.pickSkin(btn));
			this.skins.push(btn);
		});

		// BROCAS: rejilla de 2 filas × 4 abajo (como el boceto), con la broca de verdad y el precio encima
		const S = 112, SH = 112, G = 11, x0 = 120, BY = 852 + Math.round(DY * 2 / 3), GY = 10;
		const tag = this.add.graphics().setPosition(73, BY + (SH + GY) / 2);   // etiqueta de la fila (broca), a la izquierda
		tag.fillStyle(CARD, 1); tag.fillRoundedRect(-32, -30, 64, 60, 22);
		tag.lineStyle(3, EDGE, 0.75); tag.strokeRoundedRect(-32, -30, 64, 60, 22);
		tag.fillStyle(0xdfe6ee, 1); tag.fillRoundedRect(-9, -16, 18, 8, 2);
		for (let k = 0; k < 3; k++) tag.fillTriangle(-9 + k * 1.5, -6 + k * 8, 9 - k * 1.5, -9 + k * 8, 9 - k * 1.5, -3 + k * 8);
		tag.fillTriangle(-6, 15, 6, 15, 0, 22);
		BITS.forEach((it, k) => {
			const x = x0 + (k % 4) * (S + G) + S / 2, y = BY + Math.floor(k / 4) * (SH + GY);
			const bg = this.add.graphics();
			bg.fillStyle(0x000000, 0.45); bg.fillRoundedRect(-S / 2 + 3, -SH / 2 + 5, S, SH, 22);
			bg.fillStyle(CARD, 1); bg.fillRoundedRect(-S / 2, -SH / 2, S, SH, 22);
			// la broca de verdad, recortada del vehículo con esa pieza
			const img = this.add.image(0, -4, vehicleKey(this, it.id, "amarillo"), "broca_0").setOrigin(0.5, 0.82).setScale(1.22);
			img.setCrop(8, 124, 64, 78);
			const coin = this.add.image(-28, 4, "coinHud").setScale(0.34);
			const price = this.add.text(-15, 5, fmtPrice(it.price), txt(20, "#ffffff")).setOrigin(0, 0.5);
			const check = this.add.image(0, SH / 2 - 22, "checkIcon").setScale(1.5);
			// bloqueada (broca cuya anterior aún no compraste): velo oscuro y candado, como los planetas
			const lock = this.add.graphics();
			lock.fillStyle(0x0b0e14, 0.62); lock.fillRoundedRect(-S / 2, -SH / 2, S, SH, 22);
			lock.lineStyle(5, 0xcfd9e6, 0.9); lock.beginPath(); lock.arc(0, -8, 12, Math.PI, 0); lock.strokePath();
			lock.fillStyle(0xcfd9e6, 0.95); lock.fillRoundedRect(-17, -8, 34, 26, 5);
			lock.fillStyle(0x0b0e14, 1); lock.fillRect(-2, 0, 4, 10);
			const ring = this.add.graphics();
			const box = this.add.container(x, y, [bg, img, coin, price, check, lock, ring]).setSize(S, SH).setInteractive({ useHandCursor: true });
			const btn: SkinBtn = { kind: "bit", id: it.id, box, ring, price, coin, check, lock, w: S, h: SH };
			box.on("pointerdown", () => this.pickSkin(btn));
			this.skins.push(btn);
		});
	}

	/** Tapa de color de una pintura exclusiva: con su dibujo (arcoíris, rayas, luna, estrellas). */
	private exclusiveCap(g: Phaser.GameObjects.Graphics, id: string, cx: number, CAP: number, PH: number) {
		const L = cx - CAP / 2 + 6, w = CAP - 12, T = -PH / 2 + 4, h = PH - 8;
		if (id === "arcoiris") {
			const C = [0xff4a4a, 0xff9a2a, 0xffe03a, 0x4ad84a, 0x3a9aff, 0x9a5aff];
			C.forEach((c, i) => { g.fillStyle(c, 1); g.fillRect(L + i * w / 6, T, w / 6 + 0.5, h); });
		} else if (id === "tigre") {
			g.fillStyle(0x1a0c04, 1);
			for (let k = 0; k < 3; k++) g.fillTriangle(L + 4 + k * 16, T, L + 12 + k * 16, T, L + 2 + k * 16, T + h);
		} else if (id === "galaxia") {
			g.fillStyle(0xffffff, 1);
			for (const [x, y] of [[0.2, 0.25], [0.7, 0.2], [0.45, 0.6], [0.85, 0.75], [0.12, 0.8]]) g.fillCircle(L + x * w, T + y * h, 1.8);
		} else if (id === "medianoche") {
			g.fillStyle(0xf2e6a0, 1); g.fillCircle(L + w * 0.75, T + h * 0.32, 6);
			g.fillStyle(0x2a3a8e, 1); g.fillCircle(L + w * 0.75 + 3, T + h * 0.32 - 2, 5);
		}
	}

	private pickSkin(b: SkinBtn) {
		if (save.equipped(b.kind) === b.id) return;
		const ex = b.kind === "paint" && PAINTS.find(p => p.id === b.id)?.exclusive;
		if (ex && !save.owns("paint", b.id)) {
			// exclusiva sin ganar: el cofrecito salta (se gana con la racha del cofre diario)
			const ch = (b.lock as any).chest as Phaser.GameObjects.Image[];
			this.tweens.add({ targets: ch, y: "-=8", duration: 110, yoyo: true, repeat: 1 });
			return this.deny(b.box, null);
		}
		const had = save.owns(b.kind, b.id);
		if (!had && !save.unlocked(b.kind, b.id)) return this.deny(b.box, b.price);
		if (!save.buyOrEquip(b.kind, b.id)) return this.deny(b.box, b.price);
		sfx.play(had ? "click" : "discover");
		if (!had) { if (b.kind === "bit") this.bumpCoins(); this.sparkle.setParticleTint(GOLD); this.sparkle.explode(16, b.box.x, b.box.y); }
		this.buildRig();
		this.tweens.add({ targets: this.rigBox, scaleX: { from: 1.08, to: 1 }, scaleY: { from: 0.94, to: 1 }, duration: 260, ease: "Back.easeOut" });
		this.tweens.add({ targets: b.box, scale: 1.08, duration: 90, yoyo: true });
		this.refresh();
	}

	// ------------------------------------------------------------------ jugar

	/** Botón 3D verde (cara clara + labio oscuro abajo), centrado en 0,0. */
	private greenButton(w: number, h: number, r: number) {
		const g = this.add.graphics();
		g.fillStyle(0x000000, 0.45); g.fillRoundedRect(-w / 2 + 4, -h / 2 + 10, w, h, r);
		g.fillStyle(0x4f9a3a, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
		g.fillStyle(0x7cc562, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h - 14, r);
		g.lineStyle(4, 0x1f4a14, 1); g.strokeRoundedRect(-w / 2, -h / 2, w, h, r);
		g.lineStyle(3, 0xc8f0b0, 0.7); g.strokeRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 24, r - 5);
		return g;
	}

	/** Fondo violeta del botón de anuncio (mismo estilo que greenButton). */
	private adButtonBg(w: number, h: number, r: number) {
		const g = this.add.graphics();
		g.fillStyle(0x5a3aa8, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
		g.fillStyle(0x8a64e0, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h - 14, r);
		g.lineStyle(4, 0x2a1660, 1); g.strokeRoundedRect(-w / 2, -h / 2, w, h, r);
		g.lineStyle(3, 0xd8c8ff, 0.7); g.strokeRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 24, r - 5);
		return g;
	}

	private buildPlay() {
		const BW = 330, BH = 122, x = 120 + BW / 2, y = 1112 + DY;
		const bg = this.greenButton(BW, BH, 30);
		const label = this.carry || this.tow || (this.resume && this.world > 1) ? tl("Mundo {0}", this.world) : tl("Excavar");
		const t = this.add.text(0, -8, label, txt(54, "#ffffff", "#163a0e")).setOrigin(0.5);
		// Pat (18 dic): el botón se habilita a los PLAY_WAIT ms, para que se vea el taller (reparar/mejorar) antes de seguir.
		// Mientras tanto queda gris y una franja oscura se va retirando de izquierda a derecha (sin texto ni números).
		const shade = this.add.graphics();
		const box = this.add.container(x, y, [bg, t, shade]).setSize(BW, BH).setDepth(10);
		const drawShade = (k: number) => {
			shade.clear();
			const w = BW * (1 - k);
			if (w < 1) return;
			shade.fillStyle(0x15171c, 0.62);
			shade.fillRoundedRect(BW / 2 - w, -BH / 2, w, BH, Math.min(30, w / 2));
		};
		drawShade(0);
		t.setAlpha(0.6);
		const fill = { k: 0 };
		this.tweens.add({
			targets: fill, k: 1, duration: PLAY_WAIT, ease: "Linear", onUpdate: () => drawShade(fill.k),
			onComplete: () => {
				shade.destroy(); t.setAlpha(1);
				box.setInteractive({ useHandCursor: true });
				sfx.play("discover");
				this.sparkle.setParticleTint(0x9dff7a); this.sparkle.explode(22, x, y);
				this.tweens.add({ targets: box, scale: 1.12, duration: 140, yoyo: true, ease: "Quad.easeOut", onComplete: () =>
					this.tweens.add({ targets: box, scale: 1.03, duration: 650, yoyo: true, repeat: -1, ease: "Sine.easeInOut" }) });
			}
		});
		box.on("pointerdown", () => {
			box.disableInteractive();
			sfx.play("lever");
			poki.measure("garage", "dig", "interact");   // Poki: volvió a excavar desde el taller
			// remolcado: si no se reparó nada sale con un parche gratis (nunca queda trabado sin monedas)
			if (this.tow && !this.quit && save.hull() < HULL_TOW_PATCH) { save.setHull(HULL_TOW_PATCH); save.flush(); }
			save.paintRunStarted();   // en la próxima visita se abre otro color gratis
			const next = this.carry ? { ...this.carry, coins: save.get().coins } : this.tow ? { resume: this.tow } : this.resume ? { resume: this.resume } : undefined;
			// Poki: corte comercial al volver a excavar (Poki decide si sale anuncio); el juego espera.
			// Al abrir el juego (bienvenida) todavía no se jugó nada: sin corte.
			this.input.enabled = false;
			(this.welcome ? Promise.resolve() : poki.commercialBreak()).then(() => {
				if (!this.scene.isActive()) return;
				this.cameras.main.fadeOut(260, 0, 0, 0);
				this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start("DigTest", next ?? {}));
			});
		});
		this.buildAdButton(x + BW / 2 + 16, y, BH);
		this.buildSettings();
	}

	// ------------------------------------------------------------------ anuncio con recompensa

	/** Botón ▶ + monedas: ver un anuncio da adReward(mundo) monedas. Una vez por visita al taller. */
	private buildAdButton(left: number, y: number, BH: number) {
		const BW = 138, x = left + BW / 2;
		// Poki: el botón de anuncio NO puede ser verde (el verde es el de seguir) y debe llevar un ícono de video 🎬
		const bg = this.adButtonBg(BW, BH, 26);
		const ic = this.add.graphics();
		// claqueta de cine
		ic.fillStyle(0x1a0f33, 1); ic.fillRoundedRect(-46, -30, 60, 34, 4);
		ic.fillStyle(0xffffff, 1); ic.fillRoundedRect(-43, -27, 54, 28, 3);
		ic.fillStyle(0x1a0f33, 1); ic.fillTriangle(-24, -22, -24, -4, -9, -13);
		ic.save(); ic.translateCanvas(-46, -32); ic.rotateCanvas(-0.32);
		ic.fillStyle(0x1a0f33, 1); ic.fillRect(0, -12, 62, 12);
		ic.fillStyle(0xffffff, 1);
		for (let k = 0; k < 4; k++) ic.fillTriangle(6 + k * 15, -12, 14 + k * 15, -12, 8 + k * 15, 0);
		ic.restore();
		const coins = [this.add.image(22, -6, "coinHud").setScale(0.5), this.add.image(10, 4, "coinHud").setScale(0.62)];
		const t = this.add.text(0, 32, `+${fmtPrice(adReward(this.world))}`, txt(28, "#ffe066", "#2a1660")).setOrigin(0.5);
		const box = this.add.container(x, y, [bg, ic, ...coins, t]).setSize(BW, BH).setInteractive({ useHandCursor: true }).setDepth(10);
		this.adBtn = box;
		this.tweens.add({ targets: coins[1], angle: { from: -8, to: 8 }, duration: 500, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
		box.on("pointerdown", () => this.watchAd());
	}

	private async watchAd() {
		if (this.adBusy || this.adUsed) return;
		this.adBusy = true;
		sfx.play("click");
		this.input.enabled = false;
		let ok = false;
		if (poki.mode === "poki") ok = await poki.rewarded();
		else ok = await this.fakeAd();
		this.input.enabled = true;
		this.adBusy = false;
		if (!this.scene.isActive()) return;
		if (!ok) { this.deny(this.adBtn, null); return; }
		this.adUsed = true;
		save.flush(save.get().coins + adReward(this.world));
		sfx.play("pay");
		this.bumpCoins();
		this.sparkle.setParticleTint(GOLD);
		this.sparkle.explode(30, this.adBtn.x, this.adBtn.y);
		this.flyCoins(this.adBtn.x, this.adBtn.y);
		this.adBtn.disableInteractive();
		this.tweens.add({ targets: this.adBtn, alpha: 0.4, duration: 300 });
		this.refresh();
	}

	/** Fuera de Poki (local / GitHub Pages) no hay anuncios: pantalla de prueba de 3 s y se da el premio. */
	private fakeAd(): Promise<boolean> {
		return new Promise(done => {
			sfx.pauseForAd(true);
			const veil = this.add.rectangle(W / 2, H / 2, FULL_W, H, 0x000000, 0.88).setDepth(200);
			const t = this.add.text(W / 2, H / 2 - 30, "ANUNCIO DE PRUEBA", txt(40, "#ffffff")).setOrigin(0.5).setDepth(201);
			const s = this.add.text(W / 2, H / 2 + 30, "(en Poki aquí sale el anuncio real)", txt(22, "#9aa7b8")).setOrigin(0.5).setDepth(201);
			const n = this.add.text(W / 2, H / 2 + 110, "3", txt(64, "#ffe066")).setOrigin(0.5).setDepth(201);
			let k = 3;
			this.time.addEvent({
				delay: 1000, repeat: 2, callback: () => {
					k--; n.setText(String(k));
					if (k === 0) { [veil, t, s, n].forEach(o => o.destroy()); sfx.pauseForAd(false); done(true); }
				}
			});
		});
	}

	/** Monedas que vuelan del botón al contador. */
	private flyCoins(x: number, y: number) {
		for (let i = 0; i < 10; i++) {
			const c = this.add.image(x, y, "coinHud").setScale(0.4).setDepth(95);
			this.tweens.add({
				targets: c, x: this.coinIcon.x, y: this.coinIcon.y, scale: 0.6, delay: i * 45, duration: 520,
				ease: "Cubic.easeIn", onComplete: () => { c.destroy(); this.bumpCoins(); sfx.play("coin"); }
			});
		}
	}

	// ------------------------------------------------------------------ ajustes

	/** Engranaje abajo a la izquierda: abre un panelito con efectos y música. */
	private buildSettings() {
		const g = this.add.graphics();
		g.fillStyle(0x000000, 0.45); g.fillRoundedRect(-28 + 3, -26 + 5, 56, 52, 8);
		g.fillStyle(0x7cc562, 1); g.fillRoundedRect(-28, -26, 56, 52, 8);
		g.lineStyle(3, 0x1f4a14, 1); g.strokeRoundedRect(-28, -26, 56, 52, 8);
		g.fillStyle(0x1f3a14, 1);
		for (let k = 0; k < 8; k++) {
			const a = k * Math.PI / 4;
			g.fillCircle(Math.cos(a) * 14, Math.sin(a) * 14, 5);
		}
		g.fillCircle(0, 0, 14);
		g.fillStyle(0x7cc562, 1); g.fillCircle(0, 0, 6);
		const gear = this.add.container(46, 1236 + DY, [g]).setSize(56, 52).setInteractive({ useHandCursor: true }).setDepth(10);

		const px = 30 + SETTINGS_W / 2, py = 1236 + DY - 40 - SETTINGS_H / 2;
		const panel = buildSettingsPanel(this, px, py, 40);
		gear.on("pointerdown", () => { sfx.play("click"); panel.show(!panel.visible()); });
	}

	// ------------------------------------------------------------------ estado

	private refresh() {
		const coins = save.get().coins;
		this.refreshRepair();
		for (const c of this.cards) {
			const u = UPGRADES.find(x => x.id === c.id)!, lv = save.level(c.id), p = save.nextPrice(c.id);
			c.eff.setText(lv ? effectLabel(c.id, lv)! : "");
			c.pips.clear();
			const PWID = 32, PG = 8;   // casillas de la barra: llenas en naranja, vacías con borde
			for (let k = 0; k < u.max; k++) {
				if (k < lv) { c.pips.fillStyle(PIP, 1); c.pips.fillRect(k * (PWID + PG), 0, PWID, 20); }
				else { c.pips.lineStyle(3, 0xdfe6ee, 0.85); c.pips.strokeRect(k * (PWID + PG) + 1.5, 1.5, PWID - 3, 17); }
			}
			const max = p < 0;
			c.coin.setVisible(!max);
			c.price.setText(max ? "MAX" : fmtPrice(p)).setX(max ? -155 + 98 : -155 + 132)
				.setColor(max ? "#7cf07c" : coins >= p ? "#f2c94c" : "#8a6f3a");
			c.box.setAlpha(max ? 0.85 : 1);
		}
		for (const b of this.skins) {
			const owned = save.owns(b.kind, b.id), on = save.equipped(b.kind) === b.id;
			const item = (b.kind === "bit" ? BITS : PAINTS).find(x => x.id === b.id)!;
			const locked = !owned && !save.unlocked(b.kind, b.id);
			b.lock.setVisible(locked);
			const ex = b.kind === "paint" && !!(item as { exclusive?: boolean }).exclusive;
			const freePaint = b.kind === "paint" && !ex;   // colores gratis: sin precio
			b.coin.setVisible(!owned && !locked && !ex && !freePaint); b.price.setVisible(!owned && !locked && !ex && !freePaint);
			const free = (b.lock as any).free as Phaser.GameObjects.Graphics | undefined;
			if (free) {
				const ready = !owned && !locked;
				free.setVisible(ready);
				if (ready && !(free as any).pulse) {
					(free as any).pulse = this.tweens.add({ targets: free, scale: { from: 1, to: 1.25 }, duration: 420, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
				} else if (!ready && (free as any).pulse) { (free as any).pulse.remove(); (free as any).pulse = null; free.setScale(1); }
			}
			if (ex) ((b.lock as any).chest as Phaser.GameObjects.Image[])?.forEach(o => o.setVisible(!owned));
			b.price.setText(fmtPrice(item.price)).setColor(coins >= item.price ? "#ffffff" : "#8a7a5a");
			// pintura ya comprada pero no puesta: su nombre en gris, en lugar del precio
			if (b.kind === "paint" && owned && !on) b.price.setVisible(true).setText(tl(item.name)).setColor("#9aa7b8").setX(b.coin.x - 12);
			else if (b.kind === "paint") b.price.setX(b.coin.x + 16);
			b.check.setVisible(on);
			const r = b.kind === "paint" ? b.h / 2 : 22;
			b.ring.clear();
			const ready = b.kind === "paint" && !ex && !owned && !locked;
			b.ring.lineStyle(on || ready ? 5 : 3, on || ready ? GOLD : EDGE, on ? 1 : ready ? 0.85 : 0.75);
			b.ring.strokeRoundedRect(-b.w / 2, -b.h / 2, b.w, b.h, r);
		}
	}

	/** No alcanza: el botón tiembla y el precio parpadea en rojo. */
	private deny(box: Phaser.GameObjects.Container, price: Phaser.GameObjects.Text | null) {
		sfx.play("nope");
		this.tweens.killTweensOf(box);
		const x0 = box.x;
		this.tweens.add({ targets: box, x: { from: x0 - 10, to: x0 }, duration: 260, ease: "Elastic.easeOut", onComplete: () => box.setX(x0) });
		price?.setColor("#ff5a4a");
		this.time.delayedCall(380, () => this.refresh());
		this.tweens.add({ targets: this.coinText, scale: 1.12, duration: 80, yoyo: true });
	}
}
