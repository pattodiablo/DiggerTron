
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { t as tl } from "./I18n";
import { poki } from "./Poki";
import { sectionsFor, queueSections, markLoaded } from "./LazyArt";
import assetPackUrl from "../../static/assets/asset-pack.json";
import { daily } from "./Daily";
import { progress } from "./Progress";
import { save } from "./Upgrades";
import { PROGRESS_LIMITS } from "./DigTest";
import { FONT, fs } from "./Fonts";
/* END-USER-IMPORTS */

export default class Preload extends Phaser.Scene {

	constructor() {
		super("Preload");

		/* START-USER-CTR-CODE */
		// Write your code here.
		/* END-USER-CTR-CODE */
	}

	editorCreate(): void {

		// guapen
		const guapen = this.add.image(505.0120544433594, 360, "guapen");
		guapen.scaleX = 0.32715486817515643;
		guapen.scaleY = 0.32715486817515643;

		// progressBar
		const progressBar = this.add.rectangle(553.0120849609375, 361, 256, 20);
		progressBar.setOrigin(0, 0);
		progressBar.isFilled = true;
		progressBar.fillColor = 14737632;

		// progressBarBg
		const progressBarBg = this.add.rectangle(553.0120849609375, 361, 256, 20);
		progressBarBg.setOrigin(0, 0);
		progressBarBg.fillColor = 14737632;
		progressBarBg.isStroked = true;

		// loadingText
		const loadingText = this.add.text(552.0120849609375, 329, "", {});
		loadingText.text = "Loading...";
		loadingText.setStyle({ "color": "#e0e0e0", "fontFamily": FONT, "fontSize": fs(20) });

		this.progressBar = progressBar;

		this.events.emit("scene-awake");
	}

	private progressBar!: Phaser.GameObjects.Rectangle;

	/* START-USER-CODE */

	// Loader de MergeTron: fondo negro, título y barra al centro, "by Weveana" chico abajo.
	// Nota: no usa editorCreate() (ese diseño era para 1280×720); todo se arma aquí en código.

	private barFill!: Phaser.GameObjects.Graphics;
	private pctText!: Phaser.GameObjects.Text;
	private title!: Phaser.GameObjects.Text;
	private target = 0;
	private shown = 0;
	private finishing = false;
	private finishT = 0;

	private startWorld = 1;
	private firstArt: string[] = [];

	/** Mundo de la partida guardada (en el taller: el que viene), o 1. */
	private savedWorld(): number {
		try {
			const snap = progress.load(PROGRESS_LIMITS);
			return snap?.stage === "garage" ? snap.carry.world : snap?.stage === "dig" ? snap.dig.world : 1;
		} catch { return 1; }
	}

	private readonly BAR_W = 460;
	private readonly BAR_H = 34;

	preload() {

		this.buildLoader();

		this.load.pack("asset-pack", assetPackUrl);
		// arte de enemigos: solo el del mundo con el que se arranca; el resto baja después en segundo plano (LazyArt.ts)
		this.startWorld = this.savedWorld();
		this.firstArt = sectionsFor(this.startWorld);
		queueSections(this.load, this.firstArt);

		this.load.on("progress", (value: number) => {
			this.target = value;
			this.shown = Math.max(this.shown, value * 0.9);   // durante la carga (sin update) se dibuja directo
			this.drawBar();
		});
	}

	create() {

		markLoaded(this.firstArt);
		this.scene.launch("ArtLoader", { world: this.startWorld });

		if (process.env.NODE_ENV === "development") {

			const start = new URLSearchParams(location.search).get("start");

			if (start) {

				console.log(`Development: jump to ${start}`);
				this.scene.start(start);

				return;
			}
		}

		// la carga terminó: dejamos que la barra llegue a 100 % y pasamos al juego con un fundido
		this.target = 1;
		this.finishing = true;
		this.finishT = 0;
	}

	update(_time: number, delta: number) {

		if (!this.title) return;

		this.title.setY(470 + Math.sin(this.time.now / 300) * 4);

		this.shown += (this.target - this.shown) * Math.min(1, delta / 140);
		this.drawBar();

		if (this.finishing) {
			this.finishT += delta;
			if (this.finishT > 900 && this.shown > 0.995) {
				this.finishing = false;
				this.cameras.main.fadeOut(300, 0, 0, 0);
				this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.startGame());
			}
		}
	}

	/** Arranca el juego: retoma la partida guardada (excavando o en el taller) o empieza una nueva. */
	private startGame() {
		poki.loadingFinished();
		const snap = progress.load(PROGRESS_LIMITS);
		// premios por volver (Daily.ts): con cofre del día o monedas de ausencia se pasa primero por el taller
		const sv = save.get();
		const newPlayer = !snap && sv.coins === 0 && Object.values(sv.lv).every(v => v === 0) && sv.ownedPaints.length === 1 && sv.ownedBits.length === 1;
		const world = snap?.stage === "garage" ? snap.carry.world : snap?.stage === "dig" ? snap.dig.world : 1;
		const { offline } = daily.start(world, newPlayer);
		if (snap?.stage === "garage") this.scene.start("Garage", { ...snap.carry, coins: save.get().coins, offline });
		else if (daily.available() || offline > 0) this.scene.start("Garage", { welcome: true, resume: snap?.stage === "dig" ? snap.dig : null, offline });
		else if (snap?.stage === "dig") this.scene.start("DigTest", { resume: snap.dig });
		else this.scene.start("DigTest", {});
	}

	private buildLoader() {

		const W = this.scale.width, H = this.scale.height;
		this.cameras.main.setBackgroundColor(0x000000);

		// "by Weveana" chico, centrado abajo (el logo viene en el pack del Boot)
		if (this.textures.exists("weveanaLogo")) {
			const logo = this.add.image(W / 2, H - 90, "weveanaLogo").setOrigin(0.5);
			logo.setScale(170 / logo.width);
			this.add.text(W / 2, logo.y - logo.displayHeight / 2 - 8, "by", {
				fontFamily: FONT, fontSize: fs(22), color: "#a8a2a0"
			}).setOrigin(0.5, 1);
		}

		this.title = this.add.text(W / 2, 470, "MergeTron", {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(64), color: "#f2c94c", stroke: "#3a2a05", strokeThickness: 10
		}).setOrigin(0.5);

		// barra de carga
		const bx = W / 2 - this.BAR_W / 2, by = 600;
		const frame = this.add.graphics();
		frame.fillStyle(0x0f0d10, 1);
		frame.fillRoundedRect(bx - 6, by - 6, this.BAR_W + 12, this.BAR_H + 12, 14);
		frame.lineStyle(3, 0xf2c94c, 0.8);
		frame.strokeRoundedRect(bx - 6, by - 6, this.BAR_W + 12, this.BAR_H + 12, 14);
		this.barFill = this.add.graphics();

		this.pctText = this.add.text(W / 2, by + this.BAR_H + 34, "", {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(24), color: "#ffffff"
		}).setOrigin(0.5);

		this.shown = 0; this.target = 0; this.finishing = false;
		this.drawBar();
	}

	private drawBar() {

		if (!this.barFill) return;
		const W = this.scale.width;
		const bx = W / 2 - this.BAR_W / 2, by = 600;
		const w = Math.max(0, Math.min(1, this.shown)) * this.BAR_W;
		const g = this.barFill;
		g.clear();
		if (w > 4) {
			g.fillStyle(0xe07a1f, 1);
			g.fillRoundedRect(bx, by, w, this.BAR_H, 10);
			g.fillStyle(0xf2c94c, 1);
			g.fillRoundedRect(bx, by, w, this.BAR_H * 0.55, { tl: 10, tr: 10, bl: 0, br: 0 });
			// rayas que avanzan, como la broca
			g.fillStyle(0xffffff, 0.18);
			const off = (this.time ? this.time.now / 12 : 0) % 28;
			for (let x = bx - 28 + off; x < bx + w - 26; x += 28) {
				if (x < bx) continue;
				g.fillTriangle(x, by + this.BAR_H, x + 12, by, x + 24, by);
			}
		}
		this.pctText.setText(`${tl("Cargando…")} ${Math.round(this.shown * 100)}%`);
	}

	/* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
