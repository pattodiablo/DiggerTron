// EasyMode — "modo fácil" (Pat, 14 dic, tras el Playtest de Poki: muchos jugadores son niños que no logran arrastrar).
//
// Con el modo fácil, TOCAR una gema la une sola con su igual más cercana (salta hasta ella con todo el festejo).
// Arrastrar sigue funcionando igual. El juego lo OFRECE (tarjeta EasyOffer) cuando nota que el jugador no fusiona:
//   · en la 1.ª fusión obligatoria: tras varios arrastres fallidos o mucho tiempo sin lograrla;
//   · después: cuando el juego hizo 2 fusiones de ejemplo seguidas sin que el jugador fusione entre medio.
// Se pregunta una sola vez; luego se prende/apaga en el engranaje de ajustes.

import { store } from "./Store";

const ON_KEY = "diggertron.easy";
const ASKED_KEY = "diggertron.easyAsked";

export const easy = {
	get on() { return store.get(ON_KEY) === "1"; },
	set(v: boolean) { store.set(ON_KEY, v ? "1" : "0"); },
	toggle() { this.set(!this.on); },
	/** Ya se le ofreció (aceptara o no): no se vuelve a preguntar. */
	get asked() { return store.get(ASKED_KEY) === "1"; },
	markAsked() { store.set(ASKED_KEY, "1"); },
};
