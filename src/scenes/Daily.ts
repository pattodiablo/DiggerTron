// Daily — premios por volver: cofre diario con racha de 7 días y monedas "mientras no estabas".
//
// · COFRE: uno por día (fecha local). Se abre en el taller ANTES de que caiga el taladro (Garage + DailyChest.ts).
//   Al arrancar el juego, si hay cofre o monedas de ausencia, Preload pasa primero por el taller.
// · RACHA de 7 premios que crecen (REWARDS). Si un día no se juega, la racha se PAUSA: al volver sigue donde quedó
//   (nunca vuelve a cero). Tras el día 7 empieza otro ciclo. El día 7 da una pintura EXCLUSIVA (PAINTS con exclusive)
//   que solo se consigue así; con todas ya ganadas da un montón grande de monedas.
// · Reloj: si la hora del equipo va hacia atrás respecto de la mayor ya vista (maxSeen, con 2 h de margen), no hay
//   cofre hasta que el reloj la alcance. Adelantar el reloj deja maxSeen en el futuro: al volver a la hora real
//   no hay cofre ni monedas de ausencia hasta llegar a esa hora.
// · AUSENCIA: desde OFFLINE_MIN de ausencia el taladro trae monedas, proporcionales al tiempo (tope OFFLINE_CAP),
//   ~la mitad de lo que se junta en un mundo con 8 h fuera.
// · Los regalos que se usan al excavar (gemas, gema de broca) quedan en gifts hasta que DigTest los entrega.
// · Jugador nuevo (sin nada guardado): no hay cofre el primer día, empieza al día siguiente.

import { store } from "./Store";
import { adReward, round2 } from "./Upgrades";
import { econPow } from "./Eras";

const KEY = "diggertron.daily.v1";
const H = 3600 * 1000;
const CLOCK_SLACK = 2 * H;        // margen para cambios de horario / zona
export const OFFLINE_MIN = 1 * H;
export const OFFLINE_CAP = 8 * H;

export type RewardKind = "coins" | "bitGem" | "gem" | "bigCoins" | "hull" | "rareGem" | "paint";
/** Los 7 días de la racha, en orden. */
export const REWARDS: RewardKind[] = ["coins", "bitGem", "gem", "bigCoins", "hull", "rareGem", "paint"];
export const STREAK = REWARDS.length;

export type GiftKind = "gem" | "rareGem" | "bitGem";

interface DailyData {
	lastDay: number | null;   // día local del último cofre abierto (null = jugador de antes de esta función: cofre ya)
	streak: number;           // cofres abiertos en total (posición en la racha = streak % 7)
	lastSeen: number;         // última vez que se vio el juego abierto (ms)
	maxSeen: number;          // mayor hora vista (contra cambios de reloj)
	gifts: GiftKind[];        // regalos para entregar al excavar
}

/** Día local (fecha del jugador) como número de días. */
export const dayOf = (ms: number) => { const d = new Date(ms); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };

let data: DailyData | null = null;

function read(): DailyData | null {
	const s = store.getJson<Partial<DailyData>>(KEY);
	if (!s || typeof s !== "object") return null;
	const num = (v: unknown, d: number) => typeof v === "number" && Number.isFinite(v) ? v : d;
	return {
		lastDay: typeof s.lastDay === "number" ? Math.floor(s.lastDay) : null,
		streak: Math.max(0, Math.floor(num(s.streak, 0))),
		lastSeen: num(s.lastSeen, Date.now()),
		maxSeen: num(s.maxSeen, Date.now()),
		gifts: Array.isArray(s.gifts) ? s.gifts.filter((g): g is GiftKind => g === "gem" || g === "rareGem" || g === "bitGem").slice(0, 12) : [],
	};
}

function write() { if (data) try { store.setJson(KEY, data); } catch { /* */ } }

/** Ingreso aproximado de un mundo (ver la economía en Upgrades.ts): sigue a econPow, como las monedas de las rocas.
 *  (Antes subía ×1,6 por mundo entero: en el mundo 17 la ausencia daba ~3 veces lo que se junta en un mundo.) */
const worldIncome = (world: number) => 900 * Math.pow(1.6, econPow(world));

export const daily = {
	/**
	 * Al arrancar (una vez): crea el registro si falta y calcula las monedas de ausencia.
	 * newPlayer: no hay nada guardado (primer arranque) → sin cofre hoy.
	 */
	start(world: number, newPlayer: boolean): { offline: number } {
		const now = Date.now();
		data = read();
		let offline = 0;
		if (!data) {
			data = { lastDay: newPlayer ? dayOf(now) : null, streak: 0, lastSeen: now, maxSeen: now, gifts: [] };
		} else {
			const away = now - data.lastSeen;
			if (away >= OFFLINE_MIN && now >= data.maxSeen - CLOCK_SLACK)
				offline = round2(worldIncome(world) * 0.5 * Math.min(away, OFFLINE_CAP) / OFFLINE_CAP);
			data.lastSeen = now; data.maxSeen = Math.max(data.maxSeen, now);
		}
		write();
		return { offline };
	},

	/** Llamar seguido mientras se juega (y al ocultar la pestaña): la ausencia se cuenta desde aquí. */
	touch() {
		if (!data) return;
		const now = Date.now();
		data.lastSeen = now; data.maxSeen = Math.max(data.maxSeen, now);
		write();
	},

	/** ¿Hay cofre para abrir hoy? */
	available(): boolean {
		if (!data) return false;
		const now = Date.now();
		if (now < data.maxSeen - CLOCK_SLACK) return false;   // reloj atrasado
		return data.lastDay === null || dayOf(now) > data.lastDay;
	},

	/** Posición de hoy en la racha (0..6) y cuántas racha completas lleva. */
	pos: () => (data?.streak ?? 0) % STREAK,
	cycle: () => Math.floor((data?.streak ?? 0) / STREAK),
	today: (): RewardKind => REWARDS[(data?.streak ?? 0) % STREAK],

	/** Monedas de un premio de monedas, según el mundo (sube como el anuncio de la tienda). */
	coins(kind: "coins" | "bigCoins" | "paintFallback", world: number) {
		const base = adReward(Math.max(2, world));
		return round2(base * (kind === "coins" ? 1 : kind === "bigCoins" ? 2.5 : 5));
	},

	/** Abre el cofre de hoy: avanza la racha. */
	claim() {
		if (!data) return;
		const now = Date.now();
		data.lastDay = dayOf(now); data.streak++;
		data.lastSeen = now; data.maxSeen = Math.max(data.maxSeen, now);
		write();
	},

	addGift(g: GiftKind, n = 1) { if (!data) data = read(); if (!data) return; for (let i = 0; i < n; i++) data.gifts.push(g); write(); },
	gifts: (): GiftKind[] => (data ?? read())?.gifts ?? [],
	/** Quita un regalo ya entregado. */
	takeGift(g: GiftKind) {
		if (!data) data = read();
		if (!data) return;
		const i = data.gifts.indexOf(g);
		if (i >= 0) { data.gifts.splice(i, 1); write(); }
	},

	reset() { data = { lastDay: dayOf(Date.now()), streak: 0, lastSeen: Date.now(), maxSeen: Date.now(), gifts: [] }; write(); },

	/** Dev: deja el cofre listo de nuevo (y opcionalmente salta a un día de la racha). */
	devReady(pos?: number) {
		if (!data) data = read() ?? { lastDay: null, streak: 0, lastSeen: Date.now(), maxSeen: Date.now(), gifts: [] };
		data.lastDay = null;
		if (pos !== undefined) data.streak = this.cycle() * STREAK + (pos % STREAK);
		write();
	},
	/** Dev: simula una ausencia de h horas. */
	devAway(h: number) { if (!data) return; data.lastSeen = Date.now() - h * H; write(); },
};

if (typeof window !== "undefined") {
	window.addEventListener("pagehide", () => daily.touch());
	document.addEventListener("visibilitychange", () => { if (document.hidden) daily.touch(); });
}
