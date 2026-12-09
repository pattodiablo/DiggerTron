// Tutorial — qué pasos de la "manito" ya aprendió el jugador (guardado en localStorage).
//
// Pasos al inicio, en orden: "power" (subir la palanca) → "merge" (fusionar dos gemas iguales).
// "rock" se aprende al tocar rocas (ya existía la mano de la roca; aquí solo se recuerda).
// Avisos de una sola vez, cuando aparecen por primera vez: "mod", "bug", "crush".
// El núcleo se carga solo (autoCore), así que no hay paso de "gema al núcleo".
// Dev: tut.reset() desde la consola (window.__tut) vuelve a mostrar todo.

const KEY = "diggertron.tutorial.v1";

export type TutStep = "power" | "merge" | "rock" | "mod" | "bug" | "crush";

let done = new Set<TutStep>(load());

function load(): TutStep[] {
	try {
		const raw = localStorage.getItem(KEY);
		const arr = raw ? JSON.parse(raw) : [];
		return Array.isArray(arr) ? arr.filter((s): s is TutStep => typeof s === "string") : [];
	} catch { return []; }
}

function write() {
	try { localStorage.setItem(KEY, JSON.stringify([...done])); } catch { /* sin localStorage */ }
}

export const tut = {
	done: (s: TutStep) => done.has(s),
	mark(s: TutStep) { if (done.has(s)) return; done.add(s); write(); },
	reset() { done = new Set(); write(); },
};

(window as any).__tut = tut;
