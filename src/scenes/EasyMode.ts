// EasyMode — "modo fácil" (Pat, 14 dic, tras el Playtest de Poki: muchos jugadores son niños que no logran arrastrar).
//
// Con el modo fácil, TOCAR una gema la une sola con su igual más cercana (salta hasta ella con todo el festejo).
// Arrastrar sigue funcionando igual. El juego lo OFRECE (tarjeta EasyOffer) cuando nota que el jugador no fusiona:
//   · en la 1.ª fusión obligatoria: tras varios arrastres fallidos o mucho tiempo sin lograrla;
//   · después: cuando el juego hizo 2 fusiones de ejemplo seguidas sin que el jugador fusione entre medio.
// Se pregunta una sola vez; luego se prende/apaga en el engranaje de ajustes.

import { store } from "./Store";

/** PRUEBA (Pat, 14 dic): el modo fácil viene PRENDIDO para quien nunca lo tocó (no se muestra la oferta).
 *  Para volver a "apagado + oferta cuando no fusiona", poner false. Quien lo cambió en ajustes conserva su elección. */
export const EASY_DEFAULT = true;

const ON_KEY = "diggertron.easy";
const ASKED_KEY = "diggertron.easyAsked";

export const easy = {
	get on() { const v = store.get(ON_KEY); return v === null ? EASY_DEFAULT : v === "1"; },
	/** true si el valor viene del defecto (el jugador nunca lo cambió ni respondió la oferta). */
	get isDefault() { return store.get(ON_KEY) === null; },
	set(v: boolean) { store.set(ON_KEY, v ? "1" : "0"); },
	toggle() { this.set(!this.on); },
	/** Ya se le ofreció (aceptara o no): no se vuelve a preguntar. */
	get asked() { return store.get(ASKED_KEY) === "1"; },
	markAsked() { store.set(ASKED_KEY, "1"); },
};
