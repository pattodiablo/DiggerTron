// Demo — tarjetas animadas que enseñan una mecánica ANTES de que el jugador la use (pedido de Pat, 14 dic).
//
// Escena que se lanza encima de DigTest (que queda en pausa): fondo oscuro, un "televisor" con una mini
// escena en loop hecha con las mismas texturas del juego, y un botón con el check para seguir. Sin textos
// ni números: todo se entiende mirando. DigTest decide cuándo mostrar cada una (updateDemos) y Tutorial.ts
// guarda las que ya vio ("demo_<id>").

import { plainRock } from "./WorldRocks";
import Phaser from "phaser";
import { GAME_W, GAME_H, SIDE, FULL_W, centerView } from "./Screen";
import { sfx } from "./Sfx";
import { t as tl } from "./I18n";
import { FONT, fs } from "./Fonts";

export const DEMO_IDS = ["power", "merge", "rock", "heat", "lock", "repair", "bug"] as const;
export type DemoId = typeof DEMO_IDS[number];

export interface DemoData {
	id: DemoId;
	veh: string;       // textura del vehículo (broca y pintura equipadas)
	gems: string[];    // texturas de gema: [nivel 1, nivel 2, nivel 3]
	tapMerge?: boolean;   // "merge": modo fácil (la manito toca la gema y salta sola) en vez de arrastrar
	onClose?: (skipAll: boolean) => void;   // skipAll: tocó "saltar" (no mostrar más tarjetas)
}

const SW = 540, SH = 380;            // tamaño lógico de la mini escena
const BTN_READY_MS = 900;         // los botones no responden antes (aparecen animados)
const K = 1.2, FW = SW * K, FH = SH * K;   // se dibuja agrandada: tamaño real del "televisor"
const VEH_W = 80, VEH_H = 202, TIP_X = 40.5;

/** Duración de cada loop (ms). */
const LOOP: Record<DemoId, number> = { power: 4200, merge: 7000, rock: 4400, heat: 5600, lock: 4000, repair: 4200, bug: 3200 };

export default class Demo extends Phaser.Scene {
	private d!: DemoData;
	private stage!: Phaser.GameObjects.Container;
	private btn!: Phaser.GameObjects.Container;
	private shownAt = 0;
	private closing = false;

	constructor() { super("Demo"); }

	init(d: DemoData) { this.d = d; this.closing = false; }

	create() {
		const cx = GAME_W / 2, cy = Math.round(GAME_H * 0.44);
		this.shownAt = this.time.now;
		centerView(this);
		const dim = this.add.rectangle(-SIDE, 0, FULL_W, GAME_H, 0x05080d, 0.72).setOrigin(0).setInteractive();
		// tocar afuera NO cierra (los jugadores tocan muchas veces seguidas y la cerraban sin querer): solo los botones

		// marco metálico del televisor
		const g = this.add.graphics();
		const fx = cx - FW / 2 - 16, fy = cy - FH / 2 - 16;
		g.fillStyle(0x000000, 0.45).fillRoundedRect(fx + 6, fy + 10, FW + 32, FH + 32, 22);
		g.fillStyle(0x4a5361, 1).fillRoundedRect(fx, fy, FW + 32, FH + 32, 22);
		g.fillStyle(0x6c7685, 1).fillRoundedRect(fx + 4, fy + 4, FW + 24, FH + 24, 18);
		g.fillStyle(0x1b2029, 1).fillRoundedRect(cx - FW / 2, cy - FH / 2, FW, FH, 12);
		for (const [x, y] of [[fx + 14, fy + 14], [fx + FW + 18, fy + 14], [fx + 14, fy + FH + 18], [fx + FW + 18, fy + FH + 18]]) {
			g.fillStyle(0x2c323c, 1).fillCircle(x, y, 5); g.fillStyle(0xaab3c0, 1).fillCircle(x - 1, y - 1, 2);
		}
		// pantalla: escena en loop, recortada
		const maskG = this.make.graphics({}, false).fillStyle(0xffffff).fillRoundedRect(cx - FW / 2, cy - FH / 2, FW, FH, 12);
		this.stage = this.add.container(cx, cy).setScale(K);
		this.stage.setMask(maskG.createGeometryMask());
		// brillo de vidrio encima
		const glass = this.add.graphics();
		glass.fillStyle(0xffffff, 0.05).fillRoundedRect(cx - FW / 2 + 8, cy - FH / 2 + 8, FW - 16, FH * 0.32, 10);

		// botón "entendido": círculo amarillo con el check
		const by = cy + FH / 2 + 100;
		const ring = this.add.circle(0, 0, 62, 0x000000, 0.4);
		const disc = this.add.circle(0, -4, 58, 0xffd23f).setStrokeStyle(6, 0x8a5a00);
		const chk = this.textures.exists("checkIcon")
			? this.add.image(0, -4, "checkIcon").setTint(0x3a2600)
			: this.add.text(0, -4, "OK", { fontFamily: "Arial Black", fontSize: "40px", color: "#3a2600" }).setOrigin(0.5);
		if (chk instanceof Phaser.GameObjects.Image) chk.setScale(64 / Math.max(chk.width, chk.height));
		this.btn = this.add.container(cx, by, [ring, disc, chk]).setSize(130, 130).setInteractive({ useHandCursor: true }).setAlpha(0);
		this.btn.on("pointerup", () => this.close());
		this.tweens.add({ targets: this.btn, alpha: 1, duration: 300, delay: BTN_READY_MS - 200 });

		if (this.d.id === "merge") this.title(cx, cy - FH / 2 - 66);

		// "saltar" (arriba a la derecha del televisor): flechas ▶▶| dibujadas; cierra y no muestra más tarjetas
		const sk = this.add.graphics();
		sk.fillStyle(0x000000, 0.35).fillRoundedRect(-44, -26, 92, 58, 14);
		sk.fillStyle(0x3a4250, 1).fillRoundedRect(-46, -30, 92, 56, 14);
		sk.lineStyle(3, 0x8a96a6, 1).strokeRoundedRect(-46, -30, 92, 56, 14);
		sk.fillStyle(0xdfe6ee, 1);
		sk.fillTriangle(-26, -14, -26, 10, -6, -2);
		sk.fillTriangle(-4, -14, -4, 10, 16, -2);
		sk.fillRect(18, -14, 6, 24);
		const skip = this.add.container(cx + FW / 2 - 40, cy - FH / 2 - 62, [sk]).setSize(100, 70).setInteractive({ useHandCursor: true });
		skip.on("pointerup", () => this.close(true));
		skip.setAlpha(0);
		// el cuadro del match sale solo a quien no lo entiende: un único botón
		if (this.d.id === "merge") { skip.setVisible(false); skip.disableInteractive(); }
		this.tweens.add({ targets: skip, alpha: 1, duration: 300, delay: BTN_READY_MS - 200 });

		// entrada
		const all = [g, glass, this.stage];
		all.forEach(o => (o as any).setAlpha?.(0));
		this.tweens.add({ targets: all, alpha: 1, duration: 220 });
		sfx.play("pickup");
		this.restart();
	}

	update(time: number) {
		if (this.btn && this.btn.alpha > 0.5) this.btn.setScale(1 + 0.05 * Math.sin(time / 180));
	}

	private close(skipAll = false) {
		// los botones recién responden tras BTN_READY_MS (un toque que venía de antes no la cierra)
		if (this.closing || this.time.now - this.shownAt < BTN_READY_MS) return;
		this.closing = true;
		sfx.play("drop");
		const cb = this.d.onClose;
		this.scene.stop();
		cb?.(skipAll);
	}

	// ------------------------------------------------------------------ loop

	private loopTimer?: Phaser.Time.TimerEvent;

	private restart() {
		// solo las animaciones de la pantalla (el botón vive en update)
		this.stage.list.forEach(o => this.tweens.killTweensOf(o));
		this.stage.removeAll(true);
		this.loopTimer?.remove(false);
		this.timers.forEach(t => t.remove(false)); this.timers = [];
		const run = ({ power: this.demoPower, merge: this.demoMerge, rock: this.demoRock, heat: this.demoHeat,
			lock: this.demoLock, repair: this.demoRepair, bug: this.demoBug } as Record<DemoId, () => void>)[this.d.id];
		run.call(this);
		this.loopTimer = this.time.delayedCall(LOOP[this.d.id], () => this.restart());
	}

	private timers: Phaser.Time.TimerEvent[] = [];
	private at(ms: number, fn: () => void) { this.timers.push(this.time.delayedCall(ms, fn)); }
	private tw(cfg: Phaser.Types.Tweens.TweenBuilderConfig) { return this.tweens.add(cfg); }
	private put<T extends Phaser.GameObjects.GameObject>(o: T): T { this.stage.add(o); return o; }

	// ------------------------------------------------------------------ piezas

	/** Fondo de tierra con vetas (se puede desplazar hacia arriba para simular que baja). */
	private dirt(x = 0, w = SW): Phaser.GameObjects.Rectangle {
		const bg = this.put(this.add.rectangle(x, 0, w, SH, 0x6b4426));
		const lines: Phaser.GameObjects.Rectangle[] = [];
		const n = Math.max(4, Math.round(14 * w / SW));
		for (let i = 0; i < n; i++) {
			const r = this.put(this.add.rectangle(x + Phaser.Math.Between(-w / 2 + 15, w / 2 - 15), Phaser.Math.Between(-SH / 2, SH / 2),
				Phaser.Math.Between(16, Math.min(70, w / 3)), 6, i % 2 ? 0x55351c : 0x825532));
			lines.push(r);
		}
		(bg as any).lines = lines; (bg as any).x0 = x; (bg as any).w = w;
		return bg;
	}

	/** Mueve las vetas hacia arriba (el taladro baja) durante `ms`. */
	private scrollDirt(bg: any, ms: number, speed = 0.55) {
		const lines: Phaser.GameObjects.Rectangle[] = bg.lines ?? [];
		const x0: number = bg.x0 ?? 0, w: number = bg.w ?? SW;
		const ev = this.time.addEvent({ delay: 16, repeat: Math.floor(ms / 16), callback: () => {
			for (const l of lines) { l.y -= speed * 16; if (l.y < -SH / 2 - 10) { l.y += SH + 20; l.x = x0 + Phaser.Math.Between(-w / 2 + 15, w / 2 - 15); } }
		} });
		this.timers.push(ev);
	}

	/** Mini taladro (capas del vehículo) con la punta en (x, tipY). */
	private drill(x: number, tipY: number, s = 0.9) {
		const parts = ["broca_0", "cuerpoinferior_0", "cuerpoSuperior_0", "cabina_0"].map(f =>
			this.add.image(-TIP_X * s, -VEH_H * s, this.d.veh, f).setOrigin(0, 0).setScale(s));
		const glow = this.add.ellipse(0, -VEH_H * s * 0.5, VEH_W * s * 1.35, VEH_H * s * 1.05, 0xffd23f, 1).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
		const c = this.put(this.add.container(x, tipY, [glow, ...parts]));
		(c as any).glow = glow; (c as any).bit = parts[0]; (c as any).parts = parts;
		return c;
	}

	private shake(o: Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject, ms: number, amp = 3) {
		const x0 = o.x;
		const ev = this.time.addEvent({ delay: 30, repeat: Math.floor(ms / 30), callback: () => { o.x = x0 + Phaser.Math.Between(-amp, amp); } });
		this.timers.push(ev);
		this.at(ms + 40, () => { o.x = x0; });
	}

	/** Casillero del tablero con gema opcional. */
	private slot(x: number, y: number, gem?: string) {
		const g = this.put(this.add.graphics());
		g.fillStyle(0x0d1117, 1).fillRoundedRect(x - 44, y - 44, 88, 88, 12);
		g.lineStyle(4, 0x8a96a6, 1).strokeRoundedRect(x - 44, y - 44, 88, 88, 12);
		const glow = this.put(this.add.rectangle(x, y, 84, 84, 0x9dff6b, 1).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD));
		const img = gem ? this.put(this.add.image(x, y, gem)).setScale(64 / Math.max(this.textures.getFrame(gem).width, 1)) : null;
		return { x, y, img, glow };
	}

	private hand(x: number, y: number) {
		return this.put(this.add.image(x, y + 22, "tapHand").setOrigin(0.4, 0).setScale(1.15).setAlpha(0).setDepth(10));
	}

	/** Manito que toca (x,y) en el instante `t`. */
	private tapAt(h: Phaser.GameObjects.Image, t: number, x: number, y: number) {
		this.at(t, () => {
			h.setPosition(x, y + 22).setAlpha(1).setScale(1.15);
			this.tw({ targets: h, y: y + 4, scale: 1, duration: 110, yoyo: true });
			const ring = this.put(this.add.circle(x, y, 26).setStrokeStyle(5, 0xfff2a8, 1));
			this.tw({ targets: ring, scale: 2, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
		});
	}

	private burst(x: number, y: number, color: number, n = 10, size = 7) {
		for (let k = 0; k < n; k++) {
			const a = Math.PI * 2 * k / n + Math.random() * 0.4;
			const p = this.put(this.add.rectangle(x, y, size, size, color).setAngle(Math.random() * 90));
			const d = Phaser.Math.Between(40, 90);
			this.tw({ targets: p, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, alpha: 0, angle: p.angle + 180, duration: 480, ease: "Cubic.easeOut",
				onComplete: () => p.destroy() });
		}
	}

	private star(x: number, y: number) {
		if (!this.textures.exists("icoStar")) return;
		const s = this.put(this.add.image(x, y, "icoStar").setTint(0xffd23f).setScale(0.2));
		this.tw({ targets: s, scale: 0.75, duration: 200, ease: "Back.easeOut" });
		this.tw({ targets: s, alpha: 0, y: y - 30, delay: 900, duration: 300 });
	}

	/** Palanca con su botón; devuelve setter de altura (0 abajo … 1 arriba). */
	private lever(x: number, yTop: number, yBot: number, safe = false) {
		const g = this.put(this.add.graphics());
		g.fillStyle(0x0d1117, 1).fillRoundedRect(x - 18, yTop - 20, 36, yBot - yTop + 40, 14);
		if (safe) {   // zona segura (abajo) en verde
			const ys = Phaser.Math.Linear(yBot, yTop, 0.6);
			g.fillStyle(0x3fbf5a, 0.55).fillRoundedRect(x - 14, ys, 28, yBot - ys + 16, 10);
		}
		const btn = this.put(this.add.container(x, yBot));
		const body = this.add.graphics();
		body.fillStyle(0x7a1010, 1).fillRoundedRect(-46, -26, 92, 56, 12);
		body.fillStyle(0xd23a2a, 1).fillRoundedRect(-46, -30, 92, 54, 12);
		body.fillStyle(0xffffff, 0.2).fillRoundedRect(-40, -26, 80, 16, 8);
		btn.add(body);
		if (this.textures.exists("powerIcon")) btn.add(this.add.image(0, -3, "powerIcon").setScale(0.75));
		return { btn, y: (f: number) => Phaser.Math.Linear(yBot, yTop, f) };
	}

	/** Barra vertical (calor / broca). */
	private bar(x: number, y: number, h: number, color: number) {
		const bg = this.put(this.add.rectangle(x, y, 26, h, 0x0d1117).setStrokeStyle(3, 0x8a96a6));
		const fill = this.put(this.add.rectangle(x, y + h / 2 - 3, 18, h - 6, color).setOrigin(0.5, 1));
		return { bg, fill, set: (f: number) => fill.setScale(1, Math.max(0.001, f)) };
	}

	private coinFly(x0: number, y0: number, x1: number, y1: number, n: number, delay = 0) {
		for (let k = 0; k < n; k++) {
			const c = this.put(this.add.image(x0, y0, "coin").setScale(1.3).setAlpha(0));
			this.tw({ targets: c, alpha: 1, x: x0 + Phaser.Math.Between(-40, 40), y: y0 - Phaser.Math.Between(20, 60), duration: 220, delay: delay + k * 70 });
			this.tw({ targets: c, x: x1, y: y1, scale: 0.9, duration: 380, delay: delay + 260 + k * 70, ease: "Cubic.easeIn", onComplete: () => c.destroy() });
		}
	}

	// ------------------------------------------------------------------ demos

	/** Subir la palanca → el taladro baja. */
	private demoPower() {
		const bg = this.dirt();
		const tun = this.put(this.add.rectangle(70, 0, 130, SH, 0x3a2414));
		const dr = this.drill(70, 120);
		const lv = this.lever(-170, -110, 120);
		const h = this.hand(-170, 120);
		this.at(500, () => { h.setPosition(-170, 142).setAlpha(1); this.tw({ targets: h, y: 124, scale: 1, duration: 160 }); });
		this.at(800, () => {
			this.tw({ targets: [lv.btn], y: lv.y(0.9), duration: 700, ease: "Sine.easeInOut" });
			this.tw({ targets: h, y: lv.y(0.9) + 4, duration: 700, ease: "Sine.easeInOut" });
			sfx.play("lever", 0.9);
		});
		this.at(1550, () => { this.tw({ targets: h, alpha: 0, duration: 200 }); this.scrollDirt(bg, 2500, 0.7); this.shake(dr, 2500, 2); });
		void tun;
	}

	/** Título corto (solo el cuadro del match), el mismo cartel del inicio del juego. */
	private title(x: number, y: number) {
		const t = this.add.text(x, y, tl("¡UNE PARA CRECER!"), {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(50), color: "#ffe066", stroke: "#0a0e14", strokeThickness: 10,
		}).setOrigin(0.5);
		const s1 = Math.min(1, (GAME_W - 40) / t.width);
		t.setScale(s1 * 1.6).setAlpha(0);
		this.tweens.add({ targets: t, scale: s1, alpha: 1, duration: 320, ease: "Back.easeOut" });
	}

	/** Dos fusiones seguidas; con cada una la broca crece y a la segunda rompe la roca. */
	private demoMerge() {
		const [g1, g2, g3 = g2] = this.d.gems;
		const LX = 135, LW = 190;                       // carril de tierra del taladro
		const bg = this.dirt(LX, LW);
		const dr = this.drill(LX, 85, 0.95);
		// el tablero tapa lo que las vetas se salgan del carril
		const left = LX - LW / 2, right = LX + LW / 2;
		this.put(this.add.rectangle((-SW / 2 + left) / 2, 0, left + SW / 2, SH, 0x232a35));
		this.put(this.add.rectangle((SW / 2 + right) / 2, 0, SW / 2 - right, SH, 0x232a35));

		const a = this.slot(-205, -58, g1), b = this.slot(-85, -58, g1);
		const c = this.slot(-85, 62, g2);
		this.slot(-205, 62);

		// broca chica al empezar y roca dura debajo
		const bit = ((dr as any).parts as Phaser.GameObjects.Image[])[0];
		const b0 = { s: bit.scaleX, x: bit.x, y: bit.y };
		const grow = { k: 0.7 };
		const body = ((dr as any).parts as Phaser.GameObjects.Image[]).slice(1), bodyY = body.map(p => p.y);
		const apply = () => {
			bit.setScale(b0.s * grow.k).setPosition(b0.x * grow.k, b0.y * grow.k);
			body.forEach((p, i) => p.setY(bodyY[i] + 78 * b0.s * (1 - grow.k) * (grow.k > 1 ? 0.5 : 0.85)));   // el cuerpo se apoya en la broca
		};
		apply();
		const rk = this.put(this.add.image(LX, 88, plainRock(0)).setOrigin(0.5, 0));
		rk.setScale(Math.min(150 / Math.max(rk.width, 1), (SH / 2 - 92) / Math.max(rk.height, 1)));   // entera dentro del recuadro

		// tierra que sube: la velocidad cambia con cada fusión
		const run = { v: 0 };
		const lines: Phaser.GameObjects.Rectangle[] = (bg as any).lines;
		let last = this.time.now;
		this.timers.push(this.time.addEvent({ delay: 16, loop: true, callback: () => {
			const dt = Math.min(50, this.time.now - last); last = this.time.now;
			for (const l of lines) { l.y -= run.v * dt; if (l.y < -SH / 2 + 4) l.y += SH - 8; }
			const amp = run.v > 1 ? 3 : run.v > 0.4 ? 1.5 : 0;
			dr.x = LX + (Math.random() * 2 - 1) * amp;
		} }));

		const h = this.hand(a.x, a.y);
		const level = (at: { x: number; y: number }, i: number, v: number) => {
			const go = () => {
				const glow = (dr as any).glow as Phaser.GameObjects.Ellipse;
				this.tw({ targets: glow, alpha: { from: 0.6, to: 0 }, duration: 450 });
				this.tw({ targets: grow, k: i === 1 ? 1 : 1.35, duration: 420, ease: "Back.easeOut", onUpdate: apply });
				sfx.play("modSpawn");
				this.burst(LX, 85, 0xffe08a, 8, 6);
				if (i === 2) this.at(450, () => {
					rk.setVisible(false); this.burst(LX, 110, 0x9a8a7a, 16, 12); sfx.play("rockBreak"); run.v = v;
				});
			};
			if (!this.textures.exists("icoBolt")) { go(); return; }
			const bolt = this.put(this.add.image(at.x, at.y, "icoBolt").setTint(0xffd23f).setScale(0.4));
			this.tw({ targets: bolt, scale: 0.9, duration: 150 });
			this.tw({ targets: bolt, x: LX, y: dr.y - 90, duration: 380, delay: 150, ease: "Cubic.easeIn", onComplete: () => { bolt.destroy(); go(); } });
		};
		this.demoJoin(h, 500, a, b, g1, g2, () => level(b, 1, 0));
		this.demoJoin(h, 3000, b, c, g2, g3, () => level(c, 2, 0.6));
	}

	/** La manito une la gema de `a` con la de `b` (tocándola o arrastrándola, según el modo) en el instante `t`. */
	private demoJoin(h: Phaser.GameObjects.Image, t: number, a: ReturnType<Demo["slot"]>, b: ReturnType<Demo["slot"]>, from: string, to: string, done: () => void) {
		const sc = (k: string) => 64 / Math.max(this.textures.getFrame(k).width, 1);
		this.at(t, () => {
			this.tw({ targets: [a.glow, b.glow], alpha: { from: 0, to: 0.45 }, duration: 200, yoyo: true, repeat: 1 });
			h.setPosition(a.x, a.y + 50).setScale(1.15).setAlpha(0);
			this.stage.bringToTop(h);
			this.tw({ targets: h, y: a.y + 4, alpha: 1, duration: 260, ease: "Cubic.easeOut" });
			this.tw({ targets: h, scale: 1, duration: 110, delay: 300 });
		});
		this.at(t + 460, () => {
			a.img!.setVisible(false);
			const gem = this.put(this.add.image(a.x, a.y, from).setScale(sc(from) * 1.2));
			this.stage.bringToTop(h);
			const ring = this.put(this.add.circle(a.x, a.y, 26).setStrokeStyle(5, 0xfff2a8, 1));
			this.tw({ targets: ring, scale: 2, alpha: 0, duration: 350, onComplete: () => ring.destroy() });
			const tap = !!this.d.tapMerge, ms = tap ? 420 : 650, hop = { t: 0 };
			if (tap) this.tw({ targets: h, scale: 1.15, alpha: 0, duration: 260, delay: 60 });
			this.tw({ targets: hop, t: 1, duration: ms, ease: "Sine.easeInOut",
				onUpdate: () => {
					gem.setPosition(a.x + (b.x - a.x) * hop.t, a.y + (b.y - a.y) * hop.t - (tap ? Math.sin(hop.t * Math.PI) * 45 : 0));
					if (!tap) h.setPosition(gem.x, gem.y + 4);
				},
				onComplete: () => {
					gem.destroy();
					if (!tap) this.tw({ targets: h, scale: 1.15, alpha: 0, duration: 220 });
					b.img!.setTexture(to).setScale(sc(to) * 0.4);
					this.tw({ targets: b.img, scale: sc(to) * 1.15, duration: 280, ease: "Back.easeOut" });
					const flash = this.put(this.add.circle(b.x, b.y, 40, 0xffffff, 0.9).setBlendMode(Phaser.BlendModes.ADD));
					this.tw({ targets: flash, scale: 2, alpha: 0, duration: 320, onComplete: () => flash.destroy() });
					this.burst(b.x, b.y, 0xffd23f, 12);
					sfx.play("merge", 1);
					this.at(250, done);
				} });
		});
	}

	/** Roca bajo el taladro: tocarla la rompe más rápido y da monedas. */
	private demoRock() {
		const bg = this.dirt();
		const dr = this.drill(0, 30, 0.85);
		const rk = this.put(this.add.image(0, 30, plainRock(0)).setOrigin(0.5, 0).setScale(1));
		const s0 = Math.min(1.4, 240 / Math.max(rk.width, 1)); rk.setScale(s0);
		this.shake(dr, 3000, 2);
		const sparks = () => this.burst(0, 34, 0xffe08a, 4, 5);
		for (let t = 200; t < 3000; t += 260) this.at(t, sparks);
		const h = this.hand(0, 100);
		const rcy = 30 + rk.displayHeight * 0.5;
		for (const [i, t] of [700, 1150, 1600, 2050].entries()) {
			this.tapAt(h, t, 30 + i * 6, rcy);
			this.at(t + 60, () => {
				this.tw({ targets: rk, scaleX: s0 * 0.94, scaleY: s0 * 0.94, duration: 70, yoyo: true });
				this.burst(30, rcy, 0x8a7a6a, 6, 8);
				sfx.play("rockHit", 0.5);
			});
		}
		this.at(2500, () => {
			rk.setVisible(false); h.setAlpha(0);
			this.burst(0, rcy, 0x9a8a7a, 16, 12);
			sfx.play("rockBreak");
			this.coinFly(0, rcy, 0, -SH / 2 + 20, 5);
			this.tw({ targets: dr, y: dr.y + 90, duration: 900, ease: "Cubic.easeIn" });
			this.scrollDirt(bg, 1400, 0.6);
		});
	}

	/** Roca roja con la palanca arriba → calor. Bajar la palanca a la zona verde lo enfría. */
	private demoHeat() {
		this.dirt();
		const dr = this.drill(40, 40, 0.8);
		const rk = this.put(this.add.image(40, 40, plainRock(1)).setOrigin(0.5, 0).setTint(0xff6a50));
		rk.setScale(Math.min(1.3, 210 / Math.max(rk.width, 1)));
		const lv = this.lever(-190, -120, 120, true);
		lv.btn.y = lv.y(1);
		const bar = this.bar(200, 0, 220, 0xff4d3a);
		if (this.textures.exists("gaugeHeat")) this.put(this.add.image(200, -135, "gaugeHeat").setScale(0.8));
		bar.set(0.05);
		this.shake(dr, 4800, 2);
		const parts = (dr as any).parts as Phaser.GameObjects.Image[];
		// se calienta
		const heat = { v: 0.05 };
		this.tw({ targets: heat, v: 0.95, duration: 1700, delay: 200, onUpdate: () => {
			bar.set(heat.v);
			const k = Math.round(255 - heat.v * 140);
			parts.forEach(p => p.setTint(Phaser.Display.Color.GetColor(255, k, k)));
		} });
		for (let t = 600; t < 2000; t += 300) this.at(t, () => this.burst(40, 40, 0xff7a3a, 3, 6));
		const h = this.hand(-190, lv.y(1));
		this.at(2000, () => { h.setPosition(-190, lv.y(1) + 22).setAlpha(1); this.tw({ targets: h, y: lv.y(1) + 4, scale: 1, duration: 150 }); });
		this.at(2250, () => {
			this.tw({ targets: lv.btn, y: lv.y(0.4), duration: 600, ease: "Sine.easeInOut" });
			this.tw({ targets: h, y: lv.y(0.4) + 4, duration: 600, ease: "Sine.easeInOut" });
			sfx.play("lever", 0.4);
		});
		this.at(2950, () => {
			this.tw({ targets: h, alpha: 0, duration: 200 });
			this.tw({ targets: heat, v: 0.05, duration: 1300, onUpdate: () => {
				bar.set(heat.v);
				const k = Math.round(255 - heat.v * 140);
				parts.forEach(p => p.setTint(Phaser.Display.Color.GetColor(255, k, k)));
			} });
		});
		this.at(4300, () => { rk.setVisible(false); this.burst(40, 90, 0xff6a50, 14, 10); sfx.play("rockBreak"); this.coinFly(40, 90, 40, -SH / 2 + 20, 4); });
	}

	/** Monedas → tocar el candado → casillero nuevo. */
	private demoLock() {
		this.put(this.add.rectangle(0, 0, SW, SH, 0x232a35));
		const [g1] = this.d.gems;
		this.slot(-130, 40, g1);
		const s = this.slot(0, 40);
		this.slot(130, 40, g1);
		const plate = this.put(this.add.rectangle(s.x, s.y, 86, 86, 0x2c323c).setStrokeStyle(4, 0xffd23f));
		const lk = this.put(this.add.image(s.x, s.y - 4, "lock").setScale(2.2));
		const hud = this.put(this.add.image(-20, -SH / 2 + 40, "coin").setScale(1.6));
		void hud;
		this.coinFly(-200, -60, -20, -SH / 2 + 40, 6, 200);
		this.at(900, () => { this.tw({ targets: plate, scale: 1.08, duration: 200, yoyo: true, repeat: 3 }); });
		const h = this.hand(s.x, s.y);
		this.tapAt(h, 1600, s.x, s.y);
		this.at(1700, () => {
			sfx.play("unlock");
			this.coinFly(-20, -SH / 2 + 40, s.x, s.y, 4);
			this.tw({ targets: lk, y: lk.y - 70, angle: 25, alpha: 0, duration: 500, delay: 350 });
			this.tw({ targets: plate, alpha: 0, duration: 300, delay: 450 });
			this.at(800, () => { this.burst(s.x, s.y, 0xffd23f, 12); h.setAlpha(0); });
		});
		this.at(2700, () => {
			const gem = this.put(this.add.image(s.x, -SH / 2 - 30, g1).setScale(64 / Math.max(this.textures.getFrame(g1).width, 1)));
			this.tw({ targets: gem, y: s.y, duration: 450, ease: "Bounce.easeOut" });
		});
	}

	/** Broca gastada: arrastrar una gema a la broca la repara. */
	private demoRepair() {
		this.dirt();
		const dr = this.drill(-60, 60, 0.9);
		const bit = (dr as any).bit as Phaser.GameObjects.Image;
		bit.setTint(0x7a5040);
		const bar = this.bar(90, -40, 200, 0xff4d3a);
		if (this.textures.exists("gaugeBit")) this.put(this.add.image(90, -165, "gaugeBit").setScale(0.8));
		bar.set(0.15);
		const blink = this.tw({ targets: bar.fill, alpha: 0.3, duration: 250, yoyo: true, repeat: 3 });
		void blink;
		for (let t = 100; t < 1500; t += 220) this.at(t, () => this.burst(-60, 58, 0xffe08a, 3, 5));
		const [g1] = this.d.gems;
		const s = this.slot(190, 110, g1);
		const h = this.hand(s.x, s.y);
		const ghost = this.put(this.add.image(s.x, s.y, g1).setScale(s.img!.scaleX * 1.2).setAlpha(0));
		this.at(1200, () => { h.setPosition(s.x, s.y + 22).setAlpha(1); this.tw({ targets: h, y: s.y + 4, scale: 1, duration: 150 }); });
		this.at(1400, () => {
			s.img!.setAlpha(0.25); ghost.setAlpha(0.95);
			this.tw({ targets: [h], x: -60, y: 30, duration: 750, ease: "Sine.easeInOut" });
			this.tw({ targets: [ghost], x: -60, y: 26, duration: 750, ease: "Sine.easeInOut" });
		});
		this.at(2200, () => {
			ghost.destroy(); s.img!.setVisible(false); this.tw({ targets: h, alpha: 0, duration: 200 });
			this.burst(-60, 30, 0xffd23f, 14);
			if (this.textures.exists("wrenchIcon")) {
				const w = this.put(this.add.image(-60, 20, "wrenchIcon").setScale(0.5));
				this.tw({ targets: w, scale: 1.4, angle: 40, duration: 260, ease: "Back.easeOut" });
				this.tw({ targets: w, x: 90, y: -40, scale: 0.8, alpha: 0, duration: 450, delay: 450 });
			}
			sfx.play("unlock");
			const v = { f: 0.15 };
			bar.fill.setFillStyle(0x9dff6b);
			this.tw({ targets: v, f: 1, duration: 900, delay: 500, onUpdate: () => bar.set(v.f) });
			this.at(500, () => bit.clearTint());
		});
	}

	/** Bicho en el tablero: tocarlo lo aplasta. */
	private demoBug() {
		this.put(this.add.rectangle(0, 0, SW, SH, 0x232a35));
		const [g1] = this.d.gems;
		this.slot(-120, 30, g1);
		const s = this.slot(0, 30, g1);
		this.slot(120, 30, g1);
		const bug = this.put(this.add.image(s.x, s.y, "bug"));
		bug.setScale(80 / Math.max(bug.width, bug.height));
		const bs = bug.scaleX;
		this.tw({ targets: bug, angle: { from: -8, to: 8 }, duration: 140, yoyo: true, repeat: 6 });
		const h = this.hand(s.x, s.y);
		this.tapAt(h, 1100, s.x, s.y);
		this.at(1180, () => {
			sfx.play("rockHit", 0.6);
			this.tw({ targets: bug, scaleY: bs * 0.2, scaleX: bs * 1.3, alpha: 0, duration: 260 });
			this.burst(s.x, s.y, 0x8bd450, 12);
			this.at(400, () => h.setAlpha(0));
		});
	}
}
