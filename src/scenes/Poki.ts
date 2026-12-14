// Poki — integración con el Poki SDK (anuncios y eventos de juego).
//
// · En Poki (dominio *.poki.com / *.poki-gdn.com / *.poki.dev, o con ?poki=1 en la URL para probar)
//   se carga el SDK oficial (https://game-cdn.poki.com/scripts/v2/poki-sdk.js) y se usan los anuncios de verdad.
// · Fuera de Poki (localhost, GitHub Pages) NO se carga el SDK: poki.mode === "dev" y la tienda simula
//   el anuncio con una pantalla de prueba de 3 s y da la recompensa, para poder probar el flujo.
// · Si en Poki el SDK no carga (bloqueador de anuncios), rewarded() devuelve false: sin anuncio no hay premio.
// · Durante un anuncio se silencia todo el audio del juego (requisito de Poki).
// · Eventos de juego (Poki "Game Events", se ven en P4D): poki.measure(categoría, qué, acción).
//   Fuera de Poki no se envía nada; con ?pokilog=1 en la URL se escriben en la consola para probar.

import { sfx } from "./Sfx";

declare global { interface Window { PokiSDK?: any } }

const SDK_URL = "https://game-cdn.poki.com/scripts/v2/poki-sdk.js";
const onPoki = typeof location !== "undefined" &&
	(/(^|\.)poki(-gdn)?\.(com|dev|io)$/i.test(location.hostname) || /[?&]poki=1\b/.test(location.search));

const logEvents = typeof location !== "undefined" && /[?&]pokilog=1\b/.test(location.search);

let sdk: any = null;
let loadingDone = false, playing = false, inAd = false;

function loadScript(): Promise<void> {
	return new Promise((ok, fail) => {
		const s = document.createElement("script");
		s.src = SDK_URL; s.async = true;
		s.onload = () => ok(); s.onerror = () => fail(new Error("poki-sdk no cargó"));
		document.head.appendChild(s);
	});
}

export const poki = {
	/** "poki": anuncios de verdad · "dev": fuera de Poki, se simulan. */
	mode: (onPoki ? "poki" : "dev") as "poki" | "dev",

	/** Al arrancar, antes de crear el juego. Nunca bloquea más de 4 s ni falla. */
	async init() {
		if (!onPoki) return;
		const timeout = new Promise<void>(r => setTimeout(r, 4000));
		const go = (async () => {
			try {
				await loadScript();
				await window.PokiSDK.init();
				sdk = window.PokiSDK;
			} catch (e) {
				console.warn("[poki]", e);   // adblock u otro error: el juego sigue sin anuncios
				sdk = window.PokiSDK ?? null;
			}
		})();
		await Promise.race([go, timeout]);
	},

	/** Fin de la carga (una vez). */
	loadingFinished() {
		if (loadingDone) return;
		loadingDone = true;
		try { sdk?.gameLoadingFinished(); } catch { /* */ }
	},

	/** Primer toque/tecla del jugador en la excavación (Poki: no al cargar, solo con input). */
	gameplayStart() {
		if (playing || inAd) return;
		playing = true;
		try { sdk?.gameplayStart(); } catch { /* */ }
	},

	/** Pausa / tienda / menú. */
	gameplayStop() {
		if (!playing || inAd) return;
		playing = false;
		try { sdk?.gameplayStop(); } catch { /* */ }
	},

	/** Evento de juego para Poki (Game Events en P4D). Acciones con significado especial:
	 *  start / complete / fail (progreso) y visible / interact (interacción); cualquier otra es un evento propio.
	 *  Los valores deben ser estables entre versiones para poder comparar. Nunca falla. */
	measure(category: string, what: string | number, action: string) {
		if (logEvents) console.log("[poki.measure]", category, String(what), action);
		try { sdk?.measure?.(category, String(what), action); } catch { /* */ }
	},

	/** Anuncio con recompensa en Poki. true = el jugador lo vio entero (dar el premio). */
	async rewarded(onStart?: () => void): Promise<boolean> {
		if (!sdk) return false;
		inAd = true;
		try {
			// el audio se silencia solo si el anuncio de verdad empieza (onStart)
			return !!(await sdk.rewardedBreak({ size: "small", onStart: () => { sfx.pauseForAd(true); onStart?.(); } }));
		} catch {
			return false;
		} finally {
			sfx.pauseForAd(false);
			inAd = false;
		}
	},

	/** Corte comercial (Poki decide si sale anuncio). Se llama al volver del taller a excavar y al reiniciar.
	 *  Nunca falla ni tarda más de lo que dure el anuncio; fuera de Poki no hace nada. */
	async commercialBreak(): Promise<void> {
		if (!sdk) return;
		inAd = true;
		try {
			await sdk.commercialBreak(() => sfx.pauseForAd(true));
		} catch { /* adblock u otro error: se sigue jugando */ } finally {
			sfx.pauseForAd(false);
			inAd = false;
		}
	},
};
