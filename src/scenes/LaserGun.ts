import Phaser from "phaser";

/**
 * Cañón del mega láser (arte de Pat, arte/exportar_canon_laser.py): va fijo en el centro del vehículo, donde estaba la
 * gema del ojo de buey, y de sus bocas sale el rayo final (Pat, 24 dic; antes salía de la punta de la broca).
 * El rayo del medio muestra la carga del láser: apagado mientras no hay láser, más encendido cuanto más lleno, y late cuando está listo.
 */
const GUN_TEX = "cannonGun", RAY_TEX = "cannonRay";
const PIVOT = 0.216, SEAT_Y = 10;                  // punto de apoyo (fracción de su alto) y px bajo el centro del aro, según el montaje de Pat
const REACH = 180;                                 // px del apoyo a las bocas
const KICK = 16;                                   // px que retrocede al disparar

export type GunMode = "idle" | "charging" | "firing";

export class LaserGun {
	private root: Phaser.GameObjects.Container;
	private ray: Phaser.GameObjects.Image;
	private aura: Phaser.GameObjects.Image;
	private muzzle: Phaser.GameObjects.Image;
	private lit = 0;
	private kick = 0;

	/** `seat`: centro del ojo de buey dentro del vehículo (se mueve con él). */
	constructor(scene: Phaser.Scene, private rig: Phaser.GameObjects.Container, private seat: () => { x: number; y: number }, color: number) {
		const art = (key: string) => scene.add.image(0, 0, key).setOrigin(0.5, PIVOT);
		const light = (y: number) => scene.add.image(0, y, "softGlow").setBlendMode(Phaser.BlendModes.ADD).setTint(color).setAlpha(0);
		this.ray = art(RAY_TEX);
		this.aura = light(REACH * 0.5).setDisplaySize(90, 260);
		this.muzzle = light(REACH);
		this.root = scene.add.container(0, 0, [art(GUN_TEX), this.ray, this.aura, this.muzzle]);
		rig.add(this.root);
		this.place();
	}

	/** Las bocas del cañón, en pantalla. */
	get tip() { return { x: this.rig.x + this.root.x, y: this.rig.y + this.root.y + REACH }; }

	/** Cada cuadro. `charge` 0..1 = carga del láser. */
	update(dt: number, time: number, charge: number, mode: GunMode) {
		const want = mode === "idle" ? charge : 1;
		this.lit += (want - this.lit) * Math.min(1, dt * 8);
		this.kick += ((mode === "firing" ? 1 : 0) - this.kick) * Math.min(1, dt * (mode === "firing" ? 30 : 6));
		const full = mode === "idle" && charge >= 1, pulse = 0.5 + 0.5 * Math.sin(time / (mode === "idle" ? 160 : 45));
		this.ray.setAlpha(0.3 + 0.7 * this.lit);
		this.aura.setAlpha(mode !== "idle" ? 0.6 + 0.3 * pulse : full ? 0.35 + 0.3 * pulse : 0.25 * this.lit);
		this.muzzle.setScale(mode === "firing" ? 2.6 : mode === "charging" ? 1.4 + 0.5 * pulse : 1).setAlpha(mode !== "idle" ? 0.9 : full ? 0.3 + 0.4 * pulse : 0);
		this.place(mode === "idle" ? 0 : Math.round(Math.sin(time / 17) * 2));
	}

	private place(shake = 0) {
		const at = this.seat();
		this.root.setPosition(at.x + shake, at.y + SEAT_Y - KICK * this.kick);
	}
}
