// Tamaño lógico del juego. El ancho es fijo (720); el alto crece según la pantalla para que en
// móviles alargados (≈9:19,5) no queden franjas negras arriba y abajo con Scale FIT.
// Se calcula una sola vez al cargar, con el tamaño del contenedor #game (ya sin zonas seguras).
// Todo lo diseñado para 720×1280 se reparte así: la UI de abajo, el taladro y el tablero bajan
// EXTRA px y arriba se ve más túnel; el HUD de arriba se queda pegado al borde superior.

export const GAME_W = 720;
export const BASE_H = 1280;
const MAX_EXTRA = 360;   // tope: 720×1640 (≈ 9:20,5); más alargado vuelve a dejar franjas finas

function measureExtra(): number {
	if (typeof window === "undefined") return 0;
	const el = document.getElementById("game");
	const r = el?.getBoundingClientRect();
	const w = r && r.width > 0 ? r.width : window.innerWidth;
	const h = r && r.height > 0 ? r.height : window.innerHeight;
	if (!w || !h) return 0;
	const extra = Math.round(GAME_W * h / w) - BASE_H;
	return Math.max(0, Math.min(MAX_EXTRA, extra - (extra % 2)));
}

/** Píxeles lógicos de alto que se suman a 1280 en esta pantalla (0 en pantallas 9:16 o más anchas). */
export const EXTRA = measureExtra();
export const GAME_H = BASE_H + EXTRA;
