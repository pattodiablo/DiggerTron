// SettingsPanel — panel de ajustes (efectos, música, reiniciar juego y, dentro del juego, salir al taller)
// compartido por el taller y el juego.

import Phaser from "phaser";
import { t as tl } from "./I18n";
import { sfx } from "./Sfx";
import { save } from "./Upgrades";
import { progress } from "./Progress";
import { tut } from "./Tutorial";
import { leverLid } from "./LeverLid";
import { poki } from "./Poki";
import { easy } from "./EasyMode";
import { FONT, fs } from "./Fonts";
import { GAME_H, GAME_W, FULL_W } from "./Screen";

const W = GAME_W, H = GAME_H;
const CARD = 0x1a2230, EDGE = 0xa9bccf;
const txt = (size: number, color = "#ffffff", stroke = "#0a0e14") => ({
	fontFamily: FONT, fontStyle: "bold", fontSize: fs(size), color, stroke, strokeThickness: Math.round(size / 6)
});

export const SETTINGS_W = 250, SETTINGS_H = 288;
const QUIT_H = 62;   // alto extra del panel con el botón Salir

/** Alto del panel (más alto si lleva Salir). */
export const settingsH = (withQuit: boolean) => SETTINGS_H + (withQuit ? QUIT_H : 0);

/**
 * Crea el panel (oculto) centrado en (px, py). Devuelve show(v). Tocar fuera lo cierra.
 * onShow(v) avisa al abrir/cerrar (el juego lo usa para pausar).
 * onQuit: si se pasa, agrega el botón "Salir" debajo de Reiniciar (el juego lo usa para volver al taller).
 */
export function buildSettingsPanel(scene: Phaser.Scene, px: number, py: number, depth = 40, onShow?: (v: boolean) => void, onQuit?: () => void) {
	const PW = SETTINGS_W, PH = settingsH(!!onQuit);
	const panel = scene.add.container(px, py).setDepth(depth).setVisible(false);
	const pg = scene.add.graphics();
	pg.fillStyle(0x000000, 0.5); pg.fillRoundedRect(-PW / 2 + 4, -PH / 2 + 6, PW, PH, 20);
	pg.fillStyle(CARD, 1); pg.fillRoundedRect(-PW / 2, -PH / 2, PW, PH, 20);
	pg.lineStyle(3, EDGE, 0.8); pg.strokeRoundedRect(-PW / 2, -PH / 2, PW, PH, 20);
	panel.add(pg);
	const rows: { label: string; on: () => boolean; toggle: () => void }[] = [
		{ label: tl("Efectos"), on: () => !sfx.muted, toggle: () => sfx.toggleMute() },
		{ label: tl("Música"), on: () => !sfx.musicOff, toggle: () => sfx.toggleMusic() },
		// modo fácil (EasyMode.ts): tocar una gema la une sola con su igual
		{ label: tl("Modo fácil"), on: () => easy.on, toggle: () => { easy.toggle(); easy.markAsked(); poki.measure("settings", easy.on ? "easy_on" : "easy_off", "interact"); } },
	];
	const draws: (() => void)[] = [];
	rows.forEach((r, i) => {
		const y = -PH / 2 + 42 + i * 66;
		const lbl = scene.add.text(-PW / 2 + 22, y, r.label, txt(26)).setOrigin(0, 0.5);
		lbl.setScale(Math.min(1, 130 / lbl.width));   // que no pise el interruptor en otros idiomas
		const sw = scene.add.graphics().setPosition(PW / 2 - 56, y);
		const draw = () => {
			const on = r.on();
			sw.clear();
			sw.fillStyle(on ? 0x4cc864 : 0x3a4456, 1); sw.fillRoundedRect(-34, -18, 68, 36, 18);
			sw.fillStyle(0xffffff, 1); sw.fillCircle(on ? 16 : -16, 0, 14);
		};
		draw(); draws.push(draw);
		const hit = scene.add.zone(0, y, PW, 60).setInteractive({ useHandCursor: true });
		hit.on("pointerdown", () => { r.toggle(); draw(); sfx.play("click"); });
		panel.add([lbl, sw, hit]);
	});
	// reiniciar todo el juego (pide confirmación)
	const ry = SETTINGS_H / 2 - 42 - (PH - SETTINGS_H) / 2, RW = PW - 36;
	const rb = scene.add.graphics();
	rb.fillStyle(0x7a1c1c, 1); rb.fillRoundedRect(-RW / 2, ry - 24, RW, 48, 14);
	rb.fillStyle(0xd23a3a, 1); rb.fillRoundedRect(-RW / 2, ry - 24, RW, 42, 14);
	rb.lineStyle(3, 0x3a0a0a, 1); rb.strokeRoundedRect(-RW / 2, ry - 24, RW, 48, 14);
	const rt = scene.add.text(0, ry - 3, tl("Reiniciar juego"), txt(24)).setOrigin(0.5);
	rt.setScale(Math.min(1, 200 / rt.width));
	const rhit = scene.add.zone(0, ry, RW, 48).setInteractive({ useHandCursor: true });
	rhit.on("pointerdown", () => { sfx.play("click"); confirmReset(scene, () => show(false)); });
	panel.add([rb, rt, rhit]);
	// salir de la partida al taller (queda guardada para seguir donde estaba)
	if (onQuit) {
		const qy = PH / 2 - 42;
		const qb = scene.add.graphics();
		qb.fillStyle(0x2a3240, 1); qb.fillRoundedRect(-RW / 2, qy - 24, RW, 48, 14);
		qb.fillStyle(0x4a5568, 1); qb.fillRoundedRect(-RW / 2, qy - 24, RW, 42, 14);
		qb.lineStyle(3, 0x0a0e14, 1); qb.strokeRoundedRect(-RW / 2, qy - 24, RW, 48, 14);
		// puerta dibujada con flecha hacia afuera
		const ix = -RW / 2 + 30, iy = qy - 3;
		qb.lineStyle(4, 0xffffff, 1); qb.strokeRect(ix - 10, iy - 14, 16, 28);
		qb.fillStyle(0xffffff, 1); qb.fillRect(ix + 2, iy - 2, 16, 5);
		qb.fillTriangle(ix + 24, iy + 0.5, ix + 14, iy - 8, ix + 14, iy + 9);
		const qt = scene.add.text(12, qy - 3, tl("Salir"), txt(24)).setOrigin(0.5);
		qt.setScale(Math.min(1, 150 / qt.width));
		const qhit = scene.add.zone(0, qy, RW, 48).setInteractive({ useHandCursor: true });
		qhit.on("pointerdown", () => { sfx.play("click"); onQuit(); });
		panel.add([qb, qt, qhit]);
	}
	// tocar fuera cierra
	const back = scene.add.zone(W / 2, H / 2, FULL_W, H).setDepth(depth - 1).setInteractive();
	back.input!.enabled = false;
	const show = (v: boolean) => {
		onShow?.(v);   // antes del tween de apertura (el juego pausa sus tweens al abrir)
		panel.setVisible(v); back.input!.enabled = v;
		if (v) {
			draws.forEach(d => d());
			pop(scene, panel, 140);
		}
	};
	back.on("pointerdown", () => show(false));
	return { show, visible: () => panel.visible };
}

/** "¿Seguro?": Sí borra todo el progreso (monedas, tienda, partida, tutorial) y empieza de cero en el mundo 1. El sonido se conserva. */
export function confirmReset(scene: Phaser.Scene, onNo?: () => void) {
	const veil = scene.add.rectangle(W / 2, H / 2, FULL_W, H, 0x000000, 0.75).setDepth(300).setInteractive();
	const box = scene.add.container(W / 2, H / 2).setDepth(301);
	const BW = 480, BH = 300;
	const g = scene.add.graphics();
	g.fillStyle(0x000000, 0.5); g.fillRoundedRect(-BW / 2 + 5, -BH / 2 + 8, BW, BH, 26);
	g.fillStyle(CARD, 1); g.fillRoundedRect(-BW / 2, -BH / 2, BW, BH, 26);
	g.lineStyle(4, 0xd23a3a, 1); g.strokeRoundedRect(-BW / 2, -BH / 2, BW, BH, 26);
	const t1 = scene.add.text(0, -92, tl("¿Seguro?"), txt(48)).setOrigin(0.5);
	const t2 = scene.add.text(0, -26, tl("Se borra todo: monedas, mejoras,\nbrocas, pinturas y mundos."), txt(22, "#cfd9e6")).setOrigin(0.5).setAlign("center");
	box.add([g, t1, t2]);
	const close = () => { veil.destroy(); box.destroy(); };
	const btn = (x: number, label: string, face: number, lip: number, cb: () => void) => {
		const b = scene.add.graphics();
		b.fillStyle(lip, 1); b.fillRoundedRect(-90, -32, 180, 70, 18);
		b.fillStyle(face, 1); b.fillRoundedRect(-90, -32, 180, 62, 18);
		b.lineStyle(3, 0x0a0e14, 1); b.strokeRoundedRect(-90, -32, 180, 70, 18);
		const t = scene.add.text(0, -2, label, txt(32)).setOrigin(0.5);
		const c = scene.add.container(x, 86, [b, t]).setSize(180, 70).setInteractive({ useHandCursor: true });
		c.on("pointerdown", cb);
		box.add(c);
	};
	btn(-110, tl("No"), 0x4a5568, 0x2a3240, () => { sfx.play("click"); close(); onNo?.(); });
	btn(110, tl("Sí"), 0xd23a3a, 0x7a1c1c, () => {
		sfx.play("nope");
		progress.setSource(null);
		poki.measure("settings", "restart", "interact");
		save.reset(); progress.reset(); tut.reset(); leverLid.reset();
		scene.input.enabled = false;
		poki.commercialBreak().then(() => {
			if (!scene.scene.isActive() && !scene.scene.isPaused()) return;
			scene.tweens.resumeAll();
			scene.cameras.main.fadeOut(300, 0, 0, 0);
			// ojo: hay que pasar un objeto nuevo; con undefined Phaser reusa los datos del arranque anterior (el mundo viejo)
			scene.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => scene.scene.start("DigTest", {}));
		});
	});
	pop(scene, box, 160);
}

/** Aparece con un pequeño rebote; si los tweens de la escena están en pausa (juego pausado), aparece directo. */
function pop(scene: Phaser.Scene, obj: Phaser.GameObjects.Container, ms: number) {
	if ((scene.tweens as unknown as { paused: boolean }).paused) { obj.setScale(1).setAlpha(1); return; }
	obj.setScale(0.85).setAlpha(0);
	scene.tweens.add({ targets: obj, scale: 1, alpha: 1, duration: ms, ease: "Back.easeOut" });
}
