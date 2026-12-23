import Phaser from "phaser";
import { sfx } from "./Sfx";

/**
 * Cañones del vehículo y bichos de gema (Pat, 23 dic: "lógica Diablo": disparan solos, eliminar bichos da
 * experiencia y con el nivel el vehículo queda cada vez más armado; "para conseguir las gemas hay que eliminar a los bichos").
 *
 * · Los cañones apuntan y disparan solos. Cada FUSIÓN les carga tiros potentes (más con gemas altas y cadenas);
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
export const BUG_PX = 3, BUG_GEM = 0.56;           // escala del bicho y de la gema que lleva adentro
const PX = BUG_PX;                                     // píxel del arte, igual que el vehículo

export const CANNON_LAST_WORLD = 1;               // PRUEBA: solo en el mundo 1 (subir para llevarlo al resto)
/** Nivel del jugador con el que sale cada cañón (el primero lo regala el 3.er jefe). */
export const CANNON_LEVELS = [1, 6, 12, 20];
/** Dónde va cada uno: x desde el centro del vehículo, y desde su borde de arriba. */
const MOUNTS = [{ x: 100, y: 92 }, { x: -100, y: 92 }, { x: 84, y: 338 }, { x: -84, y: 338 }];

const BUG_MAX = 6;                                // a la vez en pantalla (rendimiento)
const BUG_SPEED: [number, number] = [190, 250];   // px/s al trepar por el costado (cerca del casco frenan)
const BUG_TOUGH = 0.25;                           // probabilidad de aguantar un tiro más
const BITE = 0.0018;                              // casco/s por bicho pegado (× Blindaje)
const FIRE_S = 0.85, FIRE_PER_LV = 0.035;         // s entre tiros de cada cañón; cada nivel dispara un poco más rápido
const FIRE_HOT_S = 0.13;                          // …y con tiros potentes, en ráfaga
const SHOT_V = 900;                               // px/s
const HOT_MAX = 12;                               // tiros potentes guardados como máximo
const SHOT_COLOR = 0xffd76a;

/** Una gema que viaja dentro de un bicho. */
export interface Carried { img: Phaser.GameObjects.Image; type: number; row: number; }
interface CaveBug {
	img: Phaser.GameObjects.Image; gem: Carried; hp: number; side: number; ox: number; oy: number; v: number;
	phase: number; climbing: boolean; stuck: boolean; hit: number; aimed: number;
}
interface Cannon { root: Phaser.GameObjects.Container; barrel: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; wait: number; kick: number; ready: boolean; }
interface Shot { img: Phaser.GameObjects.Image; to: CaveBug; dmg: number; color: number; live: boolean; }

export interface RaidHost {
	/** Borde de arriba del vehículo y su centro, en pantalla. */
	rig: () => { x: number; top: number };
	level: () => number;
	bite: (amount: number) => void;
	/** Murió un bicho: su gema va al tablero, experiencia y estallido. */
	killed: (gem: Carried, x: number, y: number) => void;
	/** Salió de la pared: tierra. */
	burst: (x: number, y: number) => void;
	spark: (x: number, y: number, n: number) => void;
}

export class Cannons {
	on = false;
	private cannons: Cannon[] = [];
	private bugs: CaveBug[] = [];
	private shots: Shot[] = [];
	private hot: { color: number; dmg: number }[] = [];
	private turn = 0;

	constructor(private scene: Phaser.Scene, private rigBox: Phaser.GameObjects.Container, private rigTop: number, private host: RaidHost) {
		buildTextures(scene);
	}

	get alive() { return this.bugs.length; }
	/** Hay cañón listo y lugar para otro bicho volando. */
	get canTake() { return this.on && this.bugs.length < BUG_MAX && this.cannons.some(c => c.ready); }
	/** Gemas que van volando dentro de bichos (el director de gemas las cuenta como en camino). */
	get carried() { return this.bugs.map(b => b.gem); }

	/** Al retomar una partida: aparecen ya montados. */
	restore() { this.on = true; this.arm(null); }

	/** El primer cañón sale volando de `from` (el jefe roto) y se atornilla al vehículo. */
	install(from: { x: number; y: number }) {
		if (this.on) return;
		this.on = true;
		this.arm(from);
	}

	/** Monta los cañones que le tocan al nivel. `from` en pantalla; null = sin animación. */
	private arm(from: { x: number; y: number } | null) {
		const lv = this.host.level();
		while (this.cannons.length < CANNON_LEVELS.length && lv >= CANNON_LEVELS[this.cannons.length]) this.mount(this.cannons.length, from);
	}

	/** Subió de nivel: quizás toca un cañón más. */
	levelUp(from: { x: number; y: number }) { if (this.on) this.arm(from); }

	private mount(i: number, from: { x: number; y: number } | null) {
		const s = this.scene, m = MOUNTS[i], side = Math.sign(m.x);
		const x = m.x, y = this.rigTop + m.y;
		const glow = s.add.image(0, 0, "softGlow").setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setScale(0.8);
		const barrel = s.add.image(0, 0, BARREL_TEX).setOrigin(0.08, 0.5).setScale(PX).setRotation(side > 0 ? -0.35 : Math.PI + 0.35);
		const root = s.add.container(x, y, [glow, barrel, s.add.image(0, 0, MOUNT_TEX).setScale(PX)]);
		this.rigBox.add(root);
		const c: Cannon = { root, barrel, glow, wait: 0.3 * i, kick: 0, ready: !from };
		this.cannons.push(c);
		if (!from) return;
		const o = { t: 0 }, x0 = from.x - this.rigBox.x, y0 = from.y - this.rigBox.y;
		const cx = side * 250, cy = Math.min(y0, y) - 60;
		root.setPosition(x0, y0).setScale(0.4);
		s.tweens.add({
			targets: o, t: 1, duration: 850, ease: "Sine.easeInOut",
			onUpdate: () => {
				const t = o.t, u = 1 - t;
				root.setPosition(u * u * x0 + 2 * u * t * cx + t * t * x, u * u * y0 + 2 * u * t * cy + t * t * y)
					.setAngle(-side * 720 * u).setScale(0.4 + 1.5 * Math.sin(Math.PI * t) * 0.6 + 0.6 * t);
			},
			onComplete: () => {
				root.setPosition(x, y).setAngle(0).setScale(1.35);
				c.ready = true;
				sfx.play("cannonGet");
				this.host.spark(this.rigBox.x + x, this.rigBox.y + y, 14);
				s.tweens.add({ targets: root, scale: 1, duration: 260, ease: "Bounce.easeOut" });
				const ring = s.add.circle(x, y, 26).setStrokeStyle(6, 0xffd23f, 1).setBlendMode(Phaser.BlendModes.ADD);
				this.rigBox.add(ring);
				s.tweens.add({ targets: ring, scale: 2.6, alpha: 0, duration: 480, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
			}
		});
	}

	/** Una fusión: carga tiros potentes del color de la gema. `step` 0..6 según el nivel de la gema, `chain` = eslabón de la cadena. */
	charge(step: number, chain: number, color: number) {
		if (!this.on) return;
		const n = 2 + Math.floor(step / 2) + Math.min(4, Math.max(0, chain - 1));
		for (let k = 0; k < n && this.hot.length < HOT_MAX; k++) this.hot.push({ color, dmg: 2 + Math.floor(step / 2) });
	}

	/** Cada cuadro. `armed`: los cañones pueden disparar. */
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
		if (biting) this.host.bite(BITE * biting * dt);
		this.updateCannons(dt, time, armed);
		this.updateShots(dt);
	}

	/** Un bicho salta de la tierra con su gema (la imagen del cuerpo y la de la gema pasan a manejarse aquí). */
	launch(img: Phaser.GameObjects.Image, gem: Carried) {
		const rig = this.host.rig(), side = img.x < rig.x ? -1 : 1;
		img.setDepth(10.7).setInteractive({ useHandCursor: true });
		gem.img.setDepth(10.75);
		const b: CaveBug = {
			img, gem, side, hp: Math.random() < BUG_TOUGH ? 2 : 1, ox: side * Phaser.Math.Between(84, 122), oy: Phaser.Math.Between(150, 330),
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

	private updateCannons(dt: number, time: number, armed: boolean) {
		const lv = this.host.level();
		for (let k = 0; k < this.cannons.length; k++) {
			const c = this.cannons[(k + this.turn) % this.cannons.length];
			if (!c.ready) continue;
			const x = this.rigBox.x + c.root.x, y = this.rigBox.y + c.root.y, side = Math.sign(c.root.x);
			c.wait -= dt;
			c.kick = Math.max(0, c.kick - dt * 8);
			const b = this.target(x, y);
			const rest = side > 0 ? -0.35 + Math.sin(time / 900) * 0.12 : Math.PI + 0.35 + Math.sin(time / 900) * 0.12;
			const want = b ? Math.atan2(b.img.y - y, b.img.x - x) : rest;
			c.barrel.rotation = Phaser.Math.Angle.RotateTo(c.barrel.rotation, want, dt * (b ? 14 : 3));
			const cos = Math.cos(c.barrel.rotation), sin = Math.sin(c.barrel.rotation);
			c.barrel.setPosition(-cos * c.kick * 10, -sin * c.kick * 10).setFlipY(Math.abs(c.barrel.rotation) > Math.PI / 2);
			// con tiros potentes guardados la boca queda encendida
			c.glow.setPosition(cos * 68, sin * 68).setTint(this.hot.length ? this.hot[0].color : SHOT_COLOR)
				.setAlpha(Math.max(this.hot.length ? 0.55 + 0.3 * Math.sin(time / 90) : 0, c.kick));
			if (!b || !armed) continue;
			if (this.hot.length && c.wait > FIRE_HOT_S) c.wait = FIRE_HOT_S;
			if (c.wait > 0 || Math.abs(Phaser.Math.Angle.Wrap(want - c.barrel.rotation)) > 0.25) continue;
			const p = this.hot.shift();
			c.wait = p ? FIRE_HOT_S : FIRE_S / (1 + FIRE_PER_LV * (lv - 1));
			c.kick = 1;
			this.fire(x + cos * 70, y + sin * 70, b, p ? p.dmg : 1, p ? p.color : SHOT_COLOR, !!p);
		}
		this.turn = (this.turn + 1) % Math.max(1, this.cannons.length);
	}

	private fire(x: number, y: number, to: CaveBug, dmg: number, color: number, big: boolean) {
		let s = this.shots.find(q => !q.live);
		if (!s) { s = { img: this.scene.add.image(0, 0, SHOT_TEX).setDepth(10.8).setBlendMode(Phaser.BlendModes.ADD), to, dmg, color, live: true }; this.shots.push(s); }
		s.to = to; s.dmg = dmg; s.color = color; s.live = true;
		to.aimed += dmg;
		s.img.setPosition(x, y).setTint(color).setScale(big ? PX * 1.5 : PX * 0.9).setVisible(true).setRotation(Math.atan2(to.img.y - y, to.img.x - x));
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

/** Pixel art por código: bicho de gema (2 cuadros), cañón (soporte y tubo) y bala. */
function buildTextures(scene: Phaser.Scene) {
	const make = (key: string, rows: string[], C: Record<string, string>) => {
		if (scene.textures.exists(key)) return;
		const tex = scene.textures.createCanvas(key, rows[0].length, rows.length)!, ctx = tex.getContext();
		rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") { ctx.fillStyle = C[ch]; ctx.fillRect(x, y, 1, 1); } }));
		tex.refresh();
		tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
	};
	for (const f of [0, 1]) buildBug(scene, BUG_TEX + f, f);
	const metal = { k: "#12161c", a: "#3c444f", b: "#6d7885", c: "#a9b4c0", h: "#e6edf4", o: "#d9772a", O: "#ffb14a", n: "#05070a" };
	make(MOUNT_TEX, [
		"....kkkkkkk....",
		"..kkaaaaaaakk..",
		".kabbbbbbbbbak.",
		".kabcccccccbak.",
		"kabcoOOOOOocbak",
		"kabcOkkkkkOcbak",
		"kabcOkhcbkOcbak",
		"kabcokcbakocbak",
		"kabcokbaakocbak",
		"kabcokkkkkocbak",
		"kabccoooooccbak",
		".kabcccccccbak.",
		".kaabbbbbbbaak.",
		"..kkaaaaaaakk..",
		"....kkkkkkk....",
	], metal);
	make(BARREL_TEX, [
		"...............kkkkkkk..",
		"..kkkkkkkkk...kcccccck..",
		".kbcccccccckkkkbooooook.",
		"kabchhhhhhhccccboOOOOonk",
		"kabhhhhhhhhhhhhcoOOOOnnk",
		"kabccccccccccccboOOOOnnk",
		"kabbbbbbbbbbbbbboOOOOnnk",
		"kaabbbbbbbbbbbbaooooonnk",
		"kaaaaaaaaaaaaaaaoooooonk",
		".kaaaaaaaaakkkkabooooak.",
		"..kkkkkkkkk...kaaaaaak..",
		"...............kkkkkkk..",
	], metal);
	make(SHOT_TEX, [
		"....wwww..",
		".wwwwwwwww",
		"wwwwwwwwww",
		".wwwwwwwww",
		"....wwww..",
	], { w: "#ffffff" });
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
