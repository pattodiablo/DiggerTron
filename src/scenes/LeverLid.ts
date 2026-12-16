import { store } from "./Store";
import { tut } from "./Tutorial";

// TAPA DE LA PALANCA (Pat, 16 dic; arte de Pat static/assets/ui/tapaPalanca.png): en la 1.ª partida la palanca está tapada
// y la maneja "auto" (sin botón), así lo primero y lo importante es fusionar. En la 2.ª partida (otra carga del juego)
// la tapa salta al empezar y queda la palanca. Jugadores de antes (ya fusionaron) no la ven. "Reiniciar juego" la vuelve a poner.
// Para probar: ?tapa=1 la deja cerrada, ?tapa=2 la hace saltar.
const LID_KEY = "diggertron.leverLid";
let state: "closed" | "reveal" | "open" | null = null;   // se decide una vez por carga del juego

export const leverLid = {
	get state() {
		if (state) return state;
		const q = new URLSearchParams(location.search).get("tapa");
		const v = store.get(LID_KEY);
		if (q === "1") state = "closed";
		else if (q === "2") state = "reveal";
		else if (v === "open") state = "open";
		else if (v === "1") state = "reveal";
		else if (tut.done("merge")) { state = "open"; store.set(LID_KEY, "open"); }
		else { state = "closed"; store.set(LID_KEY, "1"); }
		return state;
	},
	opened() { state = "open"; store.set(LID_KEY, "open"); },
	/** Reiniciar juego: como jugador nuevo, tapa cerrada en esta partida. */
	reset() { state = "closed"; store.set(LID_KEY, "1"); },
};
