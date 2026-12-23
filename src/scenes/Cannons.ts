import Phaser from "phaser";
import { sfx } from "./Sfx";

/**
 * Cañón del vehículo y bichos de gema (Pat, 23 dic: "lógica Diablo": disparan solos, eliminar bichos da
 * experiencia y con el nivel el vehículo queda cada vez más armado; "para conseguir las gemas hay que eliminar a los bichos").
 *
 * · UN cañón, al centro y desde el inicio (Pat, 23 dic); crece con el nivel. Apunta y dispara solo. Cada FUSIÓN le carga tiros potentes (más con gemas altas y cadenas);
 *   si no hay bichos a la vista la carga se guarda (la boca queda encendida) para los próximos.
 * · Las gemas del túnel vienen DENTRO de bichos hechos de gema. Al acercarse el taladro saltan de la tierra y vuelan
 *   al vehículo; al destruirlos sueltan su gema, que va al tablero como siempre. Hay los mismos bichos que gemas había:
 *   si ya hay BUG_MAX volando, los demás se quedan en la tierra y los aplasta la broca (la gema nunca se pierde).
 * · Lo que pasa fuera de aquí (daño al casco, gema, experiencia, partículas) lo hace DigTest con RaidHost.
 *
 * Arte de PRUEBA: si Preload carga imágenes con las claves BUG_TEX + "0"/"1" (dos cuadros, en grises: se tiñen
 * del color de la gema, que se dibuja encima en el centro) se usan esas.
 */
export const BUG_TEX = "gemBug";
const MOUNT_TEX = "cannonMount", BARREL_TEX = "cannonBarrel", SHOT_TEX = "cannonShot";
const CAP_TEX = "cannonCap", LENS_TEX = "cannonLens";
const BARREL_PIVOT = 0.1;                         // dónde gira el tubo (fracción de su largo)
export const BUG_PX = 3, BUG_GEM = 0.56;           // escala del bicho y de la gema que lleva adentro
const PX = BUG_PX;                                     // píxel del arte, igual que el vehículo

export const CANNON_LAST_WORLD = 1;               // PRUEBA: solo en el mundo 1 (subir para llevarlo al resto)
/** Nivel del jugador con el que el cañón crece (es siempre el mismo, uno solo y al centro). */
export const CANNON_LEVELS = [1, 6, 12, 20];
/** Cómo es en cada etapa: largo y alto del tubo (px de arte), color de la boca, s entre tiros y fuerza del tiro. */
const TIERS = [
	{ len: 27, h: 13, dark: "#a34f14", mid: "#e8842f", light: "#ffc070", fire: 0.6, dmg: 1 },
	{ len: 30, h: 15, dark: "#a87a10", mid: "#f2bb2e", light: "#ffeb8a", fire: 0.44, dmg: 1 },
	{ len: 33, h: 17, dark: "#14708f", mid: "#36c3e8", light: "#b5f4ff", fire: 0.32, dmg: 2 },
	{ len: 36, h: 20, dark: "#7a1fa0", mid: "#c657f0", light: "#f3c4ff", fire: 0.22, dmg: 2 },
];

const BUG_MAX = 6, BUG_MAX_CALM = 2;              // a la vez en pantalla (rendimiento); el 2.º, al empezar el mundo
const BUG_SPEED: [number, number] = [190, 250];   // px/s al trepar por el costado (cerca del casco frenan)
const BUG_TOUGH = 0.25;                           // probabilidad de aguantar un tiro más
const BITE = 0.0018;                              // casco/s por bicho pegado (× Blindaje)
const FIRE_HOT_S = 0.1;                           // s entre tiros potentes: salen en ráfaga
const SHOT_V = 1300;                              // px/s
const HOT_MAX = 12;                               // tiros potentes guardados como máximo
const SHOT_COLOR = 0xff4fd8;                      // rosado del mega láser: los tiros son rayos alargados (Pat, 23 dic)

/** Una gema que viaja dentro de un bicho. */
export interface Carried { img: Phaser.GameObjects.Image; type: number; row: number; }
interface CaveBug {
	img: Phaser.GameObjects.Image; gem: Carried; hp: number; side: number; ox: number; oy: number; v: number;
	phase: number; climbing: boolean; stuck: boolean; hit: number; aimed: number;
}
interface Cannon {
	root: Phaser.GameObjects.Container; barrel: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; lens: Phaser.GameObjects.Image;
	tier: number; wait: number; kick: number;
}
interface Shot { img: Phaser.GameObjects.Image; to: CaveBug; dmg: number; live: boolean; }

export interface RaidHost {
	/** Borde de arriba del vehículo y su centro, en pantalla. */
	rig: () => { x: number; top: number };
	level: () => number;
	/** Centro del ojo de buey dentro del vehículo: ahí va el cañón. */
	seat: () => { x: number; y: number };
	/** Color de la energía que lleva el núcleo (luz del cañón). */
	fuel: () => number;
	/** 0 al empezar el mundo … 1: cuántos bichos vuelan a la vez y cuánto muerden. */
	danger: () => number;
	bite: (amount: number) => void;
	/** Murió un bicho: su gema va al tablero, experiencia y estallido. */
	killed: (gem: Carried, x: number, y: number) => void;
	/** Salió de la pared: tierra. */
	burst: (x: number, y: number) => void;
	spark: (x: number, y: number, n: number) => void;
}

export class Cannons {
	private cannon: Cannon | null = null;
	private bugs: CaveBug[] = [];
	private shots: Shot[] = [];
	private hot: number[] = [];                       // daño de cada tiro potente guardado

	constructor(private scene: Phaser.Scene, private rigBox: Phaser.GameObjects.Container, private host: RaidHost) {
		buildTextures(scene);
	}

	get alive() { return this.bugs.length; }
	get on() { return !!this.cannon; }
	/** Hay lugar para otro bicho volando. */
	get canTake() { return this.on && this.bugs.length < Math.round(Phaser.Math.Linear(BUG_MAX_CALM, BUG_MAX, this.host.danger())); }
	/** Gemas que van volando dentro de bichos (el director de gemas las cuenta como en camino). */
	get carried() { return this.bugs.map(b => b.gem); }

	/** Pone el cañón en el centro del vehículo, donde estaba el ojo de buey. */
	mount() {
		if (this.cannon) return;
		const s = this.scene, at = this.host.seat(), tier = this.tierNow();
		const add = (key: string) => s.add.image(0, 0, key).setScale(PX);
		const glow = s.add.image(0, 0, "softGlow").setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
		const barrel = add(BARREL_TEX + tier).setOrigin(BARREL_PIVOT, 0.5).setRotation(Math.PI / 2);
		const lens = add(LENS_TEX);
		const root = s.add.container(at.x, at.y, [add(MOUNT_TEX), glow, barrel, add(CAP_TEX), lens]);
		this.rigBox.add(root);
		this.cannon = { root, barrel, glow, lens, tier, wait: 0.3, kick: 0 };
	}

	private tierNow() {
		const lv = this.host.level();
		return Math.max(0, CANNON_LEVELS.filter(l => lv >= l).length - 1);
	}

	/** Subió de nivel: quizás el cañón crece. */
	levelUp() {
		const c = this.cannon, tier = this.tierNow();
		if (!c || tier <= c.tier) return;
		c.tier = tier;
		const s = this.scene;
		c.barrel.setTexture(BARREL_TEX + tier);
		sfx.play("cannonGet");
		this.host.spark(this.rigBox.x + c.root.x, this.rigBox.y + c.root.y, 14);
		s.tweens.killTweensOf(c.root);
		s.tweens.add({ targets: c.root, scale: { from: 1.7, to: 1 }, duration: 420, ease: "Bounce.easeOut" });
		const ring = s.add.circle(c.root.x, c.root.y, 36).setStrokeStyle(6, 0xffd23f, 1).setBlendMode(Phaser.BlendModes.ADD);
		this.rigBox.add(ring);
		s.tweens.add({ targets: ring, scale: 2.6, alpha: 0, duration: 480, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
	}

	/** Una fusión: carga tiros potentes. `step` 0..6 según el nivel de la gema, `chain` = eslabón de la cadena. */
	charge(step: number, chain: number) {
		if (!this.on) return;
		const n = 2 + Math.floor(step / 2) + Math.min(4, Math.max(0, chain - 1));
		for (let k = 0; k < n && this.hot.length < HOT_MAX; k++) this.hot.push(2 + Math.floor(step / 2));
	}

	/** Cada cuadro. `armed`: el cañón puede disparar. */
	update(dt: number, time: number, armed: boolean) {
		if (!this.on) return;
		const rig = this.host.rig();
		let biting = 0;
		for (const b of this.bugs) {
			const t = time / 1000 + b.phase;
			b.img.setTexture(BUG_TEX + (Math.floor(t * 11) % 2));
			let tx = rig.x + b.ox, ty = rig.top + b.oy;
			if (b.stuck) {
				biting++;
				const chomp = Math.sin(t * 20) > 0.5 ? 1 : 0;
				b.img.setPosition(tx + Math.sin(t * 9) * 2, ty + chomp * 3);
			} else {
				// primero trepa por el costado de la broca y después se tira al casco
				if (b.climbing) { tx = rig.x + b.side * 150; ty = rig.top + 470; }
				const dx = tx - b.img.x, dy = ty - b.img.y, d = Math.hypot(dx, dy) || 1;
				const v = Math.min((b.climbing ? b.v : b.v * 0.6) * dt, d);
				b.img.x += dx / d * v + Math.cos(t * 5) * 50 * dt; b.img.y += dy / d * v + Math.sin(t * 6) * 55 * dt;
				if (b.climbing) { if (b.img.y < rig.top + 510) b.climbing = false; } else if (d < 10) b.stuck = true;
			}
			b.hit = Math.max(0, b.hit - dt * 7);
			b.img.setScale(PX * (1 + 0.25 * b.hit), PX * (1 - 0.2 * b.hit));
			if (b.hit > 0.4) b.img.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL); else b.img.setTint(b.img.getData("tint")).setTintMode(Phaser.TintModes.MULTIPLY);
			b.gem.img.setPosition(b.img.x, b.img.y + PX);
		}
		if (biting) this.host.bite(BITE * this.host.danger() * biting * dt);
		this.updateCannon(dt, time, armed);
		this.updateShots(dt);
	}

	/** Un bicho salta de la tierra con su gema (la imagen del cuerpo y la de la gema pasan a manejarse aquí). */
	launch(img: Phaser.GameObjects.Image, gem: Carried) {
		const rig = this.host.rig(), side = img.x < rig.x ? -1 : 1;
		img.setDepth(10.7).setInteractive({ useHandCursor: true });
		gem.img.setDepth(10.75);
		const b: CaveBug = {
			img, gem, side, hp: Math.random() < BUG_TOUGH * this.host.danger() ? 2 : 1, ox: side * Phaser.Math.Between(84, 122), oy: Phaser.Math.Between(150, 330),
			v: Phaser.Math.Between(BUG_SPEED[0], BUG_SPEED[1]), phase: Math.random() * 10, climbing: true, stuck: false, hit: 0, aimed: 0
		};
		img.on("pointerdown", () => this.hurt(b, 1));   // tocarlo también le pega
		this.bugs.push(b);
		this.host.burst(img.x, img.y);
	}

	/** El bicho que conviene: sin balas de sobra en camino, y el más cercano al cañón. */
	private target(x: number, y: number): CaveBug | null {
		let best: CaveBug | null = null, bd = Infinity;
		for (const b of this.bugs) {
			if (b.aimed >= b.hp) continue;
			const d = Math.hypot(b.img.x - x, b.img.y - y);
			if (d < bd) { bd = d; best = b; }
		}
		return best;
	}

	private updateCannon(dt: number, time: number, armed: boolean) {
		const c = this.cannon!, tier = TIERS[c.tier], at = this.host.seat();
		c.root.setPosition(at.x, at.y);
		const x = this.rigBox.x + at.x, y = this.rigBox.y + at.y;
		c.wait -= dt;
		c.kick = Math.max(0, c.kick - dt * 8);
		const b = this.target(x, y);
		const want = b ? Math.atan2(b.img.y - y, b.img.x - x) : Math.PI / 2 + Math.sin(time / 1100) * 0.55;   // sin blanco vigila hacia abajo
		c.barrel.rotation = Phaser.Math.Angle.RotateTo(c.barrel.rotation, want, dt * (b ? 16 : 2.5));
		const cos = Math.cos(c.barrel.rotation), sin = Math.sin(c.barrel.rotation), tip = tier.len * (1 - BARREL_PIVOT) * PX - 4;
		c.barrel.setPosition(-cos * c.kick * 10, -sin * c.kick * 10).setFlipY(cos < 0);
		c.lens.setTint(this.host.fuel());
		// con tiros potentes guardados la boca queda encendida
		c.glow.setPosition(cos * tip, sin * tip).setScale(0.9 + 0.15 * c.tier).setTint(SHOT_COLOR)
			.setAlpha(Math.max(this.hot.length ? 0.55 + 0.3 * Math.sin(time / 90) : 0, c.kick));
		if (!b || !armed) return;
		if (this.hot.length && c.wait > FIRE_HOT_S) c.wait = FIRE_HOT_S;
		if (c.wait > 0 || Math.abs(Phaser.Math.Angle.Wrap(want - c.barrel.rotation)) > 0.25) return;
		const power = this.hot.shift();
		c.wait = power ? FIRE_HOT_S : tier.fire;
		c.kick = 1;
		this.fire(x + cos * tip, y + sin * tip, b, power ?? tier.dmg, !!power);
	}

	private fire(x: number, y: number, to: CaveBug, dmg: number, big: boolean) {
		let s = this.shots.find(q => !q.live);
		if (!s) { s = { img: this.scene.add.image(0, 0, SHOT_TEX).setDepth(10.8).setOrigin(0.8, 0.5), to, dmg, live: true }; this.shots.push(s); }
		s.to = to; s.dmg = dmg; s.live = true;
		to.aimed += dmg;
		s.img.setPosition(x, y).setScale(big ? PX * 1.35 : PX, big ? PX * 1.6 : PX).setVisible(true).setRotation(Math.atan2(to.img.y - y, to.img.x - x));
		this.host.spark(x, y, big ? 3 : 1);
		sfx.play(big ? "cannonBig" : "cannon");
	}

	private updateShots(dt: number) {
		for (const s of this.shots) {
			if (!s.live) continue;
			const b = s.to;
			if (!this.bugs.includes(b)) { s.live = false; s.img.setVisible(false); continue; }
			const dx = b.img.x - s.img.x, dy = b.img.y - s.img.y, d = Math.hypot(dx, dy), v = SHOT_V * dt;
			if (d <= v + 14) { s.live = false; s.img.setVisible(false); b.aimed -= s.dmg; this.hurt(b, s.dmg); continue; }
			s.img.setPosition(s.img.x + dx / d * v, s.img.y + dy / d * v).setRotation(Math.atan2(dy, dx));
		}
	}

	private hurt(b: CaveBug, dmg: number) {
		if (!this.bugs.includes(b)) return;
		b.hp -= dmg; b.hit = 1;
		if (b.hp > 0) { this.host.spark(b.img.x, b.img.y, 3); sfx.play("bugHit"); return; }
		this.kill(b);
	}

	private kill(b: CaveBug) {
		this.bugs = this.bugs.filter(x => x !== b);
		popShell(this.scene, b.img);
		this.host.killed(b.gem, b.img.x, b.img.y);
	}

	/** Todos a la vez (mega láser): cada uno suelta su gema. */
	killAll() { [...this.bugs].forEach(b => this.kill(b)); }

	/** El taladro se va (guardián roto, grúa): los bichos huyen con su gema. */
	flee() {
		for (const b of this.bugs) {
			const both = [b.img.disableInteractive(), b.gem.img];
			this.scene.tweens.add({ targets: both, x: b.img.x + b.side * 420, y: b.img.y - 200, alpha: 0, duration: 700, onComplete: () => both.forEach(o => o.destroy()) });
		}
		this.bugs = [];
	}
}

/** El cuerpo de cristal revienta (también cuando lo aplasta la broca). */
export function popShell(scene: Phaser.Scene, img: Phaser.GameObjects.Image) {
	img.disableInteractive().setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
	scene.tweens.add({ targets: img, scaleX: PX * 1.6, scaleY: PX * 0.4, alpha: 0, duration: 140, onComplete: () => img.destroy() });
}

/** Pixel art por código: bicho de gema (2 cuadros), cañón (base, tubo por etapa, tapa y luz) y bala. */
function buildTextures(scene: Phaser.Scene) {
	const make = (key: string, rows: string[], C: Record<string, string>) => {
		if (scene.textures.exists(key)) return;
		const tex = scene.textures.createCanvas(key, rows[0].length, rows.length)!, ctx = tex.getContext();
		rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") { ctx.fillStyle = C[ch]; ctx.fillRect(x, y, 1, 1); } }));
		tex.refresh();
		tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
	};
	for (const f of [0, 1]) buildBug(scene, BUG_TEX + f, f);
	TIERS.forEach((t, i) => buildBarrel(scene, BARREL_TEX + i, t));
	buildDisc(scene, MOUNT_TEX, 11, d => d > 10 ? "#12161c" : d > 8.6 ? "#a9b4c0" : d > 7.4 ? "#6d7885" : d > 6.6 ? "#12161c" : "#3c444f");
	buildDisc(scene, CAP_TEX, 6, d => d > 5 ? "#12161c" : d > 3.4 ? "#c4ced9" : "#12161c");
	buildDisc(scene, LENS_TEX, 2, (_, x, y) => x + y < -1 ? "#ffffff" : "#c8c8c8");
	make(SHOT_TEX, [
		"......pppppppppppppppppppppppp..",
		"..ppppPPPPPPPPPPPPPPPPPPPPPPPPp.",
		"ppPPPPlllllllwwwwwwwwwwwwwwwwlPp",
		"..ppppPPPPPPPPPPPPPPPPPPPPPPPPp.",
		"......pppppppppppppppppppppppp..",
	], { p: "rgba(255,79,216,0.45)", P: "#ff4fd8", l: "#ffc4f4", w: "#ffffff" });
}

/** Disco pixelado de radio `r`; `paint` da el color según la distancia al centro. */
function buildDisc(scene: Phaser.Scene, key: string, r: number, paint: (d: number, x: number, y: number) => string) {
	if (scene.textures.exists(key)) return;
	const tex = scene.textures.createCanvas(key, r * 2 + 1, r * 2 + 1)!, ctx = tex.getContext();
	for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
		const d = Math.hypot(x, y);
		if (d > r + 0.3) continue;
		ctx.fillStyle = paint(d, x, y); ctx.fillRect(x + r, y + r, 1, 1);
	}
	tex.refresh();
	tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

/** Tubo del cañón apuntando a la derecha: culata, caño y boca de color. */
function buildBarrel(scene: Phaser.Scene, key: string, t: typeof TIERS[number]) {
	if (scene.textures.exists(key)) return;
	const tex = scene.textures.createCanvas(key, t.len, t.h)!, ctx = tex.getContext();
	const part = (x: number, w: number, h: number, light: string, mid: string, dark: string) => {
		const y = (t.h - h) >> 1, put = (c: string, py: number, ph: number) => { ctx.fillStyle = c; ctx.fillRect(x + 1, py, w - 2, ph); };
		ctx.fillStyle = "#12161c"; ctx.fillRect(x, y, w, h);
		const a = Math.max(1, Math.round((h - 2) * 0.3)), b = Math.max(1, Math.round((h - 2) * 0.3));
		put(light, y + 1, a); put(mid, y + 1 + a, h - 2 - a - b); put(dark, y + h - 1 - b, b);
	};
	const mouth = Math.round(t.len * 0.26);
	part(5, t.len - mouth - 4, t.h - 3, "#e6edf4", "#a9b4c0", "#6d7885");
	part(0, 8, t.h - 2, "#a9b4c0", "#6d7885", "#3c444f");
	part(t.len - mouth, mouth, t.h, t.light, t.mid, t.dark);
	ctx.fillStyle = "#05070a"; ctx.fillRect(t.len - 2, 2, 2, t.h - 4);   // el hueco de la boca
	tex.refresh();
	tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

/** Bicho tallado en cristal, en grises para teñirlo: alas, cuernos, ojos, patas y la panza hueca donde va la gema. */
function buildBug(scene: Phaser.Scene, key: string, f: number) {
	if (scene.textures.exists(key)) return;
	const w = 27, h = 21, cx = 13, cy = 11;
	const tex = scene.textures.createCanvas(key, w, h)!, ctx = tex.getContext();
	const dot = (dx: number, dy: number, c: string, both = true) => { ctx.fillStyle = c; ctx.fillRect(cx + dx, cy + dy, 1, 1); if (both && dx) ctx.fillRect(cx - dx, cy + dy, 1, 1); };
	const inside = (dx: number, dy: number, k: number) => Math.abs(dx) <= 8 * k && Math.abs(dy) <= 7 * k && Math.abs(dx) + Math.abs(dy) * 0.8 <= 10.4 * k;
	// alas de cristal: arriba / abajo
	for (let x = 7; x <= 13; x++) for (let k = 0; k < 4; k++) {
		const y = f ? -3 + Math.round((x - 7) * 0.5) + k : -4 - Math.round((x - 7) * 0.8) + k;
		dot(x, y, k === 0 || k === 3 || x === 13 ? "#2a2f3a" : k === 1 ? "#ffffff" : "#b9c4d4");
	}
	// patas
	for (const [x, d] of [[3, 0], [5, 1], [7, 0]]) { dot(x, 7, "#2a2f3a"); dot(x + ((f + d) % 2), 8, "#2a2f3a"); dot(x + ((f + d) % 2), 9, "#2a2f3a"); }
	// cuernos
	for (const [x, y] of [[4, -8], [5, -9], [6, -10], [5, -8], [6, -9]]) dot(x, y, y === -8 ? "#8d99ab" : "#e8eef8");
	for (let y = -8; y <= 8; y++) for (let x = -9; x <= 9; x++) {
		if (!inside(x, y, 1)) continue;
		const edge = !inside(x + 1, y, 1) || !inside(x - 1, y, 1) || !inside(x, y + 1, 1) || !inside(x, y - 1, 1);
		if (edge) { dot(x, y, "#1d212b", false); continue; }
		if (inside(x, y - 1, 0.66)) { dot(x, y, "#2b313e", false); continue; }           // panza hueca
		const a = Math.floor(((Math.atan2(y, x) / Math.PI + 1) * 4 + 0.5)) % 8;            // facetas: luz desde arriba a la izquierda
		dot(x, y, ["#c9d3e2", "#ffffff", "#eef3fb", "#c9d3e2", "#a3afc2", "#7d899c", "#69758a", "#93a0b4"][a], false);
	}
	// ojos enojados
	for (const [x, y, c] of [[3, -5, "#ffffff"], [4, -5, "#ffffff"], [5, -5, "#1d212b"], [3, -4, "#1d212b"], [4, -4, "#ffffff"], [5, -4, "#ffffff"], [3, -6, "#1d212b"], [4, -6, "#1d212b"], [5, -6, "#1d212b"], [6, -6, "#1d212b"]] as [number, number, string][]) dot(x, y, c);
	tex.refresh();
	tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
}
