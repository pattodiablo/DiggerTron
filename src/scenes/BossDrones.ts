import Phaser from "phaser";

/**
 * Drones del guardián final: bichitos mecánicos que el guardián escupe mientras el taladro está apoyado en él.
 * Vuelan en arco hasta el vehículo, se pegan al casco y lo carcomen de a poco (DigTest les cobra el daño).
 * Se mueren todos con el mega láser y de a uno (o algunos) con cada fusión de gemas.
 *
 * Arte de PRUEBA: si Preload carga una imagen con la clave DRONE_TEX, se usa esa (de frente, ~32 px).
 */
export const DRONE_TEX = "bossDrone";
/** granizo de azúcar del malvavisco gigante: mismos "drones", con forma de terrón y se derriten al morir */
export const HAIL_TEX = "sugarHail";
export const DRONE_MAX = 6;                       // como mucho pegados a la vez
export const DRONE_GAP_S: [number, number] = [5.5, 8.5];   // entre lanzamientos (s)
export const DRONE_FIRST_S = 3;                   // primer lanzamiento tras apoyarse en el guardián
const SC = 1.45;                                  // escala en pantalla (~57 px)
export const DRONE_BITE = 0.0015;                 // casco/s que come cada drone pegado (× Blindaje)

type Drone = {
	img: Phaser.GameObjects.Image;
	ox: number; oy: number;                       // posición sobre el vehículo (relativa a su centro x y su borde de arriba)
	stuck: boolean;
	phase: number;
	dead: boolean;
	marked?: boolean;                             // ya va un rayo de fusión hacia él
};
export type { Drone };

export class BossDrones {
	private list: Drone[] = [];
	private nextAt = DRONE_FIRST_S;
	private tex = DRONE_TEX;

	constructor(private scene: Phaser.Scene, private depth = 10.4) {
		if (!scene.textures.exists(DRONE_TEX)) BossDrones.buildTexture(scene);
		if (!scene.textures.exists(HAIL_TEX)) BossDrones.buildHail(scene);
	}

	/** Qué lanza el guardián: drones (por defecto) o granizo de azúcar (HAIL_TEX). */
	setLook(tex: string) { this.tex = tex; }
	private get hail() { return this.tex === HAIL_TEX; }

	/** Drones pegados ahora (los que van volando todavía no muerden). */
	get stuck() { return this.list.filter(d => d.stuck && !d.dead).length; }
	get alive() { return this.list.filter(d => !d.dead).length; }

	/**
	 * Cada frame. `fighting`: apoyado en el guardián (lanza). `from`: boca del guardián en pantalla.
	 * `rig`: centro x y borde de arriba del vehículo en pantalla. Devuelve true el frame en que lanza uno.
	 */
	update(dt: number, fighting: boolean, from: { x: number; y: number } | null, rig: { x: number; top: number }, time: number) {
		let launched = false;
		if (fighting && from) {
			this.nextAt -= dt;
			if (this.nextAt <= 0) {
				this.nextAt = Phaser.Math.FloatBetween(DRONE_GAP_S[0], DRONE_GAP_S[1]);
				if (this.alive < DRONE_MAX) { this.launch(from, rig); launched = true; }
			}
		} else if (!fighting) this.nextAt = Math.max(this.nextAt, DRONE_FIRST_S);
		for (const d of this.list) {
			if (!d.stuck || d.dead) continue;
			// mordisqueando: tiembla, cabecea y de vez en cuando le arranca una chispita al casco
			const t = time / 1000 + d.phase;
			const bite = Math.sin(t * 22) > 0.6 ? 1 : 0;
			d.img.setPosition(rig.x + d.ox + Math.sin(t * 9) * 1.5, rig.top + d.oy + bite * 2);
			d.img.setAngle(this.hail ? d.phase * 30 + Math.sin(t * 7) * 3 : (d.ox < 0 ? -1 : 1) * (25 + Math.sin(t * 7) * 8));
			d.img.setScale(SC * (1 + bite * 0.08), SC * (1 - bite * 0.06));
		}
		return launched;
	}

	private launch(from: { x: number; y: number }, rig: { x: number; top: number }) {
		const side = Math.random() < 0.5 ? -1 : 1;
		const ox = side * Phaser.Math.Between(22, 62);
		const oy = Phaser.Math.Between(110, 320);
		const img = this.scene.add.image(from.x, from.y, this.tex).setDepth(this.depth).setScale(0.3);
		const d: Drone = { img, ox, oy, stuck: false, phase: Math.random() * 10, dead: false };
		this.list.push(d);
		// arco: sube por el costado del túnel y cae sobre el vehículo
		const sx = from.x, sy = from.y;
		const cx = rig.x + side * 170, cy = rig.top + oy - 160;
		const o = { t: 0 };
		this.scene.tweens.add({
			targets: o, t: 1, duration: 750, ease: "Sine.easeInOut",
			onUpdate: () => {
				if (d.dead) return;
				const t = o.t, ex = rig.x + ox, ey = rig.top + oy;
				const x = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + t * t * ex;
				const y = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cy + t * t * ey;
				img.setPosition(x, y).setScale(SC * (0.3 + 0.7 * t)).setAngle(t * side * 540);
			},
			onComplete: () => { if (!d.dead) d.stuck = true; }
		});
	}

	/** Los `n` drones más viejos se mueren; devuelve sus posiciones (para dibujar el rayo de la fusión). */
	pick(n: number, mark = false) {
		const out = this.list.filter(d => !d.dead && !(mark && d.marked)).slice(0, n);
		if (mark) out.forEach(d => d.marked = true);
		return out;
	}

	/** Mata un drone: se pone blanco, se suelta y cae girando. */
	kill(d: Drone, tint = 0xffffff) {
		if (d.dead) return;
		d.dead = true; d.stuck = false;
		const img = d.img;
		this.scene.tweens.killTweensOf(img);
		if (img.texture.key === HAIL_TEX) {
			// el terrón se derrite: se achata, chorrea hacia abajo y se desvanece
			img.setTint(0xffd6ea);
			this.scene.tweens.add({ targets: img, scaleX: SC * 1.5, scaleY: SC * 0.15, y: img.y + 34, alpha: 0, duration: 520,
				ease: "Quad.easeIn", onComplete: () => img.destroy() });
			this.list = this.list.filter(x => x !== d);
			return;
		}
		img.setTint(tint).setTintMode(Phaser.TintModes.FILL);
		this.scene.time.delayedCall(70, () => { if (img.active) img.setTintMode(Phaser.TintModes.MULTIPLY).setTint(0x555555); });
		this.scene.tweens.add({
			targets: img, y: img.y + 260, x: img.x + (d.ox < 0 ? -60 : 60), angle: img.angle + 600, alpha: 0, scale: SC * 0.5,
			duration: 650, ease: "Quad.easeIn", onComplete: () => img.destroy()
		});
		this.list = this.list.filter(x => x !== d);
	}

	/** Todos fuera (láser). Devuelve cuántos había. */
	killAll(tint = 0xffffff) {
		const all = this.list.filter(d => !d.dead);
		all.forEach((d, i) => this.scene.time.delayedCall(i * 60, () => this.kill(d, tint)));
		return all.length;
	}

	/** Sin animación (cambio de escena, grúa, guardián roto). */
	clear() {
		this.list.forEach(d => { this.scene.tweens.killTweensOf(d.img); d.img.destroy(); });
		this.list = [];
		this.nextAt = DRONE_FIRST_S;
	}

	/** Terrón de azúcar (pixel art por código): cubo blanco con brillo y granitos. */
	static buildHail(scene: Phaser.Scene) {
		const S = 3;
		const rows = [
			"..kkkkkkk..",
			".kwwwwwwwk.",
			"kwWWwwwwwpk",
			"kwWwwwwswpk",
			"kwwwwswwwpk",
			"kwwswwwwwpk",
			"kwwwwwwswpk",
			"kwswwwwwwpk",
			"kppppppppPk",
			".kPPPPPPPk.",
			"..kkkkkkk..",
		];
		const C: Record<string, string> = { k: "#7a4a63", w: "#fff6fb", W: "#ffffff", s: "#e9d4e2", p: "#f1c9dc", P: "#d9a3bd" };
		const tex = scene.textures.createCanvas(HAIL_TEX, 11 * S, 11 * S)!;
		const ctx = tex.getContext();
		rows.forEach((row, y) => [...row].forEach((ch, x) => {
			if (ch === ".") return;
			ctx.fillStyle = C[ch]; ctx.fillRect(x * S, y * S, S, S);
		}));
		tex.refresh();
		tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
	}

	/** Bichito mecánico de prueba: caparazón metálico, ojo rojo, mandíbulas y 6 patitas. */
	static buildTexture(scene: Phaser.Scene) {
		const S = 3, w = 13, h = 13;
		const rows = [
			"..k.......k..",
			"...k.....k...",
			"....kkkkk....",
			"...kmmmmmk...",
			"k.kmllllmmk.k",
			".kkmlrrrlmkk.",
			"..kmlrRrlmk..",
			".kkmllrllmkk.",
			"k.kmmmmmmmk.k",
			"..kdmmmmmdk..",
			".kk.kdddk.kk.",
			"....j...j....",
			"...j.....j...",
		];
		const C: Record<string, string> = { k: "#12080c", m: "#8e1f35", l: "#e0485f", d: "#4a0f1c", r: "#ffd23f", R: "#ffffff", j: "#ffb0bd" };
		const tex = scene.textures.createCanvas(DRONE_TEX, w * S, h * S)!;
		const ctx = tex.getContext();
		rows.forEach((row, y) => [...row].forEach((ch, x) => {
			if (ch === ".") return;
			ctx.fillStyle = C[ch]; ctx.fillRect(x * S, y * S, S, S);
		}));
		tex.refresh();
		tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
	}
}
