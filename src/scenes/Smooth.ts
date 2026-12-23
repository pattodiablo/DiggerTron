// Smooth — fluidez en teléfonos modestos (Pat, 23 dic: su Realme GT Master Edition "tose"; los más nuevos van perfecto).
//
// · Solo teléfonos (Android / iPhone). PC, tablets anchas y los teléfonos que aguantan el ritmo no cambian en nada.
// · No mira el modelo: mide los cuadros mientras se juega y actúa solo si el teléfono no llega, en este orden:
//     1. Pantalla de 120/144 Hz que no se llena: dibuja a 60 parejos (la mitad de trabajo y sin saltar entre 60 y 120).
//     2. Si aún no llega a 60: dibuja a 540 de ancho en vez de 720 (56 % de los píxeles) y se estira igual a pantalla completa.
//        Después compara: si no mejoró (lo que frena es el procesador, no los píxeles) vuelve a la nitidez de siempre.
// · Lo decidido se recuerda unos días, para no volver a empezar lento en cada partida.
//
// El juego sigue creyendo que el lienzo mide 720: cámaras, toques y textos no cambian. Solo se achica el lienzo real y se
// escalan el viewport y el recorte de WebGL cuando se dibuja a la pantalla (las texturas horneadas quedan igual).
//
// Para probar: ?fps=1 compara los modos en el teléfono y muestra los resultados; ?res=75 (50–100) fija la resolución.

import Phaser from "phaser";
import { store } from "./Store";
import { WIDE } from "./Screen";

const LOW_RES = 0.75;               // 720 → 540
const WARMUP_MS = 5000;             // desde que empieza la excavación: carga de arte y horneado de paneles
const WINDOW_MS = 4000;             // tramo de medición
const SETTLE_MS = 700;              // tras cambiar de modo no se cuenta
const HOLD_FAST = 0.8;              // una pantalla rápida "se llena" si llega al 80 % de sus cuadros
const HOLD_60 = 52;                 // cuadros/s bajo los que un teléfono necesita ayuda…
const LATE_60 = 0.15;               // …o si más de este porcentaje llega tarde (tirones)
const GAIN = 1.08;                  // mejora mínima para quedarse con la resolución baja
const GAP_MS = 250;                 // huecos así son pausas (otra pestaña, carga), no lentitud
const KEY = "diggertron.smooth.v1";
const KEEP_DAYS = 7;

const query = typeof location !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();

interface Measure { fps: number; late: number; cpu: number; }

/** Achica el lienzo real sin que el resto del juego se entere. */
class Resolution {
	scale = 1;
	private onScreen = true;             // se está dibujando a la pantalla (no a una textura)
	private view = [0, 0, 0, 0];
	private cut = [0, 0, 0, 0];
	private rawView: (x: number, y: number, w: number, h: number) => void;
	private rawCut: (x: number, y: number, w: number, h: number) => void;

	constructor(private game: Phaser.Game, private renderer: Phaser.Renderer.WebGL.WebGLRenderer) {
		const gl = renderer.gl;
		this.rawView = gl.viewport.bind(gl);
		this.rawCut = gl.scissor.bind(gl);
		const bind = gl.bindFramebuffer.bind(gl);
		gl.viewport = (x, y, w, h) => { this.view = [x, y, w, h]; this.send(this.rawView, this.view); };
		gl.scissor = (x, y, w, h) => { this.cut = [x, y, w, h]; this.send(this.rawCut, this.cut); };
		gl.bindFramebuffer = (target, fb) => {
			bind(target, fb);
			if (this.onScreen === !fb) return;
			this.onScreen = !fb;
			if (this.scale !== 1) this.resend();
		};
		this.view = [0, 0, renderer.width, renderer.height];
		this.cut = [0, 0, renderer.width, renderer.height];
		// Phaser devuelve el lienzo a su tamaño completo cuando cambia de medida
		game.scale.on(Phaser.Scale.Events.RESIZE, () => this.apply());
		renderer.on(Phaser.Renderer.Events.RESIZE, () => this.fullHeight());
	}

	set(scale: number) { this.scale = scale; this.apply(); }

	private apply() {
		const c = this.game.canvas, r = this.renderer;
		const w = Math.round(r.width * this.scale), h = Math.round(r.height * this.scale);
		if (c.width === w && c.height === h) return;
		c.width = w; c.height = h;
		this.fullHeight();
		this.resend();
	}

	/** Phaser da vuelta el recorte con este alto: siempre el lógico. */
	private fullHeight() { (this.renderer as any).drawingBufferHeight = this.renderer.height; }

	private resend() { this.send(this.rawView, this.view); this.send(this.rawCut, this.cut); }

	private send(to: (x: number, y: number, w: number, h: number) => void, b: number[]) {
		if (!this.onScreen || this.scale === 1) { to(b[0], b[1], b[2], b[3]); return; }
		const kx = this.game.canvas.width / this.renderer.width, ky = this.game.canvas.height / this.renderer.height;
		const x = Math.round(b[0] * kx), y = Math.round(b[1] * ky);
		to(x, y, Math.round((b[0] + b[2]) * kx) - x, Math.round((b[1] + b[3]) * ky) - y);
	}
}

/** Reloj de cuadros: mide los de la pantalla y, si se pide, deja pasar solo 60 por segundo. */
class Pace {
	cap = false;
	hz = 60;                              // ritmo de la pantalla (el más rápido visto)
	private last = 0; private ran = 0;
	private recent: number[] = [];
	private frames: number[] = [];
	private work = 0; private spent = 0; private from = 0;

	constructor(private game: Phaser.Game) {
		const loop: any = game.loop, step = loop.raf.callback as (t: number) => void;
		loop.raf.callback = (t: number) => {
			const d = t - this.last;
			this.last = t;
			if (d > 0 && d < GAP_MS) this.seeHz(d);
			if (this.cap && this.hz >= 110) {
				const every = Math.floor(this.hz / 60 + 0.1) * 1000 / this.hz;
				if (t - this.ran < every - 500 / this.hz) return;
			}
			const gap = t - this.ran, t0 = performance.now();
			this.ran = t;
			step(t);
			if (t < this.from) return;
			if (gap > 0 && gap < GAP_MS) { this.frames.push(gap); this.spent += gap; this.work += performance.now() - t0; }
		};
	}

	private seeHz(d: number) {
		this.recent.push(d);
		if (this.recent.length < 60) return;
		const fast = this.recent.sort((a, b) => a - b)[9];      // de 60 cuadros, el 10.º más corto
		this.recent = [];
		const hz = 1000 / fast;
		if (hz > this.hz * 1.1 && hz < 260) this.hz = Math.round(hz);
	}

	/** Empieza a medir de nuevo, tras un respiro. */
	restart(settle = SETTLE_MS) { this.frames = []; this.work = this.spent = 0; this.from = performance.now() + settle; }

	/** Lo medido si ya hay `ms` de juego, y vuelve a empezar; si no, null. */
	take(ms: number): Measure | null {
		if (this.spent < ms) return null;
		const n = this.frames.length, goal = 1000 / (this.cap ? 60 : Math.min(60, this.hz));
		const out = { fps: n * 1000 / this.spent, late: this.frames.filter(f => f > goal * 1.5).length / n, cpu: this.work / n };
		this.restart(0);
		return out;
	}
}

/**
 * Cómo se le manda el dibujo a la tarjeta gráfica (Pat, 23 dic: el Realme va a 28 FPS y bajar a 540 no ayuda; el juego usa
 * 12 ms de los 35 de cada cuadro, así que la espera está en la tarjeta y no son los píxeles).
 * · freshBuffers: Phaser reescribe ~20 veces por cuadro el mismo búfer de vértices de 1,8 MB mientras la tarjeta aún lo lee.
 *   Muchas GPU de teléfono copian el búfer ENTERO cada vez. Así se entrega uno nuevo, solo del tamaño que se usa.
 * · together: hasta 8 imágenes distintas por orden de dibujo (de ~150 órdenes a ~45). Phaser en móvil usa 1, y si se le
 *   piden más cambia de programa según cuántas haya en cada orden, que es peor: aquí el programa es siempre el mismo.
 */
class Feed {
	freshBuffers = false;
	private together = false;
	private nodes: any;
	private units: number;

	constructor(renderer: Phaser.Renderer.WebGL.WebGLRenderer) {
		this.nodes = renderer.renderNodes;
		this.units = this.nodes.maxParallelTextureUnits;
		const gl = renderer.gl, feed = this;
		const buffer: any = Phaser.Renderer.WebGL.Wrappers.WebGLBufferWrapper.prototype, update = buffer.update;
		buffer.update = function (this: any, bytes?: number, offset?: number) {
			this.bind();
			if (!feed.freshBuffers || !bytes || offset) {
				if (this.__cut) { this.__cut = false; gl.bufferData(this.bufferType, this.dataBuffer, this.bufferUsage); }   // vuelve a su tamaño
				return update.call(this, bytes, offset);
			}
			this.__cut = true;
			gl.bufferData(this.bufferType, this.viewU8.subarray(0, bytes), gl.STREAM_DRAW);
		};
		const quad: any = (Phaser.Renderer.WebGL.RenderNodes as any).BatchHandlerQuad.prototype, count = quad.finalizeTextureCount;
		quad.finalizeTextureCount = function (this: any, n: number) {
			return count.call(this, feed.together && this.renderOptions.multiTexturing ? this.maxTexturesPerBatch : n);
		};
	}

	set(freshBuffers: boolean, together: boolean) {
		this.freshBuffers = freshBuffers;
		if (this.together === together) return;
		this.together = together;
		this.nodes.setMaxParallelTextureUnits(together ? 8 : this.units);
	}
}

const isPhone = (game: Phaser.Game) => !game.device.os.desktop && !WIDE;

/** Llamar con el bucle del juego ya andando (después del primer cuadro). */
export function keepSmooth(game: Phaser.Game) {
	const renderer = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
	if (!renderer?.gl) return;
	const fixed = Number(query.get("res")), bench = query.get("fps") === "1";
	if (!isPhone(game) && !fixed && !bench) return;
	const res = new Resolution(game, renderer), pace = new Pace(game);
	if (process.env.NODE_ENV === "development") (window as any).__smooth = res, (window as any).__Feed = Feed;   // pruebas desde la consola
	if (fixed) res.set(Phaser.Math.Clamp(fixed / 100, 0.5, 1));
	if (bench) { runBench(game, renderer, res, pace); return; }
	if (!fixed) govern(game, res, pace);
}

/** ¿Se está excavando? (en el taller, las tarjetas y la carga no se mide) */
const digging = (game: Phaser.Game) => game.scene.isActive("DigTest") && !game.scene.isActive("Preload") && !document.hidden;

function govern(game: Phaser.Game, res: Resolution, pace: Pace) {
	const saved = store.getJson<{ cap: boolean; low: boolean; at: number }>(KEY);
	const fresh = !!saved && Date.now() - saved.at < KEEP_DAYS * 864e5;
	let tried = false, before: Measure | null = null, slow = 0, was = false;
	if (saved && fresh) { pace.cap = !!saved.cap; if (saved.low) { tried = true; res.set(LOW_RES); } }
	const save = () => store.setJson(KEY, { cap: pace.cap, low: res.scale < 1, at: Date.now() });

	const tick = () => {
		const now = digging(game);
		if (now !== was) { was = now; slow = 0; pace.restart(WARMUP_MS); }
		if (!now) return;
		const m = pace.take(before ? WINDOW_MS * 2 : WINDOW_MS);
		if (!m) return;
		if (before) {
			// ¿sirvió bajar la resolución?
			const helped = m.fps > before.fps * GAIN || m.late < before.late * 0.5;
			before = null;
			if (!helped) res.set(1);
			save();
			pace.restart();
			return;
		}
		if (!pace.cap && pace.hz >= 110) {
			slow = m.fps < pace.hz * HOLD_FAST ? slow + 1 : 0;
			if (slow >= 2) { slow = 0; pace.cap = true; save(); pace.restart(); }
			return;
		}
		slow = m.fps < HOLD_60 || m.late > LATE_60 ? slow + 1 : 0;
		if (slow >= 2 && !tried) { slow = 0; tried = true; before = m; res.set(LOW_RES); pace.restart(); }
	};
	game.events.on(Phaser.Core.Events.POST_RENDER, tick);
}

// ---------- ?fps=1: prueba en el teléfono ----------
// Reparte el tiempo entre los modos varias veces (así ninguno se lleva la parte tranquila) y deja una tabla.

function runBench(game: Phaser.Game, renderer: Phaser.Renderer.WebGL.WebGLRenderer, res: Resolution, pace: Pace) {
	const feed = new Feed(renderer);
	const MODES = [
		{ name: "Normal", res: 1, fresh: false, together: false },
		{ name: "Búfer nuevo", res: 1, fresh: true, together: false },
		{ name: "Juntas", res: 1, fresh: false, together: true },
		{ name: "Búfer+juntas", res: 1, fresh: true, together: true },
		{ name: "Todo + 540", res: LOW_RES, fresh: true, together: true },
	];
	const ROUNDS = 5, SLICE = 2500;
	const blank = MODES.length;             // al final, un tramo sin dibujar: el techo que pone el resto del juego
	const plan = [...Array(ROUNDS * MODES.length).keys()].map(i => i % MODES.length).concat(blank);
	const sums = [...MODES, null].map(() => ({ n: 0, fps: 0, late: 0, cpu: 0 }));
	const scenes: any = game.scene, draw = scenes.render;
	let k = 0, was = false, shown = 0, view = 0;
	const use = (i: number) => {
		scenes.render = i === blank ? () => { /* nada */ } : draw;
		const m = MODES[i];
		if (m) { res.set(m.res); feed.set(m.fresh, m.together); }
	};
	const gl = renderer.gl, info = gl.getExtension("WEBGL_debug_renderer_info");
	const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).replace(/^ANGLE \(|\)$/g, "").slice(0, 60);
	const box = document.createElement("div");
	box.style.cssText = "position:absolute;left:4px;right:4px;top:4px;z-index:9;padding:8px;background:#000d;color:#fff;font:13px/1.45 monospace;white-space:pre;overflow:hidden;border-radius:6px;pointer-events:none";
	(document.getElementById("game") ?? document.body).appendChild(box);

	const row = (name: string, i: number) => {
		const s = sums[i];
		return (view === i + 1 ? "›" : " ") + name.padEnd(13) + (s.n ? `${(s.fps / s.n).toFixed(0).padStart(4)}  ${(100 * s.late / s.n).toFixed(0).padStart(5)} %  ${(s.cpu / s.n).toFixed(1).padStart(4)}` : "   …");
	};
	const table = () => ["modo           fps  tirones  cpu", ...MODES.map((m, i) => row(m.name, i)), row("(sin dibujo)", blank),
		`pantalla ${pace.hz} Hz · ${renderer.width}×${renderer.height}`, gpu].join("\n");
	const text = () => (k >= plan.length ? "LISTO: mándale captura a Claude.\nToca aquí para ver cada modo (›)\n" : `Midiendo ${Math.floor(100 * k / plan.length)} % — juega normal\n`) + table();
	const finish = () => {
		view = 1; use(0);
		box.style.pointerEvents = "auto";
		box.addEventListener("pointerdown", e => { e.stopPropagation(); view = view % MODES.length + 1; use(view - 1); box.textContent = text(); });
	};

	game.events.on(Phaser.Core.Events.POST_RENDER, () => {
		const now = digging(game), t = performance.now();
		if (now !== was) { was = now; pace.restart(k ? SETTLE_MS : WARMUP_MS); }
		if (t - shown > 1000) { shown = t; box.textContent = text(); }
		if (!now || k >= plan.length) return;
		const m = pace.take(SLICE);
		if (!m) return;
		const s = sums[plan[k]];
		s.n++; s.fps += m.fps; s.late += m.late; s.cpu += m.cpu;
		k++;
		if (k >= plan.length) finish(); else use(plan[k]);
		box.textContent = text();
		pace.restart();
	});
}
