// Sfx — efectos de sonido de MergeTron, sintetizados en el momento con Web Audio (estilo retro, 0 KB de archivos).
//
// · Usa el AudioContext del SoundManager de Phaser: Phaser lo desbloquea en la primera interacción
//   (toque / clic / tecla) y lo pausa cuando la pestaña pierde el foco. Antes de eso no suena nada.
// · CAMBIAR POR ARCHIVOS PROPIOS: carga un audio con la clave "sfx_<nombre>" (p. ej. "sfx_coin",
//   "sfx_rockBreak") en el asset pack y se usará ese archivo en vez del sintetizado.
//   El motor del taladro es un loop: "sfx_drillLoop" (motor) y "sfx_grindLoop" (moler roca).
// · Silencio: sfx.toggleMute() — se guarda con Store.ts.
// · MÚSICA DE FONDO: static/assets/audio/Neon Pursuit.mp3, en loop. Se descarga DESPUÉS de arrancar el
//   juego (no pesa en la pantalla de carga) y suena en cuanto el audio está desbloqueado.
//   Tiene su propio silencio: sfx.toggleMusic() — también se guarda con Store.ts.
// · iOS / iPadOS (Safari): ver installIosUnlock() más abajo. Tres trampas de Apple:
//   1) el desbloqueo de Phaser se rinde tras el primer touchstart y en iOS solo vale touchend/click;
//   2) Web Audio sigue el interruptor de silencio / "silenciar" del Centro de control (sonaba mudo);
//   3) al volver de segundo plano el contexto queda "interrupted" y solo revive con un gesto.

import { store } from "./Store";

export type SfxName =
	| "lever" | "leverOff" | "click" | "nope" | "glassTink" | "coreCharge" | "pickup" | "drop"
	| "rockHit" | "rockSmash" | "rockBreak" | "bigBreak" | "grindTick" | "tapRock" | "weakSpawn" | "weakHit"
	| "gem" | "coin" | "merge" | "discover" | "bossDrop"
	| "bugLand" | "bugHit" | "bugSquash"
	| "modSpawn" | "cambio" | "rayo" | "bomba" | "broca"
	| "overheat" | "overheatAlarm" | "bitAlarm" | "bossGreen" | "coreCrack" | "coreShatter" | "noFuel"
	| "bossAlert" | "finalAlert" | "bossSummon" | "finalBreak" | "fall" | "land" | "world"
	| "locked" | "pay" | "unlock"
	| "finalFusion" | "laserFeed" | "laserReady" | "laserCount" | "laserFire"
	| "slotPull" | "slotTick" | "slotStop" | "slotWin" | "slotJackpot" | "slotMiss"
	| "chain"
	| "cannon" | "cannonBig" | "cannonGet";

type Wave = OscillatorType;
const MUTE_KEY = "diggertron_mute";
const MUSIC_KEY = "diggertron_music_off";
// ?v=N: súbelo al cambiar la canción para que el navegador no use la vieja de la caché
const MUSIC_URL = "assets/audio/" + encodeURIComponent("Neon Pursuit.mp3") + "?v=2";
const MUSIC_VOL = 0.3;
/** Tiempo mínimo entre dos reproducciones del mismo sonido (ms): evita saturar con eventos en ráfaga. */
const MIN_GAP: Partial<Record<SfxName, number>> = {
	coin: 35, grindTick: 95, gem: 40, rockHit: 60, lever: 45, bugHit: 40, bossDrop: 60, drop: 40, bomba: 60, overheatAlarm: 720, bitAlarm: 1500, slotTick: 55, cannon: 60, cannonBig: 60
};

class Sfx {
	private scene?: Phaser.Scene;
	private ctx?: AudioContext;
	private master?: GainNode;
	private noiseBuf?: AudioBuffer;
	private last = new Map<string, number>();
	private coinStreak = 0;
	private lastCoin = 0;
	muted = false;

	// motor del taladro (loop continuo)
	private eng?: {
		motorA: OscillatorNode; motorB: OscillatorNode; sub: OscillatorNode; hum: OscillatorNode;
		motorGain: GainNode; subGain: GainNode; humGain: GainNode; filter: BiquadFilterNode;
		grind: AudioBufferSourceNode; grindFilter: BiquadFilterNode; grindGain: GainNode; lfo: OscillatorNode;
	};
	private fileLoops: { drill?: Phaser.Sound.BaseSound; grind?: Phaser.Sound.BaseSound } = {};

	constructor() {
		try { this.muted = store.get(MUTE_KEY) === "1"; } catch { /* sin localStorage */ }
		try { this.musicOff = store.get(MUSIC_KEY) === "1"; } catch { /* */ }
		this.installIosUnlock();
	}

	// ------------------------------------------------------------------ desbloqueo robusto (iOS)

	private adPaused = false;
	/** Hay un anuncio en pantalla: nadie debe reanudar el audio. */
	get inAd() { return this.adPaused; }
	private silentEl?: HTMLAudioElement;

	/**
	 * Escucha TODOS los gestos (no solo el primero) y, mientras el contexto no esté "running",
	 * lo reanuda dentro del gesto. Además pone la sesión de audio en modo "playback" para que el
	 * juego suene aunque el iPhone/iPad esté en silencio (como un vídeo o un juego nativo).
	 */
	private installIosUnlock() {
		if (typeof window === "undefined") return;
		this.setPlaybackSession();
		const onGesture = () => this.wake(true);
		for (const ev of ["touchend", "pointerup", "click", "keydown", "touchstart", "pointerdown"])
			window.addEventListener(ev, onGesture, { capture: true, passive: true });
		// al volver de segundo plano / bloqueo de pantalla: intenta sin gesto (a veces basta);
		// si no, el siguiente toque lo arregla.
		const onShow = () => { if (!document.hidden) setTimeout(() => this.wake(false), 150); };
		document.addEventListener("visibilitychange", onShow);
		window.addEventListener("pageshow", onShow);
		window.addEventListener("focus", onShow);
	}

	/** Safari 16.4+: categoría "playback" (ignora el interruptor de silencio). */
	private setPlaybackSession() {
		try {
			const as = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
			if (as && as.type !== "playback") as.type = "playback";
		} catch { /* */ }
	}

	/** iOS antiguo sin audioSession: un <audio> mudo en bucle pasa la página a categoría "playback". */
	private playSilentElement() {
		if ((navigator as unknown as { audioSession?: unknown }).audioSession) return;
		try {
			if (!this.silentEl) {
				// WAV 8 kHz, 8 bits, mono, 0,5 s de silencio generado aquí (sin archivo)
				const n = 4000, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
				const w = (o: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
				w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt ");
				v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
				v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
				w(36, "data"); v.setUint32(40, n, true);
				for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
				const el = document.createElement("audio");
				el.src = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
				el.loop = true;
				el.setAttribute("playsinline", "");
				el.setAttribute("x-webkit-airplay", "deny");
				el.preload = "auto";
				this.silentEl = el;
			}
			if (this.silentEl.paused) this.silentEl.play().catch(() => { /* */ });
		} catch { /* */ }
	}

	/** Reanuda el contexto si hace falta. `gesture`: estamos dentro de un toque/tecla del usuario. */
	private wake(gesture: boolean) {
		const ctx = this.ctx;
		if (!ctx || this.adPaused || document.hidden) return;
		if (gesture) { this.setPlaybackSession(); this.playSilentElement(); }
		if (ctx.state === "running") { this.startMusic(); return; }
		const st = ctx.state as string;
		// "interrupted" (iOS) a veces necesita un suspend antes del resume
		const go = st === "interrupted" && !gesture ? ctx.suspend().then(() => ctx.resume()) : ctx.resume();
		go.then(() => this.startMusic()).catch(() => { /* lo reintenta el siguiente gesto */ });
		if (gesture) {
			// "calentar" el contexto dentro del gesto con un buffer vacío (truco clásico de iOS)
			try {
				const b = ctx.createBufferSource();
				b.buffer = ctx.createBuffer(1, 1, 22050);
				b.connect(ctx.destination); b.start(0);
			} catch { /* */ }
		}
	}

	/** Llamar en create() de la escena (también tras scene.restart). */
	attach(scene: Phaser.Scene) {
		this.scene = scene;
		scene.sound.mute = this.muted;
		const ctx = (scene.sound as unknown as { context?: AudioContext }).context;
		if (ctx && ctx !== this.ctx) {
			this.ctx = ctx;
			this.master = ctx.createGain();
			this.master.gain.value = this.muted ? 0 : 0.55;
			// compresor suave: muchos sonidos a la vez no saturan
			const comp = ctx.createDynamicsCompressor();
			comp.threshold.value = -14; comp.ratio.value = 4;
			this.master.connect(comp).connect(ctx.destination);
			const len = Math.floor(ctx.sampleRate * 1);
			this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
			const d = this.noiseBuf.getChannelData(0);
			for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
			this.eng = undefined;
			this.musicGain = ctx.createGain();
			this.musicGain.gain.value = 0;
			this.musicGain.connect(ctx.destination);
			this.musicSrc = undefined;
			// cuando Phaser desbloquea el audio (primer toque) arranca la música si ya está descargada
			ctx.addEventListener("statechange", () => this.startMusic());
		}
		this.loadMusic();
		this.fileLoops = {};
		scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
			this.drill(false, 0, 0, false, false, false);
			this.fileLoops = {};
		});
	}

	toggleMute() {
		this.muted = !this.muted;
		try { store.set(MUTE_KEY, this.muted ? "1" : "0"); } catch { /* */ }
		if (this.scene) this.scene.sound.mute = this.muted;
		if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.02);
		return this.muted;
	}

	/** Silencio total mientras se ve un anuncio (Poki): suspende el contexto de audio y lo reanuda al terminar. */
	pauseForAd(on: boolean) {
		this.adPaused = on;
		if (this.scene) this.scene.sound.mute = on || this.muted;
		if (!this.ctx) return;
		(on ? this.ctx.suspend() : this.ctx.resume()).catch(() => { /* */ });
	}

	// ------------------------------------------------------------------ música de fondo

	musicOff = false;
	private musicGain?: GainNode;
	private musicBuf?: AudioBuffer;
	private musicSrc?: AudioBufferSourceNode;
	private musicLoading = false;

	/** Descarga diferida: se pide al entrar a la primera escena de juego, nunca en la carga inicial. */
	private loadMusic() {
		if (this.musicOff || this.musicBuf || this.musicLoading || !this.ctx) return;
		this.musicLoading = true;
		const ctx = this.ctx;
		fetch(MUSIC_URL)
			.then(r => { if (!r.ok) throw new Error(`música: HTTP ${r.status}`); return r.arrayBuffer(); })
			.then(data => new Promise<AudioBuffer>((ok, ko) => {
				// forma con callbacks: Safari < 14.1 no devuelve promesa
				const p = ctx.decodeAudioData(data, ok, ko);
				if (p && typeof p.then === "function") p.then(ok, ko);
			}))
			.then(buf => { this.musicBuf = buf; this.startMusic(); })
			.catch(err => console.warn("[sfx]", err))
			.finally(() => { this.musicLoading = false; });
	}

	private startMusic() {
		const ctx = this.ctx, g = this.musicGain;
		if (!ctx || !g || !this.musicBuf || this.musicSrc || ctx.state !== "running") return;
		const src = ctx.createBufferSource();
		src.buffer = this.musicBuf; src.loop = true;
		src.connect(g); src.start();
		this.musicSrc = src;
		g.gain.cancelScheduledValues(ctx.currentTime);
		g.gain.setValueAtTime(0, ctx.currentTime);
		g.gain.linearRampToValueAtTime(this.musicOff ? 0 : MUSIC_VOL, ctx.currentTime + 1.5);   // entra suave
	}

	toggleMusic() {
		this.musicOff = !this.musicOff;
		try { store.set(MUSIC_KEY, this.musicOff ? "1" : "0"); } catch { /* */ }
		if (this.ctx && this.musicGain) this.musicGain.gain.setTargetAtTime(this.musicOff ? 0 : MUSIC_VOL, this.ctx.currentTime, 0.15);
		if (!this.musicOff) this.loadMusic();
		return this.musicOff;
	}

	private get ready() { return !!this.ctx && this.ctx.state === "running" && !!this.master; }

	/** Reproduce un efecto. `v` (0..1+) varía tono/intensidad según el sonido (tier de gema, velocidad, etc.). */
	play(name: SfxName, v = 0) {
		const now = performance.now();
		const gap = MIN_GAP[name];
		if (gap && now - (this.last.get(name) ?? -1e9) < gap) return;
		this.last.set(name, now);
		if (this.muted) return;
		const key = `sfx_${name}`;
		if (this.scene && this.scene.cache.audio.exists(key)) { this.scene.sound.play(key); return; }
		if (!this.ready) return;
		const fn = (this.synth as Record<string, (v: number) => void>)[name];
		if (fn) fn(v);
	}

	// ------------------------------------------------------------------ motor del taladro

	/** Se llama en cada frame: encendido, palanca 0..1, potencia del núcleo, moliendo, boost, sobrecalentado. */
	drill(on: boolean, throttle: number, power: number, grinding: boolean, boosting: boolean, stalled: boolean) {
		const sc = this.scene;
		if (sc && (sc.cache.audio.exists("sfx_drillLoop") || sc.cache.audio.exists("sfx_grindLoop"))) {
			this.fileDrill(on && !stalled, grinding && !stalled);
			return;
		}
		if (!this.ready) return;
		if (!this.eng && !on) return;
		const e = this.eng ?? this.buildEngine();
		const t = this.ctx!.currentTime;
		const p = Math.min(1.6, Math.log2(1 + power) / 2);        // potencia del núcleo, comprimida
		const run = on && !stalled ? 1 : 0;
		// sonido "cálido": graves redondos, filtro bajo y sin agudos chillones
		const f = stalled ? 30 : 42 + throttle * 30 + p * 14 + (boosting ? 10 : 0);
		e.motorA.frequency.setTargetAtTime(f, t, 0.12);
		e.motorB.frequency.setTargetAtTime(f * 1.007, t, 0.12);
		e.sub.frequency.setTargetAtTime(f / 2, t, 0.12);
		e.hum.frequency.setTargetAtTime(f * 3, t, 0.12);
		e.lfo.frequency.setTargetAtTime(4 + throttle * 7, t, 0.15);
		e.filter.frequency.setTargetAtTime(160 + throttle * 340 + p * 140 + (boosting ? 120 : 0), t, 0.1);
		e.motorGain.gain.setTargetAtTime(on ? (stalled ? 0.06 : 0.12 + throttle * 0.08) : 0, t, on ? 0.08 : 0.15);
		e.subGain.gain.setTargetAtTime(on ? 0.14 + throttle * 0.08 : 0, t, on ? 0.08 : 0.15);
		e.humGain.gain.setTargetAtTime(run * (0.01 + throttle * 0.015), t, 0.1);
		e.grindFilter.frequency.setTargetAtTime(380 + throttle * 520, t, 0.05);
		e.grindGain.gain.setTargetAtTime(run && grinding ? 0.2 + throttle * 0.12 : 0, t, 0.05);
	}

	private buildEngine() {
		const ctx = this.ctx!, out = this.master!;
		const osc = (type: OscillatorType) => { const o = ctx.createOscillator(); o.type = type; return o; };
		const gain = (v: number) => { const g = ctx.createGain(); g.gain.value = v; return g; };
		// dos osciladores levemente desafinados (cuerpo del motor) por un filtro grave y suave
		const motorA = osc("sawtooth"), motorB = osc("triangle");
		const filter = ctx.createBiquadFilter(); filter.type = "lowpass"; filter.Q.value = 0.9;
		const motorGain = gain(0);
		// pulso del motor: LFO senoidal, suave
		const lfo = osc("sine"); lfo.frequency.value = 6;
		const lfoDepth = gain(0.18), am = gain(0.82);
		lfo.connect(lfoDepth).connect(am.gain);
		motorA.connect(filter); motorB.connect(filter);
		filter.connect(am).connect(motorGain).connect(out);
		// sub-grave senoidal y un armónico muy bajito para dar calidez
		const sub = osc("sine"), subGain = gain(0);
		sub.connect(subGain).connect(out);
		const hum = osc("sine"), humGain = gain(0);
		hum.connect(humGain).connect(out);
		// moler roca: ruido grave (crujido sordo, no siseo)
		const grind = ctx.createBufferSource(); grind.buffer = this.noiseBuf!; grind.loop = true;
		const grindFilter = ctx.createBiquadFilter(); grindFilter.type = "lowpass"; grindFilter.Q.value = 0.7;
		const grindGain = gain(0);
		grind.connect(grindFilter).connect(grindGain).connect(out);
		[motorA, motorB, sub, hum, lfo].forEach(o => o.start()); grind.start();
		this.eng = { motorA, motorB, sub, hum, motorGain, subGain, humGain, filter, grind, grindFilter, grindGain, lfo };
		return this.eng;
	}

	private fileDrill(on: boolean, grinding: boolean) {
		const sc = this.scene!;
		const loop = (which: "drill" | "grind", key: string, want: boolean) => {
			if (!sc.cache.audio.exists(key)) return;
			let s = this.fileLoops[which];
			if (!s) s = this.fileLoops[which] = sc.sound.add(key, { loop: true, volume: 0.6 });
			if (want && !s.isPlaying) s.play();
			if (!want && s.isPlaying) s.stop();
		};
		loop("drill", "sfx_drillLoop", on);
		loop("grind", "sfx_grindLoop", grinding);
	}

	// ------------------------------------------------------------------ primitivas

	/** Nota con barrido de tono. */
	private tone(type: Wave, f0: number, f1: number, dur: number, vol: number, delay = 0, attack = 0.004) {
		const ctx = this.ctx!, t = ctx.currentTime + delay;
		const o = ctx.createOscillator(), g = ctx.createGain();
		o.type = type;
		o.frequency.setValueAtTime(f0, t);
		if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
		g.gain.setValueAtTime(0.0001, t);
		g.gain.exponentialRampToValueAtTime(vol, t + attack);
		g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
		o.connect(g).connect(this.master!);
		o.start(t); o.stop(t + dur + 0.02);
	}

	/** Ráfaga de ruido filtrado (golpes, explosiones, vapor). */
	private noise(dur: number, vol: number, type: BiquadFilterType, f0: number, f1 = f0, q = 1, delay = 0, attack = 0.003) {
		const ctx = this.ctx!, t = ctx.currentTime + delay;
		const s = ctx.createBufferSource(); s.buffer = this.noiseBuf!;
		const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
		f.frequency.setValueAtTime(f0, t);
		if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
		const g = ctx.createGain();
		g.gain.setValueAtTime(0.0001, t);
		g.gain.exponentialRampToValueAtTime(vol, t + attack);
		g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
		s.connect(f).connect(g).connect(this.master!);
		s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
	}

	/** Arpegio de notas (semitonos sobre `base`). */
	private arp(type: Wave, base: number, steps: number[], each: number, vol: number, delay = 0) {
		steps.forEach((st, i) => {
			const f = base * Math.pow(2, st / 12);
			this.tone(type, f, f, each * 1.6, vol, delay + i * each);
		});
	}

	/** Crujido seco: transitorio corto y con cuerpo (piedra que se parte, no aire). */
	private crack(vol: number, delay = 0, f = 1800) {
		this.noise(0.035, vol, "bandpass", f, f * 0.6, 1.2, delay, 0.001);
		this.noise(0.02, vol * 0.7, "highpass", 3500, 3500, 0.7, delay, 0.001);
	}

	/** Golpe sordo y corto (masa de piedra), sin cola. */
	private thud(vol: number, delay = 0, f = 110) {
		this.tone("sine", f, f * 0.45, 0.14, vol, delay, 0.002);
		this.noise(0.07, vol * 0.8, "lowpass", 700, 250, 1, delay, 0.002);
	}

	/** Cascote: muchos trocitos que caen y rebotan (clics tonales a destiempo, cada vez más espaciados). */
	private rubble(n: number, vol: number, delay = 0, spread = 0.45) {
		for (let i = 0; i < n; i++) {
			const k = i / n;
			const d = delay + 0.02 + spread * Math.pow(k, 1.6) + Math.random() * 0.03;
			const f = 900 + Math.random() * 2600;
			this.noise(0.018 + Math.random() * 0.03, vol * (1 - k * 0.6) * (0.5 + Math.random() * 0.5), "bandpass", f, f * 0.8, 4 + Math.random() * 4, d, 0.001);
		}
	}

	// ------------------------------------------------------------------ sonidos

	private synth: Partial<Record<SfxName, (v: number) => void>> = {
		// cañones (Cannons.ts)
		cannon: () => { this.tone("square", 620, 190, 0.07, 0.05); this.noise(0.05, 0.09, "bandpass", 2400, 900, 1.5); },
		cannonBig: () => { this.tone("sawtooth", 980, 160, 0.12, 0.07); this.tone("sine", 170, 60, 0.12, 0.16); this.noise(0.08, 0.14, "bandpass", 1800, 500, 1.2); },
		cannonGet: () => { this.thud(0.4, 0, 120); this.noise(0.08, 0.3, "bandpass", 2600, 1200, 4); this.arp("square", 523, [0, 7, 12, 19], 0.06, 0.08, 0.08); },

		// UI
		lever: v => this.tone("square", 300 + v * 500, 320 + v * 520, 0.03, 0.05),
		leverOff: () => { this.tone("square", 260, 70, 0.22, 0.09); this.noise(0.15, 0.08, "lowpass", 600, 150); },
		click: () => this.tone("square", 880, 1320, 0.05, 0.06),
		nope: () => { this.tone("square", 180, 140, 0.09, 0.08); this.tone("square", 150, 110, 0.11, 0.08, 0.09); },
		coreCharge: v => { this.tone("sine", 220 + v * 30, 880 + v * 120, 0.32, 0.07); this.tone("triangle", 440, 1760 + v * 200, 0.28, 0.04, 0.05); this.noise(0.25, 0.04, "bandpass", 1200, 4000, 3); },
		glassTink: () => { this.tone("sine", 2637, 2600, 0.18, 0.09); this.tone("sine", 3951, 3900, 0.12, 0.05, 0.005); this.tone("triangle", 5274, 5200, 0.05, 0.03); },
		pickup: () => this.tone("triangle", 500, 900, 0.07, 0.1),
		drop: () => this.tone("triangle", 700, 420, 0.07, 0.1),

		// rocas
		rockHit: v => {
			const k = Math.min(1, v / 8);
			this.thud(0.3 + k * 0.2, 0, 120 - k * 30);
			this.crack(0.25 + k * 0.2);
			this.rubble(3 + Math.round(k * 5), 0.12, 0.02, 0.18);
		},
		rockSmash: () => {
			this.thud(0.5, 0, 95);
			this.crack(0.45); this.crack(0.3, 0.03, 1200);
			this.rubble(16, 0.2, 0.03, 0.55);
		},
		rockBreak: () => {
			this.thud(0.45, 0, 100);
			this.crack(0.4); this.crack(0.28, 0.04, 1300);
			this.rubble(12, 0.18, 0.04, 0.5);
		},
		bigBreak: () => {
			this.thud(0.55, 0, 80); this.thud(0.35, 0.09, 65);
			this.crack(0.45); this.crack(0.35, 0.05, 1100); this.crack(0.3, 0.12, 2200);
			this.rubble(24, 0.2, 0.05, 0.8);
		},
		grindTick: v => this.noise(0.06, 0.06 + v * 0.05, "bandpass", 700 + Math.random() * 900, undefined, 2),
		tapRock: () => {
			this.crack(0.3, 0, 2000);
			this.thud(0.18, 0, 160);
			this.rubble(2, 0.1, 0.01, 0.08);
		},

		weakSpawn: () => { this.tone("triangle", 1500, 2300, 0.08, 0.05); this.tone("sine", 2300, 2300, 0.12, 0.03, 0.06); },
		weakHit: () => {
			this.crack(0.45, 0, 2600); this.thud(0.4, 0, 110);
			this.arp("square", 784, [0, 7, 12], 0.04, 0.07, 0.02);
			this.rubble(8, 0.15, 0.03, 0.35);
		},

		// gemas y monedas
		gem: v => {   // v = tipo de gema: las más valiosas suenan más agudas
			const f = 660 * Math.pow(2, (v % 12) / 12);
			this.tone("triangle", f, f, 0.08, 0.12);
			this.tone("square", f * 1.5, f * 1.5, 0.1, 0.05, 0.05);
		},
		coin: () => {
			const now = performance.now();
			this.coinStreak = now - this.lastCoin < 250 ? Math.min(this.coinStreak + 1, 12) : 0;
			this.lastCoin = now;
			const f = 988 * Math.pow(2, this.coinStreak / 24);
			this.tone("square", f, f, 0.05, 0.06);
			this.tone("square", f * 1.335, f * 1.335, 0.12, 0.06, 0.05);
		},
		merge: v => {   // v = tier
			const base = 330 * Math.pow(2, Math.min(v, 6) * 2 / 12);
			this.tone("square", base * 0.5, base * 2, 0.12, 0.1);
			this.arp("triangle", base, [0, 4, 7, 12], 0.05, 0.12, 0.06);
			this.noise(0.15, 0.08, "highpass", 3000, 6000, 1, 0.06);
		},
		discover: () => {
			this.arp("square", 523, [0, 4, 7, 12, 7, 12, 16, 19, 24], 0.07, 0.08);
			this.arp("triangle", 262, [0, 7, 12], 0.21, 0.12);
		},
		bossDrop: () => this.tone("triangle", 400, 1200, 0.12, 0.1),

		// bichos
		bugLand: () => { this.tone("square", 200, 600, 0.06, 0.06); this.tone("square", 600, 300, 0.06, 0.06, 0.06); },
		bugHit: () => { this.noise(0.08, 0.25, "lowpass", 1400, 300, 2); this.tone("square", 300, 180, 0.06, 0.08); },
		bugSquash: () => {
			this.noise(0.25, 0.35, "lowpass", 1800, 120, 3);
			this.tone("sawtooth", 260, 60, 0.18, 0.14);
			this.tone("square", 900, 1400, 0.05, 0.04, 0.15);
		},

		// modificadores
		modSpawn: () => this.arp("square", 660, [0, 7, 12], 0.04, 0.07),
		// un rayo del "cambio": chispazo y dos notas que suben con cada gema
		cambio: (n = 1) => {
			this.noise(0.14, 0.2, "highpass", 5000, 1800, 0.8);
			this.arp("triangle", 523 * Math.pow(2, (n - 1) * 2 / 12), [0, 7], 0.05, 0.09, 0.05);
		},
		rayo: () => {
			this.noise(0.5, 0.35, "highpass", 6000, 1500, 0.8);
			for (let i = 0; i < 6; i++) this.tone("sawtooth", 1800 - i * 200, 200, 0.06, 0.08, i * 0.05);
		},
		bomba: () => {
			this.noise(0.9, 0.7, "lowpass", 2500, 60, 0.8);
			this.tone("sine", 120, 30, 0.6, 0.35);
		},
		broca: () => {
			this.tone("square", 220, 1760, 0.35, 0.08);
			this.arp("triangle", 880, [0, 4, 7, 12, 16], 0.04, 0.08, 0.2);
		},

		// calor, núcleo y jefes
		overheat: () => {
			this.noise(1.2, 0.3, "highpass", 3000, 1200, 0.7, 0, 0.05);
			this.thud(0.35, 0, 90);   // el motor se ahoga de golpe
		},
		// alarma tipo klaxon mientras el taladro está parado por sobrecalentamiento (se repite)
		overheatAlarm: () => {
			for (let i = 0; i < 2; i++) {
				this.tone("square", 784, 784, 0.16, 0.07, i * 0.18, 0.01);
				this.tone("sawtooth", 392, 392, 0.16, 0.04, i * 0.18, 0.01);
			}
			this.tone("square", 587, 587, 0.2, 0.06, 0.36, 0.01);
		},
		// broca rota: tres pitidos metálicos que bajan + golpe seco (se repite mientras siga rota)
		bitAlarm: () => {
			for (let i = 0; i < 3; i++) {
				this.tone("square", 1180 - i * 220, 1100 - i * 220, 0.11, 0.08, i * 0.15, 0.005);
				this.tone("triangle", 2360 - i * 440, 2200 - i * 440, 0.08, 0.035, i * 0.15, 0.005);
			}
			this.noise(0.12, 0.18, "bandpass", 2600, 900, 3, 0.48);
		},
		// mega láser
		// fusión de la gema final: sube (0–0,9 s), acorde con estallido (0,9 s) y silbido hacia el láser (1,45 s)
		finalFusion: () => {
			this.tone("sawtooth", 110, 880, 0.9, 0.06);
			this.tone("triangle", 220, 1760, 0.9, 0.05);
			this.noise(0.9, 0.1, "highpass", 2000, 9000, 1, 0, 0.5);
			this.arp("square", 523, [0, 4, 7, 12, 16, 19, 24, 28, 31], 0.06, 0.07, 0.9);
			this.arp("triangle", 262, [0, 7, 12, 19, 24], 0.12, 0.1, 0.9);
			this.tone("sine", 70, 40, 1.2, 0.3, 0.9);
			this.noise(0.5, 0.2, "bandpass", 1200, 5000, 1.5, 1.45, 0.3);
			this.tone("square", 1568, 2093, 0.35, 0.05, 1.85);
		},
		laserFeed: () => { this.tone("triangle", 500, 1800, 0.25, 0.1); this.arp("square", 988, [0, 7, 12], 0.04, 0.06, 0.15); },
		laserReady: () => { this.arp("square", 784, [0, 4, 7, 12, 16, 19], 0.05, 0.07); this.tone("sine", 1568, 1568, 0.4, 0.05, 0.3); },
		laserCount: v => { const f = v <= 1 ? 1320 : 880; this.tone("square", f, f, 0.12, 0.09); this.tone("sine", f / 2, f / 2, 0.2, 0.08); },
		laserFire: () => {
			this.tone("sawtooth", 200, 2400, 0.3, 0.08);                 // carga
			this.tone("sawtooth", 1800, 90, 1.1, 0.12, 0.3);              // disparo
			this.tone("square", 110, 40, 1.2, 0.12, 0.3);
			this.noise(1.1, 0.4, "bandpass", 3000, 300, 0.8, 0.3, 0.02);
			this.thud(0.5, 0.35, 70); this.rubble(20, 0.15, 0.4, 0.9);
		},
		bossGreen: () => this.arp("square", 440, [0, 5, 9, 12], 0.06, 0.08),
		coreCrack: () => { for (let i = 0; i < 3; i++) this.noise(0.04, 0.1, "bandpass", 3000 + i * 600, undefined, 5, i * 0.12); },
		coreShatter: () => {
			this.noise(0.5, 0.35, "highpass", 2500, 8000, 1);
			for (let i = 0; i < 6; i++) this.tone("triangle", 2600 - i * 250 + Math.random() * 200, 900, 0.12, 0.05, i * 0.03);
			this.tone("square", 300, 80, 0.3, 0.08);
		},
		noFuel: () => { this.tone("square", 440, 440, 0.12, 0.07); this.tone("square", 330, 330, 0.2, 0.07, 0.15); },
		bossAlert: () => { for (let i = 0; i < 3; i++) this.tone("sawtooth", 440, 880, 0.22, 0.07, i * 0.26); },
		finalAlert: () => {
			for (let i = 0; i < 4; i++) this.tone("sawtooth", 220, 110, 0.3, 0.09, i * 0.32);
			this.tone("sine", 60, 40, 1.4, 0.3);
		},
		bossSummon: () => { this.noise(1.5, 0.3, "lowpass", 300, 60, 2, 0, 0.3); this.tone("sine", 55, 35, 1.5, 0.3, 0, 0.3); },
		finalBreak: () => {
			this.thud(0.6, 0, 70); this.thud(0.45, 0.12, 55); this.thud(0.35, 0.3, 50);
			for (let i = 0; i < 5; i++) this.crack(0.4 - i * 0.04, i * 0.07, 1000 + Math.random() * 1500);
			this.rubble(36, 0.2, 0.05, 1.2);
			this.arp("square", 523, [0, 4, 7, 12, 16, 19, 24], 0.08, 0.06, 0.6);
		},
		fall: () => { this.tone("square", 1400, 120, 1.3, 0.06); this.noise(1.3, 0.15, "bandpass", 800, 200, 1); },
		land: () => { this.noise(0.4, 0.5, "lowpass", 1500, 80, 1); this.tone("sine", 110, 40, 0.35, 0.3); },
		world: () => this.arp("square", 392, [0, 4, 7, 12, 7, 12], 0.09, 0.08),

		// candados
		locked: () => { this.tone("square", 150, 150, 0.06, 0.08); this.tone("square", 120, 120, 0.1, 0.08, 0.07); },
		pay: () => { for (let i = 0; i < 4; i++) this.tone("square", 1100 + i * 90, 1100 + i * 90, 0.04, 0.045, i * 0.04); },
		unlock: () => {
			this.noise(0.08, 0.2, "bandpass", 2500, 1500, 3);
			this.tone("square", 400, 300, 0.06, 0.08, 0.02);
			this.arp("triangle", 784, [0, 4, 7, 12], 0.05, 0.1, 0.1);
		},
		// slot de gemas (maquinaria del vehículo)
		slotPull: () => { this.noise(0.12, 0.2, "bandpass", 1800, 600, 2); this.tone("square", 220, 120, 0.12, 0.08, 0.05); },
		slotTick: () => this.tone("square", 1400, 1200, 0.025, 0.035),
		slotStop: () => { this.noise(0.05, 0.25, "lowpass", 2200, 400, 1); this.tone("square", 520, 380, 0.06, 0.09); },
		slotWin: () => this.arp("square", 659, [0, 4, 7, 12], 0.07, 0.08),
		slotJackpot: () => {
			this.arp("square", 523, [0, 4, 7, 12, 16, 19, 24], 0.07, 0.08);
			this.arp("triangle", 1047, [0, 7, 12, 7, 12, 19], 0.06, 0.06, 0.5);
			for (let i = 0; i < 6; i++) this.tone("sine", 2000 + i * 300, 2400 + i * 300, 0.08, 0.03, 0.55 + i * 0.07);
		},
		slotMiss: () => { this.tone("triangle", 440, 330, 0.12, 0.08); this.tone("triangle", 330, 262, 0.2, 0.08, 0.12); },
		// cadena de fusiones (Pat, 22 dic): cada eslabón suma una nota del acorde de Do mayor (en el tono del slot),
		// ×2 Do, ×3 Mi, ×4 Sol y ×5 Do agudo con remate corto (≤0,45 s: el slot de gemas arranca a los 0,5 s).
		// v = eslabón (2, 3, 4, 5…); después de ×5 sigue subiendo por el acorde una octava más arriba.
		chain: v => {
			const n = Math.max(2, Math.round(v));
			const steps = [0, 4, 7, 12, 16, 19, 24];            // notas del acorde, en semitonos sobre Do5
			const top = Math.min(n - 2, steps.length - 1);
			const f = (st: number) => 523.25 * Math.pow(2, st / 12);
			// acorde que se va armando: las notas anteriores suenan suaves debajo de la nueva
			for (let i = 0; i < top; i++) this.tone("triangle", f(steps[i]), f(steps[i]), 0.32, 0.035, 0, 0.01);
			// la nota nueva: campana (triángulo + octava en seno) con un golpecito de subida
			const nf = f(steps[top]);
			this.tone("square", nf * 0.98, nf, 0.07, 0.05);
			this.tone("triangle", nf, nf, 0.38, 0.11, 0, 0.005);
			this.tone("sine", nf * 2, nf * 2, 0.3, 0.05, 0.01);
			this.noise(0.08, 0.04 + 0.015 * top, "highpass", 5000, 9000, 1);
			if (n === 5) {
				// remate: acorde completo hacia arriba + bajo de Do + destellos
				this.arp("square", 1046.5, [0, 4, 7, 12], 0.045, 0.06, 0.08);
				this.tone("triangle", 130.8, 130.8, 0.45, 0.12, 0.02, 0.01);
				this.tone("triangle", 261.6, 261.6, 0.4, 0.07, 0.02, 0.01);
				for (let i = 0; i < 4; i++) this.tone("sine", 2093 + i * 330, 2400 + i * 330, 0.06, 0.03, 0.18 + i * 0.05);
			}
		},
	};
}

export const sfx = new Sfx();
