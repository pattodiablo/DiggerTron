// Progress — la partida en curso, para retomar donde quedó al cerrar o recargar.
//
// Qué se guarda (clave PROGRESS_KEY, con versión; un guardado corrupto o de otra versión se ignora):
//   · "dig":    excavando. Mundo, profundidad exacta, tablero (gemas y carga), núcleo, candados abiertos,
//               colección de gemas, modificadores en sus casilleros, guardián (fila si ya se invocó)
//               y la roca que se estaba moliendo (fila + vida que le quedaba).
//   · "garage": entre mundos (tras el guardián): lo que pasa al mundo siguiente (WorldCarry).
// Monedas y compras de la tienda (Upgrades), tutorial y silencio ya se guardan aparte.
// No se guardan cosas de segundos: calor, boost, broca diamante activa, bichos del tablero.
//
// Cuándo se guarda: cada SAVE_EVERY ms jugando, al cambiar de mundo, al entrar al taller
// y al ocultar/cerrar la pestaña (visibilitychange / pagehide). Todo pasa por Store.ts.
// Dev: window.__progress.reset() borra la partida (no las monedas ni la tienda).

import { store } from "./Store";

const PROGRESS_KEY = "diggertron.progress.v1";
const VERSION = 1;
export const SAVE_EVERY = 3000;

export interface SavedToken { color: number; charge: number; }
export interface SavedMod { kind: string; tier: number; }

export interface DigSnapshot {
	world: number;
	depthPx: number;
	tokens: (SavedToken | null)[];      // tablero + núcleo (último)
	slotOpen: boolean[];
	unlocked: boolean[];
	unlockRow: number[];
	mods: (SavedMod | null)[];
	finalRow: number;                   // -1 = guardián aún no invocado
	rock: { row: number; hpFrac: number } | null;   // roca que se estaba moliendo
	tapsDone: number;
	laser: number;                      // carga del mega láser 0..1 (-1 = aún no apareció en este mundo)
	cannon?: boolean;                   // ya tiene los cañones; falta antes del 23 dic
	motor?: number;                     // nivel del motor (tamaño de la broca); falta en partidas de antes del 22 dic
	bit?: number;                       // vida de la broca 0..1 (falta en guardados viejos = nueva)
	lockBank?: number;                  // monedas que traía al empezar el mundo (precio de los candados); falta antes del 22 dic
}

export interface CarrySnapshot {
	world: number; coins: number; unlocked: boolean[];
	board: SavedToken[]; core: SavedToken | null; newEra?: boolean; motor?: number;
	finals?: number;                    // gemas finales por contar en la vitrina del mundo recién superado (falta = ya contadas)
}

export type Snapshot =
	| { stage: "dig"; dig: DigSnapshot }
	| { stage: "garage"; carry: CarrySnapshot };

/** Límites del juego para validar lo leído (los define DigTest). */
export interface Limits { gemTypes: number; slots: number; modSlots: number; modKinds: string[]; tiers: number; }

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function token(v: unknown, L: Limits): SavedToken | null {
	const t = v as SavedToken;
	if (!t || !isNum(t.color) || !isNum(t.charge)) return null;
	return { color: clamp(Math.floor(t.color), 0, L.gemTypes - 1), charge: clamp(t.charge, 0, 1) };
}

function bools(v: unknown, n: number): boolean[] {
	const a = Array.isArray(v) ? v : [];
	return Array.from({ length: n }, (_, i) => a[i] === true);
}

function sanitizeDig(d: any, L: Limits): DigSnapshot | null {
	if (!d || !isNum(d.world) || d.world < 1 || !isNum(d.depthPx) || d.depthPx < 0) return null;
	const toks = Array.isArray(d.tokens) ? d.tokens : [];
	const mods = Array.isArray(d.mods) ? d.mods : [];
	const rows = Array.isArray(d.unlockRow) ? d.unlockRow : [];
	const rock = d.rock && isNum(d.rock.row) && isNum(d.rock.hpFrac) ? { row: Math.floor(d.rock.row), hpFrac: clamp(d.rock.hpFrac, 0.02, 1) } : null;
	return {
		world: Math.floor(d.world),
		depthPx: d.depthPx,
		tokens: Array.from({ length: L.slots + 1 }, (_, i) => token(toks[i], L)),
		slotOpen: bools(d.slotOpen, L.slots),
		unlocked: bools(d.unlocked, L.gemTypes),
		unlockRow: Array.from({ length: L.gemTypes }, (_, i) => isNum(rows[i]) ? rows[i] : -1000),
		mods: Array.from({ length: L.modSlots }, (_, i) => {
			const m = mods[i];
			return m && L.modKinds.includes(m.kind) && isNum(m.tier) ? { kind: m.kind, tier: clamp(Math.floor(m.tier), 0, L.tiers - 1) } : null;
		}),
		finalRow: isNum(d.finalRow) ? Math.floor(d.finalRow) : -1,
		rock,
		tapsDone: isNum(d.tapsDone) ? Math.max(0, Math.floor(d.tapsDone)) : 0,
		laser: isNum(d.laser) && d.laser >= 0 ? Math.min(1, d.laser) : -1,
		cannon: typeof d.cannon === "boolean" ? d.cannon : undefined,
		bit: isNum(d.bit) ? clamp(d.bit, 0, 1) : 1,
		motor: isNum(d.motor) ? clamp(d.motor, 0, L.gemTypes) : undefined,
		lockBank: isNum(d.lockBank) ? Math.max(0, d.lockBank) : undefined,
	};
}

function sanitizeCarry(c: any, L: Limits): CarrySnapshot | null {
	if (!c || !isNum(c.world) || c.world < 1) return null;
	const board = (Array.isArray(c.board) ? c.board : []).map((t: unknown) => token(t, L)).filter((t: SavedToken | null): t is SavedToken => !!t);
	return {
		world: Math.floor(c.world), coins: isNum(c.coins) ? Math.max(0, c.coins) : 0,
		unlocked: bools(c.unlocked, L.gemTypes), board, core: token(c.core, L), newEra: c.newEra === true, motor: isNum(c.motor) ? clamp(c.motor, 0, L.gemTypes) : undefined,
		finals: isNum(c.finals) ? clamp(Math.floor(c.finals), 0, L.slots) : undefined,
	};
}

let pending: (() => Snapshot | null) | null = null;   // quién sabe sacar la foto ahora mismo (la escena activa)

export const progress = {
	/** Partida guardada, ya validada; null si no hay o no sirve. */
	load(L: Limits): Snapshot | null {
		const s = store.getJson<any>(PROGRESS_KEY);
		if (!s || s.v !== VERSION) return null;
		if (s.stage === "dig") { const dig = sanitizeDig(s.dig, L); return dig ? { stage: "dig", dig } : null; }
		if (s.stage === "garage") { const carry = sanitizeCarry(s.carry, L); return carry ? { stage: "garage", carry } : null; }
		return null;
	},
	save(s: Snapshot) {
		try { store.setJson(PROGRESS_KEY, { v: VERSION, savedAt: Date.now(), ...s }); } catch { /* sin almacenamiento: se juega igual */ }
	},
	/** La escena activa registra cómo sacar la foto; se usa al ocultar/cerrar la pestaña. */
	setSource(fn: (() => Snapshot | null) | null) { pending = fn; },
	flush() { const s = pending?.(); if (s) progress.save(s); },
	reset() { store.remove(PROGRESS_KEY); },
};

if (typeof window !== "undefined") {
	window.addEventListener("pagehide", () => progress.flush());
	document.addEventListener("visibilitychange", () => { if (document.hidden) progress.flush(); });
	if (process.env.NODE_ENV === "development") (window as any).__progress = progress;
}
