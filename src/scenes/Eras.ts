// Eras (Pat, 18 dic): la 1.ª vuelta del juego es lineal y SIN eras: mundos 1–4 de piedra, 5–8 de naves (espacio),
// 9–12 de caramelos y el 13 es el gran jefe final, el Corazón del planeta. Ahí termina el juego.
// Después empiezan las eras: cada vuelta de ERA_WORLDS (13) mundos repite los mismos paisajes y enemigos con
// otro engarce en las gemas y enemigos más fuertes:
//
//   era 0  Gemas sueltas  mundos 1–13   (la partida principal)
//   era 1  Acero          mundos 14–26
//   era 2  Oro            mundos 27–39
//   era 3  Obsidiana      mundos 40–52
//   era 4  Estelar, 5 Marshmallow, 6 Cake (engarces) …
//
// Después de Cake se queda en Cake: cada vuelta la colección vuelve a empezar y la fuerza sigue subiendo.

export const ERA_WORLDS = 13;
/** Puesto del mundo dentro de su vuelta: 0–3 piedra, 4–7 naves, 8–11 caramelos, 12 = jefe final. */
export const worldSlot = (world: number) => (Math.max(1, world) - 1) % ERA_WORLDS;
export const FINAL_SLOT = ERA_WORLDS - 1;
/** "Nivel" de dificultad del mundo dentro de su vuelta: sube 1 por mundo de cada grupo y 0,75 por grupo nuevo. */
export const worldLevel = (world: number) => { const k = worldSlot(world); return (k % 4) + 0.75 * Math.floor(k / 4); };
/** Cada era (vuelta nueva) suma ERA_LEVEL niveles (las gemas engarzadas lo compensan en DigTest). */
export const ERA_LEVEL = 4;
/** Nivel de dificultad total del mundo (vida de rocas, monedas, precios): 0 en el mundo 1. Antes era world − 1. */
export const worldPow = (world: number) => worldLevel(world) + ERA_LEVEL * eraOf(world);

export interface EraInfo {
	name: string;
	/** colores del planeta en la tienda: [sombra, base, luz] y el color de anillo/brillo */
	planet: [number, number, number];
	glow: number;
}

export const ERAS: EraInfo[] = [
	{ name: "Gemas", planet: [0x2f5a2a, 0x4f9a46, 0x9be07a], glow: 0x7fd35a },
	{ name: "Acero", planet: [0x2b313c, 0x6f7a8c, 0xb9c3d1], glow: 0xdfe8f5 },
	{ name: "Oro", planet: [0x5a3a0a, 0xb07c18, 0xf2c94c], glow: 0xffe066 },
	{ name: "Obsidiana", planet: [0x1a1226, 0x40345c, 0x7a68a6], glow: 0xd08cff },
	{ name: "Estelar", planet: [0x0b2236, 0x1f6f99, 0x6fd6ff], glow: 0x9ff3ff },
	{ name: "Marshmallow", planet: [0xc27aa0, 0xf6b8d4, 0xfff0f6], glow: 0xffc4e1 },
	{ name: "Cake", planet: [0x5a2e16, 0x9a5a2c, 0xf6e3c0], glow: 0xff5a7a },
];

export const LAST_ERA = ERAS.length - 1;
/** Era en la que está un mundo (sigue contando después de Cake: la fuerza de las gemas sigue subiendo). */
export const eraOf = (world: number) => Math.floor((Math.max(1, world) - 1) / ERA_WORLDS);
/** Era que se ve (engarce, planeta): después de Cake se queda en Cake. */
export const shownEra = (era: number) => Math.min(era, LAST_ERA);
