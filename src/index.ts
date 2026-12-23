import "./phaser-global";
import Phaser from "phaser";
import Level from "./scenes/Level";
import preloadAssetPackUrl from "../static/assets/preload-asset-pack.json";
import Preload from "./scenes/Preload";
import { ArtLoader } from "./scenes/LazyArt";
import DigTest from "./scenes/DigTest";
import Garage from "./scenes/Garage";
import Demo from "./scenes/Demo";
import { loadGameFonts } from "./scenes/Fonts";
import { poki } from "./scenes/Poki";
import { GAME_H, VIEW_W, WIDE, fitViewW } from "./scenes/Screen";
import { installGfxCache, flushGfxCache, installTextGuards } from "./scenes/Perf";
import { installPhaserFixes, watchContext } from "./scenes/Robust";
import { keepSmooth } from "./scenes/Smooth";

// Pérdida de contexto WebGL, audio interrumpido y memoria de video (scenes/Robust.ts).
installPhaserFixes();

// Rendimiento (scenes/Perf.ts): paneles y marcos fijos se dibujan una vez en textura, y los textos
// solo se re-dibujan cuando cambian de verdad.
installGfxCache();
installTextGuards();

class Boot extends Phaser.Scene {

    constructor() {
        super("Boot");
    }

    preload() {

        this.load.pack("pack", preloadAssetPackUrl);
    }

    create() {

       this.scene.start("Preload");
    }
}

window.addEventListener('load', async function () {

	// La fuente Geo tiene que estar lista antes de que Phaser dibuje cualquier texto.
	await Promise.all([loadGameFonts(), poki.init()]);

	const game = new Phaser.Game({
		// 720 de ancho de juego; el alto se estira en móviles alargados y el ancho en pantallas anchas (scenes/Screen.ts)
		width: VIEW_W,
		height: GAME_H,
		backgroundColor: "#2f2f2f",
		// Phaser mide su contenedor #game (no el body): en iOS, con el body como padre,
		// usa una altura 100vh que incluye la barra de Safari y corta la parte de abajo.
		parent: "game",
		// el juego no usa stencil: sin él, cada panel horneado ocupa la mitad de memoria de video
		render: { stencil: false },
		scale: {
			expandParent: false,
			mode: Phaser.Scale.ScaleModes.FIT,
			autoCenter: Phaser.Scale.Center.CENTER_BOTH
		},
		scene: [Boot, Preload, Level, Garage, DigTest, Demo, ArtLoader]
	});

	game.events.on(Phaser.Core.Events.POST_RENDER, flushGfxCache);
	game.events.once(Phaser.Core.Events.READY, () => watchContext(game));
	game.events.once(Phaser.Core.Events.POST_RENDER, () => keepSmooth(game));   // teléfonos que no dan los FPS (scenes/Smooth.ts)
	game.scene.start("Boot");
	if (process.env.NODE_ENV === "development") (window as any).__game = game;   // pruebas: saltar de mundo desde la consola

	// Reajustar en cuanto cambia el alto visible (barras del navegador, giro, iframe).
	// En pantallas anchas el lienzo además sigue el ancho del contenedor (p. ej. pantalla completa en Poki).
	const refit = () => {
		const vw = WIDE ? fitViewW() : 0;
		if (vw && vw !== game.scale.width) game.scale.setGameSize(vw, GAME_H);
		game.scale.refresh();
	};
	window.visualViewport?.addEventListener("resize", refit);
	const holder = document.getElementById("game");
	if (holder && "ResizeObserver" in window) {
		new ResizeObserver(refit).observe(holder);
	}
});