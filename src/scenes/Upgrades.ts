// Upgrades — progreso guardado entre partidas: monedas, mejoras de stats y piezas estéticas.
//
// · Todo vive en el almacenamiento del jugador (Store.ts, clave SAVE_KEY). Las monedas del juego son las mismas de la tienda.
// · MEJORAS (niveles 0..max): se leen con upg.* desde DigTest.
//     power → daño al moler rocas   · tank → "Blindaje": la broca se desgasta menos y el casco recibe menos daño
//     (el id sigue siendo "tank" por los guardados)
//     heat  → menos calor con jefes · luck → "Láser": el mega láser perfora más y daña más a los jefes
//     (antes era "Suerte"; el id sigue siendo "luck" para no perder los niveles ya comprados)
// · CASCO (hull 0..1): se guarda entre mundos; se daña excavando (DigTest) y se repara en el taller por tramos
//   (HULL_REPAIR_STEP por toque, precio save.repairPrice(mundo)).
// · ESTÉTICA: brocas y colores de pintura. Se hornean en una textura propia del vehículo
//   (vehicleKey) a partir de "vehiculo" (Aseprite), recoloreando píxeles: no hace falta arte nuevo.
//   Para usar arte propio más adelante basta con cargar texturas con la clave que devuelve vehicleKey.

import Phaser from "phaser";
import { store } from "./Store";

const SAVE_KEY = "diggertron.save.v1";

export type UpgId = "power" | "tank" | "heat" | "luck";

export interface UpgDef { id: UpgId; name: string; max: number; prices: number[]; color: number; }

// Precios: cada nivel cuesta ~×1.8 el anterior. En el mundo 1 se juntan unas 500–700 monedas y
// los candados del tablero se llevan 310, así que alcanza para 2–3 primeros niveles; el resto se
// desbloquea a lo largo de varios mundos (las rocas dan más monedas a más profundidad y mundo).
export const UPGRADES: UpgDef[] = [
	{ id: "power", name: "Potencia", max: 5, prices: [100, 180, 320, 580, 1050], color: 0xff8a3d },
	{ id: "tank", name: "Blindaje", max: 5, prices: [100, 180, 320, 580, 1050], color: 0x8fc4e8 },
	{ id: "heat", name: "Calor", max: 5, prices: [120, 220, 400, 720, 1300], color: 0x7cf0c8 },
	{ id: "luck", name: "Láser", max: 5, prices: [150, 270, 480, 870, 1560], color: 0xff4fd8 },
];

export interface Cosmetic { id: string; name: string; price: number; swatch: number; }

/** Brocas: recolorean la capa "broca" según su luminosidad (rampa de 5 tonos, oscuro → claro). */
/** wear: × desgaste de la broca en el juego (las mejores se gastan menos). */
export const BITS: (Cosmetic & { ramp: number[] | null; wear: number; dmg?: number })[] = [
	{ id: "acero", name: "Acero", price: 0, swatch: 0x9aa3ad, ramp: null, wear: 1 },
	{ id: "oro", name: "Oro", price: 400, swatch: 0xf2c94c, ramp: [0x3a2406, 0x8a5a12, 0xd89a22, 0xf7d25a, 0xfff3b8], wear: 0.8 },
	{ id: "cristal", name: "Cristal", price: 900, swatch: 0x5fe8ff, ramp: [0x0b2a3a, 0x1f6f8f, 0x3fb8d8, 0x8ff0ff, 0xeaffff], wear: 0.62 },
	{ id: "magma", name: "Magma", price: 1800, swatch: 0xff5a2a, ramp: [0x2a0606, 0x7a1408, 0xd2400e, 0xff8a2a, 0xffe08a], wear: 0.45 },
	// 2.ª fila (boceto de Pat, dic 2026): versiones oscuras y más fuertes; además muelen más (dmg)
	{ id: "titanio", name: "Titanio", price: 3000, swatch: 0x56606e, ramp: [0x0c0f14, 0x262d38, 0x4c5666, 0x8692a4, 0xd0d8e4], wear: 0.38, dmg: 1.1 },
	{ id: "ambar", name: "Ámbar", price: 4800, swatch: 0xc07a14, ramp: [0x1a0c02, 0x4e2a06, 0x9a5a0c, 0xd8962a, 0xffd474], wear: 0.32, dmg: 1.2 },
	{ id: "esmeralda", name: "Esmeralda", price: 7500, swatch: 0x2aa848, ramp: [0x041a0c, 0x0c4c20, 0x1e9238, 0x62d85a, 0xd4ffae], wear: 0.27, dmg: 1.32 },
	{ id: "rubi", name: "Rubí", price: 12000, swatch: 0xc0142e, ramp: [0x160206, 0x4e0612, 0xa20e28, 0xe83c4c, 0xffaaae], wear: 0.22, dmg: 1.45 },
];

/** Pinturas: giran el tono de los píxeles amarillos/naranjas de la carrocería (hue en grados). */
export const PAINTS: (Cosmetic & { hue: number | null; sat?: number })[] = [
	{ id: "amarillo", name: "Amarillo", price: 0, swatch: 0xf2ce34, hue: null },
	{ id: "rojo", name: "Rojo", price: 300, swatch: 0xe0443a, hue: -42 },
	{ id: "naranja", name: "Naranja", price: 350, swatch: 0xf08a24, hue: -20 },
	{ id: "lima", name: "Lima", price: 450, swatch: 0x9bdc3a, hue: 35 },
	{ id: "azul", name: "Azul", price: 500, swatch: 0x3f7be0, hue: 175 },
	{ id: "verde", name: "Verde", price: 500, swatch: 0x4fc45a, hue: 72 },
	{ id: "rosa", name: "Rosa", price: 600, swatch: 0xf27ab6, hue: -72, sat: 0.75 },
	{ id: "morado", name: "Morado", price: 650, swatch: 0x8a4fe0, hue: -135 },
	{ id: "cian", name: "Cian", price: 700, swatch: 0x34c6e8, hue: 140 },
	{ id: "turquesa", name: "Turquesa", price: 700, swatch: 0x2fc9a6, hue: 115 },
	{ id: "plata", name: "Plata", price: 900, swatch: 0xb8bec8, hue: 0, sat: 0.06 },
	{ id: "magenta", name: "Magenta", price: 900, swatch: 0xd23aa8, hue: -100 },
];

/** Reparación del casco en el taller: cada toque del botón repara este tramo. */
export const HULL_REPAIR_STEP = 0.1;
/** Precio de un tramo: sube con el mundo (en el mundo 1 un casco de 0 a 100 % sale ~120 monedas). */
const HULL_PRICE_BASE = 12, HULL_PRICE_GROW = 1.3;

export interface SaveData {
	coins: number;
	hull: number;   // vida del casco 0..1
	lv: Record<UpgId, number>;
	bit: string; paint: string;
	ownedBits: string[]; ownedPaints: string[];
}

const fresh = (): SaveData => ({
	coins: 0, hull: 1, lv: { power: 0, tank: 0, heat: 0, luck: 0 },
	bit: "acero", paint: "amarillo", ownedBits: ["acero"], ownedPaints: ["amarillo"],
});

let data: SaveData = load();
let dirty = false, lastWrite = 0;

function load(): SaveData {
	const d = fresh();
	try {
		const raw = store.get(SAVE_KEY);
		if (!raw) return d;
		const s = JSON.parse(raw) as Partial<SaveData>;
		if (typeof s.coins === "number" && s.coins >= 0) d.coins = Math.floor(s.coins);
		if (typeof s.hull === "number" && Number.isFinite(s.hull)) d.hull = Phaser.Math.Clamp(s.hull, 0, 1);
		for (const u of UPGRADES) {
			const v = s.lv?.[u.id];
			if (typeof v === "number") d.lv[u.id] = Phaser.Math.Clamp(Math.floor(v), 0, u.max);
		}
		const okB = (id: string) => BITS.some(b => b.id === id), okP = (id: string) => PAINTS.some(p => p.id === id);
		d.ownedBits = [...new Set(["acero", ...(s.ownedBits ?? []).filter(okB)])];
		d.ownedPaints = [...new Set(["amarillo", ...(s.ownedPaints ?? []).filter(okP)])];
		if (s.bit && d.ownedBits.includes(s.bit)) d.bit = s.bit;
		if (s.paint && d.ownedPaints.includes(s.paint)) d.paint = s.paint;
	} catch { /* guardado corrupto o sin localStorage: se empieza de cero */ }
	return d;
}

function write() {
	dirty = false; lastWrite = Date.now();
	try { store.set(SAVE_KEY, JSON.stringify(data)); } catch { /* modo privado, cuota… */ }
}

if (typeof window !== "undefined") {
	window.addEventListener("pagehide", () => { if (dirty) write(); });
	document.addEventListener("visibilitychange", () => { if (document.hidden && dirty) write(); });
}

export const save = {
	get: () => data,
	/** Monedas del juego → guardado. Se llama cada frame: escribe como mucho una vez por segundo. */
	syncCoins(n: number) {
		n = Math.max(0, Math.floor(n));
		if (n !== data.coins) { data.coins = n; dirty = true; }
		if (dirty && Date.now() - lastWrite > 1000) write();
	},
	flush(coins?: number) { if (coins !== undefined) data.coins = Math.max(0, Math.floor(coins)); write(); },
	level: (id: UpgId) => data.lv[id],
	/** Vida del casco 0..1. setHull se llama seguido desde el juego: se escribe junto con las monedas. */
	hull: () => data.hull,
	setHull(v: number) {
		v = Phaser.Math.Clamp(v, 0, 1);
		if (Math.abs(v - data.hull) > 1e-4) { data.hull = v; dirty = true; }
	},
	repairPrice: (world: number) => Math.round(HULL_PRICE_BASE * Math.pow(HULL_PRICE_GROW, Math.max(0, world - 1))),
	/** Un toque del botón de reparar: +HULL_REPAIR_STEP por repairPrice monedas. false si está lleno o no alcanza. */
	repairHull(world: number): boolean {
		const p = save.repairPrice(world);
		if (data.hull >= 0.999 || data.coins < p) return false;
		data.coins -= p; data.hull = Math.min(1, data.hull + HULL_REPAIR_STEP);
		if (data.hull > 0.995) data.hull = 1;
		write();
		return true;
	},
	nextPrice(id: UpgId) { const u = UPGRADES.find(x => x.id === id)!; return data.lv[id] >= u.max ? -1 : u.prices[data.lv[id]]; },
	buyLevel(id: UpgId): boolean {
		const p = save.nextPrice(id);
		if (p < 0 || data.coins < p) return false;
		data.coins -= p; data.lv[id]++; write();
		return true;
	},
	/** Brocas en orden: cada una se puede comprar solo si ya tienes la anterior (las pinturas, libres). */
	unlocked(kind: "bit" | "paint", id: string) {
		if (kind !== "bit") return true;
		const i = BITS.findIndex(b => b.id === id);
		return i <= 0 || data.ownedBits.includes(BITS[i - 1].id);
	},
	owns: (kind: "bit" | "paint", id: string) => (kind === "bit" ? data.ownedBits : data.ownedPaints).includes(id),
	equipped: (kind: "bit" | "paint") => kind === "bit" ? data.bit : data.paint,
	/** Compra (si hace falta) y equipa. Devuelve false si no alcanzan las monedas. */
	buyOrEquip(kind: "bit" | "paint", id: string): boolean {
		const list = kind === "bit" ? BITS : PAINTS, owned = kind === "bit" ? data.ownedBits : data.ownedPaints;
		const item = list.find(x => x.id === id);
		if (!item) return false;
		if (!owned.includes(id)) {
			if (!save.unlocked(kind, id) || data.coins < item.price) return false;
			data.coins -= item.price; owned.push(id);
		}
		if (kind === "bit") data.bit = id; else data.paint = id;
		write();
		return true;
	},
	reset() { data = fresh(); write(); },
};

/** Efectos de las mejoras, listos para multiplicar valores del juego. */
export const upg = {
	power: () => 1 + 0.15 * data.lv.power,          // ×daño al moler (nivel 5: +75 %)
	armor: () => 1 - 0.13 * data.lv.tank,           // ×desgaste de la broca y ×daño al casco (Blindaje, nivel 5: −65 %)
	bitWear: () => BITS.find(b => b.id === data.bit)?.wear ?? 1,   // ×desgaste según la broca equipada
	bitPower: () => BITS.find(b => b.id === data.bit)?.dmg ?? 1,   // ×daño al moler según la broca (solo las de la 2.ª fila)
	heat: () => 1 - 0.12 * data.lv.heat,            // ×calor ganado (nivel 5: −60 %)
	laser: () => 1 + 0.2 * data.lv.luck,            // ×metros que perfora el mega láser y ×daño a jefes (nivel 5: +100 %)
};

/** Texto corto del efecto de un nivel (para la tienda). */
export function effectLabel(id: UpgId, lv: number) {
	switch (id) {
		case "power": return `+${15 * lv}%`;
		case "tank": return `−${13 * lv}%`;
		case "heat": return `−${12 * lv}%`;
		case "luck": return `+${20 * lv}%`;
	}
}

// ---------------------------------------------------------------------------
// Vehículo con la estética elegida
// ---------------------------------------------------------------------------

const LAYER_H = 202;   // filas del PNG: broca 0, cuerpoinferior 1, cuerpoSuperior 2, cabina 3

/** Clave de la textura del vehículo con la broca y pintura equipadas (se genera la primera vez). */
export function vehicleKey(scene: Phaser.Scene, bitId = data.bit, paintId = data.paint): string {
	const bit = BITS.find(b => b.id === bitId) ?? BITS[0];
	const paint = PAINTS.find(p => p.id === paintId) ?? PAINTS[0];
	if (!bit.ramp && paint.hue === null) return "vehiculo";
	const key = `vehiculo_${bit.id}_${paint.id}`;
	if (scene.textures.exists(key)) return key;

	const srcTex = scene.textures.get("vehiculo");
	const img = srcTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
	const cv = document.createElement("canvas");
	cv.width = img.width; cv.height = img.height;
	const ctx = cv.getContext("2d", { willReadFrequently: true })!;
	ctx.drawImage(img, 0, 0);
	const id = ctx.getImageData(0, 0, cv.width, cv.height), px = id.data;
	const col = new Phaser.Display.Color();
	for (let y = 0; y < cv.height; y++) {
		const layer = Math.floor(y / LAYER_H);
		for (let x = 0; x < cv.width; x++) {
			const i = (y * cv.width + x) * 4;
			if (px[i + 3] === 0) continue;
			const r = px[i], g = px[i + 1], b = px[i + 2];
			if (layer === 0 && bit.ramp) {
				// broca: luminosidad → rampa (los contornos casi negros se quedan)
				const l = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
				if (l < 0.14) continue;
				const t = Phaser.Math.Clamp((l - 0.14) / 0.82, 0, 1) * (bit.ramp.length - 1);
				const k = Math.min(bit.ramp.length - 2, Math.floor(t)), f = t - k;
				const a = bit.ramp[k], c = bit.ramp[k + 1];
				px[i] = ((a >> 16) & 255) * (1 - f) + ((c >> 16) & 255) * f;
				px[i + 1] = ((a >> 8) & 255) * (1 - f) + ((c >> 8) & 255) * f;
				px[i + 2] = (a & 255) * (1 - f) + (c & 255) * f;
			} else if (layer > 0 && paint.hue !== null) {
				// carrocería: solo amarillos/naranjas/marrones saturados (no el vidrio verde ni la gema cian)
				col.setTo(r, g, b);
				const h = col.h * 360, s = col.s;
				if (h < 8 || h > 62 || s < 0.38) continue;
				const nh = ((h + paint.hue) % 360 + 360) % 360;
				const out = Phaser.Display.Color.HSVToRGB(nh / 360, Math.min(1, s * (paint.sat ?? 1)), col.v) as Phaser.Types.Display.ColorObject;
				px[i] = out.r; px[i + 1] = out.g; px[i + 2] = out.b;
			}
		}
	}
	ctx.putImageData(id, 0, 0);
	const tex = scene.textures.addCanvas(key, cv)!;
	for (const name of srcTex.getFrameNames()) {
		const f = srcTex.get(name);
		tex.add(name, 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight);
	}
	tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
	return key;
}
