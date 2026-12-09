// Fonts — tipografía del juego: "Geo" (Google Fonts, SIL OFL 1.1, ver static/assets/fonts/OFL-Geo.txt).
// Se aloja en el propio juego (sin pedir nada a Google en tiempo de ejecución) y se carga ANTES de crear
// Phaser.Game, para que ningún texto se dibuje primero con la fuente de respaldo.

/** Pila de fuentes para todos los textos de Phaser (Arial queda de respaldo para símbolos que Geo no tiene). */
export const FONT = '"Geo", Arial, sans-serif';

const FACES: { file: string; style: string }[] = [
	{ file: "assets/fonts/Geo-Regular.woff2", style: "normal" },
	{ file: "assets/fonts/Geo-Italic.woff2", style: "italic" },
];

/** Carga Geo; resuelve siempre (como mucho tras `timeoutMs`), aunque falle, para no bloquear el juego. */
export function loadGameFonts(timeoutMs = 4000): Promise<void> {
	if (typeof FontFace === "undefined" || !document.fonts) return Promise.resolve();
	const loads = FACES.map(f => {
		const face = new FontFace("Geo", `url(${f.file}) format("woff2")`, { style: f.style, weight: "400" });
		return face.load().then(ff => { document.fonts.add(ff); }).catch(err => console.warn("[fonts] Geo", f.style, err));
	});
	const timeout = new Promise<void>(res => setTimeout(res, timeoutMs));
	return Promise.race([Promise.all(loads).then(() => undefined), timeout]);
}

/** Geo es más chica que Arial al mismo tamaño (mayúsculas ~0,56 em frente a ~0,72 em, y sus números son
 *  de altura de minúscula), pero también más estrecha: al escalarla ×1,25 ocupa un ancho parecido al de antes
 *  y se lee mejor en móvil. Todos los tamaños de texto pasan por aquí. */
export const FONT_SCALE = 1.25;

/** Tamaño de fuente para Phaser ("NNpx"), ya escalado para Geo. */
export function fs(px: number): string {
	return `${Math.round(px * FONT_SCALE)}px`;
}
