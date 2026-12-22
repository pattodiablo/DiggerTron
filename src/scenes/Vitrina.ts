// Vitrina — colección de gemas finales en el taller (Pat, 22 dic: hay jugadores que las coleccionan).
//
// · Un hueco por mundo (los 17 de Eras.PLANETS, una repisa por planeta), con la gema final de ese mundo y su color.
// · Al superar un mundo entran: 1 por vencer al guardián + las que quedaron en el tablero (las usadas en el láser no).
//   Los datos se guardan apenas se llega al taller (Garage.create); celebrate() solo los cuenta en pantalla, de a una.
// · En las eras siguientes los mundos se repiten: suman en el mismo hueco (×2, ×3…).
// · Al volver a jugar partidas de antes de la vitrina, ensure() pone la gema de cada mundo que ya estaba superado.

import Phaser from "phaser";
import { ERA_WORLDS, PLANETS } from "./Eras";
import { finalGemColor, finalGemTexture, gemSlotOf } from "./FinalGem";
import { FONT, fs } from "./Fonts";
import { FULL_W, GAME_H, GAME_W, SIDE } from "./Screen";
import { sfx } from "./Sfx";
import { drawPlanet } from "./PlanetArt";
import { store } from "./Store";
import { fmtCoins } from "./Upgrades";

const KEY = "diggertron.vitrina.v1";
const sum = (a: number[]) => a.reduce((n, v) => n + v, 0);

let data: number[] | null = load();   // null = todavía no existe (partida nueva o de antes de la vitrina)

function load(): number[] | null {
	const s = store.getJson<{ n?: unknown }>(KEY);
	if (!s || !Array.isArray(s.n)) return null;
	const n = s.n as unknown[];
	return Array.from({ length: ERA_WORLDS }, (_, i) => {
		const v = n[i];
		return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
	});
}

function write() { try { store.setJson(KEY, { n: data }); } catch { /* sin almacenamiento */ } }

export const vitrina = {
	/** Primera vez: una gema por cada mundo superado hasta `beaten`. Si la vitrina ya existe no hace nada. */
	ensure(beaten: number) {
		if (data) return;
		data = Array(ERA_WORLDS).fill(0);
		for (let w = 1; w <= beaten; w++) data[gemSlotOf(w)]++;
		write();
	},
	counts: () => data ? [...data] : Array<number>(ERA_WORLDS).fill(0),
	total: () => sum(data ?? []),
	add(world: number, n: number) {
		data ??= Array(ERA_WORLDS).fill(0);
		data[gemSlotOf(world)] += n;
		write();
	},
	reset() { data = null; store.remove(KEY); },
};

const W = GAME_W, H = GAME_H, CX = W / 2;
const GOLD = 0xf2c94c, WOOD = 0x4a2f1c, WOOD_D = 0x2c1a0e, WOOD_L = 0x7a5232;
const PANEL = { x: 30, y: Math.round(H / 2 - 520), w: W - 60, h: 990 };
const ROW_Y0 = PANEL.y + 160, ROW_H = 192;    // repisas
const TOTAL_Y = PANEL.y + 72;
const TRAY_Y = PANEL.y + PANEL.h - 44;        // de aquí salen las gemas que se cuentan
const txt = (size: number, color = "#ffffff") => ({
	fontFamily: FONT, fontStyle: "bold", fontSize: fs(size), color, stroke: "#0a0e14", strokeThickness: Math.round(size / 6)
});

/** La vitrina en chiquito (mueble de madera con seis gemas), centrada en 0,0: ícono de los botones que la abren. */
export function vitrinaIcon(scene: Phaser.Scene, w: number, h: number): Phaser.GameObjects.GameObject[] {
	const g = scene.add.graphics(), n = vitrina.counts(), r = w * 0.12, m = w * 0.09;
	g.fillStyle(0x000000, 0.45); g.fillRoundedRect(-w / 2 + 2, -h / 2 + 4, w, h, r);
	g.fillStyle(WOOD, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
	g.lineStyle(Math.max(2, w * 0.04), GOLD, 1); g.strokeRoundedRect(-w / 2, -h / 2, w, h, r);
	g.fillStyle(WOOD_D, 1); g.fillRect(-w / 2 + m, -h / 2 + m, w - 2 * m, h - 2 * m);
	const out: Phaser.GameObjects.GameObject[] = [g];
	const rowH = (h - 2 * m) / 2, cell = (w - 2 * m) / 3;
	for (let k = 0; k < 6; k++) {
		const row = Math.floor(k / 3), y0 = -h / 2 + m + rowH * row;
		if (k % 3 === 0) { g.fillStyle(WOOD_L, 1); g.fillRect(-w / 2 + m, y0 + rowH - h * 0.05, w - 2 * m, h * 0.05); }
		const img = scene.add.image(-w / 2 + m + cell * (k % 3 + 0.5), y0 + rowH * 0.46, finalGemTexture(scene, k)).setScale(cell * 0.92 / 66);
		if (!n[k]) img.setTint(0x000000).setTintMode(Phaser.TintModes.FILL).setAlpha(0.45);
		out.push(img);
	}
	return out;
}

/**
 * Montón de gemas ganadas (acceso a la vitrina en el taller): una de cada mundo que ya tiene y después las repetidas,
 * apiladas desde el piso de un hueco de w × h con el piso en y = 0, centrado en x = 0. Sin gemas: tres siluetas.
 */
export function vitrinaPile(scene: Phaser.Scene, w: number, h: number): Phaser.GameObjects.Image[] {
	const left = vitrina.counts(), COLS = 4, cell = w / COLS, rowH = cell * 0.84;
	const max = Math.floor((h - cell) / rowH + 1) * COLS - 2;
	const slots: number[] = [];
	for (let more = true; more && slots.length < max;) {
		more = false;
		left.forEach((n, i) => { if (n > 0 && slots.length < max) { left[i]--; slots.push(i); more = true; } });
	}
	const empty = !slots.length;
	if (empty) slots.push(0, 1, 2);
	const out: Phaser.GameObjects.Image[] = [];
	for (let row = 0, k = 0; k < slots.length; row++) {
		const cols = row % 2 ? COLS - 1 : COLS, n = Math.min(cols, slots.length - k);
		for (let c = 0; c < n; c++, k++) {
			const img = scene.add.image((c - (n - 1) / 2) * cell, -cell / 2 - row * rowH, finalGemTexture(scene, slots[k]))
				.setScale(cell * 1.08 / 66);   // sin girar: rotadas salen recortadas en algunos equipos (lotes multitextura de Phaser 4)
			if (empty) img.setTint(0x9a5cf0).setTintMode(Phaser.TintModes.FILL).setAlpha(0.6);
			out.push(img);
		}
	}
	return out;
}

interface Niche { x: number; y: number; img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Graphics; tag: Phaser.GameObjects.Text; }

/** La vitrina en pantalla. browse() la abre para mirar; celebrate() hace el conteo al superar un mundo. */
export class VitrinaView {
	private box: Phaser.GameObjects.Container | null = null;
	private niches: Niche[] = [];
	private totalText!: Phaser.GameObjects.Text;
	private totalGem!: Phaser.GameObjects.Image;
	private shown: number[] = [];

	constructor(private scene: Phaser.Scene, private depth = 100) {}

	/** Con los tweens de la escena en pausa (dentro de la partida) se abre y se cierra sin animación. */
	browse(onClose?: () => void) {
		if (this.box) return;
		this.open(vitrina.counts(), -1, () => { sfx.play("click"); this.close(); onClose?.(); });
	}

	/**
	 * Conteo al superar un mundo: la gema del guardián entra en su hueco y después, una por una, las `extra` que quedaron
	 * en el tablero, mientras sube el total. Un toque lo termina de golpe; se cierra solo.
	 */
	celebrate(world: number, extra: number, before: number[]): Promise<void> {
		const sc = this.scene, slot = gemSlotOf(world), key = finalGemTexture(sc, slot), color = finalGemColor(world);
		return new Promise(done => {
			const timers: Phaser.Time.TimerEvent[] = [], flying = new Set<Phaser.GameObjects.Image>();
			let ending = false;
			const at = (ms: number, fn: () => void) => { timers.push(sc.time.delayedCall(ms, fn)); };
			const finish = (hold: number) => {
				if (ending) return;
				ending = true;
				sc.time.delayedCall(hold, () => { this.close(); done(); });
			};
			this.open(before, slot, () => {
				if (ending) return;
				timers.forEach(t => t.remove());
				flying.forEach(o => { sc.tweens.killTweensOf(o); o.destroy(); });
				const left = before[slot] + 1 + extra - this.shown[slot];
				if (left > 0) this.land(slot, left, color, 0);
				finish(700);
			});
			const n = this.niches[slot], box = this.box!;
			const fly = (img: Phaser.GameObjects.Image, ms: number, k: number) => sc.tweens.add({
				targets: img, x: n.x, y: n.y, scale: 1, duration: ms, ease: "Cubic.easeIn",
				onComplete: () => { flying.delete(img); img.destroy(); this.land(slot, 1, color, k); }
			});
			// 1) la gema del guardián: grande al centro, y a su hueco
			const hero = sc.add.image(CX, H / 2, key).setScale(0).setAngle(-25);
			box.add(hero); flying.add(hero);
			sc.tweens.add({ targets: hero, scale: 4, angle: 0, delay: 350, duration: 380, ease: "Back.easeOut", onStart: () => sfx.play("discover") });
			at(1150, () => fly(hero, 380, 0));
			// 2) las del tablero esperan en fila abajo y entran de a una, cada vez más seguidas
			const step = Math.min(300, 2200 / Math.max(1, extra));
			for (let k = 0; k < extra; k++) {
				const gap = Math.min(62, 580 / extra);
				const g = sc.add.image(CX + (k - (extra - 1) / 2) * gap, TRAY_Y, key).setScale(0);
				box.add(g); flying.add(g);
				sc.tweens.add({ targets: g, scale: 0.8, delay: 500 + k * 50, duration: 240, ease: "Back.easeOut" });
				at(1750 + k * step, () => { box.bringToTop(g); fly(g, 300, k + 1); });
			}
			at(1750 + (extra ? (extra - 1) * step + 300 : 0) + 100, () => finish(1100));
		});
	}

	/** Llegan `n` gemas a un hueco: destello, golpe y sube el total. */
	private land(slot: number, n: number, color: number, k: number) {
		if (!this.box) return;
		const sc = this.scene, c = this.niches[slot];
		this.shown[slot] += n;
		this.refresh();
		sfx.play(k === 0 ? "unlock" : "merge", k === 0 ? undefined : Math.min(6, Math.floor(k / 2)));
		const ring = sc.add.circle(c.x, c.y, 34).setStrokeStyle(6, color, 1);
		this.box.add(ring);
		sc.tweens.add({ targets: ring, scale: 2.2, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
		sc.tweens.killTweensOf([c.img, this.totalText, this.totalGem]);
		c.img.setScale(1); this.totalText.setScale(1); this.totalGem.setScale(1);
		sc.tweens.add({ targets: c.img, scale: 1.3, duration: 90, yoyo: true });
		sc.tweens.add({ targets: [this.totalText, this.totalGem], scale: 1.22, duration: 90, yoyo: true });
	}

	private refresh() {
		this.niches.forEach((c, i) => {
			const n = this.shown[i];
			// hueco vacío: solo la silueta de la gema
			if (n > 0) c.img.clearTint().setTintMode(Phaser.TintModes.MULTIPLY).setAlpha(1);
			else c.img.setTint(0x000000).setTintMode(Phaser.TintModes.FILL).setAlpha(0.45);
			c.glow.setVisible(n > 0);
			c.tag.setText(n > 1 ? `×${fmtCoins(n)}` : "");
		});
		this.totalText.setText(`×${fmtCoins(sum(this.shown))}`);
		const w = 66 + 14 + this.totalText.width;
		this.totalGem.setX(CX - w / 2 + 33); this.totalText.setX(CX - w / 2 + 80 + this.totalText.width / 2);
	}

	private open(counts: number[], focus: number, onTap: () => void) {
		const sc = this.scene;
		this.shown = [...counts]; this.niches = [];
		const veil = sc.add.rectangle(-SIDE, 0, FULL_W, H, 0x05070b, 0.84).setOrigin(0, 0).setInteractive();
		veil.on("pointerdown", onTap);
		const g = sc.add.graphics();
		const { x, y, w, h } = PANEL;
		// mueble de madera con marco dorado
		g.fillStyle(0x000000, 0.5); g.fillRoundedRect(x + 6, y + 10, w, h, 26);
		g.fillStyle(WOOD, 1); g.fillRoundedRect(x, y, w, h, 26);
		g.lineStyle(5, GOLD, 1); g.strokeRoundedRect(x, y, w, h, 26);
		g.lineStyle(3, WOOD_D, 1); g.strokeRoundedRect(x + 9, y + 9, w - 18, h - 18, 19);
		g.fillStyle(0x0b0e14, 0.85); g.fillRoundedRect(CX - 140, TOTAL_Y - 44, 280, 88, 44);
		g.lineStyle(3, GOLD, 0.8); g.strokeRoundedRect(CX - 140, TOTAL_Y - 44, 280, 88, 44);
		const items: Phaser.GameObjects.GameObject[] = [veil, g];
		let slot = 0;
		PLANETS.forEach((p, r) => {
			const ry = ROW_Y0 + r * ROW_H, bx = x + 26, bw = w - 52, bh = ROW_H - 26;
			g.fillStyle(WOOD_D, 1); g.fillRoundedRect(bx, ry, bw, bh, 12);
			g.fillStyle(p.planet[0], 0.35); g.fillRoundedRect(bx + 4, ry + 4, bw - 8, bh - 8, 10);
			g.fillStyle(WOOD_L, 1); g.fillRect(bx, ry + bh - 16, bw, 12);        // repisa
			g.fillStyle(0xffffff, 0.18); g.fillRect(bx, ry + bh - 16, bw, 3);
			const planet = sc.add.graphics().setPosition(bx + 50, ry + bh / 2 - 6);
			drawPlanet(planet, p.look, 27);
			items.push(planet);
			const x0 = bx + 98, cell = (bw - 108) / p.worlds.length;
			const first = slot;
			p.worlds.forEach((_, m) => {
				const cx = x0 + cell * (m + 0.5), cy = ry + 62, s = slot++;
				const glow = sc.add.graphics().setPosition(cx, cy);
				const col = finalGemColor(s + 1);
				for (const [rad, a] of [[48, 0.12], [40, 0.16], [32, 0.2]]) { glow.fillStyle(col, a); glow.fillCircle(0, 0, rad); }
				const img = sc.add.image(cx, cy, finalGemTexture(sc, s));
				const tag = sc.add.text(cx, ry + 118, "", txt(24, "#ffe066")).setOrigin(0.5);
				this.niches.push({ x: cx, y: cy, img, glow, tag });
				items.push(glow, img, tag);
			});
			// planeta completo: ✔
			if (counts.slice(first, slot).every(n => n > 0) && sc.textures.exists("checkIcon")) items.push(sc.add.image(bx + 70, ry + bh / 2 + 16, "checkIcon"));
		});
		this.totalGem = sc.add.image(CX, TOTAL_Y, finalGemTexture(sc, focus >= 0 ? focus : 0));
		this.totalText = sc.add.text(CX, TOTAL_Y, "", txt(50)).setOrigin(0.5);
		items.push(this.totalGem, this.totalText);
		if (focus < 0) {   // al mirarla: ✕ para cerrar (tocar en cualquier lado también cierra)
			const c = sc.add.graphics().setPosition(x + w - 48, y + 48);
			c.fillStyle(0xd23a3a, 1); c.fillRoundedRect(-24, -24, 48, 48, 12);
			c.lineStyle(3, 0x0a0e14, 1); c.strokeRoundedRect(-24, -24, 48, 48, 12);
			c.lineStyle(7, 0xffffff, 1); c.lineBetween(-10, -10, 10, 10); c.lineBetween(10, -10, -10, 10);
			items.push(c);
		}
		this.box = sc.add.container(0, 0, items).setDepth(this.depth);
		this.refresh();
		if (this.still()) return;
		this.box.setAlpha(0);
		sc.tweens.add({ targets: this.box, alpha: 1, duration: 200 });
	}

	private still() { return (this.scene.tweens as unknown as { paused: boolean }).paused; }

	private close() {
		const b = this.box;
		if (!b) return;
		this.box = null;
		if (this.still()) { b.destroy(); return; }
		this.scene.tweens.add({ targets: b, alpha: 0, duration: 200, onComplete: () => b.destroy() });
	}
}
