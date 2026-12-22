import Phaser from "phaser";
// Rendimiento (dic 2026, Fit Test de Poki con FPS mediano 27): en Phaser 4 un Graphics se vuelve a
// triangular ENTERO en cada cuadro (rectángulos redondeados, arcos, earcut…), aunque no haya cambiado.
// Los paneles, marcos, placas y botones del HUD son miles de comandos fijos que se recalculaban 60 veces
// por segundo y eran la mayor parte del trabajo de dibujo en JS.
//
// Este módulo "hornea" solo y sin tocar el resto del código: si un Graphics no cambió durante unos
// cuadros (sin clear() ni comandos nuevos), se dibuja una vez en una textura y desde ahí se pinta como
// una imagen (un solo rectángulo). En cuanto el código lo vuelve a dibujar, vuelve a la forma normal y
// se hornea de nuevo cuando se quede quieto. Los que cambian todos los cuadros (barras, energía…) siguen
// igual que antes. Se ve idéntico porque la textura se dibuja con el mismo renderizador WebGL.
//
// Se activa con installGfxCache() antes de crear el Phaser.Game. ?gfxcache=0 lo apaga (para comparar).
// Un Graphics con píxeles alineados (pixel art en rectángulos) puede pedir textura sin supermuestreo: g.__gcSS = 1.

const C = {
	ARC: 0, BEGIN_PATH: 1, CLOSE_PATH: 2, FILL_RECT: 3, LINE_TO: 4, MOVE_TO: 5, LINE_STYLE: 6, FILL_STYLE: 7,
	FILL_PATH: 8, STROKE_PATH: 9, FILL_TRIANGLE: 10, STROKE_TRIANGLE: 11, SAVE: 14, RESTORE: 15, TRANSLATE: 16,
	SCALE: 17, ROTATE: 18, GRADIENT_FILL_STYLE: 21, GRADIENT_LINE_STYLE: 22,
};

const SS = 2;                  // supermuestreo de la textura (bordes suaves)
const STABLE_FRAMES = 3;        // cuadros sin cambios antes de hornear
const MAX_AREA = 900 * 700;     // (sin contar el supermuestreo)   // no hornear cosas enormes (memoria de video)
const MAX_SIDE = 2400;
const MIN_CMDS = 24;            // un Graphics chiquito no vale una textura
const MAX_COMPARE = 20000;      // más comandos que esto: no se compara contenido (solo versión)
const HOT_BAKES = 4;            // si se re-hornea tanto en HOT_WINDOW ms, es de los que cambian seguido:
const HOT_WINDOW = 3000;        // se deja normal un rato
const HOT_PAUSE = 6000;
const HOT_STABLE = 30;          // …salvo que ya lleve este número de cuadros quieto

interface Cache {
	ver: number;           // versión que vio el último cuadro (clears + largo del buffer)
	cid: number;           // contenido: sube solo si los comandos cambiaron de verdad
	last?: any[];          // copia de los comandos del contenido actual (un clear()+mismo dibujo no cuenta como cambio)
	stable: number;        // cuadros seguidos sin cambios
	key?: string;          // textura horneada (válida para bakedVer = cid)
	bakedVer: number;
	proxy?: Phaser.GameObjects.Image;
	bakes: number[];       // momentos de los últimos horneados
	hotUntil: number;
	fail: number;          // versión que no se pudo hornear (no reintentar)
	ss: number;            // supermuestreo de la textura actual
}

let uid = 0;
let bakedArea = 0;
let baking = false;
const pending = new Set<Phaser.GameObjects.Graphics>();
const cachedSet = new Set<any>();   // Graphics con textura horneada (para soltarlas si se pierde el contexto WebGL)

/** Rectángulo (en coordenadas locales) que cubren los comandos, o null si no se puede saber. */
function localBounds(cmds: any[]): { x: number; y: number; w: number; h: number } | null {
	let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
	let tx = 0, ty = 0, line = 0;
	const stack: number[] = [];
	const add = (x: number, y: number, r: number) => {
		x += tx; y += ty;
		if (x - r < minX) minX = x - r;
		if (y - r < minY) minY = y - r;
		if (x + r > maxX) maxX = x + r;
		if (y + r > maxY) maxY = y + r;
	};
	for (let i = 0; i < cmds.length;) {
		switch (cmds[i]) {
			case C.ARC: add(cmds[i + 1], cmds[i + 2], cmds[i + 3] + line / 2); i += 8; break;
			case C.BEGIN_PATH: case C.CLOSE_PATH: case C.FILL_PATH: case C.STROKE_PATH: i += 1; break;
			case C.FILL_RECT: add(cmds[i + 1], cmds[i + 2], 0); add(cmds[i + 1] + cmds[i + 3], cmds[i + 2] + cmds[i + 4], 0); i += 5; break;
			case C.LINE_TO: case C.MOVE_TO: add(cmds[i + 1], cmds[i + 2], line / 2); i += 3; break;
			case C.LINE_STYLE: line = Math.max(line, cmds[i + 1]); i += 4; break;
			case C.FILL_STYLE: i += 3; break;
			case C.FILL_TRIANGLE: case C.STROKE_TRIANGLE:
				add(cmds[i + 1], cmds[i + 2], line / 2); add(cmds[i + 3], cmds[i + 4], line / 2); add(cmds[i + 5], cmds[i + 6], line / 2);
				i += 7; break;
			case C.SAVE: stack.push(tx, ty); i += 1; break;
			case C.RESTORE: ty = stack.pop() ?? 0; tx = stack.pop() ?? 0; i += 1; break;
			case C.TRANSLATE: tx += cmds[i + 1]; ty += cmds[i + 2]; i += 3; break;
			case C.GRADIENT_FILL_STYLE: i += 9; break;
			case C.GRADIENT_LINE_STYLE: line = Math.max(line, cmds[i + 1]); i += 7; break;
			default: return null;   // SCALE, ROTATE o algo desconocido: no se hornea
		}
	}
	if (!isFinite(minX)) return null;
	const pad = 3;
	const x = Math.floor(minX) - pad, y = Math.floor(minY) - pad;
	return { x, y, w: Math.ceil(maxX) + pad - x, h: Math.ceil(maxY) + pad - y };
}

function sameCmds(a: any[], b?: any[]): boolean {
	if (!b || a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
	return true;
}

function cacheOf(g: any): Cache {
	return g.__gc || (g.__gc = { ver: -1, cid: 0, stable: 0, bakedVer: -1, bakes: [], hotUntil: 0, fail: -1, ss: SS });
}

function version(g: any): number {
	return (g.__gcClears || 0) * 1048576 + g.commandBuffer.length;
}

function dropTexture(g: any, c: Cache) {
	if (c.key) {
		const tm = g.scene?.sys?.textures;
		c.proxy?.destroy(); c.proxy = undefined;
		if (tm && tm.exists(c.key)) { const t = tm.get(c.key); bakedArea -= t.source[0].width * t.source[0].height; tm.remove(c.key); }
		c.key = undefined;
	}
	c.bakedVer = -1;
}

function bake(g: any) {
	const c = cacheOf(g);
	// si se volvió a dibujar algo distinto después del render, se espera a que se quede quieto otra vez
	if (!g.scene || !g.scene.sys || version(g) !== c.ver) return;
	const ver = c.cid;
	if (c.bakedVer === ver) return;
	const b = localBounds(g.commandBuffer);
	if (!b || b.w <= 0 || b.h <= 0 || b.w * b.h > MAX_AREA || b.w > MAX_SIDE || b.h > MAX_SIDE) { c.fail = ver; return; }
	const now = performance.now();
	c.bakes = c.bakes.filter(t => now - t < HOT_WINDOW);
	if (c.bakes.length >= HOT_BAKES && c.stable < HOT_STABLE) { c.hotUntil = now + HOT_PAUSE; c.bakes.length = 0; dropTexture(g, c); return; }
	c.bakes.push(now);
	dropTexture(g, c);
	const sys = g.scene.sys;
	const key = `__gfx${++uid}`;
	// Se dibuja al doble de tamaño y se muestra a la mitad: así los bordes curvos quedan suavizados
	// igual que en vivo (el lienzo tiene antialias; una textura sola no).
	const ss: number = g.__gcSS || SS;
	const dt = sys.textures.addDynamicTexture(key, b.w * ss, b.h * ss);
	if (!dt) { c.fail = ver; return; }
	if (ss === 1) dt.setFilter(Phaser.Textures.FilterMode.NEAREST);   // 1:1 con el lienzo: nítido
	baking = true;
	try {
		dt.capture(g, { x: -b.x * ss, y: -b.y * ss, rotation: 0, scaleX: ss, scaleY: ss, alpha: 1 });
		dt.render();
	} finally { baking = false; }
	const proxy = new Phaser.GameObjects.Image(g.scene, 0, 0, key);
	proxy.setOrigin(0, 0).setDisplayOrigin(-b.x * ss, -b.y * ss);
	c.key = key; c.proxy = proxy; c.bakedVer = ver; c.ss = ss;
	cachedSet.add(g);
	bakedArea += b.w * b.h * ss * ss;
}

export function installGfxCache() {
	if (typeof location !== "undefined" && /[?&]gfxcache=0/.test(location.search)) return;
	const proto: any = Phaser.GameObjects.Graphics.prototype;
	const liveRender = proto.renderWebGL;
	if (!liveRender || liveRender.__gfxCache) return;
	const clear = proto.clear;
	proto.clear = function (this: any) {
		this.__gcClears = (this.__gcClears || 0) + 1;
		return clear.apply(this, arguments);
	};
	const destroy = proto.preDestroy;
	proto.preDestroy = function (this: any) {
		if (this.__gc) dropTexture(this, this.__gc);
		pending.delete(this);
		cachedSet.delete(this);
		return destroy?.apply(this, arguments);
	};

	const cached = function (this: any, renderer: any, src: any, drawingContext: any, parentMatrix: any) {
		if (baking || (globalThis as any).__gfxOff || src.blendMode !== 0 || src.alpha !== 1 || src.filters || src.mask || src.lighting || src.commandBuffer.length < MIN_CMDS) {
			return liveRender.apply(this, arguments);
		}
		const c = cacheOf(src);
		const v = version(src);
		if (v !== c.ver) {
			c.ver = v;
			const cmds = src.commandBuffer;
			if (sameCmds(cmds, c.last)) c.stable++;   // borrado y redibujado igual: no cambió nada
			else { c.cid++; c.stable = 0; c.last = cmds.length <= MAX_COMPARE ? cmds.slice() : undefined; }
		} else c.stable++;
		const ver = c.cid;
		if (c.key && c.bakedVer === ver && c.proxy) {
			const p = c.proxy;
			p.x = src.x; p.y = src.y; p.rotation = src.rotation; p.scaleX = src.scaleX / c.ss; p.scaleY = src.scaleY / c.ss;
			p.scrollFactorX = src.scrollFactorX; p.scrollFactorY = src.scrollFactorY;
			drawingContext.camera.addToRenderList(src);
			const n: any = (p as any).customRenderNodes, d: any = (p as any).defaultRenderNodes;
			(n.Submitter || d.Submitter).run(drawingContext, p, parentMatrix, 0, n.Texturer || d.Texturer, n.Transformer || d.Transformer);
			return;
		}
		if (c.stable >= STABLE_FRAMES && c.fail !== ver && (c.stable >= HOT_STABLE || performance.now() > c.hotUntil)) pending.add(src);
		return liveRender.apply(this, arguments);
	};
	(cached as any).__gfxCache = true;
	proto.renderWebGL = cached;
}

/** Suelta todas las texturas horneadas (p. ej. si el navegador perdió y recuperó el contexto WebGL):
 *  se vuelven a dibujar en vivo y se hornean de nuevo solas. */
export function resetGfxCache() {
	for (const g of cachedSet) if (g.__gc) { dropTexture(g, g.__gc); g.__gc.stable = 0; }
	cachedSet.clear();
	pending.clear();
}

/** Hornea lo que quedó quieto. Se llama después de dibujar cada cuadro (fuera del render). */
export function flushGfxCache() {
	if (!pending.size) return;
	const any = pending.values().next().value as any;
	if (any?.scene?.sys?.renderer?.gl?.isContextLost()) { pending.clear(); return; }   // sin contexto WebGL: se hornea al volver
	const list = [...pending];
	pending.clear();
	for (const g of list) if (g.active !== false && g.scene) bake(g);
}

/** Píxeles de textura horneados ahora (para depurar memoria): window.__gfxArea() */
(globalThis as any).__gfxArea = () => bakedArea;

// ---------- Textos ----------
// En Phaser cada setColor()/setShadow…()/setLineSpacing() vuelve a dibujar el texto en su lienzo y lo sube
// a la GPU, aunque el valor sea el mismo. El HUD llama setColor en cada cuadro (velocímetro, Lv. de los
// casilleros, precios de candados): ~12 textos re-dibujados y subidos 60 veces por segundo. Con esto solo
// se re-dibujan cuando el valor cambia de verdad.
export function installTextGuards() {
	const TS: any = (Phaser.GameObjects as any).TextStyle?.prototype;
	const TX: any = Phaser.GameObjects.Text.prototype;
	if (!TS || TS.__perfGuard) return;
	TS.__perfGuard = true;
	const guard = (name: string, same: (st: any, a: any[]) => boolean) => {
		const orig = TS[name];
		if (!orig) return;
		TS[name] = function (this: any, ...a: any[]) { return same(this, a) ? this.parent : orig.apply(this, a); };
	};
	guard("setColor", (st, a) => st.color === a[0]);
	guard("setShadowColor", (st, a) => st.shadowColor === (a[0] === undefined ? "#000" : a[0]));
	guard("setShadowBlur", (st, a) => st.shadowBlur === (a[0] === undefined ? 0 : a[0]));
	guard("setShadowOffset", (st, a) => { const x = a[0] ?? 0, y = a[1] ?? x; return st.shadowOffsetX === x && st.shadowOffsetY === y; });
	guard("setShadow", (st, a) => st.shadowOffsetX === (a[0] ?? 0) && st.shadowOffsetY === (a[1] ?? 0) && st.shadowColor === (a[2] ?? "#000")
		&& st.shadowBlur === (a[3] ?? 0) && st.shadowStroke === (a[4] ?? false) && st.shadowFill === (a[5] ?? true));
	const ls = TX.setLineSpacing;
	if (ls) TX.setLineSpacing = function (this: any, v: number) { return this.lineSpacing === v ? this : ls.call(this, v); };
}
