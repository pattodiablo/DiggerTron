// DailyChest — el cofre diario en el taller (pedido de Pat, dic 2026).
//
// Secuencia: el taller se oscurece → arriba la racha de 7 premios (iconos, sin números) → el cofre baja en paracaídas
// → se abre con un toque → sale el premio → (opcional) ver un anuncio lo duplica → todo se va y recién ahí cae el taladro.
// Monedas: vuelan al contador. Pintura exclusiva: vuela a su píldora y se pone. Gemas, gema de broca y la reparación
// del casco "esperan" flotando sobre el agujero y el taladro las recoge al aterrizar (Garage.absorbParked).
// Toda la lógica de días y racha vive en Daily.ts.

import Phaser from "phaser";
import { sfx } from "./Sfx";
import { poki } from "./Poki";
import { daily, REWARDS, RewardKind, STREAK } from "./Daily";
import { PAINTS, missingExclusive, save } from "./Upgrades";
import { GAME_W, FULL_W } from "./Screen";

const W = GAME_W;
const GOLD = 0xf2c94c, CARD = 0x1a2230, EDGE = 0xa9bccf;
const VEIL_D = 80;              // profundidad del velo (sobre la tienda); todo lo del cofre va encima
const PX = 6;                   // escala del pixel art del cofre

export interface ChestHost {
	scene: Phaser.Scene;
	world: number;
	chestY: number;                                   // centro del cofre en pantalla
	stripY: number;                                   // fila de la racha
	parkAt: { x: number; y: number };                 // dónde esperan los regalos al taladro
	coinTarget(): { x: number; y: number };
	addCoins(n: number, fromX: number, fromY: number): void;   // monedas que vuelan al contador
	paintPill(id: string): { x: number; y: number } | null;
	onPaint(id: string): void;                        // la pintura llegó a su píldora: se pone
	watchAd(): Promise<boolean>;
	adButtonBg(w: number, h: number, r: number): Phaser.GameObjects.Graphics;
	greenButton(w: number, h: number, r: number): Phaser.GameObjects.Graphics;
	raiseHud(on: boolean): void;                      // contador de monedas sobre el velo
}

/** Lo que espera al taladro: se lo traga al aterrizar. kind "hull" repara el casco en ese momento. */
export interface Parked { obj: Phaser.GameObjects.GameObject & { x: number; y: number }; kind: "gift" | "hull"; }

/** Texturas pixel art del cofre (cuerpo, tapa cerrada y tapa abierta), hechas a mano en un canvas. */
export function buildChestTextures(scene: Phaser.Scene) {
	if (scene.textures.exists("chestBody")) return;
	const OUT = 0x2a1408, WOOD = 0x8a4a1e, WOOD_D = 0x6a3412, WOOD_L = 0xb0662a, G = 0xf2c94c, G_D = 0xb8862a, G_L = 0xfff0a0;
	const make = (key: string, w: number, h: number, draw: (r: (x: number, y: number, w: number, h: number, c: number) => void) => void) => {
		const tex = scene.textures.createCanvas(key, w, h)!;
		const ctx = tex.getContext();
		draw((x, y, ww, hh, c) => { ctx.fillStyle = "#" + c.toString(16).padStart(6, "0"); ctx.fillRect(x, y, ww, hh); });
		tex.refresh();
		tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
	};
	// cuerpo 32×18
	make("chestBody", 32, 18, r => {
		r(0, 0, 32, 18, OUT);
		r(1, 1, 30, 16, WOOD);
		r(1, 6, 30, 1, WOOD_D); r(1, 11, 30, 1, WOOD_D);
		r(1, 1, 30, 1, WOOD_L); r(1, 7, 30, 1, WOOD_L); r(1, 12, 30, 1, WOOD_L);
		for (const x of [3, 26]) { r(x, 1, 3, 16, G_D); r(x, 1, 1, 16, G); }   // bandas de metal
		r(1, 15, 30, 2, G_D); r(1, 15, 30, 1, G);                             // borde inferior
		r(13, 0, 6, 8, OUT); r(14, 0, 4, 7, G); r(14, 0, 4, 1, G_L); r(15, 3, 2, 3, OUT);   // cerradura
	});
	// tapa cerrada 32×12 (redondeada arriba)
	make("chestLid", 32, 12, r => {
		r(3, 0, 26, 1, OUT); r(1, 1, 30, 1, OUT); r(0, 2, 32, 10, OUT);
		r(3, 1, 26, 1, WOOD_L); r(1, 2, 30, 8, WOOD); r(1, 2, 30, 1, WOOD_L); r(1, 5, 30, 1, WOOD_D);
		for (const x of [3, 26]) { r(x, 1, 3, 10, G_D); r(x, 1, 1, 10, G); }
		r(1, 9, 30, 2, G_D); r(1, 9, 30, 1, G);
		r(14, 7, 4, 4, G); r(14, 7, 4, 1, G_L);
	});
	// tapa abierta 32×12 (se ve por dentro)
	make("chestLidOpen", 32, 12, r => {
		r(0, 0, 32, 12, OUT);
		r(1, 1, 30, 10, 0x3a1a0a); r(1, 1, 30, 2, G_D); r(1, 1, 30, 1, G);
		r(2, 4, 28, 6, 0x4e2410);
		for (const x of [3, 26]) { r(x, 1, 3, 10, G_D); }
	});
}

/** Moneditas apiladas (pocas o muchas), una gema, la gema de broca, la llave o la muestra de pintura. */
export function rewardIcon(scene: Phaser.Scene, kind: RewardKind | "paintFallback", size: number, paintId?: string): Phaser.GameObjects.Container {
	const c = scene.add.container(0, 0);
	const s = size / 80;
	if (kind === "coins" || kind === "bigCoins" || kind === "paintFallback") {
		const pile = kind === "coins" ? [[-10, 8], [10, 8], [0, -6]]
			: [[-24, 14], [-8, 14], [8, 14], [24, 14], [-16, 0], [0, 0], [16, 0], [-8, -14], [8, -14], [0, -28]];
		const k = kind === "coins" ? 0.62 : 0.5;
		for (const [x, y] of pile) c.add(scene.add.image(x * s, (y + (kind === "coins" ? 4 : 8)) * s, "coinHud").setScale(k * s));
		if (kind === "paintFallback") c.setScale(1.15);
	} else if (kind === "gem" || kind === "rareGem") {
		if (kind === "rareGem") {
			const glow = scene.add.graphics();
			glow.fillStyle(0xff7ae0, 0.35); glow.fillCircle(0, 0, 36 * s);
			c.add(glow);
		}
		const g = scene.add.image(0, 0, "gemArtDiamond");
		g.setScale(56 * s / Math.max(g.width, 1));
		if (kind === "rareGem") g.setTint(0xff8ae8, 0xd060ff, 0xffc0f0, 0xa040ff);
		c.add(g);
		if (kind === "rareGem") {
			const st = scene.add.graphics();
			st.fillStyle(0xffffff, 1);
			for (const [x, y, z] of [[22, -22, 3], [-24, -10, 2], [16, 22, 2]]) { st.fillRect((x - z * 2) * s, (y - z / 2) * s, z * 4 * s, z * s); st.fillRect((x - z / 2) * s, (y - z * 2) * s, z * s, z * 4 * s); }
			c.add(st);
		}
	} else if (kind === "bitGem") {
		if (scene.textures.exists("bitRepairGemArt")) { const g = scene.add.image(0, 0, "bitRepairGemArt"); g.setScale(64 * s / g.width); c.add(g); }
		else { const g = scene.add.graphics(); g.fillStyle(0xf2b33c, 1); g.fillCircle(0, 0, 26 * s); c.add(g); }
	} else if (kind === "hull") {
		const g = scene.add.graphics();
		drawWrench(g, s * 1.1);
		c.add(g);
	} else if (kind === "paint") {
		const p = PAINTS.find(x => x.id === paintId) ?? missingExclusive()[0];
		const g = scene.add.graphics();
		drawSwatch(g, p?.id ?? "arcoiris", p?.swatch ?? 0xff5a8a, 30 * s);
		c.add(g);
	}
	return c;
}

/** Llave de tuerca (casco). */
function drawWrench(g: Phaser.GameObjects.Graphics, s: number) {
	g.save(); g.rotateCanvas(-0.75);
	g.fillStyle(0x0b0e14, 1); g.fillRoundedRect(-9 * s, -30 * s, 18 * s, 60 * s, 6 * s);
	g.fillStyle(0xdfe6ee, 1); g.fillRoundedRect(-6 * s, -28 * s, 12 * s, 56 * s, 5 * s);
	g.fillStyle(0x0b0e14, 1); g.fillCircle(0, -30 * s, 17 * s); g.fillCircle(0, 30 * s, 14 * s);
	g.fillStyle(0xdfe6ee, 1); g.fillCircle(0, -30 * s, 14 * s); g.fillCircle(0, 30 * s, 11 * s);
	g.fillStyle(0x0b0e14, 1); g.fillRect(-6 * s, -46 * s, 12 * s, 16 * s); g.fillCircle(0, 30 * s, 5 * s);
	g.restore();
}

/** Muestra de color redonda (arcoíris, tigre y galaxia con su dibujo). */
export function drawSwatch(g: Phaser.GameObjects.Graphics, id: string, color: number, r: number) {
	g.fillStyle(0x0b0e14, 1); g.fillCircle(0, 0, r + 4);
	if (id === "arcoiris") {
		const C = [0xff4a4a, 0xff9a2a, 0xffe03a, 0x4ad84a, 0x3a9aff, 0x9a5aff];
		C.forEach((col, i) => { g.fillStyle(col, 1); g.slice(0, 0, r, -Math.PI / 2 + i * Math.PI / 3, -Math.PI / 2 + (i + 1) * Math.PI / 3, false); g.fillPath(); });
	} else {
		g.fillStyle(color, 1); g.fillCircle(0, 0, r);
		if (id === "tigre") {
			g.fillStyle(0x1a0c04, 1);
			for (const k of [-0.55, 0, 0.55]) g.fillTriangle((k - 0.25) * r, -r * 0.8, (k + 0.05) * r, -r * 0.8, k * r, r * 0.7);
		} else if (id === "galaxia") {
			g.fillStyle(0xffffff, 1);
			for (const [x, y] of [[-0.4, -0.3], [0.3, -0.5], [0.1, 0.2], [-0.2, 0.55], [0.55, 0.3]]) g.fillCircle(x * r, y * r, Math.max(1.5, r * 0.07));
		} else if (id === "medianoche") {
			g.fillStyle(0xf2e6a0, 1); g.fillCircle(r * 0.25, -r * 0.2, r * 0.38);
			g.fillStyle(color, 1); g.fillCircle(r * 0.42, -r * 0.34, r * 0.32);
		}
	}
	g.fillStyle(0xffffff, 0.3); g.fillCircle(-r * 0.4, -r * 0.42, r * 0.25);
	g.lineStyle(3, 0xdfe6ee, 0.9); g.strokeCircle(0, 0, r);
}

/** Corre la secuencia del cofre. Devuelve lo que quedó esperando al taladro. */
export function runDailyChest(h: ChestHost): Promise<Parked[]> {
	const sc = h.scene;
	buildChestTextures(sc);
	const parked: Parked[] = [];
	const objs: Phaser.GameObjects.GameObject[] = [];
	const pos = daily.pos();
	const kind = daily.today();
	const paint = kind === "paint" ? missingExclusive()[0] ?? null : null;
	const shown: RewardKind | "paintFallback" = kind === "paint" && !paint ? "paintFallback" : kind;

	return new Promise(done => {
		h.raiseHud(true);
		const veil = sc.add.rectangle(W / 2, sc.scale.height / 2, FULL_W, sc.scale.height, 0x05070b, 0).setDepth(VEIL_D).setInteractive();
		sc.tweens.add({ targets: veil, fillAlpha: 0.78, duration: 300 });
		objs.push(veil);

		// ---------------- racha: 7 casillas con el ícono de cada premio; hechas con ✔, hoy brilla
		const TW = 82, TG = 8, x0 = W / 2 - (TW * STREAK + TG * (STREAK - 1)) / 2 + TW / 2, y = h.stripY;
		const tiles: Phaser.GameObjects.Container[] = [];
		REWARDS.forEach((rk, i) => {
			const big = i === STREAK - 1, th = big ? 104 : 92, tw = TW;
			const bg = sc.add.graphics();
			const state = i < pos ? "done" : i === pos ? "now" : "next";
			bg.fillStyle(0x000000, 0.45); bg.fillRoundedRect(-tw / 2 + 3, -th / 2 + 5, tw, th, 16);
			bg.fillStyle(big ? 0x2a2040 : CARD, 1); bg.fillRoundedRect(-tw / 2, -th / 2, tw, th, 16);
			bg.lineStyle(state === "now" ? 5 : 3, state === "now" ? GOLD : big ? 0xd88aff : EDGE, state === "now" ? 1 : 0.7);
			bg.strokeRoundedRect(-tw / 2, -th / 2, tw, th, 16);
			const ic = rewardIcon(sc, i === STREAK - 1 && !paint && kind !== "paint" && missingExclusive().length === 0 ? "paintFallback" : rk, big ? 62 : 54,
				i === STREAK - 1 ? (missingExclusive()[0]?.id) : undefined);
			const t = sc.add.container(x0 + i * (TW + TG), y, [bg, ic]).setDepth(VEIL_D + 2).setAlpha(0).setScale(0.6);
			if (state === "done") {
				const veilT = sc.add.graphics(); veilT.fillStyle(0x05070b, 0.55); veilT.fillRoundedRect(-tw / 2, -th / 2, tw, th, 16);
				t.add([veilT, sc.add.image(0, 0, "checkIcon").setScale(1.6)]);
			}
			// el último día lleva corona: el premio grande
			if (big) {
				const cr = sc.add.graphics().setPosition(0, -th / 2 - 4);
				cr.fillStyle(0x0b0e14, 1); cr.fillRect(-17, -4, 34, 10);
				cr.fillStyle(GOLD, 1);
				cr.fillTriangle(-15, 4, -15, -12, -7, -2); cr.fillTriangle(-6, 4, 0, -16, 6, 4); cr.fillTriangle(15, 4, 15, -12, 7, -2);
				cr.fillRect(-15, -2, 30, 7);
				t.add(cr);
			}
			sc.tweens.add({ targets: t, alpha: 1, scale: 1, delay: 120 + i * 60, duration: 260, ease: "Back.easeOut" });
			if (state === "now") sc.tweens.add({ targets: t, scale: 1.1, delay: 900, duration: 500, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
			tiles.push(t); objs.push(t);
		});
		// camino de puntos que une los días (como la órbita de los planetas)
		const path = sc.add.graphics().setDepth(VEIL_D + 1);
		for (let i = 0; i < STREAK - 1; i++) {
			const a = x0 + i * (TW + TG) + TW / 2, done = i < pos;
			path.fillStyle(done ? GOLD : 0x5a6474, 1); path.fillCircle(a + TG / 2, y, done ? 4 : 3);
		}
		objs.push(path);

		/** La casilla de hoy queda hecha: ✔ que cae de golpe. */
		const markToday = () => {
			const t = tiles[pos];
			sc.tweens.killTweensOf(t); t.setScale(1);
			const ck = sc.add.image(0, 0, "checkIcon").setScale(4).setAlpha(0);
			t.add(ck);
			sc.tweens.add({ targets: ck, scale: 1.6, alpha: 1, delay: 500, duration: 280, ease: "Back.easeIn", onComplete: () => sfx.play("drop") });
		};

		// ---------------- cofre en paracaídas
		const cy = h.chestY;
		const glow = sc.add.graphics().setPosition(W / 2, cy).setDepth(VEIL_D + 3).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
		glow.fillStyle(0xffd27a, 0.18); glow.fillCircle(0, 0, 190); glow.fillStyle(0xffd27a, 0.18); glow.fillCircle(0, 0, 120);
		const rays = sc.add.graphics().setPosition(W / 2, cy - 30).setDepth(VEIL_D + 3).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
		for (let k = 0; k < 12; k++) {
			const a = k * Math.PI / 6, b = a + 0.16;
			rays.fillStyle(0xfff0b0, 0.16);
			rays.fillTriangle(0, 0, Math.cos(a) * 330, Math.sin(a) * 330, Math.cos(b) * 330, Math.sin(b) * 330);
		}
		const body = sc.add.image(0, 0, "chestBody").setOrigin(0.5, 0).setScale(PX);
		const lid = sc.add.image(0, 2, "chestLid").setOrigin(0.5, 1).setScale(PX);
		const chute = sc.add.graphics();
		const drawChute = () => {
			chute.clear();
			chute.lineStyle(3, 0xdfe6ee, 0.9);
			for (const x of [-90, -30, 30, 90]) chute.lineBetween(x * 0.9, -60 - 120 + 20, x * 0.6, -60);
			const top = -60 - 120;
			chute.fillStyle(0x0b0e14, 1); chute.slice(0, top + 26, 112, Math.PI, 0, false); chute.fillPath();
			const C = [0xd23a3a, 0xf2f2f2];
			for (let k = 0; k < 6; k++) { chute.fillStyle(C[k % 2], 1); chute.slice(0, top + 26, 106, Math.PI + k * Math.PI / 6, Math.PI + (k + 1) * Math.PI / 6, false); chute.fillPath(); }
		};
		drawChute();
		const chest = sc.add.container(W / 2, -260, [chute, body, lid]).setDepth(VEIL_D + 4);
		const shadow = sc.add.ellipse(W / 2, cy + 18 * PX + 10, 200, 30, 0x000000, 0.5).setDepth(VEIL_D + 3).setScale(0.2).setAlpha(0);
		objs.push(glow, rays, chest, shadow);
		const restY = cy - 9 * PX;   // y del contenedor con el cofre apoyado (el cuerpo va de 0 a 18 px)
		sc.tweens.add({ targets: shadow, scale: 1, alpha: 1, delay: 500, duration: 1300, ease: "Quad.easeIn" });
		sc.tweens.add({ targets: chest, angle: { from: -6, to: 6 }, duration: 420, yoyo: true, repeat: 2, delay: 500, ease: "Sine.easeInOut" });
		sc.tweens.add({
			targets: chest, y: restY, delay: 500, duration: 1300, ease: "Sine.easeIn",
			onComplete: () => {
				chest.setAngle(0);
				sfx.play("land");
				sc.cameras.main.shake(180, 0.004);
				// el paracaídas se va volando
				sc.tweens.add({ targets: chute, y: -200, alpha: 0, angle: 20, duration: 600, ease: "Quad.easeIn" });
				sc.tweens.add({ targets: [body, lid], scaleY: { from: PX * 0.8, to: PX }, duration: 260, ease: "Back.easeOut" });
				sc.tweens.add({ targets: glow, alpha: 1, duration: 400 });
				ready();
			}
		});

		let hand: Phaser.GameObjects.Image | null = null, wiggle: Phaser.Time.TimerEvent | null = null;
		const ready = () => {
			const hit = sc.add.rectangle(W / 2, cy, 260, 240, 0x000000, 0.001).setDepth(VEIL_D + 6).setInteractive({ useHandCursor: true });
			objs.push(hit);
			// late de impaciencia y, si no lo tocan, aparece la manito
			wiggle = sc.time.addEvent({ delay: 1400, loop: true, callback: () => {
				sc.tweens.add({ targets: chest, angle: { from: -5, to: 5 }, duration: 70, yoyo: true, repeat: 2, onComplete: () => chest.setAngle(0) });
				sfx.play("tapRock");
			} });
			sc.time.delayedCall(1800, () => {
				if (!hit.active || !sc.textures.exists("tapHand")) return;
				hand = sc.add.image(W / 2 + 40, cy + 40, "tapHand").setOrigin(0.25, 0.05).setDepth(VEIL_D + 7).setAlpha(0);
				sc.tweens.add({ targets: hand, alpha: 1, duration: 250 });
				sc.tweens.add({ targets: hand, y: cy + 52, scale: 0.9, duration: 220, yoyo: true, repeat: -1, repeatDelay: 500 });
				objs.push(hand);
			});
			hit.once("pointerdown", () => { hit.destroy(); wiggle?.remove(); hand?.destroy(); open(); });
		};

		// ---------------- abrir
		const open = () => {
			sfx.play("unlock");
			sc.tweens.add({
				targets: chest, angle: { from: -7, to: 7 }, duration: 60, yoyo: true, repeat: 3,
				onComplete: () => {
					chest.setAngle(0);
					lid.setTexture("chestLidOpen").setY(-4);
					sc.tweens.add({ targets: lid, y: -22, scaleY: PX * 1.15, duration: 200, ease: "Back.easeOut" });
					sc.cameras.main.shake(200, 0.005);
					sfx.play("laserReady");
					sc.tweens.add({ targets: rays, alpha: 1, duration: 300 });
					sc.tweens.add({ targets: rays, angle: 360, duration: 14000, repeat: -1 });
					burst(W / 2, cy - 20, 0xffe27a, 40);
					poki.measure("daily", `day${daily.pos() + 1}`, "open");   // Poki: cofre diario abierto (día de la racha)
					daily.claim();
					markToday();
					reveal(false);
				}
			});
		};

		const burst = (x: number, yy: number, tint: number, n: number) => {
			if (!sc.textures.exists("gpx")) return;
			const e = sc.add.particles(0, 0, "gpx", {
				speed: { min: 160, max: 520 }, lifespan: 700, scale: { start: 1.6, end: 0 }, gravityY: 600, tint, emitting: false
			}).setDepth(VEIL_D + 8);
			e.explode(n, x, yy);
			sc.time.delayedCall(900, () => e.destroy());
		};

		// ---------------- el premio sale del cofre
		const reveal = (second: boolean) => {
			const ic = rewardIcon(sc, shown, 150, paint?.id).setPosition(W / 2, cy - 10).setDepth(VEIL_D + 7).setScale(0.2);
			objs.push(ic);
			sc.tweens.add({
				targets: ic, y: cy - 190, scale: 1, duration: 520, ease: "Back.easeOut",
				onComplete: () => {
					sc.tweens.add({ targets: ic, y: cy - 200, duration: 600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
					sc.time.delayedCall(450, () => { deliver(ic); if (!second) offer(); else finish(900); });
				}
			});
		};

		/** Lleva el premio a donde va: monedas al contador, pintura a su píldora, el resto espera al taladro. */
		const deliver = (ic: Phaser.GameObjects.Container) => {
			sc.tweens.killTweensOf(ic);
			if (shown === "coins" || shown === "bigCoins" || shown === "paintFallback") {
				const n = daily.coins(shown, h.world);
				h.addCoins(n, ic.x, ic.y);
				sc.tweens.add({ targets: ic, alpha: 0, scale: 0.6, duration: 300, onComplete: () => ic.destroy() });
			} else if (shown === "paint" && paint) {
				save.grantPaint(paint.id);
				const to = h.paintPill(paint.id) ?? { x: W / 2, y: 300 };
				ic.setDepth(VEIL_D + 9);
				sc.tweens.add({
					targets: ic, x: to.x, y: to.y, scale: 0.45, duration: 650, ease: "Cubic.easeIn",
					onComplete: () => { ic.destroy(); burst(to.x, to.y, paint.swatch, 24); sfx.play("discover"); h.onPaint(paint.id); }
				});
			} else {
				// gemas / gema de broca / llave: flotan sobre el agujero hasta que el taladro llegue
				if (shown === "gem" || shown === "rareGem" || shown === "bitGem") daily.addGift(shown);
				const SPOT = [[0, 0], [-80, 14], [80, 14], [0, -70]], [ox, oy] = SPOT[parked.length % SPOT.length];
				const px = h.parkAt.x + ox, py = h.parkAt.y + oy;
				sc.tweens.add({
					targets: ic, x: px, y: py, scale: 0.55, duration: 600, ease: "Cubic.easeInOut",
					onComplete: () => sc.tweens.add({ targets: ic, y: py - 8, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut" })
				});
				ic.setDepth(VEIL_D + 9);
				parked.push({ obj: ic, kind: shown === "hull" ? "hull" : "gift" });
				objs.splice(objs.indexOf(ic), 1);   // no se borra al cerrar: lo recoge el taladro
			}
		};

		// ---------------- duplicar con anuncio (opcional) o seguir
		const offer = () => {
			const canDouble = shown !== "paint" && shown !== "hull";
			const by = cy + 18 * PX + 110;
			const btns: Phaser.GameObjects.Container[] = [];
			const okBg = h.greenButton(170, 110, 28);
			const ck = sc.add.image(0, -6, "checkIcon").setScale(2.6);
			const ok = sc.add.container(canDouble ? W / 2 - 110 : W / 2, by, [okBg, ck]).setSize(170, 110).setDepth(VEIL_D + 6).setInteractive({ useHandCursor: true });
			btns.push(ok);
			if (canDouble) {
				const bg = h.adButtonBg(170, 110, 28);
				const clap = sc.add.graphics();
				clap.fillStyle(0x1a0f33, 1); clap.fillRoundedRect(-62, -30, 50, 30, 4);
				clap.fillStyle(0xffffff, 1); clap.fillRoundedRect(-59, -27, 44, 24, 3);
				clap.fillStyle(0x1a0f33, 1); clap.fillTriangle(-43, -23, -43, -7, -30, -15);
				clap.fillStyle(0x1a0f33, 1); clap.fillRect(-62, -40, 50, 9);
				const x2 = sc.add.text(28, -8, "×2", { fontFamily: "Arial Black, Arial", fontStyle: "bold", fontSize: "50px", color: "#ffe066", stroke: "#2a1660", strokeThickness: 8 }).setOrigin(0.5);
				const ad = sc.add.container(W / 2 + 110, by, [bg, clap, x2]).setSize(170, 110).setDepth(VEIL_D + 6).setInteractive({ useHandCursor: true });
				btns.push(ad);
				ad.once("pointerdown", async () => {
					sfx.play("click");
					btns.forEach(b => b.disableInteractive());
					const got = await h.watchAd();
					if (!sc.scene.isActive()) return;
					btns.forEach(b => b.destroy());
					if (!got) { finish(200); return; }
					burst(W / 2, cy - 20, 0xd8a0ff, 40);
					sfx.play("laserReady");
					reveal(true);
				});
			}
			btns.forEach((b, i) => {
				b.setScale(0);
				sc.tweens.add({ targets: b, scale: 1, delay: 150 + i * 90, duration: 300, ease: "Back.easeOut",
					// el del anuncio late un poco para que se note (siempre opcional)
					onComplete: () => { if (i === 1 && b.active) sc.tweens.add({ targets: b, scale: 1.06, duration: 600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" }); } });
			});
			objs.push(...btns);
			ok.once("pointerdown", () => { sfx.play("click"); btns.forEach(b => b.destroy()); finish(0); });
		};

		// ---------------- todo se va y el taller queda listo para que caiga el taladro
		const finish = (delay: number) => {
			sc.time.delayedCall(delay, () => {
				const live = objs.filter(o => o.active);
				sc.tweens.add({ targets: chest, y: chest.y + 40, alpha: 0, scale: 0.6, duration: 380, ease: "Back.easeIn" });
				sc.tweens.add({
					targets: live, alpha: 0, duration: 420, delay: 120,
					onComplete: () => { live.forEach(o => o.destroy()); h.raiseHud(false); done(parked); }
				});
			});
		};
	});
}
