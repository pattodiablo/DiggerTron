// Tutorial — qué pasos de la "manito" ya aprendió el jugador (guardado con Store.ts).
//
// Pasos al inicio, en orden: "power" (subir la palanca) → "merge" (fusionar dos gemas iguales).
// "rock" se aprende al tocar rocas (ya existía la mano de la roca; aquí solo se recuerda).
// Avisos de una sola vez, cuando aparecen por primera vez: "mod", "bug", "crush", "laser" (Diamante → mega láser),
// "repair" (taller: tocar el taladro para reparar el casco), "upgrade" (taller: comprar la 1.ª mejora), "lock" (compró su primer candado: la manito deja de insistir).
// El núcleo se carga solo (autoCore), así que no hay paso de "gema al núcleo".
// Dev: tut.reset() desde la consola (window.__tut) vuelve a mostrar todo.

import { store } from "./Store";
import { poki } from "./Poki";

const KEY = "diggertron.tutorial.v1";

export type TutStep = "power" | "merge" | "rock" | "mod" | "bug" | "crush" | "laser" | "repair" | "lock" | "bossGem" | "upgrade" | "force";

let done = new Set<TutStep>(load());

function load(): TutStep[] {
	try {
		const raw = store.get(KEY);
		const arr = raw ? JSON.parse(raw) : [];
		return Array.isArray(arr) ? arr.filter((s): s is TutStep => typeof s === "string") : [];
	} catch { return []; }
}

function write() {
	try { store.set(KEY, JSON.stringify([...done])); } catch { /* sin localStorage */ }
}

export const tut = {
	done: (s: TutStep) => done.has(s),
	mark(s: TutStep) {
		if (done.has(s)) return;
		done.add(s); write();
		// Poki: cada paso aprendido por 1.ª vez ("merge" = primera fusión). Las tarjetas (demo_*) se miden aparte.
		if (!String(s).startsWith("demo_")) poki.measure("tutorial", s, "complete");
	},
	reset() { done = new Set(); write(); },
};

if (process.env.NODE_ENV === "development") (window as any).__tut = tut;
