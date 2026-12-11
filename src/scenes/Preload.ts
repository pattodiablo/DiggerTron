
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { poki } from "./Poki";
import assetPackUrl from "../../static/assets/asset-pack.json";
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

	// Loader de DiggerTron: fondo de tiles de roca que sube (como si excaváramos) y barra al centro.
	// Nota: no usa editorCreate() (ese diseño era para 1280×720); todo se arma aquí en código.

	private bg!: Phaser.GameObjects.TileSprite;
	private barFill!: Phaser.GameObjects.Graphics;
	private pctText!: Phaser.GameObjects.Text;
	private title!: Phaser.GameObjects.Text;
	private target = 0;
	private shown = 0;
	private finishing = false;
	private finishT = 0;
	private inSplash = false;

	private readonly BAR_W = 460;
	private readonly BAR_H = 34;

	preload() {

		this.buildLoader();

		this.load.pack("asset-pack", assetPackUrl);

		this.load.on("progress", (value: number) => {
			this.target = value;
			this.shown = Math.max(this.shown, value * 0.9);   // durante la carga (sin update) se dibuja directo
			this.drawBar();
		});
	}

	create() {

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

		if (this.inSplash) return;

		this.bg.tilePositionY += delta * 0.09;
		this.title.setY(470 + Math.sin(this.time.now / 300) * 4);

		this.shown += (this.target - this.shown) * Math.min(1, delta / 140);
		this.drawBar();

		if (this.finishing) {
			this.finishT += delta;
			if (this.finishT > 900 && this.shown > 0.995) {
				this.finishing = false;
				this.cameras.main.fadeOut(300, 0, 0, 0);
				this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.showSplash());
			}
		}
	}

	/** Arranca el juego: retoma la partida guardada (excavando o en el taller) o empieza una nueva. */
	private startGame() {
		poki.loadingFinished();
		const snap = progress.load(PROGRESS_LIMITS);
		if (snap?.stage === "garage") this.scene.start("Garage", { ...snap.carry, coins: save.get().coins });
		else if (snap?.stage === "dig") this.scene.start("DigTest", { resume: snap.dig });
		else this.scene.start("DigTest", {});
	}

	// Pantalla "by Weveana": breve (≈1,8 s), se salta con un toque o una tecla.
	private showSplash() {

		const W = this.scale.width, H = this.scale.height;
		const cam = this.cameras.main;

		if (!this.textures.exists("weveanaLogo")) { this.startGame(); return; }

		this.inSplash = true;
		this.children.removeAll(true);
		cam.setBackgroundColor(0x141216);

		this.add.text(W / 2, H / 2 - 150, "by", {
			fontFamily: FONT, fontSize: fs(44), color: "#d8d2cc"
		}).setOrigin(0.5);

		const logo = this.add.image(W / 2, H / 2, "weveanaLogo").setOrigin(0.5);
		logo.setScale(Math.min(1, (W * 0.72) / logo.width));

		let done = false;
		const go = () => {
			if (done) return;
			done = true;
			cam.fadeOut(250, 0, 0, 0);
			cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.startGame());
		};

		cam.fadeIn(350, 0, 0, 0);
		this.time.delayedCall(1800, go);
		this.input.once("pointerdown", go);
		this.input.keyboard?.once("keydown", go);
	}

	private buildLoader() {

		const W = this.scale.width, H = this.scale.height;
		this.cameras.main.setBackgroundColor(0x1d1a1f);

		// tile de roca en pixel art (80×80, "pixeles" de 4 px)
		if (!this.textures.exists("loaderTile")) {
			const tex = this.textures.createCanvas("loaderTile", 80, 80)!;
			const ctx = tex.getContext();
			const rng = new Phaser.Math.RandomDataGenerator(["loader"]);
			const P = 4, N = 20;
			const base = ["#3a343c", "#332e35", "#433c46"];
			for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
				ctx.fillStyle = base[rng.between(0, 2)];
				ctx.fillRect(x * P, y * P, P, P);
			}
			// piedras: forma redondeada, luz arriba-izquierda y contorno oscuro
			const stones = [[3, 3, 5, 4], [12, 2, 4, 3], [9, 10, 6, 5], [1, 13, 4, 4], [15, 14, 3, 3]];
			for (const [cx, cy, rx, ry] of stones) {
				for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
					const d = (x * x) / (rx * rx) + (y * y) / (ry * ry);
					if (d > 1) continue;
					const edge = d > 0.7;
					const light = -x / rx * 0.6 - y / ry * 0.9;
					ctx.fillStyle = edge ? "#26222a" : light > 0.5 ? "#c4c6d0" : light > 0 ? "#9a9daa" : "#6b6e7a";
					ctx.fillRect(((cx + x + N) % N) * P, ((cy + y + N) % N) * P, P, P);
				}
			}
			tex.refresh();
			tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
		}
		this.bg = this.add.tileSprite(0, 0, W, H, "loaderTile").setOrigin(0, 0);

		// oscurecer el centro un poco para que se lea
		this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.35);
		this.add.rectangle(W / 2, 600, 560, 300, 0x000000, 0.45).setRounded(28);

		this.title = this.add.text(W / 2, 470, "DIGGERTRON", {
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

		this.shown = 0; this.target = 0; this.finishing = false; this.inSplash = false;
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
		this.pctText.setText(`Cargando… ${Math.round(this.shown * 100)}%`);
	}

	/* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
