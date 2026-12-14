// Store — dónde se guardan los datos del jugador (un único punto para cambiar de almacenamiento).
//
// Hoy todo va a localStorage. Para usar otro sistema (p. ej. el guardado en la nube de Poki)
// basta con llamar a setStoreBackend() antes de arrancar el juego con un objeto que cumpla
// StoreBackend. Upgrades (monedas y tienda), Tutorial, Sfx (silencio) y Progress (partida)
// leen y escriben solo a través de `store`.

export interface StoreBackend {
	get(key: string): string | null;
	set(key: string, value: string): void;
	remove(key: string): void;
}

const memory = new Map<string, string>();

/** localStorage, con un respaldo en memoria si no existe o falla (modo privado, cuota llena…). */
const localBackend: StoreBackend = {
	get(key) {
		try { return localStorage.getItem(key); } catch { return memory.get(key) ?? null; }
	},
	set(key, value) {
		memory.set(key, value);
		try { localStorage.setItem(key, value); } catch { /* se queda en memoria */ }
	},
	remove(key) {
		memory.delete(key);
		try { localStorage.removeItem(key); } catch { /* */ }
	},
};

// Esta rama (simpleversion) guarda con su propio prefijo para no pisar la partida de main
// (las dos versiones comparten el mismo dominio y por tanto el mismo localStorage).
const KEY_PREFIX = "simpleversion:";

let backend: StoreBackend = localBackend;

export function setStoreBackend(b: StoreBackend) { backend = b; }

export const store = {
	get: (key: string) => backend.get(KEY_PREFIX + key),
	set: (key: string, value: string) => backend.set(KEY_PREFIX + key, value),
	remove: (key: string) => backend.remove(KEY_PREFIX + key),
	/** Lee JSON; null si no hay nada o está corrupto. */
	getJson<T = unknown>(key: string): T | null {
		const raw = backend.get(KEY_PREFIX + key);
		if (!raw) return null;
		try { return JSON.parse(raw) as T; } catch { return null; }
	},
	setJson: (key: string, value: unknown) => backend.set(KEY_PREFIX + key, JSON.stringify(value)),
};
