// DigTest — DiggerTron en una sola pantalla vertical (720×1280).
//
// · Terreno: tilemaps reciclados por chunks; el taladro queda fijo y el mundo sube.
// · PALANCA de potencia (tipo acelerador de avión): arrástrala para elegir 0–100 %.
//   Abajo = apagado. Teclado: ↑/↓ de 10 en 10, ESPACIO apaga / vuelve a la última potencia.
// · MERGE (casilleros a la izquierda): cada casillero guarda una gema con CARGA 0–100 %.
//   Cada gema recolectada suma +10 % al casillero de su mismo tipo (o abre uno nuevo).
//   Las gemas se ARRASTRAN con cualquier carga: sobre una igual → se fusionan en la siguiente
//   de su línea (t → t+3) con la carga promedio; sobre una distinta → cambian de lugar.
//   Tiempo de combustible = carga × 20 s × multiplicador del tipo (x1, x2.5, x5 ... x80).
//   NÚCLEO (casillero de arriba): la gema equipada se gasta mientras perforas (más rápido
//   con la palanca alta). Las gemas recolectadas solo cargan el tablero, nunca el núcleo.
//   Sin gema en el núcleo la máquina no avanza.
//   DIRECTOR DE GEMAS: el tipo de cada gema se decide cuando entra en pantalla, mirando el
//   tablero: si no hay ninguna pareja para fusionar, favorece los tipos que la crean, y si
//   pasan PITY_GEMS gemas sin pareja, la fuerza.
//   20 tipos de gema; cada tipo aparece desde cierta profundidad (minDepth) una vez creado.
// · Cada FUSIÓN da un pequeño BOOST de velocidad (más largo con gemas de más nivel).
// · NÚCLEO AUTOMÁTICO: la gema de mayor nivel del tablero pasa sola al núcleo
//   (la que estaba vuelve al tablero). Si el núcleo se agota, entra la siguiente mejor.
//   El jugador no puede arrastrar ni fusionar con el núcleo: solo se intercambia solo.
// · ROCAS: cada cierto tramo una roca bloquea el canal. El taladro la muele (daño/s =
//   palanca × potencia_del_núcleo^1.5 × boost) y al chocar recibe un IMPACTO según la
//   velocidad que traía. Tiembla, se agrieta, tiene barra de vida y muestra el daño/s.
//   Mientras el taladro la muele, el jugador puede TOCAR la roca para ayudar (TAP_DMG).
// · ROCAS ROJAS = JEFES: la primera a RED_FROM m y luego una cada ~BOSS_EVERY m. Grandes y duras. En fase roja, taladrar por encima de
//   SAFE_THROTTLE calienta el taladro; al llegar al tope se SOBRECALIENTA y se para unos
//   segundos. Al bajar a RED_GREEN_AT de vida se ponen VERDES: ya se puede ir al 100 %.
//   Cuando se acerca una roca roja, los bordes de la pantalla laten en rojo (alerta).
//   El jefe suelta una gema cada BOSS_DROP_STEP de vida perdida.
// · FUSIÓN mientras se muele una roca: descarga de energía que le quita vida de golpe.
//   Al romperse estalla, da BOOST y suelta MONEDAS (contador en el HUD; uso por definir).
//   También hay rocas decorativas a los lados.
// · BICHOS: a veces el taladro recoge un bicho que ocupa un casillero libre. Hay que
//   tocarlo varias veces para aplastarlo (más toques a más profundidad); suelta monedas.
// · POTENCIA DEL NÚCLEO: cada gema da una potencia máxima (1 + 0.25 × nivel en la escalera).
//   Velocidad = palanca × potencia del núcleo. Si entra una gema más potente, la palanca baja
//   sola en proporción (p. ej. 100 % → 80 %) para que el jugador la vuelva a subir.
// · TABLERO de 5×3: 7 casilleros abiertos al inicio; los de candado se compran con
//   MONEDAS (LOCK_PRICE): toca el candado para pagarlo y abrirlo.
// · VELOCÍMETRO (debajo del HUD): velocidad real de descenso en m/s (1 fila = 1 m).
// · Toca el HUD (o G) para ver la colección de gemas. · D: ver chunks (debug).

import Phaser from "phaser";
// vehículo: capas exportadas de Aseprite (arte/vehiculo → static/assets/vehiculo), 80×202 px lógicos, ×3 en pantalla
const DP = 3, VEH_W = 80, VEH_H = 202, BIT_FRAMES = 8;
const VEH_TIP_X = 40.5;            // columna de la punta de la broca (ancla)
const VEH_PORTHOLE = { x: 39.6, y: 57.4 }, VEH_LAMP = { x: 31, y: 34 };

// ---------- Pantalla / terreno ----------
const W = 720, H = 1280;
const T = 40, PX = 4, N = T / PX;   // tiles de 40 px con "pixeles" de 4 px (10×10)
const COLS = 18;                    // 18 × 40 = 720
const ROWS = 12, NCHUNKS = 4;       // 4 × 480 = 1920 px > 1280 + un chunk
const SHAFT_L = 6, SHAFT_R = 11;    // canal de 6 tiles = 240 px, centrado
const TIP_Y = 690;                  // punta del taladro en pantalla
const BASE_SPEED = 130;             // px/s en tierra con la palanca al 100 %

// ---------- UI inferior ----------
const UI_Y = 910, UI_H = 329;
const MATCH_X = 21, MATCH_W = 538;
const BOARD_COLS = 5, BOARD_ROWS = 3;
const LEVER_X = 571, LEVER_W = 128;
const RAIL_W = 50;                  // los dos rieles de la palanca
const HANDLE_H = 148;               // alto del mango
const LEVER_STEP = 0.05;            // la palanca encaja de 5 en 5 %
// estilo UI: pizarra oscura, borde claro, acentos dorados
const PANEL = 0x222c3a, SLOT = 0x131a24;
const UI_EDGE = 0xa9bccf, UI_EDGE_DARK = 0x0a0e14, UI_HI = 0x34445a, GOLD = 0xf2c94c;

// ---------- Match (gemas → núcleo) ----------
type GemShape = "diamond" | "circle" | "triangle" | "hexagon" | "pentagon" | "emerald" | "oval" | "square"
	| "star5" | "octagon" | "drop" | "kite" | "marquise" | "plus" | "trillion" | "star6" | "shield" | "brilliant";
interface GemType { name: string; shape: GemShape; color: number; minDepth: number; }

// Escalera de fusión: 2× gema t = 1 gema t+1 (Cuarzo → Ámbar → Jade → Zafiro → … → Diamante).
// Progresión: al inicio solo cae Cuarzo; cada gema que creas por primera vez pasa a caer también.
const GEM_TYPES: GemType[] = [
	{ name: "Cuarzo",      shape: "diamond",   color: 0x96e6d8, minDepth: 0 },
	{ name: "Ámbar",       shape: "diamond",   color: 0xd4842a, minDepth: 0 },
	{ name: "Jade",        shape: "diamond",   color: 0x98e640, minDepth: 0 },
	{ name: "Zafiro",      shape: "circle",    color: 0x4f7bff, minDepth: 30 },
	{ name: "Rubí",        shape: "triangle",  color: 0xe0344f, minDepth: 30 },
	{ name: "Topacio",     shape: "hexagon",   color: 0xf2c230, minDepth: 30 },
	{ name: "Amatista",    shape: "pentagon",  color: 0xa05be0, minDepth: 65 },
	{ name: "Esmeralda",   shape: "emerald",   color: 0x1fbf6a, minDepth: 65 },
	{ name: "Ópalo",       shape: "oval",      color: 0xd9d2ff, minDepth: 65 },
	{ name: "Granate",     shape: "square",    color: 0x9b1b30, minDepth: 100 },
	{ name: "Turquesa",    shape: "star5",     color: 0x2ad4d4, minDepth: 100 },
	{ name: "Ónix",        shape: "octagon",   color: 0x4a4a5a, minDepth: 100 },
	{ name: "Perla",       shape: "drop",      color: 0xf5efe6, minDepth: 140 },
	{ name: "Citrino",     shape: "kite",      color: 0xffe066, minDepth: 140 },
	{ name: "Aguamarina",  shape: "marquise",  color: 0x7fd6ff, minDepth: 140 },
	{ name: "Coral",       shape: "plus",      color: 0xff7f6b, minDepth: 180 },
	{ name: "Peridoto",    shape: "trillion",  color: 0xc7e84a, minDepth: 180 },
	{ name: "Tanzanita",   shape: "star6",     color: 0x5a3fd1, minDepth: 180 },
	{ name: "Alejandrita", shape: "shield",    color: 0x2fa38f, minDepth: 220 },
	{ name: "Diamante",    shape: "brilliant", color: 0xdff6ff, minDepth: 220 },
];
const START_UNLOCKED = 1;           // solo Cuarzo al empezar

// ---------- Rareza (nivel 0..6): marco de color + puntos ----------
const TIER_COLORS = [0xb4b2a9, 0x97c459, 0x378add, 0x7f77dd, 0xef9f27, 0xe24b4a, 0xed93b1];
const TIER_NAMES = ["Común", "Poco común", "Rara", "Épica", "Legendaria", "Mítica", "Divina"];
const tierOf = (t: number) => Math.floor(t / 3);
const pips = (t: number) => "●".repeat(tierOf(t) + 1);
const gemKey = (t: number) => `gem${t}`;
const CHARGE_PER_GEM = 0.1;          // cada gema recolectada suma 10 % de carga
const PITY_GEMS = 6;                 // gemas seguidas sin pareja antes de forzar una
// entrada paulatina de una gema recién descubierta: no cae durante NEW_GEM_GRACE m y luego
// su probabilidad sube de a poco hasta el 100 % a lo largo de NEW_GEM_RAMP m
const NEW_GEM_GRACE = 8;
const NEW_GEM_RAMP = 45;
const SLOTS = BOARD_COLS * BOARD_ROWS;   // 15 casilleros en el tablero
const CORE = SLOTS;                      // índice del casillero del núcleo
// precio en monedas de cada casillero; 0 = abierto desde el inicio
const LOCK_PRICE = [
	0, 0, 0, 5, 10,
	0, 0, 15, 25, 35,
	0, 0, 50, 70, 100,
];
// combustible: una gema al 100 % de carga dura FUEL_BASE × multiplicador de su nivel (palanca al 100 %)
const FUEL_BASE = 20;
// multiplicador por tipo: sube parejo de x1 (Cuarzo) a x80 (Diamante), ~x1.26 por escalón
const fuelMult = (t: number) => Math.pow(80, t / 19);
const fmtMult = (t: number) => { const m = fuelMult(t); return m < 10 ? m.toFixed(1).replace(/\.0$/, "") : String(Math.round(m)); };
const fuelSeconds = (t: number) => FUEL_BASE * fuelMult(t);
const gemLevel = (t: number) => Math.floor(t / 3);    // 0..6
// caja del núcleo (encima del tablero)
const CORE_BOX = { x: 77, y: 735, w: 115, h: 160 };

// ---------- Potencia del núcleo ----------
// cada gema nueva multiplica la velocidad máxima (×1.2 por escalón): Cuarzo ×1, 5.ª gema ×2, 9.ª ×4.3, 13.ª ×8.9…
const CORE_SPEED_GROWTH = 1.2;
const corePower = (t: number) => Math.pow(CORE_SPEED_GROWTH, t);
// las rocas siguen la curva antigua (+25 % por escalón) para no romper su balance
const rockPower = (t: number) => 1 + 0.25 * t;

// ---------- Boost por fusión ----------
const MERGE_BOOST_MUL = 1.6;        // x velocidad durante el boost
const MERGE_BOOST_MS = 1500;        // + 150 ms por nivel de la gema creada; se acumula
const AUTO_CORE_DELAY = 650;        // ms de calma tras una fusión/cambio antes de mover al núcleo

// ---------- Rocas ----------
const ROCK_FROM = 15;               // m: no hay rocas antes
const ROCK_MIN_GAP = 18;            // filas mínimas entre rocas
const ROCK_CHANCE = 0.07;           // por fila, pasado el hueco mínimo
const rockHp = (row: number) => 3 + row / 18;       // "segundos" de molienda al 100 % con Cuarzo
const ROCK_BOOST_MS = 2500;
// daño del choque = ROCK_IMPACT × velocidad^ROCK_IMPACT_EXP × √(potencia de la gema)
// lento: rasguña; rápido y con buena gema: las rocas normales revientan de un golpe
const ROCK_IMPACT = 0.3, ROCK_IMPACT_EXP = 1.3;
const BOSS_IMPACT_CAP = 0.5;        // un jefe pierde como mucho la mitad de su vida en el choque
const TAP_DMG = 0.05;               // cada toque del jugador quita este % de la vida máxima
// rocas rojas
const RED_FROM = 60;                // m: primer jefe
const BOSS_EVERY = 120;             // m entre jefes (± BOSS_JITTER)
const BOSS_JITTER = 15;
const RED_HP_MUL = 4, RED_COIN_MUL = 3, RED_SCALE = 2.1;
const RED_GREEN_AT = 0.45;          // al bajar de este % de vida, la roca se pone verde
const SAFE_THROTTLE = 0.6;          // por encima de esto, la roca roja calienta el taladro
const HEAT_RATE = 1.6;              // calor/s por cada unidad de palanca sobre SAFE_THROTTLE
const COOL_RATE = 0.45;             // enfriamiento/s
const OVERHEAT_MS = 2600;           // tiempo parado al sobrecalentarse
const BOSS_DROP_STEP = 0.15;        // el jefe suelta una gema cada 15 % de vida perdida
const MERGE_STRIKE = 0.07;          // daño de una fusión a la roca (fracción de vida) + 0.02 por nivel
const rockDps = (throttle: number, coreType: number, boost: number) => throttle * corePower(coreType) * boost;   // moler: según la gema
const ROCK_ROWS = 4;                // filas que ocupa (no salen gemas ahí)

// ---------- Bichos ----------
const BUG_FROM = 10;                // m
const BUG_CHANCE = 0.035;           // por fila
const BUG_MAX_HP = 7;
const bugHp = (row: number) => Math.min(BUG_MAX_HP, 3 + Math.floor(row / 100));   // toques para aplastarlo (máx. 7)
const BUG_COINS = 2;

// ---------- Velocímetro ----------
// velocímetro de barras, sobre la palanca: 3 barras (verde/amarilla/roja) que se llenan por tramos de velocidad
const SPEEDO = { x: LEVER_X, y: UI_Y - 172, w: LEVER_W, h: 152, max: 24 };   // max en m/s
const SPEED_BARS = [
	{ color: 0x8bd35f, h: 54 }, { color: 0xe6bb35, h: 76 }, { color: 0xd23b22, h: 100 },
];

interface Band {
	name: string; from: number;
	base: number; dark: number; light: number;
	hardness: number;
	gemChance: number;
}

const BANDS: Band[] = [
	{ name: "Tierra",   from: 0,   base: 0x6b4a2b, dark: 0x4a321c, light: 0x8a6440, hardness: 1.0, gemChance: 0.40 },
	{ name: "Arcilla",  from: 40,  base: 0xa5542a, dark: 0x7c3b1c, light: 0xc46e3a, hardness: 1.25, gemChance: 0.45 },
	{ name: "Roca",     from: 110, base: 0x3a343c, dark: 0x262229, light: 0x544c58, hardness: 1.5, gemChance: 0.50 },
	{ name: "Profundo", from: 220, base: 0x1f2438, dark: 0x141828, light: 0x2f3858, hardness: 1.8, gemChance: 0.55 },
];

const bandIndexForRow = (row: number) => {
	let b = 0;
	for (let i = 0; i < BANDS.length; i++) if (row >= BANDS[i].from) b = i;
	return b;
};
const shade = (c: number, f: number) => {
	const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * f)));
	return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
const css = (c: number) => "#" + c.toString(16).padStart(6, "0");
const hash = (a: number, b: number) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) >>> 0;

interface Chunk { layer: Phaser.Tilemaps.TilemapLayer; startRow: number; }
interface WorldGem { img: Phaser.GameObjects.Image; row: number; type: number; glow?: Phaser.GameObjects.Image; }   // type -1 = aún sin decidir
interface Rock {
	img: Phaser.GameObjects.Image; crack: Phaser.GameObjects.Image; bar: Phaser.GameObjects.Graphics;
	row: number; x: number; hp: number; maxHp: number; hitT: number;
	touched: boolean; dps: number; dpsText: Phaser.GameObjects.Text;
	red: boolean; green: boolean; scale: number; warned?: boolean; dropAt: number;
}
interface Decor { img: Phaser.GameObjects.Image; row: number; }
interface Token { color: number; charge: number; }   // color = índice en GEM_TYPES; charge 0..1
interface TileIds { grass: number; solid: number[][]; trans: number[]; tunC: number[]; tunL: number[][]; tunR: number[][]; }

export default class DigTest extends Phaser.Scene {

	// terreno
	private chunks: Chunk[] = [];
	private ids!: TileIds;
	private depthPx = 0;
	private dugRows = 0;

	// taladro
	private drilling = false;
	private drill!: Phaser.GameObjects.Container;
	// vehículo: 4 capas de Aseprite que se animan moviéndolas
	private rigBit!: Phaser.GameObjects.Image;
	private rigLower!: Phaser.GameObjects.Image;
	private rigUpper!: Phaser.GameObjects.Image;
	private rigCabin!: Phaser.GameObjects.Image;
	private rigParts: Phaser.GameObjects.Image[] = [];
	private rigBase: Record<string, number> = {};
	private cabOff = 0; private cabVel = 0;
	private bitSpin = 0;
	private bitPhase = 0;
	private recoil = 0;
	private exhaustT = 0;
	private coreGlow!: Phaser.GameObjects.Arc;
	private coreGem!: Phaser.GameObjects.Image;          // copia de la gema del núcleo, dentro del ojo de buey
	private coreGemType = -1;
	private emitters: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
	private dustTimer = 0;
	private speedFeel = 0;              // 0..1: qué tan rápido "se siente" (líneas, temblor, polvo)
	private topMarker = 0;              // m/s máximos con el núcleo actual (marca en el velocímetro)
	private topMarkerShown = 0;
	private throttle = 0;               // 0..1
	private lastThrottle = 1;
	private leverDrag = false;
	private leverG!: Phaser.GameObjects.Graphics;
	private handle!: Phaser.GameObjects.Image;
	private handleText!: Phaser.GameObjects.Text;
	private handleShadow!: Phaser.GameObjects.Rectangle;
	private leverHint: Phaser.GameObjects.GameObject[] = [];   // pista inicial: fantasma + "¡SÚBELA!"

	// match
	private worldGems: WorldGem[] = [];
	private darkness!: Phaser.GameObjects.Image;
	private beams: Phaser.GameObjects.Image[] = [];
	private darkLevel = 0;
	private tokens: (Token | null)[] = [];
	private arriving: number[] = [];
	private drag: { from: number; img: Phaser.GameObjects.Image } | null = null;
	private slotDim: Phaser.GameObjects.Image[] = [];
	private slotFill: Phaser.GameObjects.Image[] = [];
	private slotText: Phaser.GameObjects.Text[] = [];
	private slotMult: Phaser.GameObjects.Text[] = [];      // puntos de nivel
	private slotGlow: Phaser.GameObjects.Arc[] = [];
	private slotFrameG!: Phaser.GameObjects.Graphics;
	private slotChargeG!: Phaser.GameObjects.Graphics;   // nivel de energía de cada casillero
	private sparkles!: Phaser.GameObjects.Particles.ParticleEmitter;
	private sparkleTimer = 0;
	private preview!: Phaser.GameObjects.Image;
	private previewText!: Phaser.GameObjects.Text;
	private coreLabel!: Phaser.GameObjects.Text;
	private gemsWithoutPair = 0;
	private unlocked: boolean[] = [];
	private unlockRow: number[] = [];    // fila (m) en que se descubrió cada gema
	private burstFx!: Phaser.GameObjects.Particles.ParticleEmitter;     // chispas de la fusión
	private starFx!: Phaser.GameObjects.Particles.ParticleEmitter;      // estrellitas
	private confettiFx!: Phaser.GameObjects.Particles.ParticleEmitter;  // confeti al descubrir
	private catalog!: Phaser.GameObjects.Container;
	private catalogItems: { img: Phaser.GameObjects.Image; name: Phaser.GameObjects.Text }[] = [];

	// boost y núcleo automático
	private boostMs = 0;
	private speedLines!: Phaser.GameObjects.Particles.ParticleEmitter;
	private autoCoreWait = 0;
	private lastCoreType = 0;          // para detectar cambios de gema en el núcleo
	private hiddenSlots = new Set<number>();   // casilleros con una gema "en vuelo"

	// bichos
	private worldBugs: { img: Phaser.GameObjects.Image; row: number }[] = [];
	private boardBugs: ({ img: Phaser.GameObjects.Image; hp: number; maxHp: number; ready: boolean; hpText: Phaser.GameObjects.Text } | null)[] = [];
	private bugTipShown = false;

	// rocas y monedas
	private rocks: Rock[] = [];
	private decor: Decor[] = [];
	private lastRockRow = 0;
	private nextBossRow = RED_FROM;
	private noGemRows = new Set<number>();
	private coins = 0;
	private grinding = false;
	private heat = 0;                  // 0..1
	private overheatMs = 0;
	private heatG!: Phaser.GameObjects.Graphics;
	private vignette!: Phaser.GameObjects.Image;
	private alertLevel = 0;            // 0..1 suavizado
	private leverZoneG!: Phaser.GameObjects.Graphics;
	private steamFx!: Phaser.GameObjects.Particles.ParticleEmitter;
	private chunkFx!: Phaser.GameObjects.Particles.ParticleEmitter;
	private sparkFx!: Phaser.GameObjects.Particles.ParticleEmitter;

	// candados del tablero
	private slotOpen: boolean[] = [];
	private lockImgs: Phaser.GameObjects.Image[] = [];
	private lockTexts: Phaser.GameObjects.Text[] = [];
	private lockCoins: Phaser.GameObjects.Image[] = [];

	// HUD / debug
	private hud!: Phaser.GameObjects.Text;
	private speedNeedle!: Phaser.GameObjects.Graphics;
	private speedText!: Phaser.GameObjects.Text;
	private speedShown = 0;       // m/s suavizado
	private lastDepthPx = 0;
	private warn!: Phaser.GameObjects.Text;
	private msg!: Phaser.GameObjects.Text;
	private showDebug = false;
	private debugG!: Phaser.GameObjects.Graphics;

	constructor() {
		super("DigTest");
	}

	create() {
		this.chunks = []; this.emitters = []; this.worldGems = [];
		// arranque como el mockup: Cuarzo en el núcleo y algunas gemas en los casilleros abiertos
		this.tokens = Array(SLOTS + 1).fill(null);
		const start: [number, number, number][] = [[0, 0, 1], [1, 0, 0.5], [5, 0, 0.3]];   // [casillero, tipo, carga]
		for (const [i, color, charge] of start) this.tokens[i] = { color, charge };
		this.tokens[CORE] = { color: 0, charge: 1 };
		this.slotOpen = LOCK_PRICE.map(p => p === 0);
		this.lockImgs = []; this.lockTexts = []; this.lockCoins = [];
		this.arriving = Array(SLOTS + 1).fill(0);
		this.slotDim = []; this.slotFill = []; this.slotText = []; this.slotMult = []; this.slotGlow = [];
		this.depthPx = 0; this.lastDepthPx = 0; this.speedShown = 0; this.dugRows = 0; this.drilling = false;
		this.throttle = 0; this.lastThrottle = 1; this.leverDrag = false; this.leverHint = [];
		this.drag = null; this.gemsWithoutPair = 0;
		this.boostMs = 0; this.autoCoreWait = 0; this.hiddenSlots = new Set(); this.lastCoreType = 0;
		this.worldBugs = []; this.boardBugs = Array(SLOTS).fill(null); this.bugTipShown = false;
		this.rocks = []; this.decor = []; this.lastRockRow = 0; this.nextBossRow = RED_FROM; this.noGemRows = new Set(); this.coins = 0; this.grinding = false;
		this.heat = 0; this.overheatMs = 0;
		this.unlocked = GEM_TYPES.map((_, i) => i < START_UNLOCKED);
		this.unlockRow = GEM_TYPES.map(() => -1000);

		this.cameras.main.setBackgroundColor(0x8fd3ff);
		this.buildTerrainTexture();
		this.buildSpriteTextures();

		for (let i = 0; i < NCHUNKS; i++) {
			const map = this.make.tilemap({ width: COLS, height: ROWS, tileWidth: T, tileHeight: T });
			const ts = map.addTilesetImage("terrain", "terrain", T, T, 0, 0)!;
			const layer = map.createBlankLayer(`chunk${i}`, ts, 0, 0)!;
			const chunk: Chunk = { layer, startRow: -ROWS + i * ROWS };
			this.chunks.push(chunk);
			this.fillChunk(chunk);
		}

		for (const band of BANDS) {
			const em = this.add.particles(0, 0, "px", {
				speed: { min: 90, max: 240 }, angle: { min: 215, max: 325 }, gravityY: 650,
				lifespan: 550, scale: { start: 1.6, end: 0.5 }, tint: [band.light, band.base, band.dark], emitting: false
			});
			em.setDepth(5);
			this.emitters.push(em);
		}

		// líneas de velocidad para el boost (suben, como el terreno)
		this.speedLines = this.add.particles(0, 0, "line", {
			x: { min: 10, max: W - 10 }, y: { min: 150, max: UI_Y - 40 },
			speedY: { min: -2000, max: -1300 }, lifespan: 360,
			alpha: { start: 0.6, end: 0 }, scaleY: { min: 0.6, max: 1.3 },
			frequency: 22, quantity: 2, emitting: false
		});
		this.speedLines.setDepth(4);

		// taladro (sprite del mockup) + brillo del núcleo en el ojo de buey
		// vehículo: capas de Aseprite, todas del mismo tamaño y alineadas (la punta queda en TIP_Y)
		this.textures.get("vehiculo").setFilter(Phaser.Textures.FilterMode.NEAREST);
		const vx = -VEH_TIP_X * DP, vy = TIP_Y - VEH_H * DP;
		const layer = (frame: string) => this.add.image(vx, vy, "vehiculo", frame).setOrigin(0, 0).setScale(DP);
		this.rigBit = layer("broca_0");
		this.rigLower = layer("cuerpoinferior_0");
		this.rigUpper = layer("cuerpoSuperior_0");
		this.rigCabin = layer("cabina_0");
		this.rigParts = [this.rigBit, this.rigLower, this.rigUpper, this.rigCabin];
		this.rigBase.y = vy;
		this.rigBase.vents = vy + VEH_LAMP.y * DP;
		this.bitSpin = 0; this.bitPhase = 0; this.recoil = 0; this.exhaustT = 0; this.cabOff = 0; this.cabVel = 0;
		this.coreGlow = this.add.circle((VEH_PORTHOLE.x - VEH_TIP_X) * DP, vy + VEH_PORTHOLE.y * DP, 26, 0x7ff6ff, 0)
			.setBlendMode(Phaser.BlendModes.ADD);
		this.rigBase.glow = this.coreGlow.y;
		// copia de la gema del núcleo dentro del ojo de buey (así se entiende qué "combustible" lleva)
		this.coreGem = this.add.image(this.coreGlow.x, this.coreGlow.y, gemKey(0)).setScale(0.88).setVisible(false);
		this.coreGemType = -1;
		this.drill = this.add.container(W / 2, 0, [...this.rigParts, this.coreGlow, this.coreGem]).setDepth(10);
		// iluminación: oscuridad que aumenta con la profundidad + faros del vehículo
		this.darkness = this.add.image(0, 0, "darkness").setOrigin(0, 0).setDepth(5.5).setAlpha(0);
		this.beams = [-1, 1].map(side => this.add.image(W / 2 + side * VEH_LAMP.x * DP, this.rigBase.vents, "beam")
			.setOrigin(0.5, 1).setAngle(side * 24).setScale(0.8, 0.9).setDepth(9.6).setAlpha(0)
			.setBlendMode(Phaser.BlendModes.ADD));
		this.darkLevel = 0;

		this.buildHud();
		this.buildMatchPanel();
		this.buildDrillButton();
		this.heatG = this.add.graphics().setDepth(9);
		this.vignette = this.add.image(W / 2, H / 2, "vignette").setDepth(28).setAlpha(0).setBlendMode(Phaser.BlendModes.NORMAL);
		this.alertLevel = 0;
		this.leverZoneG = this.add.graphics().setDepth(30.5);
		this.buildSpeedometer();
		this.buildJuice();
		this.buildCatalog();

		this.debugG = this.add.graphics().setDepth(50);
		this.input.keyboard!.on("keydown-SPACE", () => this.setThrottle(this.throttle > 0 ? 0 : this.lastThrottle));
		this.input.keyboard!.on("keydown-UP", () => this.setThrottle(this.throttle + 0.1));
		this.input.keyboard!.on("keydown-DOWN", () => this.setThrottle(this.throttle - 0.1));
		this.input.keyboard!.on("keydown-D", () => this.showDebug = !this.showDebug);
		this.input.keyboard!.on("keydown-G", () => this.toggleCatalog());
		if (process.env.NODE_ENV === "development") {
			(window as any).__dig = this;   // para depurar desde la consola
			// atajo de prueba: U desbloquea todas las gemas
			this.input.keyboard!.on("keydown-U", () => { this.unlocked = this.unlocked.map(() => true); this.flash("Todas desbloqueadas (dev)", "#ffffff"); });
		}
	}

	update(time: number, delta: number) {
		const dt = delta / 1000;
		const bandIdx = bandIndexForRow(Math.floor(this.depthPx / T));
		const band = BANDS[bandIdx];
		const core = this.tokens[CORE];
		const moving = this.drilling && core !== null;      // sin combustible no avanza
		const boosting = moving && this.boostMs > 0;
		if (boosting) this.boostMs = Math.max(0, this.boostMs - delta);
		// sensación de velocidad: 0 a ~4 m/s nada; crece hasta ~18 m/s (y el boost la empuja al máximo)
		const feel = Math.min(1, Math.max(0, (this.speedShown - 4) / 14) + (boosting ? 0.5 : 0));
		this.speedFeel += (feel - this.speedFeel) * Math.min(1, dt * 3);
		const wantLines = moving && this.speedFeel > 0.05;
		if (wantLines && !this.speedLines.emitting) this.speedLines.start();
		if (!wantLines && this.speedLines.emitting) this.speedLines.stop();
		if (wantLines) {
			this.speedLines.setFrequency(Phaser.Math.Linear(110, 14, this.speedFeel), this.speedFeel > 0.6 ? 3 : 1);
			this.speedLines.setParticleAlpha({ start: 0.15 + 0.55 * this.speedFeel, end: 0 });
		}
		const boostMul = boosting ? MERGE_BOOST_MUL : 1;

		this.grinding = false;
		const stalled = this.overheatMs > 0;
		if (stalled) this.overheatMs = Math.max(0, this.overheatMs - delta);
		if (moving && stalled) {
			// sobrecalentado: no avanza ni muele, echa humo
			if (Math.random() < 0.5) this.steamFx.explode(2, W / 2 + Phaser.Math.Between(-80, 80), TIP_Y - Phaser.Math.Between(80, 300));
			this.rigTint(Math.floor(time / 120) % 2 ? 0xff7a6a : 0xffb0a0);
		} else if (moving) {
			const adv = (BASE_SPEED * this.throttle * corePower(core!.color) * boostMul / band.hardness) * dt;
			const rock = this.blockingRock();
			const limit = rock ? rock.row * T + 14 : Infinity;     // la punta se mete un poco en la roca
			this.depthPx = Math.max(this.depthPx, Math.min(this.depthPx + adv, limit));
			if (rock && this.depthPx >= limit - 0.5) {
				this.grinding = true;
				if (!rock.touched) this.rockImpact(rock, this.speedShown);
				if (!this.rocks.includes(rock)) this.grinding = false;
			}
			if (rock && this.rocks.includes(rock) && this.depthPx >= limit - 0.5) {   // si el choque no la reventó, se muele
				rock.dps = rockDps(this.throttle, core!.color, boostMul);
				this.grindRock(rock, rock.dps * dt, time);
				// roca roja en fase roja: por encima de la zona segura, el taladro se calienta
				if (rock.red && !rock.green && this.throttle > SAFE_THROTTLE) {
					this.heat += (this.throttle - SAFE_THROTTLE) * HEAT_RATE * dt;
					if (this.heat >= 1) this.overheat();
				} else this.heat = Math.max(0, this.heat - COOL_RATE * dt);
			}
			if (!this.grinding) this.heat = Math.max(0, this.heat - COOL_RATE * dt);
			this.burnFuel(dt);
			this.digRows();
			this.dustTimer += delta;
			if (this.dustTimer > 35 / Math.max(0.3, this.throttle)) {
				this.dustTimer = 0;
				this.emitters[bandIdx].explode(4, W / 2 + Phaser.Math.Between(-90, 90), TIP_Y - 8);
				// a más velocidad, las paredes del túnel también sueltan tierra
				if (this.speedFeel > 0.2) {
					const wx = (Math.random() < 0.5 ? SHAFT_L : SHAFT_R + 1) * T;
					this.emitters[bandIdx].explode(Math.round(1 + this.speedFeel * 3), wx, Phaser.Math.Between(120, TIP_Y));
				}
			}
			const sh = Math.round(1 + this.speedFeel * 3 + (boosting ? 1 : 0));
			this.drill.x = W / 2 + Phaser.Math.Between(-sh, sh);
			this.drill.y = Phaser.Math.Between(-sh, sh);
		} else {
			this.drill.x = W / 2;
			this.drill.y = 0;
		}

		this.updateLocks(time);
		this.autoCore(delta);
		this.rescaleLeverOnCoreChange();

		// núcleo: el brillo baja con el combustible y parpadea cuando queda poco
		const c = this.tokens[CORE];
		const fuel = c ? c.charge : 0;
		const low = c !== null && fuel < 0.2 && Math.floor(time / 200) % 2 === 0;
		this.animateSlots(time, delta);
		this.coreGlow.setFillStyle(c ? GEM_TYPES[c.color].color : 0x000000,
			c && !low ? (0.15 + 0.35 * fuel) * (0.75 + 0.25 * Math.sin(time / 180)) : 0);
		// la gema del ojo de buey: misma gema que el núcleo; se apaga con el combustible y parpadea si queda poco
		const ct = c ? c.color : -1;
		if (ct !== this.coreGemType) {
			this.coreGemType = ct;
			if (ct >= 0) {
				this.coreGem.setTexture(gemKey(ct)).setVisible(true);
				this.tweens.killTweensOf(this.coreGem);
				this.coreGem.setScale(0.2);
				this.tweens.add({ targets: this.coreGem, scale: 0.88, duration: 320, ease: "Back.easeOut" });
			} else {
				this.tweens.killTweensOf(this.coreGem);
				this.tweens.add({ targets: this.coreGem, scale: 0, duration: 220, ease: "Cubic.easeIn",
					onComplete: () => { if (this.coreGemType < 0) this.coreGem.setVisible(false); } });
			}
		}
		if (c) {
			const shade = Math.round(255 * (0.45 + 0.55 * Math.min(1, fuel * 1.6)));
			this.coreGem.setTint(Phaser.Display.Color.GetColor(shade, shade, shade)).setAlpha(low ? 0.45 : 1);
		}

		// mover terreno y reciclar chunks
		const cam = Math.round(this.depthPx - TIP_Y);
		for (const chunk of this.chunks) {
			while ((chunk.startRow + ROWS) * T - cam < 0) {
				chunk.startRow += ROWS * NCHUNKS;
				this.fillChunk(chunk);
			}
			chunk.layer.y = chunk.startRow * T - cam;
		}
		this.rocks.forEach(r => {
			const y = r.row * T - cam;
			const shake = this.grinding && r === this.blockingRock() ? Phaser.Math.Between(-3, 3) : 0;
			r.img.setPosition(r.x + shake, y);
			r.crack.setPosition(r.x + shake, y);
			r.img.setVisible(y < UI_Y - 30); r.crack.setVisible(y < UI_Y - 30 && r.hp < r.maxHp);
			this.drawRockBar(r, y);
		});
		this.rocks = this.rocks.filter(r => {
			if (r.row * T - cam > -200) return true;
			r.img.destroy(); r.crack.destroy(); r.bar.destroy(); r.dpsText.destroy();
			return false;
		});
		this.worldBugs = this.worldBugs.filter(b => {
			const y = b.row * T + T / 2 - cam;
			if (y < -T * 2) { b.img.destroy(); return false; }
			b.img.setPosition(b.img.getData("x") + Math.sin(time / 300 + b.row) * 10, y)
				.setAngle(Math.sin(time / 120 + b.row) * 12).setVisible(y < UI_Y - 40);
			return true;
		});
		this.animateBoardBugs(time);
		this.decor = this.decor.filter(d => {
			const y = d.row * T - cam;
			if (y < -150) { d.img.destroy(); return false; }
			d.img.setY(y).setVisible(y < UI_Y - 30);
			return true;
		});
		this.worldGems = this.worldGems.filter(g => {
			const y = g.row * T + T / 2 - cam;
			if (y < -T * 2) { g.img.destroy(); g.glow?.destroy(); return false; }
			g.img.y = y;
			// el director decide el tipo mientras la gema aún está escondida detrás del tablero;
			// así sale desde debajo del panel (que la tapa) en vez de aparecer de golpe encima
			if (y < UI_Y + 120 && g.type < 0) {
				g.type = this.pickGemType(g.row);
				g.img.setTexture(gemKey(g.type));
				g.glow?.setTint(GEM_TYPES[g.type].color);
			}
			g.img.setVisible(g.type >= 0);
			if (g.glow) g.glow.setY(y).setVisible(g.type >= 0)
				.setAlpha((0.25 + 0.55 * this.darkLevel) * (0.8 + 0.2 * Math.sin(time / 260 + g.row)));
			return true;
		});

		// velocímetro: velocidad real de este frame, suavizada
		const vNow = dt > 0 ? (this.depthPx - this.lastDepthPx) / T / dt : 0;
		this.lastDepthPx = this.depthPx;
		this.speedShown += (vNow - this.speedShown) * Math.min(1, dt * 6);
		this.drawSpeedometer(time, boosting);
		this.updateLighting(time);
		if (!moving) this.heat = Math.max(0, this.heat - COOL_RATE * dt);
		if (!stalled && this.heat < 0.6) this.rigTint(null);
		else if (!stalled) this.rigTint(Phaser.Display.Color.GetColor(255, Math.round(255 - this.heat * 120), Math.round(255 - this.heat * 140)));
		this.animateRig(time, dt, moving && !stalled, core ? corePower(core.color) * boostMul : 0);
		this.drawHeat(time);
		this.updateRedAlert(time, dt);

		// HUD
		this.hud.setText([
			`${Math.max(0, Math.floor(this.depthPx / T))} m · ${band.name}`,
			c ? `Combustible ${Math.ceil(fuel * 100)}%` : "SIN COMBUSTIBLE",
			`Potencia ${Math.round((moving && c ? this.throttle * corePower(c.color) * boostMul : 0) * 100)}%`,
			`Gemas ${this.unlocked.filter(u => u).length}/${GEM_TYPES.length}`,
			`Monedas: ${this.coins}`
		]);
		const noFuel = this.drilling && !c;
		this.warn.setVisible(noFuel);
		if (noFuel) this.warn.setText("SIN COMBUSTIBLE\narrastra una gema\nal núcleo");

		this.drawDebug();
	}

	// =====================================================================
	// Palanca de potencia (acelerador)
	// =====================================================================

	private buildDrillButton() {
		this.leverG = this.add.graphics().setDepth(30);
		// rieles
		this.drawPanel(this.leverG, LEVER_X, UI_Y, RAIL_W, UI_H, 16);
		this.drawPanel(this.leverG, LEVER_X + LEVER_W - RAIL_W, UI_Y, RAIL_W, UI_H, 16);
		// ranura de cada riel
		for (const rx of [LEVER_X + RAIL_W / 2, LEVER_X + LEVER_W - RAIL_W / 2]) {
			this.leverG.fillStyle(UI_EDGE_DARK, 1);
			this.leverG.fillRoundedRect(rx - 5, UI_Y + 18, 10, UI_H - 36, 5);
		}
		// marcas de potencia entre los rieles
		const gapX = LEVER_X + RAIL_W, gapW = LEVER_W - RAIL_W * 2;
		for (let k = 0; k <= 4; k++) {
			const y = this.leverY(k / 4) + HANDLE_H / 2;
			this.leverG.fillStyle(UI_EDGE, k === 0 ? 0.35 : 0.7);
			this.leverG.fillRect(gapX + 4, y - 2, gapW - 8, 4);
		}

		// sombra del mango (para que se lea como una pieza que se empuja)
		this.handleShadow = this.add.rectangle(LEVER_X + LEVER_W / 2 + 6, 0, LEVER_W, HANDLE_H, 0x000000, 0.35)
			.setRounded(18).setDepth(30.9);

		// mango
		this.handle = this.add.image(LEVER_X + LEVER_W / 2, 0, "leverBtn").setDepth(31);
		this.handleText = this.add.text(LEVER_X + LEVER_W / 2, 0, "", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "34px", color: "#ffffff", align: "center", lineSpacing: 2,
			stroke: "#5c120c", strokeThickness: 5
		}).setOrigin(0.5).setDepth(32);

		// toda la zona de la palanca responde: tocar o arrastrar
		const zone = this.add.zone(LEVER_X, UI_Y - 20, LEVER_W, UI_H + 40).setOrigin(0, 0).setDepth(33)
			.setInteractive({ useHandCursor: true });
		zone.on("pointerdown", (p: Phaser.Input.Pointer) => { this.leverDrag = true; this.leverFromPointer(p.y); });
		this.input.on("pointermove", (p: Phaser.Input.Pointer) => { if (this.leverDrag && p.isDown) this.leverFromPointer(p.y); });
		this.input.on("pointerup", () => { this.leverDrag = false; });

		this.setThrottle(0);
		this.startLeverHint();
	}

	/** Al inicio, hasta que el jugador la mueva: el mango late, un "fantasma" sube y dice ¡SÚBELA! */
	private startLeverHint() {
		const cx = LEVER_X + LEVER_W / 2;
		const y0 = this.leverY(0) + HANDLE_H / 2, y1 = this.leverY(0.85) + HANDLE_H / 2;
		const ghost = this.add.rectangle(cx, y0, LEVER_W, HANDLE_H, 0xffd23f, 0.45).setRounded(18)
			.setStrokeStyle(4, 0xffffff, 0.8).setDepth(31.5);
		this.tweens.add({ targets: ghost, y: y1, alpha: { from: 0.55, to: 0 }, duration: 900, ease: "Cubic.easeOut",
			repeat: -1, repeatDelay: 350 });
		const ly = this.leverY(0) - 6;
		const label = this.add.text(cx, ly, "▲\n¡SÚBELA!", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "22px", color: "#ffd23f", align: "center",
			stroke: "#000000", strokeThickness: 6, lineSpacing: -4
		}).setOrigin(0.5, 1).setDepth(40);
		this.tweens.add({ targets: label, y: ly - 16, duration: 380, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
		this.tweens.add({ targets: [this.handle, this.handleText, this.handleShadow], scaleX: 1.07, scaleY: 1.07,
			duration: 420, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
		this.leverHint = [ghost, label];
	}

	private stopLeverHint() {
		if (!this.leverHint.length) return;
		this.leverHint.forEach(o => { this.tweens.killTweensOf(o); o.destroy(); });
		this.leverHint = [];
		this.tweens.killTweensOf([this.handle, this.handleText, this.handleShadow]);
		[this.handle, this.handleText, this.handleShadow].forEach(o => o.setScale(1));
	}

	/** y (arriba) del mango para una potencia dada: 1 = arriba, 0 = abajo. */
	private leverY(t: number) { return UI_Y + (1 - t) * (UI_H - HANDLE_H); }

	private leverFromPointer(py: number) {
		const t = 1 - (py - HANDLE_H / 2 - UI_Y) / (UI_H - HANDLE_H);
		this.setThrottle(t);
	}

	private setThrottle(t: number) {
		t = Phaser.Math.Clamp(Math.round(t / LEVER_STEP) * LEVER_STEP, 0, 1);
		if (t < 0.08) t = 0;
		const changed = t !== this.throttle;
		this.throttle = t;
		if (t > 0) this.lastThrottle = t;
		this.drilling = t > 0;

		const y = this.leverY(t) + HANDLE_H / 2;
		this.handle.setY(y);
		this.handleText.setY(y);
		this.handleShadow.setY(y + 8);
		if (t > 0) this.stopLeverHint();
		this.handle.setTint(t === 0 ? 0x8c8c8c : t >= 0.8 ? 0xffffff : 0xe2e2e2);
		this.handleText.setText(t === 0 ? "OFF" : `DRILL\n${Math.round(t * 100)}%`)
			.setFontSize(t === 0 ? 36 : 30).setAlpha(t === 0 ? 0.7 : 1);
		if (changed && t === 0) this.cameras.main.shake(80, 0.002);
	}

	// =====================================================================
	// Terreno
	// =====================================================================

	private fillChunk(chunk: Chunk) {
		for (let r = 0; r < ROWS; r++) {
			const row = chunk.startRow + r;
			if (row < 0) continue;
			for (let c = 0; c < COLS; c++) chunk.layer.putTileAt(this.tileFor(row, c, row < this.dugRows), c, r);
			this.spawnRowRock(row);
			this.spawnRowGem(row);
			this.spawnRowBug(row);
		}
	}

	private tileFor(row: number, col: number, dug: boolean): number {
		const b = bandIndexForRow(row);
		const v = hash(row, col);
		if (dug && col >= SHAFT_L && col <= SHAFT_R) {
			if (col === SHAFT_L) return this.ids.tunL[b][v % 2];
			if (col === SHAFT_R) return this.ids.tunR[b][v % 2];
			return this.ids.tunC[b];
		}
		if (row === 0) return this.ids.grass;
		if (b > 0 && row === BANDS[b].from) return this.ids.trans[b];
		return this.ids.solid[b][v % 3];
	}

	private digRows() {
		const newDug = Math.max(0, Math.floor(this.depthPx / T));
		while (this.dugRows < newDug) {
			this.carveRow(this.dugRows);
			this.dugRows++;
		}
	}

	private carveRow(row: number) {
		const chunk = this.chunks.find(ch => row >= ch.startRow && row < ch.startRow + ROWS);
		if (chunk) {
			for (let c = SHAFT_L; c <= SHAFT_R; c++) chunk.layer.putTileAt(this.tileFor(row, c, true), c, row - chunk.startRow);
		}
		for (const g of this.worldGems.filter(g => g.row === row)) this.collectGem(g);
		for (const b of this.worldBugs.filter(b => b.row === row)) this.collectBug(b);

	}

	// =====================================================================
	// MATCH: gemas → casilleros → fusión → núcleo
	// =====================================================================

	private slotRect(i: number) {
		if (i === CORE) {
			const w = 97, h = 95, x = CORE_BOX.x + (CORE_BOX.w - w) / 2, y = CORE_BOX.y + 12;
			return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
		}
		// tablero: 5 columnas × 3 filas
		const pad = 14, gap = 8;
		const sw = (MATCH_W - pad * 2 - gap * (BOARD_COLS - 1)) / BOARD_COLS;
		const sh = (UI_H - pad * 2 - gap * (BOARD_ROWS - 1)) / BOARD_ROWS;
		const x = MATCH_X + pad + (i % BOARD_COLS) * (sw + gap);
		const y = UI_Y + pad + Math.floor(i / BOARD_COLS) * (sh + gap);
		return { x, y, w: sw, h: sh, cx: x + sw / 2, cy: y + sh / 2 };
	}

	/** Abre los casilleros cuyo candado ya se alcanzó por profundidad. */
	/** Candados: los que ya puedes pagar laten y su precio se pone verde. */
	private updateLocks(time: number) {
		for (let i = 0; i < SLOTS; i++) {
			if (this.slotOpen[i]) continue;
			const can = this.coins >= LOCK_PRICE[i];
			this.lockTexts[i].setColor(can ? "#9dff6b" : "#c9b27a");
			this.lockCoins[i].setAlpha(can ? 1 : 0.6);
			this.lockImgs[i].setScale(can ? 1 + 0.08 * Math.sin(time / 160 + i) : 1).setAlpha(can ? 1 : 0.75);
		}
	}

	/** Tocar un candado: si alcanzan las monedas, se paga y se abre. */
	private tryBuySlot(i: number) {
		const price = LOCK_PRICE[i];
		if (this.coins < price) {
			this.flash(`Te faltan ${price - this.coins} monedas`, "#ffb3a7");
			const lock = this.lockImgs[i];
			this.tweens.add({ targets: lock, x: lock.x + 6, duration: 50, yoyo: true, repeat: 3 });
			return;
		}
		this.coins -= price;
		this.slotOpen[i] = true;
		const r = this.slotRect(i);
		// las monedas "pagan": vuelan del HUD al candado
		for (let k = 0; k < Math.min(price, 12); k++) {
			const c = this.add.image(110, 126, "coin").setDepth(46).setScale(0.8);
			this.tweens.add({ targets: c, x: r.cx, y: r.cy, duration: 380, delay: k * 35, ease: "Cubic.easeIn", onComplete: () => c.destroy() });
		}
		const delay = Math.min(price, 12) * 35 + 300;
		this.time.delayedCall(delay, () => {
			const lock = this.lockImgs[i];
			this.lockTexts[i].setVisible(false);
			this.lockCoins[i].setVisible(false);
			this.tweens.killTweensOf(lock);
			this.tweens.add({
				targets: lock, y: lock.y - 40, alpha: 0, angle: 30, scale: 1.5, duration: 450, ease: "Cubic.easeOut",
				onComplete: () => lock.setVisible(false)
			});
			const ring = this.add.circle(r.cx, r.cy, 30).setStrokeStyle(5, 0xf2c94c, 1).setDepth(36);
			this.tweens.add({ targets: ring, scale: 2.2, alpha: 0, duration: 450, onComplete: () => ring.destroy() });
			this.starFx.setParticleTint(0xf2c94c);
			this.starFx.explode(10, r.cx, r.cy);
			this.cameras.main.shake(100, 0.003);
			this.flash("¡Nuevo casillero!", "#f2c94c");
		});
	}

	/** Gasta la carga de la gema del núcleo según la palanca. */
	private burnFuel(dt: number) {
		const core = this.tokens[CORE];
		if (!core) return;
		const before = core.charge;
		core.charge = before - (this.throttle * dt) / fuelSeconds(core.color);
		if (before >= 0.2 && core.charge < 0.2) this.flash("Combustible bajo", "#ff9f43");
		if (core.charge <= 0) {
			const r = this.slotRect(CORE);
			const color = GEM_TYPES[core.color].color;
			this.tokens[CORE] = null;
			this.arriving[CORE] = 0;
			const ring = this.add.circle(r.cx, r.cy, 30, color, 0.8).setDepth(36);
			this.tweens.add({ targets: ring, scale: 2.6, alpha: 0, duration: 450, onComplete: () => ring.destroy() });
			this.flash("¡Núcleo agotado!", "#ff6b5e");
			this.cameras.main.shake(150, 0.004);
		}
		this.updateSlots();
	}

	/** Panel estilo pizarra: sombra, contorno oscuro, borde claro, cuerpo oscuro con brillo arriba. */
	private drawPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r: number) {
		g.fillStyle(0x000000, 0.4); g.fillRoundedRect(x + 2, y + 7, w, h, r);
		g.fillStyle(UI_EDGE_DARK, 1); g.fillRoundedRect(x - 3, y - 3, w + 6, h + 6, r + 3);
		g.fillStyle(UI_EDGE, 1); g.fillRoundedRect(x, y, w, h, r);
		g.fillStyle(0x6f8196, 1); g.fillRoundedRect(x + 2, y + 4, w - 4, h - 6, r - 1);   // sombra del borde
		g.fillStyle(UI_HI, 1); g.fillRoundedRect(x + 5, y + 5, w - 10, h - 10, Math.max(2, r - 4));
		g.fillStyle(PANEL, 1); g.fillRoundedRect(x + 5, y + 9, w - 10, h - 14, Math.max(2, r - 4));
	}

	/** Casillero hundido: borde oscuro, sombra interior arriba, filo de luz abajo. */
	private drawWell(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r: number) {
		g.fillStyle(0x56687e, 1); g.fillRoundedRect(x - 1, y - 1, w + 2, h + 3, r + 1);   // filo de luz inferior
		g.fillStyle(UI_EDGE_DARK, 1); g.fillRoundedRect(x, y, w, h, r);
		g.fillStyle(SLOT, 1); g.fillRoundedRect(x + 2, y + 5, w - 4, h - 7, r - 2);
		g.fillStyle(0xffffff, 0.035); g.fillRoundedRect(x + 6, y + h * 0.55, w - 12, h * 0.4 - 4, r - 6);
	}

	private buildMatchPanel() {
		const g = this.add.graphics().setDepth(30);
		// "tubería" que une el núcleo con el tablero (primero, para que los paneles tapen sus extremos)
		const pipeY = CORE_BOX.y + 70, pw = 9;
		const pipe = (x: number, y: number, w: number, h: number) => {
			g.fillStyle(UI_EDGE_DARK, 1); g.fillRect(x - 3, y - 3, w + 6, h + 6);
			g.fillStyle(UI_EDGE, 1); g.fillRect(x, y, w, h);
			g.fillStyle(0xffffff, 0.35); g.fillRect(x, y, Math.min(w, 3), Math.min(h, 3) === h ? h : 3);
		};
		pipe(CORE_BOX.x - 37, pipeY, 37, pw);
		pipe(CORE_BOX.x - 37, pipeY, pw, UI_Y - pipeY + 10);
		pipe(CORE_BOX.x + CORE_BOX.w, pipeY, 37, pw);
		pipe(CORE_BOX.x + CORE_BOX.w + 37 - pw, pipeY, pw, UI_Y - pipeY + 10);
		this.drawPanel(g, MATCH_X, UI_Y, MATCH_W, UI_H, 22);
		this.drawPanel(g, CORE_BOX.x, CORE_BOX.y, CORE_BOX.w, CORE_BOX.h, 18);
		this.coreLabel = this.add.text(CORE_BOX.x + CORE_BOX.w / 2, CORE_BOX.y + CORE_BOX.h - 26, "", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "16px", color: "#ffffff", align: "center",
			stroke: "#0a0e14", strokeThickness: 4
		}).setOrigin(0.5).setDepth(31);

		for (let i = 0; i <= CORE; i++) {
			const r = this.slotRect(i);
			this.drawWell(g, r.x, r.y, r.w, r.h, 14);
			this.slotGlow.push(this.add.circle(r.cx, r.cy, 34, 0xffffff, 0).setDepth(30.5).setBlendMode(Phaser.BlendModes.ADD));
			this.slotDim.push(this.add.image(r.cx, r.cy, gemKey(0)).setScale(1.25).setAlpha(0.22).setDepth(31).setVisible(false));
			this.slotFill.push(this.add.image(r.cx, r.cy, gemKey(0)).setScale(1.25).setDepth(32).setVisible(false));
			this.slotText.push(this.add.text(r.x + r.w - 6, r.y + r.h - 4, "", {
				fontFamily: "Arial", fontStyle: "bold", fontSize: "15px", color: "#ffffff", stroke: "#0a0e14", strokeThickness: 4
			}).setOrigin(1, 1).setDepth(33));
			this.slotMult.push(this.add.text(r.cx, r.y + 3, "", {
				fontFamily: "Arial", fontSize: "12px", color: "#ffffff", stroke: "#0a0e14", strokeThickness: 3
			}).setOrigin(0.5, 0).setDepth(33));
			if (i < SLOTS) {
				const open = this.slotOpen[i];
				this.lockImgs.push(this.add.image(r.cx, r.cy - 10, "lock").setDepth(33).setVisible(!open));
				this.lockCoins.push(this.add.image(r.cx - 14, r.cy + 28, "coin").setScale(0.75).setDepth(33).setVisible(!open));
				this.lockTexts.push(this.add.text(r.cx - 3, r.cy + 28, `${LOCK_PRICE[i]}`, {
					fontFamily: "Arial", fontStyle: "bold", fontSize: "16px", color: "#f2c94c", stroke: "#0a0e14", strokeThickness: 4
				}).setOrigin(0, 0.5).setDepth(33).setVisible(!open));
			}
			this.add.zone(r.x, r.y, r.w, r.h).setOrigin(0, 0).setDepth(34)
				.setInteractive({ useHandCursor: true })
				.on("pointerdown", (p: Phaser.Input.Pointer) => {
					if (i < SLOTS && this.boardBugs[i]) this.squashBug(i);
					else if (i < SLOTS && !this.slotOpen[i]) this.tryBuySlot(i);
					else this.startDrag(i, p);
				});
		}

		this.slotFrameG = this.add.graphics().setDepth(33);
		this.slotChargeG = this.add.graphics().setDepth(30.3);
		this.sparkles = this.add.particles(0, 0, "px", {
			speed: { min: 10, max: 40 }, lifespan: 600, scale: { start: 1, end: 0 }, alpha: { start: 1, end: 0 },
			blendMode: Phaser.BlendModes.ADD, emitting: false
		});
		this.sparkles.setDepth(35);

		// vista previa de la fusión mientras arrastras
		this.preview = this.add.image(0, 0, gemKey(0)).setScale(1.3).setAlpha(0.9).setDepth(79).setVisible(false);
		this.previewText = this.add.text(0, 0, "", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "18px", color: "#ffffff", backgroundColor: "#000000cc", padding: { x: 8, y: 4 }
		}).setOrigin(0.5, 1).setDepth(81).setVisible(false);

		this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
			if (!this.drag) return;
			this.drag.img.setPosition(p.x, p.y);
			this.updatePreview(p.x, p.y);
		});
		this.input.on("pointerup", (p: Phaser.Input.Pointer) => this.endDrag(p));
		this.updateSlots();
	}

	private updateSlots() {
		for (let i = 0; i <= CORE; i++) {
			const t = this.tokens[i];
			const dim = this.slotDim[i], fill = this.slotFill[i], txt = this.slotText[i], mult = this.slotMult[i];
			if (!t) { dim.setVisible(false); fill.setVisible(false); txt.setText(""); mult.setText(""); continue; }
			mult.setText(pips(t.color)).setColor(css(TIER_COLORS[tierOf(t.color)]));
			const shown = Math.max(0, t.charge - this.arriving[i]);   // la carga sube cuando la gema llega
			const dragging = this.drag?.from === i || this.hiddenSlots.has(i);
			// la gema siempre se ve completa (para reconocer el tipo); la carga la marca el casillero
			dim.setVisible(false);
			fill.setTexture(gemKey(t.color)).setCrop().setVisible(!dragging).setAlpha(shown > 0.001 ? 1 : 0.55);
			txt.setText(i === CORE ? "" : `${Math.round(shown * 100)}%`).setColor(shown >= 0.999 ? "#9dff6b" : "#ffffff");
		}
		// nivel de energía: el casillero se llena de color desde abajo
		const cg = this.slotChargeG;
		cg.clear();
		for (let i = 0; i <= CORE; i++) {
			const t = this.tokens[i];
			if (!t || this.hiddenSlots.has(i) || this.drag?.from === i) continue;
			const shown = Math.max(0, Math.min(1, t.charge - this.arriving[i]));
			if (shown <= 0.001) continue;
			const r = this.slotRect(i);
			const inset = 4, h = (r.h - inset * 2) * shown;
			const full = shown >= 0.999;
			cg.fillStyle(full ? 0x9dff6b : TIER_COLORS[tierOf(t.color)], full ? 0.45 : 0.38);
			cg.fillRoundedRect(r.x + inset, r.y + r.h - inset - h, r.w - inset * 2, h,
				{ tl: h > r.h - 20 ? 10 : 0, tr: h > r.h - 20 ? 10 : 0, bl: 10, br: 10 });
			// línea brillante en la superficie del "líquido"
			if (!full) { cg.fillStyle(0xffffff, 0.5); cg.fillRect(r.x + inset + 2, r.y + r.h - inset - h, r.w - inset * 2 - 4, 2); }
		}

		// marcos de rareza
		this.slotFrameG.clear();
		for (let i = 0; i <= CORE; i++) {
			const t = this.tokens[i];
			if (!t) continue;
			const r = this.slotRect(i);
			this.slotFrameG.lineStyle(4, TIER_COLORS[tierOf(t.color)], 1);
			this.slotFrameG.strokeRoundedRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4, 13);
		}
		const core = this.tokens[CORE];
		if (core) {
			const secs = Math.ceil(core.charge * fuelSeconds(core.color) / (this.throttle > 0 ? this.throttle : 1));   // en OFF: tiempo al 100 %
			this.coreLabel.setText(`${Math.ceil(core.charge * 100)}%  x${fmtMult(core.color)}\n~${secs}s`)
				.setColor(core.charge < 0.2 ? "#ff9f43" : "#ffffff");
		} else {
			this.coreLabel.setText("NÚCLEO\nvacío").setColor("#ffffff");
		}
	}

	/** Brillo y destellos según el nivel de cada gema: las comunes quietas, las altas brillan. */
	private animateSlots(time: number, delta: number) {
		this.sparkleTimer += delta;
		const emit = this.sparkleTimer > 90;
		if (emit) this.sparkleTimer = 0;
		for (let i = 0; i <= CORE; i++) {
			const t = this.tokens[i];
			const glow = this.slotGlow[i];
			if (!t || this.drag?.from === i) { glow.setAlpha(0); continue; }
			const lvl = tierOf(t.color);
			const pulse = 0.6 + 0.4 * Math.sin(time / (420 - lvl * 40) + i);
			glow.setFillStyle(TIER_COLORS[lvl], 1).setAlpha(lvl >= 1 ? (0.08 + 0.05 * lvl) * pulse : 0).setScale(0.9 + 0.08 * lvl);
			// destellos desde "Rara" (nivel 2); más seguidos cuanto más alto
			if (emit && lvl >= 2 && Math.random() < 0.08 * (lvl - 1)) {
				const r = this.slotRect(i);
				this.sparkles.setParticleTint(TIER_COLORS[lvl]);
				this.sparkles.explode(lvl >= 5 ? 3 : 1, r.cx + Phaser.Math.Between(-30, 30), r.cy + Phaser.Math.Between(-30, 30));
			}
		}
	}

	private updatePreview(x: number, y: number) {
		const to = this.slotAt(x, y);
		const from = this.drag!.from;
		const a = this.tokens[from], b = to >= 0 ? this.tokens[to] : null;
		const canMerge = a && b && to !== from && a.color === b.color && a.color + 1 < GEM_TYPES.length && this.arriving[to] < 0.001;
		if (!canMerge) { this.preview.setVisible(false); this.previewText.setVisible(false); return; }
		const next = a!.color + 1;
		const r = this.slotRect(to);
		const charge = Math.min(1, a!.charge + b!.charge);
		this.preview.setTexture(gemKey(next)).setPosition(r.cx, r.cy).setVisible(true);   // fantasma del resultado sobre el destino
		this.previewText.setText(`→ ${this.unlocked[next] ? GEM_TYPES[next].name : "¿?"} ${pips(next)}  ${Math.round(charge * fuelSeconds(next))}s`)
			.setColor(css(TIER_COLORS[tierOf(next)])).setPosition(r.cx, r.y - 6).setVisible(true);
		// que no se salga de la pantalla
		const half = this.previewText.width / 2;
		this.previewText.setX(Phaser.Math.Clamp(r.cx, half + 6, W - half - 6));
	}

	private canDrag(i: number) {
		return i !== CORE && this.tokens[i] !== null && this.arriving[i] < 0.001 && !this.hiddenSlots.has(i);
	}

	// ---------- arrastre ----------

	private startDrag(i: number, p: Phaser.Input.Pointer) {
		if (this.drag || !this.canDrag(i)) return;
		const img = this.add.image(p.x, p.y, gemKey(this.tokens[i]!.color)).setScale(1.5).setDepth(80);
		this.drag = { from: i, img };
		this.tweens.add({ targets: img, scale: 1.65, duration: 100, yoyo: true });
		this.updateSlots();
	}

	private slotAt(x: number, y: number) {
		for (let i = 0; i < SLOTS; i++) {             // el núcleo no es un destino válido
			if (!this.slotOpen[i]) continue;
			const r = this.slotRect(i);
			if (x >= r.x - 6 && x <= r.x + r.w + 6 && y >= r.y - 6 && y <= r.y + r.h + 6) return i;
		}
		return -1;
	}

	private endDrag(p: Phaser.Input.Pointer) {
		if (!this.drag) return;
		this.preview.setVisible(false);
		this.previewText.setVisible(false);
		const { from, img } = this.drag;
		this.drag = null;
		const to = this.slotAt(p.x, p.y);
		const cr = this.slotRect(CORE);
		if (p.x >= cr.x && p.x <= cr.x + cr.w && p.y >= cr.y && p.y <= cr.y + cr.h) {
			this.flash("El núcleo usa solo tu gema más poderosa", "#7ff6ff");
		}
		const landed = to >= 0 && to !== from && this.drop(from, to);
		const r = this.slotRect(landed ? to : from);
		this.tweens.add({
			targets: img, x: r.cx, y: r.cy, scale: 1.25, duration: landed ? 80 : 160, ease: "Cubic.easeOut",
			onComplete: () => { img.destroy(); this.updateSlots(); }
		});
		this.updateSlots();
	}

	/** Suelta la gema de `a` en `b`. Devuelve true si algo cambió. */
	private drop(a: number, b: number): boolean {
		if (a === CORE || b === CORE) return false;         // el núcleo solo cambia solo
		if (b < SLOTS && this.boardBugs[b]) return false;   // casillero ocupado por un bicho
		const ta = this.tokens[a]!, tb = this.tokens[b];
		if (this.arriving[b] > 0.001) return false;

		// casillero vacío → mover
		if (!tb) {
			this.tokens[b] = ta; this.tokens[a] = null;
			if (b === CORE) this.coreEquipped();
			return true;
		}

		// igual → fusionar con cualquier carga: la nueva gema suma las cargas (máx. 100 %),
		// pero su tiempo de combustible usa el multiplicador (mayor) de su tipo
		if (tb.color === ta.color) {
			const next = ta.color + 1;
			if (next >= GEM_TYPES.length) { this.flash("Nivel máximo", "#ffffff"); return false; }
			this.tokens[b] = { color: next, charge: Math.min(1, ta.charge + tb.charge) };   // las cargas se suman (máx. 100 %)
			this.tokens[a] = null;
			const discovering = !this.unlocked[next];
			this.mergeFx(b, next);
			this.mergeBoost(next, b);
			this.autoCoreWait = discovering ? 2000 : AUTO_CORE_DELAY;   // deja terminar el festejo de "¡NUEVA!"
			return true;
		}

		// distinta → intercambiar
		this.tokens[b] = ta; this.tokens[a] = tb;
		if (a === CORE || b === CORE) this.coreEquipped();
		return true;
	}

	private buildJuice() {
		this.burstFx = this.add.particles(0, 0, "px", {
			speed: { min: 140, max: 420 }, angle: { min: 0, max: 360 }, gravityY: 500,
			lifespan: { min: 380, max: 700 }, scale: { start: 1.8, end: 0 }, rotate: { min: 0, max: 360 }, emitting: false
		}).setDepth(78);
		this.starFx = this.add.particles(0, 0, "star", {
			speed: { min: 60, max: 220 }, angle: { min: 0, max: 360 }, lifespan: { min: 500, max: 900 },
			scale: { start: 1.1, end: 0 }, rotate: { start: 0, end: 270 }, blendMode: Phaser.BlendModes.ADD, emitting: false
		}).setDepth(79);
		this.chunkFx = this.add.particles(0, 0, "chunk", {
			speed: { min: 150, max: 480 }, angle: { min: 0, max: 360 }, gravityY: 1100,
			lifespan: { min: 600, max: 1000 }, scale: { start: 1.3, end: 0.4 }, rotate: { min: 0, max: 360 },
			tint: [0xc4c6d0, 0x9a9daa, 0x6b6e7a, 0xe1e3ea], emitting: false
		}).setDepth(8);
		this.sparkFx = this.add.particles(0, 0, "px", {
			speed: { min: 120, max: 360 }, angle: { min: 200, max: 340 }, gravityY: 700, lifespan: { min: 200, max: 420 },
			scale: { start: 1, end: 0 }, tint: [0xffffff, 0xffe066, 0xffb347], blendMode: Phaser.BlendModes.ADD, emitting: false
		}).setDepth(8);
		this.steamFx = this.add.particles(0, 0, "px", {
			speed: { min: 30, max: 90 }, angle: { min: 250, max: 290 }, lifespan: { min: 700, max: 1200 },
			scale: { start: 2.5, end: 6 }, alpha: { start: 0.5, end: 0 }, tint: [0xffffff, 0xdddddd], emitting: false
		}).setDepth(11);
		this.confettiFx = this.add.particles(0, 0, "px", {
			speed: { min: 200, max: 520 }, angle: { min: 225, max: 315 }, gravityY: 900,
			lifespan: { min: 900, max: 1400 }, scale: { start: 1.6, end: 0.6 }, rotate: { min: 0, max: 360 },
			tint: [0xffd23f, 0xff6b9d, 0x6fd16f, 0x4fc3ff, 0xffffff, 0xb57bff], emitting: false
		}).setDepth(80);
	}

	/** La fusión: choque, destello, onda, chispas y la gema nueva que "salta" del casillero. */
	private mergeFx(slot: number, type: number) {
		const r = this.slotRect(slot);
		const tier = tierOf(type);
		const tierCol = TIER_COLORS[tier];
		const gemCol = GEM_TYPES[type].color;
		const fill = this.slotFill[slot], dim = this.slotDim[slot];
		const isNew = !this.unlocked[type];
		if (isNew) { this.unlocked[type] = true; this.unlockRow[type] = Math.floor(this.depthPx / T); }

		// la gema resultante aparece tras el "golpe" (cuando llega la que arrastraste)
		this.tweens.killTweensOf([fill, dim]);
		fill.setScale(0.1).setAngle(-20);
		dim.setScale(0.1);
		this.time.delayedCall(70, () => {
			// destello blanco
			const flashC = this.add.circle(r.cx, r.cy, 42, 0xffffff, 1).setDepth(77).setBlendMode(Phaser.BlendModes.ADD);
			this.tweens.add({ targets: flashC, scale: 1.9, alpha: 0, duration: 180, ease: "Cubic.easeOut", onComplete: () => flashC.destroy() });
			// ondas de choque del color de la rareza
			[0, 90].forEach((delay, k) => {
				const ring = this.add.circle(r.cx, r.cy, 30).setStrokeStyle(k ? 3 : 6, tierCol, 1).setDepth(76);
				this.tweens.add({
					targets: ring, scale: 2.4 + tier * 0.25 + k * 0.6, alpha: 0, duration: 420 + k * 120, delay, ease: "Cubic.easeOut",
					onComplete: () => ring.destroy()
				});
			});
			// chispas (color de la gema y de la rareza) y estrellas, más cuanto más alto el nivel
			this.burstFx.setParticleTint(gemCol);
			this.burstFx.explode(10 + tier * 4, r.cx, r.cy);
			this.burstFx.setParticleTint(tierCol);
			this.burstFx.explode(6 + tier * 3, r.cx, r.cy);
			this.starFx.setParticleTint(0xffffff);
			this.starFx.explode(4 + tier * 2, r.cx, r.cy);
			// la gema salta con rebote y se acomoda girando
			this.tweens.add({ targets: [fill, dim], scale: 1.75, duration: 170, ease: "Back.easeOut",
				onComplete: () => this.tweens.add({ targets: [fill, dim], scale: 1.25, duration: 260, ease: "Bounce.easeOut" }) });
			this.tweens.add({ targets: fill, angle: 0, duration: 420, ease: "Elastic.easeOut" });
			// golpe de cámara proporcional al nivel
			this.cameras.main.shake(90 + tier * 25, 0.0025 + tier * 0.0012);
			// etiqueta flotante con nombre, rareza y combustible
			const t = this.tokens[slot];
			const label = this.add.text(r.cx, r.y - (isNew ? 30 : 4), `${GEM_TYPES[type].name} ${pips(type)}`, {   // si es nueva, deja sitio al cartel
				fontFamily: "Arial", fontStyle: "bold", fontSize: "22px", color: css(tierCol), stroke: "#1a0f0d", strokeThickness: 6
			}).setOrigin(0.5, 1).setDepth(82).setScale(0.3);
			label.setX(Phaser.Math.Clamp(r.cx, label.width / 2 + 6, W - label.width / 2 - 6));
			const sub = t ? this.add.text(label.x, label.y + 22, `+${Math.round(t.charge * fuelSeconds(type))}s`, {
				fontFamily: "Arial", fontStyle: "bold", fontSize: "16px", color: "#ffffff", stroke: "#1a0f0d", strokeThickness: 5
			}).setOrigin(0.5, 1).setDepth(82).setAlpha(0) : null;
			this.tweens.add({ targets: label, scale: 1, duration: 220, ease: "Back.easeOut" });
			this.tweens.add({ targets: label, y: label.y - 50, alpha: 0, delay: 650, duration: 450, onComplete: () => label.destroy() });
			if (sub) {
				this.tweens.add({ targets: sub, alpha: 1, y: sub.y - 14, duration: 200, delay: 120 });
				this.tweens.add({ targets: sub, y: sub.y - 60, alpha: 0, delay: 750, duration: 450, onComplete: () => sub.destroy() });
			}
			if (isNew) this.discoverFx(slot, type);
			this.updateSlots();
		});
		if (slot === CORE) this.coreEquipped();
	}

	/** Primera vez que se crea un tipo de gema: rayos de luz, "¡NUEVA!", confeti. */
	private discoverFx(slot: number, type: number) {
		const r = this.slotRect(slot);
		const tierCol = TIER_COLORS[tierOf(type)];
		// rayos girando detrás de la gema
		const rays = this.add.image(r.cx, r.cy, "rays").setDepth(30.6).setTint(tierCol).setBlendMode(Phaser.BlendModes.ADD)
			.setScale(0.2).setAlpha(0);
		this.tweens.add({ targets: rays, scale: 1.1, alpha: 0.95, duration: 300, ease: "Back.easeOut" });
		this.tweens.add({ targets: rays, angle: 180, duration: 2200 });
		this.tweens.add({ targets: rays, alpha: 0, scale: 0.6, delay: 1600, duration: 600, onComplete: () => rays.destroy() });
		// confeti desde el casillero
		this.confettiFx.explode(36, r.cx, r.cy);
		this.starFx.setParticleTint(tierCol);
		this.time.delayedCall(250, () => this.starFx.explode(10, r.cx, r.cy));
		// cartel "¡NUEVA!" pegado al casillero
		const badge = this.add.text(r.cx, r.y + 6, "¡NUEVA!", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "20px", color: "#1a0f0d", backgroundColor: "#ffd23f", padding: { x: 7, y: 3 }
		}).setOrigin(0.5).setDepth(83).setScale(0).setAngle(-8);
		badge.setX(Phaser.Math.Clamp(r.cx, badge.width / 2 + 6, W - badge.width / 2 - 6));
		this.tweens.add({ targets: badge, scale: 1.15, duration: 260, delay: 150, ease: "Back.easeOut" });
		this.tweens.add({ targets: badge, angle: 8, duration: 180, yoyo: true, repeat: 3, delay: 400 });
		this.tweens.add({ targets: badge, y: badge.y - 30, alpha: 0, delay: 1700, duration: 400, onComplete: () => badge.destroy() });
		// la gema se balancea y el contador de la colección late
		this.time.delayedCall(450, () => this.tweens.add({ targets: this.slotFill[slot], angle: { from: -14, to: 14 }, duration: 160, yoyo: true, repeat: 2,
			onComplete: () => this.slotFill[slot].setAngle(0) }));
		this.tweens.add({ targets: this.hud, scale: 1.08, duration: 120, yoyo: true, repeat: 1 });
		// pausa dramática: un pelín de cámara lenta
		this.tweens.timeScale = 0.55;
		this.time.delayedCall(220, () => { this.tweens.timeScale = 1; });
	}

	/** "Cambio de marcha": la gema nueva sube la velocidad máxima; se muestra junto al velocímetro con un empujón. */
	private gearUp(ratio: number) {
		const { x, y, w } = SPEEDO;
		const t = this.add.text(x + w / 2, y - 8, `VELOCIDAD\n×${ratio.toFixed(1)}`, {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "24px", color: "#7ff6ff", align: "center",
			stroke: "#0a0e14", strokeThickness: 6, lineSpacing: -2
		}).setOrigin(0.5, 1).setDepth(60).setScale(0.3);
		this.tweens.add({ targets: t, scale: 1, duration: 260, ease: "Back.easeOut" });
		this.tweens.add({ targets: t, y: y - 40, alpha: 0, delay: 1100, duration: 450, onComplete: () => t.destroy() });
		this.tweens.add({ targets: this.speedText, scale: 1.35, duration: 120, yoyo: true, repeat: 2 });
		this.boostMs = Math.max(this.boostMs, 1200);           // empujón inmediato
		this.cameras.main.shake(160, 0.004);
	}

	/** Si cambia la gema del núcleo, la palanca se reajusta para que la velocidad no salte. */
	private rescaleLeverOnCoreChange() {
		const core = this.tokens[CORE];
		if (!core || core.color === this.lastCoreType) return;
		const k = corePower(this.lastCoreType) / corePower(core.color);
		this.lastCoreType = core.color;
		if (this.throttle <= 0) return;
		this.setThrottle(this.throttle * k);
		if (k < 1) {
			this.gearUp(1 / k);
			// más potente: la palanca baja y se invita a subirla
			// después del aviso "Núcleo: ..." que sale cuando la gema llega
			this.time.delayedCall(500, () => this.flash(`¡Más potencia! Sube la palanca (máx. ${Math.round(corePower(core.color) * 100)}%)`, "#7ff6ff"));
			this.tweens.add({ targets: [this.handle, this.handleText], scaleX: 1.12, scaleY: 1.12, duration: 140, yoyo: true, repeat: 2 });
			const arrow = this.add.text(LEVER_X + LEVER_W / 2, this.handle.y - HANDLE_H / 2 - 6, "▲", {
				fontFamily: "Arial", fontSize: "34px", color: "#7ff6ff", stroke: "#000000", strokeThickness: 5
			}).setOrigin(0.5, 1).setDepth(40);
			this.tweens.add({ targets: arrow, y: arrow.y - 22, duration: 300, yoyo: true, repeat: 3,
				onComplete: () => arrow.destroy() });
		}
	}

	/** Boost corto al fusionar: más largo cuanto mayor la gema creada; se acumula. */
	// ---------- bichos ----------

	private spawnRowBug(row: number) {
		if (row < BUG_FROM || this.noGemRows.has(row)) return;
		const rng = new Phaser.Math.RandomDataGenerator([`bug-${row}`]);
		if (rng.frac() >= BUG_CHANCE) return;
		const x = rng.between(SHAFT_L, SHAFT_R) * T + T / 2;
		const img = this.add.image(x, -200, "bug").setScale(0.75).setDepth(2.5).setData("x", x);
		this.worldBugs.push({ img, row });
	}

	private collectBug(b: { img: Phaser.GameObjects.Image; row: number }) {
		this.worldBugs = this.worldBugs.filter(x => x !== b);
		const slot = this.tokens.slice(0, SLOTS).findIndex((t, i) => t === null && this.slotOpen[i] && !this.boardBugs[i]);
		if (slot < 0) {
			// sin sitio: se escapa por el costado
			this.tweens.add({ targets: b.img, x: b.img.x < W / 2 ? -60 : W + 60, angle: 90, duration: 700, onComplete: () => b.img.destroy() });
			return;
		}
		const r = this.slotRect(slot);
		const hp = bugHp(b.row);
		const hpText = this.add.text(r.x + r.w - 6, r.y + r.h - 4, "", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "15px", color: "#ffb3a7", stroke: "#3a1f1c", strokeThickness: 3
		}).setOrigin(1, 1).setDepth(36);
		const bug = { img: b.img.setDepth(35), hp, maxHp: hp, ready: false, hpText };
		this.boardBugs[slot] = bug;
		this.tweens.add({
			targets: b.img, x: r.cx, y: r.cy, scale: 1, duration: 450, ease: "Cubic.easeIn",
			onComplete: () => {
				bug.ready = true;
				this.tweens.add({ targets: b.img, scaleX: 1.2, scaleY: 0.85, duration: 90, yoyo: true });
				if (!this.bugTipShown) { this.bugTipShown = true; this.flash("¡Un bicho! Tócalo varias veces para aplastarlo", "#ffb3a7"); }
			}
		});
		this.updateSlots();
	}

	/** Los bichos en el tablero se mueven: patitas (giro) y pequeños pasos dentro del casillero. */
	private animateBoardBugs(time: number) {
		this.boardBugs.forEach((bug, i) => {
			if (!bug || !bug.ready) return;
			const r = this.slotRect(i);
			const t = time / 1000 + i * 1.7;
			bug.img.setPosition(r.cx + Math.sin(t * 1.3) * 12, r.cy + Math.cos(t * 0.9) * 8)
				.setAngle(Math.sin(t * 1.3 + Math.PI / 2) * 25 + Math.sin(time / 45) * 4);
			bug.hpText.setText("●".repeat(bug.hp) + "○".repeat(bug.maxHp - bug.hp));
		});
	}

	private squashBug(i: number) {
		const bug = this.boardBugs[i];
		if (!bug || !bug.ready) return;
		bug.hp--;
		const x = bug.img.x, y = bug.img.y;
		this.burstFx.setParticleTint(0xc77b30);
		this.burstFx.explode(6, x, y);
		this.cameras.main.shake(60, 0.002);
		if (bug.hp > 0) {
			// golpe: se aplasta un momento y parpadea en rojo
			this.tweens.killTweensOf(bug.img);
			bug.img.setScale(1);
			this.tweens.add({ targets: bug.img, scaleX: 1.25, scaleY: 0.6, duration: 70, yoyo: true });
			bug.img.setTint(0xff7a6a);
			this.time.delayedCall(70, () => bug.img.clearTint());
			return;
		}
		// ¡splat!
		this.boardBugs[i] = null;
		bug.hpText.destroy();
		this.tweens.killTweensOf(bug.img);
		this.tweens.add({ targets: bug.img, scaleX: 1.6, scaleY: 0.2, alpha: 0, duration: 260, ease: "Cubic.easeOut", onComplete: () => bug.img.destroy() });
		const splat = this.add.circle(x, y, 30, 0x8a4a1a, 0.85).setDepth(34).setScale(0.3);
		this.tweens.add({ targets: splat, scale: 1.2, duration: 120, ease: "Back.easeOut" });
		this.tweens.add({ targets: splat, alpha: 0, delay: 500, duration: 600, onComplete: () => splat.destroy() });
		this.burstFx.setParticleTint(0x9be35a);
		this.burstFx.explode(14, x, y);
		this.burstFx.setParticleTint(0xc77b30);
		this.burstFx.explode(12, x, y);
		this.cameras.main.shake(140, 0.005);
		for (let k = 0; k < BUG_COINS; k++) {
			const coin = this.add.image(x, y, "coin").setDepth(46);
			this.tweens.add({
				targets: coin, x: 110, y: 126, scale: 0.6, duration: 520, delay: 120 + k * 80, ease: "Cubic.easeIn",
				onComplete: () => { coin.destroy(); this.coins++; }
			});
		}
		const label = this.add.text(x, y - 30, "¡SPLAT!", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "26px", color: "#9be35a", stroke: "#1a0f0d", strokeThickness: 6
		}).setOrigin(0.5).setDepth(47).setScale(0.4);
		this.tweens.add({ targets: label, scale: 1, duration: 160, ease: "Back.easeOut" });
		this.tweens.add({ targets: label, y: y - 80, alpha: 0, delay: 400, duration: 500, onComplete: () => label.destroy() });
		this.updateSlots();
	}

	// ---------- rocas ----------

	private spawnRowRock(row: number) {
		const rng = new Phaser.Math.RandomDataGenerator([`rock-${row}`]);
		// decorativas a los lados
		if (row > 1 && rng.frac() < 0.07) {
			const side = rng.frac() < 0.5;
			const x = side ? rng.between(20, SHAFT_L * T - 50) : rng.between((SHAFT_R + 1) * T + 50, W - 20);
			const img = this.add.image(x, -300, `rock${rng.between(0, 2)}`).setOrigin(0.5, 0).setScale(rng.realInRange(0.55, 0.8))
				.setFlipX(rng.frac() < 0.5).setDepth(1.5);
			this.decor.push({ img, row });
		}
		// rocas que bloquean el canal
		// jefe (roca roja) en su metro, si hay un poco de espacio con la roca anterior
		const red = row >= this.nextBossRow && row - this.lastRockRow >= 10;
		if (!red && (row < ROCK_FROM || row - this.lastRockRow < ROCK_MIN_GAP || rng.frac() >= ROCK_CHANCE)) return;
		if (red) this.nextBossRow = row + BOSS_EVERY + rng.between(-BOSS_JITTER, BOSS_JITTER);
		this.lastRockRow = row;
		for (let k = -1; k <= ROCK_ROWS + (red ? 2 : 0); k++) this.noGemRows.add(row + k);
		const x = W / 2 + rng.between(-20, 20);
		const scale = red ? RED_SCALE : 1.45;
		const img = this.add.image(x, -300, `rock${rng.between(0, 2)}`).setOrigin(0.5, 0).setScale(scale).setFlipX(rng.frac() < 0.5).setDepth(3);
		if (red) img.setTint(0xff6a55);
		const crack = this.add.image(x, -300, "crack1").setOrigin(0.5, 0).setScale(scale).setDepth(3.1).setVisible(false).setFlipX(img.flipX);
		const bar = this.add.graphics().setDepth(6);
		const hp = rockHp(row) * (red ? RED_HP_MUL : 1);
		const dpsText = this.add.text(x, -300, "", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "15px", color: "#ffffff", stroke: "#000000", strokeThickness: 4
		}).setOrigin(0.5, 0).setDepth(6);
		const rock: Rock = { img, crack, bar, row, x, hp, maxHp: hp, hitT: 0, touched: false, dps: 0, dpsText, red, green: false, scale, dropAt: 1 - BOSS_DROP_STEP };
		img.setInteractive({ useHandCursor: true }).on("pointerdown", (p: Phaser.Input.Pointer) => this.tapRock(rock, p.x, p.y));
		this.rocks.push(rock);
	}

	/** La roca viva más cercana por delante de la punta. */
	private blockingRock(): Rock | undefined {
		let best: Rock | undefined;
		for (const r of this.rocks) {
			if (r.hp <= 0 || r.row * T + 14 < this.depthPx - 1) continue;
			if (!best || r.row < best.row) best = r;
		}
		return best;
	}

	private grindRock(r: Rock, dmg: number, time: number) {
		r.hp -= dmg;
		// chispas y polvo en el punto de contacto
		if (time - r.hitT > 45) {
			r.hitT = time;
			this.sparkFx.explode(3, W / 2 + Phaser.Math.Between(-30, 30), TIP_Y - 4);
			this.emitters[bandIndexForRow(r.row)].explode(2, W / 2 + Phaser.Math.Between(-60, 60), TIP_Y - 6);
			const base = r.red ? (r.green ? 0x7dff8a : 0xff6a55) : 0xffffff;
			const dim = r.red ? (r.green ? 0x5ed96d : 0xd94a3a) : 0xd8d8e0;
			r.img.setTint(Math.floor(time / 90) % 2 ? base : dim);
		}
		this.afterRockDamage(r);
	}

	private afterRockDamage(r: Rock) {
		const f = r.hp / r.maxHp;
		// el jefe va soltando gemas a medida que pierde vida
		while (r.red && r.hp > 0 && f <= r.dropAt) {
			r.dropAt -= BOSS_DROP_STEP;
			this.bossDrop(r);
		}
		if (r.red && !r.green && f <= RED_GREEN_AT && r.hp > 0) {
			r.green = true;
			r.img.setTint(0x7dff8a);
			const ring = this.add.circle(r.x, r.img.y + r.img.displayHeight / 2, 60).setStrokeStyle(6, 0x7dff8a, 1).setDepth(7);
			this.tweens.add({ targets: ring, scale: 2.2, alpha: 0, duration: 450, onComplete: () => ring.destroy() });
			this.flash("¡Roca en verde! A toda potencia", "#9dff6b");
			this.tweens.add({ targets: [this.handle, this.handleText], scaleX: 1.12, scaleY: 1.12, duration: 140, yoyo: true, repeat: 2 });
		}
		r.crack.setTexture(f > 0.66 ? "crack1" : f > 0.33 ? "crack2" : "crack3");
		if (r.hp <= 0 && this.rocks.includes(r)) this.breakRock(r);
	}

	/** El jugador toca la roca: ayuda al taladro mientras la está moliendo. */
	private tapRock(r: Rock, px: number, py: number) {
		if (r.hp <= 0 || !this.rocks.includes(r)) return;
		const engaged = this.grinding && this.blockingRock() === r;
		if (!engaged) {
			this.tweens.add({ targets: [r.img, r.crack], x: r.x + 5, duration: 40, yoyo: true, repeat: 1 });
			this.flash("Acércate con el taladro para romperla", "#c9ced6");
			return;
		}
		const dmg = r.maxHp * TAP_DMG;
		r.hp -= dmg;
		this.recoil = Math.min(this.recoil, -1.5 * DP);
		this.kickCabin(25);
		// golpe: rebote de la roca, destello y chispas donde tocó
		this.tweens.killTweensOf([r.img, r.crack]);
		r.img.setScale(r.scale); r.crack.setScale(r.scale);
		this.tweens.add({ targets: [r.img, r.crack], scaleX: r.scale * 0.94, scaleY: r.scale * 1.05, duration: 60, yoyo: true });
		const hit = this.add.circle(px, py, 16, 0xffffff, 0.9).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: hit, scale: 2.2, alpha: 0, duration: 160, onComplete: () => hit.destroy() });
		this.sparkFx.explode(6, px, py);
		this.chunkFx.explode(2, px, py);
		this.cameras.main.shake(50, 0.0015);
		const t = this.add.text(px + Phaser.Math.Between(-12, 12), py - 10, `-${Math.round(TAP_DMG * 100)}%`, {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "20px", color: "#ffffff", stroke: "#000000", strokeThickness: 5
		}).setOrigin(0.5).setDepth(47);
		this.tweens.add({ targets: t, y: t.y - 45, alpha: 0, duration: 520, ease: "Cubic.easeOut", onComplete: () => t.destroy() });
		this.afterRockDamage(r);
	}

	/** Borde rojo latiendo mientras una roca roja (aún no verde) está cerca o se está moliendo. */
	private updateRedAlert(time: number, dt: number) {
		let danger: Rock | undefined;
		for (const r of this.rocks) {
			const ahead = r.row * T - this.depthPx;
			if (r.red && !r.green && r.hp > 0 && ahead < 560 && ahead > -40) { danger = r; break; }
		}
		if (danger && !danger.warned) {
			danger.warned = true;
			this.bossBanner();
		}
		const target = danger ? 1 : 0;
		this.alertLevel += (target - this.alertLevel) * Math.min(1, dt * 4);
		const pulse = 0.55 + 0.45 * Math.sin(time / (this.heat > 0.6 ? 110 : 220));
		this.vignette.setAlpha(Math.min(1, this.alertLevel * (0.35 + 0.45 * pulse) + (this.overheatMs > 0 ? 0.25 : 0)));
	}

	private rigTint(c: number | null) {
		for (const p of this.rigParts) { if (c === null) p.clearTint(); else p.setTint(c); }
	}

	/**
	 * Animación del vehículo: broca que gira con inercia (palanca × potencia; más rápido al moler),
	 * orugas que avanzan al bajar, pistones que bombean (y martillan contra rocas), cabina que se mece,
	 * humo de las rejillas y retroceso en los impactos.
	 */
	private animateRig(time: number, dt: number, active: boolean, power: number) {
		const snap = (v: number) => Math.round(v / DP) * DP;      // moverse en píxeles enteros del pixel art
		// broca: gira con inercia según palanca × potencia (más rápido al moler)
		const target = active ? Math.min(2.6, this.throttle * (1 + Math.log2(power) * 0.45) * (this.grinding ? 1.5 : 1)) : 0;
		this.bitSpin += (target - this.bitSpin) * Math.min(1, dt * (target > this.bitSpin ? 5 : 1.6));
		this.bitPhase += this.bitSpin * 22 * dt;
		this.rigBit.setFrame(`broca_${Math.floor(this.bitPhase) % BIT_FRAMES}`);

		// bombeo: la broca baja/sube, el cuerpo inferior la acompaña a medias (los pistones se deslizan)
		let pump = 0;
		if (active && this.grinding) pump = Math.abs(Math.sin(time * 0.045)) * 2.4 * DP;
		else if (active) pump = (Math.sin(time * 0.012 * (0.6 + this.throttle)) * 0.5 + 0.5) * 1.3 * DP * this.throttle;
		this.recoil *= Math.pow(0.0005, dt);
		// cuerpo superior: vibra con la potencia y se sacude más al moler
		const rumble = active ? (Math.random() < 0.25 + 0.5 * this.throttle ? (this.grinding ? 1.6 : 0.8) * DP * (Math.random() - 0.5) : 0) : 0;
		const upper = rumble + this.recoil * 0.3;
		// cabina: va sobre un resorte, llega tarde y rebota (los golpes la hacen saltar)
		const spring = 140, damp = 11;
		const steps = Math.max(1, Math.ceil(dt / (1 / 120)));        // subpasos: estable aunque baje el FPS
		for (let k = 0; k < steps; k++) {
			const h = dt / steps;
			this.cabVel += ((upper - this.cabOff) * spring - this.cabVel * damp) * h;
			this.cabOff += this.cabVel * h;
		}
		this.cabOff = Phaser.Math.Clamp(this.cabOff, -6 * DP, 4 * DP);
		const idle = active ? 0 : Math.sin(time * 0.003) * 0.5 * DP;   // en reposo "respira"

		const y0 = this.rigBase.y;
		this.rigBit.y = y0 + snap(pump + this.recoil);
		this.rigLower.y = y0 + snap(pump * 0.45 + this.recoil * 0.6);
		this.rigUpper.y = y0 + snap(upper);
		this.rigCabin.y = y0 + snap(this.cabOff + idle - Math.min(0, this.recoil) * 0.15);
		this.coreGlow.y = this.rigBase.glow + snap(upper);
		this.coreGem.y = this.coreGlow.y;
		// humo por los costados
		if (active) {
			this.exhaustT -= dt * 1000;
			if (this.exhaustT <= 0) {
				this.exhaustT = 320 / (0.4 + this.throttle);
				const side = Math.random() < 0.5 ? -1 : 1;
				this.steamFx.explode(1, this.drill.x + side * 36 * DP, this.rigBase.vents);
			}
		}
	}

	/** Golpe a la cabina (impactos contra rocas). */
	private kickCabin(v: number) { this.cabVel -= v; }

	/** Entrada de jefe: cartel grande, sacudida y la pista de cómo vencerlo. */
	private bossBanner() {
		const t1 = this.add.text(W / 2, 430, "⚠ ¡JEFE ROCOSO! ⚠", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "46px", color: "#ff3b30", stroke: "#1a0000", strokeThickness: 10
		}).setOrigin(0.5).setDepth(66).setScale(3).setAlpha(0);
		const t2 = this.add.text(W / 2, 490, "Mantén la palanca bajo 60 % hasta que se ponga verde", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "20px", color: "#ffffff", stroke: "#000000", strokeThickness: 6
		}).setOrigin(0.5).setDepth(66).setAlpha(0);
		this.tweens.add({ targets: t1, scale: 1, alpha: 1, duration: 260, ease: "Back.easeOut",
			onComplete: () => this.cameras.main.shake(300, 0.008) });
		this.tweens.add({ targets: t1, scale: 1.06, duration: 220, yoyo: true, repeat: 3, delay: 300 });
		this.tweens.add({ targets: t2, alpha: 1, duration: 250, delay: 350 });
		this.tweens.add({ targets: [t1, t2], alpha: 0, y: "-=30", delay: 2200, duration: 400,
			onComplete: () => { t1.destroy(); t2.destroy(); } });
	}

	private overheat() {
		this.heat = 1;
		this.overheatMs = OVERHEAT_MS;
		this.cameras.main.shake(250, 0.007);
		this.steamFx.explode(30, W / 2, TIP_Y - 150);
		this.flash("¡SOBRECALENTADO! Baja la potencia", "#ff6b5e");
	}

	/** Medidor de calor junto a la roca roja y zona segura marcada en la palanca. */
	private drawHeat(time: number) {
		const g = this.heatG, z = this.leverZoneG;
		g.clear(); z.clear();
		const rock = this.blockingRock();
		const near = rock && rock.red && !rock.green && rock.row * T - this.depthPx < 260;
		if (!near && this.heat < 0.01 && this.overheatMs <= 0) return;
		// barra vertical de calor a la derecha del taladro
		const x = W / 2 + 150, y0 = TIP_Y - 170, h = 160, w = 18;
		g.fillStyle(0x000000, 0.65); g.fillRoundedRect(x - 4, y0 - 4, w + 8, h + 8, 8);
		const col = this.heat > 0.8 ? 0xff3b30 : this.heat > 0.5 ? 0xffb347 : 0x6fd16f;
		const fh = h * this.heat;
		g.fillStyle(col, this.overheatMs > 0 && Math.floor(time / 120) % 2 ? 0.5 : 1);
		g.fillRoundedRect(x, y0 + h - fh, w, Math.max(2, fh), 5);
		g.lineStyle(2, 0xffffff, 0.6); g.lineBetween(x - 2, y0 + h * 0.2, x + w + 2, y0 + h * 0.2);
		// zona segura en la palanca (0..SAFE_THROTTLE) mientras la roca sigue roja
		if (near) {
			const top = this.leverY(SAFE_THROTTLE) + HANDLE_H / 2, bottom = this.leverY(0) + HANDLE_H / 2;
			z.fillStyle(0x6fd16f, 0.35 + 0.15 * Math.sin(time / 200));
			z.fillRoundedRect(LEVER_X + 4, top, LEVER_W - 8, bottom - top, 10);
			z.lineStyle(3, 0x6fd16f, 1); z.lineBetween(LEVER_X - 4, top, LEVER_X + LEVER_W + 4, top);
		}
	}

	/** Primer contacto: la velocidad que traía el taladro se convierte en daño. */
	private rockImpact(r: Rock, speed: number) {
		r.touched = true;
		const core = this.tokens[CORE];
		const gem = core ? Math.sqrt(rockPower(core.color)) : 1;
		let dmg = ROCK_IMPACT * Math.pow(Math.max(0, speed), ROCK_IMPACT_EXP) * gem * (this.boostMs > 0 ? 1.3 : 1);
		if (r.red) dmg = Math.min(dmg, r.maxHp * BOSS_IMPACT_CAP, r.hp * 0.95);   // al jefe nunca de un golpe
		const oneShot = !r.red && dmg >= r.hp;
		if (oneShot) {
			// ¡la atraviesa! casi sin rebote, cámara lenta breve y sigue de largo
			this.recoil = -1 * DP;
			this.kickCabin(30);
			r.hp = 0;
			this.oneShotFx(r, speed);
			this.afterRockDamage(r);
			return;
		}
		this.recoil = -Math.min(5, 1.5 + speed) * DP;   // la broca rebota hacia arriba
		this.kickCabin(40 + Math.min(speed, 5) * 14);
		if (dmg < 0.05) return;
		r.hp -= dmg;
		this.afterRockDamage(r);
		this.cameras.main.shake(120 + speed * 15, 0.003 + speed * 0.0008);
		this.sparkFx.explode(8 + Math.round(speed * 3), W / 2, TIP_Y);
		this.chunkFx.explode(4 + Math.round(speed), W / 2, TIP_Y + 10);
		const pct = Math.round((dmg / r.maxHp) * 100);
		const t = this.add.text(W / 2 + 90, TIP_Y - 20, `¡IMPACTO! -${pct}%`, {
			fontFamily: "Arial", fontStyle: "bold", fontSize: `${20 + Math.min(14, speed * 2)}px`, color: "#ffd23f", stroke: "#000000", strokeThickness: 6
		}).setOrigin(0.5).setDepth(47).setScale(0.4);
		this.tweens.add({ targets: t, scale: 1, duration: 140, ease: "Back.easeOut" });
		this.tweens.add({ targets: t, y: t.y - 60, alpha: 0, delay: 450, duration: 450, onComplete: () => t.destroy() });
	}

	/** Roca reventada de un solo golpe: destello, chispas a lo grande y texto. */
	private oneShotFx(r: Rock, speed: number) {
		const cy = r.img.y + r.img.displayHeight / 2;
		this.cameras.main.shake(180, 0.008);
		this.cameras.main.flash(90, 255, 240, 200);
		this.sparkFx.explode(30, W / 2, TIP_Y);
		this.chunkFx.explode(14, r.x, cy);
		this.tweens.timeScale = 0.4;                         // golpe seco: un instante a cámara lenta
		this.time.delayedCall(90, () => { this.tweens.timeScale = 1; });
		const t = this.add.text(W / 2 + 100, TIP_Y - 30, speed > 14 ? "¡DE UN GOLPE!\n¡BRUTAL!" : "¡DE UN GOLPE!", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "30px", color: "#ffd23f", align: "center",
			stroke: "#000000", strokeThickness: 7, lineSpacing: -4
		}).setOrigin(0.5).setDepth(47).setScale(0.3).setAngle(-6);
		this.tweens.add({ targets: t, scale: 1.1, duration: 160, ease: "Back.easeOut" });
		this.tweens.add({ targets: t, y: t.y - 70, alpha: 0, delay: 550, duration: 450, onComplete: () => t.destroy() });
	}

	private drawRockBar(r: Rock, y: number) {
		const g = r.bar;
		g.clear();
		r.dpsText.setVisible(false);
		if (r.hp <= 0 || r.hp >= r.maxHp || y > UI_Y - 60) return;
		const w = 120, bx = r.x - w / 2, by = y + r.img.displayHeight + 6;
		const grindingThis = this.grinding && this.blockingRock() === r;
		r.dpsText.setPosition(r.x, by + 14).setVisible(true)
			.setText(this.overheatMs > 0 ? "¡SOBRECALENTADO!" : r.red && !r.green && grindingThis && this.throttle > SAFE_THROTTLE + 0.001
				? "¡BAJA LA POTENCIA!" : grindingThis ? `-${r.dps.toFixed(1)}/s` : "sube la palanca")
			.setColor(this.overheatMs > 0 || (r.red && !r.green && this.throttle > SAFE_THROTTLE + 0.001) ? "#ff6b5e"
				: grindingThis ? (r.dps >= 3 ? "#9dff6b" : r.dps >= 1.5 ? "#ffd23f" : "#ffb3a7") : "#c9ced6");
		g.fillStyle(0x000000, 0.7); g.fillRoundedRect(bx - 3, by - 3, w + 6, 14, 5);
		const f = Math.max(0, r.hp / r.maxHp);
		g.fillStyle(f > 0.5 ? 0xe0c040 : 0xd9534f, 1); g.fillRoundedRect(bx, by, w * f, 8, 3);
	}

	private breakRock(r: Rock) {
		const cx = r.x, cy = r.img.y + r.img.displayHeight / 2;
		r.img.setVisible(false); r.crack.setVisible(false); r.bar.clear();
		r.img.destroy(); r.crack.destroy(); r.bar.destroy(); r.dpsText.destroy();
		this.rocks = this.rocks.filter(x => x !== r);
		// estallido
		this.chunkFx.explode(26, cx, cy);
		this.sparkFx.explode(12, cx, cy);
		this.emitters[bandIndexForRow(r.row)].explode(18, cx, cy);
		const flashC = this.add.circle(cx, cy, 50, 0xffffff, 0.9).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: flashC, scale: 2.2, alpha: 0, duration: 220, onComplete: () => flashC.destroy() });
		this.cameras.main.shake(220, 0.008);
		// boost
		this.boostMs = Math.min(this.boostMs + ROCK_BOOST_MS, 8000);
		this.flash("¡Roca destruida! BOOST", "#ffd23f");
		// monedas: salen volando y van al contador del HUD
		const n = Math.round((3 + Math.floor(r.maxHp / (r.red ? RED_HP_MUL : 1) / 2)) * (r.red ? RED_COIN_MUL : 1));
		for (let k = 0; k < n; k++) {
			const coin = this.add.image(cx, cy, "coin").setDepth(46).setScale(1.2);
			const ang = Phaser.Math.FloatBetween(-Math.PI, 0), dist = Phaser.Math.Between(50, 130);
			this.tweens.add({
				targets: coin, x: cx + Math.cos(ang) * dist, y: cy + Math.sin(ang) * dist, duration: 260, ease: "Cubic.easeOut",
				onComplete: () => this.tweens.add({
					targets: coin, x: 110, y: 126, scale: 0.6, duration: 420, delay: k * 45, ease: "Cubic.easeIn",
					onComplete: () => { coin.destroy(); this.coins++; this.tweens.add({ targets: this.hud, scale: 1.04, duration: 60, yoyo: true }); }
				})
			});
			this.tweens.add({ targets: coin, angle: 360, duration: 600, repeat: 1 });
		}
		const label = this.add.text(cx, cy - 20, `+${n}`, {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "30px", color: "#f2c94c", stroke: "#3a2a05", strokeThickness: 6
		}).setOrigin(0.5).setDepth(47);
		this.tweens.add({ targets: label, y: cy - 90, alpha: 0, duration: 900, ease: "Cubic.easeOut", onComplete: () => label.destroy() });
	}

	private mergeBoost(type: number, slot = -1) {
		this.boostMs = Math.min(this.boostMs + MERGE_BOOST_MS + 150 * tierOf(type), 8000);   // máx. 8 s acumulados
		this.tweens.add({ targets: this.speedText, scale: 1.25, duration: 90, yoyo: true });
		// si el taladro está moliendo una roca, la fusión la golpea
		const rock = this.blockingRock();
		if (this.grinding && rock && slot >= 0) this.mergeStrike(rock, slot, type);
	}

	/** Descarga de energía desde el casillero de la fusión hasta la roca: le quita vida de golpe. */
	private mergeStrike(r: Rock, slot: number, type: number) {
		const s = this.slotRect(slot);
		const tx = r.x, ty = r.img.y + r.img.displayHeight * 0.45;
		const col = TIER_COLORS[tierOf(type)];
		const orb = this.add.image(s.cx, s.cy, gemKey(type)).setDepth(48).setScale(0.8).setBlendMode(Phaser.BlendModes.ADD);
		const trail = this.add.particles(0, 0, "star", {
			follow: orb, lifespan: 260, speed: 20, scale: { start: 0.8, end: 0 }, tint: col, blendMode: Phaser.BlendModes.ADD, frequency: 15
		}).setDepth(47);
		this.tweens.add({
			targets: orb, x: tx, y: ty, scale: 1.3, angle: 360, duration: 320, delay: 120, ease: "Cubic.easeIn",
			onComplete: () => {
				orb.destroy();
				trail.stop();
				this.time.delayedCall(300, () => trail.destroy());
				if (!this.rocks.includes(r) || r.hp <= 0) return;
				const frac = MERGE_STRIKE + 0.02 * tierOf(type);
				r.hp -= r.maxHp * frac;
				const boom = this.add.circle(tx, ty, 40, col, 0.9).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
				this.tweens.add({ targets: boom, scale: 2.6, alpha: 0, duration: 260, onComplete: () => boom.destroy() });
				this.sparkFx.explode(16, tx, ty);
				this.chunkFx.explode(8, tx, ty);
				this.cameras.main.shake(140, 0.005);
				const t = this.add.text(tx + 70, ty - 20, `¡FUSIÓN! -${Math.round(frac * 100)}%`, {
					fontFamily: "Arial", fontStyle: "bold", fontSize: "24px", color: css(col), stroke: "#000000", strokeThickness: 6
				}).setOrigin(0.5).setDepth(47).setScale(0.4);
				t.setX(Phaser.Math.Clamp(t.x, 130, W - 130));
				this.tweens.add({ targets: t, scale: 1, duration: 150, ease: "Back.easeOut" });
				this.tweens.add({ targets: t, y: t.y - 60, alpha: 0, delay: 500, duration: 450, onComplete: () => t.destroy() });
				this.afterRockDamage(r);
			}
		});
	}

	/** El jefe escupe una gema: sale en arco desde la roca y luego vuela al tablero. */
	private bossDrop(r: Rock) {
		const type = this.pickGemType(Math.max(r.row, 2));
		const sx = r.x + Phaser.Math.Between(-40, 40), sy = r.img.y + 20;
		const img = this.add.image(sx, sy, gemKey(type)).setScale(0.8).setDepth(40);
		const g: WorldGem = { img, row: r.row, type };
		this.tweens.add({
			targets: img, x: sx + Phaser.Math.Between(-140, 140), y: sy - Phaser.Math.Between(110, 180), angle: Phaser.Math.Between(-180, 180),
			duration: 320, ease: "Cubic.easeOut",
			onComplete: () => this.collectGem(g)
		});
		const sp = this.add.circle(sx, sy, 18, 0xffffff, 0.8).setDepth(39).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: sp, scale: 2, alpha: 0, duration: 200, onComplete: () => sp.destroy() });
	}

	/** Pasa sola al núcleo la gema de mayor nivel del tablero (la del núcleo vuelve a su lugar). */
	private autoCore(delta: number) {
		if (this.drag || this.hiddenSlots.size) return;
		if (this.autoCoreWait > 0) { this.autoCoreWait -= delta; return; }
		let best = -1;
		for (let i = 0; i < SLOTS; i++) {
			const t = this.tokens[i];
			if (!t || this.arriving[i] > 0.001 || t.charge < 0.01) continue;
			const b = best >= 0 ? this.tokens[best]! : null;
			if (!b || t.color > b.color || (t.color === b.color && t.charge > b.charge)) best = i;
		}
		if (best < 0) return;
		const core = this.tokens[CORE];
		if (core && this.tokens[best]!.color <= core.color) return;

		// intercambio con animación: la mejor sube al núcleo, la anterior baja a su casillero
		const up = this.tokens[best]!;
		this.tokens[CORE] = up;
		this.tokens[best] = core;
		this.arriving[CORE] = 0;
		const from = this.slotRect(best), to = this.slotRect(CORE);
		this.hiddenSlots.add(CORE);
		if (core) this.hiddenSlots.add(best);
		const flyUp = this.add.image(from.cx, from.cy, gemKey(up.color)).setScale(1.25).setDepth(80);
		this.tweens.add({
			targets: flyUp, x: to.cx, y: to.cy, duration: 380, ease: "Cubic.easeInOut",
			onComplete: () => { flyUp.destroy(); this.hiddenSlots.delete(CORE); this.updateSlots(); this.coreEquipped(); }
		});
		this.tweens.add({ targets: flyUp, scale: 1.6, duration: 190, yoyo: true });
		if (core) {
			const flyDown = this.add.image(to.cx, to.cy, gemKey(core.color)).setScale(1.25).setDepth(79).setAlpha(0.85);
			this.tweens.add({
				targets: flyDown, x: from.cx, y: from.cy, duration: 380, ease: "Cubic.easeInOut",
				onComplete: () => { flyDown.destroy(); this.hiddenSlots.delete(best); this.updateSlots(); }
			});
		}
		this.autoCoreWait = AUTO_CORE_DELAY;
		this.updateSlots();
	}

	private coreEquipped() {
		this.tweens.add({ targets: this.coreGlow, scale: 2.2, duration: 160, yoyo: true });
		const core = this.tokens[CORE];
		if (core) this.flash(`Núcleo: ${GEM_TYPES[core.color].name} · ${Math.round(core.charge * fuelSeconds(core.color))}s`, "#7ff6ff");
	}

	private spawnRowGem(row: number) {
		if (row < 2 || this.noGemRows.has(row)) return;
		const band = BANDS[bandIndexForRow(row)];
		const rng = new Phaser.Math.RandomDataGenerator([`gem-${row}`]);
		if (rng.frac() >= band.gemChance) return;
		const col = rng.between(SHAFT_L, SHAFT_R);
		const img = this.add.image(col * T + T / 2, -200, gemKey(0)).setScale(0.8).setDepth(5.7).setVisible(false);
		const glow = this.add.image(img.x, -200, "softGlow").setScale(1.5).setDepth(5.6).setVisible(false)
			.setBlendMode(Phaser.BlendModes.ADD);
		this.worldGems.push({ img, row, type: -1, glow });
	}

	// ---------- director de gemas ----------

	/** ¿Hay dos gemas del mismo tipo en el tablero que se puedan fusionar? */
	private hasPair(toks: (Token | null)[] = this.tokens) {
		const seen = new Set<number>();
		for (const t of toks.slice(0, SLOTS)) {
			if (!t || t.color + 1 >= GEM_TYPES.length) continue;
			if (seen.has(t.color)) return true;
			seen.add(t.color);
		}
		return false;
	}

	/**
	 * A qué casillero iría una gema de tipo `type` (y si hace falta, crea ahí la gema con carga 0):
	 * primero el casillero del tablero de su tipo con menos carga (el núcleo nunca se recarga),
	 * luego un casillero vacío. -1 = no cabe.
	 */
	private findSlot(toks: (Token | null)[], type: number): number {
		let slot = -1;
		for (let i = 0; i < SLOTS; i++) {
			const t = toks[i];
			if (t && t.color === type && t.charge < 0.999 && (slot < 0 || t.charge < toks[slot]!.charge)) slot = i;
		}
		if (slot < 0) {
			slot = toks.slice(0, SLOTS).findIndex((t, i) => t === null && this.slotOpen[i] && !this.boardBugs[i]);
			if (slot >= 0) toks[slot] = { color: type, charge: 0 };
		}
		return slot;
	}

	/** 0..1: cuánto "pesa" una gema recién descubierta en el reparto (entra paulatinamente). */
	private gemRamp(t: number, row: number) {
		const since = row - this.unlockRow[t] - NEW_GEM_GRACE;
		if (since <= 0) return 0;
		return Math.min(1, 0.3 + 0.7 * (since / NEW_GEM_RAMP));
	}

	/** Elige el tipo de la próxima gema según el tablero. */
	private pickGemType(row: number): number {
		const eligible = GEM_TYPES.map((_, i) => i).filter(i => this.unlocked[i] && row >= GEM_TYPES[i].minDepth && this.gemRamp(i, row) > 0);
		// tablero "virtual": el real + las gemas ya decididas que vienen en camino por el canal
		const virt = this.tokens.map(t => t ? { ...t } : null);
		this.worldGems.filter(g => g.type >= 0).sort((a, b) => a.row - b.row).forEach(g => {
			const k = this.findSlot(virt, g.type);
			if (k >= 0) virt[k]!.charge = Math.min(1, virt[k]!.charge + CHARGE_PER_GEM);
		});
		const tokens = virt.slice(0, SLOTS).filter((t): t is Token => t !== null);   // solo tablero
		const core = virt[CORE];
		// el tipo i "abre gemela" si todas sus gemas del tablero están al 100 % y el núcleo no la absorbería
		const twinReady = (i: number) => i + 1 < GEM_TYPES.length && onBoard(i).length > 0
			&& onBoard(i).every(t => t.charge >= 0.999);
		const freeSlots = virt.slice(0, SLOTS).filter((t, i) => t === null && this.slotOpen[i] && !this.boardBugs[i]).length;
		const onBoard = (i: number) => tokens.filter(t => t.color === i);
		const pair = this.hasPair(virt);

		// pity: demasiadas gemas sin pareja → forzar el tipo que la crea
		if (!pair && this.gemsWithoutPair >= PITY_GEMS && freeSlots > 0) {
			// una gema al 100 % abre un casillero nuevo de su tipo → pareja inmediata
			const full = eligible.filter(twinReady);
			if (full.length) return Phaser.Math.RND.pick(full);
			// si no, la más cargada para acercarla al 100 %
			const present = eligible.filter(i => onBoard(i).length && i + 1 < GEM_TYPES.length);
			if (present.length) return present.reduce((a, b) =>
				Math.max(...onBoard(a).map(t => t.charge)) >= Math.max(...onBoard(b).map(t => t.charge)) ? a : b);
		}

		// sin pareja y con 0–1 casilleros libres: solo tipos que ya tienes (el último casillero
		// queda reservado para la gemela de una gema al 100 %)
		let pool = eligible;
		if (!pair && freeSlots <= 1) {
			const present = eligible.filter(i => onBoard(i).length);
			if (present.length) pool = present;
		}
		// tablero lleno: solo tipos que se puedan absorber (recargar algo), para no desperdiciar gemas
		if (freeSlots === 0) {
			const absorbable = pool.filter(i => onBoard(i).some(t => t.charge < 0.999));
			if (absorbable.length) pool = absorbable;
		}

		const weights = pool.map(i => {
			let w = 1 + Math.floor(i / 3) * 0.6;
			const mine = onBoard(i);
			const maxCharge = mine.length ? Math.max(...mine.map(t => t.charge)) : -1;
			w *= this.gemRamp(i, row);                                             // gema nueva: entra de a poco
			if (!pair) {
				if (twinReady(i) && freeSlots > 0) w *= 8;                          // abre el casillero gemelo → pareja
				else if (mine.length) w *= 1 + maxCharge * 3;                       // acercarla al 100 %
			} else {
				if (mine.length) w *= 1.5;                                          // recargar lo que ya tienes
				if (!mine.length && freeSlots <= 1) w *= 0.35;                      // tablero casi lleno
			}
			return w;
		});
		let roll = Phaser.Math.RND.frac() * weights.reduce((a, b) => a + b, 0);
		for (let k = 0; k < pool.length; k++) { roll -= weights[k]; if (roll <= 0) return pool[k]; }
		return pool[pool.length - 1];
	}

	private collectGem(g: WorldGem) {
		this.worldGems = this.worldGems.filter(x => x !== g);
		g.glow?.destroy(); g.glow = undefined;
		if (g.type < 0) { g.type = this.pickGemType(g.row); g.img.setTexture(gemKey(g.type)); }
		g.img.setDepth(40).setVisible(true);

		// la gema recarga el casillero del tablero de su tipo con menos carga; si no, abre uno nuevo
		// (el núcleo nunca se recarga con gemas recolectadas)
		const slot = this.findSlot(this.tokens, g.type);
		if (slot < 0) {
			this.flash("Tablero lleno: ¡fusiona!", "#ffd23f");
			this.tweens.add({ targets: g.img, y: g.img.y - 60, alpha: 0, duration: 400, onComplete: () => g.img.destroy() });
			return;
		}
		this.gemsWithoutPair = this.hasPair() ? 0 : this.gemsWithoutPair + 1;
		const tok = this.tokens[slot]!;
		const opensSlot = tok.charge === 0;   // primera gema de ese casillero
		const add = Math.min(CHARGE_PER_GEM, 1 - tok.charge);
		tok.charge += add;
		this.arriving[slot] += add;
		const r = this.slotRect(slot);
		this.tweens.add({
			targets: g.img, x: r.cx, y: r.cy, scale: 0.5, duration: 450, ease: "Cubic.easeIn",
			onComplete: () => {
				g.img.destroy();
				this.arriving[slot] = Math.max(0, this.arriving[slot] - add);
				this.updateSlots();
				const t = this.tokens[slot];
				if (opensSlot && t === tok) {
					const rr = this.slotRect(slot);
					const ring = this.add.circle(rr.cx, rr.cy, 26).setStrokeStyle(4, TIER_COLORS[tierOf(tok.color)], 1).setDepth(36);
					this.tweens.add({ targets: ring, scale: 1.9, alpha: 0, duration: 320, onComplete: () => ring.destroy() });
					this.tweens.add({ targets: this.slotDim[slot], scale: { from: 0.4, to: 1.25 }, duration: 260, ease: "Back.easeOut" });
				}
				if (t && t === tok && t.charge >= 0.999 && this.arriving[slot] < 0.001) {
					this.tweens.add({ targets: this.slotFill[slot], scale: 1.5, duration: 120, yoyo: true });
				}
			}
		});
	}

	private buildCatalog() {
		this.catalogItems = [];
		const bg = this.add.rectangle(0, 0, 690, 860, 0x15171c, 0.96).setRounded(26).setStrokeStyle(3, 0xffd23f, 0.8)
			.setInteractive().on("pointerdown", () => this.toggleCatalog());
		const title = this.add.text(0, -392, "COLECCIÓN DE GEMAS", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "30px", color: "#ffd23f"
		}).setOrigin(0.5);
		const hint = this.add.text(0, 400, "2 gemas iguales → la siguiente gema. Cada gema nueva empieza a caer.", {
			fontFamily: "Arial", fontSize: "17px", color: "#8b919a"
		}).setOrigin(0.5);
		const children: Phaser.GameObjects.GameObject[] = [bg, title, hint];
		const COLS_C = 5;
		const colX = (c: number) => -260 + c * 130;
		const rowY = (r: number) => -230 + r * 165;

		// leyenda de rarezas
		TIER_NAMES.forEach((n, lvl) => {
			children.push(this.add.text(-270 + lvl * 90, -338, `${"●".repeat(lvl + 1)}\n${n}`, {
				fontFamily: "Arial", fontStyle: "bold", fontSize: "11px", color: css(TIER_COLORS[lvl]), align: "center"
			}).setOrigin(0.5));
		});

		GEM_TYPES.forEach((g, i) => {
			const lvl = tierOf(i);
			const c = i % COLS_C, r = Math.floor(i / COLS_C);
			const x = colX(c), y = rowY(r);
			const frame = this.add.rectangle(x, y, 74, 74, SLOT).setRounded(14).setStrokeStyle(4, TIER_COLORS[lvl], 1);
			const img = this.add.image(x, y, gemKey(i)).setScale(0.95);
			const name = this.add.text(x, y + 46, "", { fontFamily: "Arial", fontSize: "13px", color: "#ffffff", align: "center" }).setOrigin(0.5, 0);
			children.push(frame, img, name);
			// flecha "2×" hacia la siguiente gema (al final de fila, baja a la siguiente)
			if (i + 1 < GEM_TYPES.length) {
				const end = c === COLS_C - 1;
				children.push(this.add.text(end ? x + 0 : x + 65, end ? y + 90 : y, end ? "2× ↓" : "2×\n›", {
					fontFamily: "Arial", fontStyle: "bold", fontSize: "13px", color: "#8b919a", align: "center", lineSpacing: -6
				}).setOrigin(0.5));
			}
			this.catalogItems.push({ img, name });
		});
		this.catalog = this.add.container(W / 2, 560, children).setDepth(70).setVisible(false);
	}

	private toggleCatalog() {
		const show = !this.catalog.visible;
		this.catalog.setVisible(show);
		if (!show) return;
		GEM_TYPES.forEach((g, i) => {
			const it = this.catalogItems[i];
			const on = this.unlocked[i];
			it.img.setAlpha(on ? 1 : 0.15);
			it.name.setText(on ? `${g.name}\nx${fmtMult(i)}` : "???").setColor(on ? "#ffffff" : "#6b717a");
		});
	}

	// =====================================================================
	// HUD / debug
	// =====================================================================

	private buildHud() {
		const hg = this.add.graphics().setDepth(20);
		this.drawPanel(hg, 12, 12, 214, 148, 14);
		this.add.zone(12, 12, 214, 148).setOrigin(0, 0).setDepth(21)
			.setInteractive({ useHandCursor: true }).on("pointerdown", () => this.toggleCatalog());
		this.hud = this.add.text(26, 24, "", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "18px", color: "#ffffff", lineSpacing: 2,
			stroke: "#0a0e14", strokeThickness: 4
		}).setDepth(21);
		this.warn = this.add.text(W / 2 + 110, 70, "", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "26px", color: "#ff6b5e", align: "center", stroke: "#000000", strokeThickness: 6
		}).setOrigin(0.5, 0).setDepth(25).setVisible(false);
		this.msg = this.add.text(W / 2, UI_Y - 70, "", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "30px", color: "#ffffff", stroke: "#000000", strokeThickness: 6
		}).setOrigin(0.5).setDepth(45).setAlpha(0);
		// degradado oscuro bajo la UI para que el tablero "flote" sobre el terreno
		this.add.image(0, UI_Y - 140, "uiShade").setOrigin(0, 0).setDepth(29);
	}

	private speedBarRect(i: number) {
		const { x, y, w, h } = SPEEDO;
		const bw = 30, gap = 8, x0 = x + (w - (bw * 3 + gap * 2)) / 2;
		const bottom = y + h - 16;
		return { x: x0 + i * (bw + gap), y: bottom - SPEED_BARS[i].h, w: bw, h: SPEED_BARS[i].h };
	}

	private buildSpeedometer() {
		const { x, y, w, h } = SPEEDO;
		const g = this.add.graphics().setDepth(30);
		this.drawPanel(g, x, y, w, h, 18);
		// ranuras oscuras de las barras
		for (let i = 0; i < 3; i++) {
			const r = this.speedBarRect(i);
			g.fillStyle(0x56687e, 1); g.fillRoundedRect(r.x - 1, r.y - 1, r.w + 2, r.h + 3, r.w / 2 + 1);
			g.fillStyle(UI_EDGE_DARK, 1); g.fillRoundedRect(r.x, r.y, r.w, r.h, r.w / 2);
			g.fillStyle(SLOT, 1); g.fillRoundedRect(r.x + 2, r.y + 3, r.w - 4, r.h - 5, r.w / 2 - 2);
		}
		this.speedNeedle = this.add.graphics().setDepth(31);
		this.speedText = this.add.text(x + w / 2, y + 30, "", {
			fontFamily: "Arial", fontStyle: "bold", fontSize: "26px", color: "#ffffff", align: "center",
			stroke: "#0a0e14", strokeThickness: 5
		}).setOrigin(0.5).setDepth(32);
	}

	private drawSpeedometer(time: number, boosting: boolean) {
		const { max } = SPEEDO;
		let v = Math.max(0, this.speedShown);
		if (v < 0.05) v = 0;
		const g = this.speedNeedle;
		g.clear();
		const seg = max / 3;
		for (let i = 0; i < 3; i++) {
			const r = this.speedBarRect(i);
			let f = Phaser.Math.Clamp((v - i * seg) / seg, 0, 1);
			if (f > 0 && v > 0) f = Math.min(1, f + Math.sin(time / 30 + i) * 0.03);   // tiembla un poco al moverse
			if (f <= 0.02) continue;
			const fh = Math.max(r.w - 4, (r.h - 5) * f);
			const top = r.y + 3 + (r.h - 5) - fh;
			g.fillStyle(SPEED_BARS[i].color, 1);
			g.fillRoundedRect(r.x + 2, top, r.w - 4, fh, (r.w - 4) / 2);
			g.fillStyle(0xffffff, 0.35);                       // brillo lateral
			g.fillRoundedRect(r.x + 6, top + 4, 5, Math.max(2, fh - 10), 2);
			// sobre velocidad / boost: la barra roja destella
			if (i === 2 && (v > max || boosting) && Math.floor(time / 90) % 2 === 0) {
				g.fillStyle(0xffffff, 0.35);
				g.fillRoundedRect(r.x + 2, top, r.w - 4, fh, (r.w - 4) / 2);
			}
		}
		// marca: la velocidad máxima posible con este núcleo (palanca al 100 %, sin boost)
		const core = this.tokens[CORE];
		const band = BANDS[bandIndexForRow(Math.floor(this.depthPx / T))];
		this.topMarker = core ? BASE_SPEED * corePower(core.color) / band.hardness / T : 0;
		this.topMarkerShown += (this.topMarker - this.topMarkerShown) * 0.08;
		if (this.topMarkerShown > 0.3) {
			const mv = Math.min(this.topMarkerShown, max * 1.02);
			const bi = Math.min(2, Math.floor(mv / seg));
			const r = this.speedBarRect(bi);
			const f = Phaser.Math.Clamp((mv - bi * seg) / seg, 0, 1);
			const my = r.y + 3 + (r.h - 5) * (1 - f);
			g.fillStyle(0xffffff, 0.95);
			g.fillRect(r.x - 3, my - 1, r.w + 6, 3);
			g.fillTriangle(r.x - 9, my - 6, r.x - 9, my + 6, r.x - 2, my);
		}
		const color = boosting ? 0xffd23f : v > max * 2 / 3 ? 0xff8a70 : 0xffffff;
		const num = v < 10 ? v.toFixed(1) : String(Math.round(v));
		this.speedText.setText(`${num} m/s${boosting ? "⚡" : ""}`).setColor(css(color))
			.setFontSize(num.length > 3 || boosting ? 22 : 26);
	}

	/** Más oscuro cuanto más hondo; los faros se notan a medida que baja la luz. */
	private updateLighting(time: number) {
		const m = this.depthPx / T;
		this.darkLevel = Phaser.Math.Clamp((m - 4) / 140, 0, 1);
		this.darkness.setAlpha(this.darkLevel * 0.82);
		const on = this.drilling ? 1 : 0.55;
		const flicker = 0.92 + 0.08 * Math.sin(time / 47) * Math.sin(time / 131);
		this.beams.forEach(b => b.setAlpha((0.1 + 0.28 * this.darkLevel) * on * flicker));
	}

	private flash(text: string, color: string) {
		this.tweens.killTweensOf(this.msg);
		this.msg.setText(text).setColor(color).setAlpha(1).setY(UI_Y - 70);
		this.tweens.add({ targets: this.msg, alpha: 0, y: UI_Y - 100, delay: 600, duration: 400 });
	}

	private drawDebug() {
		const g = this.debugG;
		g.clear();
		if (!this.showDebug) return;
		const colors = [0xff4d6d, 0xffd23f, 0x3fd1ff, 0x9dff6b];
		this.chunks.forEach((ch, i) => {
			g.lineStyle(3, colors[i], 1);
			g.strokeRect(2, ch.layer.y + 2, COLS * T - 4, ROWS * T - 4);
		});
	}

	// =====================================================================
	// Texturas procedurales del terreno (placeholders)
	// =====================================================================

	private canvasTex(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, nearest = true) {
		if (this.textures.exists(key)) this.textures.remove(key);
		const tex = this.textures.createCanvas(key, w, h)!;
		draw(tex.getContext());
		tex.refresh();
		if (nearest) tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
	}

	private buildSpriteTextures() {
		this.canvasTex("px", 5, 5, ctx => { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, 5, 5); });
		this.canvasTex("vignette", W, H, ctx => {
			// borde rojo que se desvanece hacia el centro
			const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.hypot(W, H) * 0.5);
			g.addColorStop(0, "rgba(255,40,30,0)");
			g.addColorStop(0.62, "rgba(255,30,20,0.3)");
			g.addColorStop(1, "rgba(230,0,0,1)");
			ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
		}, false);
		// botón de la palanca: rojo brillante con borde claro (suave, sin pixel)
		this.canvasTex("leverBtn", LEVER_W, HANDLE_H, ctx => {
			const rr = (x: number, y: number, w: number, h: number, r: number) => {
				ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
				ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
			};
			const w = LEVER_W, h = HANDLE_H;
			ctx.fillStyle = "#0a0e14"; rr(0, 0, w, h, 20); ctx.fill();
			ctx.fillStyle = "#dfe8f1"; rr(3, 3, w - 6, h - 6, 18); ctx.fill();
			ctx.fillStyle = "#5c120c"; rr(8, 8, w - 16, h - 16, 14); ctx.fill();
			const gr = ctx.createLinearGradient(0, 10, 0, h - 10);
			gr.addColorStop(0, "#ff7a5c"); gr.addColorStop(0.45, "#e8402c"); gr.addColorStop(1, "#a3221a");
			ctx.fillStyle = gr; rr(10, 10, w - 20, h - 22, 12); ctx.fill();
			ctx.fillStyle = "rgba(255,255,255,0.28)"; rr(16, 14, w - 32, h * 0.28, 9); ctx.fill();
			ctx.fillStyle = "rgba(0,0,0,0.18)"; rr(10, h - 26, w - 20, 14, 8); ctx.fill();
		}, false);
		// degradado bajo la UI
		this.canvasTex("uiShade", W, H - UI_Y + 140, ctx => {
			const gr = ctx.createLinearGradient(0, 0, 0, H - UI_Y + 140);
			gr.addColorStop(0, "rgba(5,8,12,0)"); gr.addColorStop(0.35, "rgba(5,8,12,0.55)"); gr.addColorStop(1, "rgba(5,8,12,0.95)");
			ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H - UI_Y + 140);
		}, false);
		// oscuridad: negro con un hueco de luz alrededor del taladro y hacia abajo (lo que viene)
		this.canvasTex("darkness", W, H, ctx => {
			ctx.fillStyle = "rgb(4,6,10)"; ctx.fillRect(0, 0, W, H);
			ctx.globalCompositeOperation = "destination-out";
			const hole = (x: number, y: number, r: number, a: number) => {
				const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
				gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.55, `rgba(0,0,0,${a * 0.75})`); gr.addColorStop(1, "rgba(0,0,0,0)");
				ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2);
			};
			hole(W / 2, TIP_Y - 190, 300, 1);
			hole(W / 2, TIP_Y + 40, 260, 1);
			hole(W / 2, TIP_Y + 190, 300, 0.9);
			hole(W / 2, TIP_Y - 420, 260, 0.5);
		}, false);
		// haz de faro: triángulo cálido que se desvanece
		this.canvasTex("beam", 220, 420, ctx => {
			const gr = ctx.createLinearGradient(0, 420, 0, 0);
			gr.addColorStop(0, "rgba(255,240,200,0.9)"); gr.addColorStop(1, "rgba(255,240,200,0)");
			ctx.fillStyle = gr;
			ctx.beginPath(); ctx.moveTo(100, 420); ctx.lineTo(0, 0); ctx.lineTo(220, 0); ctx.lineTo(120, 420); ctx.closePath(); ctx.fill();
		}, false);
		// halo suave (gemas del terreno)
		this.canvasTex("softGlow", 64, 64, ctx => {
			const gr = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
			gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(0.4, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
			ctx.fillStyle = gr; ctx.fillRect(0, 0, 64, 64);
		}, false);
		this.canvasTex("line", 4, 60, ctx => { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, 4, 60); });
		this.canvasTex("rays", 220, 220, ctx => {
			ctx.translate(110, 110);
			for (let k = 0; k < 12; k++) {
				ctx.rotate(Math.PI / 6);
				const gr = ctx.createLinearGradient(0, 0, 0, -110);
				gr.addColorStop(0, "rgba(255,255,255,0.9)");
				gr.addColorStop(1, "rgba(255,255,255,0)");
				ctx.fillStyle = gr;
				ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-16, -110); ctx.lineTo(16, -110); ctx.lineTo(6, 0); ctx.closePath(); ctx.fill();
			}
		}, false);
		// rocas pixel art: forma irregular, luz desde arriba a la izquierda
		const RP = 5, RW = 21, RH = 17;
		const pal = ["#3d3f48", "#6b6e7a", "#9a9daa", "#c4c6d0", "#e1e3ea"];
		const rockMask: boolean[][][] = [];
		for (let v = 0; v < 3; v++) {
			const rng = new Phaser.Math.RandomDataGenerator([`rockshape-${v}`]);
			const bumps = Array.from({ length: 12 }, () => rng.realInRange(-0.12, 0.12));
			const inside = (x: number, y: number) => {
				const nx = (x + 0.5 - RW / 2) / (RW / 2 - 0.5), ny = (y + 0.5 - RH / 2 - 0.6) / (RH / 2 - 1);
				const a = Math.atan2(ny, nx), k = Math.floor(((a + Math.PI) / (2 * Math.PI)) * 12) % 12;
				return nx * nx + ny * ny <= 1 + bumps[k] + (ny > 0.55 ? -0.25 : 0);
			};
			const mask: boolean[][] = [];
			for (let y = 0; y < RH; y++) { mask.push([]); for (let x = 0; x < RW; x++) mask[y].push(inside(x, y)); }
			rockMask.push(mask);
			this.canvasTex(`rock${v}`, RW * RP, RH * RP, ctx => {
				for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
					if (!mask[y][x]) continue;
					const edge = !mask[y - 1]?.[x] || !mask[y + 1]?.[x] || !mask[y][x - 1] || !mask[y][x + 1];
					let c: string;
					if (edge) c = pal[0];
					else {
						const light = -((x - RW / 2) / RW) * 1.1 - ((y - RH / 2) / RH) * 1.6 + rng.realInRange(-0.15, 0.15);
						c = light > 0.45 ? pal[4] : light > 0.1 ? pal[3] : light > -0.3 ? pal[2] : pal[1];
					}
					ctx.fillStyle = c; ctx.fillRect(x * RP, y * RP, RP, RP);
				}
				// muescas/grietas propias de la roca
				ctx.fillStyle = pal[1];
				for (let k = 0; k < 3; k++) {
					const x = rng.between(5, RW - 7), y = rng.between(5, RH - 6);
					if (mask[y][x] && mask[y][x + 2]) ctx.fillRect(x * RP, y * RP, RP * 3, RP);
				}
			});
		}
		// grietas por etapas (se dibujan encima, misma silueta para todas las variantes)
		for (let st = 1; st <= 3; st++) {
			this.canvasTex(`crack${st}`, RW * RP, RH * RP, ctx => {
				const rng = new Phaser.Math.RandomDataGenerator(["crack"]);
				ctx.fillStyle = "#2a2b31";
				const lines = st * 2;
				for (let l = 0; l < lines; l++) {
					let x = rng.between(6, RW - 7), y = rng.between(3, 6);
					const steps = 3 + st * 2;
					for (let k = 0; k < steps; k++) {
						if (rockMask[0][y]?.[x]) ctx.fillRect(x * RP, y * RP, RP, RP);
						x += rng.between(-1, 1); y += 1;
						if (y >= RH - 2) break;
					}
				}
			});
		}
		this.canvasTex("chunk", 10, 10, ctx => { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, 10, 10); ctx.fillStyle = "#3d3f48"; ctx.fillRect(0, 8, 10, 2); });
		this.canvasTex("coin", 24, 24, ctx => {
			const P = 2, rows = ["....oooo....", "..oyyyyyyo..", ".oyhhyyyyyo.", ".oyhyyyyyyo.", "oyyyyddyyyyo", "oyyyyddyyyyo",
				"oyyyyddyyyyo", "oyyyyddyyyyo", ".oyyyyyyyyo.", ".oyyyyyyyyo.", "..oyyyyyyo..", "....oooo...."];
			const col: Record<string, string> = { o: "#8a5a12", y: "#f2c94c", h: "#fff1a8", d: "#c99a2e" };
			rows.forEach((r, y) => [...r].forEach((ch, x) => { if (col[ch]) { ctx.fillStyle = col[ch]; ctx.fillRect(x * P, y * P, P, P); } }));
		});
		this.canvasTex("star", 16, 16, ctx => {
			ctx.fillStyle = "#ffffff";
			ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(10, 6); ctx.lineTo(16, 8); ctx.lineTo(10, 10);
			ctx.lineTo(8, 16); ctx.lineTo(6, 10); ctx.lineTo(0, 8); ctx.lineTo(6, 6); ctx.closePath(); ctx.fill();
		}, false);
		this.canvasTex("lock", 40, 44, ctx => {
			const px = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x * 4, y * 4, w * 4, h * 4); };
			// arco
			px(2, 0, 6, 1, "#2b2b2b"); px(1, 1, 1, 4, "#2b2b2b"); px(8, 1, 1, 4, "#2b2b2b");
			px(2, 1, 6, 1, "#e6e6e6"); px(2, 2, 1, 3, "#e6e6e6"); px(7, 2, 1, 3, "#c9c9c9");
			// cuerpo
			px(0, 5, 10, 6, "#2b2b2b"); px(1, 5, 8, 5, "#f2c94c"); px(1, 9, 8, 1, "#c99a2e"); px(1, 5, 8, 1, "#ffe08a");
			// cerradura
			px(4, 6, 2, 2, "#2b2b2b"); px(4.5, 8, 1, 1, "#2b2b2b");
		});
		GEM_TYPES.forEach((g, i) => this.canvasTex(gemKey(i), 66, 66, ctx => this.paintGem(ctx, g), true));   // pixel art: filtro nearest
	}

	/** Dibuja una gema (forma + degradado + contorno + brillo) centrada en un lienzo de 64×64. */
	/**
	 * Gema en pixel art tallado (estilo del mockup): la silueta sale de la forma vectorial
	 * rasterizada a 33×33 y luego se pinta píxel a píxel: contorno oscuro, facetas de la
	 * corona con luz desde arriba-izquierda, mesa central clara, líneas de faceta y destellos.
	 */
	private paintGem(out: CanvasRenderingContext2D, g: GemType) {
		const S = 33, P = 2;
		const small = document.createElement("canvas");
		small.width = S; small.height = S;
		const ctx = small.getContext("2d")!;
		ctx.translate(S / 2, S / 2);
		ctx.scale(S / 64, S / 64);
		const poly = (n: number, r: number, start: number) => {
			ctx.beginPath();
			for (let k = 0; k < n; k++) {
				const a = start + (k * 2 * Math.PI) / n;
				k === 0 ? ctx.moveTo(r * Math.cos(a), r * Math.sin(a)) : ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
			}
			ctx.closePath();
		};
		const star = (n: number, ro: number, ri: number) => {
			ctx.beginPath();
			for (let k = 0; k < n * 2; k++) {
				const a = -Math.PI / 2 + (k * Math.PI) / n, r = k % 2 ? ri : ro;
				k === 0 ? ctx.moveTo(r * Math.cos(a), r * Math.sin(a)) : ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
			}
			ctx.closePath();
		};
		const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
			ctx.beginPath();
			ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
			ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
			ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
			ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
			ctx.closePath();
		};
		const path = () => {
			switch (g.shape) {
				case "diamond": ctx.save(); ctx.rotate(Math.PI / 4); roundRect(-21, -21, 42, 42, 3); ctx.restore(); break;
				case "circle": ctx.beginPath(); ctx.arc(0, 0, 25, 0, Math.PI * 2); break;
				case "triangle": poly(3, 30, -Math.PI / 2); break;
				case "hexagon": poly(6, 27, -Math.PI / 2); break;
				case "pentagon": poly(5, 28, -Math.PI / 2); break;
				case "emerald":
					ctx.beginPath();
					ctx.moveTo(-9, -25); ctx.lineTo(9, -25); ctx.lineTo(18, -16); ctx.lineTo(18, 16); ctx.lineTo(9, 25);
					ctx.lineTo(-9, 25); ctx.lineTo(-18, 16); ctx.lineTo(-18, -16); ctx.closePath(); break;
				case "oval": ctx.beginPath(); ctx.ellipse(0, 0, 19, 27, 0, 0, Math.PI * 2); break;
				case "square": roundRect(-21, -21, 42, 42, 7); break;
				case "star5": star(5, 30, 13); break;
				case "octagon": poly(8, 27, Math.PI / 8); break;
				case "drop":
					ctx.beginPath();
					ctx.moveTo(0, -29);
					ctx.bezierCurveTo(10, -14, 21, -2, 21, 9);
					ctx.arc(0, 9, 21, 0, Math.PI);
					ctx.bezierCurveTo(-21, -2, -10, -14, 0, -29);
					ctx.closePath(); break;
				case "kite":
					ctx.beginPath(); ctx.moveTo(0, -29); ctx.lineTo(21, -6); ctx.lineTo(0, 29); ctx.lineTo(-21, -6); ctx.closePath(); break;
				case "marquise":
					ctx.beginPath(); ctx.moveTo(0, -29); ctx.quadraticCurveTo(30, 0, 0, 29); ctx.quadraticCurveTo(-30, 0, 0, -29); ctx.closePath(); break;
				case "plus":
					ctx.beginPath();
					ctx.moveTo(-9, -26); ctx.lineTo(9, -26); ctx.lineTo(9, -9); ctx.lineTo(26, -9); ctx.lineTo(26, 9); ctx.lineTo(9, 9);
					ctx.lineTo(9, 26); ctx.lineTo(-9, 26); ctx.lineTo(-9, 9); ctx.lineTo(-26, 9); ctx.lineTo(-26, -9); ctx.lineTo(-9, -9);
					ctx.closePath(); break;
				case "trillion": poly(3, 30, Math.PI / 2); break;
				case "star6": star(6, 30, 17); break;
				case "shield":
					ctx.beginPath();
					ctx.moveTo(-22, -25); ctx.lineTo(22, -25); ctx.lineTo(22, 0);
					ctx.quadraticCurveTo(22, 20, 0, 29); ctx.quadraticCurveTo(-22, 20, -22, 0); ctx.closePath(); break;
				case "brilliant": poly(8, 29, Math.PI / 8); break;
			}
		};

		// 1) silueta
		path();
		ctx.fillStyle = "#000"; ctx.fill();
		const data = ctx.getImageData(0, 0, S, S).data;
		const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < S && y < S && data[(y * S + x) * 4 + 3] > 110;

		// 2) distancia al borde (para separar contorno, corona y mesa)
		const dist: number[][] = [];
		const queue: [number, number][] = [];
		for (let y = 0; y < S; y++) {
			dist.push([]);
			for (let x = 0; x < S; x++) {
				const edge = inside(x, y) && (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1));
				dist[y].push(inside(x, y) ? (edge ? 0 : Infinity) : -1);
				if (edge) queue.push([x, y]);
			}
		}
		for (let q = 0; q < queue.length; q++) {
			const [x, y] = queue[q];
			for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
				if (inside(nx, ny) && dist[ny][nx] > dist[y][x] + 1) { dist[ny][nx] = dist[y][x] + 1; queue.push([nx, ny]); }
			}
		}
		let maxD = 0;
		for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) maxD = Math.max(maxD, dist[y][x]);
		const tableD = maxD >= 5 ? Math.max(3, Math.round(maxD * 0.62)) : 99;   // a partir de aquí es "mesa"

		// centro de masa (para orientar las facetas)
		let cx = 0, cy = 0, n = 0;
		for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (dist[y][x] >= 0) { cx += x; cy += y; n++; }
		cx /= n; cy /= n;

		const col = (f: number) => css(shade(g.color, f));
		const outline = css(shade(g.color, 0.32));
		const px = (x: number, y: number, c: string) => { out.fillStyle = c; out.fillRect(x * P, y * P, P, P); };

		// 3) pintar
		for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
			const d = dist[y][x];
			if (d < 0) continue;
			if (d === 0) { px(x, y, outline); continue; }
			if (d >= tableD) {
				// mesa tallada en 4 facetas (diagonales), luz desde arriba-izquierda
				const dx = x - cx, dy = y - cy;
				const tf = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1.4 : 1.0) : (dy < 0 ? 1.55 : 0.88);
				px(x, y, col(Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.6 ? tf * 0.92 : tf));
				continue;
			}
			if (d === tableD - 1 && tableD < 99) { px(x, y, col(0.78)); continue; }   // línea de faceta alrededor de la mesa
			// corona: 8 facetas según la dirección desde el centro; luz desde arriba-izquierda
			const ang = Math.atan2(y - cy, x - cx);
			const sector = Math.round(ang / (Math.PI / 4));
			const sa = sector * (Math.PI / 4);
			const light = -(Math.cos(sa) * 0.62 + Math.sin(sa) * 0.78);   // -1..1
			const f = light > 0.6 ? 1.7 : light > 0.2 ? 1.35 : light > -0.2 ? 1.05 : light > -0.6 ? 0.8 : 0.58;
			px(x, y, col(f));
			// bisel: borde interior claro arriba-izquierda, oscuro abajo-derecha
			if (d <= 2) {
				const rim = (x - cx) * 0.62 + (y - cy) * 0.78;
				if (rim < -1.5) px(x, y, col(1.85));
				else if (rim > 1.5) px(x, y, col(0.48));
			}
		}
		// aristas entre facetas de la corona: un píxel más oscuro donde cambia el sector
		for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
			const d = dist[y][x];
			if (d <= 0 || d >= tableD - 1) continue;
			const sec = (xx: number, yy: number) => Math.round(Math.atan2(yy - cy, xx - cx) / (Math.PI / 4));
			if (sec(x, y) !== sec(x + 1, y + 1)) px(x, y, col(0.9));
		}
		// 4) destellos
		let hx = -1, hy = -1;
		for (let y = 0; y < S && hx < 0; y++) for (let x = 0; x < S; x++) {
			if (dist[y][x] >= Math.min(tableD, 2) && x < cx) { hx = x; hy = y; break; }
		}
		if (hx >= 0) {
			px(hx, hy, "#ffffff"); px(hx + 1, hy, "#ffffff"); px(hx, hy + 1, "rgba(255,255,255,0.8)");
			px(hx + 2, hy, "rgba(255,255,255,0.6)"); px(hx, hy + 2, "rgba(255,255,255,0.5)");
		}
		const sx = Math.round(cx - S * 0.14), sy = Math.round(cy - S * 0.18);
		if (dist[sy]?.[sx] >= 2) { px(sx, sy, "#ffffff"); px(sx - 1, sy, "rgba(255,255,255,0.5)"); px(sx + 1, sy, "rgba(255,255,255,0.5)"); px(sx, sy - 1, "rgba(255,255,255,0.5)"); px(sx, sy + 1, "rgba(255,255,255,0.5)"); }
	}

	private buildTerrainTexture() {
		type Painter = (ctx: CanvasRenderingContext2D, ox: number) => void;
		const painters: Painter[] = [];
		const add = (p: Painter) => { painters.push(p); return painters.length - 1; };
		const dot = (ctx: CanvasRenderingContext2D, ox: number, x: number, y: number, c: number) => {
			ctx.fillStyle = css(c);
			ctx.fillRect(ox + x * PX, y * PX, PX, PX);
		};
		const noise = (rng: Phaser.Math.RandomDataGenerator, band: Band) => {
			const r = rng.frac();
			return r < 0.12 ? band.dark : r < 0.2 ? band.light : band.base;
		};
		const paintSolid = (ctx: CanvasRenderingContext2D, ox: number, band: Band, seed: string) => {
			const rng = new Phaser.Math.RandomDataGenerator([seed]);
			for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) dot(ctx, ox, x, y, noise(rng, band));
			const pebbles = rng.between(0, 2);
			for (let k = 0; k < pebbles; k++) {
				const px = rng.between(1, N - 3), py = rng.between(1, N - 3);
				dot(ctx, ox, px, py, band.light);
				dot(ctx, ox, px + 1, py, band.dark);
				dot(ctx, ox, px, py + 1, band.dark);
				dot(ctx, ox, px + 1, py + 1, shade(band.dark, 0.8));
			}
		};
		const tunnelColor = (band: Band) => shade(band.dark, 0.45);
		const tunnelPx = (ctx: CanvasRenderingContext2D, ox: number, x: number, y: number, band: Band, rng: Phaser.Math.RandomDataGenerator) => {
			const base = tunnelColor(band);
			let c = rng.frac() < 0.07 ? shade(band.dark, 0.65) : base;
			if (x === 2 || x === 7) c = shade(base, 0.75);
			dot(ctx, ox, x, y, c);
		};

		const ids: TileIds = { grass: 0, solid: [], trans: [], tunC: [], tunL: [], tunR: [] };
		ids.grass = add((ctx, ox) => {
			paintSolid(ctx, ox, BANDS[0], "grass");
			const rng = new Phaser.Math.RandomDataGenerator(["grass-top"]);
			for (let x = 0; x < N; x++) {
				const h = 2 + (rng.frac() < 0.4 ? 1 : 0);
				for (let y = 0; y <= h; y++) dot(ctx, ox, x, y, y === 0 ? 0x7fd35a : y === h ? 0x3c7a2c : 0x5aa83f);
			}
		});

		BANDS.forEach((band, b) => {
			ids.solid[b] = [0, 1, 2].map(v => add((ctx, ox) => paintSolid(ctx, ox, band, `s-${b}-${v}`)));
			if (b === 0) ids.trans[b] = -1;
			else {
				const prev = BANDS[b - 1];
				ids.trans[b] = add((ctx, ox) => {
					const rng = new Phaser.Math.RandomDataGenerator([`t-${b}`]);
					for (let x = 0; x < N; x++) {
						const edge = 5 + Math.round(1.5 * Math.sin((2 * Math.PI * x) / N) + 0.8 * Math.sin((4 * Math.PI * x) / N + 1));
						for (let y = 0; y < N; y++) {
							dot(ctx, ox, x, y, y < edge ? noise(rng, prev) : y === edge ? shade(band.dark, 0.75) : noise(rng, band));
						}
					}
				});
			}
			ids.tunC[b] = add((ctx, ox) => {
				const rng = new Phaser.Math.RandomDataGenerator([`tc-${b}`]);
				for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) tunnelPx(ctx, ox, x, y, band, rng);
			});
			const edgeTile = (v: number, mirror: boolean) => add((ctx, ox) => {
				const rng = new Phaser.Math.RandomDataGenerator([`te-${b}-${v}-${mirror}`]);
				for (let y = 0; y < N; y++) {
					let e = 2 + Math.round(Math.sin((2 * Math.PI * y * (v + 1)) / N + (v ? Math.PI : 0)));
					if (y > 1 && y < N - 2 && rng.frac() < 0.3) e = Math.max(1, e + rng.between(-1, 1));
					for (let x = 0; x < N; x++) {
						const xx = mirror ? N - 1 - x : x;
						if (xx < e) dot(ctx, ox, x, y, noise(rng, band));
						else if (xx === e) dot(ctx, ox, x, y, shade(band.dark, 0.6));
						else if (xx === e + 1) dot(ctx, ox, x, y, shade(tunnelColor(band), 1.5));
						else tunnelPx(ctx, ox, x, y, band, rng);
					}
				}
			});
			ids.tunL[b] = [edgeTile(0, false), edgeTile(1, false)];
			ids.tunR[b] = [edgeTile(0, true), edgeTile(1, true)];
		});

		this.canvasTex("terrain", painters.length * T, T, ctx => painters.forEach((p, i) => p(ctx, i * T)));
		this.ids = ids;
	}
}
