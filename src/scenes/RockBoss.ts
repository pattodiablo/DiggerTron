import Phaser from "phaser";

/**
 * Jefe rocoso (bicho de roca) para los jefes rojos de media profundidad.
 *
 * Arte: arte/jefeRocoso1.aseprite → static/assets/jefes/jefeRocoso.png (arte/exportar_jefe_rocoso.py),
 * cargado en el asset-pack con la clave ROCK_BOSS_TEX. Si la textura no existe, los jefes siguen
 * siendo rocas rojas como antes.
 *
 * Todo se anima por código sobre una sola imagen:
 * - respiración (escala suave, se pausa durante los golpes),
 * - grietas naranjas (píxeles naranjas del arte) que laten y brillan más cuanto menos vida le queda,
 * - temblor y destello blanco al recibir toques / golpes en el punto débil,
 * - parpadeo de color mientras el taladro lo muele (rojo en fase roja, verde en fase verde),
 * - las grietas de punto débil aparecen sobre las grietas naranjas del arte,
 * - al romperse se parte en trozos que salen volando.
 *
 * Variante "araña de roca" (arte/aranaRoca.jpg → arte/exportar_arana_roca.py): además del cuerpo,
 * cada pata es un trozo aparte que gira sobre su rodilla, así camina en el sitio, se agita cuando
 * el taladro la muele y patalea al recibir golpes. Sus ojos naranjas brillan con las grietas.
 */
export const ROCK_BOSS_TEX = "rockBoss";
export const ROCK_SPIDER_TEX = "rockSpider";               // araña completa
export const ROCK_SPIDER_BODY = "rockSpiderBody";          // solo cuerpo (mismo lienzo)
export const ROCK_SPIDER_LEGS = "rockSpiderLegs";          // solo patas (mismo lienzo) + json con cada pata
// tardígrado de roca (arte/tardigradoRoca.png, mismo script con radio 14): igual que la araña
export const ROCK_TARDI_TEX = "rockTardigrade", ROCK_TARDI_BODY = "rockTardigradeBody", ROCK_TARDI_LEGS = "rockTardigradeLegs";
// dragón de roca (arte de Pat, arte/dragonRoca.png → arte/exportar_dragon_roca.py): GUARDIÁN de los mundos "Tierra Firme".
// Sus "patas" son las alas (aletean) y la cola (se mece); ver LegInfo.mode.
export const ROCK_DRAGON_TEX = "rockDragon", ROCK_DRAGON_BODY = "rockDragonBody", ROCK_DRAGON_LEGS = "rockDragonLegs";
// mundo 2 "Valle de Ceniza" (arte de Pat, arte/exportar_jefes_mundo2.py): gólem dorado = jefe de roca (brazos aparte),
// volcán = guardián. DigTest les da su mecánica según tagOf(): "golem" calienta el doble, "volcano" escupe lava al tablero.
export const ROCK_GOLEM_TEX = "rockGolem", ROCK_GOLEM_BODY = "rockGolemBody", ROCK_GOLEM_LEGS = "rockGolemLegs";
export const ROCK_VOLCANO_TEX = "rockVolcano";
// mundo 3 "Cuevas de Cristal": reina de cristal = guardián (escudo de facetas, ver DigTest)
export const ROCK_QUEEN_TEX = "rockQueen";
// era Marshmallow, "Nubes de Malvavisco": torta con velas = guardián (lanza granizo de azúcar al casco, ver DigTest)
export const ROCK_CAKE_TEX = "rockCake";
// osito de malvavisco = jefe de roca de Nubes de Malvavisco: blandito, la broca casi no le hace nada y los toques valen doble
export const ROCK_BEAR_TEX = "rockBear";
/** Enemigos de una sola imagen recortados de las hojas de Pat (static/assets/jefes/<nombre>.png). */
export const SHEET_TEX = (name: string) => "rk_" + name;
/** Corazón del planeta (mundo 13): una textura por fase (provisional, arte/generar_corazon_provisional.py). */
export const ROCK_HEART_TEX = (phase: number) => "rockHeart" + phase;
// cangrejo de cuarzo = jefe de roca del mundo 3; sus dos patas de arriba son pinzas (mode "claw") que se rompen con un toque
export const ROCK_CRAB_TEX = "rockCrab", ROCK_CRAB_BODY = "rockCrabBody", ROCK_CRAB_LEGS = "rockCrabLegs";
const PIECE_COLS = 4, PIECE_ROWS = 7;
/** las pinzas de cuarzo brillan: van sobre la oscuridad de la profundidad (5.5), para que se vean al lado de la broca */
const CLAW_DEPTH = 5.58;

interface LegInfo { x: number; y: number; w: number; h: number; px: number; py: number; side: number; mode?: "wing" | "tail" | "arm" | "claw";
	/** punta de la pata (px del arte), para las pinzas */
	tx?: number; ty?: number }

interface BossKind {
	tex: string;          // arte completo: medidas, grietas y trozos
	bodyTex?: string;     // si hay patas animadas: lo que se ve como imagen principal
	legsTex?: string;     // patas (con el json de la misma clave)
	bodyW: number;        // ancho en pantalla del bicho con patas (sin márgenes transparentes)
	/** qué píxel del arte es grieta (por defecto: naranja sobre piedra gris) */
	crack?: (r: number, g: number, b: number) => boolean;
	/** grietas solo sobre el cuerpo (las de las piezas que se mueven quedarían fuera de lugar) */
	bodyCracks?: boolean;
	/** sin brillo de grietas (las grietas solo marcan dónde salen los puntos débiles) */
	noGlow?: boolean;
	/** jefe propio de un paisaje (índice en WORLDS: 0 Tierra Firme, 1 Valle de Ceniza…); sin theme, entra en el turno general */
	theme?: number;
	/** dónde choca la broca, en fracción del alto del arte (por defecto la primera fila ancha); lo de arriba queda detrás del taladro */
	topAt?: number;   // fila del arte (0..1) que queda en el punto de choque: sube el dibujo para que la cara se vea sobre el tablero (Pat, 23 dic); la colisión no cambia
	/** sin el tinte cálido/verdoso de las fases: los colores del arte tal cual (solo parpadea al molerlo) */
	trueColors?: boolean;
	/** mecánica especial para DigTest */
	tag?: string;
	/** otras texturas que tienen que estar cargadas (p. ej. las fases del Corazón) */
	needs?: string[];
}
const greyCrack = (r: number, g: number, b: number) => r > 150 && r - b > 90 && r > g + 30;

interface Parts {
	legs: { img: Phaser.GameObjects.Image; info: LegInfo; phase: number; broken?: boolean }[];
	glow: Phaser.GameObjects.Image;
	white: Phaser.GameObjects.Image;
	phase: number;
	flash: number; flashAt: number;
	shake: number; shakeUntil: number;
}

/** Lo que este módulo necesita de una roca de DigTest. */
export interface BossRockLike {
	img: Phaser.GameObjects.Image; crack: Phaser.GameObjects.Image;
	hp: number; maxHp: number; green: boolean; hitT: number; scale: number;
}

/** Un tipo de jefe rocoso (bicho o araña). */
class RockBossKind {
	private parts = new Map<Phaser.GameObjects.Image, Parts>();
	private cracks: { x: number; y: number }[] = [];   // píxeles naranjas, en px del arte
	private pieces: { name: string; cx: number; cy: number }[] = [];
	private w = 0; private h = 0; private headTop = 0; private contentW = 0;

	private legs: LegInfo[] = [];
	private glowTex: string; private piecesTex: string;

	constructor(private scene: Phaser.Scene, private kind: BossKind) {
		this.glowTex = kind.tex + "_glow";
		this.piecesTex = kind.tex + "_pieces";   // misma imagen, con un frame por trozo (no se tocan los frames del arte)
		this.bake();
	}

	/** Con la carga diferida (LazyArt.ts) el arte puede llegar después: se prepara la primera vez que se lo pide ya cargado. */
	get available() { if (this.w === 0) this.bake(); return this.w > 0; }
	get theme() { return this.kind.theme; }
	get tag() { return this.kind.tag; }

	/** Escala para que el bicho ocupe bodyW px de ancho (patas sobre las paredes del canal). */
	get scale() { return this.kind.bodyW / Math.max(1, this.contentW); }

	isBoss(img: Phaser.GameObjects.Image) { return this.parts.has(img); }

	/** Lee el arte una vez: grietas naranjas, máscara de brillo, cabeza y trozos para romperlo. */
	private bake() {
		const tm = this.scene.textures;
		const K = this.kind;
		if (!tm.exists(K.tex)) return;
		if (K.legsTex && (!K.bodyTex || !tm.exists(K.bodyTex) || !tm.exists(K.legsTex) || !this.scene.cache.json.exists(K.legsTex))) return;
		if (K.needs && !K.needs.every(n => tm.exists(n))) return;
		const tex = tm.get(K.tex);
		const GLOW_TEX = this.glowTex, PIECES_TEX = this.piecesTex;
		const src = tex.getSourceImage() as HTMLImageElement;
		const w = src.width, h = src.height;
		const cv = document.createElement("canvas");
		cv.width = w; cv.height = h;
		const c2 = cv.getContext("2d", { willReadFrequently: true })!;
		c2.drawImage(src, 0, 0);
		const d = c2.getImageData(0, 0, w, h).data;
		const a = (x: number, y: number) => d[(y * w + x) * 4 + 3];
		let minX = w, maxX = -1;
		this.headTop = -1;
		this.cracks = [];
		for (let y = 0; y < h; y++) {
			let n = 0;
			for (let x = 0; x < w; x++) {
				const i = (y * w + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
				if (!d[i + 3]) continue;
				n++; minX = Math.min(minX, x); maxX = Math.max(maxX, x);
				if ((K.crack ?? greyCrack)(r, g, b)) this.cracks.push({ x, y });
			}
			if (this.headTop < 0 && n > 20) this.headTop = y;   // primera fila "gorda": la cabeza (encima solo antenas)
		}
		this.w = w; this.h = h;
		this.contentW = maxX - minX + 1;
		if (this.headTop < 0) this.headTop = 0;
		if (K.topAt !== undefined) this.headTop = Math.round(h * K.topAt);

		// trozos para el estallido (solo celdas con algo pintado)
		this.pieces = [];
		if (tm.exists(PIECES_TEX)) tm.remove(PIECES_TEX);
		const ptex = tm.addImage(PIECES_TEX, src)!;
		ptex.setFilter(Phaser.Textures.FilterMode.NEAREST);
		const cw = Math.ceil(w / PIECE_COLS), ch = Math.ceil(h / PIECE_ROWS);
		for (let j = 0; j < PIECE_ROWS; j++) for (let i = 0; i < PIECE_COLS; i++) {
			const x0 = i * cw, y0 = j * ch, x1 = Math.min(w, x0 + cw), y1 = Math.min(h, y0 + ch);
			let filled = 0;
			for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (a(x, y)) filled++;
			if (filled < 25) continue;
			const name = `piece${i}_${j}`;
			ptex.add(name, 0, x0, y0, x1 - x0, y1 - y0);
			this.pieces.push({ name, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
		}
		tex.setFilter(Phaser.Textures.FilterMode.NEAREST);

		// patas animadas: un frame por pata; la "cabeza" la marca el cuerpo (las patas delanteras sobresalen)
		this.legs = [];
		if (K.legsTex && K.bodyTex) {
			const data = this.scene.cache.json.get(K.legsTex) as { legs: LegInfo[] } | undefined;
			const ltex = tm.get(K.legsTex);
			ltex.setFilter(Phaser.Textures.FilterMode.NEAREST);
			tm.get(K.bodyTex).setFilter(Phaser.Textures.FilterMode.NEAREST);
			(data?.legs ?? []).forEach((L, i) => {
				const name = `leg${i}`;
				if (!ltex.has(name)) ltex.add(name, 0, L.x, L.y, L.w, L.h);
				this.legs.push(L);
			});
			const bsrc = tm.get(K.bodyTex).getSourceImage() as HTMLImageElement;
			c2.clearRect(0, 0, w, h);
			c2.drawImage(bsrc, 0, 0);
			const bd = c2.getImageData(0, 0, w, h).data;
			for (let y = 0; y < h; y++) {
				let n = 0;
				for (let x = 0; x < w; x++) if (bd[(y * w + x) * 4 + 3]) n++;
				if (n > 6) { this.headTop = y; break; }
			}
			if (K.bodyCracks) this.cracks = this.cracks.filter(p => bd[(p.y * w + p.x) * 4 + 3] > 0);
		}

		// brillo: cada píxel naranja con un halo de 1 px
		if (tm.exists(GLOW_TEX)) tm.remove(GLOW_TEX);
		const glow = tm.createCanvas(GLOW_TEX, w, h)!;
		const g = glow.getContext();
		if (K.noGlow) g.globalAlpha = 0;
		g.fillStyle = "rgba(255,110,20,0.45)";
		for (const p of this.cracks) g.fillRect(p.x - 1, p.y - 1, 3, 3);
		g.fillStyle = "rgb(255,215,110)";
		for (const p of this.cracks) g.fillRect(p.x, p.y, 1, 1);
		glow.refresh();
		glow.setFilter(Phaser.Textures.FilterMode.NEAREST);
	}

	/** Convierte una roca roja recién creada en el bicho. Devuelve las filas que ocupa por debajo de su fila. */
	dress(img: Phaser.GameObjects.Image, rowPx: number) {
		const oy = this.headTop / this.h;
		const K = this.kind, mainTex = K.bodyTex && this.legs.length ? K.bodyTex : K.tex;
		img.setTexture(mainTex).setOrigin(0.5, oy).setScale(this.scale).clearTint();
		if (this.legs.length) img.setFlipX(false);   // la araña es simétrica; volteada, las patas quedaban mal puestas
		const legs = this.legs.map((L, i) => {
			const li = this.scene.add.image(img.x, img.y, K.legsTex!, `leg${i}`)
				.setOrigin((L.px - L.x) / L.w, (L.py - L.y) / L.h).setDepth(L.mode === "claw" ? CLAW_DEPTH : img.depth - 0.02);
			// paso alterno: patas 1 y 3 de un lado con 2 y 4 del otro
			return { img: li, info: L, phase: ((i + (L.side > 0 ? 1 : 0)) % 2) * Math.PI };
		});
		const glow = this.scene.add.image(img.x, img.y, this.glowTex).setOrigin(0.5, oy).setDepth(img.depth + 0.05)
			.setBlendMode(Phaser.BlendModes.ADD);
		const white = this.scene.add.image(img.x, img.y, mainTex).setOrigin(0.5, oy).setDepth(img.depth + 0.06)
			.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL).setAlpha(0);
		const parts: Parts = { legs, glow, white, phase: Math.random() * 6, flash: 0, flashAt: 0, shake: 0, shakeUntil: 0 };
		this.parts.set(img, parts);
		img.once(Phaser.GameObjects.Events.DESTROY, () => {
			glow.destroy(); white.destroy(); legs.forEach(l => l.img.destroy()); this.parts.delete(img); this.mood.delete(img);
		});
		return Math.ceil(img.displayHeight * (1 - oy) / rowPx);
	}

	/** Ánimo del enemigo puesto por su truco (DigTest): tinte y aplastado en y (1 = normal). */
	mood = new Map<Phaser.GameObjects.Image, { tint: number; sy: number }>();

	/** Cada frame, después de que DigTest colocó la imagen. */
	update(r: BossRockLike, time: number) {
		const p = this.parts.get(r.img);
		if (!p) return;
		const img = r.img;
		r.crack.setAlpha(0);    // las grietas genéricas no van sobre el bicho: brillan las suyas
		// temblor al recibir golpes
		if (time < p.shakeUntil) img.x += Phaser.Math.FloatBetween(-p.shake, p.shake);
		// respiración (sin pisar el aplastón de los toques)
		if (!this.scene.tweens.isTweening(img)) {
			const s = Math.sin(time / 520 + p.phase);
			img.setScale(r.scale * (1 + 0.012 * s), r.scale * (1 + 0.028 * s) * (this.mood.get(img)?.sy ?? 1));
		}
		// color: fase roja algo cálida, fase verde verdosa; parpadea mientras lo muelen
		const grinding = time - r.hitT < 110;
		const blink = grinding && Math.floor(time / 90) % 2 === 1;
		const mood = this.mood.get(img);
		if (mood && !blink) img.setTint(mood.tint);
		else if (this.kind.trueColors) img.setTint(blink ? (r.green ? 0xc8ffcc : 0xffc8bc) : 0xffffff);
		else img.setTint(r.green ? (blink ? 0x8fe39c : 0xc8ffcc) : (blink ? 0xff9a88 : grinding ? 0xffc8bc : 0xffe6de));
		// grietas: laten y brillan más cuanta menos vida
		const lost = 1 - Math.max(0, r.hp / r.maxHp);
		const pulse = 0.5 + 0.5 * Math.sin(time / (260 - 120 * lost) + p.phase);
		p.glow.setAlpha((0.35 + 0.55 * lost) * (0.55 + 0.45 * pulse) + (grinding ? 0.15 : 0));
		// destello blanco
		p.white.setAlpha(p.flash * Math.max(0, 1 - (time - p.flashAt) / 180));
		for (const o of [p.glow, p.white]) {
			o.setPosition(img.x, img.y).setScale(img.scaleX, img.scaleY).setFlipX(img.flipX).setVisible(img.visible);
		}
		if (p.legs.length) this.updateLegs(p, img, time, grinding, lost);
	}

	/** Patas de la araña: caminan en el sitio, se agitan al molerla, patalean con los golpes. */
	private updateLegs(p: Parts, img: Phaser.GameObjects.Image, time: number, grinding: boolean, lost: number) {
		const sx = img.scaleX, sy = img.scaleY;
		const hurt = Math.max(0, 1 - (time - p.flashAt) / 260) * p.flash;      // 0..0.9 justo tras un golpe
		const speed = grinding ? 75 : 210 - 60 * lost;                         // ms por radián
		const amp = (grinding ? 9 : 4 + 3 * lost) + 14 * hurt;                 // grados
		const tint = img.tintTopLeft;
		for (const l of p.legs) {
			const L = l.info;
			const x = img.x + (L.px - this.w * img.originX) * sx;
			const y = img.y + (L.py - this.h * img.originY) * sy;
			l.img.setPosition(x, y).setVisible(img.visible && !l.broken);
			if (L.mode === "wing") {
				// ala: se pliega hacia el cuerpo (vista desde arriba = se angosta) y gira un poco en el hombro
				const flap = 0.5 + 0.5 * Math.sin(time / (grinding ? 110 : 330 - 90 * lost) + p.phase);
				const fold = (grinding ? 0.22 : 0.14) * flap + 0.25 * hurt;
				l.img.setScale(img.scaleX * (1 - fold), img.scaleY * (1 - 0.04 * flap)).setAngle((flap - 0.5) * 8 * L.side);
			} else if (L.mode === "arm") {
				// brazo: sube y baja lento como amenazando; al molerlo golpea rápido, con los golpes se sacude
				const pump = Math.sin(time / (grinding ? 90 : 420) + p.phase + (L.side > 0 ? 0 : 1.3));
				l.img.setScale(img.scaleX, img.scaleY).setAngle(pump * (grinding ? 10 : 5) * L.side - 14 * hurt * L.side);
			} else if (L.mode === "claw") {
				// pinza: se abre y cierra amenazando (más rápido mientras lo muelen); con los golpes se sacude
				const snapA = Math.sin(time / (grinding ? 70 : 300) + p.phase + (L.side > 0 ? 0 : 1.7));
				l.img.setScale(img.scaleX, img.scaleY).setAngle(snapA * (grinding ? 12 : 7) * L.side + 10 * hurt * L.side);
			} else if (L.mode === "tail") {
				// cola: se mece lento; con golpes da un latigazo
				const sway = Math.sin(time / (grinding ? 160 : 520) + p.phase);
				l.img.setScale(img.scaleX, img.scaleY).setAngle(sway * (grinding ? 9 : 6) + 16 * hurt * Math.sign(sway || 1));
			} else {
				const wave = Math.sin(time / speed + l.phase + p.phase);
				// un leve "paso": la pata gira y se encoge un poco al levantarse
				const lift = Math.max(0, wave);
				l.img.setScale(img.scaleX * (1 - 0.04 * lift), img.scaleY * (1 - 0.06 * lift)).setAngle(wave * amp * L.side);
			}
			if (hurt > 0.35) l.img.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
			else l.img.setTint(tint).setTintMode(Phaser.TintModes.MULTIPLY);
		}
	}

	/** Puntas de las pinzas que siguen enteras, en pantalla (con el giro de la pata). */
	clawTips(img: Phaser.GameObjects.Image) {
		const p = this.parts.get(img);
		if (!p) return [];
		return p.legs.flatMap((l, i) => {
			const L = l.info;
			if (L.mode !== "claw" || l.broken || L.tx === undefined || L.ty === undefined) return [];
			const v = new Phaser.Math.Vector2((L.tx - L.px) * l.img.scaleX, (L.ty! - L.py) * l.img.scaleY).rotate(l.img.rotation);
			return [{ i, x: l.img.x + v.x * 0.8, y: l.img.y + v.y * 0.8 }];   // un poco antes de la punta: ahí está la tenaza
		});
	}

	/** Rompe la pinza i: sale volando girando y desaparece. */
	breakClaw(img: Phaser.GameObjects.Image, i: number) {
		const l = this.parts.get(img)?.legs[i];
		if (!l || l.broken) return;
		l.broken = true;
		const sc = this.scene, side = l.info.side;
		const piece = sc.add.image(l.img.x, l.img.y, l.img.texture.key, l.img.frame.name).setOrigin(l.img.originX, l.img.originY)
			.setScale(l.img.scaleX, l.img.scaleY).setAngle(l.img.angle).setDepth(img.depth + 0.4);
		l.img.setVisible(false);
		sc.tweens.add({ targets: piece, x: piece.x + side * Phaser.Math.Between(140, 230), angle: piece.angle + side * Phaser.Math.Between(200, 400),
			duration: 800, ease: "Cubic.easeOut" });
		sc.tweens.add({ targets: piece, y: piece.y - 90, duration: 260, ease: "Quad.easeOut",
			onComplete: () => sc.tweens.add({ targets: piece, y: piece.y + 380, alpha: 0, duration: 560, ease: "Quad.easeIn", onComplete: () => piece.destroy() }) });
	}

	/** Toque o golpe en el punto débil (k = fuerza). */
	hit(img: Phaser.GameObjects.Image, k = 1) {
		const p = this.parts.get(img);
		if (!p) return;
		const now = this.scene.time.now;
		p.flash = Math.min(0.9, 0.55 + 0.2 * k); p.flashAt = now;
		p.shake = 3 * k; p.shakeUntil = now + 120 + 60 * k;
	}

	/** Un punto sobre una grieta naranja visible entre y0 e y1 (pantalla), o null. */
	weakPoint(img: Phaser.GameObjects.Image, y0: number, y1: number, xMin: number, xMax: number) {
		if (!this.parts.has(img) || !this.cracks.length) return null;
		const sx = img.scaleX * (img.flipX ? -1 : 1), sy = img.scaleY;
		const ok: { x: number; y: number }[] = [];
		for (const c of this.cracks) {
			const x = img.x + (c.x + 0.5 - this.w * img.originX) * sx;
			const y = img.y + (c.y + 0.5 - this.h * img.originY) * sy;
			if (y >= y0 && y <= y1 && x >= xMin && x <= xMax) ok.push({ x, y });
		}
		return ok.length ? Phaser.Utils.Array.GetRandom(ok) : null;
	}

	/** Se parte en trozos (llamar antes de destruir la imagen). */
	shatter(img: Phaser.GameObjects.Image, maxY: number) {
		const p = this.parts.get(img);
		if (!p) return;
		const sc = this.scene;
		const sx = img.scaleX * (img.flipX ? -1 : 1), sy = img.scaleY;
		const cx = img.x;
		for (const pc of this.pieces) {
			const x = img.x + (pc.cx - this.w * img.originX) * sx;
			const y = img.y + (pc.cy - this.h * img.originY) * sy;
			if (y > maxY + 60) continue;    // lo que queda bajo el panel no se ve
			const piece = sc.add.image(x, y, this.piecesTex, pc.name).setScale(img.scaleX, img.scaleY).setFlipX(img.flipX)
				.setDepth(img.depth + 0.2).setTint(0xffd2c0);
			const dir = Math.sign(x - cx) || (Math.random() < 0.5 ? -1 : 1);
			const dx = dir * Phaser.Math.Between(60, 220), up = Phaser.Math.Between(40, 160);
			const dur = Phaser.Math.Between(650, 950);
			sc.tweens.add({ targets: piece, x: x + dx, angle: dir * Phaser.Math.Between(90, 320), duration: dur, ease: "Cubic.easeOut" });
			sc.tweens.add({ targets: piece, y: y - up, duration: dur * 0.35, ease: "Quad.easeOut",
				onComplete: () => sc.tweens.add({ targets: piece, y: y + Phaser.Math.Between(120, 320), duration: dur * 0.65, ease: "Quad.easeIn" }) });
			sc.tweens.add({ targets: piece, alpha: 0, scale: img.scaleX * 0.6, delay: dur * 0.55, duration: dur * 0.45,
				onComplete: () => piece.destroy() });
		}
		// las grietas se encienden un instante
		for (const l of p.legs) l.img.setVisible(false);
		const burst = sc.add.image(img.x, img.y, this.glowTex).setOrigin(img.originX, img.originY).setScale(img.scaleX, img.scaleY)
			.setFlipX(img.flipX).setDepth(img.depth + 0.3).setBlendMode(Phaser.BlendModes.ADD);
		sc.tweens.add({ targets: burst, alpha: 0, scaleX: img.scaleX * 1.15, scaleY: img.scaleY * 1.08, duration: 300, onComplete: () => burst.destroy() });
	}
}

/**
 * Los jefes rocosos disponibles (bicho, araña y tardígrado), en turno: bicho → araña → tardígrado → bicho… DigTest habla solo con esta clase:
 * elige el tipo al crear el jefe y luego cada llamada va al tipo que vistió esa imagen.
 */
export class RockBossFx {
	private kinds: RockBossKind[];

	constructor(scene: Phaser.Scene) {
		// Plan de Pat (18 dic): cada mundo tiene 2 enemigos rocosos (theme = puesto del mundo en la vuelta, ver Eras.worldSlot)
		// y un guardián. Los de una sola imagen salen de las hojas de Pat (arte/exportar_enemigos_hojas.py, clave SHEET_TEX(nombre)).
		const K = (o: BossKind) => new RockBossKind(scene, o);
		const sheet = (name: string, theme: number, bodyW = 260, o: Partial<BossKind> = {}) =>
			K({ tex: SHEET_TEX(name), bodyW, theme, noGlow: true, ...o });
		this.kinds = [
			K({ tex: ROCK_BOSS_TEX, bodyW: 250 }),   // el primer bicho de roca: sin mundo propio (va en el turno general y en el mundo 13)
			// 1 Tierra Firme: larva de roca + araña de roca
			K({ tex: ROCK_TARDI_TEX, bodyTex: ROCK_TARDI_BODY, legsTex: ROCK_TARDI_LEGS, bodyW: 270, theme: 0 }),
			K({ tex: ROCK_SPIDER_TEX, bodyTex: ROCK_SPIDER_BODY, legsTex: ROCK_SPIDER_LEGS, bodyW: 285, theme: 0 }),
			// 2 Valle de Ceniza: escarabajo brasa (calienta al molerlo) + gólem dorado
			K({ tex: SHEET_TEX("escarabajoBrasaRoca"), bodyW: 250, theme: 1, tag: "ember" }),
			K({ tex: ROCK_GOLEM_TEX, bodyTex: ROCK_GOLEM_BODY, legsTex: ROCK_GOLEM_LEGS, bodyW: 270, theme: 1, tag: "golem",
				noGlow: true, crack: (r, g, b) => r > 70 && r < 150 && g < r * 0.58 && b < 45 }),   // grietas = juntas oscuras entre bloques
			// 3 Cuevas de Cristal: erizo de cristal + cangrejo de cuarzo
			K({ tex: SHEET_TEX("erizoCristalRoca"), bodyW: 240, theme: 2, tag: "urchin", noGlow: true, crack: (r, g, b) => b > 190 && g > 170 }),
			K({ tex: ROCK_CRAB_TEX, bodyTex: ROCK_CRAB_BODY, legsTex: ROCK_CRAB_LEGS, bodyW: 300, theme: 2, tag: "crab",
				noGlow: true, bodyCracks: true, crack: (r, g, b) => b > 190 && g > 170 }),          // puntos débiles sobre su estrella de cuarzo
			// 4 Reino Musgoso
			sheet("caracolMusgo", 3, 230, { tag: "shell" }), sheet("tortugaMadera", 3, 280, { tag: "shell" }),   // se esconden en el caparazón
			// 5–8 naves
			sheet("naveGema", 4, 280), sheet("naveFlecha", 4, 270),
			sheet("naveOjo", 5, 270, { topAt: 0.19 }), sheet("esferaDorada", 5, 270),
			sheet("capsulaOxidada", 6, 210), sheet("naveTurbina", 6, 280),
			sheet("naveHelado", 7, 290), sheet("turbinaHelado", 7, 260),
			// 9–12 caramelos
			sheet("malvaviscoRoca", 8, 250, { topAt: 0.04 }), K({ tex: ROCK_BEAR_TEX, bodyW: 270, theme: 8, tag: "bear", noGlow: true }),   // osito: puntos débiles en lo tostado
			sheet("conejoAlgodon", 9, 220, { topAt: 0.09 }), sheet("gatoOvillo", 9, 250, { topAt: 0.45 }),
			sheet("globoChicle", 10, 210, { topAt: 0.58 }), sheet("barraChocolate", 10, 250, { topAt: 0.04 }),
			sheet("gusanoGelatina", 11, 260), sheet("heladoCono", 11, 220),
			// planeta Cake (arte de Pat, 22 dic): 13 Pastel de Chocolate, 14 Torta de Frutilla, 15 Selva Negra, 16 Torta Arcoíris
			sheet("chispaChocolate", 13, 220, { topAt: 0.31 }), sheet("copaHelado", 13, 260, { topAt: 0.17 }),
			sheet("frutillaOjo", 14, 220, { topAt: 0.21 }), sheet("reinaMerengue", 14, 270, { topAt: 0.18 }),
			sheet("cerezaBomba", 15, 220, { tag: "bomb", topAt: 0.3 }), sheet("cuervoCaramelo", 15, 220),
			sheet("donaArcoiris", 16, 270, { topAt: 0.24 }), sheet("gotaGlaseado", 16, 200, { topAt: 0.33 }),
		];   // sin filtrar: el arte de otros mundos llega después (LazyArt.ts); pick() solo elige los que ya están
		// guardianes: uno por puesto de la vuelta (0–11) y el Corazón del planeta (12, mundo 13)
		this.finals = [
			K({ tex: ROCK_DRAGON_TEX, bodyTex: ROCK_DRAGON_BODY, legsTex: ROCK_DRAGON_LEGS, bodyW: 370,
				crack: (r, g, b) => r > 190 && g > 90 && b < g * 0.6, bodyCracks: true, theme: 0 }),
			K({ tex: ROCK_VOLCANO_TEX, bodyW: 440, theme: 1, tag: "volcano" }),
			K({ tex: ROCK_QUEEN_TEX, bodyW: 450, theme: 2, tag: "queen", noGlow: true,
				crack: (r, g, b) => b > 190 && g > 170 }),   // puntos débiles sobre sus cristales
			sheet("arbolGuardian", 3, 440, { tag: "roots", topAt: 0.26 }),          // raíces sobre casillas vacías (como la lava)
			sheet("naveNodriza", 4, 440, { tag: "ships", topAt: 0.2 }),            // suelta navecitas en vez de drones
			sheet("naveDorada", 5, 450, { tag: "queen" }),   // escudo como la cúpula (provisional: facetas de cristal)
			sheet("naveTenaza", 6, 420, { tag: "clamp" }),             // agarra la broca: forzar la suelta
			sheet("esferaTentaculos", 7, 420, { tag: "grab", topAt: 0.2 }),       // un tentáculo atrapa una gema: tocarlo la suelta
			K({ tex: ROCK_CAKE_TEX, bodyW: 440, theme: 8, tag: "hail", noGlow: true,
				// puntos débiles en las llamas de las velas (lo que se ve sobre el tablero) y en sus ojos fucsia
				crack: (r, g, b) => (r > 230 && g > 150 && b < 120) || (r > 190 && b > 140 && g < 130 && b > g + 50) }),
			sheet("monstruoOjo", 9, 420, { tag: "eye", topAt: 0.04 }),              // con el ojo abierto recibe más daño
			sheet("gusanoGomitas", 10, 300, { tag: "worm" }),         // cada fusión le arranca un pedazo
			sheet("galletaGuardian", 11, 440, { tag: "hail", topAt: 0.36 }),   // lanza migas (granizo) al casco; a media vida queda el relleno blando
			sheet("charcoChocolate", 13, 470, { tag: "choco", topAt: 0.1 }),      // salpica chocolate en casillas vacías: se limpia tocando
			sheet("frutillaRobot", 14, 440, { tag: "punch", topAt: 0.3 }),        // carga un puñetazo: con la palanca abajo falla
			sheet("reyCacao", 15, 400, { tag: "queen", topAt: 0.45 }),            // el trono lo protege como el escudo de la reina
			sheet("tortaArcoiris", 16, 420, { tag: "tiers", topAt: 0.45 }),       // pierde un piso por fase y suelta gemas
			K({ tex: ROCK_HEART_TEX(1), bodyW: 470, topAt: 0.46, trueColors: true, theme: 12, tag: "heart", noGlow: true, crack: greyCrack, needs: [ROCK_HEART_TEX(2), ROCK_HEART_TEX(3)] }),
		];
	}
	private finals: RockBossKind[];

	/** Guardián con arte para este mundo, o -1 (sigue el guardián de siempre). Dragón: mundos "Tierra Firme" (1, 18, 35…). */
	finalKind(themeIdx: number, ownTheme = themeIdx) {
		// pasteles (13–16): su guardián propio si ya está; si no, el del caramelo que prestan
		const own = this.finals.findIndex(k => k.available && k.theme === ownTheme);
		return own >= 0 ? own : this.finals.findIndex(k => k.available && k.theme === themeIdx);
	}
	finalScale(kind: number) { return this.finals[kind]?.scale ?? 1; }
	dressFinal(img: Phaser.GameObjects.Image, rowPx: number, kind: number) { return this.finals[kind].dress(img, rowPx); }

	get available() { return this.kinds.some(k => k.available); }

	/** Tipo de jefe para el n-ésimo jefe (se turnan; el tipo de cada mundo empieza uno más adelante). */
	pick(n: number, themeIdx = -1, ownTheme = themeIdx) {
		// los 2 enemigos rocosos del mundo se turnan; el mundo 13 (jefe final) trae de todos; sin mundo propio, el turno general
		// (solo tipos con el arte ya cargado: si el de este mundo no llegó todavía, sale el bicho de roca de siempre)
		const of = (t: number) => this.kinds.map((k, i) => k.theme !== undefined && k.theme === t && k.available ? i : -1).filter(i => i >= 0);
		// pasteles (13–16): sus enemigos propios; si tiene menos de 2, completa con los del caramelo que presta
		let own = of(ownTheme);
		if (ownTheme !== themeIdx && own.length < 2) own = own.concat(of(themeIdx)).slice(0, 2);
		const all = themeIdx === 12;
		const pool = own.length ? own : this.kinds.map((k, i) => (all || k.theme === undefined) && k.available ? i : -1).filter(i => i >= 0);
		return pool.length ? pool[((n % pool.length) + pool.length) % pool.length] : -1;
	}

	/** Mecánica especial del jefe que vistió esta imagen ("golem", "volcano"…), o undefined. */
	tagOf(img: Phaser.GameObjects.Image) { return this.of(img)?.tag; }

	scaleOf(kind: number) { return this.kinds[kind]?.scale ?? 1; }

	dress(img: Phaser.GameObjects.Image, rowPx: number, kind: number) {
		return this.kinds[kind].dress(img, rowPx);
	}

	private of(img: Phaser.GameObjects.Image) { return this.kinds.find(k => k.isBoss(img)) ?? this.finals.find(k => k.isBoss(img)); }

	isBoss(img: Phaser.GameObjects.Image) { return !!this.of(img); }
	update(r: BossRockLike, time: number) { this.of(r.img)?.update(r, time); }
	/** Tinte y aplastado que pone el truco del enemigo (null = normal). */
	setMood(img: Phaser.GameObjects.Image, mood: { tint: number; sy: number } | null) {
		const k = this.of(img);
		if (!k) return;
		if (mood) k.mood.set(img, mood); else k.mood.delete(img);
	}
	hit(img: Phaser.GameObjects.Image, k = 1) { this.of(img)?.hit(img, k); }
	weakPoint(img: Phaser.GameObjects.Image, y0: number, y1: number, xMin: number, xMax: number) {
		return this.of(img)?.weakPoint(img, y0, y1, xMin, xMax) ?? null;
	}
	shatter(img: Phaser.GameObjects.Image, maxY: number) { this.of(img)?.shatter(img, maxY); }
	clawTips(img: Phaser.GameObjects.Image) { return this.of(img)?.clawTips(img) ?? []; }
	breakClaw(img: Phaser.GameObjects.Image, i: number) { this.of(img)?.breakClaw(img, i); }
}
