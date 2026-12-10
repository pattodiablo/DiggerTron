import "./phaser-global";
import Phaser from "phaser";
import Level from "./scenes/Level";
import preloadAssetPackUrl from "../static/assets/preload-asset-pack.json";
import Preload from "./scenes/Preload";
import DigTest from "./scenes/DigTest";
import Garage from "./scenes/Garage";
import { loadGameFonts } from "./scenes/Fonts";
import { poki } from "./scenes/Poki";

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
		width: 720,
		height: 1280,
		backgroundColor: "#2f2f2f",
		scale: {
			mode: Phaser.Scale.ScaleModes.FIT,
			autoCenter: Phaser.Scale.Center.CENTER_BOTH
		},
		scene: [Boot, Preload, Level, Garage, DigTest]
	});

	game.scene.start("Boot");
});