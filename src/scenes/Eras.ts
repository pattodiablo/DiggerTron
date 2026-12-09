// Eras — cada ERA_WORLDS mundos empieza una era nueva: las gemas cambian de engarce y (en las eras dulces)
// también cambian los colores de los mundos. Lo usan DigTest (gemas, paletas) y Garage (planetas arriba).
//
//   era 0  Gemas sueltas  mundos 1–4
//   era 1  Acero          mundos 5–8
//   era 2  Oro            mundos 9–12
//   era 3  Obsidiana      mundos 13–16
//   era 4  Estelar        mundos 17–20
//   era 5  Marshmallow    mundos 21–24   (mundos de malvavisco)
//   era 6  Cake           mundos 25–28   (mundos de pastel)
//
// Después de Cake el juego se queda en la era Cake: cada 4 mundos la colección vuelve a empezar
// (con gemas de Cake) y la fuerza de las gemas sigue subiendo, así que nunca se acaba.

export const ERA_WORLDS = 4;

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
