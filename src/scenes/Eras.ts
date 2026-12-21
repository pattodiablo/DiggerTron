// Planetas y eras (Pat, 20 dic): los mundos se agrupan en los 4 PLANETAS del taller, cada uno con su temática:
//
//   Gemas (Tierra)  mundos 1–4    piedra       (Tierra Firme, Valle de Ceniza, Cuevas de Cristal, Reino Musgoso)
//   Estelar         mundos 5–8    naves        (Órbita Lunar, Nebulosa Carmesí, Cinturón de Asteroides, Velocidad de la Luz)
//   Marshmallow     mundos 9–12   caramelos    (Nubes de Malvavisco, Bosque de Algodón, Valle Chicle, Lago de Gomitas)
//   Cake            mundos 13–17  pasteles + el Corazón del planeta (gran jefe final)
//
// Bajo cada planeta van sus puntitos (uno por mundo). Al llegar a un planeta nuevo la colección y el tablero
// vuelven a empezar desde las gemas más débiles (Cuarzo); las rocas siguen subiendo, así que cada planeta
// suma ERA_LEVEL niveles de vida y las gemas lo compensan (eraPower en DigTest).
//
// Al terminar el Corazón empieza una ERA nueva: se repite todo el juego (los 4 planetas) con otro engarce en
// las gemas (Acero, Oro, Obsidiana…) y más difícil.

/** Paisajes (y enemigos) de un mundo: 0–3 piedra, 4–7 naves, 8–11 caramelos, 12 Corazón, 13–16 pasteles. */
export const FINAL_SLOT = 12;

export interface EraInfo {
	name: string;
	/** colores del planeta en la tienda: [sombra, base, luz] y el color de anillo/brillo */
	planet: [number, number, number];
	glow: number;
}

export interface PlanetInfo extends EraInfo {
	/** dibujo del planeta en el taller (índice de ERAS: 0 Tierra, 4 Estelar, 5 Marshmallow, 6 Cake) */
	look: number;
	/** paisajes de sus mundos, en orden (ver FINAL_SLOT) */
	worlds: number[];
}

/** Dibujos de planetas del taller (también nombran los engarces de cada era, ver SETTINGS en DigTest). */
export const ERAS: EraInfo[] = [
	{ name: "Gemas", planet: [0x2f5a2a, 0x4f9a46, 0x9be07a], glow: 0x7fd35a },
	{ name: "Acero", planet: [0x2b313c, 0x6f7a8c, 0xb9c3d1], glow: 0xdfe8f5 },
	{ name: "Oro", planet: [0x5a3a0a, 0xb07c18, 0xf2c94c], glow: 0xffe066 },
	{ name: "Obsidiana", planet: [0x1a1226, 0x40345c, 0x7a68a6], glow: 0xd08cff },
	{ name: "Estelar", planet: [0x0b2236, 0x1f6f99, 0x6fd6ff], glow: 0x9ff3ff },
	{ name: "Marshmallow", planet: [0xc27aa0, 0xf6b8d4, 0xfff0f6], glow: 0xffc4e1 },
	{ name: "Cake", planet: [0x5a2e16, 0x9a5a2c, 0xf6e3c0], glow: 0xff5a7a },
];

const planet = (look: number, worlds: number[]): PlanetInfo => ({ ...ERAS[look], look, worlds });
export const PLANETS: PlanetInfo[] = [
	planet(0, [0, 1, 2, 3]),
	planet(4, [4, 5, 6, 7]),
	planet(5, [8, 9, 10, 11]),
	planet(6, [13, 14, 15, 16, FINAL_SLOT]),
];
/** Mundos de una era (una vuelta completa por los 4 planetas). */
export const ERA_WORLDS = PLANETS.reduce((n, p) => n + p.worlds.length, 0);

/** Dónde está un mundo: era (vuelta), planeta, puesto dentro del planeta y paisaje. */
export const locate = (world: number) => {
	const w = Math.max(1, world) - 1;
	const lap = Math.floor(w / ERA_WORLDS);
	let k = w % ERA_WORLDS, planet = 0;
	while (k >= PLANETS[planet].worlds.length) { k -= PLANETS[planet].worlds.length; planet++; }
	return { lap, planet, idx: k, theme: PLANETS[planet].worlds[k], first: k === 0 };
};
/** Paisaje del mundo (ver FINAL_SLOT): decide colores y enemigos. */
export const worldSlot = (world: number) => locate(world).theme;
/** Planetas recorridos antes de este mundo, contando las eras anteriores: cada uno reinicia las gemas. */
export const planetOf = (world: number) => { const l = locate(world); return l.lap * PLANETS.length + l.planet; };
/** Era (vuelta) del mundo: decide el engarce de las gemas. */
export const eraOf = (world: number) => locate(world).lap;
/** "Nivel" de dificultad del mundo dentro de su planeta: sube 1 por mundo. */
export const worldLevel = (world: number) => locate(world).idx;
/** Cada planeta nuevo suma ERA_LEVEL niveles (las gemas, que vuelven a empezar, lo compensan en DigTest). */
export const ERA_LEVEL = 4;
/** Nivel de dificultad total del mundo (vida de rocas, monedas, precios): 0 en el mundo 1. */
export const worldPow = (world: number) => worldLevel(world) + ERA_LEVEL * planetOf(world);

export const LAST_ERA = ERAS.length - 1;
/** Engarce que se ve en una era: después de Cake se queda en Cake. */
export const shownEra = (era: number) => Math.min(era, LAST_ERA);

// ECONOMÍA (Pat, 20 dic): en el primer juego (era 0) desbloquear se siente justo; en las eras siguientes lo que
// falta de la tienda tarda más. Las rocas siguen la dificultad (worldPow), pero las monedas, los candados, el
// anuncio y la reparación siguen econPow: sube 0,75 por mundo en el primer juego (0 → 12 en sus 17 mundos,
// como los mundos 1–13 de antes) y después solo ECON_LATE por mundo (las brocas y niveles caros llegan en las eras 1–2).
const ECON_FIRST = 0.75;
const ECON_LATE = 0.4;
/** Nivel de economía del mundo (monedas que se juntan ≈ 900 × 1,6^econPow; ver Upgrades). */
export const econPow = (world: number) => {
	const n = Math.max(1, world) - 1, last = ERA_WORLDS - 1;
	return n <= last ? n * ECON_FIRST : last * ECON_FIRST + (n - last) * ECON_LATE;
};
/** × a las monedas que sueltan las rocas (su vida sigue worldPow; las monedas, econPow). */
export const coinMul = (world: number) => Math.pow(1.6, econPow(world) - worldPow(world));
