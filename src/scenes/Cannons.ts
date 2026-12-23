import Phaser from "phaser";
import { sfx } from "./Sfx";

/**
 * Cañón del vehículo y bichos de gema (Pat, 23 dic: "lógica Diablo": dispara solo, eliminar bichos da
 * experiencia y con el nivel el vehículo queda cada vez más armado; "para conseguir las gemas hay que eliminar a los bichos").
 *
 * · UN cañón, al centro y desde el inicio (Pat, 23 dic); mejora con cada nivel (gunAt). Apunta y dispara solo, a los bichos y, si no hay, al jefe. Cada FUSIÓN le carga tiros potentes (más con gemas altas y cadenas);
 *   si no hay bichos a la vista la carga se guarda (el rayo del medio queda encendido) para los próximos.
 * · Las gemas del túnel vienen DENTRO de bichos hechos de gema. Al acercarse el taladro saltan de la tierra y vuelan
 *   al vehículo; al destruirlos sueltan su gema, que va al tablero como siempre. Hay los mismos bichos que gemas había:
 *   si ya hay BUG_MAX volando, los demás se quedan en la tierra y los aplasta la broca (la gema nunca se pierde).
 * · Lo que pasa fuera de aquí (daño al casco, gema, experiencia, partículas) lo hace DigTest con RaidHost.
 *
 * Bichos, arte de PRUEBA: si Preload carga imágenes con las claves BUG_TEX + "0"/"1" (dos cuadros, en grises: se tiñen
 * del color de la gema, que se dibuja encima en el centro) se usan esas.
 */
export const BUG_TEX = "gemBug";
const SHOT_TEX = "cannonShot", GOLD_TEX = "cannonShotGold";
// Arte de Pat (arte/exportar_canon_laser.py): el cañón mirando hacia abajo y, aparte, el rayo del medio.
const GUN_TEX = "cannonGun", RAY_TEX = "cannonRay";
const GUN_PIVOT = 0.216, GUN_SEAT_Y = 10;           // dónde gira (fracción de su alto) y px bajo el centro del aro, según el montaje de Pat
const GUN_BORE = 17;                               // px del centro a cada una de sus dos bocas
const GUN_REACH = 180, GUN_SWING = 0.95;           // px del giro a la punta; cuánto gira a cada lado (rad)
export const BUG_PX = 3, BUG_GEM = 0.56;           // escala del bicho y de la gema que lleva adentro
const PX = BUG_PX;                                     // píxel del arte, igual que el vehículo

export const CANNON_LAST_WORLD = 1;               // PRUEBA: solo en el mundo 1 (subir para llevarlo al resto)
/**
 * El cañón mejora con CADA nivel del jugador (Pat, 23 dic): dispara más seguido y los tiros de las fusiones pegan más.
 * Cada GUN_STEP niveles da un salto que se ve: 10 dos rayos a la vez, 20 rayos gruesos, 30 atraviesan, 40 tres rayos,
 * 50 estallan y alcanzan a los de al lado, 60 rayos dorados.
 */
const GUN_STEP = 10;
const FIRE_S = 0.6, FIRE_PER_LV = 0.045;           // s entre tiros en Lv 1; cuánto más seguido por nivel (Lv 60: ×3,6)
const HOT_PER_LV = 0.015;                          // cuánto más pegan por nivel los tiros que cargan las fusiones
// A los jefes, por disparo (fracción de su vida, antes de su blindaje). Los de fusión pegan mucho más: fusionar sigue mandando.
const BOSS_SHOT = 0.0008, BOSS_HOT = 0.003;
const gunAt = (lv: number) => {
	const step = Math.min(6, Math.floor(lv / GUN_STEP));
	return {
		step, fire: FIRE_S / (1 + FIRE_PER_LV * (lv - 1)), hot: 1 + HOT_PER_LV * (lv - 1), size: 1 + 0.025 * step,
		beams: step >= 4 ? 3 : step >= 1 ? 2 : 1, thick: step >= 2 ? 1.5 : 1, dmg: step >= 2 ? 2 : 1,
		pierce: step >= 3, burst: step >= 5, tex: step >= 6 ? GOLD_TEX : SHOT_TEX,
	};
};

const BUG_MAX = 6, BUG_MAX_CALM = 2;              // a la vez en pantalla (rendimiento); el 2.º, al empezar el mundo
const BUG_SPEED: [number, number] = [190, 250];   // px/s al trepar por el costado (cerca del casco frenan)
const BUG_TOUGH = 0.25;                           // probabilidad de aguantar un tiro más
const BITE = 0.0018;                              // casco/s por bicho pegado (× Blindaje)
const FIRE_HOT_S = 0.1;                           // s entre tiros potentes: salen en ráfaga
const SHOT_V = 1300;                              // px/s
const SHOT_PASS = 260, BURST_R = 95;              // px que sigue de largo el rayo que atraviesa; radio del estallido
const HOT_MAX = 12;                               // tiros potentes guardados como máximo
const SHOT_COLOR = 0xff4fd8;                      // rosado del mega láser: los tiros son rayos alargados (Pat, 23 dic)

/** Una gema que viaja dentro de un bicho. */
export interface Carried { img: Phaser.GameObjects.Image; type: number; row: number; }
interface CaveBug {
	img: Phaser.GameObjects.Image; gem: Carried; hp: number; side: number; ox: number; oy: number; v: number;
	phase: number; climbing: boolean; stuck: boolean; hit: number; aimed: number;
}
interface Cannon {
	root: Phaser.GameObjects.Container; gun: Phaser.GameObjects.Container;
	ray: Phaser.GameObjects.Image; aura: Phaser.GameObjects.Image; muzzle: Phaser.GameObjects.Image;
	step: number; side: number; wait: number; kick: number; power: number; flash: number;
}
/** Un jefe al alcance: dónde pegarle. */
export interface BossMark { x: number; y: number; hit: (frac: number, x: number, y: number, big: boolean) => void; }
interface Shot {
	img: Phaser.GameObjects.Image; to: CaveBug | null; boss: BossMark | null; dx: number; dmg: number; big: boolean; live: boolean;
	pass: number; seen: CaveBug[];                   // px que le quedan de largo tras atravesar, y a quiénes ya les pegó
}

export interface RaidHost {
	/** Borde de arriba del vehículo y su centro, en pantalla. */
	rig: () => { x: number; top: number };
	level: () => number;
	/** Centro del ojo de buey dentro del vehículo: ahí va el cañón. */
	seat: () => { x: number; y: number };
	/** 0 al empezar el mundo … 1: cuántos bichos vuelan a la vez y cuánto muerden. */
	danger: () => number;
	/** El jefe que el cañón puede alcanzar ahora, si hay. */
	boss: () => BossMark | null;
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
		const s = this.scene, { step, size } = gunAt(this.host.level());
		const art = (key: string) => s.add.image(0, 0, key).setOrigin(0.5, GUN_PIVOT);
		const light = (y: number) => s.add.image(0, y, "softGlow").setBlendMode(Phaser.BlendModes.ADD).setTint(SHOT_COLOR).setAlpha(0);
		const ray = art(RAY_TEX), aura = light(GUN_REACH * 0.5), muzzle = light(GUN_REACH);
		aura.setDisplaySize(90, 260);
		const gun = s.add.container(0, 0, [art(GUN_TEX), ray, aura, muzzle]);
		const root = s.add.container(0, 0, [gun]).setScale(size);
		this.rigBox.add(root);
		this.cannon = { root, gun, ray, aura, muzzle, step, side: 1, wait: 0.3, kick: 0, power: 0, flash: 0 };
	}

	/** Subió de nivel: el cañón late; en los saltos (cada GUN_STEP niveles), con todo. */
	levelUp() {
		const c = this.cannon;
		if (!c) return;
		const { step, size } = gunAt(this.host.level());
		c.flash = 1;
		if (step <= c.step) {
			this.scene.tweens.killTweensOf(c.root);
			this.scene.tweens.add({ targets: c.root, scale: { from: size * 1.12, to: size }, duration: 260, ease: "Quad.easeOut" });
			return;
		}
		c.step = step;
		const s = this.scene;
		sfx.play("cannonGet");
		this.host.spark(this.rigBox.x + c.root.x, this.rigBox.y + c.root.y, 14);
		s.tweens.killTweensOf(c.root);
		s.tweens.add({ targets: c.root, scale: { from: size * 1.35, to: size }, duration: 420, ease: "Bounce.easeOut" });
		const ring = s.add.circle(c.root.x, c.root.y, 36).setStrokeStyle(6, 0xffd23f, 1).setBlendMode(Phaser.BlendModes.ADD);
		this.rigBox.add(ring);
		s.tweens.add({ targets: ring, scale: 2.6, alpha: 0, duration: 480, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
	}

	/** Una fusión: carga tiros potentes. `step` 0..6 según el nivel de la gema, `chain` = eslabón de la cadena. */
	charge(step: number, chain: number) {
		if (!this.cannon) return;
		this.cannon.flash = 1;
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
				if (b.climbing) { tx = rig.x + b.side * 150; ty = rig.top + 510; }
				const dx = tx - b.img.x, dy = ty - b.img.y, d = Math.hypot(dx, dy) || 1;
				const v = Math.min((b.climbing ? b.v : b.v * 0.6) * dt, d);
				b.img.x += dx / d * v + Math.cos(t * 5) * 50 * dt; b.img.y += dy / d * v + Math.sin(t * 6) * 55 * dt;
				if (b.climbing) { if (b.img.y < rig.top + 550) b.climbing = false; } else if (d < 10) b.stuck = true;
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
			img, gem, side, hp: Math.random() < BUG_TOUGH * this.host.danger() ? 2 : 1, ox: side * Phaser.Math.Between(92, 126), oy: Phaser.Math.Between(330, 430),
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
		const c = this.cannon!, g = gunAt(this.host.level()), at = this.host.seat(), down = Math.PI / 2;
		c.root.setPosition(at.x, at.y + GUN_SEAT_Y);
		const x = this.rigBox.x + c.root.x, y = this.rigBox.y + c.root.y;
		c.wait -= dt;
		c.kick = Math.max(0, c.kick - dt * 8);
		c.flash = Math.max(0, c.flash - dt * 2.5);
		// primero los bichos (traen la gema); si no hay, el jefe
		const b = this.target(x, y), boss = b ? null : this.host.boss(), aim = b ? b.img : boss;
		// `rotation` 0 = hacia la broca; sin blanco vigila de lado a lado
		const want = aim ? Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(Math.atan2(aim.y - y, aim.x - x) - down), -GUN_SWING, GUN_SWING) : Math.sin(time / 1100) * 0.12;
		c.gun.rotation = Phaser.Math.Angle.RotateTo(c.gun.rotation, want, dt * (aim ? 11 : 1.5));
		const cos = Math.cos(c.gun.rotation + down), sin = Math.sin(c.gun.rotation + down), tip = GUN_REACH * g.size;
		c.gun.setPosition(-cos * c.kick * 9, -sin * c.kick * 9);
		// el rayo del medio muestra la carga: cada fusión lo enciende y los tiros potentes la van gastando
		c.power += (this.hot.length / HOT_MAX - c.power) * Math.min(1, dt * 8);
		const lit = Math.min(1, c.power * 0.9 + c.flash * 0.6);
		c.ray.setAlpha(Math.min(1, 0.55 + 0.45 * lit + 0.05 * Math.sin(time / 70)));
		c.aura.setAlpha(lit * (0.6 + 0.12 * Math.sin(time / 60)));
		c.muzzle.setScale(1 + 0.6 * lit + 0.1 * g.step).setAlpha(Math.max(c.kick, lit * 0.5));
		if (!aim || !armed) return;
		if (this.hot.length && c.wait > FIRE_HOT_S) c.wait = FIRE_HOT_S;
		if (c.wait > 0 || Math.abs(want - c.gun.rotation) > 0.2) return;
		const power = this.hot.shift(), big = !!power, dmg = power ?? g.dmg;
		c.wait = big ? FIRE_HOT_S : g.fire;
		c.kick = 1;
		// un rayo: sale de una boca y de la otra por turnos; dos: de las dos a la vez; tres: además por el medio
		c.side = -c.side;
		for (let k = 0; k < g.beams; k++) {
			const off = (k === 2 ? 0 : k === 1 ? -c.side : c.side) * GUN_BORE * g.size;
			const to = b ? (k ? this.target(x, y) ?? b : b) : null;   // con varios rayos, cada uno busca su bicho
			this.fire(x + cos * tip - sin * off, y + sin * tip + cos * off, to, boss, off, boss ? (big ? BOSS_HOT * dmg * g.hot : BOSS_SHOT) / g.beams : dmg, big, g.thick, g.tex);
		}
		this.host.spark(x + cos * tip, y + sin * tip, big ? 3 : 1);
		sfx.play(big ? "cannonBig" : "cannon");
	}

	private fire(x: number, y: number, to: CaveBug | null, boss: BossMark | null, dx: number, dmg: number, big: boolean, thick: number, tex: string) {
		let s = this.shots.find(q => !q.live);
		if (!s) { s = { img: this.scene.add.image(0, 0, tex).setDepth(10.8).setOrigin(0.8, 0.5), to, boss, dx, dmg, big, live: true, pass: 0, seen: [] }; this.shots.push(s); }
		Object.assign(s, { to, boss, dx, dmg, big, live: true, pass: 0, seen: [] });
		if (to) to.aimed += dmg;
		const tx = to ? to.img.x : boss!.x + dx, ty = to ? to.img.y : boss!.y;
		s.img.setTexture(tex).setPosition(x, y).setScale(big ? PX * 1.35 : PX, PX * thick * (big ? 1.6 : 1)).setVisible(true).setRotation(Math.atan2(ty - y, tx - x));
	}

	private updateShots(dt: number) {
		if (!this.shots.some(s => s.live)) return;
		const g = gunAt(this.host.level()), v = SHOT_V * dt;
		for (const s of this.shots) {
			if (!s.live) continue;
			const img = s.img;
			if (s.pass > 0) {   // ya atravesó a su blanco: sigue derecho y les pega a los que encuentre
				s.pass -= v;
				img.x += Math.cos(img.rotation) * v; img.y += Math.sin(img.rotation) * v;
				for (const b of [...this.bugs]) if (!s.seen.includes(b) && Math.hypot(b.img.x - img.x, b.img.y - img.y) < 36) { s.seen.push(b); this.hurt(b, s.dmg); }
				if (s.pass <= 0) this.endShot(s);
				continue;
			}
			const b = s.to;
			if (b && !this.bugs.includes(b)) { if (g.pierce) { s.seen.push(b); s.pass = SHOT_PASS; } else this.endShot(s); continue; }
			const tx = b ? b.img.x : s.boss!.x + s.dx, ty = b ? b.img.y : s.boss!.y;
			const dx = tx - img.x, dy = ty - img.y, d = Math.hypot(dx, dy);
			if (d > v + 14) { img.setPosition(img.x + dx / d * v, img.y + dy / d * v).setRotation(Math.atan2(dy, dx)); continue; }
			if (!b) { this.endShot(s); s.boss!.hit(s.dmg, tx, ty, s.big); continue; }
			b.aimed -= s.dmg;
			if (g.burst) this.burstAt(b);
			this.hurt(b, s.dmg);
			if (g.pierce) { s.seen.push(b); s.pass = SHOT_PASS; } else this.endShot(s);
		}
	}

	private endShot(s: Shot) { s.live = false; s.img.setVisible(false); }

	/** El rayo estalla: también les pega a los bichos de al lado. */
	private burstAt(b: CaveBug) {
		const { x, y } = b.img;
		const ring = this.scene.add.circle(x, y, BURST_R * 0.4).setStrokeStyle(5, SHOT_COLOR, 0.9).setDepth(10.8).setBlendMode(Phaser.BlendModes.ADD);
		this.scene.tweens.add({ targets: ring, scale: 2.5, alpha: 0, duration: 220, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
		for (const o of [...this.bugs]) if (o !== b && Math.hypot(o.img.x - x, o.img.y - y) < BURST_R) this.hurt(o, 1);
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

/** Pixel art por código: bicho de gema (2 cuadros), rayo del cañón. */
function buildTextures(scene: Phaser.Scene) {
	const make = (key: string, rows: string[], C: Record<string, string>) => {
		if (scene.textures.exists(key)) return;
		const tex = scene.textures.createCanvas(key, rows[0].length, rows.length)!, ctx = tex.getContext();
		rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") { ctx.fillStyle = C[ch]; ctx.fillRect(x, y, 1, 1); } }));
		tex.refresh();
		tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
	};
	for (const f of [0, 1]) buildBug(scene, BUG_TEX + f, f);
	const ray = [
		"......pppppppppppppppppppppppp..",
		"..ppppPPPPPPPPPPPPPPPPPPPPPPPPp.",
		"ppPPPPlllllllwwwwwwwwwwwwwwwwlPp",
		"..ppppPPPPPPPPPPPPPPPPPPPPPPPPp.",
		"......pppppppppppppppppppppppp..",
	];
	make(SHOT_TEX, ray, { p: "rgba(255,79,216,0.45)", P: "#ff4fd8", l: "#ffc4f4", w: "#ffffff" });
	make(GOLD_TEX, ray, { p: "rgba(255,79,216,0.6)", P: "#ffc62e", l: "#fff0a8", w: "#ffffff" });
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
