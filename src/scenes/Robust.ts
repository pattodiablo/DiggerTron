import Phaser from "phaser";
import { progress } from "./Progress";
import { sfx } from "./Sfx";
import { resetGfxCache } from "./Perf";
// Robustez (22 dic 2026, tabla de errores del Fit Test 92c336b de Poki).
//
// · "Framebuffer status: Framebuffer Unsupported": NO es un efecto que el equipo no soporte. Es lo que responde
//   WebGL cuando ya perdió el contexto (la tarjeta gráfica se reinició o se quedó sin memoria). Phaser lanzaba el
//   error en medio del cuadro, el bucle del juego se cortaba y quedaba congelado para siempre, aunque el
//   navegador devolviera los gráficos un segundo después.
// · "Cannot resume an interrupted AudioContext": Phaser reanuda el audio en cada cuadro sin atender el rechazo
//   (llamada entrante, otra app usando el sonido…).
// · Memoria: Phaser 4.2.1 crea una textura de más en cada DynamicTexture y nunca la suelta. Con los paneles
//   horneados (Perf.ts) eran ~28 MB de video por mundo (taller + excavar) que no volvían.
//
// Si se actualiza Phaser, revisar si estos parches siguen haciendo falta.

const RESUME_EVERY = 1000;      // ms entre intentos de reanudar el audio
const RELOAD_AFTER = 5000;      // ms a la vista sin gráficos antes de ofrecer recargar

/** Parches de Phaser. Llamar antes de crear el Phaser.Game. */
export function installPhaserFixes() {
	const W: any = (Phaser.Renderer as any).WebGL?.Wrappers;

	// Sin contexto no se puede crear nada: se deja pendiente. Phaser vuelve a llamar createResource() de todos
	// los framebuffers cuando el contexto regresa (igual que ya hace él con las texturas).
	const fb = W?.WebGLFramebufferWrapper?.prototype;
	if (fb) {
		const create = fb.createResource;
		fb.createResource = function (this: any) {
			const gl = this.renderer.gl;
			if (!this.useCanvas && gl.isContextLost()) return;
			try { create.call(this); } catch (e) { if (!gl.isContextLost()) throw e; }   // se perdió justo a la mitad
		};
	}

	// Una textura creada sin contexto no tiene webGLTexture y este dato de depuración rompía la carga.
	const tex = W?.WebGLTextureWrapper?.prototype;
	if (tex) Object.defineProperty(tex, "spectorMetadata", {
		configurable: true,
		get(this: any) { return this.__SPECTOR_Metadata; },
		set(this: any, v: unknown) { this.__SPECTOR_Metadata = v; if (this.webGLTexture) this.webGLTexture.__SPECTOR_Metadata = v; },
	});

	// DynamicTexture pone enseguida la textura de su propio framebuffer: la que crea TextureSource sobraba.
	const src: any = Phaser.Textures.TextureSource.prototype;
	const init = src.init;
	src.init = function (this: any, game: Phaser.Game) {
		init.call(this, game);
		if (this.isRenderTexture && this.renderer?.gl && this.glTexture) {
			this.renderer.deleteTexture(this.glTexture);
			this.glTexture = null;
		}
	};

	// Audio: reanudar sin dejar rechazos sueltos, sin insistir en cada cuadro y nunca durante un anuncio.
	const snd: any = (Phaser.Sound as any).WebAudioSoundManager?.prototype;
	if (snd) {
		snd.onFocus = function (this: any) {
			const ctx: AudioContext | null = this.context;
			if (!ctx || this.locked || sfx.inAd || ((ctx.state as string) !== "suspended" && (ctx.state as string) !== "interrupted")) return;
			const now = performance.now();
			if (now - (this.__resumeAt ?? -1e9) < RESUME_EVERY) return;
			this.__resumeAt = now;
			ctx.resume().catch(() => { /* interrumpido: se reintenta */ });
		};
		snd.onGameVisible = function (this: any) {
			// espera corta: rarezas de iOS al volver a la app (igual que Phaser)
			window.setTimeout(() => {
				const ctx: AudioContext | null = this.context;
				if (!ctx || sfx.inAd) return;
				ctx.suspend().catch(() => { /* */ });
				ctx.resume().catch(() => { /* lo reintenta onFocus o el siguiente toque */ });
			}, 100);
		};
	}
}

/** Pausa la partida mientras no hay gráficos y la retoma donde estaba. Llamar con el juego listo (READY). */
export function watchContext(game: Phaser.Game) {
	const r = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
	if (!r?.gl) return;
	let timer = 0, overlay: HTMLElement | null = null;

	const stopWaiting = () => { window.clearInterval(timer); timer = 0; overlay?.remove(); overlay = null; };
	const lost = () => {
		progress.flush();
		sfx.drill(false, 0, 0, false, false, false);
		game.pause();
		stopWaiting();
		let seen = 0;
		timer = window.setInterval(() => {
			if (document.hidden || overlay) return;
			seen += 500;
			if (seen >= RELOAD_AFTER) overlay = reloadButton();
		}, 500);
	};
	r.on(Phaser.Renderer.Events.LOSE_WEBGL, lost);
	r.on(Phaser.Renderer.Events.RESTORE_WEBGL, () => {
		resetGfxCache();
		stopWaiting();
		game.resume();
	});
	if (r.gl.isContextLost()) lost();
}

/** El navegador no devolvió los gráficos: botón (sin texto) que recarga; la partida ya quedó guardada. */
function reloadButton(): HTMLElement {
	const b = document.createElement("button");
	b.setAttribute("aria-label", "Reload");
	b.style.cssText = "position:absolute;left:50%;top:50%;width:112px;height:112px;margin:-56px 0 0 -56px;padding:0;" +
		"border:6px solid #8a5a00;border-radius:50%;background:#ffd23f;cursor:pointer;z-index:10;box-shadow:0 0 0 200vmax #000";
	b.innerHTML = '<svg viewBox="0 0 24 24" width="64" height="64" style="display:block;margin:auto" fill="#3a2600">' +
		'<path d="M17.65 6.35A8 8 0 1 0 19.73 14h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4z"/></svg>';
	b.addEventListener("click", () => location.reload());
	(document.getElementById("game") ?? document.body).appendChild(b);
	return b;
}
