import Phaser from "phaser";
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

// ---------- Pantallas anchas (PC horizontal, iPad) ----------
// El juego sigue siendo vertical: todo se diseña en x 0..720. Si al cargar la pantalla es más ancha que
// 9:16, el lienzo se ensancha (alto 1280 fijo) y cada escena corre su cámara a la izquierda (centerView):
// 0..720 queda al centro y los costados (x < 0 y x > 720) muestran más mundo en vez de franjas negras.
// El ancho sigue al contenedor en vivo (p. ej. al pasar a pantalla completa en Poki) entre 720 y MAX_VIEW_W;
// por eso todo lo que va a los lados se arma para el máximo (SIDE).
const MAX_VIEW_W = 2400;   // ≈ 16,9:9; más ancho vuelve a dejar franjas finas a los lados

/** Ancho de lienzo que pide el contenedor #game ahora (720 si es 9:16 o más angosto, o si es un móvil alargado). */
export function measureViewW(): number {
	if (typeof window === "undefined" || EXTRA > 0) return GAME_W;
	const el = document.getElementById("game");
	const r = el?.getBoundingClientRect();
	const w = r && r.width > 0 ? r.width : window.innerWidth;
	const h = r && r.height > 0 ? r.height : window.innerHeight;
	if (!w || !h) return GAME_W;
	const vw = Math.round(BASE_H * w / h);
	if (vw < GAME_W + 8) return GAME_W;
	return Math.min(MAX_VIEW_W, vw - (vw % 2));
}

const RAW_VIEW_W = measureViewW();
/** ¿Esta pantalla puede ensancharse? (empezó más ancha que 9:16: PC, iPad). En móvil vertical, no. */
export const WIDE = RAW_VIEW_W > GAME_W;
/** HUD a los costados (PC horizontal, iPad apaisado): el minimapa, la palanca, las barras y las monedas salen
 *  de la columna de juego y el tablero y el taladro crecen. Necesita WIDE_MIN_W de lienzo: si la ventana se
 *  angosta después, el lienzo no baja de ahí (quedan franjas arriba y abajo en vez de cortar los paneles). */
export const WIDE_MIN_W = 1240;
export const WIDE_UI = RAW_VIEW_W >= WIDE_MIN_W;
/** Ancho de lienzo para el contenedor actual, respetando el mínimo del HUD a los costados. */
export const fitViewW = () => WIDE_UI ? Math.max(WIDE_MIN_W, measureViewW()) : measureViewW();
/** Ancho inicial del lienzo. */
export const VIEW_W = fitViewW();
/** Máximo de píxeles lógicos a cada lado de la zona de juego: lo que hay que cubrir con mundo (0 en móvil). */
export const SIDE = WIDE ? (MAX_VIEW_W - GAME_W) / 2 : 0;
/** Ancho máximo del lienzo (para velos y texturas que van de borde a borde). */
export const FULL_W = GAME_W + 2 * SIDE;

/** Píxeles que sobran a cada lado ahora mismo (según el ancho actual del lienzo). */
export const sideNow = (scene: Phaser.Scene) => Math.max(0, (scene.scale.width - GAME_W) / 2);

/** Centra la zona de juego (0..720) en el lienzo y la mantiene centrada si el lienzo cambia de ancho. */
export function centerView(scene: Phaser.Scene, onResize?: (side: number) => void) {
	const apply = () => {
		const cam = scene.cameras.main;
		cam.setSize(scene.scale.width, scene.scale.height);
		cam.setScroll(-sideNow(scene), 0);
		onResize?.(sideNow(scene));
	};
	apply();
	if (!WIDE) return;
	scene.scale.on(Phaser.Scale.Events.RESIZE, apply);
	scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.scale.off(Phaser.Scale.Events.RESIZE, apply));
}
