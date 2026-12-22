// LazyArt — carga diferida del arte de enemigos y guardianes (Poki pide una carga inicial chica).
//
// · static/assets/lazy-asset-pack.json tiene una sección por paisaje ("theme0" … "theme12", ver themeOf) con los
//   enemigos y el guardián de ese paisaje, y "extra" con lo que no hace falta al empezar.
// · Al arrancar, Preload carga solo el paisaje del mundo donde quedó la partida (el 1 si es nueva).
//   Después, la escena ArtLoader (siempre activa, sin pantalla) baja el resto en segundo plano, en el orden
//   en que se juegan los mundos a partir del actual: primero el siguiente, luego "extra" y el resto.
// · Si un arte todavía no llegó, el juego sigue: sale el jefe de roca de siempre (rockBoss, en el pack principal),
//   el vistazo del mundo siguiente no dibuja a ese enemigo y el láser final usa el sonido sintetizado.
// · Mundo 17 (Corazón del planeta): usa enemigos de todos los paisajes, así que se cargan todos antes de jugarlo.
//
// AGREGAR ARTE NUEVO DE UN ENEMIGO O GUARDIÁN: ponerlo en lazy-asset-pack.json, en la sección "themeN" de su paisaje
// (N = themeOf del mundo, ver abajo). Lo que haga falta desde el primer segundo va en asset-pack.json.

import Phaser from "phaser";
import lazyPackUrl from "../../static/assets/lazy-asset-pack.json";
import { FINAL_SLOT, worldSlot, ERA_WORLDS } from "./Eras";

/** Paisaje de enemigos de un mundo (igual que DigTest.themeIdx): 0–11 por mundo, 12 Corazón; los pasteles usan los caramelos. */
export const themeOf = (world: number) => { const t = worldSlot(world); return t > FINAL_SLOT ? t - 5 : t; };
/** Paisaje propio del mundo (0–16; 13–16 pasteles): su arte va en "themeN" aunque todavía preste enemigos de caramelo. */
const slotOf = (world: number) => worldSlot(world);
const HEART_THEME = 12;
const ALL_THEMES = Array.from({ length: 17 }, (_, i) => i);
/** Secciones de un mundo: la de su paisaje y, en los pasteles, también la de los caramelos que presta. */
const themesOf = (world: number) => { const s = slotOf(world), t = themeOf(world); return s === t ? [t] : [s, t]; };

const loaded = new Set<string>();      // secciones ya cargadas
const pending = new Set<string>();     // secciones pedidas (en cola o bajando)

const section = (theme: number | "extra") => theme === "extra" ? "extra" : "theme" + theme;

/** Secciones que tienen que estar antes de jugar este mundo. */
export function sectionsFor(world: number): string[] {
	const t = themeOf(world);
	return (t === HEART_THEME ? ALL_THEMES : themesOf(world)).map(section);
}

/** Orden de descarga en segundo plano: los mundos que siguen al actual, en el orden en que se juegan. */
function backgroundOrder(world: number): string[] {
	const out: string[] = [];
	const add = (s: string) => { if (!out.includes(s)) out.push(s); };
	themesOf(world + 1).forEach(t => add(section(t)));
	add("extra");
	for (let k = 2; k <= ERA_WORLDS; k++) themesOf(world + k).forEach(t => add(section(t)));
	for (const t of ALL_THEMES) add(section(t));
	return out;
}

/** Pone en el loader de la escena las secciones que faltan (Preload: las del mundo con el que se arranca). */
export function queueSections(load: Phaser.Loader.LoaderPlugin, sections: string[]) {
	for (const s of sections) {
		if (loaded.has(s) || pending.has(s)) continue;
		pending.add(s);
		load.pack("lazy-" + s, lazyPackUrl, s);
	}
}

/** Marca como cargadas las secciones que la escena acaba de bajar (al terminar su loader). */
export function markLoaded(sections: string[]) {
	for (const s of sections) { if (pending.delete(s)) loaded.add(s); }
}

export const isLoaded = (s: string) => loaded.has(s);

let currentWorld = 1;
/** DigTest avisa en qué mundo está: el loader en segundo plano prioriza ese mundo y el siguiente. */
export function setCurrentWorld(world: number) { currentWorld = Math.max(1, world); }

/**
 * Escena invisible que baja el arte restante, una sección por vez, sin frenar el juego.
 * Se lanza desde Preload con { world } (el mundo con el que arranca la partida).
 */
export class ArtLoader extends Phaser.Scene {
	private busy = false;

	constructor() { super("ArtLoader"); }

	create(data: { world?: number }) {
		setCurrentWorld(data?.world ?? 1);
		this.next();
	}

	private next() {
		if (this.busy) return;
		const order = [...sectionsFor(currentWorld), ...backgroundOrder(currentWorld)];
		const s = order.find(x => !loaded.has(x) && !pending.has(x));
		if (!s) return;
		this.busy = true;
		queueSections(this.load, [s]);
		const done = () => {
			this.load.off(Phaser.Loader.Events.COMPLETE, done);
			markLoaded([s]);
			this.busy = false;
			// un respiro entre secciones para no competir con el juego
			this.time.delayedCall(150, () => this.next());
		};
		this.load.on(Phaser.Loader.Events.COMPLETE, done);
		this.load.start();
	}
}
