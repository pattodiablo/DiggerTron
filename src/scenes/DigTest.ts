import { t as tl, upper } from "./I18n";
import { poki } from "./Poki";
import { sfx } from "./Sfx";
import { ArmorShine } from "./ArmorShine";
import { finalGemColor, paintFinalGem } from "./FinalGem";
import { VitrinaView, vitrina, vitrinaIcon } from "./Vitrina";
import { BITS, BUG_XP, adReward, fmtPrice, fmtCoins, round2, save, upg, vehicleKey } from "./Upgrades";
import { tut, type TutStep } from "./Tutorial";
import { DEMO_IDS, type DemoId } from "./Demo";
import { buildSettingsPanel, SETTINGS_W, settingsH } from "./SettingsPanel";
import { progress, SAVE_EVERY, type DigSnapshot, type Snapshot, type Limits } from "./Progress";
// DigTest — MergeTron en una sola pantalla vertical (720×1280).
//
// · Terreno: tilemaps reciclados por chunks; el taladro queda fijo y el mundo sube.
// · PALANCA de potencia (tipo acelerador de avión): arrástrala para elegir 0–100 %.
//   Abajo = apagado. Solo mouse o toque: el juego no usa teclado.
// · MERGE (casilleros a la izquierda): cada casillero guarda una gema con CARGA 0–100 %.
//   Cada gema recolectada suma +10 % al casillero de su mismo tipo (o abre uno nuevo).
//   Las gemas se ARRASTRAN con cualquier carga: sobre una igual → se fusionan en la siguiente
//   de su línea (t → t+3) con la carga promedio; sobre una distinta → cambian de lugar.
//   Tiempo de combustible = carga × 20 s × multiplicador del tipo (x1 ... x7.5), tope suave de 3 min.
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
//   RESCATE: si te quedas sin combustible y sin gemas, llega un bicho al tablero; al aplastarlo
//   suelta gemas de bajo nivel para volver a arrancar. Con la reserva baja (núcleo casi vacío y
//   pocas gemas en el tablero) llegan más bichos, que también sueltan gemas.
// · POTENCIA DEL NÚCLEO: cada gema da una potencia máxima (1 + 0.25 × nivel en la escalera).
//   Velocidad = palanca × potencia del núcleo. Si entra una gema más potente, la palanca baja
//   sola en proporción (p. ej. 100 % → 80 %) para que el jugador la vuelva a subir.
// · TABLERO de 5×3: 7 casilleros abiertos al inicio; los de candado se compran con
//   MONEDAS (LOCK_PRICE): toca el candado para pagarlo y abrirlo. En el mundo 1, cada jefe rojo
//   desde el 2.º rompe gratis el más barato (menos el último, el de la calavera).
// · VELOCÍMETRO (debajo del HUD): velocidad real de descenso en m/s (1 fila = 1 m).
// · JEFE FINAL Y MUNDOS: en cuanto el tablero queda 100 % abierto, el guardián (jefe rocoso masivo)
//   queda fijado entre FINAL_MIN_AHEAD y FINAL_MAX_AHEAD m más abajo (se ve en el minimapa). Se
//   pelea como un jefe rojo (calor, fase verde, suelta gemas). Al destruirlo el taladro lo
//   atraviesa, cae por un abismo y empieza el MUNDO siguiente desde la superficie: otros colores,
//   rocas más duras y candados más caros. Se conservan monedas, gemas descubiertas, la gema del
//   núcleo y las mejores gemas del tablero (las que caben en los casilleros abiertos de inicio).
//   Arte del jefe: si Preload carga una imagen con la clave FINAL_BOSS_TEX, se usa esa.
// · MEGA LÁSER: el Diamante (gema final) no se fusiona. Con el primer Diamante de cada mundo aparece un
//   casillero sobre el núcleo: se carga solo con el tiempo (LASER_FILL_S) y más rápido arrastrándole Diamantes.
//   Lleno, se toca y dispara: perfora LASER_DIVE_M m de una vez y el taladro cae hasta el fondo (rompe las rocas
//   normales y recoge las gemas del tramo). Si hay un jefe o el guardián en el camino, frena encima y le quita vida.
// · Toca el HUD (o G) para ver la colección de gemas. · D: ver chunks (debug). · J (dev): abre el tablero.

import Phaser from "phaser";
import { ForegroundDecor } from "./ForegroundDecor";
import { setCurrentWorld } from "./LazyArt";
import { RockBossFx, ROCK_HEART_TEX, ROCK_VOLCANO_TEX, ROCK_GOLEM_TEX, SHEET_TEX } from "./RockBoss";
import { TunnelWalls } from "./TunnelWalls";
import { Buried, inBuried } from "./Buried";
import { buildWorldRocks, crackKey, pickRock, rockBits } from "./WorldRocks";
import { buildRockSides } from "./RockSides";
import { worldLevel, ERA_LEVEL, FINAL_SLOT, coinMul, econPow, eraOf, locate, planetOf, worldPow, worldSlot } from "./Eras";
import { FONT, fs } from "./Fonts";
import { HullSkin } from "./HullDamage";
import { EXTRA, FULL_W, GAME_H, GAME_W, SIDE, WIDE_UI, centerView, sideNow } from "./Screen";
import { BUG_GEM, BUG_PX, BUG_TEX, Cannons, popShell, type BossMark, type Carried } from "./Cannons";
import { BossDrones, DRONE_BITE, DRONE_TEX, HAIL_TEX } from "./BossDrones";
import { daily } from "./Daily";
import { store } from "./Store";
import { WarpField } from "./Warp";
import { GemSlot, SLOT_H } from "./GemSlot";
import { BitPower } from "./BitPower";
// vehículo: capas exportadas de Aseprite (arte/vehiculo → static/assets/vehiculo), 80×202 px lógicos, ×3 en pantalla
const DP = 3, VEH_W = 80, VEH_H = 202, BIT_FRAMES = 8;
const VEH_TIP_X = 40.5;            // columna de la punta de la broca (ancla)
const VEH_PORTHOLE = { x: 39.6, y: 57.4 }, VEH_LAMP = { x: 31, y: 34 };

// ---------- Pantalla / terreno ----------
const W = GAME_W, H = GAME_H;
// HUD a los costados (WIDE_UI, PC horizontal): sin la columna derecha ni las barras en la columna de juego,
// el tablero usa todo el ancho y sube WL_LIFT px junto con el taladro (las monedas salen de arriba al centro),
// así casilleros y gemas crecen ×1,2.
const WL = WIDE_UI, WL_LIFT = 70;
const DY = WL ? -WL_LIFT : EXTRA;   // alto extra de esta pantalla (Screen.ts): la UI de abajo y el taladro bajan DY
// temblor de cámara: los golpes fuertes se suavizan (Pat, dic 2026) y dejan grietas en la "lente"
const SHAKE_SOFT_FROM = 0.004;   // hasta aquí la intensidad queda igual
const SHAKE_MAX = 0.005;         // tope tras suavizar
const CRACK_FROM = 0.01;         // escala de intensidad de las grietas (0 leve … CRACK_FROM+0,01 brutal)
// Grietas (Pat, 18 dic): ya no salen con cualquier temblor fuerte. Son el AVISO de que falta potencia de giro: chocar o
// moler una roca/jefe con la palanca baja (POWER_CRACK_LEVER) la agrieta, y la palanca muestra una flecha para subirla.
// Nunca contra un jefe rojo en fase roja (ahí subirla calienta). Como mucho una cada POWER_CRACK_GAP. También al romperse la broca o el casco.
const POWER_CRACK_LEVER = 0.7, POWER_CRACK_GAP = 10000, POWER_CRACK_GRIND_MS = 3500;
const CRACK_MAX = 3, CRACK_HOLD = 900, CRACK_FADE = 1700, CRACK_DEPTH = 78;
const T = 40, PX = 4, N = T / PX;   // tiles de 40 px con "pixeles" de 4 px (10×10)
const COLS = 18;                    // 18 × 40 = 720
const SIDE_COLS = Math.ceil(SIDE / 40);   // columnas extra de terreno a cada lado en pantallas anchas (Screen.ts)
const VW = FULL_W, VX = -SIDE;      // ancho máximo visible y su borde izquierdo (en x de juego; Screen.ts)
const ROWS = 12, NCHUNKS = Math.ceil(H / 480) + 1;   // chunks de 480 px: cubren el alto + uno de reserva
const SHAFT_L = 6, SHAFT_R = 11;    // canal de 6 tiles = 240 px, centrado
const TIP_Y = 690 + DY;                // punta del taladro en pantalla
const BASE_SPEED = 130;
const LAUNCH_ARM_ROW = 920;          // fila (en px del arte base_fondo, 1494 de alto) del centro del recorrido de los brazos (borde de arriba)
const LAUNCH_ARM_RANGE = 200;        // px (del arte de la base) que suben y bajan
const LAUNCH_ARM_MS = 1700;          // ms de cada subida o bajada
const LAUNCH_ARM_DESFASE = 650;      // ms que el brazo derecho va atrasado respecto del izquierdo
const LAUNCH_ARM_SCALE = 0.53;       // el PSD de los brazos (1024 de ancho) a la escala del arte de la base (701)
const LAUNCH_BASE_SINK = 90;        // px que el borde inferior de la base (arte/base.psd) entra en el suelo: la punta queda dentro del agujero             // px/s en tierra con la palanca al 100 %

// ---------- UI inferior ----------
const UI_Y = 910 + DY, UI_H = 329 + (WL ? WL_LIFT : 0);
const MATCH_X = 21, MATCH_W = WL ? 678 : 602;   // Pat (21 dic): palanca a la mitad de ancha → tablero 64 px más ancho
const BOARD_COLS = 5, BOARD_ROWS = 3;
const SIDE_X = WL ? W + 24 : 571, SIDE_W = 128;   // columna del velocímetro y minimapa (WL: a la derecha, fuera de la columna)
const LEVER_W = 64;                 // Pat (21 dic): la mitad de ancha que antes (128)
const LEVER_X = WL ? SIDE_X + (SIDE_W - LEVER_W) / 2 : MATCH_X + MATCH_W + 12;
const HANDLE_H = 104;               // alto del mango
const LEVER_STEP = 0.05;            // la palanca encaja de 5 en 5 %
// Palanca empujada por las fusiones (Pat, 21 dic: la palanca distraía del match). El jugador ya no la maneja:
// cada fusión propia la sube, la cadena la lleva a tope y después baja sola de a poco hasta LEVER_FLOOR.
// Si el jugador la FUERZA a mano por encima de ese nivel gana potencia, pero calienta rápido (≈2–3 s hasta
// sobrecalentarse); al soltarla vuelve como un resorte al nivel de las fusiones. Fusionar también enfría.
// Pat (21 dic): las fusiones tienen un TOPE (MERGE_CAP) por debajo del máximo; el tramo de arriba del riel queda
// solo para forzar a mano (se ve rayado en naranja).
const MERGE_CAP = 0.75;             // hasta aquí la suben las fusiones
const LEVER_FLOOR = 0.4;            // nivel de reposo sin fusiones recientes
const MERGE_PUSH = 0.12;            // cuánto sube cada fusión
const CHAIN_PUSH = 0.1;             // cadena ×n: al menos 0,55 + 0,1·(n−1) → ×3 = tope
const MERGE_HOLD_MS = 3000;         // tras una fusión, el nivel se queda quieto este tiempo…
const LEVER_DECAY = 0.04;           // …y luego baja a este ritmo (/s): de tope al reposo en ~12 s
const LEVER_UP_RATE = 2.2;          // velocidad del mango al subir solo (/s)
const LEVER_SPRING_RATE = 3;        // velocidad del resorte al soltarla (/s)
const FORCE_HEAT = 0.65;            // calor/s por cada unidad de palanca forzada sobre el nivel de las fusiones
const MERGE_COOL = 0.12;            // cada fusión propia enfría esto
const LEVER_FLY_MS = 520;           // lo que tardan las chispas de la fusión en llegar al riel de la palanca
// estilo UI: pizarra oscura, borde claro, acentos dorados
const PANEL = 0x2a2f36, SLOT = 0x12161c;
const UI_EDGE = 0x8e969f, UI_EDGE_DARK = 0x0b0d10, UI_HI = 0x454c55, GOLD = 0xf2c94c;
const UI_EDGE_SH = 0x5d646d, UI_WELL_LIP = 0x4a5159;   // sombra del marco y filo de luz de los casilleros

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
	{ name: "Diamante",    shape: "brilliant", color: 0xff4fc0, minDepth: 220 },   // rosa: el del arte de Pat (gema del láser)
];
const START_UNLOCKED = 1;           // solo Cuarzo al empezar

// ---------- Rareza (nivel 0..6): marco de color + puntos ----------
const TIER_COLORS = [0xb4b2a9, 0x97c459, 0x378add, 0x7f77dd, 0xef9f27, 0xe24b4a, 0xed93b1];
const tierOf = (t: number) => Math.floor(t / 3);   // solo para los modificadores (Lv.1..7 propios)
// Nivel de gema LINEAL (Pat): cada gema de la escalera es un nivel más, Cuarzo Lv.1 … Diamante Lv.20.
// El color del marco/brillo avanza un paso por nivel (gris → verde → azul → violeta → naranja → rojo → rosa)
// y los efectos crecen de forma pareja con gemStep (0 en Cuarzo … 6 en Diamante, sin saltos de a 3).
const gemStep = (t: number) => t * (TIER_COLORS.length - 1) / (GEM_TYPES.length - 1);
const lvColor = (t: number) => {
	const f = gemStep(t), i = Math.min(Math.floor(f), TIER_COLORS.length - 2), k = f - i;
	const a = TIER_COLORS[i], b = TIER_COLORS[i + 1];
	const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - k) + ((b >> sh) & 255) * k);
	return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
const pips = (t: number) => `Lv.${t + 1}`;
/** Íconos dibujados: lado de la textura y qué carácter reemplaza cada uno (iconPop). */
const GLYPH_BOX = 72;
const GLYPH_KEYS: Record<string, string> = { "★": "icoStar", "✕": "icoCross", "▲": "icoUp", "▼": "icoDown", "♨": "icoHot", "⚠": "icoWarn", "⚡": "icoBolt" };
const LV_FONT = '"Arial Black", Arial, sans-serif';   // en Geo el "1" parece "7": los Lv.N van en Arial   // nivel de la gema (Pat: "Lv.N" en vez de puntitos)
const gemKey = (t: number) => gemSet > 0 ? `gem${t}_e${gemSet}` : `gem${t}`;   // engarzadas: otra textura
const CHARGE_PER_GEM = 0.1;          // cada gema recolectada suma 10 % de carga
const PITY_GEMS = 3;                 // gemas seguidas sin pareja antes de forzar una (Pat, 19 dic: antes 6)
// gema "gemela": una gema llena del tablero (de cualquier nivel, también las altas que salen de fusiones)
// recibe a menudo otra de su mismo tipo, que abre un casillero nuevo y forma par (Pat, 19 dic)
const TWIN_CHANCE_NO_PAIR = 0.7;     // sin ningún par en el tablero
const TWIN_CHANCE_PAIR = 0.3;        // ya hay un par: igual llegan gemelas, pero menos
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
// combustible: una gema al 100 % de carga dura FUEL_BASE × multiplicador de su nivel (palanca al 100 %),
// con tope suave: hasta FUEL_KNEE s crece tal cual; por encima se acerca de a poco a FUEL_CAP (3 min, pedido de Pat)
const FUEL_BASE = 20;
const FUEL_TOP = 7.5;                // multiplicador del Diamante en la 1.ª era (~150 s crudo)
const FUEL_KNEE = 120;               // s: desde aquí empieza a frenarse
const FUEL_CAP = 180;                // s: duración máxima de una gema llena (nunca se alcanza del todo)
// multiplicador por tipo: sube parejo de x1 (Cuarzo) a x7.5 (Diamante), ~x1.11 por escalón
const fuelMult = (t: number) => Math.pow(FUEL_TOP, t / 19);
const softCap = (s: number) => s <= FUEL_KNEE ? s : FUEL_KNEE + (FUEL_CAP - FUEL_KNEE) * (1 - Math.exp(-(s - FUEL_KNEE) / (FUEL_CAP - FUEL_KNEE)));
// Pat (14 dic): las gemas del inicio duraban poco; las bajas rinden más (Lv.1 +50 %, va bajando hasta Lv.11, sin tocar el tope)
const FUEL_EARLY = 0.5, FUEL_EARLY_UNTIL = 10;
const fuelEarly = (t: number) => 1 + FUEL_EARLY * Math.max(0, 1 - t / FUEL_EARLY_UNTIL);
const fuelSeconds = (t: number) => softCap(FUEL_BASE * fuelMult(t) * fuelEarly(t) * eraFuel());
// multiplicador que se muestra: duración real respecto al Cuarzo de la 1.ª era
const fmtMult = (t: number) => { const m = fuelSeconds(t) / (FUEL_BASE * fuelEarly(0)); return m < 10 ? m.toFixed(1).replace(/\.0$/, "") : String(Math.round(m)); };
// caja del núcleo (encima del tablero)
// Pat (23 dic): cuadrada, sin el hueco vacío de abajo; queda apoyada junto al tablero y lo de encima (láser, indicadores) baja con ella
const CORE_BOX = WL ? { x: 70, y: 767 + DY, w: 128, h: 128 } : { x: 77, y: 780 + DY, w: 115, h: 115 };
const CORE_PAD = 10;                 // margen entre la caja y su ventana
const CORE_RING = { r: WL ? 47 : 41, t: 9 };   // anillo de nivel dentro de la ventana: radio de afuera y grosor
// Nivel del jugador (Pat, 23 dic): sube con las fusiones que logra, también las de la ruleta (no las que hace el juego solo
// cuando nadie toca). Cada fusión enciende un segmento del anillo; al completarlo sube de nivel. Los primeros son cortos.
const MERGE_LV_FIRST = 5, MERGE_LV_STEP = 3, MERGE_LV_NEED_MAX = 20;   // fusiones para el 1.er nivel, cuántas más pide cada uno, y lo máximo que pide
const MERGE_LV_TOP = 60;            // nivel máximo (Pat, 23 dic): 1.135 fusiones, ~1 h fusionando mucho, ~2 h casual (bots). Las de más se siguen contando
const LV_FORCE = 0.01;              // fuerza que suma cada nivel contra rocas y jefes…
const LV_FORCE_HIGH = 0.005;        // …y la que se agrega contra jefes de mundos altos (de 0 en LATE_FROM a todo en LATE_FULL)
/** Nivel con n fusiones: número, cuántas van hacia el siguiente y cuántas pide. */
const mergeLevel = (n: number) => {
	let lv = 1, need = MERGE_LV_FIRST;
	while (lv < MERGE_LV_TOP && n >= need) { n -= need; lv++; need = Math.min(MERGE_LV_NEED_MAX, need + MERGE_LV_STEP); }
	return { lv, done: Math.min(n, need), need };   // en el tope el anillo se va llenando y queda completo
};
/** Escala de las gemas en los casilleros (WL: casilleros más grandes). */
const GS = WL ? 1.5 : 1.4;   // Pat (21 dic): tablero más ancho → gemas más grandes (antes 1.25)

// ---------- Potencia del núcleo ----------
// cada gema nueva multiplica la velocidad máxima (×1.2 por escalón): Cuarzo ×1, 5.ª gema ×2, 9.ª ×4.3, 13.ª ×8.9…
const CORE_SPEED_GROWTH = 1.2;
const corePower = (t: number) => Math.pow(CORE_SPEED_GROWTH, t);
// Pat (18 dic): el taladro iba demasiado rápido. La velocidad máxima de avance crece más suave que la potencia:
// ×1,1 por nivel (Lv.1 3,3 m/s, Lv.5 4,8, Lv.9 7, Lv.13 10, Lv.20 20 en tierra). El daño de los choques no cambia
// (rockImpact convierte la velocidad a la escala de antes).
const SPEED_GROWTH = 1.1;
const LEVER_IMPACT_MIN = 0.35;      // choque con la palanca al mínimo: 35 % de la fuerza que con la palanca a fondo
const speedPower = (t: number) => Math.pow(SPEED_GROWTH, t);
// las rocas siguen la curva antigua (+25 % por escalón) para no romper su balance
const rockPower = (t: number) => 1 + 0.25 * t;
// Curva de la palanca (Pat, 16 dic): con gemas potentes (mundo 2 en adelante) la palanca a media altura ya iba casi
// a tope. La velocidad de avance usa palanca^exp: lineal hasta potencia ×2 y se empina hasta palanca² desde ×8
// (60 % → 36 % de la máxima). La máxima solo llega con la palanca arriba del todo. El daño a rocas sigue lineal.
const LEVER_CURVE_FROM = 2, LEVER_CURVE_FULL = 8;
const leverExp = (t: number) => 1 + Phaser.Math.Clamp(Math.log(corePower(t) / LEVER_CURVE_FROM) / Math.log(LEVER_CURVE_FULL / LEVER_CURVE_FROM), 0, 1);
const leverSpeed = (throttle: number, coreType: number) => Math.pow(Math.max(0, throttle), leverExp(coreType));

// ---------- PALANCA Y MOTOR (Pat, 21 dic): la palanca es el PEDAL, las fusiones son el MOTOR ----------
// Pedal: solo acelera y frena (respuesta inmediata, se queda donde la dejan, no calienta ni da fuerza). Ir rápido
// recoge más gemas por segundo pero golpea más el casco. Motor: cada fusión agranda la broca y la hace más fuerte;
// no toca la palanca ni la velocidad. Las rocas blindadas (placas) son las que piden fusionar.
const PEDAL_MIN_MPS = 1.6, PEDAL_MAX_MPS = 8.5;   // m/s con la palanca apenas arriba / a fondo (en tierra)
const pedalColor = (k: number) => { const c = k < 0.5 ? [Math.round(95 + 320 * k), 224, 90] : [255, Math.round(224 - 300 * (k - 0.5)), 60]; return (c[0] << 16) | (c[1] << 8) | c[2]; };
const PEDAL_RESPONSE = 9;           // qué tan rápido responde (1/s)
// Forzar (Pat, 22 dic: "el spring final" de main): el último tramo del riel no da más velocidad sino más fuerza.
// Mientras el jugador la aguanta ahí pega hasta FORCE_POWER más, pero se calienta (a tope, FORCE_HOT_S s hasta
// sobrecalentar); al soltarla vuelve como un resorte al tope del pedal.
const PEDAL_TOP = 0.75;             // hasta aquí es pedal (velocidad 0..100 %); encima, la zona de forzar
const FORCE_POWER = 1;              // +100 % de fuerza forzando a tope
const FORCE_HOT_S = 3;
// Eventos de Poki sobre la palanca (Pat, 22 dic): cuántas veces la mueve y la fuerza cada jugador en la sesión.
// Se avisa solo al llegar a cada marca, así cada evento cuenta jugadores ("lever move-10 reached" = la movió 10 veces o más).
const LEVER_MARKS: Record<"move" | "force" | "overheat", number[]> = { move: [1, 3, 10, 25, 50], force: [1, 3, 10, 25], overheat: [1, 3, 10] };
const LEVER_MOVE_MIN = 0.1;         // un gesto cuenta como mover si cambió la palanca al menos esto
const LEVER_FORCE_MIN = 0.3;        // s aguantándola en la zona de forzar para contar como forzada
const leverCount = { move: 0, force: 0, overheat: 0 };   // de la sesión: sigue entre mundos y visitas al taller
const countLever = (k: "move" | "force" | "overheat") => { if (LEVER_MARKS[k].includes(++leverCount[k])) poki.measure("lever", `${k}-${leverCount[k]}`, "reached"); };
const FORCE_HINT_MS = 2500;         // contra un jefe, sin haber forzado nunca: la manito lo muestra tras este tiempo…
const FORCE_HINT_MAX = 3;           // …como mucho estas veces por partida
const PEDAL_START = 0.35;           // posición al salir tras la 1.ª fusión
const PEDAL_HULL_FROM = 4;          // m/s: chocar más lento no daña el casco
const PEDAL_HULL_HIT = 0.0045;      // casco por cada m/s de más
const MOTOR_DPS = 0.8;              // fuerza al moler (antes la escalaba la palanca)
const MOTOR_AUTO = 0.5;             // las fusiones automáticas dan la mitad de fuerza
const MOTOR_CHAIN = 0.2;            // cada eslabón de la cadena suma esto a la fuerza
// Pat (23 dic): la gema del núcleo también da fuerza (antes solo duraba más). La fuerza al moler y al chocar sale mitad de las
// fusiones (motorLv) y mitad de la gema: cada nivel de gema son ~10 % más. CORE_FORCE_REF es lo que el núcleo suele llevarle
// de ventaja al motor en una partida normal (medido con bots): ahí todo queda como antes; con una gema mejor pega más, con una peor, menos.
const CORE_FORCE = 0.5;
const CORE_FORCE_REF = 0.2;
const CORE_FORCE_MAX = 3;           // niveles de diferencia que cuentan como mucho (hacia arriba y hacia abajo)
/** Partidas guardadas antes de que existiera el motor: arranca al nivel de la mejor gema que tienen (sin contar Diamantes). */
const motorFrom = (tokens: ({ color: number } | null)[]) => tokens.reduce((m, t) => t && t.color < FINAL_GEM ? Math.max(m, t.color) : m, 0);
// Roca blindada: placas de acero. Cada fusión arranca una; moliendo también caen, pero muy despacio.
const HARD_W1 = [52, 100];          // m, mundo 1; después, HARD_BEFORE m antes de cada jefe
const HARD_BEFORE = [80, 40];
const HARD_CLEAR = 10;              // m antes sin rocas sueltas
const HARD_PLATE_S = 8;             // s moliendo para arrancar una placa sin fusionar
const HARD_MAX = 3;                 // placas como máximo
const HARD_STEP = 0.7;              // niveles de motor que faltan por cada placa
const HARD_TOP = [7, 11, 14, 17, 19];   // nivel de motor esperado al final de cada mundo del planeta
const HARD_MAX_LATER = 2;           // …desde el mundo 2 (a quien casi no fusiona, 3 placas por roca lo frenaban demasiado)
// Aguante de los jefes rojos desde el mundo 2 (no el guardián): sin esto, quien fusiona mucho los rompía en 3 s al final de
// cada planeta. Crece con la raíz de lo que su motor supera a BOSS_REF del nivel esperado: fusionar más sigue siendo más rápido.
const BOSS_REF = 0.7;
const BOSS_TOUGH_MAX = 2.2;
const BOSS_BASE: Record<number, number> = { 2: 0.6 };   // por paisaje (themeIdx): los de Cuevas de Cristal se protegen y tardaban el doble que el resto
// Jefes más duros al final de la 1.ª vuelta y en las eras siguientes (Pat, 22 dic: "los jefes caen muy rápido").
// Con el motor alto las fusiones (que quitan un % fijo de vida) los rompían en 2–6 s. Ahí el jefe se blinda: todo lo que le
// pega (molienda, choque, fusión, toque, punto débil, láser) entra dividido por r.late. Crece con lo que el motor supera al
// esperado (como bossTough), así que a quien fusiona poco casi no le cambia. Sube de 0 en el mundo LATE_FROM a todo en LATE_FULL.
const LATE_FROM = 10, LATE_FULL = 17;
const LATE_EXP = 1.3;               // jefe rojo: blindaje = (aguante del motor)^1,3 → hasta ×2,8
const LATE_EXP_FINAL = 1;           // guardián: (aguante del motor)^1 → hasta ×2,2
const HARD_GIFT_S = 2;              // apoyado sin ninguna pareja en el tablero: la roca suelta una gema gemela cada tantos s
const HARD_REACH = 420;             // px: una fusión alcanza a la roca blindada aunque todavía no esté apoyado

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
const ROCK_BAR_DEPTH = 25;         // avisos sobre la roca: sobre el taladro y la decoración, bajo el HUD (30+)
const ROCK_BAR_MAX_Y = 716 + DY;       // más abajo los tapan el núcleo y el tablero
// golpe crítico al primer impacto: la probabilidad sube con velocidad, potencia, broca y mejora "Potencia"
const CRIT_BASE = 0.04, CRIT_PER_SPEED = 0.015, CRIT_SPEED_CAP = 20, CRIT_THROTTLE = 0.08, CRIT_BIT = 0.15, CRIT_POWER_UPG = 0.1;
const CRIT_MAX = 0.5;               // tope de probabilidad
const CRIT_MUL = 2.5;               // daño ×2,5
// Cadena de fusiones (Pat, 18 dic): cada fusión propia abre una ventana para la siguiente; encadenadas suben ×2, ×3…
const CHAIN_WINDOW_MS = 1500;       // tiempo para empezar la siguiente fusión (algo más de 1 s; mientras arrastra una gema el reloj se detiene)
const CHAIN_LINK_HEAL = 0.04;       // cada eslabón desde ×2 repara un poco casco y broca
const CHAIN_FULL = 5;               // con ×5: todo el equipo reparado (casco, broca y calor)
const CHAIN_COLORS = [0xfff2a0, 0xffd23f, 0xffa030, 0xff6b9d, 0xc77dff];   // ×2 amarillo … ×6+ violeta
// Slot de gemas (Pat, 19 dic; 21 dic: como maquinaria del vehículo, tubos de vidrio, sin palanca ni luces): una cadena de SLOT_CHAIN fusiones lo saca; sus 3 tubos muestran
// gemas del tablero. 3 iguales: todas las gemas más bajas se vuelven esa y se fusionan solas en cascada.
// 2 iguales: solo una parte. Nada: monedas de consuelo y botón de anuncio para girar otra vez. Nunca baja una gema.
const SLOT_CHAIN = 5;               // Pat pensó ×7; con la ventana de 1,5 s casi nadie llegaba: ×5 (cambiar acá)
const SLOT_P3 = 0.3, SLOT_P2 = 0.45; // probabilidad de 3 iguales / 2 iguales (el resto: nada)
const SLOT_HALF = 0.5;              // con 2 iguales se transforma esta parte de las gemas que pueden subir
const SLOT_CONSOLATION = 0.3;       // nada: monedas = esto × premio del anuncio del taller en este mundo
const SLOT_AD_MS = 7000;            // tiempo para elegir: anuncio (forjar otra vez) o verde (seguir); luego sigue solo
const SLOT_CASCADE_MS = 300;        // entre fusiones automáticas de la cascada
const CRIT_NUM_SCALE = 100;         // el número del crítico: vida interna ×100 ("2,48" → 248)
const CRIT_BOSS_CAP = 0.75;         // con crítico, un jefe puede perder hasta 3/4 de su vida en el choque
const TAP_DMG = 0.05;               // cada toque del jugador quita este % de la vida máxima
const TAP_DMG_BOSS = 0.025;         // toque a un jefe rojo…
const TAP_DMG_FINAL = 0.005;        // …y al guardián final (blindado: casi no le hace nada)
const TAP_HEAT = 0.13;              // calor por toque a un jefe en fase roja: si abusas, el taladro se sobrecalienta
const TAP_HINT_IDLE = 1400;         // ms en contacto con una roca sin tocarla → aparece la mano que enseña a tocar
const TAP_HINT_IDLE_LEARNED = 4500; // …cuando ya tocó TAP_LEARNED veces, solo con jefes y tras más espera
const TAP_LEARNED = 10;
const LASER_HAND_FIRST = 5000;     // láser cargado sin usar: primera manito…
const LASER_HAND_EVERY = 25000;    // …y luego cada tanto
const PAIR_HINT_MS = 9000;        // un par fusionable sin fusionar durante este tiempo → las dos gemas titilan
// fusión de ejemplo: si hay un par fusionable y el jugador no fusiona, el juego une uno solo para que vea qué hacer
const AUTO_MERGE_WAIT = 10000;      // par disponible (y sin fusiones propias) durante este tiempo → fusión de ejemplo
const AUTO_MERGE_WAIT_PRO = 18000;  // …cuando ya fusionó solo varias veces en esta partida, espera mucho más
const AUTO_MERGE_PRO = 6;           // fusiones propias para considerarlo "aprendido"
const AUTO_MERGE_GAP = 9000;       // mínimo entre dos fusiones de ejemplo
// 1.ª partida (Pat, test con alumnos: al inicio no se entendía qué hacer): antes de su turno, el juego hace una cadena
// de fusiones de ejemplo (dos Cuarzos → Ámbar, otro par → Ámbar, los dos Ámbar → Jade) y el taladro acelera con cada una,
// con el cartel "MATCH FOR SPEED!". Un toque del jugador la corta y pasa directo a su par.
const INTRO_PAIRS: [number, number][] = [[5, 6], [10, 11], [11, 6]];
const INTRO_FIRST = 1100;           // ms desde el inicio hasta la 1.ª fusión de ejemplo
const INTRO_GAP = 450;              // pausa entre una fusión de ejemplo y la siguiente
const INTRO_END = 2300;             // tras la última: el taladro se frena y le toca al jugador
const TAP_MOVE = 18, TAP_MS = 600;  // un "toque" (no arrastre): se movió menos que esto y duró menos que esto
const LOCK_HINT_EVERY = 25000;    // con monedas para el candado más barato, la manito lo señala cada tanto (ms)
const LOCK_HINT_FIRST = 4000;     // …la primera vez, tras este tiempo de tener el dinero
const LOCK_HINT_NEWBIE = 12000;   // hasta que compra su primer candado, la manito vuelve más seguido
// PRIMER CANDADO (Fit Test 23 dic: solo 13 % lo compraba): en el mundo 1, hasta que compre uno, el más barato que ya
// puede pagar se vuelve una placa dorada con rayos que salta, y los demás se calman para que haya un solo punto que mirar
const LOCK_SPOT_WORLD = 1;
const LOCK_SPOT_HINT_FIRST = 700; // la manito sale casi enseguida…
const LOCK_SPOT_HINT_EVERY = 7000; // …y vuelve seguido, aunque todavía no haya aprendido la palanca
const LOCK_SPOT_IDLE = 700;       // sin tocar nada durante este tiempo (jugando casi nunca se paran más)
const LOCK_SPOT_HOP = 1100;       // un salto cada tanto (ms)
const LOCK_DEMO_HINTS = 4;        // la tarjeta del candado solo sale si ignoró la manito del candado al menos estas veces (y lleva DEMO_WAIT_MS.lock con monedas sin comprar)
// regalo: de vez en cuando el candado más barato se agrieta y se rompe solo (cada 4–6 min de excavar de verdad)
const FREE_LOCK_MIN = 240000;
const FREE_LOCK_MAX = 360000;
// premio de los jefes rojos (Pat, 22 dic): en el mundo 1, cada jefe vencido desde el 2.º rompe gratis el candado más barato.
// Es además de comprarlos y del regalo por tiempo. Los jefes no regalan el último (la calavera): ese llama al guardián
const BOSS_LOCK_WORLD = 1;
const BOSS_LOCK_FROM = 1;         // bossIndex del primer jefe que lo da (0 = el primero)
const BOSS_LOCK_WAIT = 700;       // desde que revienta el jefe hasta que sale la chispa hacia el candado (ms)
const BOSS_LOCK_WAIT_GEM = 2300;  // …si además soltó la gema final, espera a que termine esa celebración
const BOSS_LOCK_FLY = 550;        // vuelo de la chispa (ms)
const BOSS_LOCK_APART = 25000;    // el regalo por tiempo espera al menos esto tras el de un jefe, para que no salgan juntos (ms)
// ÚLTIMO CANDADO: abrirlo llama al guardián, así que muestra su calavera (la misma del minimapa) en vez del candado
const BOSS_LOCK_DELAY = 1300;     // espera a que termine de abrirse el penúltimo antes de transformarse (ms)
const BOSS_LOCK_POP = 550;        // lo que tarda la calavera en crecer sobre la placa (ms)
const BOSS_LOCK_SCALE = 2.6;
const TUT_IDLE = 3000;            // tutorial: sin tocar nada durante este tiempo, la manito vuelve a aparecer
const TUT_FIRST = 900;            // …y la primera vez de cada paso aparece casi enseguida
const TUT_MERGE_AFTER_TOUCH = 1400; // fusión sin aprender: tras tocar algo, la manito vuelve a los 1,4 s
const POWER_HINT_AFTER_LAUNCH = 5000;
// tarjetas animadas (Demo.ts): pocas y espaciadas (Fit Test de Poki: entre el jefe 1 y el 2 salían varias seguidas y se iba 1 de cada 3)
const DEMO_FIRST_MS = 25000;      // ninguna (salvo calor) en los primeros 25 s de juego
const DEMO_GAP_MS = 45000;        // entre una tarjeta y la siguiente: 45 s de juego…
const DEMO_GAP_M = 40;            // …y 40 m excavados
const DEMO_URGENT_GAP_MS = 20000; // el calor (urgente) igual espera 20 s tras otra tarjeta
const DEMO_REPAIR_HP = 0.4;       // broca: recién cuando está bastante gastada
// cuánto tiene que durar la situación sin que el jugador la resuelva solo antes de explicarla
const DEMO_WAIT_MS: Partial<Record<DemoId, number>> = { rock: 5000, bug: 7000, lock: 75000, repair: 6000 };   // main: la manito de la palanca recién aparece un rato después del despegue
const TUT_MERGE_GAP = 1100;       // …y entre una manito y la siguiente, solo esta pausa (se repite hasta que fusione)
// cuadro "une para acelerar" (Pat, 21 dic): solo en el mundo 1 y solo si el juego nota que el jugador no entiende el match.
// Señales: en la 1.ª fusión obligatoria, varios intentos sin lograrla o un rato largo; después, tener gemas iguales
// a la vista y no unirlas, o soltar gemas varias veces sin formar ninguna fusión.
const MHELP_GATE_MS = 12000;        // 1.ª fusión: este tiempo sin lograrla…
const MHELP_GATE_TAPS = 6;          // …o esta cantidad de toques sin lograrla
const MHELP_IDLE_MS = 22000;        // después: tiempo (sumado) con un par a la vista sin unir nada
const MHELP_BAD_DROPS = 4;          // …o gemas soltadas sin fusionar, habiendo un par
const MHELP_LEARNED = 5;            // con estas fusiones propias en la partida ya lo entendió: no sale más
const MHELP_GAP_MS = 60000;         // entre la 1.ª y la 2.ª vez (sale 2 veces como máximo)
// puntos débiles: grietas brillantes que aparecen en el jefe mientras el taladro lo toca; tocarlas a tiempo = daño extra
const WEAK_FIRST_MS = 900;          // primera grieta tras el contacto
const WEAK_GAP_MS: [number, number] = [1800, 3200];   // entre grietas
const WEAK_LIFE_MS = 1500;          // tiempo para tocarla (guardián final: ×0.85)
const WEAK_DMG = 0.07;              // fracción de vida que quita (guardián final: WEAK_DMG_FINAL)
const WEAK_DMG_FINAL = 0.02;
const WEAK_COOL = 0.35;             // además enfría el taladro
// rocas rojas
const RED_FROM = 60;                // m: primer jefe
/** Poki: metros que se registran como hito de profundidad (25, 50, 100, 150, 200, 300, 400, 500, luego cada 250). */
function isDepthMilestone(m: number) {
	return [25, 50, 100, 150, 200, 300, 400].includes(m) || (m >= 500 && m % 250 === 0);
}
const BOSS_EVERY = 120;             // m entre jefes (± BOSS_JITTER)
// ARRANQUE INTENSO (Pat, 15 dic; Fit Test: ~95 de 500 se iban en el primer minuto). Solo en el mundo 1:
// una roca "piñata" a los pocos metros que revienta al primer choque con una lluvia de monedas, otra blanda
// enseguida y el primer jefe mucho más cerca y con menos vida, para que el Diamante de regalo y el láser lleguen ya.
const INTRO_ROCKS: { row: number; hpMul: number; coins: number }[] = [
	{ row: 9, hpMul: 0, coins: 15 },     // revienta sí o sí al primer choque
	{ row: 20, hpMul: 0.4, coins: 10 },  // blanda: casi siempre de un golpe
];
const FIRST_BOSS_W1 = 32;           // m: primer jefe del mundo 1 (en los demás, RED_FROM)
// Jefes 2 y 3 del mundo 1 también cerca (Pat, 16 dic; Fit Test: entre el jefe 1 y el 2 se iba 4 de cada 10 porque el
// tramo quedó largo y vacío). Ritmo jefe → premio → jefe; después del último sigue cada BOSS_EVERY m como siempre.
const EARLY_BOSSES_W1 = [FIRST_BOSS_W1, 75, 125];
const EARLY_BOSS_CLEAR = 12;        // m antes de cada uno sin rocas sueltas, para que el jefe salga justo en su metro
const FIRST_BOSS_HP_W1 = 0.5;       // …con la mitad de vida
const LAUNCH_BOOST_MS = 7000;       // turbo al salir tras la 1.ª fusión
const AUTO_RAISE_IDLE_MS = 2500;    // auto: si la palanca quedó por debajo de la zona segura (gema nueva), sube sola a AUTO_TARGET
const BOSS_JITTER = 15;
const BUG_CALM_LATER = 0.4;          // …del mundo 2 en adelante ya empiezan así de bravos (0..1)
const BUG_CALM_M = 30, BUG_FULL_M = 150;   // m: hasta aquí los bichos de gema no muerden / desde aquí vienen con todo (Cannons.ts)
const BUG_WAKE = 140;               // px bajo la punta: aquí los bichos de gema saltan de la tierra
const RED_HP_MUL = 4, RED_COIN_MUL = 3, RED_SCALE = 2.1;
const RED_GREEN_AT = 0.45;          // al bajar de este % de vida, la roca se pone verde
const LEVER_MAX_RED = 0.95;         // desde aquí la palanca cuenta como "a fondo" (carril rojo)
const SAFE_THROTTLE = 0.6;          // por encima de esto, la roca roja calienta el taladro
// PALANCA SEMIAUTOMÁTICA (Pat, 14 dic): quien la deja arriba y se olvida choca con los jefes y funde gemas.
// Si nadie la toca por AUTO_IDLE_MS, baja sola y suave a AUTO_TARGET (zona segura). Si se acerca un jefe rojo,
// baja antes (pasado AUTO_DANGER_GRACE desde el último toque). Si el jugador la vuelve a subir, se respeta:
// para ese jefe ya no interviene y para el resto espera otra vez AUTO_IDLE_MS.
const AUTO_IDLE_MS = 9000;
const AUTO_DANGER_GRACE = 1500;
const AUTO_OVERHEAT_GRACE = 1500;
const AUTO_UP_RATE = 1.1;           // palanca/s al subir sola con la broca diamante (Pat, 14 dic)
const AUTO_AFTER_BUFF_MS = 1000;
// JEFE VERDE = DARLE CON TODO (Pat, 14 dic: no se entendía). El carril de la palanca se pone verde, las primeras
// GREEN_AUTO_TIMES veces la palanca sube sola a fondo, y si no, una manito la empuja arriba. A fondo: golpe grande.
const GREEN_AUTO_TIMES = 3;
const GREEN_HAND_EVERY = 2600;      // ms entre manitos mientras no esté a fondo
const GREEN_SLAM = 0.08;            // golpe al llegar a fondo contra el jefe verde (fracción de su vida; guardián × FINAL_ARMOR)    // al terminar la broca diamante que la subió, baja sola tras este tiempo   // sobrecalentado: tiempo para que el jugador baje la palanca antes de que lo haga sola
const AUTO_TARGET = 0.6;            // = SAFE_THROTTLE: no calienta contra jefes rojos
const AUTO_RATE = 0.28;             // palanca/s al bajar sola (de 100 % a 60 % ≈ 1,4 s, para que se vea)
const AUTO_DANGER_SEC = 2.2;        // s de viaje hasta el jefe para empezar a bajar (mín. AUTO_DANGER_PX)
const AUTO_DANGER_PX = 300;
const HEAT_RATE = 1.6;              // calor/s por cada unidad de palanca sobre SAFE_THROTTLE
const COOL_RATE = 0.45;             // enfriamiento/s
// Pat (18 dic): con el drill power alto, chocar o moler rocas que sí se rompen también calienta un poco (se ve en el
// medidor de temperatura) pero nunca pasa de BUMP_HEAT_MAX: solo los jefes rojos llegan a fundir.
const BUMP_HEAT_HIT = 0.12, BUMP_HEAT_GRIND = 0.35, BUMP_HEAT_MAX = 0.5;   // por choque a fondo / por s moliendo a fondo / techo
// Pat (21 dic): sobrecalentado YA NO se detiene: sigue taladrando, pero daña el casco y pega cada vez menos
// mientras siga recalentado (empieza en OVERHEAT_DMG_START y baja hasta OVERHEAT_DMG_MIN en OVERHEAT_DMG_FADE ms).
// Mientras se siga forzando (o calentando contra el jefe rojo) el sobrecalentamiento no se corta.
const OVERHEAT_DMG_START = 0.7, OVERHEAT_DMG_MIN = 0.15, OVERHEAT_DMG_FADE = 6000;
const OVERHEAT_MS = 2600;           // tiempo parado al sobrecalentarse
const HEAT_BURN_MAX = 0.8;          // con calor al máximo (o sobrecalentado) la gema del núcleo se gasta un 80 % más rápido
const HEAT_SHAKE_FROM = 0.35;       // desde este calor la gema del núcleo empieza a temblar
// DESGASTE DE BROCA (vida 0..1). Se gasta al chocar fuerte y al moler rocas duras; × broca equipada × Blindaje.
const BIT_WEAR_SCALE = 0.5;         // escala global del desgaste (Pat, 11 dic: probar con la mitad)
const BIT_IMPACT = 0.008, BIT_IMPACT_EXP = 1.2;   // choque: BIT_IMPACT × (m/s)^EXP (a 15 m/s ≈ 21 %, × BIT_WEAR_SCALE)
const BIT_ONESHOT = 0.003;          // atravesar una roca normal de un golpe casi no la gasta
const BIT_GRIND = 0.004;            // /s moliendo roca normal (× palanca)
const BIT_GRIND_RED = 0.014;        // /s moliendo jefe en fase roja (× palanca, × 1 + 2·calor)
const BIT_OVERHEAT = 0.05;          // /s sobrecalentado contra la roca
const BIT_RED_MUL = 1.5;            // los choques contra jefes gastan más
const BIT_BROKEN_MUL = 0.35;        // rota: avanza y muele a un 35 %
const BIT_WORN_LOSS = 0.3;          // gastada (sin romper): pierde hasta un 30 % de potencia
// INDICADORES DEL TALADRO (13 dic, Pat: nadie entendía las barras sueltas): un solo panel del HUD sobre el núcleo
// con tres columnas iguales — casco | broca | calor —, cada una con su ícono dibujado arriba y su barra vertical.
const BARS_CX = CORE_BOX.x + CORE_BOX.w / 2;
const GAUGE_COL = WL ? 64 : 56, GAUGE_PAD = 9;                                    // ancho de cada columna y margen del panel
const GAUGE_W = GAUGE_COL * 3 + GAUGE_PAD * 2;
// WL (propuesta de Pat, 14 dic): panel alto a la izquierda del tablero, del mismo alto que él, con barras largas
const GAUGE_PANEL = WL ? { x: MATCH_X - 16 - GAUGE_W, y: UI_Y, w: GAUGE_W, h: UI_H } : { x: BARS_CX - GAUGE_W / 2, y: CORE_BOX.y - 321, w: GAUGE_W, h: 190 };
const GAUGE_BAR_W = WL ? 28 : 22, GAUGE_BAR_H = WL ? UI_H - 66 - 22 : 108;
/** Barra de la columna i (0 casco, 1 broca, 2 calor). El ícono va centrado en y - 30 (las animaciones de reparación vuelan ahí). */
const gaugeBar = (i: number) => ({ x: GAUGE_PANEL.x + GAUGE_PAD + GAUGE_COL * i + (GAUGE_COL - GAUGE_BAR_W) / 2, y: GAUGE_PANEL.y + 66, w: GAUGE_BAR_W, h: GAUGE_BAR_H });
const BIT_BAR = gaugeBar(1);
const HEAT_BAR = gaugeBar(2);
// Casco (hull): vida 0..1 aparte de la broca, se guarda entre mundos (save.hull) y se repara en el taller.
// Todo daño se multiplica por upg.armor() (Blindaje). Valores = fracción del casco.
// Calibrado (11 dic, Pat: "que dure hasta el guardián"): un mundo normal (~40 rocas y ~10 jefes chocados a 8–12 m/s,
// 1–2 sobrecalentones) gasta ~35–45 %, así que se llega al guardián con más de la mitad. Los choques lentos no cuentan.
const HULL_IMPACT_MIN = 5;          // m/s: los choques más lentos no dañan el casco
const HULL_IMPACT = 0.0012;         // choque: HULL_IMPACT × (m/s − MIN) → a 10 m/s 0,6 %, a 15 m/s 1,2 %, a 25 m/s 2,4 %
const HULL_IMPACT_EXP = 1;
const HULL_IMPACT_CAP = 0.03;       // ningún choque quita más de 3 % (antes del ×1,5 de jefes)
const HULL_RED_MUL = 1.5;
const HULL_OVERHEAT_HIT = 0.04;     // al sobrecalentarse (estallido)
const HULL_OVERHEAT = 0.01;         // /s sobrecalentado contra la roca
const HULL_GRIND_HOT = 0.005;       // /s moliendo jefe en fase roja por encima de la zona segura (× calor × palanca)
// Gema de reparación (11 dic, Pat: "un poco de suerte", la reparación de verdad es en el taller):
// a veces sale al romper una roca (solo con el casco dañado), salta, flota un momento y vuela a la barra del casco.
const REPAIR_GEM_CHANCE = 0.03;     // roca normal
const REPAIR_GEM_BOSS = 0.12;       // jefe rocoso
const REPAIR_GEM_HEAL = [0.05, 0.1];   // repara entre 5 y 10 % (no depende del Blindaje)
const HULL_WEAK_AT = 0.4;           // por debajo: pierde potencia (hasta HULL_WEAK_LOSS cerca de 0)
const HULL_WEAK_LOSS = 0.3;
const HULL_BAR = gaugeBar(0);
const DRILL_DROP = { x: W / 2 - 130, y: TIP_Y - 330, w: 260, h: 360 };       // soltar una gema aquí (o en la columna de la broca) repara la broca
/** Cuánto repara una gema arrastrada a la broca: Cuarzo 20 % … Diamante 100 %. */
const bitRepair = (t: number) => 0.2 + 0.8 * t / (GEM_TYPES.length - 1);
// gema de reparación de broca (naranja, con una broca): cae al tablero como la del casco; al tocarla repara la broca
const BIT_GEM_CHANCE = 0.09;        // roca normal, broca dañada
const BIT_GEM_BOSS = 0.3;           // jefe rocoso
const BIT_GEM_LOW = 0.45;           // broca bajo el 35 %
const BIT_GEM_HEAL = [0.25, 0.4];   // repara entre 25 y 40 %
const BIT_GEM_COLOR = 0xffc83a;   // dorado, como el arte de Pat
// sobrecalentado con la palanca arriba: la gema del núcleo se funde en segundos, sea cual sea su poder.
// Pat (14 dic): las primeras gemas se fundían casi al instante (Cuarzo 1 s) y no daba tiempo a reaccionar.
// Ahora Cuarzo 5 s … Diamante 2,5 s desde carga llena (un sobrecalentón de OVERHEAT_MS ya no se come una gema baja entera).
// Bajar la palanca a la zona segura (≤ SAFE_THROTTLE) detiene el fundido; si no la toca, la palanca automática la baja.
const overheatCoreSec = (t: number) => 5 - 2.5 * t / (GEM_TYPES.length - 1);
const BOSS_DROP_STEP = 0.15;        // el jefe suelta una gema cada 15 % de vida perdida
const FINAL_DROP_S = 4.5;           // el guardián, además, suelta una gema cada tantos s de ataque (taladrándolo; menos con la palanca baja, nada sobrecalentado)…
const FINAL_DROP_TAP = 0.35;        // …cada toque adelanta tantos s…
const FINAL_DROP_FREE = 3;          // …y solo si quedan al menos tantos casilleros libres (para no llenar el tablero)
const MERGE_STRIKE = 0.07;          // daño de una fusión a la roca (fracción de vida) + 0.02 por nivel
const rockDps = (throttle: number, coreType: number, boost: number) => throttle * corePower(coreType) * boost * upg.power() * upg.bitPower() * eraPower();   // tienda: "Potencia" y broca   // moler: según la gema
const ROCK_ROWS = 4;                // filas que ocupa (no salen gemas ahí)

// ---------- Jefe final y mundos ----------
const FINAL_BOSS_TEX = "finalBoss";  // clave de textura: cargar arte con esta clave en Preload para reemplazar el placeholder
const FINAL_BOSS_W = 460;           // ancho en pantalla (más ancho que el canal); el alto sigue la proporción del arte
const FINAL_MIN_AHEAD = 150;        // al completar el tablero, el guardián aparece entre estos m por delante…
const FINAL_MAX_AHEAD = 500;        // …y como máximo estos
const FINAL_CLEAR = 14;             // m sin rocas normales antes del jefe final
// tras el guardián: túnel misterioso (sin gemas, bichos ni rocas) antes de caer al mundo siguiente
// Vistazo del mundo 2 (Pat, 22 dic): GLIMPSE_BEFORE m antes del guardián del mundo 1 el túnel cruza una caverna abierta
// al mundo siguiente, con su guardián y sus dos enemigos en la penumbra. Antes, grietas encendidas en las paredes.
const GLIMPSE_BEFORE = 46;
const GLIMPSE_PX = 4;               // tamaño del píxel de la caverna
const GLIMPSE_ROWS = 18;            // alto en m
const GLIMPSE_CRACKS = [24, 16, 9]; // m antes de la caverna
const GLIMPSE_DEPTH = 5.51;         // sobre la oscuridad (5,5: se ve encendida) y bajo las gemas (5,6)
const MYSTERY_M = 45;               // m de túnel misterioso
const MYSTERY_MS = 7500;            // ms que tarda en recorrerlo (sale rápido, crucero y frena al final)
const FINAL_COINS_SHOWN = 60;       // piezas como mucho al morir el guardián (si son más monedas, salen montones)
const FINAL_COINS_TO_CAM = 0.3;      // fracción que salta "hacia la cámara"
const FINAL_HP_MUL = 6;             // × vida de un jefe rojo en ese metro
// GUARDIÁN BLINDADO: molienda, choques, fusiones y modificadores le hacen solo FINAL_ARMOR del daño normal.
// Su punto débil es el mega láser (LASER_FINAL): cada disparo lo quema un buen rato.
const FINAL_ARMOR = 0.3;
const WORLD_HP_GROWTH = 1.6;        // × vida de las rocas por cada mundo
const WORLD_PRICE_GROWTH = 1.6;     // × precio de los candados por cada mundo (igual que las monedas; con ×2 los candados terminaban costando más que todo un mundo)
// Candados más caros en los mundos altos (Pat, 22 dic: "llego con harta plata y desbloqueo todos de una sola").
// 1) Siguen la curva de dificultad: dentro de cada planeta cada mundo los encarece LOCK_CURVE más (1.º ×1, 2.º ×1,1,
//    3.º ×1,2, 4.º ×1,3, Corazón ×1,4). El mundo 1 queda igual.
// 2) Responden al ahorro: desde el mundo 2, lo que el jugador trae al empezar por encima de LOCK_SAVINGS_FREE × lo que
//    cuestan los candados se suma en parte (LOCK_SAVINGS) al precio, repartido entre los candados. Así puede abrir de una
//    los más baratos, pero no todos: el guardián sigue saliendo después de excavar un rato.
const LOCK_CURVE = 0.1;
const LOCK_SAVINGS = 0.85;
const LOCK_SAVINGS_FREE = 0.5;
const LOCK_SUM = LOCK_PRICE.reduce((a, b) => a + b, 0);
const WORLD_KEEP_SLOTS = 7;         // gemas del tablero que pasan al mundo siguiente (las mejores)
interface Glimpse {
	root: Phaser.GameObjects.Container; light: Phaser.GameObjects.Image; flash: Phaser.GameObjects.Rectangle;
	glows: Phaser.GameObjects.Image[]; beasts: Phaser.GameObjects.Image[];
	embers: Phaser.GameObjects.Particles.ParticleEmitter; open: boolean;
}
interface WorldTheme {
	name: string; sky: number;
	bands: [number, number, number][];   // [base, dark, light] por capa
	names?: string[];                    // nombres de las capas (minimapa); si falta, los de siempre
	top?: [number, number, number];      // superficie: [borde de arriba, medio, borde de abajo] (por defecto, pasto)
	sprinkles?: boolean;                 // chispitas de colores en la superficie (pastel)
	space?: boolean;                     // era Estelar: las capas son regiones del espacio (estrellas en la roca)
	warp?: boolean;                      // viaje a la velocidad de la luz: estrellas estiradas en líneas (Warp.ts)
}
const WORLDS: WorldTheme[] = [
	{ name: "Tierra Firme", sky: 0x8fd3ff, bands: [[0x6b4a2b, 0x4a321c, 0x8a6440], [0xa5542a, 0x7c3b1c, 0xc46e3a], [0x3a343c, 0x262229, 0x544c58], [0x1f2438, 0x141828, 0x2f3858]] },
	{ name: "Valle de Ceniza", sky: 0xffb38a, bands: [[0x5a4a46, 0x3d312e, 0x7a6660], [0x8a3a2a, 0x5e2519, 0xb0503a], [0x2e2a2a, 0x1c1919, 0x4a4242], [0x3a1414, 0x260b0b, 0x5a2020]] },
	{ name: "Cuevas de Cristal", sky: 0xb8f0e6, bands: [[0x3f6a6a, 0x2a4a4a, 0x5a8c8c], [0x4a5aa0, 0x323e72, 0x6a7ac4], [0x3a2e5a, 0x261e3e, 0x54447e], [0x141f2e, 0x0b131e, 0x24364e]] },
	{ name: "Reino Musgoso", sky: 0xc9e88a, bands: [[0x3e5a2a, 0x2a3e1c, 0x5a7c3e], [0x5a6a2a, 0x3e4a1c, 0x7a8c3e], [0x2e3a2e, 0x1c261c, 0x445444], [0x10241c, 0x081810, 0x1e3a2e]] },
];
// Eras dulces (ver Eras.ts): sus 4 mundos tienen paletas propias
const MALLOW_WORLDS: WorldTheme[] = [
	{ name: "Nubes de Malvavisco", sky: 0xffd6ec, top: [0xffffff, 0xffd6e8, 0xe8a0c0], names: ["Malvavisco", "Nube", "Frambuesa", "Regaliz"],
		bands: [[0xf4c6d8, 0xd99ab4, 0xffe6f0], [0xe8d8f4, 0xbfa6d8, 0xf6eeff], [0xb07aa8, 0x845280, 0xcc98c4], [0x5a3460, 0x3e2244, 0x784a80]] },
	{ name: "Bosque de Algodón", sky: 0xd8f0ff, top: [0xffffff, 0xe4f6ff, 0x9fcfe6], names: ["Algodón", "Malvavisco", "Mora", "Regaliz"],
		bands: [[0xbfe4f4, 0x8fc0d8, 0xe4f6ff], [0xf6c8dc, 0xd49ab6, 0xffe4ee], [0x8a9ad8, 0x6070b0, 0xa8b6ee], [0x3a3a72, 0x26264e, 0x52528c]] },
	{ name: "Valle Chicle", sky: 0xffe9b8, top: [0xffffff, 0xffd0e4, 0xf08cb4], names: ["Chicle", "Caramelo", "Frutos rojos", "Regaliz"],
		bands: [[0xff9ec4, 0xd8709a, 0xffc4dc], [0xf6d68a, 0xd4b060, 0xfff0b4], [0xc06a9a, 0x904a72, 0xe08cbc], [0x4a2a52, 0x301a38, 0x683c70]] },
	{ name: "Lago de Gomitas", sky: 0xe6d8ff, top: [0xffffff, 0xf0dcff, 0xc49ad8], names: ["Nube", "Gomita", "Uva", "Regaliz"],
		bands: [[0xe8c4f0, 0xc098cc, 0xf8e4ff], [0xffb0c8, 0xd88098, 0xffd0de], [0x9a6ab8, 0x704a8c, 0xb88cd4], [0x2e2450, 0x1e1836, 0x46386e]] },
];
const CAKE_WORLDS: WorldTheme[] = [
	{ name: "Pastel de Chocolate", sky: 0xffe4c4, top: [0xffffff, 0xfff4e4, 0xd8bc98], sprinkles: true, names: ["Crema", "Bizcocho", "Chocolate", "Cacao"],
		bands: [[0xf4e2c4, 0xd4bc94, 0xfff4e0], [0xd89a5a, 0xb07838, 0xf0b878], [0x6a3a1e, 0x4a2612, 0x8a5230], [0x3a1e10, 0x26120a, 0x56301c]] },
	{ name: "Torta de Frutilla", sky: 0xffd0dc, top: [0xffffff, 0xffe8ee, 0xe8a8b8], sprinkles: true, names: ["Merengue", "Frutilla", "Bizcocho", "Mermelada"],
		bands: [[0xfff0f4, 0xf0c8d4, 0xffffff], [0xf0a0b4, 0xc87088, 0xffc0d0], [0xe8c890, 0xc0a068, 0xfce0b0], [0xa02a40, 0x741c2c, 0xc04058]] },
	{ name: "Selva Negra", sky: 0xd4c4b4, top: [0xffffff, 0xfaf4ea, 0xc8b8a0], sprinkles: true, names: ["Crema", "Chocolate", "Cereza", "Cacao"],
		bands: [[0xfaf4ea, 0xe0d4c0, 0xffffff], [0x5a2e18, 0x3e1e0e, 0x784228], [0xb02030, 0x801420, 0xd03848], [0x2a140a, 0x1a0c06, 0x42241a]] },
	{ name: "Torta Arcoíris", sky: 0xc8f0ff, top: [0xffffff, 0xfff8e4, 0xe0c890], sprinkles: true, names: ["Vainilla", "Rosa", "Celeste", "Lila"],
		bands: [[0xfff4d0, 0xe8d4a0, 0xffffff], [0xffb0d0, 0xe080a8, 0xffd4e6], [0xa8e0f8, 0x78b8d8, 0xd0f0ff], [0xb8a0f0, 0x8a70c8, 0xd8c8ff]] },
];
// Era Estelar (pedido de Pat, 18 dic): el taladro atraviesa regiones del espacio; el último mundo es un
// viaje a la velocidad de la luz. Los enemigos siguen siendo los de los 4 paisajes de piedra (themeIdx).
const STAR_WORLDS: WorldTheme[] = [
	{ name: "Órbita Lunar", sky: 0x070a1c, top: [0xe8ecf4, 0xb4bac8, 0x6e7488], space: true, names: ["Polvo lunar", "Órbita", "Nebulosa", "Vacío"],
		bands: [[0x6e7486, 0x4e5466, 0x9aa0b2], [0x1a2a5a, 0x101c40, 0x3a5aa0], [0x3a1e6a, 0x26124a, 0x7a4ac0], [0x0c0e1e, 0x060812, 0x26305a]] },
	{ name: "Nebulosa Carmesí", sky: 0x12061a, top: [0xffe4f0, 0xd89ab8, 0x8a4a6a], space: true, names: ["Gas rosa", "Nebulosa", "Polvo estelar", "Vacío"],
		bands: [[0x8a3a6a, 0x622648, 0xc0609a], [0x6a1a3a, 0x4a1028, 0xb0305a], [0x5a3a1a, 0x3e2810, 0xc09040], [0x140a1a, 0x0a0510, 0x3a1a40]] },
	{ name: "Cinturón de Asteroides", sky: 0x080c14, top: [0xd8d0c4, 0xa89c8a, 0x6a5e50], space: true, names: ["Asteroides", "Hielo", "Hierro", "Vacío"],
		bands: [[0x5a5048, 0x3e3630, 0x7e7266], [0x2a5a7a, 0x1a3e58, 0x7ac8e8], [0x6a3420, 0x4a2214, 0x9a5a38], [0x0a0e18, 0x05080e, 0x22304a]] },
	{ name: "Velocidad de la Luz", sky: 0x04061a, top: [0xe0f4ff, 0x9ad8ff, 0x4a7ac0], space: true, warp: true, names: ["Hiperespacio", "Túnel de luz", "Púlsar", "Agujero negro"],
		bands: [[0x14205a, 0x0c143e, 0x3a5ad0], [0x1a3a7a, 0x0e2452, 0x5ad0ff], [0x3a1a6a, 0x24104a, 0xc06aff], [0x08060e, 0x030206, 0x2a1a40]] },
];
// Mundo 13 de cada vuelta: el Corazón del planeta (gran jefe final). Capas de magma hacia el centro.
const HEART_WORLD: WorldTheme = { name: "Corazón del planeta", sky: 0xff8a5a, names: ["Corteza", "Manto", "Magma", "Núcleo"],
	bands: [[0x5a3a30, 0x3e2620, 0x7a5448], [0x7a2a1a, 0x541a10, 0xa8402a], [0xa0401a, 0x702a10, 0xe06a2a], [0x3a0a0a, 0x240505, 0x7a1a12]] };
/** Paisaje de un mundo (Pat, 20 dic: los mundos son los planetas del taller, ver Eras.PLANETS):
 *  0–3 piedra, 4–7 naves, 8–11 caramelos, 12 Corazón del planeta, 13–16 pasteles. */
const worldTheme = (w: number) => {
	const k = worldSlot(w);
	return k === FINAL_SLOT ? HEART_WORLD : k < 4 ? WORLDS[k] : k < 8 ? STAR_WORLDS[k - 4] : k < 12 ? MALLOW_WORLDS[k - 8] : CAKE_WORLDS[k - 13];
};
const GRASS_TOP: [number, number, number] = [0x7fd35a, 0x5aa83f, 0x3c7a2c];
let surfaceTop = GRASS_TOP;          // colores de la superficie del mundo actual (applyWorldTheme)
let surfaceSprinkles = false;
let surfaceSpace = false;            // era Estelar: estrellas en las capas (applyWorldTheme)
/** Lo que pasa de un mundo al siguiente (scene.restart). */
interface WorldCarry { world: number; coins: number; unlocked: boolean[]; board: Token[]; core: Token | null; newEra?: boolean; motor?: number; finals?: number; }

// ---------- Engarces: cada ERA_WORLDS mundos las gemas se renuevan ----------
// Al llegar al mundo 5, 9, 13… la colección y el tablero vuelven a empezar (solo Cuarzo), pero todas las
// gemas vienen ENGARZADAS en un engarce que las protege: pegan más fuerte a las rocas (compensa la vida
// que ganaron las rocas en los mundos anteriores), duran más y el calor las gasta menos.
// Las eras (y cuántas hay) están en Eras.ts; SETTINGS sigue el mismo orden.
interface GemSetting { name: string; metal: [number, number, number, number]; glow: number; }   // metal: [oscuro, medio, claro, brillo]
const SETTINGS: GemSetting[] = [
	{ name: "", metal: [0, 0, 0, 0], glow: 0 },   // era 0: gemas sueltas
	{ name: "Acero", metal: [0x2b313c, 0x6f7a8c, 0xb9c3d1, 0xffffff], glow: 0xdfe8f5 },
	{ name: "Oro", metal: [0x5a3a0a, 0xb07c18, 0xf2c94c, 0xfff3b0], glow: 0xffe066 },
	{ name: "Obsidiana", metal: [0x1a1226, 0x40345c, 0x7a68a6, 0xe2d4ff], glow: 0xd08cff },
	{ name: "Estelar", metal: [0x0b2236, 0x1f6f99, 0x6fd6ff, 0xffffff], glow: 0x9ff3ff },
	{ name: "Marshmallow", metal: [0xc27aa0, 0xf6b8d4, 0xfff0f6, 0xffffff], glow: 0xffc4e1 },   // aro trenzado rosa y blanco, malvaviscos
	{ name: "Cake", metal: [0x4a2410, 0x8a4e26, 0xf6e3c0, 0xffffff], glow: 0xff3a5a },        // chocolate, crema que chorrea, cereza y chispitas
];
const settingOf = (era: number) => Math.min(era, SETTINGS.length - 1);   // después de Cake se queda en Cake, pero la fuerza sigue subiendo
let gemEra = 0;                     // planetas recorridos hasta este mundo (fuerza de las gemas; la fija create)
let gemSet = 0;                     // engarce de las gemas: el de la era (vuelta) del mundo
const ERA_POWER = Math.pow(WORLD_HP_GROWTH, ERA_LEVEL);   // cada planeta suma ERA_LEVEL niveles de vida; las gemas (que vuelven a empezar) pegan ×1,6^4 (≈ ×6,6)
const ERA_FUEL = 1.15;              // × duración de cada gema por era (antes del tope de FUEL_CAP)
const ERA_HEAT_GUARD = 0.5;         // × gasto extra por calor por era (el engarce protege la piedra)
const eraPower = () => Math.pow(ERA_POWER, gemEra);
const eraFuel = () => Math.pow(ERA_FUEL, gemSet);
const eraHeatGuard = () => Math.pow(ERA_HEAT_GUARD, gemSet);

// ---------- Trituradora: arrastra una gema aquí para destruirla ----------
// libera el casillero (para que el tablero no se atasque sin parejas) y devuelve unas monedas
const CRUSH_BOX = { x: WL ? 618 : 478, y: 838 + DY, w: 62, h: 62 };
const crushCoins = (t: Token) => Math.max(1, Math.round((t.color + 1) * (0.3 + 0.7 * t.charge)));
const CRUSH_HINT_AFTER = 2500;      // ms con el tablero lleno y sin parejas antes de enseñar la trituradora
const CRUSH_HINT_EVERY = 6000;      // ms entre pistas mientras siga atascado

// ---------- Mega láser (destino de las gemas finales) ----------
const FINAL_GEM = GEM_TYPES.length - 1;   // Diamante: no se fusiona más
const LASER_BOX = { x: CORE_BOX.x + (CORE_BOX.w - 97) / 2, y: CORE_BOX.y - (WL ? 105 : 115), w: 97, h: 97 };   // casillero sobre el núcleo
const LASER_COLOR = 0xff4fd8;
const LASER_FILL_S = 90;            // s para cargarse solo de 0 a 100 %
const laserGemCharge = () => Math.min(0.65, 0.35 + 0.05 * gemSet);   // carga por Diamante (más en eras altas)
const BOSS_GEM_CHANCE = 0.12;       // el 1.er jefe de roca siempre suelta un Diamante (llena el láser); los demás, con esta probabilidad
const LASER_DIVE_M = 75;            // m que perfora de una vez (Pat, 15 dic: ×3; un jefe o el guardián en el camino lo frenan igual)
const LASER_BRAKE_MS = 700;         // al disparar, primero frena solo (la palanca baja)…
const LASER_COUNT = 3, LASER_COUNT_MS = 650;   // …cuenta regresiva 3-2-1…
const LASER_WINDUP_MS = 420;        // …dispara (el rayo se ve antes de que el taladro caiga por el hueco)
const LASER_ACCEL = 6000, LASER_MAX_V = 2000;   // px/s² y px/s de la caída
const LASER_BOSS = 0.35, LASER_FINAL = 0.34;     // vida mínima que quita a un jefe rojo / al guardián (× mejora Láser)
// Pat, 18 dic: el láser revienta de un disparo a los jefes rocosos del mundo 1; en los mundos siguientes el jefe
// tiene más vida (× WORLD_HP_GROWTH por mundo) y hacen falta mejoras de Láser para seguir tumbándolos de un tiro.
const LASER_FINAL_FILL = 3;         // apoyado en el guardián, el láser se carga ×3 más rápido (30 s)
const LASER_BURN_MS = 1500;         // el rayo se queda quemando al guardián este tiempo…
const LASER_BURN_TICKS = 10;        // …en tantos golpes
const LASER_COOL = 0.35;            // además enfría el taladro al pegarle a un jefe

// ---------- Bichos ----------
const BUG_FROM = 10;                // m
const BUG_CHANCE = 0.035;           // por fila
const BUG_MAX_HP = 4;
const BUG_HP_RAMP = 2;               // escarabajos seguidos con la misma vida antes de subir un toque
/** Toques para aplastar el escarabajo n.º `n` (desde 0) de este mundo: 1, 1, 2, 2, 3, 3, 4, 4… (máx. 4). Se reinicia en cada mundo. */
const bugHp = (n: number) => Math.min(BUG_MAX_HP, 1 + Math.floor(n / BUG_HP_RAMP));
const BUG_COINS = 2;
// Escarabajo brasa (enemigo rocoso del mundo 2): molerlo en fase roja calienta más; cada toque suelta una moneda.
const EMBER_HEAT_MUL = 1.6;
// Erizo de cristal (enemigo rocoso del mundo 3): al romperse se parte en 2 erizos chiquitos (rocas comunes) más abajo.
const URCHIN_SPLIT_ROWS = [4, 9];     // filas por debajo del erizo donde quedan los pedazos
const URCHIN_MINI_W = 110;            // ancho en pantalla de cada pedazo
// Corazón del planeta (mundo 13, gran jefe final): 3 fases por vida (piedra → naves → caramelo). Al final solo el láser
// lo termina: los demás golpes no lo bajan de HEART_LASER_ONLY.
const HEART_PHASE_AT = [0.66, 0.33];
const HEART_LASER_ONLY = 0.04;
// Gólem (jefe de roca): en fase roja calienta el doble; tocar sus grietas (puntos débiles celestes) enfría más.
const GOLEM_HEAT = 2, GOLEM_COOL = 2.5;
// Volcán (guardián): apoyado en él, escupe lava que tapa casillas vacías del tablero. Cada fusión apaga una,
// el mega láser las apaga todas, y si nadie la apaga se enfría sola. (En vez de los drones del guardián de siempre.)
const LAVA_EVERY: [number, number] = [5.5, 8.5];   // s entre escupitajos
const LAVA_FIRST = 2.5;             // s hasta el primero
const LAVA_MAX = 3;                 // casillas con lava a la vez
const LAVA_LIFE = 22000;            // ms hasta que se enfría sola
// La misma mecánica con otra cara: raíces del árbol guardián (mundo 4, la fusión las corta) y chocolate del monstruo
// del charco (mundo 13, además se limpia tocándolo). Textura por tag del guardián:
const SPLAT_TEX: Record<string, string> = { volcano: "lavaSlab", roots: "rootSlab", choco: "chocoSlab" };
// ---------- Trucos de los enemigos (Pat, 22 dic: "mientras no sean cambios bruscos") ----------
// Condimentos sobre la pelea de siempre: en promedio no cambian cuánto dura; quien no los entiende gana igual.
const SHELL_HIDE_S = 2.5, SHELL_OPEN_S = 3.5;   // caracol y tortuga: escondidos casi no reciben daño, asomados un poco más
const SHELL_HIDDEN = 0.3, SHELL_OPEN = 1.5;
const EYE_CLOSED_S = 3.5, EYE_OPEN_S = 2.2;     // monstruo ojo: con el ojo abierto recibe mucho más
const EYE_CLOSED = 0.75, EYE_OPEN = 1.5;
const BOMB_FUSE_S = 5;                          // cereza bomba: si nadie fusiona antes, revienta contra el casco
const BOMB_SELF = 0.22, BOMB_HULL = 0.02;       // fusionando con la mecha prendida le explota a ella (vida) / al casco
const PUNCH_EVERY: [number, number] = [6, 9];  // frutilla robot: carga un puñetazo
const PUNCH_WINDUP = 1.5, PUNCH_HULL = 0.015;
const PUNCH_DODGE = 0.35;                       // palanca a esto o menos cuando pega: el puño falla
const CLAMP_EVERY: [number, number] = [7, 10];  // nave tenaza: agarra la broca (le hace CLAMP_ARMOR) hasta forzar
const CLAMP_MAX_S = 5, CLAMP_ARMOR = 0.6, CLAMP_FREE = 1.1;   // suelta, un poco más: en promedio, lo mismo
const GRAB_EVERY: [number, number] = [6, 9];   // esfera de tentáculos: atrapa una gema (máx. GRAB_MAX); tocar la suelta
const GRAB_MAX = 2, GRAB_LIFE = 14000;
const COOKIE_SOFT_AT = 0.5, COOKIE_HARD = 0.9, COOKIE_SOFT = 1.25;   // galleta: a media vida se le cae la costra
const WORM_BITE = 0.02;                         // gusano de gomitas: cada fusión le arranca un pedazo (antes del blindaje)
const TIER_AT = [0.66, 0.33];
const TRICK_HINTS = 3;                          // veces que la manito enseña cómo vencer cada truco (por partida)
// Gema incrustada (Pat, 22 dic): contra un guardián, sin pares en el tablero, le aparece una gema brillando en el cuerpo
// (siempre pareja de una que ya tenés). Forzando la palanca salta al tablero; si nadie fuerza, cae sola al rato.
// Con el tablero lleno no hay dónde ponerla: al salir se une directo con su pareja (embedFuse).
const EMBED_WAIT_S = 3, EMBED_PULL_S = 0.5, EMBED_AUTO_S = 9, EMBED_HINTS = 3;
// Forzar arranca gemas (Pat, 22 dic: "que salgan gemas cuando subo la palanca"): contra un jefe rojo o un guardián,
// cada FORCE_GEM_S de palanca forzada salta una gema del punto de contacto al tablero (pareja de la más baja que tenés),
// hasta FORCE_GEM_MAX por pelea (jefe rojo / guardián). El sobrecalentamiento ya limita cuánto se puede forzar.
const FORCE_GEM_S = 1.4;
const FORCE_GEM_MAX = [2, 5];                   // torta arcoíris: se cae un piso y suelta 2 gemas
// ---------- Mundo 3 "Cuevas de Cristal": reina de cristal (guardián, arte de Pat) ----------
// La protege un escudo de facetas de cristal: mientras quede alguna, todo (salvo el láser) le hace QUEEN_SHIELD_ARMOR
// de lo normal. Cada fusión rompe una faceta (en vez de los drones). Sin escudo, el mega láser le pega doble.
// El escudo vuelve a crecer al rato.
const QUEEN_FACETS = 6;
const QUEEN_SHIELD_ARMOR = 0.4;
const QUEEN_LASER_BARE = 2;
const QUEEN_REGROW_MS = 16000;
// Cangrejo de cuarzo (jefe de roca del mundo 3, arte de Pat): con las pinzas enteras la broca rebota y casi no le hace nada
// (CRAB_ARMOR según cuántas pinzas le quedan). Cada pinza se rompe con UN toque sobre su punta brillante.
const CRAB_ARMOR = [1, 0.45, 0.12];   // índice = pinzas enteras
const CRAB_BOUNCE_MS = 700;           // cada cuánto rebota la broca mientras la pinza la frena
const CRAB_HINT_MS = 4000;
// Osito de malvavisco (jefe de roca de Nubes de Malvavisco, arte de Pat): blandito. La broca se hunde y casi no le hace
// nada (molienda y choque × BEAR_DRILL); los toques valen BEAR_TAP veces más. Rebota blandito cada BEAR_BOING_MS.
const BEAR_DRILL = 0.15;
const BEAR_TAP = 2;
const BEAR_BOING_MS = 650;
// rescate: sin combustible (ni gema en el núcleo ni gemas con carga en el tablero) llega un bicho al tablero;
// al aplastarlo, si sigues sin gemas, suelta gemas de bajo nivel para volver a arrancar
const RESCUE_DELAY = 2500;          // ms sin combustible antes de que caiga una gema básica (Cuarzo)
const NO_FUEL_MPS = 1.2;            // sin gema en el núcleo el taladro sigue avanzando despacio (m/s); solo lo paran rocas y jefes
const FREE_GEM_CHARGE = 1;          // carga de la gema básica que cae sola sin combustible
const RESCUE_BUG_HP = 3;            // toques del bicho de rescate
const RESCUE_GEMS = 2;              // gemas que suelta
const RESCUE_CHARGE = 0.5;          // carga de cada una (50 %)
// reserva baja: el núcleo está por agotarse y quedan pocas gemas con carga en el tablero → llegan más bichos
const LOW_FUEL_CORE = 0.2;          // carga del núcleo por debajo de la cual se considera "a punto de acabarse"
const LOW_FUEL_BOARD_GEMS = 2;      // "pocas gemas": como mucho estas gemas con carga en el tablero
const LOW_FUEL_BUG_EVERY = 3000;    // ms entre bichos en reserva baja
const LOW_FUEL_MAX_BUGS = 2;        // bichos a la vez en el tablero en reserva baja

// modificadores: a veces salen al fusionar (más probable cuanto más poderosa la gema creada)
type ModKind = "rayo" | "bomba" | "broca" | "cambio";
const MOD_SLOTS_N = 3;
const SWAP_SLOT = 2;                 // el tercer casillero es solo del "cambio": nunca le quita lugar a los otros
const MOD_CHANCE = [0.05, 0.10, 0.16, 0.24, 0.33, 0.45, 0.60];   // por rareza de la gema creada (Común..Divina)
const MOD_INFO: Record<ModKind, { name: string; color: number; tex: string }> = {
	rayo: { name: "Rayo", color: 0x7ff6ff, tex: "modRayo" },
	bomba: { name: "Bomba", color: 0xff9f43, tex: "modBomba" },
	broca: { name: "Broca diamante", color: 0x9dff6b, tex: "modBroca" },
	cambio: { name: "Cambio", color: 0xff7ae0, tex: "modCambio" },
};
// cambio (Pat, 22 dic): lanza rayos a unas gemas del tablero y las convierte en otras al azar; siempre deja al menos un par.
// Sale a veces al fusionar y llega solo cuando el tablero se queda lleno y sin pares.
const SWAP_BASE = 3;                 // gemas que cambia (+1 cada 2 niveles)
const SWAP_KEEP_TOP = 3;             // las gemas más altas del tablero no se tocan
const SWAP_GAP_MS = 130;             // entre rayo y rayo
const SWAP_FLIP_MS = 130;            // media vuelta de la gema al cambiar
const SWAP_RESCUE_MS = 1800;         // ms atascado antes de que llegue solo
const SWAP_RESCUE_EVERY = 20000;     // ms desde el último uso antes de regalar otro
/** Para validar la partida guardada (Progress.ts). */
export const PROGRESS_LIMITS: Limits = { gemTypes: GEM_TYPES.length, slots: SLOTS, modSlots: MOD_SLOTS_N, modKinds: Object.keys(MOD_INFO), tiers: MOD_CHANCE.length };
const RAYO_ROCK = 0.08;             // rayo: fracción de vida a la roca (+0.02 por nivel)
const BOMBA_ROCK = 0.22;            // bomba: fracción de vida a la roca (+0.04 por nivel; jefes x0.7)
const BROCA_MS = 5000;              // broca diamante: duración (+1 s por nivel)
const BROCA_MUL = 2.5;
const BOMBA_BUGS = 2;               // bomba: bichos que revienta (los más duros)
const MOD_SLOTS = MOD_SLOTS_N;       // casilleros de modificadores junto al núcleo
const MOD_BOX = { x: 243, y: 838 + DY, w: 62, h: 62, gap: 14 };
const MOD_SCALE = 0.9;              // x daño de molienda; además no se calienta con jefes
const MOD_CALL_EVERY = 1800;        // ms entre "llamados" de un modificador listo (salto + onda + chispas) para que se note que se toca
const MOD_HINT_FIRST = 7000;        // ms con un modificador útil sin usar antes de que la manito lo señale
const MOD_HINT_NEWBIE = 12000;      // manito cada tanto mientras no haya usado MOD_HINT_LEARNED modificadores
const MOD_HINT_EVERY = 28000;       // después, más espaciada
const MOD_HINT_LEARNED = 3;

// ---------- Velocímetro ----------
// velocímetro de barras, sobre la palanca: 3 barras (verde/amarilla/roja) que se llenan por tramos de velocidad
// botón "auto" (Pat, 15 dic) entre el velocímetro y la palanca: prende/apaga la palanca automática (prendido por defecto)
const AUTO_BTN = { x: SIDE_X, y: UI_Y - 64, w: SIDE_W, h: 40 };
const AUTO_KEY = "diggertron.autoPedal";   // clave nueva: el "auto" de antes venía prendido y este empieza apagado para todos
const SPEEDO = { x: SIDE_X, y: UI_Y - 172 - 50, w: SIDE_W, h: 152, max: 24 };   // max en m/s
// minimapa de profundidad, encima del velocímetro: capas que vienen y rocas (jefes más grandes)
const MINI_Y = WL ? 150 : 384 + DY;   // WL: en el costado hay lugar para un minimapa más alto
const MINI = { x: SIDE_X, y: MINI_Y, w: SIDE_W, h: SPEEDO.y - MINI_Y - 16, behind: 10, ahead: 50 };   // behind/ahead en m
// contador de monedas (arriba, centrado)
const COIN_Y = 58;
/**
 * Monedas en montones: hasta COIN_FLY_MAX salen de una en una; si son más (niveles avanzados)
 * se agrupan en montones de 5, 10, 25, 50, 100… para que nunca vuelen más de COIN_FLY_MAX piezas.
 * Devuelve el valor de cada pieza (suman n).
 */
const COIN_FLY_MAX = 12;
const PILE_STEPS = [1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];
const coinPieces = (n: number): number[] => {
	n = Math.max(0, Math.round(n));
	const unit = PILE_STEPS.find(s => n / s <= COIN_FLY_MAX) ?? Math.ceil(n / COIN_FLY_MAX);
	const out: number[] = [];
	for (let left = n; left > 0; left -= unit) out.push(Math.min(unit, left));
	return out;
};
/** Todas son monedas de frente: la que vale más de 1 lleva halo dorado y destello ("coinBig"). */
const pileKey = (v: number) => v <= 1 ? "coin" : "coinBig";
/** El tamaño dice cuánto vale (pedido de Pat): 1 → ×1, 5 → ×1,2, 10 → ×1,3, 50 → ×1,5, 100 → ×1,6, 1000+ → ×1,9. */
const coinScale = (v: number) => v <= 1 ? 1 : Math.min(1.9, 1 + 0.3 * Math.log10(v));
// Velocímetro de barritas (Pat, 18 dic): una barrita por nivel de gema (20), en escalera. Solo se encienden las de los
// niveles ya conseguidos en la partida (color de esa gema); las demás quedan apagadas. Palanca a fondo = todas las habilitadas.
const SPEED_N = GEM_TYPES.length - 1, SPEED_BW = 4, SPEED_GAP = 1, SPEED_HMIN = 22;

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

const BAND_NAMES = BANDS.map(b => b.name);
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
interface WorldGem { img: Phaser.GameObjects.Image; row: number; type: number; glow?: Phaser.GameObjects.Image; shell?: Phaser.GameObjects.Image; }   // type -1 = aún sin decidir; shell = cuerpo del bicho de gema que la lleva (Cannons.ts)
interface Rock {
	img: Phaser.GameObjects.Image; crack: Phaser.GameObjects.Image; bar: Phaser.GameObjects.Graphics;
	row: number; x: number; hp: number; maxHp: number; hitT: number;
	touched: boolean; dps: number; dpsText: Phaser.GameObjects.Container;   // avisos con íconos dibujados (♨▼ / ▼▼)
	red: boolean; green: boolean; scale: number; warned?: boolean; dropAt: number;
	final?: boolean; crackScale?: number;   // jefe final (guardián del mundo)
	tough?: number;   // jefe rojo: × vida por bossTough (no cambia las monedas que suelta)
	late?: number;    // blindaje de los mundos altos: todo el daño entra dividido por esto (ver LATE_FROM)
	plates?: number; plateImgs?: Phaser.GameObjects.Image[];   // roca blindada: placas al nacer (hp y maxHp se miden en placas) y las que quedan
	introCoins?: number;                    // roca del arranque (mundo 1): monedas fijas, más que una roca normal
}
interface BoardMod { kind: ModKind; tier: number; img: Phaser.GameObjects.Image; ring: Phaser.GameObjects.Arc; glow: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; ready: boolean; active: boolean; total: number; nextCall?: number; }
interface Decor { img: Phaser.GameObjects.Image; row: number; }
interface Token { color: number; charge: number; }   // color = índice en GEM_TYPES; charge 0..1
interface TileIds { grass: number; solid: number[][]; trans: number[]; tunC: number[]; tunL: number[][]; tunR: number[][]; }

export default class DigTest extends Phaser.Scene {

	// terreno
	private chunks: Chunk[] = [];
	private ids!: TileIds;
	private depthPx = 0;
	private dugRows = 0;
	// base de lanzamiento (arte "launchBase"): fondo en la superficie, el taladro sale por el agujero del piso
	private launchBase?: Phaser.GameObjects.Image;
	private launchSides: Phaser.GameObjects.Image[] = [];   // pantallas anchas: capas de roca a los lados de la base (Pat)
	private launchBaseFront?: Phaser.GameObjects.Image;   // borde delantero del agujero: va encima del taladro
	// brazos de la base (arte/brazosAimadosBase.psd): suben y bajan por los andamios, pegados a la base
	private launchArms: { img: Phaser.GameObjects.Image; bob: { y: number } }[] = [];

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
	private speedWellG!: Phaser.GameObjects.Graphics;
	private speedWellsFor = -2;
	private speedBarFlashAt = -9999;
	private speedBarFlashI = -1;
	private throttle = 0;               // 0..1
	private autoUpTo = 1;               // hasta dónde sube sola la palanca (1 = a fondo; AUTO_TARGET = tras gema nueva)
	private gemTopSeen = -1;            // gema más alta vista en la partida: marca la velocidad máxima (Pat, 18 dic)
	private gearDropAt = 0;             // cuándo una gema nueva bajó la palanca (para subirla sola si nadie la toca)
	private lastThrottle = 1;
	private leverDrag = false;
	private brakeFxAt = 0;
	private leverSpring = false;
	private leverFrom = -1; private leverMoved = false; private forceHeld = 0; private leverDragFrom = 0;   // gesto en curso (eventos)
	private forceK = 0;                 // 0..1: cuánto la está forzando ahora
	private forceHintAt = 0; private forceHints = 0;
	private pedalV = 0;                 // palanca suavizada (0..1): lo que de verdad empuja
	private motorLv = 0;                // motor: sube con cada fusión (escala parecida al nivel de gema)
	private motorShown = 0;             // …el que se ve en las espirales de la broca (llega con las chispas)
	private bitPower!: BitPower;        // espirales encendidas y golpe de energía de cada fusión
	private autoMerging = false;        // la fusión que se está aplicando la hizo el juego
	private hardSince = 0; private hardGiftT = 0; private hardHandAt = 0;
	private leverLive = false;          // la palanca ya la mueven las fusiones (tras el despegue)
	private mergeLv = LEVER_FLOOR;      // nivel al que la dejan las fusiones
	private mergeHoldUntil = 0;
	private leverPos = 0;               // posición continua del mango cuando se mueve sola
	private forcing = false;            // el jugador la está forzando por encima de mergeLv
	private userCap = 1;                // el jugador la bajó (o apagó) a mano: no pasa de aquí hasta que la suba
	private leverTouchAt = 0;           // último movimiento de la palanca hecho por el jugador
	private autoLv = -1;                // bajando sola: posición continua (−1 = quieta)
	private autoRock: Rock | null = null;      // jefe por el que ya bajó sola
	private autoIgnoreRock: Rock | null = null; // jefe para el que el jugador la volvió a subir
	private autoArrow?: Phaser.GameObjects.Image;
	private autoGlow?: Phaser.GameObjects.Rectangle;
	private autoUp = false;
	private autoOn = true;              // botón "auto": palanca automática prendida
	private autoBtnG!: Phaser.GameObjects.Graphics;
	private autoBtnText!: Phaser.GameObjects.Text;
	private greenSlamRock: Rock | null = null;   // jefe verde que ya recibió el golpe a fondo
	private greenHandAt = 0;             // subiendo sola (broca diamante)
	private buffRaised = false;         // la broca diamante la subió y el jugador no la tocó desde entonces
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
	private chainN = 0;                 // eslabones de la cadena actual (1 = primera fusión)
	private chainLeft = 0;              // ms que quedan para encadenar la siguiente
	private chainSlot = -1;             // casillero de la última fusión de la cadena (ahí se ve el ×N)
	private chainFullDone = false;      // esta cadena ya dio la reparación completa
	private gemSlot: GemSlot | null = null;   // tragamonedas en pantalla
	private slotBusy = false;           // máquina o cascada en curso (el jugador sigue jugando: Pat, 21 dic)
	private slotAdUsed = false;         // ya giró otra vez con anuncio en esta máquina
	private slotShow: number[] = [];    // gemas que pasan por los rodillos
	private chainText?: Phaser.GameObjects.Text;
	private chainRing?: Phaser.GameObjects.Graphics;
	private drag: { from: number; img: Phaser.GameObjects.Image; px: number; py: number; x0: number; y0: number; t0: number } | null = null;
	private tapMergeHinted = false;   // la manito ya mostró que basta con tocar una gema
	private magnetTo = -1;   // arrastrando: gema igual cercana hacia la que "tira" el imán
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
	private coreGlass!: Phaser.GameObjects.Graphics;      // vidrio sobre la gema del núcleo (no se toca)
	private coreGlassShine!: Phaser.GameObjects.Graphics; // destello del vidrio (tink / al pasar una gema)
	private coreGlassHover = false;
	private slotSil: Phaser.GameObjects.Image[] = [];   // siluetas brillantes de las gemas iguales al arrastrar
	private coreRing!: Phaser.GameObjects.Container;     // anillo con el nivel del jugador (fusiones hechas)
	private coreRingG!: Phaser.GameObjects.Graphics;
	private coreRingText!: Phaser.GameObjects.Text;
	private coreRingN = 0;                               // fusiones que muestra (suben cuando llega la estela de cada una)
	private coreShade!: Phaser.GameObjects.Rectangle;   // arrastrando: el núcleo se ve cerrado (más oscuro)
	private trickleMs = 0;                               // estelas que anuncian la próxima gema del núcleo
	private streakSide = 1;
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
	private warp?: WarpField;   // estrellas estiradas (mundo "Velocidad de la Luz")
	private autoCoreWait = 0;
	private lastCoreType = 0;          // para detectar cambios de gema en el núcleo
	private hiddenSlots = new Set<number>();   // casilleros con una gema "en vuelo"

	// bichos
	private worldBugs: { img: Phaser.GameObjects.Image; row: number }[] = [];
	private boardLava: ({ img: Phaser.GameObjects.Image; until: number; tex: string } | null)[] = [];   // lava del volcán (o raíces, chocolate) en el tablero
	private boardGrab: (Phaser.GameObjects.Image | null)[] = [];   // tentáculos que atrapan una gema
	private grabUntil: number[] = [];
	private embed: { img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Arc; type: number; t: number; pull: number; ox: number } | null = null;
	private noPairT = 0;
	private embedHints = 0;
	private forceGem = { r: null as Rock | null, t: 0, n: 0 };
	/** Truco del enemigo de turno (ver "Trucos de los enemigos"). */
	private trick = { r: null as Rock | null, t: 0, next: 0, phase: 0, n: 0, fx: null as Phaser.GameObjects.Arc | null, aura: null as Phaser.GameObjects.Arc | null, tick: 0 };
	private trickHints: Record<string, number> = {};
	private lavaT = 0;
	private queen: { r: Rock; facets: (Phaser.GameObjects.Image | null)[]; regrowAt: number } | null = null;
	private heart: { r: Rock; phase: number } | null = null;
	private crab: { r: Rock; rings: Map<number, Phaser.GameObjects.Arc>; bounceAt: number; hintAt: number } | null = null;
	private boardRepairs: ({ img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image; ready: boolean; bit?: boolean } | null)[] = [];   // gemas de reparación en el tablero (casco o broca)
	private boardBugs: ({ img: Phaser.GameObjects.Image; hp: number; maxHp: number; ready: boolean; hpText: Phaser.GameObjects.Graphics;
	} | null)[] = [];
	private bugTipShown = false;
	private bugsThisWorld = 0;          // escarabajos que ya cayeron al tablero en este mundo (marca su vida)
	private rescueWait = 0;            // ms parado sin combustible (para el bicho de rescate)

	// modificadores
	private boardMods: (BoardMod | null)[] = [];
	private modTipShown = false;
	private modHintAt = 0;            // próxima vez que la manito puede señalar un modificador listo
	private modUses = 0;              // modificadores usados en esta partida (la manito se espacia al aprender)
	private drillBuffMs = 0;
	// ayuda contra rocas: mano que enseña a tocar y grietas de punto débil en los jefes
	private weak: { img: Phaser.GameObjects.Image; ring: Phaser.GameObjects.Graphics; r: Rock; ox: number; oy: number; born: number; life: number; scale: number } | null = null;
	private nextWeakAt = 0;
	private contactRock: Rock | null = null;
	private contactSince = 0;
	private lastTapAt = 0;
	private tapHintAt = 0;
	private tapsDone = 0;              // no se reinicia entre mundos: cuando ya aprendió, la mano sale menos
	private weakTipShown = false;
	// tutorial (manito): ver Tutorial.ts
	private tutStart = 0;             // this.time.now al crear la escena
	private tutHintAt = 0;            // cuándo termina la última manito
	private lockHintAt = 0;           // próxima vez que la manito puede señalar un candado comprable
	private pairKey = "";              // par fusionable actual ("a,b") y desde cuándo está disponible sin fusionar
	private pairSince = 0;
	private tutPrefer = -1;
	// fusión de ejemplo (la hace el juego si el jugador no fusiona)
	private autoMerge: { a: number; b: number; objs: Phaser.GameObjects.GameObject[] } | null = null;
	private introDemo = false;         // 1.ª partida: cadena de fusiones de ejemplo antes del turno del jugador
	private introStep = 0;
	private introNextAt = 0;
	private speedBanner?: Phaser.GameObjects.Text;
	private autoPairSince = 0;         // desde cuándo hay algún par fusionable sin interrupción (0 = no hay)
	private autoPairSeen = 0;          // última vez que hubo un par
	private mhelpIdle = 0;             // ms con un par a la vista sin fusiones propias (cuadro "une para acelerar")
	private mhelpGate = 0;             // ms en la 1.ª fusión obligatoria
	private mhelpTaps = 0;             // toques en la 1.ª fusión obligatoria
	private mhelpDrops = 0;            // gemas soltadas sin fusionar habiendo un par
	private mhelpWait = 0;             // ms que faltan para poder mostrarlo otra vez
	private lastOwnMergeAt = 0;        // última fusión hecha por el jugador
	private lastAutoMergeAt = 0;
	private ownMerges = 0;             // fusiones propias en esta partida
	private tutLast = "";
	private firstLaunchAt = -1;       // cuándo despegó tras la 1.ª fusión (0 si ya venía aprendido)
	private demoAt = 0;
	private demoUrgentAt = 0;         // ni la urgente (calor) antes de este instante
	private demoDepthM = 0;           // ni otra tarjeta antes de esta profundidad (m)
	private lockHintsShown = 0;   // veces que la manito señaló un candado en esta partida (para decidir si hace falta la tarjeta)
	private demoSince = new Map<DemoId, number>();   // desde cuándo se cumple la condición de cada tarjeta
	private mergeGate = false;        // 1.ª partida: el taladro espera hasta la primera fusión (solo dos gemas iguales y la manito)
	private gateShade?: Phaser.GameObjects.Graphics;               // no mostrar otra tarjeta animada antes de este instante             // última manito del comienzo (fusión/palanca se turnan)            // fusión sin aprender: casillero de la última gema que movió (la manito parte de ahí)
	private boostPeak = 0;            // boostMs al empezar/recargar el turbo (para el anillo que se vacía)
	private boostAura!: Phaser.GameObjects.Ellipse;
	private boostRing!: Phaser.GameObjects.Graphics;
	private lastInputAt = 0;          // último toque del jugador
	private tutShown = new Set<string>();   // pasos que ya mostraron su manito en esta partida
	private tutObjs: Phaser.GameObjects.GameObject[] = [];
	private modG!: Phaser.GameObjects.Graphics;           // broca diamante activa

	// rocas y monedas
	private rocks: Rock[] = [];
	private decor: Decor[] = [];
	private tunnelWalls!: TunnelWalls;   // paredes del túnel en bisel (profundidad)
	private fgDecor!: ForegroundDecor;   // decoración lateral en primer plano (detrás del HUD)
	private lastRockRow = 0;
	private nextBossRow = RED_FROM;     // en create: firstBossRow()
	private bossFx!: RockBossFx;      // jefe rocoso (arte del bicho de roca) para los jefes rojos
	private noGemRows = new Set<number>();
	private coins = 0;
	private grinding = false;
	private heat = 0;                  // 0..1
	private overheatMs = 0;
	private overheatSince = 0;          // desde cuándo está sobrecalentado sin cortar
	private overheatCharge = 1;   // carga del núcleo al sobrecalentarse (para el rojo progresivo)
	// desgaste de la broca
	private bitHp = 1;                 // 0..1 (0 = rota)
	private bitShown = 1;              // lo que muestra la barra (baja/sube suave)
	private bitG!: Phaser.GameObjects.Graphics;        // aro de "suelta aquí" sobre la broca
	private gaugeG!: Phaser.GameObjects.Graphics;      // panel de indicadores: rellenos y avisos (lo fijo va en buildGauges)
	private gaugeIcons: Phaser.GameObjects.Image[] = [];
	private gaugeFlash = [0, 0, 0];                    // ms de destello blanco por columna (al recibir daño / repararse)
	private gaugeLast = [1, 1, 0];
	private bitHinted = false;                         // ya mostró la manito de arrastrar una gema a la broca
	private bitSmokeT = 0;
	private armorShine!: ArmorShine;   // brillitos arcoíris en la broca según el nivel de Blindaje
	private bitWarn!: Phaser.GameObjects.Container;   // rota: llave que late sobre la broca
	private bitAlarmAt = 0;
	private bitSlotG!: Phaser.GameObjects.Graphics;   // rota: casilleros con gema titilan
	private bitHandAt = 0;
	private bitSparkT = 0;
	private hullHp = 1;                 // 0..1, igual a save.hull() (0 = averiado: se lo lleva la grúa al taller)
	private hullShown = 1;
	private hullSkin: HullSkin | null = null;
	private hullSmokeT = 0;
	private hullSparkT = 0;
	private hullWarned = false;
	private towing = false;
	private finalsBagged = 0;          // gemas finales que ya subieron al taladro rumbo a la vitrina (al vencer al guardián)
	private coreEnergyG!: Phaser.GameObjects.Graphics;   // energía del núcleo (la gema se convierte en energía al entrar)
	private coreFillK = 1;          // 0→1 mientras la energía nueva llena el núcleo
	private coreHotK = 0;           // 0..1 qué tan al rojo está la energía (sobrecalentado)
	private coreShaking = false;   // la gema del núcleo tiembla por el calor
	private heatG!: Phaser.GameObjects.Graphics;
	private vignette!: Phaser.GameObjects.Image;
	private alertLevel = 0;            // 0..1 suavizado
	private leverZoneG!: Phaser.GameObjects.Graphics;
	private steamFx!: Phaser.GameObjects.Particles.ParticleEmitter;
	private hullSmokeFx!: Phaser.GameObjects.Particles.ParticleEmitter;   // humo negro del casco dañado
	private chunkFx!: Phaser.GameObjects.Particles.ParticleEmitter;
	private rockBitFx!: Phaser.GameObjects.Particles.ParticleEmitter;   // trozos con los colores de las rocas del mundo
	private sparkFx!: Phaser.GameObjects.Particles.ParticleEmitter;

	// candados del tablero
	private slotOpen: boolean[] = [];
	private lockImgs: Phaser.GameObjects.Image[] = [];
	private lockPlates: Phaser.GameObjects.Graphics[] = [];   // placa de metal de los casilleros cerrados
	private lockTexts: Phaser.GameObjects.Text[] = [];
	private lockCoins: Phaser.GameObjects.Image[] = [];
	private lockGlowG!: Phaser.GameObjects.Graphics;          // marco dorado que late y barrita de monedas de cada candado
	private lockSpot = -1;                                     // primer candado comprable, el que se destaca (-1 = ninguno)
	private lockSpotBox!: Phaser.GameObjects.Container;        // su placa dorada con rayos, encima del candado normal
	private lockSpotRays!: Phaser.GameObjects.Image;
	private lockSpotText!: Phaser.GameObjects.Text;
	private lockSpotAt = 0;                                    // cuándo empezó a destacarse (para la animación)
	private lockSpotSeen = false;                              // ya se avisó a Poki en esta partida
	private lockCanPrev: boolean[] = [];                       // para el destello cuando un candado pasa a ser comprable
	private freeLockMs = 0;                                    // tiempo excavando desde el último candado regalado
	private freeLockGoal = 0;
	private bossLock = -1;                                     // casillero del último candado, ya con la calavera del guardián (-1 = aún no)
	private bossLockAt = 0;                                    // cuándo se transformó (para la animación)
	private bossLockWait = false;                              // transformación programada
	private skullFlying = false;                               // la calavera va del candado al minimapa: la del minimapa espera a que llegue
	private lockBank = 0;                                      // monedas que traía al empezar el mundo (encarecen los candados; ver LOCK_SAVINGS)
	private lockBreaking = -1;                                 // casillero que se está rompiendo solo (regalo)

	// HUD / debug
	private coinIcon!: Phaser.GameObjects.Image;
	private coinText!: Phaser.GameObjects.Text;
	private coinShown = 0;        // valor animado del contador
	private miniG!: Phaser.GameObjects.Graphics;
	private miniRockG!: Phaser.GameObjects.Graphics;   // rocas y flecha, encima de los nombres de capa
	private miniDepth!: Phaser.GameObjects.Text;
	private miniLabels: Phaser.GameObjects.Text[] = [];
	private rockScanRow = -1;     // última fila ya procesada por spawnRowRock
	private rockForecast: { key: number; list: { row: number; red: boolean }[] } = { key: -2, list: [] };
	private handleIcon!: Phaser.GameObjects.Image;
	private speedNeedle!: Phaser.GameObjects.Graphics;
	private speedText!: Phaser.GameObjects.Text;
	private speedBolt!: Phaser.GameObjects.Image;   // rayo del turbo junto a los m/s (antes "⚡" de la fuente del sistema)
	private noFuelOn = false;
	private speedShown = 0;       // m/s suavizado
	private lastDepthPx = 0;
	private warn!: Phaser.GameObjects.Text;
	private msg!: Phaser.GameObjects.Text;
	private showDebug = false;
	private debugG!: Phaser.GameObjects.Graphics;

	// mundos y jefe final
	private world = 1;
	private glimpse?: Glimpse;         // vistazo del mundo siguiente (en pantalla)
	private glimpseDone = false;
	private buried!: Buried;           // pedazos del guardián gigante enterrado (Buried.ts)
	private finalRow = -1;             // fila del jefe final invocado (-1 = aún no)
	private exiting = false;           // atravesando el jefe / cayendo al mundo siguiente
	private dropY = 0;                 // desplazamiento vertical del taladro (caída entre mundos)
	private mystery = 0;               // 0..1: ambiente del túnel misterioso tras el guardián
	private mysteryFx?: Phaser.GameObjects.Particles.ParticleEmitter;
	private worldText!: Phaser.GameObjects.Text;
	private miniFinalLabel!: Phaser.GameObjects.Text;
	private miniSkull!: Phaser.GameObjects.Image;   // calavera del guardián en el minimapa

	// mega láser
	private laserOn = false;           // el casillero ya apareció en este mundo
	private laserComing = false;       // la gema final va volando a crear el casillero
	private giftFull = false;          // ese Diamante llena el láser entero (el del 1.er jefe)
	private giftSlot = -1;             // casillero del Diamante regalado por el 1.er jefe (no pasa al núcleo; llena el láser)
	private laserCharge = 0;           // 0..1
	private laserShown = 0;            // carga dibujada (sube suave)
	private laserDive: { phase: "brake" | "count" | "fire" | "fall"; t: number; count: number; prev: number; target: number; v: number; boss: Rock | null } | null = null;
	private laserBox!: Phaser.GameObjects.Container;
	private laserFillG!: Phaser.GameObjects.Graphics;
	private laserGlow!: Phaser.GameObjects.Arc;
	private laserIcon!: Phaser.GameObjects.Image;
	private laserIconScale = 1;
	private laserBadge!: Phaser.GameObjects.Container;     // insignia con el Diamante: con esa gema se recarga
	private laserBadgeGem!: Phaser.GameObjects.Image;
	private laserZone!: Phaser.GameObjects.Zone;
	private laserBeam: Phaser.GameObjects.Graphics | null = null;
	private laserHinted = false;
	private laserBurning = false;      // el rayo está quemando al guardián
	private cannons!: Cannons;         // el cañón que dispara solo y los bichos de gema (Cannons.ts)
	private drones!: BossDrones;       // bichitos que el guardián pega al casco
	private finalDropT = 0;            // s de ataque al guardián acumulados para su próxima gema
	private laserNagAt = 0;
	private laserHandAt = 0;          // próxima manito sobre el láser cargado sin usar (0 = no programada)

	// partida guardada (Progress.ts)
	private resumeFrom = -1;           // al retomar: filas por encima ya se excavaron (no se crean rocas/gemas ahí)
	private resumeRock: { row: number; hpFrac: number } | null = null;
	private lastSaveAt = 0;
	private giftAt = 0;                // próxima vez que se mira si hay regalos del cofre diario para entregar

	constructor() {
		super("DigTest");
	}

	create(data?: Partial<WorldCarry> & { resume?: DigSnapshot }) {
		// Poki: gameplayStart con el primer toque (no al cargar); gameplayStop al salir de la escena
		const startPlay = () => { if (!this.settingsOpen) poki.gameplayStart(); };   // el 1.er toque puede ser el engranaje (abre ajustes = pausa)
		this.input.once("pointerdown", startPlay);
		this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => poki.gameplayStop());
		const resume = data?.resume ?? null;
		const carry = !resume && data && data.world ? data as WorldCarry : null;
		this.world = resume ? resume.world : carry ? carry.world : 1;
		gemEra = planetOf(this.world);   // fuerza de las gemas de este mundo (sube con cada planeta)
		gemSet = settingOf(eraOf(this.world));   // engarce: el de la era
		GEM_TYPES[FINAL_GEM].color = finalGemColor(this.world);   // cada mundo tiene su color de gema final (vitrina)
		this.finalsBagged = 0;
		if (!resume) poki.measure("world", this.world, "start");   // Poki: empezó el mundo N (partida nueva o mundo siguiente)
		this.glimpse = undefined; this.glimpseDone = false;
		this.buried = new Buried(this, this.world, worldSlot(this.world), TIP_Y, () => { this.shakeCam(420, 0.005); sfx.play("bossSummon"); });
		this.finalRow = -1; this.exiting = false; this.dropY = 0; this.mystery = 0; this.mysteryFx = undefined;
		this.tweens.timeScale = 1;
		this.applyWorldTheme();
		this.chunks = []; this.emitters = []; this.worldGems = [];
		// arranque como el mockup: Cuarzo en el núcleo y algunas gemas en los casilleros abiertos
		this.tokens = Array(SLOTS + 1).fill(null);
		// 1.ª partida (aún no fusionó nunca): solo dos gemas iguales y el taladro espera a que las una
		this.mergeGate = !tut.done("merge") && !data?.resume && !(data && data.world);
		// …pero antes el juego muestra una cadena de fusiones de ejemplo (la compuerta se cierra al terminar)
		this.introDemo = this.mergeGate; this.introStep = 0; this.introNextAt = 0; this.speedBanner = undefined;
		if (this.introDemo) this.mergeGate = false;
		this.leverLive = !this.mergeGate && !this.introDemo; this.mergeLv = LEVER_FLOOR; this.mergeHoldUntil = 0; this.leverPos = 0; this.forcing = false; this.userCap = 1;
		const start: [number, number, number][] = this.introDemo ? [[0, 0, 1], [1, 0, 1], [5, 0, 1], [6, 0, 1], [10, 0, 1], [11, 0, 1]]
			: [[0, 0, 1], [1, 0, 0.5], [5, 0, 0.3]];   // [casillero, tipo, carga]
		for (const [i, color, charge] of start) this.tokens[i] = { color, charge };
		this.tokens[CORE] = { color: 0, charge: 1 };
		this.slotOpen = LOCK_PRICE.map(p => p === 0);
		this.lockImgs = []; this.lockTexts = []; this.lockCoins = []; this.lockPlates = [];
		this.lockSpot = -1; this.lockSpotSeen = false; this.lockCanPrev = Array(SLOTS).fill(false); this.bossLock = -1; this.bossLockAt = 0; this.bossLockWait = false; this.skullFlying = false; this.freeLockMs = 0; this.freeLockGoal = Phaser.Math.Between(FREE_LOCK_MIN, FREE_LOCK_MAX); this.lockBreaking = -1;   // la escena se reutiliza al reiniciar
		this.arriving = Array(SLOTS + 1).fill(0);
		this.slotDim = []; this.slotFill = []; this.slotText = []; this.slotMult = []; this.slotGlow = []; this.slotSil = [];
		this.depthPx = 0; this.lastDepthPx = 0; this.speedShown = 0; this.dugRows = 0; this.drilling = false;
		this.crackCount = 0; this.crackAt = -9999;
		this.throttle = 0; this.gemTopSeen = -1; this.gearDropAt = 0; this.autoUpTo = 1; this.lastThrottle = 1; this.leverDrag = false; this.leverHint = [];
		this.leverTouchAt = 0; this.autoLv = -1; this.autoRock = null; this.autoIgnoreRock = null; this.autoArrow = undefined; this.autoGlow = undefined; this.autoUp = false; this.buffRaised = false; this.greenSlamRock = null; this.greenHandAt = 0;
		this.drag = null; this.magnetTo = -1; this.gemsWithoutPair = 0; this.crushTaught = false; this.stuckMs = 0; this.swapWait = 0; this.swapNextAt = 0; this.crusherHot = false; this.crusherSpin = 0;
		this.boostMs = 0; this.autoCoreWait = 0; this.hiddenSlots = new Set(); this.lastCoreType = 0;
		this.worldBugs = []; this.boardLava = Array(SLOTS).fill(null); this.boardGrab = Array(SLOTS).fill(null); this.grabUntil = Array(SLOTS).fill(0); this.trick = { r: null, t: 0, next: 0, phase: 0, n: 0, fx: null, aura: null, tick: 0 }; this.embed = null; this.noPairT = 0; this.forceGem = { r: null, t: 0, n: 0 }; this.lavaT = 0; this.queen = null; this.crab = null; this.heart = null; this.boardBugs = Array(SLOTS).fill(null); this.boardRepairs = Array(SLOTS).fill(null); this.bugTipShown = false; this.bugsThisWorld = 0; this.rescueWait = 0;
		this.boardMods = Array(MOD_SLOTS).fill(null); this.modTipShown = false; this.drillBuffMs = 0;
		this.rocks = []; this.decor = []; this.lastRockRow = 0; this.nextBossRow = this.world === 1 ? FIRST_BOSS_W1 : RED_FROM; this.noGemRows = new Set(); this.coins = 0; this.coinShown = 0; this.rockScanRow = -1; this.rockForecast = { key: -2, list: [] }; this.miniLabels = []; this.grinding = false;
		this.heat = 0; this.overheatMs = 0;
		this.leverFrom = -1; this.leverMoved = false; this.forceHeld = 0;
		this.forceK = 0; this.forceHintAt = 0; this.forceHints = 0;
		this.pedalV = 0; this.motorLv = this.motorShown = carry && !carry.newEra ? carry.motor ?? motorFrom([...carry.board, carry.core]) : 0; this.autoMerging = false; this.hardSince = 0; this.hardGiftT = 0; this.hardHandAt = 0;
		this.bitHp = this.bitShown = 1; this.bitSmokeT = 0; this.bitSparkT = 0; this.bitHinted = false;
		this.hullHp = this.hullShown = save.hull(); this.hullSmokeT = 0; this.hullSparkT = 0; this.hullWarned = false; this.towing = false;
		this.settingsOpen = false; this.time.paused = false;   // por si se reinició con los ajustes abiertos
		this.laserOn = false; this.laserComing = false; this.giftSlot = -1; this.laserCharge = 0; this.laserShown = 0; this.laserDive = null; this.laserBeam = null; this.laserHinted = false; this.laserBurning = false; this.laserNagAt = 0; this.laserHandAt = 0;
		this.finalDropT = 0;
		this.weak = null; this.nextWeakAt = 0; this.contactRock = null; this.tapHintAt = 0;
		this.tutStart = this.time.now; this.tutHintAt = 0; this.lockHintAt = 0; this.lockHintsShown = 0; this.modHintAt = 0; this.modUses = 0; this.pairKey = ""; this.pairSince = 0; this.tutPrefer = -1; this.tutLast = ""; this.autoMerge = null; this.autoPairSince = 0; this.autoPairSeen = 0; this.lastOwnMergeAt = 0; this.lastAutoMergeAt = 0; this.ownMerges = 0; this.tapMergeHinted = false; this.mhelpIdle = 0; this.mhelpGate = 0; this.mhelpTaps = 0; this.mhelpDrops = 0; this.mhelpWait = 0; this.chainN = 0; this.chainLeft = 0; this.chainSlot = -1; this.chainFullDone = false; this.chainText = undefined; this.chainRing = undefined; this.gemSlot = null; this.slotBusy = false;  this.demoAt = 0; this.demoUrgentAt = 0; this.demoDepthM = 0; this.demoSince = new Map(); this.firstLaunchAt = 0; this.boostPeak = 0; this.lastInputAt = 0; this.tutShown = new Set(); this.tutObjs = [];
		if (tut.done("crush")) this.crushTaught = true;
		if (tut.done("rock")) this.tapsDone = Math.max(this.tapsDone, TAP_LEARNED);
		this.unlocked = GEM_TYPES.map((_, i) => i < START_UNLOCKED);
		this.unlockRow = GEM_TYPES.map(() => -1000);
		if (carry) {
			// mundo nuevo: se conservan monedas, colección, núcleo y las mejores gemas (en los casilleros abiertos)
			this.coins = carry.coins;
			// planeta nuevo: colección y tablero vuelven al inicio (desde la 2.ª era, con gemas engarzadas)
			if (!carry.newEra) {
				this.unlocked = GEM_TYPES.map((_, i) => !!carry.unlocked[i] || i < START_UNLOCKED);
				this.tokens = Array(SLOTS + 1).fill(null);
				const open = LOCK_PRICE.map((p, i) => p === 0 ? i : -1).filter(i => i >= 0);
				carry.board.slice(0, open.length).forEach((t, k) => this.tokens[open[k]] = { ...t });
				this.tokens[CORE] = carry.core ? { ...carry.core } : carry.board.length ? null : { color: 0, charge: 1 };
			}
		}
		this.coins = save.get().coins;   // las monedas se guardan entre partidas (y la tienda las gasta)
		this.lockBank = resume ? resume.lockBank ?? 0 : this.coins;   // ahorro al entrar al mundo (al retomar, el guardado)
		this.resumeFrom = -1; this.resumeRock = null; this.lastSaveAt = 0; this.giftAt = 0;
		if (resume) this.applyResume(resume);

		this.cameras.main.setBackgroundColor(worldTheme(this.world).sky);
		centerView(this, side => { this.fitVignette(side); this.placeCorners(side); });
		this.buildTerrainTexture();
		this.buildSpriteTextures();
		this.buildFinalBossTexture();
		this.bossFx = new RockBossFx(this);
		setCurrentWorld(this.world);   // el arte de este mundo y del siguiente pasan primero en la carga en segundo plano
		// en el espacio no hay raíces, esqueletos ni arañas: solo rocas (asteroides) y cristales
		this.fgDecor = new ForegroundDecor(this, undefined, worldTheme(this.world).space ? ["roca", "cristales"] : undefined);
		this.tunnelWalls = new TunnelWalls(this, row => BANDS[bandIndexForRow(row)]);

		this.launchBase = this.textures.exists("launchBase")
			? this.add.image(W / 2, 0, "launchBase").setOrigin(0.5, 1).setDepth(1) : undefined;
		if (this.launchBase) this.launchBase.setScale(W / this.launchBase.width);
		// el borde de abajo de las rocas va al piso de la base (tapa el cielo y el pasto de los costados)
		this.launchSides = this.launchBase ? buildRockSides(this, H, 1).map(img => img.setOrigin(img.originX, 1)) : [];
		this.launchBaseFront = this.textures.exists("launchBaseFront")
			? this.add.image(W / 2, 0, "launchBaseFront").setOrigin(0.5, 1).setDepth(10.5) : undefined;
		if (this.launchBaseFront) this.launchBaseFront.setScale(W / this.launchBaseFront.width);
		this.launchArms = [];
		if (this.launchBase) {
			const s = this.launchBase.scaleX * LAUNCH_ARM_SCALE;
			([["launchArmL", 0, 0], ["launchArmR", 1, LAUNCH_ARM_DESFASE]] as const).forEach(([key, side, delay]) => {
				if (!this.textures.exists(key)) return;
				const img = this.add.image(side ? W : 0, 0, key).setOrigin(side, 0).setScale(s).setDepth(1.05);
				const bob = { y: -LAUNCH_ARM_RANGE / 2 };
				this.tweens.add({ targets: bob, y: LAUNCH_ARM_RANGE / 2, duration: LAUNCH_ARM_MS, delay, ease: "Sine.easeInOut", yoyo: true, repeat: -1 });
				this.launchArms.push({ img, bob });
			});
		}

		this.drones = new BossDrones(this);   // antes de los trozos: al retomar con el guardián cerca, fillChunk ya lo crea (y le pone sus drones)
		const firstRow = resume ? this.resumeChunkStart() : -ROWS;
		for (let i = 0; i < NCHUNKS; i++) {
			const map = this.make.tilemap({ width: COLS + 2 * SIDE_COLS, height: ROWS, tileWidth: T, tileHeight: T });
			const ts = map.addTilesetImage("terrain", "terrain", T, T, 0, 0)!;
			const layer = map.createBlankLayer(`chunk${i}`, ts, -SIDE_COLS * T, 0)!;
			const chunk: Chunk = { layer, startRow: firstRow + i * ROWS };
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
			x: { min: VX + 10, max: VX + VW - 10 }, y: { min: 150, max: UI_Y - 40 },
			speedY: { min: -2000, max: -1300 }, lifespan: 360,
			alpha: { start: 0.6, end: 0 }, scaleY: { min: 0.6, max: 1.3 },
			frequency: 22, quantity: 2, emitting: false
		});
		this.speedLines.setDepth(4);
		// viaje a la velocidad de la luz (último mundo de la era Estelar): encima de la oscuridad (5.5)
		this.warp = worldTheme(this.world).warp ? new WarpField(this, VX, VW, UI_Y, 5.6) : undefined;

		// taladro (sprite del mockup) + brillo del núcleo en el ojo de buey
		// vehículo: capas de Aseprite, todas del mismo tamaño y alineadas (la punta queda en TIP_Y)
		this.textures.get("vehiculo").setFilter(Phaser.Textures.FilterMode.NEAREST);
		const vehKey = vehicleKey(this);   // tienda: broca y pintura equipadas
		const vx = -VEH_TIP_X * DP, vy = TIP_Y - VEH_H * DP;
		const layer = (frame: string) => this.add.image(vx, vy, vehKey, frame).setOrigin(0, 0).setScale(DP);
		this.rigBit = layer("broca_0");
		this.rigLower = layer("cuerpoinferior_0");
		this.rigUpper = layer("cuerpoSuperior_0");
		this.rigCabin = layer("cabina_0");
		this.bitPower = new BitPower(this, vehKey, DP);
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
		// turbo de fusión: halo amarillo detrás del taladro mientras dura
		this.boostAura = this.add.ellipse(0, vy + VEH_H * DP * 0.55, VEH_W * DP * 1.25, VEH_H * DP * 1.05, 0xffd23f, 1)
			.setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
		this.drill = this.add.container(W / 2, 0, [this.boostAura, this.rigBit, ...this.bitPower.parts, this.rigLower, this.rigUpper, this.rigCabin, this.coreGlow, this.coreGem]).setDepth(10);
		// capa de daño del casco encima de la pintura (arte reemplazable: assets/vehiculo/danio_casco.png)
		this.hullSkin = new HullSkin(this, this.drill, [this.rigLower, this.rigUpper, this.rigCabin]);
		this.hullSkin.set(this.hullHp);
		this.buildCannons();
		// se cerró con el taladro averiado: la grúa se lo lleva apenas empieza
		if (this.hullHp <= 0) { this.towing = true; this.time.delayedCall(900, () => this.towAway()); }
		// iluminación: oscuridad que aumenta con la profundidad + faros del vehículo
		this.darkness = this.add.image(VX, 0, "darkness").setOrigin(0, 0).setDepth(5.5).setAlpha(0);
		this.beams = [-1, 1].map(side => this.add.image(W / 2 + side * VEH_LAMP.x * DP, this.rigBase.vents, "beam")
			.setOrigin(0.5, 1).setAngle(side * 24).setScale(0.8, 0.9).setDepth(9.6).setAlpha(0)
			.setBlendMode(Phaser.BlendModes.ADD));
		this.darkLevel = 0;

		this.buildHud();
		this.buildMatchPanel();
		this.buildModSlots();
		this.buildLaser();
		if (resume) resume.mods.forEach((m, k) => { if (m) this.restoreMod(k, m.kind as ModKind, m.tier); });
		this.restoreRockHp();
		this.buildCrusher();
		this.buildDrillButton();
		this.heatG = this.add.graphics().setDepth(9);
		this.bitG = this.add.graphics().setDepth(34.2);
		this.buildGauges();
		this.armorShine = new ArmorShine(this, 10.4);
		this.bitSlotG = this.add.graphics().setDepth(34.3);
		// aviso de broca rota: círculo rojo con una llave, sobre la broca
		this.bitWarn = this.add.container(W / 2, TIP_Y - 130, [
			this.add.circle(0, 0, 38, 0x2a0606, 0.85).setStrokeStyle(5, 0xff3b30, 1),
			this.add.image(0, 0, "wrenchIcon").setScale(1.25),
		]).setDepth(12).setVisible(false);
		this.vignette = this.add.image(W / 2, H / 2, "vignette").setDepth(28).setAlpha(0).setBlendMode(Phaser.BlendModes.NORMAL);
		this.fitVignette(sideNow(this));
		this.alertLevel = 0;
		this.leverZoneG = this.add.graphics().setDepth(30.5);
		this.buildSpeedometer();
		this.buildJuice();
		this.buildCatalog();

		this.debugG = this.add.graphics().setDepth(50);
		sfx.attach(this);
		this.buildMuteButton();
		// cualquier toque esconde la manito y reinicia la espera
		this.input.on("pointerdown", () => { if (this.mergeGate) this.mhelpTaps++; this.lastInputAt = this.time.now; this.clearTutHand(); this.endIntroDemo(); });
		// sin controles de teclado (Pat: la gente creía que se jugaba con teclado y mouse a la vez);
		// solo se capturan para que Espacio y las flechas no hagan scroll en la página de Poki
		this.input.keyboard!.addCapture([Phaser.Input.Keyboard.KeyCodes.SPACE, Phaser.Input.Keyboard.KeyCodes.UP, Phaser.Input.Keyboard.KeyCodes.DOWN]);
		if (process.env.NODE_ENV === "development") {
			this.input.keyboard!.on("keydown-D", () => this.showDebug = !this.showDebug);
			// atajo de prueba: G abre la colección de gemas
			this.input.keyboard!.on("keydown-G", () => this.toggleCatalog());
			(window as any).__dig = this;   // para depurar desde la consola
			// atajo de prueba: N salta al mundo siguiente (sin guardián ni taller)
			this.input.keyboard!.on("keydown-N", () => { save.flush(this.coins); this.scene.start("DigTest", this.nextWorldCarry()); });
			// atajo de prueba: L pone un Diamante en el tablero y llena el mega láser
			this.input.keyboard!.on("keydown-L", () => {
				const i = this.tokens.slice(0, SLOTS).findIndex((t, k) => !t && this.slotOpen[k] && !this.slotBlocked(k));
				if (i >= 0) this.tokens[i] = { color: FINAL_GEM, charge: 1 };
				if (!this.laserOn) this.showLaser(false);
				this.laserCharge = 1; this.updateSlots();
			});
			// atajo de prueba: K gasta la broca un 30 %
			// atajo de prueba: T saca la tragamonedas de gemas
			this.input.keyboard!.on("keydown-T", () => this.openGemSlot());
			this.input.keyboard!.on("keydown-K", () => this.wearBit(0.3 / (upg.bitWear() * upg.armor())));
			// dev: H daña el casco un 20 % (Mayús+H lo repara entero)
			this.input.keyboard!.on("keydown-H", (e: KeyboardEvent) => {
				if (e.shiftKey) { this.hullHp = 1; save.setHull(1); } else this.damageHull(0.2 / upg.armor());
			});
			// atajo de prueba: U desbloquea todas las gemas
			this.input.keyboard!.on("keydown-U", () => { this.unlocked = this.unlocked.map(() => true); this.flash("Todas desbloqueadas (dev)", "#ffffff"); });
			// atajo de prueba: B da el cañón (sin esperar al 3.er jefe)
			// atajo de prueba: J abre todos los candados (para probar el jefe final)
			this.input.keyboard!.on("keydown-J", () => {
				for (let i = 0; i < SLOTS; i++) {
					if (this.slotOpen[i]) continue;
					this.slotOpen[i] = true;
					this.lockImgs[i].setVisible(false); this.lockTexts[i].setVisible(false); this.lockCoins[i].setVisible(false);
				}
				this.flash("Tablero abierto (dev)", "#ffffff");
			});
		}
		// al retomar o llegar a un mundo nuevo arranca solo a media marcha (el jugador ya sabe manejar)
		if (resume || carry) this.time.delayedCall(1600, () => { if (this.throttle === 0 && this.leverTouchAt === 0 && !this.towing) this.setThrottle(PEDAL_START, true); });
		if (resume) this.cameras.main.fadeIn(400, 0, 0, 0);
		else if (this.world > 1) this.enterWorldFx();
		// guardado: la foto de la partida se saca cada SAVE_EVERY ms, al ocultar la pestaña y ya mismo
		progress.setSource(() => this.snapshot());
		this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => progress.flush());
		progress.flush();
	}

	// =====================================================================
	// Partida guardada
	// =====================================================================

	/** Foto de la partida para Progress. Atravesando el guardián ya cuenta como "en el taller". */
	private snapshot(): Snapshot | null {
		if (!this.tokens.length) return null;
		if (this.exiting) return { stage: "garage", carry: { ...this.nextWorldCarry(), coins: this.coins } };
		const r = this.blockingRock();
		const rock = r && r.hp > 0 && r.hp < r.maxHp ? { row: r.row, hpFrac: r.hp / r.maxHp } : null;
		return { stage: "dig", dig: {
			world: this.world, depthPx: this.depthPx,
			tokens: this.tokens.map(t => t ? { color: t.color, charge: t.charge } : null),
			slotOpen: this.slotOpen.map((o, i) => o || i === this.lockBreaking),   // el que se está rompiendo de regalo ya cuenta
			unlocked: [...this.unlocked], unlockRow: [...this.unlockRow],
			// la broca diamante activa dura segundos: no se guarda
			mods: this.boardMods.map(m => m && !m.active ? { kind: m.kind, tier: m.tier } : null),
			finalRow: this.finalRow, rock, tapsDone: this.tapsDone,
			laser: this.laserOn ? this.laserCharge : -1,
			bit: this.bitHp, motor: this.motorLv, lockBank: this.lockBank,
		} };
	}

	/** Retomar: vuelve a poner el tablero, la colección y la profundidad guardados. */
	private applyResume(d: DigSnapshot) {
		this.tokens = d.tokens.map(t => t ? { ...t } : null);
		this.slotOpen = LOCK_PRICE.map((p, i) => p === 0 || d.slotOpen[i]);
		this.unlocked = GEM_TYPES.map((_, i) => d.unlocked[i] || i < START_UNLOCKED);
		this.unlockRow = GEM_TYPES.map((_, i) => d.unlockRow[i] ?? -1000);
		this.tapsDone = Math.max(this.tapsDone, d.tapsDone);
		this.finalRow = d.finalRow;
		this.depthPx = this.lastDepthPx = d.depthPx;
		this.dugRows = Math.max(0, Math.floor(d.depthPx / T));
		this.resumeRock = d.rock;
		this.resumeFrom = d.rock ? Math.min(d.rock.row, this.dugRows) : this.dugRows;
		this.lastCoreType = this.tokens[CORE]?.color ?? 0;
		if (d.laser >= 0) { this.laserOn = true; this.laserCharge = this.laserShown = d.laser; }
		this.bitHp = this.bitShown = d.bit ?? 1;
		this.motorLv = this.motorShown = d.motor ?? motorFrom(d.tokens);
	}

	/**
	 * Primera fila de los chunks al retomar (alineada a ROWS, como el reciclaje) y estado de las rocas
	 * hasta ahí: la tirada de rocas es determinista, así que se repite fila a fila sin crear nada.
	 */
	private resumeChunkStart() {
		const camRow = Math.floor((this.depthPx - TIP_Y) / T);
		const first = Math.floor(camRow / ROWS) * ROWS;
		const st = { last: this.lastRockRow, nextBoss: this.nextBossRow };
		for (let row = 0; row < first; row++) this.rollRockRow(row, st);
		this.lastRockRow = st.last; this.nextBossRow = st.nextBoss;
		this.rockScanRow = first - 1;
		return first;
	}

	/** La roca que se estaba moliendo vuelve con la vida que le quedaba (las gemas que ya soltó no se repiten). */
	private restoreRockHp() {
		const s = this.resumeRock;
		if (!s) return;
		const r = this.rocks.find(x => x.row === s.row);
		if (!r) return;
		r.hp = r.maxHp * s.hpFrac;
		r.touched = true;
		this.syncPlates(r, false);
		while (r.dropAt >= s.hpFrac) r.dropAt -= BOSS_DROP_STEP;
		if (r.red && s.hpFrac <= RED_GREEN_AT) { r.green = true; r.img.setTint(0x7dff8a); }
		r.crack.setTexture(crackKey(this, r.img.texture.key, s.hpFrac > 0.66 ? 1 : s.hpFrac > 0.33 ? 2 : 3));
	}

	/** Modificador guardado: aparece directamente listo en su casillero. */
	private restoreMod(k: number, kind: ModKind, tier: number) {
		const r = this.modRect(k), info = MOD_INFO[kind];
		const ring = this.add.circle(r.cx, r.cy, 27).setStrokeStyle(4, info.color, 1).setDepth(34.5);
		const glow = this.modGlow(r.cx, r.cy, info.color);
		const img = this.add.image(r.cx, r.cy, info.tex).setDepth(35).setScale(MOD_SCALE);
		const label = this.add.text(r.cx, r.y + 3, `Lv.${tier + 1}`, {
			fontFamily: LV_FONT, fontStyle: "bold", fontSize: 11, color: css(TIER_COLORS[tier]), stroke: "#0a0e14", strokeThickness: 3
		}).setOrigin(0.5, 0).setDepth(36);
		this.boardMods[k] = { kind, tier, img, ring, glow, label, ready: true, active: false, total: 0 };
		this.modTipShown = true;
	}

	update(time: number, delta: number) {
		if (this.settingsOpen) return;   // ajustes abiertos = juego en pausa
		const dt = delta / 1000;
		save.syncCoins(this.coins);
		if (time - this.lastSaveAt > SAVE_EVERY) { this.lastSaveAt = time; progress.flush(); daily.touch(); }
		if (!this.giftAt) this.giftAt = time + 2200;   // primer regalo: cuando el taladro ya está en su lugar
		else if (time > this.giftAt) { this.giftAt = time + 1500; this.deliverGift(); }
		this.updateCrusher(delta);
		this.updateChain(delta);
		this.gemSlot?.update(delta);
		this.updateLaser(time, dt);
		const bandIdx = bandIndexForRow(Math.floor(this.depthPx / T));
		const band = BANDS[bandIdx];
		const core = this.tokens[CORE];
		this.updateGemTop();
		const moving = this.drilling && core !== null && !this.exiting && !this.towing && !this.mergeGate;
		// sin combustible no muele, pero avanza despacio hasta la próxima roca (nunca se queda parado del todo)
		const creeping = this.drilling && !this.mergeGate && core === null && !this.exiting && !this.towing && !this.laserDive && !this.blockingRockTouching();
		this.boostMs = 0;   // sin turbo (la velocidad la da solo la palanca)
		const boosting = moving && this.boostMs > 0;
		if (boosting) this.boostMs = Math.max(0, this.boostMs - delta);
		// sensación de velocidad: 0 a ~4 m/s nada; crece hasta ~18 m/s (y el boost la empuja al máximo)
		// líneas a tope solo con la palanca arriba (Pat, 16 dic): a media palanca se ven como mucho a medias
		const leverFeel = 1;   // la palanca ya no da velocidad (Pat, 18 dic): las líneas siguen solo a la velocidad real
		const feel = Math.min(1, Math.min(leverFeel, Math.max(0, (this.speedShown - 4) / 6)) + (boosting ? 0.5 : 0));
		this.speedFeel += (feel - this.speedFeel) * Math.min(1, dt * 3);
		this.warp?.update(dt, moving ? this.speedFeel : 0);
		const wantLines = moving && this.speedFeel > 0.05;
		if (wantLines && !this.speedLines.emitting) this.speedLines.start();
		if (!wantLines && this.speedLines.emitting) this.speedLines.stop();
		if (wantLines) {
			this.speedLines.setFrequency(Phaser.Math.Linear(110, 14, this.speedFeel), this.speedFeel > 0.6 ? 3 : 1);
			this.speedLines.setParticleAlpha({ start: 0.15 + 0.55 * this.speedFeel, end: 0 });
		}
		const boostMul = boosting ? MERGE_BOOST_MUL : 1;
		if (this.drillBuffMs > 0) this.drillBuffMs = Math.max(0, this.drillBuffMs - delta);
		const buffed = this.drillBuffMs > 0;

		this.grinding = false;
		const overheated = this.overheatMs > 0;
		const stalled = false;   // Pat (21 dic): sobrecalentado ya no se para (ver OVERHEAT_DMG_*)
		if (overheated) this.overheatMs = Math.max(0, this.overheatMs - delta);
		if (moving && overheated && !this.laserDive) {
			sfx.play("overheatAlarm");   // alarma repetida mientras siga recalentado
			// sobrecalentado: sigue taladrando, echa humo, el vehículo parpadea rojo y el casco sufre
			if (Math.random() < 0.5) this.steamFx.explode(2, W / 2 + Phaser.Math.Between(-80, 80), TIP_Y - Phaser.Math.Between(80, 300));
			this.rigTint(Math.floor(time / 120) % 2 ? 0xff7a6a : 0xffb0a0);
			this.damageHull(HULL_OVERHEAT * dt);
			if (this.blockingRock()) this.wearBit(BIT_OVERHEAT * dt);
		}
		if (this.laserDive && this.laserDive.phase !== "brake") {
			this.updateLaserDive(dt);
		} else if (creeping) {
			// sin combustible (Pat): sigue avanzando despacio; contra una roca o un jefe se queda apoyado sin molerlo
			const rock = this.blockingRock();
			const limit = rock ? rock.row * T + 14 : Infinity;
			this.depthPx = Math.max(this.depthPx, Math.min(this.depthPx + NO_FUEL_MPS * T * this.hullMul() * dt, limit));
			this.heat = Math.max(0, this.heat - COOL_RATE * dt);
			this.digRows();
			this.dustTimer += delta;
			if (this.dustTimer > 90) { this.dustTimer = 0; this.emitters[bandIdx].explode(2, W / 2 + Phaser.Math.Between(-60, 60), TIP_Y - 8); }
			this.drill.x = W / 2 + Phaser.Math.Between(-1, 1);
			this.drill.y = this.dropY;
		} else if (moving) {
			// pedal: la velocidad la da solo la palanca, al instante; las capas duras frenan un poco
			const adv = this.pedalMps(band.hardness) * T * this.hullMul() * dt;
			const rock = this.blockingRock();
			const limit = rock ? rock.row * T + 14 : Infinity;     // la punta se mete un poco en la roca
			this.depthPx = Math.max(this.depthPx, Math.min(this.depthPx + adv, limit));
			if (rock && this.depthPx >= limit - 0.5) {
				this.grinding = true;
				if (!rock.touched) this.rockImpact(rock, this.speedShown);
				if (!this.rocks.includes(rock)) this.grinding = false;
			}
			if (rock && this.rocks.includes(rock) && this.depthPx >= limit - 0.5) {   // si el choque no la reventó, se muele
				rock.dps = (rock.plates ? 1 / HARD_PLATE_S : rockDps(MOTOR_DPS, this.forceLv(), boostMul)) * this.forceMul() * this.overheatDmgMul() * (buffed ? BROCA_MUL : 1) * this.bitMul() * this.hullMul() * this.armorOf(rock) * this.drillArmor(rock);
				if (buffed && Math.random() < 0.35) {
					this.starFx.setParticleTint(MOD_INFO.broca.color);
					this.starFx.explode(1, W / 2 + Phaser.Math.Between(-40, 40), TIP_Y - 6);
				}
				this.grindRock(rock, rock.dps * dt, time);
				if (this.forceK > 0 && Math.random() < 0.6 * this.forceK) this.sparkFx.explode(4, W / 2 + Phaser.Math.Between(-60, 60), TIP_Y - 6);
				if (Math.random() < 0.15 + 0.6 * this.throttle) this.sparkFx.explode(1 + Math.round(3 * this.throttle), W / 2 + Phaser.Math.Between(-45, 45), TIP_Y + 4);   // más giro, más chispas
				// desgaste: moler roca normal casi nada; jefe en fase roja bastante más, y más aún caliente
				// (la broca diamante del modificador protege la broca mientras dura)
				if (!buffed) this.wearBit((rock.red && !rock.green ? BIT_GRIND_RED * (1 + 2 * this.heat) : BIT_GRIND) * 0.6 * dt);
			}
			this.forceHeat(dt);   // solo calienta en la zona de forzar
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
			// la broca gastada hace vibrar más todo el vehículo
			const sh = Math.round(1 + this.speedFeel * 3 + (boosting ? 1 : 0) + (1 - this.bitHp) * 4 + this.forceK * 4);
			this.drill.x = W / 2 + Phaser.Math.Between(-sh, sh);
			this.drill.y = Phaser.Math.Between(-sh, sh) + this.dropY;
		} else {
			const sh = this.exiting && this.dropY === 0 ? 4 : 0;   // atravesando al jefe: tiembla
			this.drill.x = W / 2 + Phaser.Math.Between(-sh, sh);
			this.drill.y = this.dropY + Phaser.Math.Between(-sh, sh);
		}

		this.updateLocks(time);
		if (moving && !stalled && !this.laserDive) this.tickFreeLock(delta);
		this.autoCore(delta);
		this.updateCoreTrickle(delta);
		this.rescueCheck(delta);
		this.rescaleLeverOnCoreChange();

		// núcleo: el brillo baja con el combustible y parpadea cuando queda poco
		const c = this.tokens[CORE];
		const fuel = c ? c.charge : 0;
		this.animateSlots(time, delta);
		this.coreGlow.setFillStyle(c ? GEM_TYPES[c.color].color : 0x000000,
			c ? (0.15 + 0.35 * fuel) * (0.75 + 0.25 * Math.sin(time / 180)) : 0);
		// la gema del ojo de buey: misma gema que el núcleo; se apaga con el combustible y parpadea si queda poco
		const ct = c ? c.color : -1;
		if (ct !== this.coreGemType) {
			this.coreGemType = ct;
			if (ct >= 0) {
				this.coreGem.setTexture(gemKey(ct)).setVisible(!this.cannons.on);
				this.tweens.killTweensOf(this.coreGem);
				this.coreGem.setScale(0.2);
				this.tweens.add({ targets: this.coreGem, scale: 0.88, duration: 320, ease: "Back.easeOut" });
			} else {
				// se agotó: tiembla y desaparece justo cuando estalla la gema del núcleo (shatterCoreGem)
				this.tweens.killTweensOf(this.coreGem);
				const gx = this.coreGlow.x;
				this.coreGem.setAlpha(1);
				this.tweens.add({ targets: this.coreGem, x: { from: gx - 2, to: gx + 2 }, duration: 40, yoyo: true, repeat: 5,
					onComplete: () => this.coreGem.setX(gx) });
				this.tweens.add({ targets: this.coreGem, scale: 0, delay: 400, duration: 60, ease: "Cubic.easeIn",
					onComplete: () => { if (this.coreGemType < 0) this.coreGem.setVisible(false); } });
			}
		}
		if (c) {
			const shade = Math.round(255 * (0.45 + 0.55 * Math.min(1, fuel * 1.6)));
			this.coreGem.setTint(Phaser.Display.Color.GetColor(shade, shade, shade)).setAlpha(1);
		}
		this.shakeCoreGem(c !== null && (this.overheatMs > 0 || this.heat > HEAT_SHAKE_FROM));
		this.drawCoreEnergy(time);

		// mover terreno y reciclar chunks
		const cam = Math.round(this.depthPx - TIP_Y);
		for (const chunk of this.chunks) {
			while ((chunk.startRow + ROWS) * T - cam < 0) {
				chunk.startRow += ROWS * NCHUNKS;
				this.fillChunk(chunk);
			}
			chunk.layer.y = chunk.startRow * T - cam;
		}
		this.tunnelWalls.update(cam, this.dugRows, UI_Y);
		if (this.launchBase) {
			// el piso de la base tapa la fila de pasto; sube con el terreno al excavar
			const by = -cam + LAUNCH_BASE_SINK;
			this.launchBase.setY(by).setVisible(by > 0);
			for (const img of this.launchSides) img.setY(-cam + T).setVisible(-cam + T > 0);   // tapan la fila de pasto; debajo sigue el terreno
			this.launchBaseFront?.setY(by).setVisible(by > 0);
			const bs = this.launchBase.scaleY;
			for (const a of this.launchArms) {
				const ay = by - (this.launchBase.height - LAUNCH_ARM_ROW - a.bob.y) * bs;
				a.img.setY(ay).setVisible(ay + a.img.displayHeight > 0 && by > 0);
			}
		}
		this.rocks.forEach(r => {
			const y = r.row * T - cam;
			const shake = this.grinding && r === this.blockingRock() ? Phaser.Math.Between(-3, 3) : 0;
			r.img.setPosition(r.x + shake, y);
			r.plateImgs?.forEach((p, k) => p.setPosition(r.x + shake + (k % 2 ? 5 : -5), y + this.plateY(r, k)));
			r.crack.setPosition(r.x + shake, y).setVisible(r.hp < r.maxHp);
			// siempre visible: el tablero la tapa y sale de abajo de él. Antes se prendía al pasar UI_Y y se la veía aparecer de
			// golpe (sobre todo jefes con el dibujo subido, topAt). Lo que queda bajo el tablero no recibe toques.
			if (r.img.input) r.img.input.enabled = y < UI_Y - 30;
			this.drawRockBar(r, y);
			this.bossFx.update(r, time);
		});
		this.updateTapHelp(time);
		this.updateTutorial();
		this.updateIntroDemo(time);
		this.updateAutoMerge(time);
		this.updateMergeHelp(time, delta);
		this.updateTapMergeHint(time);
		this.updateDemos(time);
		this.rocks = this.rocks.filter(r => {
			if (r.row * T - cam > -200) return true;
			r.img.destroy(); r.crack.destroy(); r.bar.destroy(); r.dpsText.destroy(); r.plateImgs?.forEach(p => p.destroy());
			return false;
		});
		this.worldBugs = this.worldBugs.filter(b => {
			const y = b.row * T + T / 2 - cam;
			if (y < -T * 2) { b.img.destroy(); return false; }
			b.img.setPosition(b.img.getData("x") + Math.sin(time / 300 + b.row) * 10, y)
				.setAngle(Math.sin(time / 120 + b.row) * 12);
			return true;
		});
		this.animateBoardBugs(time);
		this.animateBoardMods(time);
		this.decor = this.decor.filter(d => {
			const y = d.row * T - cam;
			if (y < -150) { d.img.destroy(); return false; }
			d.img.setY(y);
			return true;
		});
		this.updateGlimpse(time, cam);
		this.buried.update(cam, H, this.finalRow < 0 ? -1 : this.finalRow - (this.world === 1 ? GLIMPSE_BEFORE + 2 : FINAL_CLEAR));
		// primer plano lateral: no salen nuevos cerca del guardián (es más ancho que el canal)
		this.fgDecor.update(this.depthPx, time, this.darkLevel, this.finalRow >= 0 && this.finalRow * T - this.depthPx < 2200);
		this.worldGems = this.worldGems.filter(g => {
			const y = g.row * T + T / 2 - cam;
			if (y < -T * 2) { g.img.destroy(); g.glow?.destroy(); g.shell?.destroy(); return false; }
			g.img.y = y;
			if (g.shell) { g.shell.setY(y - BUG_PX + Math.abs(Math.sin(time / 90 + g.row)) * -4).setTexture(BUG_TEX + (Math.floor(time / 110 + g.row) % 2)); }
			// el director decide el tipo mientras la gema aún está escondida detrás del tablero;
			// así sale desde debajo del panel (que la tapa) en vez de aparecer de golpe encima
			if (y < UI_Y + 120 && g.type < 0) {
				g.type = this.pickGemType(g.row);
				g.img.setTexture(gemKey(g.type));
				g.glow?.setTint(GEM_TYPES[g.type].color);
				this.dressGemBug(g);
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
		if (!overheated || !moving) this.rigTint(null);   // el calor ya no tiñe todo el vehículo: solo la punta (updateBit, Pat 18 dic)
		this.animateRig(time, dt, (moving || creeping || this.exiting) && !stalled, core ? corePower(core.color) * boostMul : 1);
		this.updateBit(time, dt, moving && !stalled);
		this.armorShine.update(dt, save.level("tank"), { x: this.drill.x, y: TIP_Y + this.drill.y, s: this.rigBit.scaleX }, !this.exiting);
		this.updateHull(time, dt, moving);
		this.updateDrones(time, dt);
		this.updateCannons(time, dt, moving || creeping);
		this.updateMergeLever(dt);
		this.updateHardRock(delta);
		this.drawHeat(time);
		this.drawGauges(time, dt);
		this.updateRedAlert(time, dt);

		this.updateCoinHud(dt);
		this.drawMinimap(time);
		const noFuel = this.drilling && !c && !this.exiting;
		if (noFuel && !this.noFuelOn) sfx.play("noFuel");   // sin texto (Pat): solo el sonido
		sfx.drill(moving || creeping || this.exiting, this.exiting ? 1 : this.throttle, core ? corePower(core.color) * boostMul : 1, this.grinding, boosting, stalled);
		this.noFuelOn = noFuel;
		// con el tablero completamente desbloqueado, el guardián queda fijado más abajo (solo)
		if (this.finalRow < 0 && !this.exiting && this.slotOpen.every(o => o)) this.summonFinal();

		this.drawDebug();
	}

	// =====================================================================
	// Palanca de potencia (acelerador)
	// =====================================================================

	private buildDrillButton() {
		this.leverG = this.add.graphics().setDepth(30);
		// Pat (21 dic): un solo riel angosto (la mitad que antes). La energía de las fusiones llena el riel por dentro
		// (drawLeverFill); la ranura va oscura encima del panel.
		this.drawPanel(this.leverG, LEVER_X, UI_Y, LEVER_W, UI_H, 16);
		this.leverG.fillStyle(UI_EDGE_DARK, 1);
		this.leverG.fillRoundedRect(LEVER_X + 10, UI_Y + 12, LEVER_W - 20, UI_H - 24, 10);
		for (let k = 1; k <= 3; k++) {   // marcas finas de potencia
			const y = this.leverY(k / 4) + HANDLE_H / 2;
			this.leverG.fillStyle(UI_EDGE, 0.45);
			this.leverG.fillRect(LEVER_X + 4, y - 1, 6, 2); this.leverG.fillRect(LEVER_X + LEVER_W - 10, y - 1, 6, 2);
		}

		// sombra del mango (para que se lea como una pieza que se empuja)
		this.handleShadow = this.add.rectangle(LEVER_X + LEVER_W / 2 + 5, 0, LEVER_W, HANDLE_H, 0x000000, 0.35)
			.setRounded(14).setDepth(30.9);

		// mango
		this.handle = this.add.image(LEVER_X + LEVER_W / 2, 0, "leverBtn").setDepth(31);
		this.handleText = this.add.text(LEVER_X + LEVER_W / 2, 0, "", {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(34), color: "#ffffff", align: "center", lineSpacing: 2,
			stroke: "#5c120c", strokeThickness: 5
		}).setOrigin(0.5).setDepth(32).setVisible(false);   // sin texto (Pat): el mango angosto solo lleva el ícono
		this.handleIcon = this.add.image(LEVER_X + LEVER_W / 2, 0, "powerIcon").setDepth(32);

		// toda la zona de la palanca responde: tocar o arrastrar
		const zone = this.add.zone(LEVER_X, UI_Y - 20, LEVER_W, UI_H + 40).setOrigin(0, 0).setDepth(33)
			.setInteractive({ useHandCursor: true });
		zone.on("pointerdown", (p: Phaser.Input.Pointer) => { this.leverDrag = true; this.leverDragFrom = this.throttle; this.leverFromPointer(p.y); });
		this.input.on("pointermove", (p: Phaser.Input.Pointer) => { if (this.leverDrag && p.isDown) this.leverFromPointer(p.y); });
		this.input.on("pointerup", () => {
			// pedal: se queda donde la deja (así puede fusionar con las dos manos)
			if (this.leverDrag) this.syncAutoPedal();
			this.leverDrag = false;
		});

		// Pat (22 dic): vuelve el botón "auto", apagado al empezar. Prendido, las fusiones mueven el pedal (autoPedal)
		this.buildAutoButton();
		this.setThrottle(0);
	}

	/** Botón "auto" bajo el velocímetro: luz verde = las fusiones mueven la palanca; gris (al empezar) = solo el jugador. */
	private buildAutoButton() {
		this.autoOn = store.get(AUTO_KEY) === "1";
		const { x, y, w, h } = AUTO_BTN;
		this.autoBtnG = this.add.graphics().setDepth(30);
		this.autoBtnText = this.add.text(x + w / 2 + 12, y + h / 2, "auto", {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(24), color: "#ffffff", stroke: "#0a0e14", strokeThickness: 4
		}).setOrigin(0.5).setDepth(30.2);
		this.add.zone(x, y - 4, w, h + 6).setOrigin(0, 0).setDepth(33).setInteractive({ useHandCursor: true })
			.on("pointerdown", (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e?.stopPropagation?.(); this.toggleAuto(); });
		this.drawAutoButton();
	}

	private drawAutoButton() {
		const g = this.autoBtnG, { x, y, w, h } = AUTO_BTN, on = this.autoOn;
		g.clear();
		g.fillStyle(0x000000, 0.4); g.fillRoundedRect(x + 2, y + 4, w, h, 9);
		g.fillStyle(UI_EDGE_DARK, 1); g.fillRoundedRect(x - 2, y - 2, w + 4, h + 4, 10);
		g.fillStyle(on ? 0x2f8f3a : UI_EDGE, 1); g.fillRoundedRect(x, y, w, h, 8);
		g.fillStyle(on ? 0x3fb54c : PANEL, 1); g.fillRoundedRect(x + 3, y + 3, w - 6, h - 6, 6);
		g.fillStyle(0xffffff, 0.08); g.fillRoundedRect(x + 5, y + 5, w - 10, (h - 10) / 2, 4);
		// luz
		const lx = x + 22, ly = y + h / 2;
		g.fillStyle(0x0a0e14, 1); g.fillCircle(lx, ly, 9);
		g.fillStyle(on ? 0xb8ff9a : 0x5a6068, 1); g.fillCircle(lx, ly, 6);
		if (on) { g.fillStyle(0xb8ff9a, 0.3); g.fillCircle(lx, ly, 12); }
		this.autoBtnText.setAlpha(on ? 1 : 0.55);
	}

	private toggleAuto() {
		this.autoOn = !this.autoOn;
		store.set(AUTO_KEY, this.autoOn ? "1" : "0");
		if (this.autoOn) { this.syncAutoPedal(); this.mergeLv = Math.max(LEVER_FLOOR, this.mergeLv); }   // arranca desde donde está la palanca, o en reposo si estaba más abajo
		sfx.play("click");
		this.drawAutoButton();
		this.tweens.add({ targets: this.autoBtnText, scale: 1.15, duration: 70, yoyo: true });
	}

	/** Al inicio, hasta que el jugador la mueva: el mango late, un "fantasma" sube y flechas ▲▲ */
	private startLeverHint() {
		const cx = LEVER_X + LEVER_W / 2;
		const y0 = this.leverY(0) + HANDLE_H / 2, y1 = this.leverY(0.85) + HANDLE_H / 2;
		const ghost = this.add.rectangle(cx, y0, LEVER_W, HANDLE_H, 0xffd23f, 0.45).setRounded(18)
			.setStrokeStyle(4, 0xffffff, 0.8).setDepth(31.5);
		this.tweens.add({ targets: ghost, y: y1, alpha: { from: 0.55, to: 0 }, duration: 900, ease: "Cubic.easeOut",
			repeat: -1, repeatDelay: 350 });
		const ly = this.leverY(0) - 6;
		const label = this.add.container(cx, ly, [
			this.glyph(0, -36, "icoUp", 0xffd23f, 24), this.glyph(0, -14, "icoUp", 0xffd23f, 24)
		]).setDepth(40).setVisible(tut.done("power"));
		this.tweens.add({ targets: label, y: ly - 16, duration: 380, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
		this.tweens.add({ targets: [this.handle, this.handleText, this.handleShadow, this.handleIcon], scaleX: 1.07, scaleY: 1.07,
			duration: 420, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
		this.leverHint = [ghost, label];
	}

	private stopLeverHint() {
		if (!this.leverHint.length) return;
		this.leverHint.forEach(o => { this.tweens.killTweensOf(o); o.destroy(); });
		this.leverHint = [];
		this.tweens.killTweensOf([this.handle, this.handleText, this.handleShadow, this.handleIcon]);
		[this.handle, this.handleText, this.handleShadow, this.handleIcon].forEach(o => o.setScale(1));
	}

	/** y (arriba) del mango para una potencia dada: 1 = arriba, 0 = abajo. */
	private leverY(t: number) { return UI_Y + (1 - t) * (UI_H - HANDLE_H); }

	private leverFromPointer(py: number) {
		const t = 1 - (py - HANDLE_H / 2 - UI_Y) / (UI_H - HANDLE_H);
		this.userThrottle(t);
	}

	/** El jugador mueve la palanca: manda él (corta la bajada automática y reinicia la espera). */
	private userThrottle(t: number, quiet = false) {
		if ((this.laserDive || this.mergeGate)) return this.setThrottle(t);
		this.leverTouchAt = this.time.now;
		this.buffRaised = false;
		if (this.autoLv >= 0) this.stopAutoLever();
		this.setThrottle(t, false, quiet);
		// si ya había bajado sola por este jefe y la sube de nuevo, es su decisión: no insistir con ese jefe
		if (this.autoRock && this.throttle > AUTO_TARGET + 0.001) this.autoIgnoreRock = this.autoRock;
	}

	/**
	 * Palanca semiautomática: cada frame decide si baja sola a la zona segura.
	 * Se ve bajar el mango despacio, con brillo celeste y una flecha que late; sin textos.
	 */
	private updateAutoLever(dt: number) {
		const now = this.time.now;
		const busy = this.leverDrag || this.laserDive || this.mergeGate || this.exiting || this.towing || this.settingsOpen;
		if (busy || !this.autoOn) { if (this.autoLv >= 0) this.stopAutoLever(); return; }
		// subiendo sola al máximo (broca diamante o jefe que se puso verde)
		if (this.autoUp) {
			this.autoLv = Math.min(this.autoUpTo, this.autoLv + (this.autoUpTo < 1 ? AUTO_RATE : AUTO_UP_RATE) * dt);
			this.setThrottle(this.autoLv, true, true);
			this.placeHandle(this.autoLv);
			if (this.autoArrow) this.autoArrow.setY(this.handle.y - HANDLE_H / 2 - 22 - 6 * Math.sin(now / 90));
			if (this.autoGlow) this.autoGlow.setY(this.handle.y).setAlpha(0.8 + 0.2 * Math.sin(now / 70));
			if (this.autoLv >= this.autoUpTo - 0.0001) {
				if (this.autoUpTo < 1) this.leverTouchAt = now;   // subió a la zona segura: espera antes de volver a actuar
				this.stopAutoLever();
				sfx.play("click");
				this.tweens.add({ targets: [this.handle, this.handleText, this.handleIcon], scaleX: 1.1, scaleY: 1.1, duration: 110, yoyo: true });
			}
			return;
		}
		// mientras dura la broca diamante, o contra un jefe verde, no baja nunca
		if (this.drillBuffMs > 0 || this.greenBoss()) {
			if (this.autoLv >= 0) this.stopAutoLever();
			if (this.greenBoss()) this.leverTouchAt = Math.max(this.leverTouchAt, now - AUTO_IDLE_MS + 3000);   // tras romperlo, baja a los ~3 s
			return;
		}
		// terminó la broca diamante que la subió: baja enseguida (si el jugador no la tocó)
		if (this.buffRaised && this.drillBuffMs <= 0) { this.buffRaised = false; this.leverTouchAt = Math.min(this.leverTouchAt, now - AUTO_IDLE_MS + AUTO_AFTER_BUFF_MS); }
		if (this.throttle <= AUTO_TARGET + 0.001) {
			if (this.autoLv >= 0) this.stopAutoLever();
			// gema nueva más potente bajó la palanca (para que la velocidad no salte) y nadie la subió: sube sola a la
			// zona segura, así el que no toca la palanca igual siente que cada fusión lo hace ir más rápido
			if (this.gearDropAt > this.leverTouchAt && this.throttle > 0 && this.throttle < AUTO_TARGET - 0.001 && now - this.gearDropAt >= AUTO_RAISE_IDLE_MS) {
				this.gearDropAt = 0;
				this.startAutoLever(true, AUTO_TARGET);
			}
			return;
		}
		if (this.autoLv < 0) {
			const idle = now - this.leverTouchAt;
			let start = idle >= AUTO_IDLE_MS;
			// jefe rojo (todavía sin ponerse verde) adelante: bajar antes del choque
			const r = this.blockingRock();
			if (r && r.red && !r.green && r !== this.autoIgnoreRock && idle >= AUTO_DANGER_GRACE) {
				const dist = r.row * T - this.depthPx;
				if (dist < Math.max(AUTO_DANGER_PX, this.speedShown * T * AUTO_DANGER_SEC)) { start = true; this.autoRock = r; }
			}
			// sobrecalentado con la palanca arriba: la gema se está fundiendo; si el jugador no reacciona, la baja sola
			if (this.overheatMs > 0 && OVERHEAT_MS - this.overheatMs >= AUTO_OVERHEAT_GRACE && idle >= AUTO_OVERHEAT_GRACE) start = true;
			if (!start) return;
			this.startAutoLever();
		}
		this.autoLv = Math.max(AUTO_TARGET, this.autoLv - AUTO_RATE * (this.overheatMs > 0 ? 2.5 : 1) * dt);   // fundiéndose: más rápido
		this.setThrottle(this.autoLv, true, true);
		this.placeHandle(this.autoLv);   // el mango baja continuo (la potencia encaja de 5 en 5 %)
		if (this.autoArrow) this.autoArrow.setY(this.handle.y + HANDLE_H / 2 + 22 + 6 * Math.sin(now / 90));
		if (this.autoGlow) this.autoGlow.setY(this.handle.y).setAlpha(0.8 + 0.2 * Math.sin(now / 70));
		if (this.autoLv <= AUTO_TARGET + 0.0001) {
			this.stopAutoLever();
			this.leverTouchAt = now;   // espera otra vez antes de volver a actuar
			sfx.play("click");
			this.tweens.add({ targets: [this.handle, this.handleText, this.handleIcon], scaleX: 1.1, scaleY: 1.1, duration: 110, yoyo: true });
		}
	}

	/** Nivel al que las fusiones dejan la palanca ahora: contra un jefe rojo no pasa de la zona segura (no calienta);
	 *  contra un jefe verde o con la broca diamante va a tope sola. */
	private leverTarget() {
		if (this.drillBuffMs > 0) return 1;
		const r = this.blockingRock();
		if (r && r.red && r.hp > 0 && r.row * T - this.depthPx < 260) return r.green ? 1 : Math.min(this.mergeLv, SAFE_THROTTLE);
		return this.mergeLv;
	}

	/** Fusión = motor: la broca se hace más fuerte (no más grande) y se le encienden las espirales. Chispas del color de la gema viajan de la fusión a la broca. */
	private motorGrow(slot: number, type: number) {
		const chain = !this.autoMerging && this.chainN > 0 && this.chainLeft > 0 ? this.chainN : 0;
		const gap = Math.min(type, FINAL_GEM - 1) + 0.6 - this.motorLv;   // cada fusión acerca el motor al nivel de la gema creada
		const gain = Math.max(0.05, gap * 0.25) * (1 + MOTOR_CHAIN * Math.min(4, chain)) * (this.autoMerging ? MOTOR_AUTO : 1);
		const prev = this.motorLv;
		this.motorLv = Math.min(FINAL_GEM, prev + gain);
		const lv = this.motorLv;
		if (this.overheatMs <= 0) this.heat = Math.max(0, this.heat - MERGE_COOL);
		const r = this.slotRect(slot), col = GEM_TYPES[type].color, n = this.autoMerging ? 5 : 9 + 2 * chain;
		for (let k = 0; k < n; k++) {
			const s0 = k === 0 ? 1.4 : Phaser.Math.FloatBetween(0.7, 1.1);
			const x0 = r.cx + Phaser.Math.Between(-18, 18), y0 = r.cy + Phaser.Math.Between(-14, 14);
			const dot = this.add.image(x0, y0, "leverSpark").setDepth(60).setScale(s0).setTint(col).setBlendMode(Phaser.BlendModes.ADD);
			const tx = W / 2 + Phaser.Math.Between(-55, 55), cx = (x0 + tx) / 2 + Phaser.Math.Between(-80, 80), cy = Math.min(y0, TIP_Y) - Phaser.Math.Between(10, 90);
			const p = { t: 0 };
			this.tweens.add({ targets: p, t: 1, delay: k * 28, duration: 360, ease: "Sine.easeIn",
				onUpdate: () => {
					const u = 1 - p.t, ty = TIP_Y - 70;
					dot.setPosition(u * u * x0 + 2 * u * p.t * cx + p.t * p.t * tx, u * u * y0 + 2 * u * p.t * cy + p.t * p.t * ty);
				},
				onComplete: () => dot.destroy() });
		}
		const auto = this.autoMerging;
		if (!auto) this.autoPush(r.cx, r.cy, col, chain);
		this.time.delayedCall(400, () => {
			this.motorShown = Math.max(this.motorShown, lv);
			this.bitPower.hit(col, auto ? 0.65 : 1);
			sfx.play("modSpawn");
			const cy = TIP_Y - 110;
			const glow = this.add.ellipse(W / 2, cy, 190, 260, col, 0.22).setDepth(11).setBlendMode(Phaser.BlendModes.ADD);
			this.tweens.add({ targets: glow, scale: 1.35, alpha: 0, duration: 420, ease: "Cubic.easeOut", onComplete: () => glow.destroy() });
			this.starFx.setParticleTint(col); this.starFx.explode(10, W / 2, cy);
			this.kickCabin(25);
		});
	}

	/** Nivel de fuerza de la broca: el motor (fusiones) más lo que suma o resta la gema del núcleo.
	 *  La gema final cuenta como la anterior: su destino es el láser. */
	private forceLv() {
		const c = this.tokens[CORE];
		if (!c) return this.motorLv;
		const d = Math.min(c.color, FINAL_GEM - 1) - this.motorLv - CORE_FORCE_REF;
		return Math.max(0, this.motorLv + CORE_FORCE * Phaser.Math.Clamp(d, -CORE_FORCE_MAX, CORE_FORCE_MAX));
	}

	/** Velocidad del pedal ahora mismo, en m/s. */
	private pedalMps(hardness: number) {
		return this.pedalV <= 0.01 ? 0 : (PEDAL_MIN_MPS + (PEDAL_MAX_MPS - PEDAL_MIN_MPS) * this.pedalV) / Math.sqrt(hardness);
	}

	// ---------- roca blindada ----------

	/** ¿Toca roca blindada en esta fila? Determinista: solo depende de la fila y del próximo jefe. */
	private hardAt(row: number, st: { nextBoss: number }) {
		if (this.world === 1 && row <= EARLY_BOSSES_W1[EARLY_BOSSES_W1.length - 1]) return HARD_W1.includes(row);
		return row >= ROCK_FROM && HARD_BEFORE.includes(st.nextBoss - row);
	}

	/** Nivel de motor esperado a esta altura del mundo. */
	private motorNeed(row: number) {
		const i = Math.min(HARD_TOP.length - 1, worldLevel(this.world));
		return Phaser.Math.Linear(i > 0 ? HARD_TOP[i - 1] : 0.6, HARD_TOP[i], Math.min(1, row / 900));
	}

	/** × vida de un jefe rojo según el motor del jugador (ver BOSS_REF). */
	private bossTough(row: number) {
		if (this.world === 1) return 1;
		return (BOSS_BASE[this.themeIdx()] ?? 1) * Phaser.Math.Clamp(Math.sqrt(corePower(this.motorLv - this.motorNeed(row) * BOSS_REF)), 1, BOSS_TOUGH_MAX);
	}

	/** Blindaje de un jefe en los mundos altos (ver LATE_FROM): 1 antes del mundo LATE_FROM. */
	private lateArmorFor(row: number, final: boolean) {
		const k = this.world >= LATE_FULL ? 1 : Phaser.Math.Clamp((this.world - LATE_FROM) / (LATE_FULL - LATE_FROM), 0, 1);
		if (k <= 0) return 1;
		const ex = Phaser.Math.Clamp(Math.sqrt(corePower(this.motorLv - this.motorNeed(row) * BOSS_REF)), 1, BOSS_TOUGH_MAX);
		return Math.pow(ex, (final ? LATE_EXP_FINAL : LATE_EXP) * k);
	}

	/** Placas con las que nace: según cuánto le falta al motor para este tramo (0 = la broca ya puede: la revienta). */
	private platesFor(row: number) {
		const n = Phaser.Math.Clamp(Math.ceil((this.motorNeed(row) - this.motorLv) / HARD_STEP), 0, this.world === 1 ? HARD_MAX : HARD_MAX_LATER);
		if (this.world === 1 && row === HARD_W1[0]) return 2;   // la primera siempre enseña
		return Math.max(n, row % 2);                            // con motor de sobra, más o menos la mitad igual trae una placa
	}

	private plateY(r: Rock, k: number) { return 30 + (r.plates! - 1 - k) * 34; }   // la última de la lista es la de arriba

	/** Quita las placas que ya no corresponden a la vida que queda. */
	private syncPlates(r: Rock, fx = true) {
		if (!r.plates || !r.plateImgs) return;
		const left = Math.max(0, Math.ceil(r.hp / r.maxHp * r.plates - 0.001));
		while (r.plateImgs.length > left) {
			const p = r.plateImgs.pop()!;
			if (!fx) { p.destroy(); continue; }
			sfx.play("rockSmash");
			p.setDepth(47);
			const dir = Math.random() < 0.5 ? -1 : 1;
			this.tweens.add({ targets: p, x: p.x + dir * Phaser.Math.Between(200, 280), duration: 700, ease: "Quad.easeOut" });
			this.tweens.add({ targets: p, angle: dir * 300, duration: 900 });
			this.tweens.add({ targets: p, y: p.y - 130, duration: 280, ease: "Quad.easeOut",
				onComplete: () => this.tweens.add({ targets: p, y: p.y + 420, alpha: 0, duration: 620, ease: "Quad.easeIn", onComplete: () => p.destroy() }) });
			this.sparkFx.explode(18, r.x, p.y);
			this.shakeCam(160, 0.006);
			this.recoil = -3 * DP;
		}
	}

	/** Cada frame: apoyado en una roca blindada, la manito señala la pareja; si no hay pareja, la roca suelta una gema gemela. */
	private updateHardRock(delta: number) {
		const r = this.blockingRock(), now = this.time.now;
		if (!r || !r.plates || !this.inContact(r)) { this.hardSince = 0; this.hardGiftT = 0; return; }
		if (this.hardSince === 0) { this.hardSince = now; this.hardHandAt = now + (this.ownMerges < 8 ? 700 : 3500); this.hardGiftT = HARD_GIFT_S - 0.4; }
		if (this.exiting || this.towing || this.laserDive || this.drag || this.hiddenSlots.size || this.autoMerge) return;
		const pair = this.tutMergePair(-1);
		if (!pair) {
			this.hardGiftT += delta / 1000;
			if (this.hardGiftT >= HARD_GIFT_S) { this.hardGiftT = 0; this.hardGift(r); }
			return;
		}
		if (now >= this.hardHandAt && now - this.lastInputAt > 900) {
			this.hardHandAt = now + 2600; this.tutHintAt = Math.max(this.tutHintAt, now + 1900);
			const a = this.slotRect(pair[0]);
			this.tapHand(a.cx, a.cy);
			const p = r.plateImgs?.[r.plateImgs.length - 1];
			if (p) this.tweens.add({ targets: p, scaleX: 1.12, scaleY: 1.2, duration: 130, yoyo: true, repeat: 1 });
		}
	}

	/** La roca blindada suelta una gema igual a la más baja del tablero: siempre queda una pareja para unir. */
	private hardGift(r: Rock) {
		const slot = this.tokens.slice(0, SLOTS).findIndex((t, i) => t === null && this.slotOpen[i] && !this.slotBlocked(i) && this.arriving[i] < 0.001);
		if (slot < 0) return;   // tablero lleno sin parejas: ya lo ayuda la trituradora (y la molienda sigue)
		const mine = this.tokens.slice(0, SLOTS).filter((t, i): t is Token => !!t && t.color < FINAL_GEM && this.slotOpen[i]).map(t => t.color);
		const type = mine.length ? Math.min(...mine) : 0;
		this.tokens[slot] = { color: type, charge: 0.5 };
		this.hiddenSlots.add(slot); this.updateSlots();
		const q = this.slotRect(slot), y0 = r.img.y + 20;
		const gem = this.add.image(r.x, y0, gemKey(type)).setScale(0.8).setDepth(48);
		sfx.play("bossDrop");
		this.tweens.add({ targets: gem, x: r.x + Phaser.Math.Between(-140, 140), y: y0 - 140, angle: 180, duration: 300, ease: "Cubic.easeOut",
			onComplete: () => this.tweens.add({ targets: gem, x: q.cx, y: q.cy, angle: 360, scale: GS, duration: 420, ease: "Cubic.easeIn",
				onComplete: () => {
					gem.destroy(); this.hiddenSlots.delete(slot); this.updateSlots();
					sfx.play("gem", type); this.starFx.explode(8, q.cx, q.cy);
				} }) });
	}

	/** Cada frame: el pedal. Lo que empuja lo sigue casi al instante. */
	private updateMergeLever(dt: number) {
		const busy = !this.leverLive || this.laserDive || this.mergeGate || this.exiting || this.towing || this.settingsOpen;
		const held = this.leverDrag;
		if (!busy && !this.leverDrag) {
			if (this.autoOn) this.autoPedal(dt);
			else if (this.throttle > PEDAL_TOP) {
				// la soltó en la zona de forzar: vuelve como un resorte al tope del pedal
				if (!this.leverSpring) { this.leverSpring = true; this.leverPos = this.throttle; sfx.play("leverOff"); }
				this.leverPos = Math.max(PEDAL_TOP, this.leverPos - LEVER_SPRING_RATE * dt);
				this.setThrottle(this.leverPos, true, true); this.placeHandle(this.leverPos);
			}
		}
		if (held || this.throttle <= PEDAL_TOP) this.leverSpring = false;
		this.forceK = !busy && held && this.drilling ? Phaser.Math.Clamp((this.throttle - PEDAL_TOP) / (1 - PEDAL_TOP), 0, 1) : 0;
		this.forcing = this.forceK > 0;
		if (this.forceK > 0.5) tut.mark("force");
		this.trackLever(dt);
		this.updateForceHint();
		const before = this.pedalV, pedal = Math.min(1, this.throttle / PEDAL_TOP);
		this.pedalV += (pedal - this.pedalV) * Math.min(1, dt * PEDAL_RESPONSE);
		// frenazo: vapor a los costados y la cabina se va hacia adelante
		if (before - pedal > 0.3 && this.drilling !== undefined && this.time.now > this.brakeFxAt && !busy) {
			this.brakeFxAt = this.time.now + 500;
			for (const sd of [-1, 1]) this.steamFx.explode(5, W / 2 + sd * 100, TIP_Y - 190);
			this.kickCabin(-45);
		}
	}

	/** "auto" prendido y nadie toca la palanca: sigue el nivel de las fusiones, que se queda un rato y después baja de a poco. */
	private autoPedal(dt: number) {
		if (this.time.now >= this.mergeHoldUntil && this.mergeLv > LEVER_FLOOR) this.mergeLv = Math.max(LEVER_FLOOR, this.mergeLv - LEVER_DECAY * dt);
		const to = this.drillBuffMs > 0 ? PEDAL_TOP : this.mergeLv;
		if (Math.abs(this.leverPos - this.throttle) > LEVER_STEP) this.leverPos = this.throttle;   // la movió otro (el jugador, el láser)
		if (Math.abs(to - this.leverPos) < 0.0001 && Math.abs(to - this.throttle) < LEVER_STEP) return;
		this.leverPos = to > this.leverPos ? Math.min(to, this.leverPos + LEVER_UP_RATE * dt) : Math.max(to, this.leverPos - LEVER_SPRING_RATE * dt);
		this.setThrottle(this.leverPos, true, true); this.placeHandle(this.leverPos);   // el mango va continuo (la potencia encaja de 5 en 5 %)
	}

	/** El jugador soltó la palanca (o prendió "auto"): se queda donde la dejó y de ahí la empuja la próxima fusión.
	 *  Si la soltó en la zona de forzar, vuelve como resorte al nivel que tenía por las fusiones. */
	private syncAutoPedal() {
		if (this.throttle > PEDAL_TOP) return;
		this.mergeLv = this.leverPos = this.throttle;
		this.mergeHoldUntil = this.time.now + MERGE_HOLD_MS;
	}

	/** "auto" prendido: chispas de la fusión van a la palanca y, al llegar, la empujan (cadena ×3 = a tope). */
	private autoPush(x0: number, y0: number, col: number, chain: number) {
		if (!this.autoOn) return;
		for (let k = 0; k < 5; k++) {
			const dot = this.add.image(x0, y0, "leverSpark").setDepth(60).setScale(k === 0 ? 1.3 : 0.8).setTint(col).setBlendMode(Phaser.BlendModes.ADD);
			const cx = (x0 + this.handle.x) / 2 + Phaser.Math.Between(-50, 50), cy = y0 - Phaser.Math.Between(60, 150), p = { t: 0 };
			this.tweens.add({ targets: p, t: 1, delay: k * 30, duration: LEVER_FLY_MS, ease: "Sine.easeIn",
				onUpdate: () => { const u = 1 - p.t; dot.setPosition(u * u * x0 + 2 * u * p.t * cx + p.t * p.t * this.handle.x, u * u * y0 + 2 * u * p.t * cy + p.t * p.t * this.handle.y); },
				onComplete: () => dot.destroy() });
		}
		this.time.delayedCall(LEVER_FLY_MS, () => {
			if (!this.autoOn || this.exiting) return;
			const lv = Math.max(LEVER_FLOOR, this.mergeLv) + MERGE_PUSH;
			this.mergeLv = Math.min(PEDAL_TOP, chain > 1 ? Math.max(lv, 0.55 + CHAIN_PUSH * (chain - 1)) : lv);
			this.mergeHoldUntil = this.time.now + MERGE_HOLD_MS;
			this.tweens.add({ targets: [this.handle, this.handleIcon], scaleX: 1.12, scaleY: 1.12, duration: 110, yoyo: true });
		});
	}

	/** Eventos: un gesto (arrastre) cuenta una vez como mover, y una vez como forzar si la aguantó arriba. */
	private trackLever(dt: number) {
		if (!this.leverDrag) { this.leverFrom = -1; this.leverMoved = false; this.forceHeld = 0; return; }
		if (this.leverFrom < 0) this.leverFrom = this.leverDragFrom;
		if (!this.leverMoved && Math.abs(this.throttle - this.leverFrom) >= LEVER_MOVE_MIN) { this.leverMoved = true; countLever("move"); }
		if (this.forceK <= 0 || this.forceHeld >= LEVER_FORCE_MIN) return;
		this.forceHeld += dt;
		if (this.forceHeld >= LEVER_FORCE_MIN) countLever("force");
	}

	/** Calor por forzar; con la broca diamante no calienta. Sin forzar, enfría. */
	private forceHeat(dt: number) {
		if (this.forceK > 0 && this.drillBuffMs <= 0) {
			this.heat += this.forceK / FORCE_HOT_S * upg.heat() * dt;
			if (this.heat >= 1) this.overheat();
		} else this.heat = Math.max(0, this.heat - COOL_RATE * dt);
	}

	/** Fuerza extra mientras la fuerza (choque y molienda). */
	private forceMul() { return 1 + FORCE_POWER * this.forceK; }

	/** Contra un jefe, a quien nunca la forzó: la manito empuja la palanca hasta arriba. */
	private updateForceHint() {
		const r = this.blockingRock(), now = this.time.now;
		if (tut.done("force") || this.forceHints >= FORCE_HINT_MAX || !r || !r.red || !this.inContact(r)) { this.forceHintAt = 0; return; }
		if (this.forceHintAt === 0) { this.forceHintAt = now + FORCE_HINT_MS; return; }
		if (now < this.forceHintAt || now < this.tutHintAt || now - this.lastInputAt < 1200 || this.leverDrag || this.drag || this.autoMerge || this.laserDive || this.heat > 0.4) return;
		this.forceHints++;
		this.forceHintAt = now + 5000; this.tutHintAt = now + 1900;
		const cx = LEVER_X + LEVER_W / 2;
		this.dragHand(cx, this.handle.y, cx, this.leverY(1) + HANDLE_H / 2);
	}

	/** Jefe rojo apoyado en el taladro que ya se puso verde (se le puede dar con todo). */
	private greenBoss(): Rock | null {
		const r = this.blockingRock();
		return r && r.red && r.green && r.hp > 0 && this.inContact(r) ? r : null;
	}

	/** El jefe se puso verde: las primeras veces la palanca sube sola a fondo para enseñarlo. */
	private onBossGreen(r: Rock) {
		this.greenHandAt = this.time.now + 900;
		const n = [0, 1, 2].filter(i => tut.done(`greenAuto${i}` as TutStep)).length;
		if (!this.autoOn || n >= GREEN_AUTO_TIMES || this.throttle >= 1) return;
		if (this.laserDive || this.mergeGate || this.exiting || this.towing || this.leverDrag || !this.inContact(r)) return;
		tut.mark(`greenAuto${n}` as TutStep);
		this.startAutoLever(true);
	}

	/** Cada frame: manito que empuja la palanca arriba contra el jefe verde, y golpe grande al llegar a fondo. */
	private updateGreenBoss() {
		const r = this.greenBoss();
		if (!r) return;
		const now = this.time.now;
		if (this.throttle >= LEVER_MAX_RED && this.greenSlamRock !== r && !this.autoUp) {
			this.greenSlamRock = r;
			this.greenSlam(r);
		} else if (this.throttle < LEVER_MAX_RED && !this.autoUp && now >= this.greenHandAt && !this.leverDrag) {
			this.greenHandAt = now + GREEN_HAND_EVERY;
			const cx = LEVER_X + LEVER_W / 2;
			this.dragHand(cx, this.handle.y, cx, this.leverY(1) + HANDLE_H / 2);
		}
	}

	/** A fondo contra el jefe verde: destello grande, onda verde y un buen golpe. */
	private greenSlam(r: Rock) {
		const tx = r.x, ty = r.img.y + r.img.displayHeight * 0.45;
		const flash = this.add.circle(tx, ty, 90, 0xffffff, 0.95).setDepth(48).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: flash, scale: 3.2, alpha: 0, duration: 380, ease: "Cubic.easeOut", onComplete: () => flash.destroy() });
		for (let i = 0; i < 2; i++) {
			const ring = this.add.circle(tx, ty, 70).setStrokeStyle(8, 0x7dff8a, 1).setDepth(48);
			this.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 520, delay: i * 140, onComplete: () => ring.destroy() });
		}
		this.starFx.setParticleTint(0x7dff8a);
		this.starFx.explode(18, tx, ty);
		sfx.play("weakHit");
		this.kickCabin(30);
		this.damageRock(r, GREEN_SLAM, 0x7dff8a);   // ya tiembla la cámara (shakeCam 0,005, sin grietas)
	}

	/** Broca diamante activada: la palanca sube sola al máximo (con el mismo marco celeste, flecha hacia arriba). */
	private startAutoRaise() {
		if (!this.autoOn || this.laserDive || this.mergeGate || this.exiting || this.towing || this.leverDrag) return;
		this.buffRaised = true;
		if (this.throttle >= 1) return;
		this.startAutoLever(true);
	}

	private startAutoLever(up = false, upTo = 1) {
		this.autoUp = up;
		this.autoUpTo = upTo;
		this.autoLv = this.throttle;
		sfx.play("lever", up ? 1 : AUTO_TARGET);
		this.autoArrow?.destroy(); this.autoGlow?.destroy();
		this.autoGlow = this.add.rectangle(LEVER_X + LEVER_W / 2, this.handle.y, LEVER_W + 14, HANDLE_H + 14, 0x7ff6ff, 0.22)
			.setRounded(22).setStrokeStyle(8, 0x7ff6ff, 1).setDepth(32.5);
		this.autoArrow = this.glyph(LEVER_X + LEVER_W / 2, this.handle.y + (up ? -1 : 1) * (HANDLE_H / 2 + 22), up ? "icoUp" : "icoDown", 0x7ff6ff, 46).setDepth(40);
	}

	private stopAutoLever() {
		this.autoLv = -1;
		this.autoUp = false;
		this.autoArrow?.destroy(); this.autoArrow = undefined;
		if (this.autoGlow) { const g = this.autoGlow; this.autoGlow = undefined;
			this.tweens.add({ targets: g, alpha: 0, scaleX: 1.15, scaleY: 1.15, duration: 300, onComplete: () => g.destroy() }); }
	}

	/** Pone el mango (y su texto, ícono y sombra) a la altura de la potencia t. */
	private placeHandle(t: number) {
		const y = this.leverY(t) + HANDLE_H / 2;
		this.handle.setY(y);
		this.handleText.setY(y + 22);
		this.handleIcon.setY(y);
		this.handleShadow.setY(y + 6);
	}

	private setThrottle(t: number, auto = false, quiet = false) {
		if (this.laserDive && !auto) return;   // disparando el láser: la palanca se mueve sola
		if (this.mergeGate && !auto) return;   // 1.ª partida: primero hay que unir las gemas
		// redondeo a 2 decimales: 12 × 0,05 da 0,6000000000000001 en JS y la "zona segura" (60 %) calentaba contra los jefes
		t = Phaser.Math.Clamp(Math.round(Math.round(t / LEVER_STEP) * LEVER_STEP * 100) / 100, 0, 1);
		if (t < 0.08) t = 0;
		const changed = t !== this.throttle;
		this.throttle = t;
		if (t > 0) this.lastThrottle = t;
		this.drilling = t > 0;

		this.placeHandle(t);
		this.handleIcon.setAlpha(t === 0 ? 0.6 : 1);
		if (t > 0 && !auto) { this.stopLeverHint(); tut.mark("power"); }
		this.handle.setTint(t === 0 ? 0x8c8c8c : t >= 0.8 ? 0xffffff : 0xe2e2e2);
		// Pat (18 dic): "drill power" (es la potencia de giro de la broca, no la velocidad)
		this.handleText.setText(t === 0 ? "off" : "drill\npower")   // sin %: la altura de la palanca ya lo dice
			.setFontSize(fs(t === 0 ? 32 : 22)).setLineSpacing(-8).setAlpha(t === 0 ? 0.7 : 1);
		if (changed && t === 0) this.shakeCam(80, 0.002);
		if (changed && !quiet) sfx.play(t === 0 ? "leverOff" : "lever", t);
	}

	// =====================================================================
	// Terreno
	// =====================================================================

	private fillChunk(chunk: Chunk) {
		for (let r = 0; r < ROWS; r++) {
			const row = chunk.startRow + r;
			if (row < 0) continue;
			for (let c = -SIDE_COLS; c < COLS + SIDE_COLS; c++) chunk.layer.putTileAt(this.tileFor(row, c, row < this.dugRows), c + SIDE_COLS, r);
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
			if (isDepthMilestone(this.dugRows)) poki.measure("depth", `w${this.world}-${this.dugRows}m`, "reached");
		}
	}

	private carveRow(row: number) {
		const chunk = this.chunks.find(ch => row >= ch.startRow && row < ch.startRow + ROWS);
		if (chunk) {
			for (let c = SHAFT_L; c <= SHAFT_R; c++) chunk.layer.putTileAt(this.tileFor(row, c, true), c + SIDE_COLS, row - chunk.startRow);
		}
		for (const g of this.worldGems.filter(g => g.row === row)) this.collectGem(g);
		for (const b of this.worldBugs.filter(b => b.row === row)) {
			if (!this.laserDive) { this.collectBug(b); continue; }
			this.worldBugs = this.worldBugs.filter(x => x !== b);   // el láser los barre
			this.burstFx.setParticleTint(0x9dff6b); this.burstFx.explode(8, b.img.x, b.img.y); b.img.destroy();
		}

	}

	// =====================================================================
	// MATCH: gemas → casilleros → fusión → núcleo
	// =====================================================================

	private slotRect(i: number) {
		if (i === CORE) {
			const w = CORE_BOX.w - CORE_PAD * 2, h = CORE_BOX.h - CORE_PAD * 2, x = CORE_BOX.x + CORE_PAD, y = CORE_BOX.y + CORE_PAD;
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

	/** Candados: los que ya puedes pagar laten con un marco dorado y su precio se pone verde;
	 *  los demás muestran una barrita que se llena con las monedas (sin números). */
	private updateLocks(time: number) {
		const g = this.lockGlowG;
		g?.clear();
		if (this.bossLock < 0 && !this.bossLockWait && this.lastLock() >= 0) {
			this.bossLockWait = true;
			this.time.delayedCall(BOSS_LOCK_DELAY, () => {
				this.bossLockWait = false;
				const i = this.lastLock();
				if (i >= 0 && i !== this.lockBreaking) this.makeBossLock(i, true);
			});
		}
		this.updateLockSpot(time);
		for (let i = 0; i < SLOTS; i++) {
			if (this.slotOpen[i]) { if (this.lockPlates[i]?.visible && !this.tweens.isTweening(this.lockPlates[i])) this.lockPlates[i].setVisible(false); continue; }
			if (i === this.lockBreaking) continue;
			const price = this.lockPrice(i);
			const can = this.coins >= price;
			this.lockTexts[i].setColor(can ? "#9dff6b" : "#e6e9ec");
			this.lockCoins[i].setAlpha(can ? 1 : 0.6);
			this.lockImgs[i].setScale(can ? 1.08 + 0.12 * Math.sin(time / 140 + i) : 1).setAlpha(can ? 1 : 0.75);
			this.lockImgs[i].setAngle(can ? 6 * Math.sin(time / 90 + i) * Math.max(0, Math.sin(time / 700 + i)) : 0);
			const boss = i === this.bossLock;
			if (boss) {
				// calavera: late siempre (más si ya se puede pagar) y se sacude cada tanto, como si quisiera salir
				const pop = Phaser.Math.Easing.Back.Out(Phaser.Math.Clamp((time - this.bossLockAt) / BOSS_LOCK_POP, 0, 1));
				this.lockImgs[i].setScale(BOSS_LOCK_SCALE * pop * (1 + (can ? 0.1 : 0.05) * Math.sin(time / (can ? 140 : 260)))).setAlpha(1);
				this.lockImgs[i].setAngle(9 * Math.sin(time / 45) * Math.max(0, Math.sin(time / 420) - 0.7) / 0.3);
			}
			if (this.lockSpot >= 0 && can) {   // hay uno destacado: este no compite (o es el destacado y lo tapa su placa)
				this.lockImgs[i].setScale(1).setAngle(0);
				this.lockCanPrev[i] = true;
				continue;
			}
			if (!g) continue;
			const r = this.slotRect(i);
			if (boss) {
				const k = 0.5 + 0.5 * Math.sin(time / 260);
				g.fillStyle(0xff3b2f, 0.1 + 0.14 * k); g.fillCircle(r.cx, r.cy - 10, 30 + 4 * k);
				if (!can) {
					g.lineStyle(7, 0xff3b2f, 0.12 + 0.2 * k); g.strokeRoundedRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 10);
					g.lineStyle(3, 0xff5a4a, 0.55 + 0.45 * k); g.strokeRoundedRect(r.x, r.y, r.w, r.h, 8);
				}
			}
			if (can) {
				// marco dorado que late + brillo que recorre la placa
				const k = 0.5 + 0.5 * Math.sin(time / 200 + i);
				g.lineStyle(7, 0xf2c94c, 0.18 + 0.22 * k); g.strokeRoundedRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 10);
				g.lineStyle(3, 0xffe08a, 0.65 + 0.35 * k); g.strokeRoundedRect(r.x, r.y, r.w, r.h, 8);
				const sweep = ((time / 1400 + i * 0.37) % 1.6) - 0.3;   // franja diagonal de luz, pasa y espera
				if (sweep > 0 && sweep < 1) {
					const sx = r.x + 6 + (r.w - 18) * sweep;
					g.fillStyle(0xffffff, 0.13);
					g.fillTriangle(sx, r.y + 5, sx + 12, r.y + 5, sx + 4, r.y + r.h - 6);
					g.fillTriangle(sx, r.y + 5, sx + 4, r.y + r.h - 6, sx - 8, r.y + r.h - 6);
				}
				if (Math.random() < 0.03) { this.starFx.setParticleTint(0xffe08a); this.starFx.explode(1, r.x + Math.random() * r.w, r.y + Math.random() * r.h); }
				if (!this.lockCanPrev[i]) {   // recién alcanza: destello para que se note
					this.tapHint(r.cx, r.cy, 0xf2c94c);
					this.starFx.setParticleTint(0xf2c94c); this.starFx.explode(8, r.cx, r.cy);
				}
			} else {
				// barrita de monedas: cuánto falta para poder pagarlo
				const bw = r.w - 22, bx = r.x + 11, by = r.y + r.h - 11;
				const f = Phaser.Math.Clamp(this.coins / price, 0, 1);
				g.fillStyle(0x0a0e14, 0.9); g.fillRoundedRect(bx - 1, by - 1, bw + 2, 7, 3);
				if (f > 0.02) { g.fillStyle(0xf2c94c, 1); g.fillRoundedRect(bx, by, Math.max(4, bw * f), 5, 2); g.fillStyle(0xffe08a, 1); g.fillRect(bx + 2, by + 1, Math.max(0, bw * f - 4), 1); }
			}
			this.lockCanPrev[i] = can;
		}
	}

	/** Mundo 1, hasta la primera compra: el candado comprable más barato (o -1). La calavera ya se destaca sola. */
	private firstLockToBuy() {
		if (this.world !== LOCK_SPOT_WORLD || tut.done("lock") || !tut.done("merge")) return -1;
		if (this.mergeGate || this.introDemo || this.exiting || this.towing) return -1;
		const i = this.cheapestAffordableLock();
		return i === this.bossLock ? -1 : i;
	}

	/** Placa dorada del primer candado: se arma una vez y se mueve al casillero que toque. */
	private buildLockSpot() {
		const r = this.slotRect(0), w = r.w, h = r.h;
		const glow = this.add.image(0, 0, "softGlow").setTint(0xffc93c).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(w * 2.3, h * 2.3);
		this.lockSpotRays = this.add.image(0, 0, "rays").setTint(0xffe08a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.75);
		const g = this.add.graphics();
		g.fillStyle(0x3a2400, 1); g.fillRoundedRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 8, 11);     // borde oscuro
		g.fillStyle(0xfff2b8, 1); g.fillRoundedRect(-w / 2, -h / 2, w, h, 9);                       // filo de luz
		g.fillStyle(0xb87412, 1); g.fillRoundedRect(-w / 2 + 3, -h / 2 + 4, w - 6, h - 6, 7);       // sombra abajo
		g.fillStyle(0xf5b426, 1); g.fillRoundedRect(-w / 2 + 3, -h / 2 + 4, w - 6, h - 12, 7);      // cara dorada
		g.fillStyle(0xffd866, 1); g.fillRoundedRect(-w / 2 + 7, -h / 2 + 8, w - 14, h * 0.3, 5);    // brillo
		g.fillStyle(0x3a2400, 0.85); g.fillRoundedRect(-w / 2 + 9, 15, w - 18, 26, 8);              // fondo del precio
		const lock = this.add.image(0, -13, "lock").setScale(1.25);
		const coin = this.add.image(-15, 28, "coin").setScale(0.85);
		this.lockSpotText = this.add.text(-2, 28, "", {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(18), color: "#ffffff", stroke: "#0a0e14", strokeThickness: 4
		}).setOrigin(0, 0.5);
		this.lockSpotBox = this.add.container(r.cx, r.cy, [glow, this.lockSpotRays, g, lock, coin, this.lockSpotText]).setDepth(33.6).setVisible(false);
	}

	/** Cada frame: elige el candado a destacar y anima su placa (rayos que giran, latido y un salto cada tanto). */
	private updateLockSpot(time: number) {
		const i = this.firstLockToBuy();
		if (i !== this.lockSpot) {
			this.lockSpot = i;
			this.lockSpotBox.setVisible(i >= 0);
			if (i >= 0) {
				this.lockSpotAt = time;
				this.lockSpotText.setText(fmtPrice(this.lockPrice(i)));
				this.lockHintAt = 0;
				this.lockCoinTrail(i);
				if (!this.lockSpotSeen) { this.lockSpotSeen = true; poki.measure("lock", "first", "visible"); }
			}
		}
		if (i < 0) return;
		const r = this.slotRect(i), age = time - this.lockSpotAt;
		const pop = Phaser.Math.Easing.Back.Out(Phaser.Math.Clamp(age / 350, 0, 1));
		const hop = Math.max(0, Math.sin((age % LOCK_SPOT_HOP) / (LOCK_SPOT_HOP * 0.4) * Math.PI)) * (age % LOCK_SPOT_HOP < LOCK_SPOT_HOP * 0.4 ? 1 : 0);
		this.lockSpotBox.setPosition(r.cx, r.cy - 12 * hop).setScale(pop * (1.08 + 0.06 * Math.sin(time / 160)));
		this.lockSpotBox.setAngle(5 * hop * Math.sin(time / 40));
		this.lockSpotRays.setAngle(time / 25);
	}

	/** Estela de luz del contador de monedas al candado: "tus monedas sirven para esto" (sin gastarlas). */
	private lockCoinTrail(i: number) {
		const r = this.slotRect(i), x0 = this.coinIcon.x, y0 = this.coinIcon.y;
		this.tweens.killTweensOf(this.coinIcon);
		this.coinIcon.setScale(1);
		this.tweens.add({ targets: this.coinIcon, scale: 1.5, duration: 160, yoyo: true, repeat: 1 });
		const bend = x0 < r.cx ? -90 : 90;
		for (let k = 0; k < 9; k++) {
			const s = this.add.image(x0, y0, "softGlow").setTint(k ? 0xffd23f : 0xffffff).setBlendMode(Phaser.BlendModes.ADD).setDepth(46).setScale(0.75 - k * 0.055).setAlpha(0);
			this.tweens.addCounter({
				from: 0, to: 1, duration: 620, delay: 120 + k * 32, ease: "Sine.easeInOut",
				onUpdate: tw => {
					const t = tw.getValue() ?? 0;
					s.setAlpha(1 - k * 0.09).setPosition(x0 + (r.cx - x0) * t + bend * Math.sin(t * Math.PI), y0 + (r.cy - y0) * t);
				},
				onComplete: () => {
					s.destroy();
					if (k || this.lockSpot !== i) return;
					this.starFx.setParticleTint(0xffd23f); this.starFx.explode(12, r.cx, r.cy);
					const ring = this.add.circle(r.cx, r.cy, 34).setStrokeStyle(6, 0xffe08a, 1).setDepth(36);
					this.tweens.add({ targets: ring, scale: 2.6, alpha: 0, duration: 480, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
				}
			});
		}
	}

	/** El único casillero que sigue cerrado, o -1 si quedan varios (o ninguno). */
	private lastLock() {
		const i = this.slotOpen.indexOf(false);
		return i >= 0 && this.slotOpen.indexOf(false, i + 1) < 0 ? i : -1;
	}

	/** El último candado se convierte en la calavera del guardián (placa roja): abrirlo es lo que lo llama. */
	private makeBossLock(i: number, fx: boolean) {
		this.bossLock = i;
		this.bossLockAt = fx ? this.time.now : -BOSS_LOCK_POP;
		const r = this.slotRect(i), plate = this.lockPlates[i];
		plate.clear();
		this.drawLockPlate(plate, -r.w / 2, -r.h / 2, r.w, r.h, true);
		this.lockImgs[i].setTexture("skullIcon");
		if (!fx) return;
		this.lockImgs[i].setScale(0);
		const flash = this.add.rectangle(r.cx, r.cy, r.w, r.h, 0xff3b2f, 0.85).setDepth(35);
		this.tweens.add({ targets: flash, alpha: 0, duration: 400, onComplete: () => flash.destroy() });
		for (const [delay, scale] of [[0, 2.2], [140, 3]]) {
			const ring = this.add.circle(r.cx, r.cy, 30).setStrokeStyle(5, 0xff3b2f, 1).setDepth(36);
			this.tweens.add({ targets: ring, scale, alpha: 0, delay, duration: 550, onComplete: () => ring.destroy() });
		}
		this.burstFx.setParticleTint(0x8e969f); this.burstFx.explode(10, r.cx, r.cy);
		this.starFx.setParticleTint(0xff5a4a); this.starFx.explode(14, r.cx, r.cy);
		this.shakeCam(180, 0.005);
		sfx.play("bossSummon");
	}

	/** Al abrir el último candado, la calavera salta y vuela al minimapa: ahí es donde espera el guardián. */
	private flyBossSkull(skull: Phaser.GameObjects.Image) {
		skull.setDepth(66).setAlpha(1).setAngle(0);
		this.tweens.add({ targets: skull, y: skull.y - 50, scale: BOSS_LOCK_SCALE * 1.9, duration: 320, ease: "Back.easeOut", onComplete: () => {
			const x0 = skull.x, y0 = skull.y, s0 = skull.scale;
			this.tweens.addCounter({ from: 0, to: 1, delay: 180, duration: 520, ease: "Cubic.easeIn",
				onUpdate: tw => {   // la meta se mueve con el taladro: se sigue cada cuadro
					const k = tw.getValue() ?? 0;
					skull.setPosition(Phaser.Math.Linear(x0, this.miniSkull.x, k), Phaser.Math.Linear(y0, this.miniSkull.y, k)).setScale(Phaser.Math.Linear(s0, 1.3, k));
				},
				onComplete: () => {
					skull.setVisible(false);
					this.skullFlying = false;
					const ring = this.add.circle(skull.x, skull.y, 16).setStrokeStyle(4, 0xff3b2f, 1).setDepth(66);
					this.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 450, onComplete: () => ring.destroy() });
					this.starFx.setParticleTint(0xff5a4a); this.starFx.explode(10, skull.x, skull.y);
				} });
		} });
	}

	/** Cuenta el tiempo excavando; al llegar a la meta, el candado más barato se rompe solo (regalo). */
	private tickFreeLock(delta: number) {
		if (this.lockBreaking >= 0 || this.exiting || this.towing || !tut.done("merge")) return;
		this.freeLockMs += delta;
		if (this.freeLockMs < this.freeLockGoal || this.alertLevel > 0.2) return;   // con jefe cerca, espera
		this.freeLockMs = 0;
		this.freeLockGoal = Phaser.Math.Between(FREE_LOCK_MIN, FREE_LOCK_MAX);
		const best = this.cheapestLock();
		if (best >= 0) this.breakLockFree(best);
	}

	/** El candado cerrado más barato, alcance o no el dinero (-1 = ninguno). */
	private cheapestLock() {
		let best = -1;
		for (let i = 0; i < SLOTS; i++) {
			if (this.slotOpen[i]) continue;
			if (best < 0 || this.lockPrice(i) < this.lockPrice(best)) best = i;
		}
		return best;
	}

	/** Premio de un jefe rojo: una chispa dorada vuela desde el jefe hasta el candado más barato y lo rompe gratis. */
	private bossBreaksLock(x: number, y: number, wait: number) {
		this.time.delayedCall(wait, () => {
			if (this.exiting || this.towing) return;
			if (this.lockBreaking >= 0) { this.bossBreaksLock(x, y, 400); return; }   // de a uno
			const i = this.cheapestLock();
			if (i < 0 || this.lastLock() >= 0) return;   // el último no lo regala un jefe
			this.freeLockGoal = Math.max(this.freeLockGoal, this.freeLockMs + BOSS_LOCK_APART);
			this.lockBreaking = i;       // reservado: nadie lo compra mientras llega la chispa
			this.lockCanPrev[i] = false;
			const r = this.slotRect(i);
			const orb = this.add.image(x, y, "softGlow").setTint(0xffd45e).setBlendMode(Phaser.BlendModes.ADD).setDepth(63).setScale(0.2);
			sfx.play("coin");
			this.tweens.add({ targets: orb, scale: 0.8, duration: 160, ease: "Back.easeOut" });
			this.tweens.add({ targets: orb, x: r.cx, y: r.cy, delay: 120, duration: BOSS_LOCK_FLY, ease: "Cubic.easeIn",
				onUpdate: () => { this.starFx.setParticleTint(0xffe08a); this.starFx.explode(1, orb.x, orb.y); },
				onComplete: () => {
					orb.destroy();
					this.starFx.setParticleTint(0xffe08a); this.starFx.explode(14, r.cx, r.cy);
					poki.measure("lock", `w${this.world}-${i}`, "gift");
					this.breakLockFree(i);
				} });
		});
	}

	/** Regalo: la placa tiembla, se agrieta en tres golpes y estalla en pedazos; el casillero queda abierto gratis. */
	private breakLockFree(i: number) {
		this.lockBreaking = i;
		const r = this.slotRect(i);
		const plate = this.lockPlates[i], lock = this.lockImgs[i];
		const cracks = this.add.graphics({ x: r.cx, y: r.cy }).setDepth(30.3);
		const glow = this.add.rectangle(r.cx, r.cy, r.w, r.h, 0xffe08a, 0).setDepth(30.25);
		lock.setScale(1).setAngle(0);
		// grietas que salen de un punto, más largas en cada golpe
		const ox = Phaser.Math.Between(-8, 8), oy = Phaser.Math.Between(-6, 6);
		const dirs = [-2.6, -1.4, -0.3, 0.7, 1.9, 2.9].map(a => a + Math.random() * 0.4);
		const crackStep = (n: number) => {
			cracks.clear();
			const len = [0.35, 0.65, 1][n] * Math.min(r.w, r.h) * 0.62;
			for (const [k, a] of dirs.entries()) {
				if (n === 0 && k % 2) continue;
				let x = ox, y = oy;
				const pts = [{ x, y }];
				for (let s = 1; s <= 4; s++) {
					const aa = a + (s % 2 ? 0.35 : -0.35) * (k % 2 ? 1 : -1);
					x += Math.cos(aa) * len / 4; y += Math.sin(aa) * len / 4;
					pts.push({ x: Phaser.Math.Clamp(x, -r.w / 2 + 3, r.w / 2 - 3), y: Phaser.Math.Clamp(y, -r.h / 2 + 3, r.h / 2 - 3) });
				}
				const line = (w: number, c: number, al: number) => {
					cracks.lineStyle(w, c, al); cracks.beginPath(); cracks.moveTo(pts[0].x, pts[0].y);
					for (const q of pts.slice(1)) cracks.lineTo(q.x, q.y);
					cracks.strokePath();
				};
				line(4, 0xffe08a, 0.35); line(2, 0x0a0e14, 1);
			}
			glow.setFillStyle(0xffe08a, 0.12 + n * 0.08);
			this.tweens.add({ targets: [plate, cracks, glow], x: `+=${n % 2 ? -5 : 5}`, duration: 45, yoyo: true, repeat: 3 });
			this.tweens.add({ targets: lock, angle: { from: -14, to: 14 }, duration: 60, yoyo: true, repeat: 2, onComplete: () => lock.setAngle(0) });
			this.burstFx.setParticleTint(0x8e969f); this.burstFx.explode(4 + n * 3, r.cx + ox, r.cy + oy);
			sfx.play("rockHit", 0.4 + n * 0.25);
		};
		// aviso: brillo dorado alrededor antes del primer golpe
		this.tapHint(r.cx, r.cy, 0xf2c94c);
		[350, 950, 1550].forEach((t, n) => this.time.delayedCall(t, () => crackStep(n)));
		this.time.delayedCall(2150, () => {
			this.slotOpen[i] = true;
			this.lockBreaking = -1;
			this.lockTexts[i].setVisible(false); this.lockCoins[i].setVisible(false);
			plate.setVisible(false); cracks.destroy(); glow.destroy();
			// pedazos de la placa que salen volando
			for (let k = 0; k < 10; k++) {
				const sx = r.x + (k % 4 + 0.5) * r.w / 4, sy = r.y + (Math.floor(k / 4) + 0.5) * r.h / 3;
				const sw = Phaser.Math.Between(10, 20), sh = Phaser.Math.Between(8, 16);
				const shard = this.add.graphics({ x: sx, y: sy }).setDepth(36);
				shard.fillStyle(0x23272d, 1); shard.fillTriangle(-sw / 2, -sh / 2 + 2, sw / 2, -sh / 2, 0, sh / 2 + 2);
				shard.fillStyle(0x3b4149, 1); shard.fillTriangle(-sw / 2, -sh / 2, sw / 2, -sh / 2, 0, sh / 2);
				shard.fillStyle(0x8e969f, 1); shard.fillRect(-sw / 2 + 2, -sh / 2, sw - 6, 2);
				const dx = (sx - r.cx) * 2.2 + Phaser.Math.Between(-30, 30);
				this.tweens.add({ targets: shard, x: sx + dx, duration: 650, ease: "Quad.easeOut" });
				this.tweens.add({ targets: shard, y: sy - Phaser.Math.Between(30, 70), duration: 220, ease: "Quad.easeOut",
					onComplete: () => this.tweens.add({ targets: shard, y: sy + 140, alpha: 0, duration: 430, ease: "Quad.easeIn", onComplete: () => shard.destroy() }) });
				this.tweens.add({ targets: shard, angle: Phaser.Math.Between(-300, 300), duration: 650 });
			}
			this.tweens.killTweensOf(lock);
			if (i === this.bossLock) { this.skullFlying = true; this.flyBossSkull(lock); }
			else this.tweens.add({ targets: lock, y: lock.y - 60, alpha: 0, angle: 360, scale: 1.7, duration: 650, ease: "Cubic.easeOut", onComplete: () => lock.setVisible(false) });
			const flashR = this.add.rectangle(r.cx, r.cy, r.w, r.h, 0xffffff, 0.8).setDepth(35);
			this.tweens.add({ targets: flashR, alpha: 0, duration: 300, onComplete: () => flashR.destroy() });
			for (const [d, s] of [[0, 2.4], [120, 3.2]]) {
				const ring = this.add.circle(r.cx, r.cy, 30).setStrokeStyle(5, 0xf2c94c, 1).setDepth(36);
				this.tweens.add({ targets: ring, scale: s, alpha: 0, delay: d, duration: 550, onComplete: () => ring.destroy() });
			}
			this.starFx.setParticleTint(0xf2c94c); this.starFx.explode(22, r.cx, r.cy);
			this.shakeCam(180, 0.006);
			sfx.play("rockBreak"); sfx.play("unlock");
			this.lockGem(i, 300);
		});
	}

	/** Tocar un candado: si alcanzan las monedas, se paga y se abre. */
	private tryBuySlot(i: number) {
		const price = this.lockPrice(i);
		if (this.coins < price) {
			const lock = this.lockImgs[i];
			this.iconPop(lock.x, lock.y - 40, "✕", "#ff6b5e", 30);
			const c = this.add.image(lock.x, lock.y - 40, "coin").setDepth(84).setScale(0.8);
			this.tweens.add({ targets: c, alpha: 0, y: c.y - 40, delay: 500, duration: 400, onComplete: () => c.destroy() });
			this.lockTexts[i].setColor("#ff6b5e");
			sfx.play("locked");
			this.tweens.add({ targets: lock, x: lock.x + 6, duration: 50, yoyo: true, repeat: 3 });
			return;
		}
		this.coins -= price;
		this.slotOpen[i] = true;
		if (i === this.bossLock) this.skullFlying = true;
		tut.mark("lock");
		poki.measure("lock", `w${this.world}-${i}`, "buy");
		sfx.play("pay");
		const r = this.slotRect(i);
		// las monedas "pagan": vuelan del HUD al candado
		for (let k = 0; k < Math.min(price, 12); k++) {
			const c = this.add.image(this.coinIcon.x, this.coinIcon.y, "coin").setDepth(46).setScale(0.8);
			this.tweens.add({ targets: c, x: r.cx, y: r.cy, duration: 380, delay: k * 35, ease: "Cubic.easeIn", onComplete: () => c.destroy() });
		}
		const delay = Math.min(price, 12) * 35 + 300;
		this.time.delayedCall(delay, () => {
			const lock = this.lockImgs[i];
			this.lockTexts[i].setVisible(false);
			this.lockCoins[i].setVisible(false);
			const plate = this.lockPlates[i];
			// la tapa se desprende: salta un poco, gira y cae desvaneciéndose, dejando el hueco oscuro
			if (plate) {
				plate.setDepth(35.5);
				this.tweens.add({ targets: plate, y: plate.y - 14, scale: 1.06, duration: 120, ease: "Quad.easeOut",
					onComplete: () => this.tweens.add({ targets: plate, y: plate.y + 90, angle: i % 2 ? -18 : 18, alpha: 0, scale: 0.9,
						duration: 420, ease: "Quad.easeIn", onComplete: () => plate.setVisible(false) }) });
			}
			this.tweens.killTweensOf(lock);
			if (i === this.bossLock) this.flyBossSkull(lock);
			else this.tweens.add({
				targets: lock, y: lock.y - 40, alpha: 0, angle: 30, scale: 1.5, duration: 450, ease: "Cubic.easeOut",
				onComplete: () => lock.setVisible(false)
			});
			const ring = this.add.circle(r.cx, r.cy, 30).setStrokeStyle(5, 0xf2c94c, 1).setDepth(36);
			this.tweens.add({ targets: ring, scale: 2.2, alpha: 0, duration: 450, onComplete: () => ring.destroy() });
			this.starFx.setParticleTint(0xf2c94c);
			this.starFx.explode(10, r.cx, r.cy);
			this.shakeCam(100, 0.003);
			sfx.play("unlock");
			this.lockGem(i, 260);
		});
	}

	/** Al abrir un casillero queda una gema: igual a la más baja del tablero (par para fusionar) o una básica. */
	private lockGem(i: number, delay = 0) {
		if (this.tokens[i]) return;
		let type = -1;
		for (let k = 0; k < SLOTS; k++) {
			const t = this.tokens[k];
			if (t && k !== i && t.color < FINAL_GEM && (type < 0 || t.color < type)) type = t.color;
		}
		if (type < 0) type = 0;
		this.tokens[i] = { color: type, charge: 1 };
		this.arriving[i] += 1;
		const r = this.slotRect(i);
		const glow = this.add.image(r.cx, r.cy, "softGlow").setTint(lvColor(type)).setBlendMode(Phaser.BlendModes.ADD).setDepth(39).setScale(0).setAlpha(0.9);
		const img = this.add.image(r.cx, r.cy, gemKey(type)).setDepth(40).setScale(0);
		this.tweens.add({ targets: glow, scale: 1.1, alpha: 0, delay, duration: 600, ease: "Cubic.easeOut", onComplete: () => glow.destroy() });
		this.tweens.add({
			targets: img, scale: GS * 1.35, delay, duration: 260, ease: "Back.easeOut",
			onStart: () => { this.starFx.setParticleTint(lvColor(type)); this.starFx.explode(8, r.cx, r.cy); },
			onComplete: () => this.tweens.add({ targets: img, scale: GS, duration: 140, onComplete: () => {
				img.destroy();
				this.arriving[i] = Math.max(0, this.arriving[i] - 1);
				sfx.play("gem", type);
				this.updateSlots();
			} })
		});
	}

	/** Precio de un candado en el mundo actual. */
	private lockPrice(i: number) {
		// sigue a las monedas (econPow) y a la curva del planeta (LOCK_CURVE), no a la vida de las rocas
		const k = Math.pow(WORLD_PRICE_GROWTH, econPow(this.world)) * (1 + LOCK_CURVE * worldLevel(this.world));
		const extra = this.world > 1 ? LOCK_SAVINGS * Math.max(0, this.lockBank - LOCK_SAVINGS_FREE * LOCK_SUM * k) : 0;   // parte del ahorro traído
		return round2(LOCK_PRICE[i] * (k + extra / LOCK_SUM));   // 2 cifras: en pantalla "60K", no "60,4K"
	}

	/** Gasta la carga de la gema del núcleo según la palanca. */
	private burnFuel(dt: number) {
		const core = this.tokens[CORE];
		if (!core) return;
		const before = core.charge;
		// calentándose contra un jefe rojo la gema se consume más rápido
		// Pat (21 dic): sobrecalentado ya no funde la gema; el castigo es el casco y pegar menos
		const heatMul = 1 + HEAT_BURN_MAX * eraHeatGuard() * this.heat;
		core.charge = before - ((0.35 + 0.5 * this.throttle) * dt * heatMul) / fuelSeconds(core.color);
		if (core.charge <= 0) {
			// la gema agotada se destruye (no vuelve al tablero)
			this.tokens[CORE] = null;
			this.arriving[CORE] = 0;
			this.shatterCoreGem(core.color);
		}
		this.updateSlots();
	}

	/** La gema del núcleo se queda sin combustible: se apaga, tiembla, se agrieta y estalla en esquirlas.
	 *  Mientras dura, el núcleo queda "ocupado" para que la siguiente gema entre después del estallido. */
	private shatterCoreGem(type: number) {
		const r = this.slotRect(CORE);
		const color = GEM_TYPES[type].color;
		this.hiddenSlots.add(CORE);   // autoCore espera a que haya terminado
		sfx.play("coreCrack");
		// el casillero ya no muestra la gema (solo energía): se apaga con un chispazo y humo
		const gem = this.add.circle(r.cx, r.cy + r.h * 0.3, 18, lvColor(type), 0.6).setDepth(32.5).setBlendMode(Phaser.BlendModes.ADD);
		// 1) tiembla cada vez más y se encoge un poco (se está rompiendo)
		this.tweens.add({ targets: gem, x: { from: r.cx - 3, to: r.cx + 3 }, duration: 40, yoyo: true, repeat: 5 });
		this.tweens.add({ targets: gem, scale: 1.1, angle: Phaser.Math.Between(-12, 12), duration: 420, ease: "Sine.easeIn" });
		this.time.delayedCall(260, () => gem.setFillStyle(0xffffff, 0.8));
		// 2) estallido: destello, onda, esquirlas y polvo del color de la gema
		this.time.delayedCall(440, () => {
			gem.destroy();
			sfx.play("coreShatter");
			const flash = this.add.circle(r.cx, r.cy, 34, 0xffffff, 0.95).setDepth(81).setBlendMode(Phaser.BlendModes.ADD);
			this.tweens.add({ targets: flash, scale: 1.8, alpha: 0, duration: 180, onComplete: () => flash.destroy() });
			const ring = this.add.circle(r.cx, r.cy, 30, color, 0).setStrokeStyle(5, color, 0.9).setDepth(36);
			this.tweens.add({ targets: ring, scale: 2.8, alpha: 0, duration: 480, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
			this.burstFx.setParticleTint(color);
			this.burstFx.explode(22, r.cx, r.cy);
			this.burstFx.setParticleTint(0x4a4f5a);
			this.burstFx.explode(10, r.cx, r.cy);   // ceniza: la gema ya no sirve
			const n = 0;   // sin esquirlas: en el núcleo ya no hay gema, solo energía
			for (let k = 0; k < n; k++) {
				const a = (k / n) * Math.PI * 2 + Phaser.Math.FloatBetween(-0.3, 0.3);
				const d = Phaser.Math.Between(60, 110), sz = Phaser.Math.Between(8, 15);
				const shard = this.add.triangle(r.cx, r.cy, 0, 0, sz, sz * 0.35, sz * 0.3, sz * 1.2, color)
					.setStrokeStyle(2, 0xffffff, 0.6).setDepth(80).setAngle(Phaser.Math.Between(0, 360));
				this.tweens.add({ targets: shard, x: r.cx + Math.cos(a) * d, duration: 600, ease: "Cubic.easeOut" });
				this.tweens.add({ targets: shard, y: r.cy + Math.sin(a) * d + 70, duration: 600, ease: "Quad.easeIn" });
				this.tweens.add({ targets: shard, angle: shard.angle + Phaser.Math.Between(-360, 360), alpha: 0, scale: 0.4,
					duration: 600, onComplete: () => shard.destroy() });
			}
			// la gema del ojo de buey estalla a la vez
			const m = this.coreGem.getWorldTransformMatrix();
			this.burstFx.setParticleTint(color);
			this.burstFx.explode(10, m.tx, m.ty);
			this.shakeCam(180, 0.006);
		});
		this.time.delayedCall(950, () => this.hiddenSlots.delete(CORE));
	}

	/** Panel estilo pizarra: sombra, contorno oscuro, borde claro, cuerpo oscuro con brillo arriba. */
	private drawPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r: number, rivets = true) {
		r = Math.min(r, 9);   // placas de metal (maqueta): esquinas casi rectas
		g.fillStyle(0x000000, 0.4); g.fillRoundedRect(x + 2, y + 7, w, h, r);
		g.fillStyle(UI_EDGE_DARK, 1); g.fillRoundedRect(x - 3, y - 3, w + 6, h + 6, r + 3);
		g.fillStyle(UI_EDGE, 1); g.fillRoundedRect(x, y, w, h, r);
		g.fillStyle(UI_EDGE_SH, 1); g.fillRoundedRect(x + 2, y + 4, w - 4, h - 6, r - 1);   // sombra del borde
		g.fillStyle(UI_HI, 1); g.fillRoundedRect(x + 5, y + 5, w - 10, h - 10, Math.max(2, r - 4));
		g.fillStyle(PANEL, 1); g.fillRoundedRect(x + 5, y + 9, w - 10, h - 14, Math.max(2, r - 4));
		// remaches en las esquinas del marco
		if (rivets && w >= 60 && h >= 50) {
			for (const [rx, ry] of [[x + 4, y + 4], [x + w - 4, y + 4], [x + 4, y + h - 4], [x + w - 4, y + h - 4]]) {
				g.fillStyle(UI_EDGE_DARK, 0.8); g.fillRect(rx - 1, ry - 1, 3, 3);
				g.fillStyle(0xd6dbe0, 1); g.fillRect(rx - 1, ry - 1, 2, 2);
			}
		}
	}

	/** Placa de metal en relieve sobre un casillero con candado (maqueta: cerrados en gris, abiertos hundidos). boss: roja, la del último candado. */
	private drawLockPlate(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, boss = false) {
		g.fillStyle(UI_EDGE_DARK, 1); g.fillRoundedRect(x, y, w, h, 7);
		g.fillStyle(boss ? 0x8a3a34 : 0x5a616a, 1); g.fillRoundedRect(x + 2, y + 2, w - 4, h - 4, 6);       // filo de luz
		g.fillStyle(boss ? 0x24090a : 0x23272d, 1); g.fillRoundedRect(x + 4, y + 5, w - 6, h - 7, 5);       // sombra abajo/der.
		g.fillStyle(boss ? 0x431517 : 0x3b4149, 1); g.fillRoundedRect(x + 4, y + 4, w - 8, h - 9, 5);       // cara de la placa
		g.fillStyle(0xffffff, 0.05); g.fillRect(x + 8, y + 6, w - 16, 3);
		for (const [rx, ry] of [[x + 8, y + 8], [x + w - 9, y + 8], [x + 8, y + h - 10], [x + w - 9, y + h - 10]]) {
			g.fillStyle(0x15181c, 1); g.fillRect(rx, ry + 1, 3, 2);
			g.fillStyle(0x8e969f, 1); g.fillRect(rx, ry, 2, 2);
		}
	}

	/** Casillero hundido: borde oscuro, sombra interior arriba, filo de luz abajo. */
	private drawWell(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r: number) {
		r = Math.min(r, 8);
		g.fillStyle(UI_WELL_LIP, 1); g.fillRoundedRect(x - 1, y - 1, w + 2, h + 3, r + 1);   // filo de luz inferior
		g.fillStyle(UI_EDGE_DARK, 1); g.fillRoundedRect(x, y, w, h, r);
		g.fillStyle(SLOT, 1); g.fillRoundedRect(x + 2, y + 5, w - 4, h - 7, r - 2);
		g.fillStyle(0xffffff, 0.035); g.fillRoundedRect(x + 6, y + h * 0.55, w - 12, h * 0.4 - 4, Math.max(1, r - 6));
	}

	/** Tubos metálicos (maqueta): cilindros sombreados, codos redondeados y bridas en las uniones. */
	private drawPipes(g: Phaser.GameObjects.Graphics, pipeY: number, pw: number) {
		const bands = [0x0b0d10, 0x5d646d, 0x9aa2ab, 0xd3d8dd, 0xa7aeb6, 0x6c737c, 0x0b0d10];
		const fr = [1, 2, 2.5, 1.5, 3, 3, 1];   // grosor relativo de cada banda
		const tot = fr.reduce((a, b) => a + b, 0);
		const hRun = (x: number, y: number, w: number) => {   // tramo horizontal (bandas de arriba a abajo)
			let o = 0;
			bands.forEach((c, k) => { const t = pw * fr[k] / tot; g.fillStyle(c, 1); g.fillRect(x, y + o, w, t + 0.6); o += t; });
		};
		const vRun = (x: number, y: number, h: number, flip = false) => {   // tramo vertical (el borde exterior del codo, afuera)
			let o = 0;
			bands.forEach((c, k) => {
				const t = pw * fr[k] / tot; g.fillStyle(c, 1);
				g.fillRect(flip ? x + pw - o - t : x + o, y, t + 0.6, h); o += t;
			});
		};
		const elbow = (cx: number, cy: number, sx: number) => {   // codo de 90°: anillos de afuera hacia adentro
			let o = 0;
			bands.forEach((c, k) => {
				g.fillStyle(c, 1);
				g.slice(cx, cy, pw - o + 0.5, sx > 0 ? Math.PI : -Math.PI / 2, sx > 0 ? Math.PI * 1.5 : 0, false); g.fillPath();
				o += pw * fr[k] / tot;
			});
		};
		const flange = (x: number, y: number, w: number, h: number) => {
			g.fillStyle(UI_EDGE_DARK, 1); g.fillRect(x - 1, y - 1, w + 2, h + 2);
			g.fillStyle(0x7a828b, 1); g.fillRect(x, y, w, h);
			g.fillStyle(0xd3d8dd, 1); g.fillRect(x, y, w, 2);
			g.fillStyle(0x3b4149, 1); g.fillRect(x, y + h - 2, w, 2);
		};
		const L = CORE_BOX.x - 37, R = CORE_BOX.x + CORE_BOX.w + 37;
		// izquierda: sale del núcleo, codo y baja al tablero
		hRun(L + pw, pipeY, CORE_BOX.x - L - pw + 4);
		elbow(L + pw, pipeY + pw, 1);
		vRun(L, pipeY + pw, UI_Y - pipeY - pw + 10);
		flange(L - 3, UI_Y - 14, pw + 6, 8);
		flange(CORE_BOX.x - 10, pipeY - 3, 8, pw + 6);
		// derecha (espejo)
		hRun(CORE_BOX.x + CORE_BOX.w - 4, pipeY, R - pw - (CORE_BOX.x + CORE_BOX.w) + 4);
		elbow(R - pw, pipeY + pw, -1);
		vRun(R - pw, pipeY + pw, UI_Y - pipeY - pw + 10, true);
		flange(R - pw - 3, UI_Y - 14, pw + 6, 8);
		flange(CORE_BOX.x + CORE_BOX.w + 2, pipeY - 3, 8, pw + 6);
	}

	private buildMatchPanel() {
		const g = this.add.graphics().setDepth(30);
		// "tubería" que une el núcleo con el tablero (primero, para que los paneles tapen sus extremos)
		const pw = 14, pipeY = CORE_BOX.y + (CORE_BOX.h - pw) / 2;
		this.drawPipes(g, pipeY, pw);
		this.drawPanel(g, MATCH_X, UI_Y, MATCH_W, UI_H, 22);
		this.drawPanel(g, CORE_BOX.x, CORE_BOX.y, CORE_BOX.w, CORE_BOX.h, 18);

		for (let i = 0; i <= CORE; i++) {
			const r = this.slotRect(i);
			this.drawWell(g, r.x, r.y, r.w, r.h, 14);
			this.slotGlow.push(this.add.circle(r.cx, r.cy, 34, 0xffffff, 0).setDepth(30.5).setBlendMode(Phaser.BlendModes.ADD));
			this.slotDim.push(this.add.image(r.cx, r.cy, gemKey(0)).setScale(GS).setAlpha(0.22).setDepth(31).setVisible(false));
			this.slotSil.push(this.add.image(r.cx, r.cy, gemKey(0)).setScale(GS * 1.22).setDepth(31.5).setVisible(false)
				.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL).setBlendMode(Phaser.BlendModes.ADD));
			this.slotFill.push(this.add.image(r.cx, r.cy, gemKey(0)).setScale(GS).setDepth(32).setVisible(false));
			this.slotText.push(this.add.text(r.x + r.w - 6, r.y + r.h - 4, "", {
				fontFamily: FONT, fontStyle: "bold", fontSize: fs(15), color: "#ffffff", stroke: "#0a0e14", strokeThickness: 4
			}).setOrigin(1, 1).setDepth(33));
			this.slotMult.push(this.add.text(r.cx, r.y + 2, "", {
				fontFamily: LV_FONT, fontStyle: "bold", fontSize: 15, color: "#ffffff", stroke: "#0a0e14", strokeThickness: 4
			}).setOrigin(0.5, 0).setDepth(33));
			if (i < SLOTS) {
				const open = this.slotOpen[i];
				// centrada en el casillero para poder girarla al desprenderse
				const plate = this.add.graphics({ x: r.cx, y: r.cy }).setDepth(30.2).setVisible(!open);
				this.drawLockPlate(plate, -r.w / 2, -r.h / 2, r.w, r.h);
				this.lockPlates.push(plate);
				this.lockImgs.push(this.add.image(r.cx, r.cy - 10, "lock").setDepth(33).setVisible(!open));
				this.lockCoins.push(this.add.image(r.cx - 14, r.cy + 28, "coin").setScale(0.75).setDepth(33).setVisible(!open));
				this.lockTexts.push(this.add.text(r.cx - 3, r.cy + 28, fmtPrice(this.lockPrice(i)), {
					fontFamily: FONT, fontStyle: "bold", fontSize: fs(16), color: "#e6e9ec", stroke: "#0a0e14", strokeThickness: 4
				}).setOrigin(0, 0.5).setDepth(33).setVisible(!open));
			}
			this.add.zone(r.x, r.y, r.w, r.h).setOrigin(0, 0).setDepth(34)
				.setInteractive({ useHandCursor: true })
				.on("pointerdown", (p: Phaser.Input.Pointer) => {
					if (i < SLOTS && this.boardGrab[i]) this.freeGrab(i);
					else if (i < SLOTS && this.boardBugs[i]) this.squashBug(i);
					else if (i < SLOTS && this.boardLava[i]) this.knockLava(i);
					else if (i < SLOTS && this.boardRepairs[i]) this.popRepairGem(i);
					else if (i < SLOTS && !this.slotOpen[i]) { if (i !== this.lockBreaking) this.tryBuySlot(i); }
					else this.startDrag(i, p);
				});
		}

		this.slotFrameG = this.add.graphics().setDepth(33);
		this.coreEnergyG = this.add.graphics().setDepth(32.4);
		{
			const rc = this.slotRect(CORE);
			this.coreShade = this.add.rectangle(rc.cx, rc.cy, rc.w - 8, rc.h - 8, 0x05070a, 0.5).setDepth(32.55).setAlpha(0);
		}
		this.buildCoreGlass();
		this.buildCoreRing();
		if (this.lastLock() >= 0) this.makeBossLock(this.lastLock(), false);   // partida retomada con un solo candado
		this.lockGlowG = this.add.graphics().setDepth(32.5);
		this.buildLockSpot();
		this.slotChargeG = this.add.graphics().setDepth(30.3);
		this.sparkles = this.add.particles(0, 0, "px", {
			speed: { min: 10, max: 40 }, lifespan: 600, scale: { start: 1, end: 0 }, alpha: { start: 1, end: 0 },
			blendMode: Phaser.BlendModes.ADD, emitting: false
		});
		this.sparkles.setDepth(35);

		// vista previa de la fusión mientras arrastras
		this.preview = this.add.image(0, 0, gemKey(0)).setScale(1.3).setAlpha(0.9).setDepth(79).setVisible(false);
		this.previewText = this.add.text(0, 0, "", {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(18), color: "#ffffff", backgroundColor: "#000000cc", padding: { x: 8, y: 4 }
		}).setOrigin(0.5, 1).setDepth(81).setVisible(false);

		this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
			if (!this.drag) return;
			this.drag.px = p.worldX; this.drag.py = p.y;
			this.updatePreview(p.worldX, p.y);
			// imán: con una gema igual cerca, la gema arrastrada se acerca a ella
			const m = this.magnetTo;
			if (m >= 0) {
				const r = this.slotRect(m);
				this.drag.img.setPosition(p.worldX + (r.cx - p.worldX) * 0.35, p.y + (r.cy - p.y) * 0.35);
			} else this.drag.img.setPosition(p.worldX, p.y);
		});
		this.input.on("pointerup", (p: Phaser.Input.Pointer) => this.endDrag(p));
		this.updateSlots();
		this.buildMergeGate();
	}

	/** Vidrio del núcleo (Pat, Playtest Poki: la gente intentaba fusionar con la gema del núcleo).
	 *  Ventana de vidrio pixel art con reflejo diagonal y un marco con remaches: se ve la gema y su
	 *  nivel, pero se entiende que está cerrada. Soltar una gema encima → "tink" y la gema vuelve. */
	private buildCoreGlass() {
		const r = this.slotRect(CORE);
		const P = 3;   // tamaño del "píxel"
		const x0 = r.x + 4, y0 = r.y + 6, x1 = r.x + r.w - 4, y1 = r.y + r.h - 4;
		const g = this.add.graphics().setDepth(32.6);
		// tinte azulado del vidrio
		g.fillStyle(0xbfe6ff, 0.14); g.fillRect(x0, y0, x1 - x0, y1 - y0);
		// reflejos diagonales escalonados (de abajo-izq. a arriba-der.)
		const stripe = (off: number, wid: number, a: number) => {
			for (let y = y0; y < y1; y += P) {
				const sx = x0 + off + (y1 - y) - (x1 - x0) * 0.35;
				const a0 = Math.max(x0, Math.round((sx - x0) / P) * P + x0), b0 = Math.min(x1, sx + wid);
				if (b0 > a0) { g.fillStyle(0xffffff, a); g.fillRect(a0, y, b0 - a0, P); }
			}
		};
		stripe(0, 12, 0.34);
		stripe(21, 6, 0.22);
		// brillo en la esquina de arriba a la izquierda y filo de luz arriba
		g.fillStyle(0xffffff, 0.5); g.fillRect(x0 + 2, y0 + 2, P * 3, P); g.fillRect(x0 + 2, y0 + 2 + P, P, P * 2);
		g.fillStyle(0xffffff, 0.12); g.fillRect(x0, y0, x1 - x0, 2);
		// sombra abajo (el vidrio tiene grosor)
		g.fillStyle(0x0b0d10, 0.25); g.fillRect(x0, y1 - 2, x1 - x0, 2);
		// marco de metal alrededor del casillero, con remaches
		const fx = r.x - 5, fy = r.y - 5, fw = r.w + 10, fh = r.h + 10, t = 5;
		const bar = (x: number, y: number, w: number, h: number) => {
			g.fillStyle(UI_EDGE_DARK, 1); g.fillRect(x - 1, y - 1, w + 2, h + 2);
			g.fillStyle(0x7a828b, 1); g.fillRect(x, y, w, h);
			g.fillStyle(0xd3d8dd, 1); g.fillRect(x, y, w, 1);
			g.fillStyle(0x3b4149, 1); g.fillRect(x, y + h - 1, w, 1);
		};
		bar(fx, fy, fw, t); bar(fx, fy + fh - t, fw, t);
		bar(fx, fy + t, t, fh - t * 2); bar(fx + fw - t, fy + t, t, fh - t * 2);
		const rivet = (x: number, y: number) => {
			g.fillStyle(UI_EDGE_DARK, 1); g.fillRect(x - 2, y - 2, 5, 5);
			g.fillStyle(0xd6dbe0, 1); g.fillRect(x - 1, y - 1, 3, 3);
			g.fillStyle(0xffffff, 1); g.fillRect(x - 1, y - 1, 1, 1);
		};
		for (const [rx, ry] of [[fx + 2, fy + 2], [fx + fw - 3, fy + 2], [fx + 2, fy + fh - 3], [fx + fw - 3, fy + fh - 3],
			[fx + fw / 2, fy + 2], [fx + fw / 2, fy + fh - 3], [fx + 2, fy + fh / 2], [fx + fw - 3, fy + fh / 2]]) rivet(Math.round(rx), Math.round(ry));
		this.coreGlass = g;
		// destello (se dibuja encima y se apaga con alpha)
		const s = this.add.graphics().setDepth(32.7).setAlpha(0);
		s.fillStyle(0xffffff, 0.35); s.fillRect(x0, y0, x1 - x0, y1 - y0);
		for (let y = y0; y < y1; y += P) {
			const sx = x0 + (y1 - y) - (x1 - x0) * 0.1;
			const a0 = Math.max(x0, sx), b0 = Math.min(x1, sx + 18);
			if (b0 > a0) { s.fillStyle(0xffffff, 0.6); s.fillRect(a0, y, b0 - a0, P); }
		}
		this.coreGlassShine = s;
	}

	/** Anillo de nivel sobre el núcleo (ideas de Pat, 23 dic): un segmento por fusión hasta el siguiente nivel y "Lv N"
	 *  en el centro. El líquido se ve por dentro. La gema del núcleo no se muestra: a la vista, querían cambiarla. */
	private buildCoreRing() {
		const r = this.slotRect(CORE);
		this.coreRingG = this.add.graphics();
		const txt = (y: number, size: number, str: string) => this.add.text(0, y, str, {
			fontFamily: LV_FONT, fontStyle: "bold", fontSize: size, color: "#ffffff", stroke: "#0a0e14", strokeThickness: 5
		}).setOrigin(0.5);
		this.coreRingText = txt(8, WL ? 34 : 30, "");
		this.coreRing = this.add.container(r.cx, r.cy, [this.coreRingG, txt(WL ? -19 : -17, WL ? 17 : 15, "Lv"), this.coreRingText]).setDepth(32.65);
		this.coreRingN = save.xp();
		this.drawCoreRing();
	}

	private drawCoreRing() {
		const { lv, done, need } = mergeLevel(this.coreRingN);
		const g = this.coreRingG, rm = CORE_RING.r - CORE_RING.t / 2;
		const arc = (a0: number, a1: number, w: number, c: number) => {
			g.lineStyle(w, c, 1); g.beginPath(); g.arc(0, 0, rm, a0, a1); g.strokePath();
		};
		g.clear();
		arc(0, Math.PI * 2, CORE_RING.t + 5, 0x0a0e14);
		const step = Math.PI * 2 / need, gap = 0.055;   // empieza arriba y gira como un reloj
		for (let k = 0; k < need; k++)
			arc(-Math.PI / 2 + k * step + gap, -Math.PI / 2 + (k + 1) * step - gap, CORE_RING.t,
				k + 1 <= done ? lvColor(Math.round(k * (GEM_TYPES.length - 1) / (need - 1))) : k < done ? 0x5d8a44 : 0x353c46);   // a medias (experiencia de bichos): verde apagado
		this.coreRingText.setText(String(lv)).setFontSize((WL ? 34 : 30) * (lv > 99 ? 0.75 : 1));
	}

	/** Una fusión del jugador (o de la ruleta): se guarda y una estela de luz va de la gema al anillo a encender su segmento. */
	private countMergeLevel(slot: number, type: number) {
		save.addMerge();
		const a = this.slotRect(slot), b = this.slotRect(CORE);
		this.energyStreak(a.cx, a.cy, b.cx, b.cy, lvColor(type), 0.6, 380, () => {
			this.gainRing(1);
		});
	}

	/** Llega experiencia al anillo: 1 por fusión, BUG_XP por bicho eliminado. */
	private gainRing(xp: number) {
		const was = mergeLevel(this.coreRingN).lv;
		this.coreRingN += xp;
		const up = mergeLevel(this.coreRingN).lv > was;
		this.drawCoreRing();
		this.tweens.killTweensOf(this.coreRing);
		this.coreRing.setScale(1);
		this.tweens.add({ targets: this.coreRing, scale: up ? 1.4 : 1.08, duration: up ? 170 : 80, yoyo: true, ease: "Quad.easeOut", onComplete: () => this.coreRing.setScale(1) });
		if (up) { this.levelUpFx(); this.cannons.levelUp(); }
	}

	// ---------- cañón y bichos de gema (Cannons.ts) ----------

	private buildCannons() {
		this.coreRingN = save.xp();
		this.cannons = new Cannons(this, this.drill, {
			rig: () => ({ x: this.drill.x, top: this.drill.y + this.rigBase.y }),
			level: () => mergeLevel(this.coreRingN).lv,
			seat: () => ({ x: this.coreGlow.x, y: this.coreGlow.y }),
			danger: () => Phaser.Math.Clamp((this.depthPx / T - BUG_CALM_M) / (BUG_FULL_M - BUG_CALM_M), this.world > 1 ? BUG_CALM_LATER : 0, 1),
			boss: () => this.cannonBoss(),
			bite: n => this.damageHull(n),
			spark: (x, y, n) => this.sparkFx.explode(n, x, y),
			burst: (x, y) => this.emitters[bandIndexForRow(Math.floor(this.depthPx / T))].explode(10, x, y),
			killed: (gem, x, y) => { this.gemBugKilled(gem.type, x, y); this.collectGem(gem); },
		});
		// viene puesto desde el inicio, en el lugar de la gema del ojo de buey (Pat, 23 dic); la energía se ve en el núcleo
		this.cannons.mount();
	}

	/** La fusión carga el cañón: una estela de luz va de la gema al vehículo y salen rayos potentes. */
	private chargeCannons(slot: number, type: number) {
		if (!this.cannons.on || this.exiting || this.towing) return;
		const s = this.slotRect(slot), col = lvColor(type), chain = this.chainLeft > 0 ? this.chainN + 1 : 1;
		this.energyStreak(s.cx, s.cy, this.drill.x, this.drill.y + this.coreGlow.y, col, 0.6, 260, () => this.cannons.charge(gemStep(type), chain));
	}

	/** El jefe que el cañón alcanza: el que está por tocar la broca. Le pega al cuerpo, a los lados de la punta. */
	private cannonBoss(): BossMark | null {
		const r = this.blockingRock();
		if (!r || !r.red || r.plates || this.laserDive || r.img.y > TIP_Y + BUG_WAKE) return null;
		return {
			x: r.x + (Math.floor(this.time.now / 700) % 2 ? 1 : -1) * r.img.displayWidth * 0.2, y: Math.min(r.img.y + r.img.displayHeight * 0.35, UI_Y - 40),
			hit: (frac, x, y, big) => {
				if (!this.rocks.includes(r) || r.hp <= 0 || r.plates) return;
				r.hp -= r.maxHp * frac * this.armorOf(r);
				this.sparkFx.explode(big ? 5 : 2, x, y);
				this.afterRockDamage(r);
			}
		};
	}

	private updateCannons(time: number, dt: number, moving: boolean) {
		const armed = moving && !this.exiting && !this.towing;
		if (armed && !this.laserDive) for (const g of this.worldGems) {
			if (!g.shell || g.img.y > TIP_Y + BUG_WAKE || !this.cannons.canTake) continue;
			this.worldGems = this.worldGems.filter(x => x !== g);
			g.glow?.destroy();
			this.cannons.launch(g.shell, g as Carried);
			g.shell = undefined;
		}
		this.cannons.update(dt, time, armed);
	}

	/** La gema recién decidida viene dentro de un bicho (cuerpo de cristal de su color), cuando el jugador ya aprendió a fusionar. */
	private dressGemBug(g: WorldGem) {
		if (!this.cannons.on || this.introDemo || !tut.done("merge")) return;
		const c = GEM_TYPES[g.type].color, up = (sh: number) => Math.round(((c >> sh) & 255) * 0.72 + 255 * 0.28) << sh;   // algo más claro que su gema: se distingue la de adentro
		const tint = up(16) | up(8) | up(0);
		g.shell = this.add.image(g.img.x, g.img.y, BUG_TEX + "0").setScale(BUG_PX).setDepth(5.65).setTint(tint).setData("tint", tint);
		g.img.setScale(BUG_GEM);
	}

	/** Bicho de gema eliminado (cañón, toque o broca): estalla y una luz lleva su experiencia al anillo de nivel. */
	private gemBugKilled(type: number, x: number, y: number) {
		save.addKill();
		const n = save.get().kills, color = GEM_TYPES[type].color;
		if ([1, 10, 50, 100, 250].includes(n)) poki.measure("cannon", `kills-${n}`, "reached");
		sfx.play("bugSquash");
		this.burstFx.setParticleTint(color); this.burstFx.explode(10, x, y);
		this.starFx.setParticleTint(0xffffff); this.starFx.explode(3, x, y);
		const orb = this.add.image(x, y, "star").setTint(0x9dff5a).setDepth(48).setScale(1.2).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: orb, x: this.coreRing.x, y: this.coreRing.y, scale: 2, angle: 300, duration: 520, delay: 90, ease: "Cubic.easeIn",
			onComplete: () => { orb.destroy(); this.gainRing(BUG_XP); } });
	}

	/** Subió de nivel: destello del anillo y chispas. */
	private levelUpFx() {
		const { x, y } = this.coreRing, rm = CORE_RING.r - CORE_RING.t / 2;
		sfx.play("modSpawn");
		for (const [delay, color] of [[0, 0xffffff], [110, 0xffd23f]]) {
			const fl = this.add.circle(x, y, rm).setStrokeStyle(CORE_RING.t, color, 1).setDepth(33.7).setBlendMode(Phaser.BlendModes.ADD);
			this.tweens.add({ targets: fl, scale: 1.7, alpha: 0, delay, duration: 500, ease: "Cubic.easeOut", onComplete: () => fl.destroy() });
		}
		this.sparkles.setParticleTint(0xffd23f);
		this.sparkles.explode(18, x, y);
	}

	/** ¿El puntero está sobre el vidrio del núcleo? */
	private inCoreGlass(x: number, y: number) {
		const r = this.slotRect(CORE);
		return x >= r.x - 6 && x <= r.x + r.w + 6 && y >= r.y - 6 && y <= r.y + r.h + 6;
	}

	/** Gema soltada sobre el núcleo: el vidrio la rechaza con un "tink" (sin ✕ ni texto). */
	private tinkCoreGlass() {
		sfx.play("glassTink");
		const s = this.coreGlassShine;
		this.tweens.killTweensOf(s);
		s.setAlpha(1);
		this.tweens.add({ targets: s, alpha: 0, duration: 380, ease: "Quad.easeOut" });
		const g = this.coreGlass;
		this.tweens.killTweensOf(g);
		g.setX(0);
		this.tweens.add({ targets: [g, s], x: { from: -2, to: 0 }, duration: 45, yoyo: true, repeat: 2, onComplete: () => { g.setX(0); s.setX(0); } });
		const r = this.slotRect(CORE);
		this.sparkles.setParticleTint(0xdff4ff);
		this.sparkles.explode(6, r.cx + 10, r.cy - 12);
	}

	private updateSlots() {
		for (let i = 0; i <= CORE; i++) {
			const t = this.tokens[i];
			const dim = this.slotDim[i], fill = this.slotFill[i], txt = this.slotText[i], mult = this.slotMult[i];
			if (!t) { dim.setVisible(false); fill.setVisible(false); txt.setText(""); mult.setText(""); continue; }
			if (i === CORE) { dim.setVisible(false); fill.setVisible(false); txt.setText(""); mult.setText(""); continue; }   // núcleo: solo energía
			// gema final: sin "Lv.20" (Pat: se tiene que entender que es distinta; tampoco quiso un icono encima)
			if (t.color === FINAL_GEM) mult.setText(""); else mult.setText(pips(t.color)).setColor(css(lvColor(t.color)));
			const shown = Math.max(0, t.charge - this.arriving[i]);   // la carga sube cuando la gema llega
			const dragging = this.drag?.from === i || this.hiddenSlots.has(i);
			// la gema siempre se ve completa (para reconocer el tipo); la carga la marca el casillero
			dim.setVisible(false);
			fill.setTexture(gemKey(t.color)).setCrop().setVisible(!dragging).setAlpha(shown > 0.001 ? 1 : 0.55);
			txt.setText("");   // sin % chiquito: la carga ya la marca el color del casillero
		}
		// nivel de energía: el casillero se llena de color desde abajo
		const cg = this.slotChargeG;
		cg.clear();
		for (let i = 0; i < CORE; i++) {   // el núcleo dibuja su energía aparte (drawCoreEnergy)
			const t = this.tokens[i];
			if (!t || this.hiddenSlots.has(i) || this.drag?.from === i) continue;
			const shown = Math.max(0, Math.min(1, t.charge - this.arriving[i]));
			if (shown <= 0.001) continue;
			const r = this.slotRect(i);
			const inset = 4, h = (r.h - inset * 2) * shown;
			const full = shown >= 0.999;
			cg.fillStyle(full ? 0x9dff6b : lvColor(t.color), full ? 0.45 : 0.38);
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
			this.slotFrameG.lineStyle(4, lvColor(t.color), 1);
			this.slotFrameG.strokeRoundedRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4, 13);
		}
	}

	/** Brillo y destellos según el nivel de cada gema: las comunes quietas, las altas brillan. */
	private animateSlots(time: number, delta: number) {
		this.sparkleTimer += delta;
		const emit = this.sparkleTimer > 90;
		if (emit) this.sparkleTimer = 0;
		// ayuda: si hay un par fusionable y lleva un rato sin fusionarlo, esas dos gemas titilan
		// (sin aprender a fusionar: el par titila siempre, para que se note que esas dos van juntas)
		const learned = tut.done("merge");
		const pair = this.tutMergePair(learned ? -1 : this.tutPrefer);
		const key = pair ? pair.join(",") : "";
		if (key !== this.pairKey) { this.pairKey = key; this.pairSince = Math.max(this.pairSince, time - PAIR_HINT_MS / 2); }
		const hintPair = pair && !this.drag && !this.mergeGate && (!learned || time - this.pairSince > PAIR_HINT_MS) ? pair : null;   // en la compuerta ya la marca el marco
		// arrastrando: las gemas iguales (donde se puede fusionar) laten en verde
		const dragColor = this.drag ? this.tokens[this.drag.from]?.color ?? -1 : -1;
		// arrastrando: el núcleo se oscurece (cerrado) y las gemas iguales muestran su silueta brillante
		const shadeTo = this.drag ? 1 : 0;
		this.coreShade.setAlpha(this.coreShade.alpha + (shadeTo - this.coreShade.alpha) * Math.min(1, delta / 90));
		for (let i = 0; i < SLOTS; i++) {
			const t = this.tokens[i], sil = this.slotSil[i];
			const on = !!t && dragColor >= 0 && this.drag?.from !== i && t.color === dragColor && dragColor + 1 < GEM_TYPES.length
				&& this.slotOpen[i] && !this.slotBlocked(i) && !this.hiddenSlots.has(i);
			if (!on) { if (sil.visible) sil.setVisible(false); continue; }
			const beat = 0.5 + 0.5 * Math.sin(time / 120 + i * 0.7);
			const k = i === this.magnetTo ? 1.15 : 1;
			sil.setTexture(gemKey(t!.color)).setVisible(true).setAlpha((0.45 + 0.4 * beat) * (i === this.magnetTo ? 1.2 : 1))
				.setScale(GS * (1.16 + 0.1 * beat) * k);
		}
		for (let i = 0; i <= CORE; i++) {
			const t = this.tokens[i];
			const glow = this.slotGlow[i];
			if (!t || this.drag?.from === i) { glow.setAlpha(0); continue; }
			if (i === this.magnetTo) {
				const beat = 0.5 + 0.5 * Math.sin(time / 70);
				glow.setFillStyle(0x9dff6b, 1).setAlpha(0.85 + 0.15 * beat).setScale(1.45 + 0.15 * beat);
				continue;
			}
			if (dragColor >= 0 && i < SLOTS && t.color === dragColor && dragColor + 1 < GEM_TYPES.length && this.slotOpen[i] && !this.slotBlocked(i)) {
				const beat = 0.5 + 0.5 * Math.sin(time / 110);
				glow.setFillStyle(0x9dff6b, 1).setAlpha(0.35 + 0.45 * beat).setScale(1.12 + 0.12 * beat);
				continue;
			}
			if (hintPair && (hintPair[0] === i || hintPair[1] === i)) {
				const blink = 0.5 + 0.5 * Math.sin(time / 160);
				glow.setFillStyle(0xffffff, 1).setAlpha(0.1 + 0.55 * blink).setScale(1.1 + 0.15 * blink);
				continue;
			}
			const lvl = gemStep(t.color);
			const pulse = 0.6 + 0.4 * Math.sin(time / (420 - lvl * 40) + i);
			glow.setFillStyle(lvColor(t.color), 1).setAlpha(t.color >= 1 ? (0.08 + 0.05 * lvl) * pulse : 0).setScale(0.9 + 0.08 * lvl);
			// destellos desde "Rara" (nivel 2); más seguidos cuanto más alto
			if (emit && lvl >= 1.5 && Math.random() < 0.08 * (lvl - 1)) {
				const r = this.slotRect(i);
				this.sparkles.setParticleTint(lvColor(t.color));
				this.sparkles.explode(1 + Math.round(lvl / 3), r.cx + Phaser.Math.Between(-30, 30), r.cy + Phaser.Math.Between(-30, 30));
			}
		}
	}

	private updatePreview(x: number, y: number) {
		this.crusherHover(this.inCrusher(x, y));
		const overGlass = this.inCoreGlass(x, y);
		if (overGlass !== this.coreGlassHover) {
			this.coreGlassHover = overGlass;
			if (!this.tweens.isTweening(this.coreGlassShine)) this.coreGlassShine.setAlpha(overGlass ? 0.35 : 0);
		}
		this.laserBox.setScale(this.inLaser(x, y) && this.tokens[this.drag!.from]?.color === FINAL_GEM ? 1.1 : 1);
		const from = this.drag!.from;
		const to = overGlass ? -1 : this.dropTarget(x, y, from);   // sobre el vidrio no hay imán
		this.magnetTo = to >= 0 && this.canMergeInto(from, to) ? to : -1;
		const a = this.tokens[from], b = to >= 0 ? this.tokens[to] : null;
		const canMerge = a && b && to !== from && a.color === b.color && a.color + 1 < GEM_TYPES.length && this.landed(to);
		if (!canMerge) { this.preview.setVisible(false); this.previewText.setVisible(false); return; }
		const next = a!.color + 1;
		const r = this.slotRect(to);
		const charge = Math.min(1, a!.charge + b!.charge);
		this.preview.setTexture(gemKey(next)).setPosition(r.cx, r.cy).setVisible(true);   // fantasma del resultado sobre el destino
		this.previewText.setText(`→ ${this.unlocked[next] ? tl(GEM_TYPES[next].name) : "¿?"} ${pips(next)}`)
			.setColor(css(lvColor(next))).setPosition(r.cx, r.y - 6).setVisible(true);
		// que no se salga de la pantalla
		const half = this.previewText.width / 2;
		this.previewText.setX(Phaser.Math.Clamp(r.cx, half + 6, W - half - 6));
	}

	private canDrag(i: number) {
		return i !== CORE && this.tokens[i] !== null && this.landed(i) && !this.hiddenSlots.has(i) && !this.boardGrab[i];
	}

	/**
	 * ¿La gema del casillero ya está en el tablero? Solo es "no" mientras vuela su primera carga
	 * (gema nueva). Una gema que ya estaba y está recibiendo carga se puede arrastrar y fusionar:
	 * dos gemas iguales se unen siempre, tengan la energía que tengan (Pat, 18 dic).
	 */
	private landed(i: number) {
		const t = this.tokens[i];
		return !!t && (this.arriving[i] < 0.001 || t.charge - this.arriving[i] > 0.001);
	}

	// ---------- arrastre ----------

	private startDrag(i: number, p: Phaser.Input.Pointer) {
		this.endIntroDemo();                          // el jugador toca: se corta la demostración del inicio
		if (this.autoMerge) this.cancelAutoMerge();   // el jugador toma el control: se corta la fusión de ejemplo
		if (this.drag || !this.canDrag(i)) return;
		const img = this.add.image(p.worldX, p.y, gemKey(this.tokens[i]!.color)).setScale(GS * 1.2).setDepth(80);
		this.drag = { from: i, img, px: p.worldX, py: p.y, x0: p.worldX, y0: p.y, t0: this.time.now };
		this.magnetTo = -1;
		sfx.play("pickup");
		this.tweens.add({ targets: img, scale: GS * 1.32, duration: 100, yoyo: true });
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

	/** ¿Soltar la gema de `from` en `to` la fusiona? */
	private canMergeInto(from: number, to: number) {
		const a = this.tokens[from], b = this.tokens[to];
		return !!a && !!b && to !== from && to < SLOTS && this.slotOpen[to] && !this.slotBlocked(to)
			&& a.color === b.color && a.color + 1 < GEM_TYPES.length && this.landed(to);
	}

	/**
	 * Destino tolerante al soltar (Playtest: la gente soltaba la gema un poco al lado de la igual y abandonaba).
	 * Distancias medidas en casillas desde el centro (0,5 = borde de la casilla).
	 * 1) Soltada bien en el medio de una casilla: esa (respeta mover/intercambiar a propósito).
	 * 2) Imán: la gema igual fusionable más cercana, hasta casi una casilla del centro, si está más cerca que su propia casilla.
	 * 3) Dentro de una casilla, o entre casillas: la casilla abierta más cercana.
	 */
	private dropTarget(x: number, y: number, from: number) {
		const d = (i: number) => { const r = this.slotRect(i); return Math.hypot((x - r.cx) / r.w, (y - r.cy) / r.h); };
		const exact = this.slotAt(x, y);
		if (exact >= 0 && d(exact) < 0.3) return exact;
		let best = -1, bd = 0.95;
		for (let i = 0; i < SLOTS; i++) if (this.canMergeInto(from, i) && d(i) < bd) { best = i; bd = d(i); }
		if (best >= 0 && (from >= SLOTS || bd < d(from))) return best;
		if (exact >= 0) return exact;
		let near = -1, nd = 0.75;
		for (let i = 0; i < SLOTS; i++) if (this.slotOpen[i] && d(i) < nd) { near = i; nd = d(i); }
		return near;
	}

	private endDrag(p: Phaser.Input.Pointer) {
		if (!this.drag) return;
		this.magnetTo = -1;
		this.preview.setVisible(false);
		this.previewText.setVisible(false);
		const { from, img, x0, y0, t0 } = this.drag;
		this.drag = null;
		this.crusherHover(false);
		const tapped = Math.hypot(p.worldX - x0, p.y - y0) < TAP_MOVE && this.time.now - t0 < TAP_MS;
		// gema final: un toque la manda sola a cargar el mega láser (Pat, 14 dic)
		if (tapped && from < SLOTS && this.tokens[from]?.color === FINAL_GEM && this.laserOn && this.feedLaser(from, img)) return;
		// un toque (sin arrastrar) une la gema sola con su igual más cercana
		if (tapped) {
			const to = this.tapMergeTarget(from);
			if (to >= 0) { this.tapMerge(from, to, img); return; }
		}
		if (this.inCrusher(p.worldX, p.y)) { this.crushGem(from, img); return; }
		if (this.inLaser(p.worldX, p.y) && this.feedLaser(from, img)) return;
		if (this.inDrill(p.worldX, p.y) && this.repairBit(from, img)) return;
		const to = this.inCoreGlass(p.worldX, p.y) ? -1 : this.dropTarget(p.worldX, p.y, from);
		if (this.coreGlassHover) { this.coreGlassHover = false; this.coreGlassShine.setAlpha(0); }
		if (this.inCoreGlass(p.worldX, p.y)) { this.tinkCoreGlass(); this.bounceOffCore(from, img); this.mergedNow = false; return; }   // el núcleo está tras un vidrio
		const landed = to >= 0 && to !== from && this.drop(from, to);
		if (landed && !this.mergedNow) sfx.play("drop");
		if (this.mergedNow) { this.countOwnMerge(); this.chainMerge(to); }
		if (!this.mergedNow && !tapped && this.tutMergePair(-1)) this.mhelpDrops++;
		if (!this.mergedNow && !tut.done("merge")) {
			// no fusionó: insistir. La manito sale casi enseguida desde la gema que movió
			this.tutPrefer = landed ? to : from;
			this.tutShown.delete("merge");
			this.tutHintAt = this.time.now + 450 - TUT_MERGE_GAP;
			this.lastInputAt = this.time.now - TUT_FIRST;
		}
		this.mergedNow = false;
		const r = this.slotRect(landed ? to : from);
		this.tweens.add({
			targets: img, x: r.cx, y: r.cy, scale: GS, duration: landed ? 80 : 160, ease: "Cubic.easeOut",
			onComplete: () => { img.destroy(); this.updateSlots(); }
		});
		this.updateSlots();
	}

	/** Una fusión hecha por el jugador (arrastrando o tocando). */
	private countOwnMerge() {
		this.lastOwnMergeAt = this.time.now;
		this.ownMerges++;
		this.mhelpIdle = 0; this.mhelpDrops = 0;
	}

	/** Tocar para fusionar: la gema igual (fusionable) más cercana a `from`, o -1. */
	private tapMergeTarget(from: number) {
		if (from >= SLOTS) return -1;
		const ra = this.slotRect(from);
		let best = -1, bd = Infinity;
		for (let j = 0; j < SLOTS; j++) {
			if (!this.canMergeInto(from, j) || this.hiddenSlots.has(j)) continue;
			const rb = this.slotRect(j), d = Math.hypot(rb.cx - ra.cx, rb.cy - ra.cy);
			if (d < bd) { bd = d; best = j; }
		}
		return best;
	}

	/** Tocar para fusionar: la gema tocada salta en arco hasta su igual y se fusionan (cuenta como fusión propia). */
	private tapMerge(from: number, to: number, img: Phaser.GameObjects.Image) {
		this.hiddenSlots.add(from);
		this.updateSlots();
		const sx = img.x, sy = img.y, rb = this.slotRect(to);
		const lift = 50 + Math.min(70, Math.abs(rb.cx - sx) * 0.25);
		const hop = { t: 0 };
		this.tweens.add({
			targets: hop, t: 1, duration: 300, ease: "Sine.easeInOut",
			onUpdate: () => {
				img.setPosition(sx + (rb.cx - sx) * hop.t, sy + (rb.cy - sy) * hop.t - Math.sin(hop.t * Math.PI) * lift);
				img.setScale(GS * (1.2 + 0.15 * Math.sin(hop.t * Math.PI)));
			},
			onComplete: () => {
				img.destroy();
				this.hiddenSlots.delete(from);
				if (this.canMergeInto(from, to) && this.drop(from, to)) {
					this.countOwnMerge();
					this.tapMergeHinted = true;
					this.chainMerge(to);
				}
				this.mergedNow = false;
				this.updateSlots();
			},
		});
	}

	/** La gema del casillero `b` sube de nivel con otra igual que llega con carga `charge`. */
	private fuseAt(b: number, charge: number) {
		const t = this.tokens[b]!, next = t.color + 1;
		this.tokens[b] = { color: next, charge: Math.min(1, charge + t.charge) };   // las cargas se suman (máx. 100 %)
		this.arriving[b] = 0;   // la carga en camino ya quedó sumada: la gema nueva se ve con toda su energía
		const discovering = !this.unlocked[next];
		this.mergedNow = true;
		this.pairKey = ""; this.pairSince = this.time.now;   // recién fusionó: la ayuda del par vuelve a esperar
		if (!this.introDemo) tut.mark("merge");   // las fusiones de ejemplo del inicio no cuentan como aprendido
		if (this.mergeGate) this.time.delayedCall(250, () => this.launchAfterFirstMerge(b));
		if (next === FINAL_GEM) this.finalFusionFx(b);   // gema final: fusión especial (y aparece el láser)
		else sfx.play("merge", gemStep(next));
		this.mergeFx(b, next);
		this.motorGrow(b, next);
		if (!this.autoMerging) this.countMergeLevel(b, next);
		this.mergeBoost(next, b);
		this.maybeDropMod(b, next);
		this.autoCoreWait = discovering ? 2000 : AUTO_CORE_DELAY;   // deja terminar el festejo de gema nueva
	}

	/** Suelta la gema de `a` en `b`. Devuelve true si algo cambió. */
	private drop(a: number, b: number): boolean {
		if (a === CORE || b === CORE) return false;         // el núcleo solo cambia solo
		if (b < SLOTS && this.slotBlocked(b)) return false;   // casillero ocupado por un bicho o un modificador
		const ta = this.tokens[a]!, tb = this.tokens[b];
		if (this.arriving[b] > 0.001 && !(tb && this.landed(b))) return false;

		// casillero vacío → mover (la carga que viene en camino se va con la gema)
		if (!tb) {
			this.tokens[b] = ta; this.tokens[a] = null;
			this.arriving[b] = this.arriving[a]; this.arriving[a] = 0;
			if (b === CORE) this.coreEquipped();
			return true;
		}

		// igual → fusionar con cualquier carga: la nueva gema suma las cargas (máx. 100 %),
		// pero su tiempo de combustible usa el multiplicador (mayor) de su tipo
		if (tb.color === ta.color) {
			const next = ta.color + 1;
			if (next >= GEM_TYPES.length) {   // gema final: no se fusiona, va al mega láser
				const rb = this.slotRect(b); this.iconPop(rb.cx, rb.cy - 30, "MAX", "#ffd23f", 26); sfx.play("nope");
				if (this.laserOn) this.time.delayedCall(400, () => this.tapHand(rb.cx, rb.cy));   // tocarla la lleva al láser
				return false;
			}
			this.tokens[a] = null; this.arriving[a] = 0;
			this.fuseAt(b, ta.charge);
			return true;
		}

		// distinta → intercambiar (cada una se lleva su carga en camino)
		this.tokens[b] = ta; this.tokens[a] = tb;
		[this.arriving[a], this.arriving[b]] = [this.arriving[b], this.arriving[a]];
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
		const chunks = (tint: number[]) => this.add.particles(0, 0, "chunk", {
			speed: { min: 150, max: 480 }, angle: { min: 0, max: 360 }, gravityY: 1100,
			lifespan: { min: 600, max: 1000 }, scale: { start: 1.3, end: 0.4 }, rotate: { min: 0, max: 360 },
			tint, emitting: false
		}).setDepth(8);
		this.chunkFx = chunks([0xc4c6d0, 0x9a9daa, 0x6b6e7a, 0xe1e3ea]);
		this.rockBitFx = chunks(rockBits(worldSlot(this.world)));
		this.sparkFx = this.add.particles(0, 0, "px", {
			speed: { min: 120, max: 360 }, angle: { min: 200, max: 340 }, gravityY: 700, lifespan: { min: 200, max: 420 },
			scale: { start: 1, end: 0 }, tint: [0xffffff, 0xffe066, 0xffb347], blendMode: Phaser.BlendModes.ADD, emitting: false
		}).setDepth(8);
		this.steamFx = this.add.particles(0, 0, "px", {
			speed: { min: 30, max: 90 }, angle: { min: 250, max: 290 }, lifespan: { min: 700, max: 1200 },
			scale: { start: 2.5, end: 6 }, alpha: { start: 0.5, end: 0 }, tint: [0xffffff, 0xdddddd], emitting: false
		}).setDepth(11);
		this.hullSmokeFx = this.add.particles(0, 0, "px", {
			speed: { min: 25, max: 80 }, angle: { min: 245, max: 295 }, lifespan: { min: 900, max: 1600 },
			scale: { start: 3, end: 8 }, alpha: { start: 0.55, end: 0 }, tint: [0x2a2622, 0x3a3430, 0x1c1a18], emitting: false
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
		const tier = gemStep(type);
		const tierCol = lvColor(type);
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
			this.burstFx.explode(10 + Math.round(tier * 4), r.cx, r.cy);
			this.burstFx.setParticleTint(tierCol);
			this.burstFx.explode(6 + Math.round(tier * 3), r.cx, r.cy);
			this.starFx.setParticleTint(0xffffff);
			this.starFx.explode(4 + Math.round(tier * 2), r.cx, r.cy);
			// la gema salta con rebote y se acomoda girando
			this.tweens.add({ targets: [fill, dim], scale: 1.75, duration: 170, ease: "Back.easeOut",
				onComplete: () => this.tweens.add({ targets: [fill, dim], scale: GS, duration: 260, ease: "Bounce.easeOut" }) });
			this.tweens.add({ targets: fill, angle: 0, duration: 420, ease: "Elastic.easeOut" });
			// golpe de cámara proporcional al nivel
			this.shakeCam(90 + tier * 25, 0.0025 + tier * 0.0012, false);
			// etiqueta flotante con nombre, rareza y combustible
			const t = this.tokens[slot];
			// solo los segundos de combustible que trae (el nombre está en la colección)
			const sub = t ? this.add.text(Phaser.Math.Clamp(r.cx, 40, W - 40), r.y - (isNew ? 26 : 0), `+${Math.round(t.charge * fuelSeconds(type))}s`, {
				fontFamily: FONT, fontStyle: "bold", fontSize: fs(18), color: css(tierCol), stroke: "#1a0f0d", strokeThickness: 5
			}).setOrigin(0.5, 1).setDepth(82).setAlpha(0) : null;
			if (sub) {
				this.tweens.add({ targets: sub, alpha: 1, y: sub.y - 14, duration: 200, delay: 120 });
				this.tweens.add({ targets: sub, y: sub.y - 60, alpha: 0, delay: 750, duration: 450, onComplete: () => sub.destroy() });
			}
			if (isNew) this.discoverFx(slot, type);
			this.updateSlots();
		});
		if (slot === CORE) this.coreEquipped();
	}

	/** Primera vez que se crea un tipo de gema: rayos de luz, estrella, confeti. */
	/**
	 * Regalos del cofre diario (Daily.ts): el taladro los trae y salen de él de a uno.
	 * Gema / gema rara: entra llena a un casillero libre (la rara es la siguiente a la mejor que tienes: ¡descubrimiento!).
	 * Gema de broca: se guarda hasta que la broca esté gastada (menos de la mitad) y entonces cae al tablero.
	 * Sin casillero libre se espera.
	 */
	private deliverGift() {
		const gifts = daily.gifts();
		if (!gifts.length || this.exiting || this.towing) return;
		const free = this.tokens.slice(0, SLOTS).findIndex((t, i) => t === null && this.slotOpen[i] && !this.slotBlocked(i) && !this.boardRepairs[i]);
		const sx = W / 2, sy = TIP_Y - 160 + this.dropY;
		if (gifts.includes("bitGem") && this.bitHp < 0.5) {
			daily.takeGift("bitGem");
			this.dropRepairGem(sx, sy, true);
			return;
		}
		const g = gifts.find(k => k === "gem" || k === "rareGem");
		if (!g || free < 0) return;
		daily.takeGift(g);
		let best = 0;
		this.unlocked.forEach((u, i) => { if (u && i < FINAL_GEM) best = i; });
		// buena: la mejor que ya tienes (mínimo Lv.2) · rara: la siguiente (mínimo Lv.3), sin llegar al Diamante
		const type = g === "rareGem" ? Math.min(Math.max(best + 1, 2), FINAL_GEM - 1) : Math.min(Math.max(best, 1), FINAL_GEM - 1);
		const isNew = !this.unlocked[type];
		if (isNew) { this.unlocked[type] = true; this.unlockRow[type] = Math.floor(this.depthPx / T); }
		this.tokens[free] = { color: type, charge: 1 };
		this.arriving[free] += 1;
		const r = this.slotRect(free);
		const img = this.add.image(sx, sy, gemKey(type)).setDepth(40).setScale(0.3);
		const glow = this.add.image(sx, sy, "softGlow").setTint(lvColor(type)).setBlendMode(Phaser.BlendModes.ADD).setDepth(39).setScale(0.3);
		sfx.play("discover");
		this.starFx.setParticleTint(lvColor(type)); this.starFx.explode(16, sx, sy);
		this.tweens.add({ targets: [img, glow], y: sy - 120, scale: 1.2, duration: 380, ease: "Back.easeOut" });
		this.tweens.add({
			targets: [img, glow], x: r.cx, y: r.cy, scale: 0.6, delay: 520, duration: 480, ease: "Cubic.easeIn",
			onComplete: () => {
				img.destroy(); glow.destroy();
				this.arriving[free] = Math.max(0, this.arriving[free] - 1);
				sfx.play("gem", type);
				this.updateSlots();
				if (this.tokens[free]?.color === type) {
					if (isNew) this.discoverFx(free, type);
					else this.tweens.add({ targets: this.slotFill[free], scale: GS * 1.2, duration: 140, yoyo: true });
				}
			}
		});
	}

	private discoverFx(slot: number, type: number) {
		if (type !== FINAL_GEM) sfx.play("discover");   // la gema final ya tiene su propio sonido
		const r = this.slotRect(slot);
		const tierCol = lvColor(type);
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
		// estrella de "nueva" pegada al casillero
		// dibujada: el "★" de la fuente del sistema salía como otro carácter (en una Mac, "复")
		const badge = this.glyph(r.cx, r.y + 6, "icoStar", 0xffd23f, 52).setDepth(83).setAngle(-8);
		badge.setX(Phaser.Math.Clamp(r.cx, 34, W - 34)).setScale(0);
		const badgeS = 52 / GLYPH_BOX * 1.15;
		this.tweens.add({ targets: badge, scale: badgeS, duration: 260, delay: 150, ease: "Back.easeOut" });
		this.tweens.add({ targets: badge, angle: 8, duration: 180, yoyo: true, repeat: 3, delay: 400 });
		this.tweens.add({ targets: badge, y: badge.y - 30, alpha: 0, delay: 1700, duration: 400, onComplete: () => badge.destroy() });
		// la gema se balancea y el contador de la colección late
		this.time.delayedCall(450, () => this.tweens.add({ targets: this.slotFill[slot], angle: { from: -14, to: 14 }, duration: 160, yoyo: true, repeat: 2,
			onComplete: () => this.slotFill[slot].setAngle(0) }));
		// pausa dramática: un pelín de cámara lenta
		this.tweens.timeScale = 0.55;
		this.time.delayedCall(220, () => { this.tweens.timeScale = 1; });
	}

	/** "Cambio de marcha": la gema nueva sube la velocidad máxima; se muestra junto al velocímetro con un empujón. */
	private gearUp(ratio: number) {
		const { x, y, w } = SPEEDO;
		const num = this.add.text(14, 0, `×${ratio.toFixed(1)}`, {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(24), color: "#7ff6ff", align: "center",
			stroke: "#0a0e14", strokeThickness: 6
		}).setOrigin(0.5, 1);
		const arrow = this.glyph(num.x - num.width / 2 - 14, -num.height / 2, "icoUp", 0x7ff6ff, 24);
		const t = this.add.container(x + w / 2, y - 8, [arrow, num]).setDepth(60).setScale(0.3);
		this.tweens.add({ targets: t, scale: 1, duration: 260, ease: "Back.easeOut" });
		this.tweens.add({ targets: t, y: y - 40, alpha: 0, delay: 1100, duration: 450, onComplete: () => t.destroy() });
		this.tweens.add({ targets: this.speedText, scale: 1.35, duration: 120, yoyo: true, repeat: 2 });
		this.boostMs = Math.max(this.boostMs, 1200);           // empujón inmediato
		this.shakeCam(160, 0.004);
	}

	/** Pat (18 dic): la velocidad ya no depende de la gema del núcleo sino de la más alta vista; la palanca no se mueve. */
	private rescaleLeverOnCoreChange() {
		const core = this.tokens[CORE];
		if (core) this.lastCoreType = core.color;
	}

	/** Gema con la que se calcula la velocidad máxima: la más alta que apareció en la partida (o la del núcleo, si es mayor). */
	private speedGem() { const c = this.tokens[CORE]?.color ?? 0; return Math.max(0, this.gemTopSeen, c < FINAL_GEM ? c : 0); }

	/** Sigue la gema más alta (tablero + núcleo). Una gema de nivel nuevo sube la velocidad máxima con un tirón. */
	private updateGemTop() {
		let top = -1;
		// el Diamante es munición del láser (el 1.er jefe lo regala): no cuenta para la velocidad (Pat, 18 dic)
		for (const t of this.tokens) if (t && t.color < FINAL_GEM && t.color > top) top = t.color;
		if (top <= this.gemTopSeen) return;
		const prev = this.gemTopSeen;
		this.gemTopSeen = top;
		void prev;   // una gema más alta ya no da velocidad
	}

	/** Nueva velocidad máxima: cartel ×N junto al velocímetro y empujón (lo visual del medidor va aparte). */
	private onNewTopGem(prev: number, top: number) {
		this.gearUp(speedPower(top) / speedPower(prev));
		for (let i = prev + 1; i <= Math.min(top, SPEED_N - 1); i++) this.time.delayedCall((i - prev - 1) * 180, () => this.speedBarFx(i));
	}

	/** Boost corto al fusionar: más largo cuanto mayor la gema creada; se acumula. */
	// ---------- bichos ----------

	private spawnRowBug(row: number) {
		if (row < BUG_FROM || row < this.resumeFrom || this.noGemRows.has(row)) return;
		const rng = new Phaser.Math.RandomDataGenerator([`bug-${row}`]);
		if (rng.frac() >= BUG_CHANCE) return;
		const x = rng.between(SHAFT_L, SHAFT_R) * T + T / 2;
		const img = this.add.image(x, -200, "bug").setScale(0.75).setDepth(2.5).setData("x", x);
		this.worldBugs.push({ img, row });
	}

	private collectBug(b: { img: Phaser.GameObjects.Image; row: number }) {
		this.worldBugs = this.worldBugs.filter(x => x !== b);
		const slot = this.tokens.slice(0, SLOTS).findIndex((t, i) => t === null && this.slotOpen[i] && !this.slotBlocked(i));
		if (slot < 0) {
			// sin sitio: se escapa por el costado
			this.tweens.add({ targets: b.img, x: b.img.x < W / 2 ? -60 : W + 60, angle: 90, duration: 700, onComplete: () => b.img.destroy() });
			return;
		}
		const r = this.slotRect(slot);
		const hp = bugHp(this.bugsThisWorld++);
		const hpText = this.add.graphics().setDepth(36);
		const bug = { img: b.img.setDepth(35), hp, maxHp: hp, ready: false, hpText };
		this.boardBugs[slot] = bug;
		this.tweens.add({
			targets: b.img, x: r.cx, y: r.cy, scale: 1, duration: 450, ease: "Cubic.easeIn",
			onComplete: () => {
				bug.ready = true;
				sfx.play("bugLand");
				this.tweens.add({ targets: b.img, scaleX: 1.2, scaleY: 0.85, duration: 90, yoyo: true });
				if (!this.bugTipShown) { this.bugTipShown = true; if (tut.done("bug")) this.tapHint(r.cx, r.cy, 0xffb3a7); else this.tutTap("bug", r.cx, r.cy); }
			}
		});
		this.updateSlots();
	}

	/** Sin combustible: no hay gema en el núcleo ni gemas con carga en el tablero (ni gemas llegando). */
	private outOfFuel() {
		if (this.tokens[CORE] || this.hiddenSlots.size) return false;
		for (let i = 0; i < SLOTS; i++) {
			const t = this.tokens[i];
			if (t && (t.charge >= 0.01 || this.arriving[i] > 0.001)) return false;
		}
		return true;
	}

	/** Reserva baja: la gema del núcleo está por agotarse y quedan pocas gemas con carga en el tablero. */
	private lowFuel() {
		const core = this.tokens[CORE];
		if (!core || core.charge >= LOW_FUEL_CORE || this.hiddenSlots.size) return false;
		let n = 0;
		for (let i = 0; i < SLOTS; i++) {
			const t = this.tokens[i];
			if (t && (t.charge >= 0.01 || this.arriving[i] > 0.001)) n++;
		}
		return n <= LOW_FUEL_BOARD_GEMS;
	}

	/** ¿La punta ya está apoyada en una roca? (sin combustible ahí se queda quieto) */
	private blockingRockTouching() {
		const rock = this.blockingRock();
		return !!rock && this.depthPx >= rock.row * T + 14 - 0.5;
	}

	/**
	 * Sin combustible (Pat: que siempre haya gemas): cae sola una gema básica (Cuarzo Lv.1) desde arriba a un casillero libre;
	 * si no hay lugar en el tablero, va directo al núcleo.
	 */
	private dropFreeGem() {
		let slot = this.findSlot(this.tokens, 0);
		const toCore = slot < 0;
		let add = 0;
		let tok: Token | null = null;
		if (toCore) {
			slot = CORE;
			this.tokens[CORE] = { color: 0, charge: FREE_GEM_CHARGE };
			this.hiddenSlots.add(CORE);
		} else {
			tok = this.tokens[slot]!;
			add = Math.min(FREE_GEM_CHARGE, 1 - tok.charge);
			tok.charge += add;
			this.arriving[slot] += add;
		}
		const r = this.slotRect(slot);
		const x0 = W / 2 + Phaser.Math.Between(-120, 120), y0 = -40;
		const gem = this.add.image(x0, y0, gemKey(0)).setDepth(48).setScale(0.6);
		const glow = this.add.circle(x0, y0, 26, GEM_TYPES[0].color, 0.5).setDepth(47).setBlendMode(Phaser.BlendModes.ADD);
		sfx.play("bugLand");
		this.tweens.add({ targets: [gem, glow], scale: 1.1, duration: 500, ease: "Sine.easeOut" });
		this.tweens.add({
			targets: [gem, glow], x: r.cx, y: r.cy, duration: 900, ease: "Cubic.easeIn",
			onComplete: () => {
				gem.destroy(); glow.destroy();
				if (toCore) { this.hiddenSlots.delete(CORE); this.gemToEnergy(0); this.coreEquipped(); }
				else { const at = this.tokens.indexOf(tok); if (at >= 0) this.arriving[at] = Math.max(0, this.arriving[at] - add); }
				this.starFx.explode(8, r.cx, r.cy);
				this.tweens.add({ targets: this.slotFill[slot], scale: GS * 1.2, duration: 120, yoyo: true });
				this.updateSlots();
			}
		});
		this.updateSlots();
	}

	/**
	 * Regalo del 1.er jefe de roca (Pat, 15 dic; una sola vez por jugador): el jefe suelta un Diamante que vuela a un
	 * casillero libre. Ese Diamante llena el mega láser entero al tocarlo, y la manito enseña a tocarlo y luego a disparar.
	 */
	private bossGiftGem(x: number, y: number) {
		const slot = this.tokens.slice(0, SLOTS).findIndex((t, i) => t === null && this.slotOpen[i] && !this.slotBlocked(i) && this.arriving[i] < 0.001);
		if (slot < 0) return;   // tablero lleno: lo intenta con el próximo jefe
		this.giftFull = !tut.done("bossGem");   // solo el primero llena el láser entero
		tut.mark("bossGem");
		this.tokens[slot] = { color: FINAL_GEM, charge: 1 };
		this.giftSlot = slot;
		this.hiddenSlots.add(slot);
		this.clearTutHand();
		this.lockHintAt = this.time.now + 9000;   // que la manito del candado no tape la del Diamante
		const r = this.slotRect(slot);
		// misma celebración que la fusión final: pantalla oscura, la gema sube al centro girando entre rayos, estallido de luz
		sfx.play("finalFusion");
		const mx = W / 2, my = 500 + DY / 2;
		const dim = this.add.rectangle(W / 2, H / 2, VW, H, 0x05030a, 0).setDepth(64);
		this.tweens.add({ targets: dim, fillAlpha: 0.55, duration: 300 });
		const rays = this.add.image(mx, my, "rays").setDepth(65).setTint(LASER_COLOR).setBlendMode(Phaser.BlendModes.ADD).setScale(0.2).setAlpha(0);
		const rays2 = this.add.image(mx, my, "rays").setDepth(65).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.1).setAlpha(0);
		this.tweens.add({ targets: rays, angle: 220, duration: 2200 });
		this.tweens.add({ targets: rays2, angle: -260, duration: 2200 });
		const gem = this.add.image(x, y, gemKey(FINAL_GEM)).setDepth(67).setScale(0.4).setAlpha(0);
		this.tweens.add({ targets: gem, alpha: 1, duration: 120, delay: 150 });
		this.tweens.add({ targets: gem, x: mx, y: my, scale: 3.2, angle: 360, duration: 700, delay: 200, ease: "Cubic.easeOut",
			onUpdate: () => { if (Math.random() < 0.5) { this.sparkles.setParticleTint(LASER_COLOR); this.sparkles.explode(1, gem.x, gem.y); } } });
		this.time.delayedCall(900, () => {
			this.tweens.add({ targets: rays, scale: 1.9, alpha: 0.95, duration: 300, ease: "Back.easeOut" });
			this.tweens.add({ targets: rays2, scale: 1.2, alpha: 0.7, duration: 300, ease: "Back.easeOut" });
			const flashC = this.add.circle(mx, my, 70, 0xffffff, 1).setDepth(66).setBlendMode(Phaser.BlendModes.ADD);
			this.tweens.add({ targets: flashC, scale: 3, alpha: 0, duration: 380, ease: "Cubic.easeOut", onComplete: () => flashC.destroy() });
			[0, 120, 240].forEach(dl => {
				const ring = this.add.circle(mx, my, 50).setStrokeStyle(6, dl === 120 ? 0xffffff : LASER_COLOR, 1).setDepth(66);
				this.tweens.add({ targets: ring, scale: 4, alpha: 0, delay: dl, duration: 600, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
			});
			this.confettiFx.explode(50, mx, my);
			this.starFx.setParticleTint(LASER_COLOR); this.starFx.explode(20, mx, my);
			this.cameras.main.shake(350, 0.012);
			this.tweens.add({ targets: gem, scale: 3.6, duration: 140, yoyo: true });
		});
		this.tweens.add({ targets: [rays, rays2], alpha: 0, delay: 1500, duration: 350, onComplete: () => { rays.destroy(); rays2.destroy(); } });
		this.tweens.add({ targets: dim, fillAlpha: 0, delay: 1500, duration: 350, onComplete: () => dim.destroy() });
		// y baja girando a su casillero
		this.tweens.add({
			targets: gem, x: r.cx, y: r.cy, scale: GS, angle: 720, delay: 1450, duration: 450, ease: "Cubic.easeIn",
			onUpdate: () => { this.starFx.setParticleTint(LASER_COLOR); if (Math.random() < 0.7) this.starFx.explode(1, gem.x, gem.y); },
			onComplete: () => {
				gem.destroy();
				const flashB = this.add.circle(r.cx, r.cy, 50, 0xffffff, 1).setDepth(77).setBlendMode(Phaser.BlendModes.ADD);
				this.tweens.add({ targets: flashB, scale: 2, alpha: 0, duration: 300, onComplete: () => flashB.destroy() });
				this.cameras.main.shake(200, 0.008);
				this.hiddenSlots.delete(slot);
				this.burstFx.setParticleTint(LASER_COLOR); this.burstFx.explode(16, r.cx, r.cy);
				this.tweens.add({ targets: this.slotFill[slot], scale: GS * 1.3, duration: 140, yoyo: true });
				this.updateSlots();
				const wasOn = this.laserOn;
				if (!this.laserOn && !this.laserComing) this.showLaser(true, 0);
				// la manito toca el Diamante (la 1.ª vez ya la pone showLaser); una vez lleno, señala el láser
				if (wasOn || tut.done("laser")) this.time.delayedCall(900, () => {
					if (this.giftSlot === slot && this.tokens[slot]?.color === FINAL_GEM && !this.drag) {
						this.clearTutHand(); this.tutHintAt = this.time.now + 1900; this.tapHand(r.cx, r.cy);
					}
				});
			}
		});
		poki.measure("gift", this.giftFull ? "boss_diamond_first" : "boss_diamond", "visible");
	}

	/** Bichos de rescate: sin combustible llega uno; con la reserva baja llegan más seguido (hasta LOW_FUEL_MAX_BUGS). */
	private rescueCheck(delta: number) {
		const out = this.outOfFuel(), low = !out && this.lowFuel();
		const bugs = this.boardBugs.filter(b => b).length;
		if ((!out && !low) || (!out && bugs >= LOW_FUEL_MAX_BUGS)) { this.rescueWait = 0; return; }
		this.rescueWait += delta;
		if (this.rescueWait < (out ? RESCUE_DELAY : LOW_FUEL_BUG_EVERY)) return;
		this.rescueWait = 0;
		if (out) { this.dropFreeGem(); return; }   // sin combustible: gema básica gratis, sin bicho que aplastar
		const slot = this.tokens.slice(0, SLOTS).findIndex((t, i) => t === null && this.slotOpen[i] && !this.slotBlocked(i));
		if (slot < 0) return;
		// entra caminando desde el costado de la pantalla
		const r = this.slotRect(slot);
		const img = this.add.image(-50, r.cy, "bug").setDepth(35).setAngle(90);
		const hpText = this.add.graphics().setDepth(36);
		const rhp = Math.min(RESCUE_BUG_HP, bugHp(this.bugsThisWorld));   // nunca más duro que los escarabajos de ese momento
		const bug = { img, hp: rhp, maxHp: rhp, ready: false, hpText };
		this.boardBugs[slot] = bug;
		this.tweens.add({ targets: img, y: { from: r.cy - 6, to: r.cy + 6 }, duration: 90, yoyo: true, repeat: 4 });
		this.tweens.add({
			targets: img, x: r.cx, duration: 800, ease: "Sine.easeOut",
			onComplete: () => {
				bug.ready = true;
				sfx.play("bugLand");
				this.tweens.add({ targets: img, scaleX: 1.2, scaleY: 0.85, duration: 90, yoyo: true });
				this.tapHint(r.cx, r.cy, 0xffb3a7);
			}
		});
		this.updateSlots();
	}

	/** Al aplastar un bicho sin combustible (o con la reserva baja): suelta gemas de bajo nivel que vuelan a casilleros libres. */
	private dropRescueGems(x: number, y: number) {
		const low = [0, 1, 2].filter(t => this.unlocked[t]);
		const types = low.length ? low : [0];
		let dropped = 0;
		for (let k = 0; k < RESCUE_GEMS; k++) {
			const type = Phaser.Utils.Array.GetRandom(types);
			const slot = this.findSlot(this.tokens, type);
			if (slot < 0) break;
			const tok = this.tokens[slot]!;
			const add = Math.min(RESCUE_CHARGE, 1 - tok.charge);
			if (add <= 0) continue;
			tok.charge += add;
			this.arriving[slot] += add;
			dropped++;
			const r = this.slotRect(slot);
			const gem = this.add.image(x, y, gemKey(type)).setDepth(48).setScale(0.3);
			const glow = this.add.circle(x, y, 22, GEM_TYPES[type].color, 0.5).setDepth(47).setBlendMode(Phaser.BlendModes.ADD);
			// salta del bicho y luego vuela a su casillero
			this.tweens.add({ targets: [gem, glow], y: y - 70 - k * 20, x: x + (k - (RESCUE_GEMS - 1) / 2) * 50, scale: 1.1,
				duration: 260, ease: "Back.easeOut" });
			this.tweens.add({
				targets: [gem, glow], x: r.cx, y: r.cy, scale: 0.9, delay: 380 + k * 120, duration: 380, ease: "Cubic.easeIn",
				onComplete: () => {
					gem.destroy(); glow.destroy();
					const at = this.tokens.indexOf(tok);   // pudo moverse o fusionarse mientras volaba
					if (at >= 0) this.arriving[at] = Math.max(0, this.arriving[at] - add);
					this.starFx.explode(6, r.cx, r.cy);
					this.tweens.add({ targets: this.slotFill[slot], scale: GS * 1.2, duration: 120, yoyo: true });
					this.updateSlots();
				}
			});
		}
	}

	/** Los bichos en el tablero se mueven: patitas (giro) y pequeños pasos dentro del casillero. */
	private animateBoardBugs(time: number) {
		this.boardBugs.forEach((bug, i) => {
			if (!bug || !bug.ready) return;
			const r = this.slotRect(i);
			const t = time / 1000 + i * 1.7;
			bug.img.setPosition(r.cx + Math.sin(t * 1.3) * 12, r.cy + Math.cos(t * 0.9) * 8)
				.setAngle(Math.sin(t * 1.3 + Math.PI / 2) * 25 + Math.sin(time / 45) * 4);
			this.drawBugPips(bug.hpText, r.x + r.w - 6, r.y + r.h - 6, bug.hp, bug.maxHp);
		});
	}

	private squashBug(i: number) {
		const bug = this.boardBugs[i];
		if (!bug || !bug.ready) return;
		tut.mark("bug");
		bug.hp--;
		const x = bug.img.x, y = bug.img.y;
		this.burstFx.setParticleTint(0xc77b30);
		this.burstFx.explode(6, x, y);
		this.shakeCam(60, 0.002);
		if (bug.hp > 0) {
			sfx.play("bugHit");
			// golpe: se aplasta un momento y parpadea en rojo
			this.tweens.killTweensOf(bug.img);
			bug.img.setScale(1);
			this.tweens.add({ targets: bug.img, scaleX: 1.25, scaleY: 0.6, duration: 70, yoyo: true });
			bug.img.setTint(0xff7a6a);
			this.time.delayedCall(70, () => bug.img.clearTint());
			return;
		}
		this.killBug(i);
	}

	/** Aplasta del todo el bicho del casillero `i` (splat, monedas). */
	private killBug(i: number) {
		const bug = this.boardBugs[i];
		if (!bug) return;
		const x = bug.img.x, y = bug.img.y;
		this.boardBugs[i] = null;
		bug.hpText.destroy();
		sfx.play("bugSquash");
		if (this.outOfFuel() || this.lowFuel()) this.time.delayedCall(200, () => this.dropRescueGems(x, y));
		this.tweens.killTweensOf(bug.img);
		this.tweens.add({ targets: bug.img, scaleX: 1.6, scaleY: 0.2, alpha: 0, duration: 260, ease: "Cubic.easeOut", onComplete: () => bug.img.destroy() });
		const splat = this.add.circle(x, y, 30, 0x8a4a1a, 0.85).setDepth(34).setScale(0.3);
		this.tweens.add({ targets: splat, scale: 1.2, duration: 120, ease: "Back.easeOut" });
		this.tweens.add({ targets: splat, alpha: 0, delay: 500, duration: 600, onComplete: () => splat.destroy() });
		this.burstFx.setParticleTint(0x9be35a);
		this.burstFx.explode(14, x, y);
		this.burstFx.setParticleTint(0xc77b30);
		this.burstFx.explode(12, x, y);
		this.shakeCam(140, 0.005);
		for (let k = 0; k < BUG_COINS; k++) {
			const coin = this.add.image(x, y, "coin").setDepth(46);
			this.tweens.add({
				targets: coin, x: this.coinIcon.x, y: this.coinIcon.y, scale: 0.6, duration: 520, delay: 120 + k * 80, ease: "Cubic.easeIn",
				onComplete: () => { coin.destroy(); this.coins++; this.bumpCoins(); }
			});
		}
		this.updateSlots();
	}

	// ---------- trituradora (destruir gemas) ----------

	private crusherGlow!: Phaser.GameObjects.Arc;
	private crusherBin!: Phaser.GameObjects.Image;
	private crusherLid!: Phaser.GameObjects.Image;
	private crusherLidY = 0;          // posición del lid cerrado
	private crusherCoin!: Phaser.GameObjects.Image;
	private crusherText!: Phaser.GameObjects.Text;
	private crusherSpin = 0;          // traqueteo del basurero tras tragarse una gema (se apaga solo)
	private crusherHot = false;       // hay una gema arrastrada encima
	private crushTaught = false;      // ya destruyó una gema: deja de enseñar el gesto
	private stuckMs = 0;              // tiempo con el tablero lleno y sin parejas
	private swapWait = 0;             // tiempo atascado sin tener un "cambio" (para que llegue solo)
	private swapNextAt = 0;           // antes de esta hora no se regala otro

	private crushRect() {
		const { x, y, w, h } = CRUSH_BOX;
		return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
	}

	private inCrusher(x: number, y: number) {
		const r = this.crushRect();
		return x >= r.x - 10 && x <= r.x + r.w + 10 && y >= r.y - 10 && y <= r.y + r.h + 10;
	}

	/**
	 * Basurero de gemas (pixel art, se escala ×2 con NEAREST): cuerpo con nervaduras y una gema
	 * en el frente, y la tapa aparte para que se abra al arrastrarle una gema.
	 */
	private buildCrusherTextures() {
		const PAL: Record<string, string> = {
			K: "#0a0e14", L: "#dfe7f2", M: "#9aa6ba", D: "#5c6678", d: "#454e5e",
			w: "#ffffff", C: "#5ee0f0", c: "#2a9fc0", b: "#1c5f86"
		};
		const paint = (key: string, rows: string[]) => {
			const w = rows[0].length, h = rows.length;
			this.canvasTex(key, w, h, ctx => {
				rows.forEach((row, y) => [...row].forEach((ch, x) => {
					if (!PAL[ch]) return;
					ctx.fillStyle = PAL[ch]; ctx.fillRect(x, y, 1, 1);
				}));
			});
		};
		paint("crushLid", [
			"......KKKKKKKK......",
			"......KMMMMMMK......",
			"......KMKKKKMK......",
			"KKKKKKKKKKKKKKKKKKKK",
			"KLLLLLLLLLLLLLLLLLMK",
			"KMMMMMMMMMMMMMMMMMDK",
			"KKKKKKKKKKKKKKKKKKKK",
		]);
		paint("crushBin", [
			".KKKKKKKKKKKKKKKKKK.",
			".KDDDDDDDDDDDDDDDDK.",
			".KLMMDMMMMMMMMDMMDK.",
			".KLMLDMKKKKKKMDLMDK.",
			".KLMLDKwCCCCcKDLMDK.",
			"..KMLDKCCCCccKDLDK..",
			"..KMLDKCCCcccKDLDK..",
			"..KMLDMKCccbKMDLDK..",
			"..KMLDMMKcbKMMDLDK..",
			"..KMLDMMMKKMMMDLDK..",
			"..KMLDMMMMMMMMDLDK..",
			"..KMLDMMMMMMMMDLDK..",
			"...KLDMMMMMMMMDLK...",
			"...KdDDDDDDDDDDdK...",
			"...KKKKKKKKKKKKKK...",
		]);
	}

	/** Casillero de la trituradora, a la derecha de los modificadores: dos engranajes que muelen la gema que le sueltes. */
	private buildCrusher() {
		const r = this.crushRect();
		const g = this.add.graphics().setDepth(30);
		g.fillStyle(0x000000, 0.4); g.fillRoundedRect(r.x + 2, r.y + 6, r.w, r.h, 8);
		g.fillStyle(UI_EDGE_DARK, 1); g.fillRoundedRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 10);
		g.fillStyle(UI_EDGE, 1); g.fillRoundedRect(r.x, r.y, r.w, r.h, 8);
		g.fillStyle(UI_EDGE_SH, 1); g.fillRoundedRect(r.x + 2, r.y + 3, r.w - 4, r.h - 5, 7);
		g.fillStyle(SLOT, 1); g.fillRoundedRect(r.x + 4, r.y + 4, r.w - 8, r.h - 8, 6);
		// franja de peligro abajo
		const sx = r.x + 6, sw = r.w - 12, sy = r.y + r.h - 15, sh = 8;
		g.fillStyle(0xf2c94c, 1); g.fillRect(sx, sy, sw, sh);
		g.fillStyle(0x1a1d24, 1);
		for (let x = sx - 8; x < sx + sw; x += 10) {
			const cl = (v: number) => Phaser.Math.Clamp(v, sx, sx + sw);
			g.fillTriangle(cl(x), sy + sh, cl(x + 5), sy, cl(x + 10), sy);
			g.fillTriangle(cl(x), sy + sh, cl(x + 10), sy, cl(x + 5), sy + sh);
		}
		this.crusherGlow = this.add.circle(r.cx, r.cy, 38, 0xff5a3c, 0).setDepth(30.5).setBlendMode(Phaser.BlendModes.ADD);
		// basurero de gemas: el cuerpo se apoya sobre la franja y la tapa bisagra a la izquierda
		const binBottom = sy - 1;
		this.crusherBin = this.add.image(r.cx, binBottom, "crushBin").setOrigin(0.5, 1).setScale(2).setDepth(34.1);
		this.crusherLidY = binBottom - 30 + 2;
		this.crusherLid = this.add.image(r.cx - 16, this.crusherLidY, "crushLid").setOrigin(0.1, 1).setScale(2).setDepth(34.2);
		this.crusherCoin = this.add.image(r.cx - 14, r.y - 20, "coin").setScale(0.75).setDepth(81).setVisible(false);
		this.crusherText = this.add.text(r.cx - 2, r.y - 20, "", {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(20), color: "#f2c94c", stroke: "#0a0e14", strokeThickness: 5
		}).setOrigin(0, 0.5).setDepth(81).setVisible(false);
	}

	/** ¿El tablero está lleno (todos los casilleros abiertos ocupados)? */
	private boardFull() {
		for (let i = 0; i < SLOTS; i++) if (this.slotOpen[i] && !this.slotBlocked(i) && !this.tokens[i]) return false;
		return true;
	}

	private updateCrusher(delta: number) {
		if (!this.crusherBin) return;
		this.crusherSpin = Math.max(0, this.crusherSpin - delta * 0.0015);
		// traqueteo tras tragarse una gema (o mientras enseña la pista)
		const shake = this.crusherSpin > 0 ? Math.sin(this.time.now * 0.06) * this.crusherSpin * 4 : 0;
		this.crusherBin.setAngle(shake);
		// tablero atascado (lleno y sin parejas): la trituradora late y enseña a arrastrarle una gema
		const stuck = !this.drag && !this.exiting && this.boardFull() && !this.hasPair();
		// el power-up "cambio" llega solo al rato; mientras esté a mano, la manito lo señala a él y no a la trituradora
		const swap = this.boardMods[SWAP_SLOT];
		this.swapWait = stuck && !swap ? this.swapWait + delta : 0;
		if (this.swapWait >= SWAP_RESCUE_MS && this.time.now >= this.swapNextAt && this.swapTarget(new Set()) >= 0) { this.swapWait = 0; this.rescueSwap(); }
		this.stuckMs = stuck && !swap ? this.stuckMs + delta : 0;
		if (stuck && this.stuckMs >= CRUSH_HINT_AFTER) {
			this.stuckMs = CRUSH_HINT_AFTER - CRUSH_HINT_EVERY;
			this.crushHintFx();
		}
	}

	/** Pista: la trituradora brilla y (hasta que la use) una gema fantasma viaja del tablero a la trituradora. */
	private crushHintFx() {
		const r = this.crushRect();
		this.crusherSpin = Math.max(this.crusherSpin, 0.5);
		this.tweens.add({ targets: this.crusherGlow, fillAlpha: { from: 0, to: 0.55 }, duration: 260, yoyo: true, repeat: 2 });
		this.tweens.add({ targets: this.crusherBin, scale: 2.15, duration: 160, yoyo: true, repeat: 2 });
		if (!this.crusherHot) this.lidOpen(true, 160, () => this.time.delayedCall(500, () => { if (!this.crusherHot) this.lidOpen(false); }));
		if (this.crushTaught) return;
		// la gema más pobre del tablero es la candidata
		let best = -1;
		for (let i = 0; i < SLOTS; i++) {
			const t = this.tokens[i];
			if (!t || !this.canDrag(i)) continue;
			const b = best >= 0 ? this.tokens[best]! : null;
			if (!b || t.color < b.color || (t.color === b.color && t.charge < b.charge)) best = i;
		}
		if (best < 0) return;
		const s = this.slotRect(best);
		const ghost = this.add.image(s.cx, s.cy, gemKey(this.tokens[best]!.color)).setScale(GS).setAlpha(0).setDepth(84);
		const hand = this.textures.exists("tapHand") ? this.add.image(s.cx, s.cy + 14, "tapHand").setOrigin(0.4, 0).setDepth(85).setAlpha(0) : null;
		const parts = hand ? [ghost, hand] : [ghost];
		this.tweens.add({ targets: parts, alpha: 0.85, duration: 200 });
		this.tweens.add({ targets: ghost, x: r.cx, y: r.cy, delay: 300, duration: 750, ease: "Sine.easeInOut" });
		if (hand) this.tweens.add({ targets: hand, x: r.cx, y: r.cy + 14, delay: 300, duration: 750, ease: "Sine.easeInOut" });
		this.tweens.add({ targets: parts, alpha: 0, delay: 1150, duration: 250, onComplete: () => parts.forEach(p => p.destroy()) });
	}

	/** Arrastrando una gema sobre la trituradora: brilla, acelera y muestra las monedas que devuelve. */
	private crusherHover(on: boolean) {
		if (on === this.crusherHot) return;
		this.crusherHot = on;
		const tok = on && this.drag ? this.tokens[this.drag.from] : null;
		this.tweens.killTweensOf(this.crusherGlow);
		this.crusherGlow.setFillStyle(0xff5a3c, tok ? 0.5 : 0);
		this.crusherCoin.setVisible(!!tok);
		this.crusherText.setVisible(!!tok).setText(tok ? `+${crushCoins(tok)}` : "");
		if (this.drag) this.tweens.add({ targets: this.drag.img, scale: tok ? 0.85 : 1.5, duration: 100 });
		this.lidOpen(!!tok);
	}

	/** Abre o cierra la tapa del basurero (gira sobre la bisagra izquierda y se levanta un poco). */
	private lidOpen(open: boolean, duration = 120, onComplete?: () => void) {
		this.tweens.killTweensOf(this.crusherLid);
		this.tweens.add({
			targets: this.crusherLid, angle: open ? -38 : 0, y: this.crusherLidY - (open ? 4 : 0),
			duration, ease: open ? "Back.easeOut" : "Cubic.easeIn", onComplete
		});
	}

	/** Suelta una gema en la trituradora: se hunde entre los engranajes, se hace polvo y devuelve monedas. */
	private crushGem(from: number, img: Phaser.GameObjects.Image) {
		const tok = this.tokens[from];
		if (!tok) { img.destroy(); this.updateSlots(); return; }
		this.tokens[from] = null;
		this.crushTaught = true; this.stuckMs = 0;
		tut.mark("crush");
		this.updateSlots();
		const r = this.crushRect();
		const color = GEM_TYPES[tok.color].color;
		const n = crushCoins(tok);
		this.lidOpen(true, 80);
		this.tweens.add({
			targets: img, x: r.cx, y: this.crusherLidY - 14, scale: 0.9, duration: 110, ease: "Cubic.easeOut",
			onComplete: () => {
				// la gema cae dentro del basurero, la tapa se cierra de golpe y el basurero la muele
				this.tweens.add({ targets: img, y: this.crusherLidY + 8, scale: 0.35, alpha: 0, angle: 30, duration: 180, ease: "Cubic.easeIn", onComplete: () => img.destroy() });
				this.time.delayedCall(150, () => {
					this.lidOpen(false, 90);
					this.crusherSpin = 1.4;
					sfx.play("rockSmash");
					this.tweens.add({ targets: this.crusherBin, scaleX: 2.25, scaleY: 1.8, duration: 70, yoyo: true, ease: "Quad.easeOut" });
				});
				this.time.delayedCall(240, () => {
					this.burstFx.setParticleTint(color);
					this.burstFx.explode(16, r.cx, r.cy);
					this.burstFx.setParticleTint(0x9a9daa);
					this.burstFx.explode(8, r.cx, r.cy);
					this.shakeCam(110, 0.003);
					const flies = Math.min(n, 8);
					for (let k = 0; k < flies; k++) {
						const amount = k === flies - 1 ? n - (flies - 1) : 1;
						const coin = this.add.image(r.cx, r.cy, pileKey(amount)).setDepth(46).setScale(coinScale(amount));
						this.tweens.add({
							targets: coin, x: this.coinIcon.x, y: this.coinIcon.y, scale: 0.6, duration: 520, delay: 80 + k * 70, ease: "Cubic.easeIn",
							onComplete: () => { coin.destroy(); this.coins += amount; this.bumpCoins(amount); }
						});
					}
				});
			}
		});
	}

	/** Era nueva (mundo 5, 9…): la colección vuelve a empezar, ahora con gemas engarzadas. */
	private newEraFx() {
		const st = SETTINGS[gemSet];
		const cx = W / 2, cy = 560 + DY / 2;
		sfx.play("discover");
		const rays = this.add.image(cx, cy, "rays").setDepth(66).setTint(st.glow).setBlendMode(Phaser.BlendModes.ADD).setScale(0.2).setAlpha(0);
		const gem = this.add.image(cx, cy, gemKey(0)).setDepth(67).setScale(0);
		const name = this.add.text(cx, cy + 92, tl("GEMAS DE {0}", upper(tl(st.name))), {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(34), color: css(st.metal[2]), stroke: "#0a0e14", strokeThickness: 8
		}).setOrigin(0.5).setDepth(67).setAlpha(0);
		this.tweens.add({ targets: rays, scale: 1.6, alpha: 0.9, duration: 350, ease: "Back.easeOut" });
		this.tweens.add({ targets: rays, angle: 200, duration: 3200 });
		this.tweens.add({ targets: gem, scale: 2.6, duration: 450, ease: "Back.easeOut" });
		this.tweens.add({ targets: gem, angle: { from: -10, to: 10 }, duration: 260, yoyo: true, repeat: 3, delay: 450 });
		this.tweens.add({ targets: name, alpha: 1, delay: 300, duration: 300 });
		this.confettiFx.explode(40, cx, cy);
		this.starFx.setParticleTint(st.glow);
		this.time.delayedCall(250, () => this.starFx.explode(14, cx, cy));
		this.tweens.add({ targets: [rays, gem, name], alpha: 0, delay: 2800, duration: 500, onComplete: () => { rays.destroy(); gem.destroy(); name.destroy(); } });
	}

	// ---------- mega láser ----------

	/** Casillero del láser sobre el núcleo (escondido hasta el primer Diamante del mundo). */
	private buildLaser() {
		const b = LASER_BOX, hw = b.w / 2, hh = b.h / 2;
		const g = this.add.graphics();
		// tubo corto que lo une con el núcleo
		g.fillStyle(UI_EDGE_DARK, 1); g.fillRect(-11, hh, 22, CORE_BOX.y - (b.y + b.h) + 6);
		g.fillStyle(UI_EDGE, 1); g.fillRect(-8, hh, 16, CORE_BOX.y - (b.y + b.h) + 6);
		this.drawPanel(g, -hw - 9, -hh - 9, b.w + 18, b.h + 18, 18);
		this.drawWell(g, -hw, -hh, b.w, b.h, 14);
		this.laserGlow = this.add.circle(0, 0, 44, LASER_COLOR, 0).setBlendMode(Phaser.BlendModes.ADD);
		this.laserFillG = this.add.graphics();
		// icono dibujado por Pat: taladro láser (fondo transparente para que se vea la carga detrás)
		const ic = this.laserIcon = this.add.image(0, 0, "laserIconPanel").setDisplaySize(84, 84);
		this.laserIconScale = ic.scaleX;
		// insignia con la gema final (Diamante del engarce de esta era): "con esta se recarga"
		const bx = hw + 8, by = -hh + 4;
		const badgeBg = this.add.graphics();
		badgeBg.fillStyle(UI_EDGE_DARK, 1); badgeBg.fillCircle(0, 0, 31);
		badgeBg.fillStyle(SLOT, 1); badgeBg.fillCircle(0, 0, 28);
		badgeBg.lineStyle(3, LASER_COLOR, 1); badgeBg.strokeCircle(0, 0, 28);
		// flechita que entra al casillero
		badgeBg.fillStyle(LASER_COLOR, 1); badgeBg.fillTriangle(-36, 18, -25, 29, -38, 31);
		const badgeGem = this.add.image(0, 0, gemKey(FINAL_GEM));
		badgeGem.setScale(44 / Math.max(badgeGem.width, badgeGem.height));
		this.laserBadge = this.add.container(bx, by, [badgeBg, badgeGem]);
		this.laserBadgeGem = badgeGem;
		this.laserBox = this.add.container(b.x + hw, b.y + hh, [g, this.laserGlow, this.laserFillG, ic, this.laserBadge]).setDepth(31).setVisible(false);
		this.laserZone = this.add.zone(b.x, b.y, b.w, b.h).setOrigin(0, 0).setDepth(34);
		this.laserZone.on("pointerdown", () => this.fireLaser());
		if (this.laserOn) this.showLaser(false);
		// volviendo del taller/tienda (o retomando) con gemas finales en el tablero: el láser se activa solo
		else if (this.tokens.some(t => t?.color === FINAL_GEM))   // tablero o núcleo
			this.time.delayedCall(900, () => { if (!this.laserOn && !this.laserComing && !this.exiting) this.showLaser(true, 0); });
	}

	private inLaser(x: number, y: number) {
		const b = LASER_BOX;
		return this.laserOn && x >= b.x - 12 && x <= b.x + b.w + 12 && y >= b.y - 12 && y <= b.y + b.h + 12;
	}

	/** Aparece el casillero (primer Diamante del mundo). */
	private showLaser(animate: boolean, delay = 250) {
		this.laserOn = true;
		this.laserBox.setVisible(true);
		this.laserZone.setInteractive({ useHandCursor: true });
		if (!animate) return;
		const cx = this.laserBox.x, cy = this.laserBox.y;
		this.laserBox.setScale(0);
		this.tweens.add({ targets: this.laserBox, scale: 1, duration: 450, delay, ease: "Back.easeOut" });
		this.time.delayedCall(delay, () => {
			if (delay > 0) sfx.play("discover");
			this.starFx.setParticleTint(LASER_COLOR); this.starFx.explode(12, cx, cy);
			const ring = this.add.circle(cx, cy, 40).setStrokeStyle(6, LASER_COLOR, 1).setDepth(76);
			this.tweens.add({ targets: ring, scale: 2.6, alpha: 0, duration: 600, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
		});
		// la primera vez: la manito lleva un Diamante al casillero
		if (!tut.done("laser")) this.time.delayedCall(1400, () => {
			const i = this.tokens.slice(0, SLOTS).findIndex(t => t?.color === FINAL_GEM);
			if (i >= 0 && !this.drag) { const r = this.slotRect(i); this.tapHand(r.cx, r.cy); }   // basta con tocarla
		});
	}

	/**
	 * Fusión de la gema final: sonido propio, la pantalla se oscurece, la gema sube al centro girando entre rayos
	 * y, si el láser aún no apareció en este mundo, vuela hasta su casillero y el láser nace justo cuando llega.
	 */
	private finalFusionFx(slot: number) {
		sfx.play("finalFusion");
		const r = this.slotRect(slot);
		const bringsLaser = !this.laserOn && !this.laserComing && !this.exiting;
		if (bringsLaser) this.laserComing = true;
		const mx = W / 2, my = 500 + DY / 2;
		const tx = LASER_BOX.x + LASER_BOX.w / 2, ty = LASER_BOX.y + LASER_BOX.h / 2;
		const dim = this.add.rectangle(W / 2, H / 2, VW, H, 0x05030a, 0).setDepth(64);
		this.tweens.add({ targets: dim, fillAlpha: 0.55, duration: 300 });
		const rays = this.add.image(mx, my, "rays").setDepth(65).setTint(LASER_COLOR).setBlendMode(Phaser.BlendModes.ADD).setScale(0.2).setAlpha(0);
		const rays2 = this.add.image(mx, my, "rays").setDepth(65).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.1).setAlpha(0);
		this.tweens.add({ targets: rays, angle: 220, duration: 2200 });
		this.tweens.add({ targets: rays2, angle: -260, duration: 2200 });
		const ghost = this.add.image(r.cx, r.cy, gemKey(FINAL_GEM)).setDepth(67).setScale(GS).setAlpha(0);
		// 1) sube al centro girando (0,2–0,9 s)
		this.tweens.add({ targets: ghost, alpha: 1, duration: 120, delay: 150 });
		this.tweens.add({ targets: ghost, x: mx, y: my, scale: 3.2, angle: 360, duration: 700, delay: 200, ease: "Cubic.easeOut",
			onUpdate: () => { if (Math.random() < 0.5) { this.sparkles.setParticleTint(LASER_COLOR); this.sparkles.explode(1, ghost.x, ghost.y); } } });
		// 2) estallido de luz en el centro (0,9 s), al compás del acorde
		this.time.delayedCall(900, () => {
			this.tweens.add({ targets: rays, scale: 1.9, alpha: 0.95, duration: 300, ease: "Back.easeOut" });
			this.tweens.add({ targets: rays2, scale: 1.2, alpha: 0.7, duration: 300, ease: "Back.easeOut" });
			const flashC = this.add.circle(mx, my, 70, 0xffffff, 1).setDepth(66).setBlendMode(Phaser.BlendModes.ADD);
			this.tweens.add({ targets: flashC, scale: 3, alpha: 0, duration: 380, ease: "Cubic.easeOut", onComplete: () => flashC.destroy() });
			[0, 120, 240].forEach(dl => {
				const ring = this.add.circle(mx, my, 50).setStrokeStyle(6, dl === 120 ? 0xffffff : LASER_COLOR, 1).setDepth(66);
				this.tweens.add({ targets: ring, scale: 4, alpha: 0, delay: dl, duration: 600, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
			});
			this.confettiFx.explode(50, mx, my);
			this.starFx.setParticleTint(LASER_COLOR); this.starFx.explode(20, mx, my);
			this.cameras.main.shake(350, 0.012);
			this.tweens.add({ targets: ghost, scale: 3.6, duration: 140, yoyo: true });
		});
		const finish = (delay: number) => {
			this.tweens.add({ targets: [rays, rays2], alpha: 0, delay, duration: 350, onComplete: () => { rays.destroy(); rays2.destroy(); } });
			this.tweens.add({ targets: dim, fillAlpha: 0, delay, duration: 350, onComplete: () => dim.destroy() });
		};
		if (bringsLaser) {
			// 3) vuela al casillero del láser (1,45–1,9 s) y el láser nace al llegar
			this.tweens.add({ targets: ghost, x: tx, y: ty, scale: 1, angle: 720, delay: 1450, duration: 450, ease: "Cubic.easeIn",
				onUpdate: () => { this.starFx.setParticleTint(LASER_COLOR); if (Math.random() < 0.7) this.starFx.explode(1, ghost.x, ghost.y); },
				onComplete: () => {
					ghost.destroy();
					this.laserComing = false;
					if (this.exiting) return;
					this.showLaser(true, 0);
					const flashB = this.add.circle(tx, ty, 50, 0xffffff, 1).setDepth(77).setBlendMode(Phaser.BlendModes.ADD);
					this.tweens.add({ targets: flashB, scale: 2.4, alpha: 0, duration: 300, onComplete: () => flashB.destroy() });
					this.burstFx.setParticleTint(LASER_COLOR); this.burstFx.explode(24, tx, ty);
					this.cameras.main.shake(200, 0.008);
				} });
			finish(1500);
		} else {
			// el láser ya estaba: la gema vuelve a su casillero
			this.tweens.add({ targets: ghost, x: r.cx, y: r.cy, scale: GS, alpha: 0, delay: 1350, duration: 400, ease: "Cubic.easeIn", onComplete: () => ghost.destroy() });
			finish(1300);
		}
	}

	/** Cada frame: aparece con el primer Diamante, se carga con el tiempo, dibuja el nivel. */
	private updateLaser(time: number, dt: number) {
		if (this.laserDive?.phase === "brake") this.updateLaserDive(dt);
		// el láser solo aparece al FUSIONAR la gema final (finalFusionFx); apoyado en el guardián se carga más rápido
		const onFinal = this.finalInContact();
		if (!this.laserOn) return;
		if (!this.laserDive && !this.laserBurning && !this.exiting && this.laserCharge < 1) {
			this.laserCharge = Math.min(1, this.laserCharge + dt / LASER_FILL_S * (onFinal ? LASER_FINAL_FILL : 1));
			if (this.laserCharge >= 1) this.laserReady();
		}
		// listo y frente al guardián: la mano señala el láser cada tanto
		if (onFinal && this.laserCharge >= 1 && !this.laserDive && time - this.laserNagAt > 4500) {
			this.laserNagAt = time;
			this.tapHint(this.laserBox.x, this.laserBox.y, LASER_COLOR);
		}
		// cargado y sin usar: la manito lo toca a los LASER_HAND_FIRST y luego cada LASER_HAND_EVERY
		if (this.laserCharge < 1 || this.laserDive || this.laserBurning || this.exiting) this.laserHandAt = 0;
		else if (this.laserHandAt === 0) this.laserHandAt = time + LASER_HAND_FIRST;
		else if (time >= this.laserHandAt && !this.drag && time - this.lastInputAt > 1200) {
			this.laserHandAt = time + LASER_HAND_EVERY;
			this.tutHintAt = Math.max(this.tutHintAt, time + 1900);   // que no se junte con otra manito
			this.tapHand(this.laserBox.x, this.laserBox.y);
		}
		this.laserShown += (this.laserCharge - this.laserShown) * Math.min(1, dt * 6);
		if (Math.abs(this.laserCharge - this.laserShown) < 0.002) this.laserShown = this.laserCharge;
		const b = LASER_BOX, inset = 4, full = this.laserCharge >= 1;
		const g = this.laserFillG;
		g.clear();
		const h = (b.h - inset * 2) * this.laserShown;
		if (h > 0.5) {
			const top = b.h / 2 - inset - h, round = h > b.h - 20 ? 10 : 0;
			g.fillStyle(LASER_COLOR, full ? 0.55 : 0.38);
			g.fillRoundedRect(-b.w / 2 + inset, top, b.w - inset * 2, h, { tl: round, tr: round, bl: 10, br: 10 });
			if (!full) { g.fillStyle(0xffffff, 0.5); g.fillRect(-b.w / 2 + inset + 2, top, b.w - inset * 2 - 4, 2); }
		}
		g.lineStyle(4, LASER_COLOR, full ? 1 : 0.55);
		g.strokeRoundedRect(-b.w / 2 + 2, -b.h / 2 + 2, b.w - 4, b.h - 4, 13);
		// lleno: late y brilla; arrastrando un Diamante: también brilla (aquí va)
		const carrying = this.drag && this.tokens[this.drag.from]?.color === FINAL_GEM;
		const pulse = 0.5 + 0.5 * Math.sin(time / 160);
		this.laserGlow.setAlpha(full ? 0.25 + 0.3 * pulse : carrying ? 0.15 + 0.2 * pulse : 0).setScale(full ? 1 + 0.12 * pulse : 1);
		this.laserIcon.setScale(this.laserIconScale * (full ? 1 + 0.06 * pulse : 1));
		// insignia del Diamante: se mece mientras falta carga y salta si llevas un Diamante encima
		const bob = Math.sin(time / 380);
		this.laserBadge.setY(-LASER_BOX.h / 2 + 4 + (full ? 0 : bob * 2));
		this.laserBadgeGem.setAngle(full ? 0 : bob * 8).setAlpha(full ? 0.7 : 1);
		this.laserBadge.setScale(carrying ? 1.15 + 0.1 * pulse : 1);
		if (full && Math.random() < dt * 6) {
			this.sparkles.setParticleTint(LASER_COLOR);
			this.sparkles.explode(1, this.laserBox.x + Phaser.Math.Between(-40, 40), this.laserBox.y + Phaser.Math.Between(-40, 40));
		}
	}

	private laserReady() {
		sfx.play("laserReady");
		const cx = this.laserBox.x, cy = this.laserBox.y;
		this.starFx.setParticleTint(LASER_COLOR); this.starFx.explode(10, cx, cy);
		this.tweens.add({ targets: this.laserBox, scale: 1.15, duration: 120, yoyo: true });
		if (!this.laserHinted) { this.laserHinted = true; this.time.delayedCall(300, () => this.tapHint(cx, cy, LASER_COLOR)); }
	}

	/** Suelta una gema en el casillero del láser. Solo acepta Diamantes (y si no está lleno). */
	private feedLaser(from: number, img: Phaser.GameObjects.Image): boolean {
		const tok = this.tokens[from];
		if (!tok) return false;
		const cx = this.laserBox.x, cy = this.laserBox.y;
		if (tok.color !== FINAL_GEM || this.laserCharge >= 1 || this.laserDive) {
			this.iconPop(cx, cy, "✕", "#ff6b5e"); sfx.play("nope");
			this.laserBox.setScale(1);
			return false;   // vuelve a su casillero (endDrag sigue)
		}
		const gift = from === this.giftSlot && this.giftFull;
		if (from === this.giftSlot) this.giftSlot = -1;
		this.tokens[from] = null;
		tut.mark("laser");
		this.clearTutHand();
		this.laserBox.setScale(1);
		this.updateSlots();
		this.tweens.add({
			targets: img, x: cx, y: cy, scale: 0.5, angle: 180, duration: 260, ease: "Cubic.easeIn",
			onComplete: () => {
				img.destroy();
				sfx.play("laserFeed");
				this.burstFx.setParticleTint(LASER_COLOR); this.burstFx.explode(14, cx, cy);
				this.starFx.setParticleTint(0xffffff); this.starFx.explode(6, cx, cy);
				const flashC = this.add.circle(cx, cy, 40, 0xffffff, 1).setDepth(77).setBlendMode(Phaser.BlendModes.ADD);
				this.tweens.add({ targets: flashC, scale: 1.8, alpha: 0, duration: 220, onComplete: () => flashC.destroy() });
				this.tweens.add({ targets: this.laserBox, scale: 1.12, duration: 90, yoyo: true });
				const was = this.laserCharge;
				this.laserCharge = gift ? 1 : Math.min(1, this.laserCharge + laserGemCharge());   // el regalo del jefe lo llena entero
				if (was < 1 && this.laserCharge >= 1) this.laserReady();
				if (gift) {   // y enseguida la manito señala el láser para dispararlo
					poki.measure("gift", "boss_diamond_first", "interact");
					this.time.delayedCall(700, () => { if (this.laserCharge >= 1 && !this.laserDive) { this.clearTutHand(); this.tutHintAt = this.time.now + 1900; this.tapHand(cx, cy); } });
				}
			}
		});
		return true;
	}

	/** Toque al casillero: si está lleno, empieza el disparo (frena, cuenta 3-2-1, dispara y cae). */
	private fireLaser() {
		if (this.drag) return;
		if (this.laserCharge < 1 || this.laserDive || this.laserBurning || this.exiting) {
			this.tweens.killTweensOf(this.laserBox);
			const x0 = LASER_BOX.x + LASER_BOX.w / 2;
			this.tweens.add({ targets: this.laserBox, x: { from: x0 - 8, to: x0 }, duration: 240, ease: "Elastic.easeOut", onComplete: () => this.laserBox.setX(x0) });
			return;
		}
		this.laserCharge = 0;
		const prev = this.throttle;   // al terminar, la palanca vuelve aquí
		this.laserDive = { phase: "brake", t: LASER_BRAKE_MS, count: LASER_COUNT, prev, target: 0, v: 0, boss: null };
		sfx.play("click");
		const cx = this.laserBox.x, cy = this.laserBox.y;
		this.burstFx.setParticleTint(LASER_COLOR); this.burstFx.explode(12, cx, cy);
		this.tweens.add({ targets: this.laserBox, scale: 0.85, duration: 90, yoyo: true });
		// frena solo: la palanca baja hasta apagado
		const lv = { t: this.throttle };
		this.tweens.add({
			targets: lv, t: 0, duration: LASER_BRAKE_MS * 0.8, ease: "Cubic.easeOut",
			onUpdate: () => this.setThrottle(lv.t, true), onComplete: () => this.setThrottle(0, true)
		});
	}

	/** Hasta dónde llega el rayo: LASER_DIVE_M m, o el primer jefe/guardián que haya en el camino. */
	private laserReach(): { target: number; boss: Rock | null } {
		const max = this.depthPx + LASER_DIVE_M * upg.laser() * T;   // tienda: "Láser" perfora más
		const boss = this.rocks.filter(r => r.red && r.hp > 0 && r.row * T + 14 >= this.depthPx - 1 && r.row * T + 14 <= max)
			.sort((a, b) => a.row - b.row)[0] ?? null;
		return { target: boss ? boss.row * T + 14 : max, boss };
	}

	/** Cada frame mientras dura el disparo del láser. */
	private updateLaserDive(dt: number) {
		const d = this.laserDive!;
		if (this.exiting) { this.endLaserDive(true); return; }
		d.t -= dt * 1000;
		if (d.phase === "brake") {
			if (d.t <= 0) { d.phase = "count"; d.t = 0; }
			return;
		}
		if (d.phase === "count") {
			if (d.t > 0) return;
			if (d.count > 0) { this.laserCountFx(d.count); d.count--; d.t = LASER_COUNT_MS; return; }
			// ¡fuego!
			d.phase = "fire"; d.t = LASER_WINDUP_MS;
			const reach = this.laserReach();
			d.target = reach.target;
			this.shootBeam();
			return;
		}
		this.sparkFx.explode(2, W / 2 + Phaser.Math.Between(-60, 60), TIP_Y);
		if (d.phase === "fire") {
			if (d.t <= 0) d.phase = "fall";
			return;
		}
		// caída por el hueco: rompe las rocas normales del tramo y frena sobre un jefe
		d.v = Math.min(LASER_MAX_V, d.v + LASER_ACCEL * dt);
		let next = Math.min(d.target, this.depthPx + d.v * dt);
		const ahead = this.rocks.filter(r => r.hp > 0 && r.row * T + 14 >= this.depthPx - 1 && r.row * T + 14 <= next)
			.sort((a, b) => a.row - b.row);
		for (const r of ahead) {
			if (r.red) { next = r.row * T + 14; d.boss = r; break; }   // jefe o guardián: aquí frena
			this.breakRock(r);
		}
		this.depthPx = Math.max(this.depthPx, next);
		this.digRows();
		if (Math.random() < 0.6) this.emitters[bandIndexForRow(Math.floor(this.depthPx / T))].explode(5, W / 2 + Phaser.Math.Between(-110, 110), TIP_Y - 10);
		if (d.boss || this.depthPx >= d.target - 0.5) this.endLaserDive();
	}

	/** Número grande de la cuenta regresiva sobre el taladro. */
	private laserCountFx(n: number) {
		sfx.play("laserCount", n);
		const t = this.add.text(W / 2, 300, String(n), {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(120), color: css(LASER_COLOR), stroke: "#1a0716", strokeThickness: 14
		}).setOrigin(0.5).setDepth(66).setScale(2.2).setAlpha(0);
		this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 220, ease: "Back.easeOut" });
		this.tweens.add({ targets: t, scale: 0.6, alpha: 0, delay: LASER_COUNT_MS - 200, duration: 180, onComplete: () => t.destroy() });
		const ring = this.add.circle(W / 2, TIP_Y - 10, 30).setStrokeStyle(6, LASER_COLOR, 1).setDepth(9.8);
		this.tweens.add({ targets: ring, scale: { from: 3, to: 0.6 }, alpha: { from: 0, to: 1 }, duration: LASER_COUNT_MS * 0.8, ease: "Cubic.easeIn", onComplete: () => ring.destroy() });
		this.shakeCam(120, 0.002 * (4 - n));
	}

	/** El rayo: de la punta del taladro hacia abajo. */
	private shootBeam() {
		sfx.play("laserFire");
		this.zapAllDrones();
		this.coolAllLava();
		const beam = this.laserBeam = this.add.graphics().setPosition(W / 2, 0).setDepth(9.7).setBlendMode(Phaser.BlendModes.ADD);
		const y0 = TIP_Y - 20, len = H - y0;
		beam.fillStyle(LASER_COLOR, 0.3); beam.fillRect(-85, y0, 170, len);
		beam.fillStyle(LASER_COLOR, 0.55); beam.fillRect(-52, y0, 104, len);
		beam.fillStyle(0xffc4f4, 0.9); beam.fillRect(-26, y0, 52, len);
		beam.fillStyle(0xffffff, 1); beam.fillRect(-10, y0, 20, len);
		beam.fillStyle(0xffffff, 0.9); beam.fillCircle(0, y0 + 10, 40);
		beam.setScale(0.05, 1);
		this.tweens.add({ targets: beam, scaleX: 1, duration: LASER_WINDUP_MS, ease: "Back.easeOut" });
		this.tweens.add({ targets: beam, alpha: { from: 1, to: 0.75 }, duration: 60, yoyo: true, repeat: -1 });
		this.shakeCam(LASER_WINDUP_MS + 500, 0.008);
	}

	/** Minimapa: durante la cuenta, la marca de hasta dónde llegará; al disparar, el rayo. */
	private drawMiniLaser(g: Phaser.GameObjects.Graphics, toY: (row: number) => number, ix: number, iw: number, iy: number, ih: number, time: number) {
		const d = this.laserDive;
		if (!d || d.phase === "brake") return;
		const cx = ix + iw / 2, tipY = Phaser.Math.Clamp(toY(this.depthPx / T), iy, iy + ih);
		const endRow = (d.phase === "count" ? this.laserReach().target : d.target) / T;
		const ey = Phaser.Math.Clamp(toY(endRow), iy, iy + ih);
		if (d.phase === "count") {
			const blink = Math.floor(time / 150) % 2 === 0;
			for (let y = tipY + 4; y < ey; y += 10) { g.fillStyle(LASER_COLOR, blink ? 0.9 : 0.5); g.fillRect(cx - 2, y, 4, 6); }
			g.lineStyle(3, LASER_COLOR, blink ? 1 : 0.6); g.strokeCircle(cx, ey, 9);
			g.lineBetween(cx - 14, ey, cx - 5, ey); g.lineBetween(cx + 5, ey, cx + 14, ey);
			return;
		}
		const fl = 0.75 + 0.25 * Math.sin(time / 30);
		g.fillStyle(LASER_COLOR, 0.35 * fl); g.fillRect(cx - 12, tipY, 24, ey - tipY);
		g.fillStyle(LASER_COLOR, 0.8 * fl); g.fillRect(cx - 6, tipY, 12, ey - tipY);
		g.fillStyle(0xffffff, fl); g.fillRect(cx - 2, tipY, 4, ey - tipY);
		g.fillStyle(0xffffff, 0.9); g.fillCircle(cx, ey, 7 * fl);
	}

	private endLaserDive(cancel = false) {
		const d = this.laserDive!;
		this.laserDive = null;
		const beam = this.laserBeam;
		this.laserBeam = null;
		if (!cancel) {
			this.shakeCam(260, 0.012);
			sfx.play("land");
			this.chunkFx.explode(20, W / 2, TIP_Y);
			this.emitters[bandIndexForRow(Math.floor(this.depthPx / T))].explode(24, W / 2, TIP_Y - 6);
			const boss = d.boss;
			if (boss && this.rocks.includes(boss)) {
				boss.touched = true;
				this.heat = Math.max(0, this.heat - LASER_COOL);
				if (boss.final && beam) { this.laserBurn(boss, LASER_FINAL * upg.laser() * (this.queenBare(boss) ? QUEEN_LASER_BARE : 1) / this.guardOf(boss), beam, d.prev); return; }
				this.damageRock(boss, this.laserBossFrac() / this.guardOf(boss), LASER_COLOR, true);
			} else this.boostMs = Math.min(this.boostMs + ROCK_BOOST_MS, 8000);
			// la palanca vuelve a donde estaba
			this.time.delayedCall(350, () => { if (!this.laserDive && !this.exiting) this.setThrottle(d.prev); });
		}
		if (beam) {
			this.tweens.killTweensOf(beam);
			this.tweens.add({ targets: beam, scaleX: 0, alpha: 0, delay: d.boss ? 250 : 80, duration: 220, ease: "Cubic.easeIn", onComplete: () => beam.destroy() });
		}
	}

	/** Vida que el láser le quita a un jefe rocoso: toda en el mundo 1 (de un disparo); después baja con la vida del mundo
	 *  y la sube la mejora Láser (nunca menos que LASER_BOSS). */
	private laserBossFrac() {
		return Math.max(LASER_BOSS, 1 / this.worldHp()) * upg.laser();
	}

	/** El taladro está apoyado en el guardián final. */
	private finalInContact() {
		const r = this.blockingRock();
		return !!r && !!r.final && this.inContact(r);
	}

	/**
	 * Punto débil del guardián: el rayo se queda encima quemándolo LASER_BURN_MS y le quita `frac` de su vida
	 * en LASER_BURN_TICKS golpes, con el guardián al rojo vivo, chispas, temblor y el daño total al final.
	 */
	private laserBurn(r: Rock, frac: number, beam: Phaser.GameObjects.Graphics, prevThrottle: number) {
		this.laserBurning = true;
		this.tweens.killTweensOf(beam);
		beam.setScale(1, 1).setAlpha(1);
		this.tweens.add({ targets: beam, scaleX: { from: 1.25, to: 0.9 }, duration: 70, yoyo: true, repeat: -1 });
		const cx = () => r.x, cy = () => Math.min(r.img.y + r.img.displayHeight * 0.4, UI_Y - 120);
		// resplandor sobre el guardián
		const glow = this.add.circle(cx(), cy(), 150, LASER_COLOR, 0.5).setDepth(9.6).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: glow, scale: { from: 0.8, to: 1.25 }, alpha: { from: 0.55, to: 0.25 }, duration: 110, yoyo: true, repeat: -1 });
		const ring = this.add.circle(cx(), cy(), 60).setStrokeStyle(10, 0xffffff, 1).setDepth(9.8);
		this.tweens.add({ targets: ring, scale: 4, alpha: 0, duration: 420, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
		this.cameras.main.flash(120, 255, 120, 230);
		sfx.play("weakHit");
		let done = 0;
		const step = frac / LASER_BURN_TICKS;
		const finish = () => {
			this.laserBurning = false;
			ev.remove();
			this.tweens.killTweensOf(glow);
			this.tweens.add({ targets: glow, scale: 2, alpha: 0, duration: 300, onComplete: () => glow.destroy() });
			this.tweens.killTweensOf(beam);
			this.tweens.add({ targets: beam, scaleX: 0, alpha: 0, duration: 260, ease: "Cubic.easeIn", onComplete: () => beam.destroy() });
			if (this.rocks.includes(r) && r.img.active) r.img.setTint(0xff6a55);
			this.time.delayedCall(250, () => { if (!this.laserDive && !this.exiting) this.setThrottle(prevThrottle); });
		};
		const ev = this.time.addEvent({
			delay: LASER_BURN_MS / LASER_BURN_TICKS, repeat: LASER_BURN_TICKS - 1, callback: () => {
				if (!this.rocks.includes(r) || r.hp <= 0) { finish(); return; }
				done++;
				r.hp -= r.maxHp * step;
				const x = cx(), y = cy();
				r.img.setTint(done % 2 ? 0xffffff : 0xff8ae6);
				this.burstFx.setParticleTint(LASER_COLOR);
				this.burstFx.explode(6, x + Phaser.Math.Between(-120, 120), y + Phaser.Math.Between(-60, 80));
				this.sparkFx.explode(10, W / 2 + Phaser.Math.Between(-40, 40), TIP_Y + Phaser.Math.Between(0, 40));
				this.chunkFx.explode(3, x + Phaser.Math.Between(-150, 150), y);
				this.shakeCam(90, 0.006);
				if (done % 3 === 1) sfx.play("grindTick", 1);
				this.afterRockDamage(r);
				if (done >= LASER_BURN_TICKS || !this.rocks.includes(r)) {
					// golpe final: onda en el color del láser (la barrita de vida muestra cuánto quitó)
					const ring = this.add.circle(x, y, 70).setStrokeStyle(10, LASER_COLOR, 1).setDepth(66).setBlendMode(Phaser.BlendModes.ADD);
					this.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 500, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
					sfx.play("bigBreak");
					this.shakeCam(300, 0.009);
					finish();
				}
			}
		});
	}

	// ---------- modificadores ----------

	private slotBlocked(i: number) {
		return !!this.boardBugs[i] || !!this.boardRepairs[i] || !!this.boardLava[i] || !!this.boardGrab[i];
	}

	/**
	 * Paisaje del mundo actual (su puesto en la vuelta): 0 Tierra Firme, 1 Valle de Ceniza, 2 Cristal, 3 Musgoso,
	 * 4–7 naves (Órbita Lunar … Velocidad de la Luz), 8–11 caramelos (Nubes de Malvavisco … Lago de Gomitas), 12 Corazón del planeta.
	 */
	/** Enemigos del mundo: los pasteles (13–16) usan por ahora los de caramelo (8–11). */
	private themeIdx() { const t = worldSlot(this.world); return t > FINAL_SLOT ? t - 5 : t; }

	/** Casilleros pequeños de modificadores, a la derecha del núcleo. */
	private modRect(k: number) {
		const w = MOD_BOX.w, h = MOD_BOX.h, x = MOD_BOX.x + k * (w + MOD_BOX.gap), y = MOD_BOX.y;
		return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
	}

	private buildModSlots() {
		const g = this.add.graphics().setDepth(30);
		for (let k = 0; k < MOD_SLOTS; k++) {
			const r = this.modRect(k);
			g.fillStyle(0x000000, 0.4); g.fillRoundedRect(r.x + 2, r.y + 6, r.w, r.h, 8);
			g.fillStyle(UI_EDGE_DARK, 1); g.fillRoundedRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 10);
			g.fillStyle(UI_EDGE, 1); g.fillRoundedRect(r.x, r.y, r.w, r.h, 8);
			g.fillStyle(UI_EDGE_SH, 1); g.fillRoundedRect(r.x + 2, r.y + 3, r.w - 4, r.h - 5, 7);
			g.fillStyle(SLOT, 1); g.fillRoundedRect(r.x + 4, r.y + 4, r.w - 8, r.h - 8, 6);
			this.add.zone(r.x, r.y, r.w, r.h).setOrigin(0, 0).setDepth(34)
				.setInteractive({ useHandCursor: true })
				.on("pointerdown", () => this.useMod(k));
		}
		this.modG = this.add.graphics().setDepth(34.2);
	}

	/** Tirada al fusionar: a veces sale un modificador, que vuela a un casillero libre junto al núcleo. */
	private maybeDropMod(from: number, type: number) {
		const k = this.boardMods.findIndex((m, j) => !m && j !== SWAP_SLOT);
		const tier = tierOf(type);
		if (Math.random() >= MOD_CHANCE[tier]) return;
		const kinds: ModKind[] = ["rayo", "bomba", "broca", "cambio"];
		const bugs = this.boardBugs.some(b => b);
		const weights = [bugs ? 8 : 4, 2 + tier, 1 + tier, 3];   // las fusiones altas dan más bombas y brocas
		let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
		let n = 0;
		while (n < kinds.length - 1 && (roll -= weights[n]) > 0) n++;
		const slot = kinds[n] === "cambio" ? SWAP_SLOT : k;
		if (slot < 0 || this.boardMods[slot]) return;       // su casillero está ocupado: no sale nada
		this.spawnMod(slot, kinds[n], tier, from);
	}

	// ---------- cambio de gemas ----------

	/** Tablero lleno y sin pares: el "cambio" sale de la mejor gema del tablero y la manito lo señala enseguida. */
	private rescueSwap() {
		const best = this.slotGems().reduce((a, b) => this.tokens[b]!.color > this.tokens[a]!.color ? b : a);
		this.spawnMod(SWAP_SLOT, "cambio", tierOf(this.tokens[best]!.color), best);
		this.modHintAt = this.time.now + 2000;
	}

	/** Gema que recibe el próximo rayo: al azar, sin romper pares ni tocar las más altas. -1 = ninguna sirve. */
	private swapTarget(used: Set<number>): number {
		const gems = this.slotGems().sort((a, b) => this.tokens[b]!.color - this.tokens[a]!.color);
		const single = (i: number) => this.tokens.slice(0, SLOTS).filter(t => t?.color === this.tokens[i]!.color).length === 1;
		const pick = (keep: number) => gems.slice(keep).filter(i => !used.has(i) && single(i));
		let pool = pick(SWAP_KEEP_TOP);
		if (!pool.length && !used.size) pool = pick(1);     // tablero chico: solo se cuida la mejor
		return pool.length ? Phaser.Utils.Array.GetRandom(pool) : -1;
	}

	/** En qué se convierte la gema `i`. `twin`: en la gemela de otra del tablero de nivel parecido; si no, en una al azar cercana. */
	private swapColor(i: number, twin: boolean): number {
		const mine = this.tokens[i]!.color;
		const others = [...new Set(this.slotGems().filter(j => j !== i).map(j => this.tokens[j]!.color))].filter(c => c !== mine);
		if (!others.length) return -1;
		if (twin) return Phaser.Utils.Array.GetRandom(others.sort((a, b) => Math.abs(a - mine) - Math.abs(b - mine)).slice(0, 3));
		const top = Math.max(...others), pool: number[] = [];
		for (let c = Math.max(0, mine - 2); c <= Math.min(top, mine + 3); c++) if (c !== mine && this.unlocked[c]) pool.push(c);
		return pool.length ? Phaser.Utils.Array.GetRandom(pool) : -1;
	}

	/** Un rayo del "cambio" (x, y = de dónde sale): la gema gira y aparece otra. Se decide al caer el rayo, con el tablero de ese momento. */
	private swapStrike(x: number, y: number, used: Set<number>, twin: boolean) {
		if (this.exiting) return;
		const i = this.swapTarget(used);
		const to = i < 0 ? -1 : this.swapColor(i, twin || !this.hasPair());
		if (to < 0) return;
		used.add(i);
		const t = this.tokens[i]!, r = this.slotRect(i), col = MOD_INFO.cambio.color;
		const img = this.add.image(r.cx, r.cy, gemKey(t.color)).setScale(GS).setDepth(47);
		this.tokens[i] = { color: to, charge: t.charge };
		this.hiddenSlots.add(i);
		this.updateSlots();
		this.drawBolt(x, y, r.cx, r.cy, col);
		sfx.play("cambio", used.size);
		const flash = this.add.rectangle(r.cx, r.cy, r.w, r.h, col, 0.9).setDepth(46).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: flash, alpha: 0, duration: 380, onComplete: () => flash.destroy() });
		this.tweens.add({
			targets: img, scaleX: 0, scaleY: GS * 1.25, duration: SWAP_FLIP_MS, ease: "Sine.easeIn",
			onComplete: () => {
				img.setTexture(gemKey(to));
				this.starFx.setParticleTint(lvColor(to)); this.starFx.explode(10, r.cx, r.cy);
				this.tweens.add({
					targets: img, scaleX: GS, scaleY: GS, duration: SWAP_FLIP_MS * 2, ease: "Back.easeOut",
					onComplete: () => { img.destroy(); this.hiddenSlots.delete(i); this.updateSlots(); }
				});
			}
		});
	}

	private spawnMod(k: number, kind: ModKind, tier: number, fromSlot: number) {
		const r = this.modRect(k), f = this.slotRect(fromSlot);
		const info = MOD_INFO[kind];
		const ring = this.add.circle(r.cx, r.cy, 27).setStrokeStyle(4, info.color, 1).setDepth(34.5).setAlpha(0);
		const glow = this.modGlow(r.cx, r.cy, info.color).setAlpha(0);
		const img = this.add.image(f.cx, f.cy, info.tex).setDepth(35).setScale(0);
		const label = this.add.text(r.cx, r.y + 3, `Lv.${tier + 1}`, {
			fontFamily: LV_FONT, fontStyle: "bold", fontSize: 11, color: css(TIER_COLORS[tier]), stroke: "#0a0e14", strokeThickness: 3
		}).setOrigin(0.5, 0).setDepth(36).setAlpha(0);
		const mod: BoardMod = { kind, tier, img, ring, glow, label, ready: false, active: false, total: 0 };
		this.boardMods[k] = mod;
		this.tweens.add({
			targets: img, x: r.cx, y: r.cy, scale: MOD_SCALE, angle: 360, duration: 520, delay: 260, ease: "Back.easeOut",
			onComplete: () => {
				if (this.boardMods[k] !== mod) return;
				mod.ready = true;
				img.setAngle(0);
				ring.setAlpha(1); label.setAlpha(1); glow.setAlpha(1);
				mod.nextCall = this.time.now + 700;
				if (this.modHintAt === 0 || this.modHintAt > this.time.now + MOD_HINT_FIRST) this.modHintAt = this.time.now + MOD_HINT_FIRST;
				const burst = this.add.circle(r.cx, r.cy, 24).setStrokeStyle(5, info.color, 1).setDepth(36);
				this.tweens.add({ targets: burst, scale: 2, alpha: 0, duration: 320, onComplete: () => burst.destroy() });
				this.starFx.setParticleTint(info.color);
				this.starFx.explode(10, r.cx, r.cy);
				sfx.play("modSpawn");
				if (!this.modTipShown) { if (tut.done("mod")) this.tapHint(r.cx, r.cy, info.color); else this.tutTap("mod", r.cx, r.cy); }
				this.modTipShown = true;
			}
		});
	}

	/** Los modificadores flotan y su anillo late; uno activo (broca) muestra su tiempo restante. */
	private animateBoardMods(time: number) {
		const g = this.modG;
		g.clear();
		this.boardMods.forEach((m, k) => {
			if (!m || !m.ready) return;
			const r = this.modRect(k);
			const t = time / 1000 + k;
			if (m.active) {
				const left = this.drillBuffMs;
				if (left <= 0) {
					this.removeMod(k);
					this.tweens.add({ targets: m.img, scale: 0, alpha: 0, duration: 200, onComplete: () => m.img.destroy() });
					return;
				}
				// se vacía de arriba abajo con el tiempo
				const f = Math.min(1, left / m.total), inset = 4, h = (r.h - inset * 2) * f;
				g.fillStyle(MOD_INFO[m.kind].color, 0.35);
				g.fillRoundedRect(r.x + inset, r.y + r.h - inset - h, r.w - inset * 2, h, 8);
				m.img.setPosition(r.cx, r.cy).setAngle(Math.sin(time / 40) * 4);
				m.glow.setAlpha(0.35 + 0.15 * Math.sin(time / 120)).setScale(1.4);
				m.ring.setScale(1).setAlpha(left < 1500 && Math.floor(time / 150) % 2 ? 0.2 : 1);
				m.label.setText(`${Math.ceil(left / 1000)}s`).setColor("#ffffff").setFontSize(fs(13)).setY(r.y + r.h - 18);
				return;
			}
			// listo para tocar: halo de color que respira detrás, marco del casillero encendido y, cada tanto,
			// un "llamado" (salta, suelta una onda y chispas) para que se note que es un botón
			const info = MOD_INFO[m.kind];
			const pulse = 0.5 + 0.5 * Math.sin(t * 5);
			const useful = this.modUseful(m);
			m.glow.setVisible(true).setAlpha(useful ? 0.7 + 0.3 * pulse : 0.3).setScale((useful ? 1.9 : 1.4) + 0.25 * pulse);
			g.lineStyle(5, info.color, useful ? 0.6 + 0.4 * pulse : 0.35);
			g.strokeRoundedRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4, 10);
			if (useful) {
				g.fillStyle(info.color, 0.18 + 0.22 * pulse);   // el casillero se enciende del color del modificador
				g.fillRoundedRect(r.x + 4, r.y + 4, r.w - 8, r.h - 8, 6);
				g.lineStyle(2, 0xffffff, 0.35 * pulse);
				g.strokeRoundedRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6, 6);
			}
			m.ring.setScale(1 + 0.1 * Math.sin(t * 5)).setAlpha(0.6 + 0.4 * Math.sin(t * 5));
			if (!this.tweens.isTweening(m.img)) m.img.setPosition(r.cx, r.cy + Math.sin(t * 3) * 3).setAngle(Math.sin(t * 2) * 6);
			if (useful && time >= (m.nextCall ?? 0)) {
				m.nextCall = time + MOD_CALL_EVERY;
				this.modCall(r.cx, r.cy, m, info.color);
			}
		});
	}

	/** Halo suave de color detrás de un modificador listo. */
	private modGlow(x: number, y: number, color: number) {
		return this.add.image(x, y, "softGlow").setDepth(34.3).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(1.5);
	}

	/** ¿Tocarlo ahora hace algo? (el rayo y la bomba necesitan bichos o una roca a la vista; la broca, siempre). */
	private modUseful(m: BoardMod) {
		if (m.kind === "broca") return true;
		if (m.kind === "cambio") return !this.exiting && !this.hasPair() && this.swapTarget(new Set()) >= 0;   // llama la atención solo si faltan pares
		return this.boardBugs.some(b => b) || !!this.rockInView();
	}

	/** "¡Tócame!": el modificador da un saltito y suelta una onda de su color con unas chispas. */
	private modCall(x: number, y: number, m: BoardMod, color: number) {
		this.tweens.add({ targets: m.img, scale: MOD_SCALE * 1.28, y: y - 6, angle: 0, duration: 130, yoyo: true, repeat: 1, ease: "Sine.easeOut",
			onComplete: () => { if (m.img.active) m.img.setScale(MOD_SCALE); } });
		[0, 160].forEach(d => {
			const wave = this.add.circle(x, y, 28).setStrokeStyle(5, d ? 0xffffff : color, 1).setDepth(34.6);
			this.tweens.add({ targets: wave, scale: 2.3, alpha: 0, duration: 700, delay: d, ease: "Cubic.easeOut", onComplete: () => wave.destroy() });
		});
		const flash = this.add.image(x, y, "softGlow").setDepth(35.5).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.6).setAlpha(0.9);
		this.tweens.add({ targets: flash, scale: 1.6, alpha: 0, duration: 320, onComplete: () => flash.destroy() });
		this.starFx.setParticleTint(color);
		this.starFx.explode(6, x, y);
	}

	private removeMod(k: number) {
		const m = this.boardMods[k];
		if (!m) return;
		this.boardMods[k] = null;
		this.tweens.killTweensOf(m.img);
		m.ring.destroy(); m.label.destroy(); m.glow.destroy();
		return m;
	}

	/** La roca que viene, si ya se ve en pantalla. */
	private rockInView(): Rock | undefined {
		const r = this.blockingRock();
		if (!r) return undefined;
		return r.img.y > -r.img.displayHeight * 0.5 && r.img.y < UI_Y - 80 ? r : undefined;
	}

	private useMod(k: number) {
		const m = this.boardMods[k];
		if (!m || !m.ready || m.active) return;
		tut.mark("mod");
		if (this.modUseful(m)) { this.modUses++; this.modHintAt = this.time.now + MOD_HINT_EVERY; }
		const s = this.modRect(k);
		const info = MOD_INFO[m.kind];
		const nope = () => {
			sfx.play("nope");
			this.iconPop(s.cx, s.cy - 30, "✕", "#ff6b5e", 30);
			this.tweens.add({ targets: m.img, x: s.cx + 5, duration: 40, yoyo: true, repeat: 1 });
		};

		if (m.kind === "cambio") {
			if (this.exiting || this.swapTarget(new Set()) < 0) { nope(); return; }
			this.removeMod(k);
			this.tweens.add({ targets: m.img, scale: 1.6, alpha: 0, angle: 360, duration: 420, onComplete: () => m.img.destroy() });
			this.cameras.main.flash(80, 255, 190, 245);
			this.swapNextAt = this.time.now + SWAP_RESCUE_EVERY;
			const used = new Set<number>(), n = SWAP_BASE + Math.floor(m.tier / 2);
			for (let j = 0; j < n; j++) this.time.delayedCall(j * SWAP_GAP_MS, () => this.swapStrike(s.cx, s.cy, used, j === 0));
			return;
		}

		if (m.kind === "rayo") {
			// fulmina todos los bichos del tablero y le da un chispazo a la roca que viene
			const bugs = this.boardBugs.map((b, j) => b ? j : -1).filter(j => j >= 0);
			const rock = this.rockInView();
			if (!bugs.length && !rock) { nope(); return; }
			this.removeMod(k);
			this.tweens.add({ targets: m.img, scale: 1.6, alpha: 0, duration: 220, onComplete: () => m.img.destroy() });
			this.cameras.main.flash(80, 180, 250, 255);
			sfx.play("rayo");
			bugs.forEach((j, n) => {
				const b = this.boardBugs[j]!;
				this.time.delayedCall(n * 70, () => {
					this.drawBolt(s.cx, s.cy, b.img.x, b.img.y, info.color);
					this.time.delayedCall(60, () => this.killBug(j));
				});
			});
			if (rock) {
				this.time.delayedCall(bugs.length * 70, () => {
					if (!this.rocks.includes(rock)) return;
					this.drawBolt(s.cx, s.cy, rock.x, rock.img.y + rock.img.displayHeight * 0.45, info.color);
					this.damageRock(rock, RAYO_ROCK + 0.02 * m.tier, info.color);
				});
			}
			return;
		}

		if (m.kind === "bomba") {
			// revienta los bichos más duros del tablero (hasta BOMBA_BUGS) y vuela hasta la roca que viene
			const targets = this.boardBugs.map((b, j) => b ? j : -1).filter(j => j >= 0)
				.sort((a, b) => this.boardBugs[b]!.hp - this.boardBugs[a]!.hp).slice(0, BOMBA_BUGS);
			const rock = this.rockInView();
			if (!targets.length && !rock) { nope(); return; }
			this.removeMod(k);
			const boom = (x: number, y: number, size: number) => {
				const c = this.add.circle(x, y, size, info.color, 0.9).setDepth(48).setBlendMode(Phaser.BlendModes.ADD);
				this.tweens.add({ targets: c, scale: 2.6, alpha: 0, duration: 300, onComplete: () => c.destroy() });
				this.burstFx.setParticleTint(info.color);
				this.burstFx.explode(16, x, y);
				this.shakeCam(180, 0.007);
				sfx.play("bomba");
			};
			targets.forEach((j, n) => {
				const b = this.boardBugs[j]!;
				const shard = this.add.image(s.cx, s.cy, info.tex).setDepth(48).setScale(0.5);
				this.tweens.add({
					targets: shard, x: b.img.x, y: b.img.y, angle: 360, duration: 300, delay: n * 90, ease: "Cubic.easeIn",
					onComplete: () => { shard.destroy(); boom(b.img.x, b.img.y, 34); this.killBug(j); }
				});
			});
			if (!rock) { m.img.destroy(); return; }
			const tx = rock.x, ty = rock.img.y + rock.img.displayHeight * 0.45;
			this.tweens.add({ targets: m.img, x: tx, duration: 420, ease: "Linear" });
			this.tweens.add({ targets: m.img, angle: 540, scale: 1.4, duration: 420 });
			this.tweens.add({
				targets: m.img, y: { from: s.cy, to: ty }, duration: 420, ease: "Quad.easeIn",
				onComplete: () => {
					m.img.destroy();
					boom(tx, ty, 50);
					this.chunkFx.explode(14, tx, ty);
					const frac = (BOMBA_ROCK + 0.04 * m.tier) * (rock.red ? 0.7 : 1);
					this.damageRock(rock, frac, info.color);
				}
			});
			return;
		}

		// broca diamante: muele mucho más rápido y no se calienta con los jefes.
		// Se queda en su casillero mientras dura, vaciándose con el tiempo.
		const ms = BROCA_MS + 1000 * m.tier;
		this.drillBuffMs += ms;
		sfx.play("broca");
		this.heat = 0;
		const running = this.boardMods.findIndex(o => o?.active);
		if (running >= 0) {
			// ya hay una activa: esta se suma a su tiempo
			const o = this.boardMods[running]!;
			o.total = this.drillBuffMs;
			const to = this.modRect(running);
			this.removeMod(k);
			this.tweens.add({ targets: m.img, x: to.cx, y: to.cy, scale: 0.4, alpha: 0, duration: 300, onComplete: () => m.img.destroy() });
		} else {
			m.active = true;
			m.total = this.drillBuffMs;
			this.tweens.add({ targets: m.img, scale: MOD_SCALE * 1.25, duration: 120, yoyo: true });
		}
		// destello que viaja hasta la broca
		const spark = this.add.image(s.cx, s.cy, "star").setDepth(48).setScale(2).setTint(info.color).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({
			targets: spark, x: W / 2, y: TIP_Y - 20, duration: 380, ease: "Cubic.easeIn",
			onComplete: () => {
				spark.destroy();
				const c = this.add.circle(W / 2, TIP_Y - 20, 30, info.color, 0.9).setDepth(11).setBlendMode(Phaser.BlendModes.ADD);
				this.tweens.add({ targets: c, scale: 3, alpha: 0, duration: 350, onComplete: () => c.destroy() });
				this.starFx.setParticleTint(info.color);
				this.starFx.explode(18, W / 2, TIP_Y - 10);
				this.kickCabin(30);
			}
		});
	}

	/** Daño de un modificador a una roca: fracción de su vida máxima, con destello (la barrita de vida muestra cuánto). */
	private damageRock(r: Rock, frac: number, col: number, pierce = false) {
		if (!this.rocks.includes(r) || r.hp <= 0) return;
		if (!pierce) frac *= this.armorOf(r);   // el guardián está blindado (salvo contra el láser); el cangrejo, con sus pinzas
		const tx = r.x, ty = r.img.y + r.img.displayHeight * 0.45;
		r.hp -= r.maxHp * frac;
		const boom = this.add.circle(tx, ty, 40, col, 0.9).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: boom, scale: 2.6, alpha: 0, duration: 260, onComplete: () => boom.destroy() });
		this.sparkFx.explode(16, tx, ty);
		this.chunkFx.explode(8, tx, ty);
		this.shakeCam(140, 0.005);
		this.afterRockDamage(r);
	}

	/** Rayo en zigzag entre dos puntos. */
	private drawBolt(x1: number, y1: number, x2: number, y2: number, col: number) {
		const g = this.add.graphics().setDepth(49).setBlendMode(Phaser.BlendModes.ADD);
		const len = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
		const pts: { x: number; y: number }[] = [];
		const segs = Math.max(4, Math.round(len / 40));
		for (let k = 0; k <= segs; k++) {
			const f = k / segs, off = k === 0 || k === segs ? 0 : Phaser.Math.Between(-16, 16);
			pts.push({ x: x1 + (x2 - x1) * f + nx * off, y: y1 + (y2 - y1) * f + ny * off });
		}
		for (const [w, c] of [[9, col], [3, 0xffffff]] as [number, number][]) {
			g.lineStyle(w, c, 1);
			g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
			pts.slice(1).forEach(p => g.lineTo(p.x, p.y));
			g.strokePath();
		}
		this.tweens.add({ targets: g, alpha: 0, duration: 260, delay: 60, onComplete: () => g.destroy() });
	}


	// ---------- rocas ----------

	/**
	 * Tirada determinista de la fila `row`: decoración lateral y si aparece una roca (o jefe).
	 * `st` (última roca / próximo jefe) se actualiza. Se usa igual para crear las rocas y para
	 * anticiparlas en el minimapa, así el pronóstico coincide siempre con lo que saldrá.
	 */
	private rollRockRow(row: number, st: { last: number; nextBoss: number }): { rng: Phaser.Math.RandomDataGenerator; decor: { x: number; tex: string; scale: number } | null; rock: boolean; red: boolean; hard?: boolean } {
		const rng = new Phaser.Math.RandomDataGenerator([`rock-${row}`]);
		let decor: { x: number; tex: string; scale: number } | null = null;
		if (row > 1 && rng.frac() < 0.07) {
			const side = rng.frac() < 0.5;
			const x = side ? rng.between(20, SHAFT_L * T - 50) : rng.between((SHAFT_R + 1) * T + 50, W - 20);
			const tex = pickRock(rng), scale = rng.realInRange(0.55, 0.8);
			decor = { x, tex, scale };
		}
		// con el jefe final invocado no salen más rocas desde un poco antes de él
		if (this.finalRow >= 0 && row >= this.finalRow - FINAL_CLEAR) return { rng, decor, rock: false, red: false };
		const gl = this.glimpseRow();
		if (gl >= 0 && row >= gl - ROCK_ROWS - 3 && row <= gl + GLIMPSE_ROWS) return { rng, decor: null, rock: false, red: false };
		// mundo 1: rocas fijas del arranque y ninguna otra antes del primer jefe
		if (this.world === 1 && row < FIRST_BOSS_W1) {
			if (!INTRO_ROCKS.some(r => r.row === row)) return { rng, decor, rock: false, red: false };
			st.last = row;
			return { rng, decor, rock: true, red: false };
		}
		if (this.hardAt(row, st)) { st.last = row; return { rng, decor, rock: true, red: false, hard: true }; }
		for (let k = 1; k <= HARD_CLEAR; k++) if (row < st.nextBoss && this.hardAt(row + k, st)) return { rng, decor, rock: false, red: false };
		const lastEarly = EARLY_BOSSES_W1[EARLY_BOSSES_W1.length - 1];
		const early = this.world === 1 && st.nextBoss <= lastEarly;
		// jefe (roca roja) en su metro, si hay un poco de espacio con la roca anterior
		const red = row >= st.nextBoss && row - st.last >= 10;
		if (!red && early && st.nextBoss - row < EARLY_BOSS_CLEAR) return { rng, decor, rock: false, red: false };
		if (!red && (row < ROCK_FROM || row - st.last < ROCK_MIN_GAP || rng.frac() >= ROCK_CHANCE)) return { rng, decor, rock: false, red: false };
		// pedazo del gigante enterrado: la roca suelta que tocaba no sale (calma para mirar), pero cuenta como puesta,
		// así los jefes y las demás rocas quedan en los mismos metros de siempre
		if (!red && inBuried(row, this.world)) { st.last = row; return { rng, decor: null, rock: false, red: false }; }
		if (red) {
			const nextEarly = early ? EARLY_BOSSES_W1.find(m => m > row) : undefined;
			st.nextBoss = nextEarly ?? row + BOSS_EVERY + rng.between(-BOSS_JITTER, BOSS_JITTER);
		}
		st.last = row;
		return { rng, decor, rock: true, red };
	}

	/** Pantallas anchas: rocas decorativas en los costados (tirada propia, no cambia rocas ni pronóstico). */
	private spawnSideDecor(row: number) {
		if (SIDE_COLS <= 0 || row <= 1) return;
		const rng = new Phaser.Math.RandomDataGenerator([`side-${row}`]);
		for (const left of [true, false]) {
			if (rng.frac() >= 0.09) continue;
			const x = left ? rng.between(VX + 40, -40) : rng.between(W + 40, W - VX - 40);
			const tex = pickRock(rng), scale = rng.realInRange(0.55, 1);
			const img = this.add.image(x, -300, tex).setOrigin(0.5, 0).setScale(scale).setDepth(1.5);
			this.decor.push({ img, row });
		}
	}

	/** El borde rojo de peligro va a los bordes del lienzo actual (pantallas anchas). */
	private fitVignette(side: number) {
		if (this.vignette?.scene) this.vignette.setDisplaySize(W + 2 * side, H);
	}

	private spawnRowRock(row: number) {
		if (row <= this.rockScanRow) return;
		this.rockScanRow = row;
		const st = { last: this.lastRockRow, nextBoss: this.nextBossRow };
		const { rng, decor, rock: hasRock, red, hard } = this.rollRockRow(row, st);
		this.lastRockRow = st.last; this.nextBossRow = st.nextBoss;
		// decorativas a los lados
		if (decor) {
			const img = this.add.image(decor.x, -300, decor.tex).setOrigin(0.5, 0).setScale(decor.scale).setDepth(1.5);
			this.decor.push({ img, row });
		}
		this.spawnSideDecor(row);
		if (row < this.resumeFrom) return;      // al retomar: ya excavada
		if (row === this.finalRow) { this.spawnFinalBoss(row); return; }
		// rocas que bloquean el canal
		if (!hasRock) return;
		for (let k = -1; k <= ROCK_ROWS + (red || hard ? 2 : 0); k++) this.noGemRows.add(row + k);
		const x = W / 2 + rng.between(-20, 20);
		const boss = red && this.bossFx.available;     // jefe rojo con arte de bicho de roca o de araña de roca
		// los tipos de jefe se turnan (bicho, araña, tardígrado…) según el número aproximado de jefe en el mundo;
		// cada mundo empieza con el siguiente tipo, así no siempre abre el mismo
		const kind = boss ? this.bossFx.pick(this.bossIndex(row) + this.world - 1, this.themeIdx(), worldSlot(this.world)) : -1;
		const scale = boss ? this.bossFx.scaleOf(kind) : red ? RED_SCALE : hard ? 1.9 : 1.45;
		const img = this.add.image(x, -300, pickRock(rng)).setOrigin(0.5, 0).setScale(scale).setDepth(3);
		if (boss) { const n = this.bossFx.dress(img, T, kind); for (let k = 0; k <= n + 1; k++) this.noGemRows.add(row + k); }
		else if (red) img.setTint(0xff6a55);
		const crack = this.add.image(x, -300, crackKey(this, img.texture.key, 1)).setOrigin(0.5, 0).setScale(scale).setDepth(3.1).setVisible(false);
		const bar = this.add.graphics().setDepth(ROCK_BAR_DEPTH);
		const intro = this.world === 1 ? INTRO_ROCKS.find(r => r.row === row && !red) : undefined;
		const firstBoss = red && this.world === 1 && row === FIRST_BOSS_W1;
		const tough = red ? this.bossTough(row) : 1;
		const hp = rockHp(row) * (red ? RED_HP_MUL * tough : 1) * this.worldHp() * (intro ? Math.max(0.05, intro.hpMul) : 1) * (firstBoss ? FIRST_BOSS_HP_W1 : 1);
		const dpsText = this.rockWarnIcons(x, -300, 22);
		const rock: Rock = { img, crack, bar, row, x, hp, maxHp: hp, hitT: 0, touched: false, dps: 0, dpsText, red, green: false, scale, dropAt: 1 - BOSS_DROP_STEP, introCoins: intro?.coins, tough, late: red ? this.lateArmorFor(row, false) : 1 };
		if (hard) this.armorRock(rock);
		if (intro && intro.hpMul === 0) this.introGlint(img);
		img.setInteractive({ useHandCursor: true }).on("pointerdown", (p: Phaser.Input.Pointer) => this.tapRock(rock, p.worldX, p.y));
		this.rocks.push(rock);
		if (boss && this.bossFx.tagOf(img) === "crab") this.spawnCrab(rock);
	}

	/** Convierte una roca recién creada en blindada: placas de acero encima; sin placas (motor de sobra) revienta al chocar. */
	private armorRock(r: Rock) {
		const n = this.platesFor(r.row);
		r.introCoins = Math.round((6 + r.maxHp) * 1.5 * coinMul(this.world));
		if (n <= 0) { r.maxHp = r.hp = 0.05; return; }
		r.plates = n; r.hp = r.maxHp = n;
		r.plateImgs = [];
		for (let k = 0; k < n; k++) r.plateImgs.push(this.add.image(r.x, -300, "hardPlate").setDepth(3.2 + k * 0.01).setVisible(false));
	}

	/** Número de jefe en el mundo (0 = primero) según su metro; el mundo 1 tiene los primeros más juntos. */
	private bossIndex(row: number) {
		if (this.world !== 1) return Math.round((row - RED_FROM) / BOSS_EVERY);
		const i = EARLY_BOSSES_W1.findIndex(m => Math.abs(row - m) < 15);
		if (i >= 0) return i;
		const last = EARLY_BOSSES_W1[EARLY_BOSSES_W1.length - 1];
		return EARLY_BOSSES_W1.length - 1 + Math.max(1, Math.round((row - last) / BOSS_EVERY));
	}

	/** Las rocas se endurecen en cada mundo. */
	private worldHp() { return Math.pow(WORLD_HP_GROWTH, worldPow(this.world)); }

	/** Tablero completo: el guardián del mundo queda fijado entre FINAL_MIN_AHEAD y FINAL_MAX_AHEAD m más abajo. */
	private summonFinal() {
		if (this.finalRow >= 0 || this.exiting || !this.slotOpen.every(o => o)) return;
		const here = Math.ceil(this.depthPx / T);
		const ahead = Phaser.Math.Between(FINAL_MIN_AHEAD, FINAL_MAX_AHEAD);
		this.finalRow = Math.max(here + ahead, this.rockScanRow + 2, this.lastRockRow + ROCK_ROWS + 8);
		this.rockForecast.key = -2;     // el minimapa vuelve a pronosticar sin rocas tras el jefe
		this.time.delayedCall(900, () => {
			sfx.play("bossSummon");
			this.shakeCam(500, 0.006);
			this.tweens.add({ targets: this.miniFinalLabel, scale: 1.4, duration: 200, yoyo: true, repeat: 3 });
		});
	}

	/** Primera fila de la caverna del vistazo, o -1 (solo en el mundo 1 y con el guardián ya fijado). */
	private glimpseRow() { return this.world === 1 && this.finalRow >= 0 ? this.finalRow - GLIMPSE_BEFORE : -1; }

	/** Cada frame: arma el vistazo cuando está por asomar, lo mueve con el terreno y lo borra al salir por arriba. */
	private updateGlimpse(time: number, cam: number) {
		const row = this.glimpseRow();
		if (row < 0 || this.glimpseDone) return;
		const y = row * T - cam;
		if (y > H + (GLIMPSE_CRACKS[0] + 8) * T) return;   // se arma fuera de pantalla (H, no UI_Y: a los lados del tablero también se ve el túnel)
		if (y + (GLIMPSE_ROWS + 1) * T < 0) { this.glimpse?.root.destroy(); this.glimpse = undefined; this.glimpseDone = true; return; }
		const gl = this.glimpse ??= this.buildGlimpse();
		gl.root.setY(y);
		const beat = 0.5 + 0.5 * Math.sin(time / 420);
		gl.glows.forEach((o, i) => o.setAlpha(0.55 + 0.45 * Math.sin(time / 420 + i * 1.7) ** 2));
		gl.beasts.forEach((o, i) => o.setScale(o.getData("s") * (1 + 0.012 * Math.sin(time / 600 + i)), o.getData("s") * (1 + 0.03 * Math.sin(time / 600 + i))));
		gl.light.setAlpha(0.22 + 0.12 * beat);
		// la broca rompe el techo: retumba y el guardián ruge
		if (!gl.open && y < TIP_Y) {
			gl.open = true;
			if (y > TIP_Y - GLIMPSE_ROWS * T) {
				this.shakeCam(450, 0.006); sfx.play("bossSummon");
				gl.embers.start();
				this.tweens.add({ targets: gl.flash, alpha: { from: 0.75, to: 0 }, duration: 700, ease: "Cubic.easeOut" });
			}
		}
	}

	private buildGlimpse(): Glimpse {
		const th = worldTheme(this.world + 1), hot = 0xff7a2a;
		const css = (c: number, a = 1) => `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a})`;
		const P = GLIMPSE_PX, w = Math.ceil(VW / P), h = GLIMPSE_ROWS * T / P;
		// perfil del techo (con estalactitas) y del piso, en píxeles de la textura
		const tooth = (x: number, n: number, salt: number) => {
			const c = Math.floor(x / n), k = Math.abs((x % n) / n - 0.5) * 2;   // 0 en el centro del diente, 1 en el borde
			return (hash(c, salt) % 100) / 100 * (1 - k);
		};
		const roof = (x: number) => Math.round(4 + 5 * tooth(x, 9, 11) + 24 * tooth(x + 5, 17, 23) ** 1.4);
		const floor = (x: number) => Math.round(h - 5 - 5 * tooth(x, 8, 31) - 12 * tooth(x + 3, 21, 47));
		this.canvasTex("glimpseCave", w, h, ctx => {
			const sky = ctx.createLinearGradient(0, 0, 0, h);
			sky.addColorStop(0, css(th.bands[3][1])); sky.addColorStop(0.4, css(th.bands[1][1])); sky.addColorStop(0.75, css(th.bands[1][2])); sky.addColorStop(1, css(th.sky));
			for (let x = 0; x < w; x++) {
				const y0 = roof(x), y1 = floor(x);
				ctx.fillStyle = sky; ctx.fillRect(x, y0, 1, y1 - y0);
				// montañas lejanas y cercanas
				const far = Math.round(h * 0.62 - 26 * tooth(x + 9, 46, 61) - 6 * tooth(x, 13, 5)), near = Math.round(h * 0.84 - 20 * tooth(x, 38, 77) - 4 * tooth(x, 7, 9));
				ctx.fillStyle = css(th.bands[0][1]); ctx.fillRect(x, far, 1, Math.max(0, y1 - far));
				ctx.fillStyle = css(th.bands[2][0]); ctx.fillRect(x, near, 1, Math.max(0, y1 - near));
				ctx.fillStyle = css(th.bands[0][2]); ctx.fillRect(x, far, 1, 1);
				ctx.fillStyle = css(hot); ctx.fillRect(x, near, 1, 1);
				// ríos de lava que bajan por la montaña cercana
				if (hash(x, 83) % 13 === 0) { ctx.fillStyle = css(hot); ctx.fillRect(x, near, 1, 4 + hash(x, 3) % 12); ctx.fillStyle = css(0xffd060); ctx.fillRect(x, near, 1, 2); }
				// borde roto del hueco: roca oscura con filo de luz
				ctx.fillStyle = "#0b0605"; ctx.fillRect(x, y0 - 3, 1, 3); ctx.fillRect(x, y1, 1, 3);
				ctx.fillStyle = css(th.bands[2][1]); ctx.fillRect(x, y0, 1, 2);
				ctx.fillStyle = css(hot, 0.8); ctx.fillRect(x, y0 + 2, 1, 1);
			}
		});
		this.canvasTex("glimpseCrack", 40, 26, ctx => {
			for (const [c, t] of [[0xa02a10, 3], [hot, 2], [0xffe08a, 1]] as const) {
				ctx.fillStyle = css(c);
				let y = 13;
				for (let x = 2; x < 38; x++) {
					if (x % 3 === 0) y += (hash(x, 19) % 5) - 2;
					y = Phaser.Math.Clamp(y, 5, 20);
					const t2 = x < 6 || x > 33 ? 1 : t;
					ctx.fillRect(x, y - (t2 >> 1), 1, t2);
					if (x % 11 === 6 && t < 3) for (let k = 1, sg = x % 2 ? 1 : -1; k <= 2 + t * 2; k++) ctx.fillRect(x + k, y + sg * k, 1, 1);   // ramita en diagonal
				}
			}
		});
		const root = this.add.container(0, 0).setDepth(GLIMPSE_DEPTH);
		const glows: Phaser.GameObjects.Image[] = [], beasts: Phaser.GameObjects.Image[] = [];
		GLIMPSE_CRACKS.forEach((m, i) => {
			for (const side of [-1, 1]) {
				const im = this.add.image(W / 2 + side * (200 + 26 * i), -m * T + side * 24, "glimpseCrack").setScale(4 + i * 0.8).setFlipX(side < 0).setAngle(side * 12);
				root.add(im); glows.push(im);
			}
		});
		root.add(this.add.image(VX, 0, "glimpseCave").setOrigin(0, 0).setScale(P));
		const H0 = GLIMPSE_ROWS * T;
		const light = this.add.image(W / 2, H0 * 0.7, "softGlow").setTint(hot).setBlendMode(Phaser.BlendModes.ADD).setScale(9, 5);
		root.add(light);
		// en la penumbra: el guardián a la izquierda (a los lados del taladro se ve siempre) y los dos enemigos a la derecha
		const beast = (tex: string, x: number, y: number, s: number, tint: number) => {
			if (!this.textures.exists(tex)) return;
			const body = this.add.image(x, y, tex).setTint(tint), parts = [body];
			const key = `glimpse_${tex}`, src = this.textures.get(tex).getSourceImage() as HTMLImageElement;
			// encima, solo lo encendido del dibujo (ojos y grietas); el gólem es dorado entero: queda en penumbra
			if (tex !== ROCK_GOLEM_TEX) this.canvasTex(key, src.width, src.height, ctx => {
				ctx.drawImage(src, 0, 0);
				const d = ctx.getImageData(0, 0, src.width, src.height), a = d.data;
				for (let i = 0; i < a.length; i += 4) if (!(a[i] > 200 && a[i + 1] > 70 && a[i + 2] < 110 && a[i] - a[i + 2] > 110)) a[i + 3] = 0;
				ctx.putImageData(d, 0, 0);
			});
			if (tex !== ROCK_GOLEM_TEX) { const lit = this.add.image(x, y, key); parts.push(lit); glows.push(lit); }
			for (const o of parts) { o.setOrigin(0.5, 1).setScale(s).setData("s", s); root.add(o); beasts.push(o); }
		};
		beast(SHEET_TEX("escarabajoBrasaRoca"), 640, H0 * 0.55, 0.62, 0x5a4038);
		beast(ROCK_VOLCANO_TEX, 128, H0 * 0.8, 1.9, 0x54403c);
		beast(ROCK_GOLEM_TEX, 596, H0 * 0.93, 0.95, 0x7a5a48);
		const embers = this.add.particles(0, 0, "px", {
			x: { min: VX, max: VX + VW }, y: { min: H0 * 0.4, max: H0 - 30 }, speedY: { min: -90, max: -30 }, speedX: { min: -20, max: 20 },
			lifespan: 1800, alpha: { start: 1, end: 0 }, scale: { min: 0.5, max: 1.2 }, tint: [0xffd060, hot, 0xff4a1a],
			blendMode: Phaser.BlendModes.ADD, frequency: 45, emitting: false
		});
		const flash = this.add.rectangle(VX, 0, VW, H0, 0xffd0a0).setOrigin(0, 0).setAlpha(0);
		root.add([embers, flash]);
		return { root, glows, beasts, light, embers, flash, open: false };
	}

	/** Jefe final: roca gigante que tapa el canal. Usa las mismas reglas que un jefe rojo. */
	private spawnFinalBoss(row: number) {
		const x = W / 2;
		const src = this.textures.get(FINAL_BOSS_TEX).getSourceImage() as { width: number };
		// guardián con arte propio según el mundo (dragón en "Tierra Firme"); si no, el de siempre
		const fk = this.bossFx.finalKind(this.themeIdx(), worldSlot(this.world));
		const scale = fk >= 0 ? this.bossFx.finalScale(fk) : FINAL_BOSS_W / src.width;
		const img = this.add.image(x, -900, FINAL_BOSS_TEX).setOrigin(0.5, 0).setScale(scale).setDepth(3).setTint(0xff6a55);
		const rows = fk >= 0 ? this.bossFx.dressFinal(img, T, fk) : Math.ceil(img.displayHeight / T);
		for (let k = -1; k <= rows + 30 + MYSTERY_M; k++) this.noGemRows.add(row + k);   // jefe + túnel misterioso
		const crackScale = img.displayWidth * 0.8 / this.textures.get("crack1").getSourceImage().width;
		const crack = this.add.image(x, -900, "crack1").setOrigin(0.5, 0).setScale(crackScale).setDepth(3.1).setVisible(false);
		const bar = this.add.graphics().setDepth(6);
		const hp = rockHp(row) * RED_HP_MUL * FINAL_HP_MUL * this.worldHp();
		const dpsText = this.rockWarnIcons(x, -900, 26);
		const rock: Rock = { img, crack, bar, row, x, hp, maxHp: hp, hitT: 0, touched: false, dps: 0, dpsText,
			red: true, green: false, scale, dropAt: 1 - BOSS_DROP_STEP, final: true, crackScale, late: this.lateArmorFor(row, true) };
		img.setInteractive({ useHandCursor: true }).on("pointerdown", (p: Phaser.Input.Pointer) => this.tapRock(rock, p.worldX, p.y));
		this.rocks.push(rock);
		if (this.bossFx.tagOf(img) === "queen") this.queen = { r: rock, facets: [], regrowAt: 0 };
		// torta con velas: en vez de drones lanza granizo de azúcar al casco (la fusión lo derrite, el láser todo)
		const dtag = this.bossFx.tagOf(img);
		this.drones.setLook(dtag === "hail" ? HAIL_TEX : dtag === "ships" ? this.miniShipTex() : DRONE_TEX);
		if (this.bossFx.tagOf(img) === "heart") this.heart = { r: rock, phase: 1 };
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
			sfx.play("grindTick", this.throttle);
			this.sparkFx.explode(3, W / 2 + Phaser.Math.Between(-30, 30), TIP_Y - 4);
			this.emitters[bandIndexForRow(r.row)].explode(2, W / 2 + Phaser.Math.Between(-60, 60), TIP_Y - 6);
			const base = r.red ? (r.green ? 0x7dff8a : 0xff6a55) : 0xffffff;
			const dim = r.red ? (r.green ? 0x5ed96d : 0xd94a3a) : 0xd8d8e0;
			r.img.setTint(Math.floor(time / 90) % 2 ? base : dim);
		}
		this.afterRockDamage(r);
	}

	private afterRockDamage(r: Rock) {
		if (this.heart?.r === r && r.hp < r.maxHp * HEART_LASER_ONLY && !this.laserBurning && !this.laserDive) r.hp = r.maxHp * HEART_LASER_ONLY;
		const f = r.hp / r.maxHp;
		this.syncPlates(r);
		// el jefe va soltando gemas a medida que pierde vida
		while (r.red && r.hp > 0 && f <= r.dropAt) {
			r.dropAt -= BOSS_DROP_STEP;
			this.bossDrop(r);
		}
		if (r.red && !r.green && f <= RED_GREEN_AT && r.hp > 0) {
			r.green = true;
			sfx.play("bossGreen");
			r.img.setTint(0x7dff8a);
			const ring = this.add.circle(r.x, r.img.y + r.img.displayHeight / 2, 60).setStrokeStyle(6, 0x7dff8a, 1).setDepth(7);
			this.tweens.add({ targets: ring, scale: 2.2, alpha: 0, duration: 450, onComplete: () => ring.destroy() });
		}
		r.crack.setTexture(crackKey(this, r.img.texture.key, f > 0.66 ? 1 : f > 0.33 ? 2 : 3));
		if (r.hp <= 0 && this.rocks.includes(r)) this.breakRock(r);
	}

	/** El taladro está apoyado en esta roca (moliendo, sobrecalentado o sin combustible). */
	private inContact(r: Rock) {
		return !this.exiting && this.rocks.includes(r) && r.hp > 0 && this.blockingRock() === r && this.depthPx >= r.row * T + 14 - 1;
	}

	/** El jugador toca la roca: ayuda al taladro mientras está apoyado en ella. Con un jefe en fase roja, calienta. */
	private tapRock(r: Rock, px: number, py: number) {
		if (this.mergeGate) return;
		if (r.hp <= 0 || !this.rocks.includes(r)) return;
		const over = this.overheatMs > 0;
		if (!this.inContact(r) || over) {
			this.tweens.add({ targets: [r.img, r.crack], x: r.x + 5, duration: 40, yoyo: true, repeat: 1 });
			this.iconPop(px, py - 20, over ? "♨" : "✕", over ? "#ff6b5e" : "#c9ced6", 28);
			sfx.play("nope");
			return;
		}
		this.lastTapAt = this.time.now; this.tapsDone++;
		const bear = this.bossFx.tagOf(r.img) === "bear";
		if (this.bossFx.tagOf(r.img) === "ember") {   // escarabajo brasa: cada toque suelta una moneda
			const coin = this.add.image(px, py, "coin").setDepth(46);
			this.tweens.add({ targets: coin, x: this.coinIcon.x, y: this.coinIcon.y, scale: 0.6, duration: 520, ease: "Cubic.easeIn",
				onComplete: () => { coin.destroy(); this.coins++; this.bumpCoins(); } });
		}
		r.hp -= r.maxHp * (r.final ? TAP_DMG_FINAL : r.plates ? 0.02 : r.red ? TAP_DMG_BOSS : TAP_DMG) * (bear ? BEAR_TAP : 1) / this.guardOf(r);
		if (bear) { this.starFx.setParticleTint(0xffd6ea); this.starFx.explode(6, px, py); }
		if (r.final) this.finalDropT += FINAL_DROP_TAP;
		if (r.red && !r.green && this.drillBuffMs <= 0) {
			this.heat += TAP_HEAT * upg.heat();
			if (this.heat >= 1) this.overheat();
		}
		sfx.play("tapRock");
		this.recoil = Math.min(this.recoil, -1.5 * DP);
		this.kickCabin(25);
		this.squashRock(r);
		// golpe: destello y chispas donde tocó
		const hit = this.add.circle(px, py, 16, 0xffffff, 0.9).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: hit, scale: 2.2, alpha: 0, duration: 160, onComplete: () => hit.destroy() });
		this.sparkFx.explode(6, px, py);
		this.bitsOf(r).explode(2, px, py);
		this.shakeCam(50, 0.0015);
		this.afterRockDamage(r);
	}

	private squashRock(r: Rock, k = 1) {
		this.tweens.killTweensOf([r.img, r.crack]);
		const cs = r.crackScale ?? r.scale;
		r.img.setScale(r.scale); r.crack.setScale(cs);
		this.tweens.add({ targets: r.img, scaleX: r.scale * (1 - 0.06 * k), scaleY: r.scale * (1 + 0.05 * k), duration: 60, yoyo: true });
		this.tweens.add({ targets: r.crack, scaleX: cs * (1 - 0.06 * k), scaleY: cs * (1 + 0.05 * k), duration: 60, yoyo: true });
		this.bossFx.hit(r.img, k);
	}

	/** Cada frame: mano que enseña a tocar la roca y grietas de punto débil en los jefes. */
	private updateTapHelp(time: number) {
		const b = this.blockingRock();
		const touching = b && this.inContact(b) ? b : null;
		if (touching !== this.contactRock) {
			this.contactRock = touching; this.contactSince = time;
			this.nextWeakAt = time + WEAK_FIRST_MS;
		}
		// punto débil
		const w = this.weak;
		if (w) {
			const age = time - w.born;
			if (w.r !== touching || age >= w.life) this.clearWeak(time);
			else {
				const x = w.r.img.x + w.ox, y = w.r.img.y + w.oy;
				const pop = Math.min(1, age / 140), left = 1 - age / w.life;
				w.img.setPosition(x, y).setScale(w.scale * pop * (1 + 0.12 * Math.sin(time / 65)))
					.setAlpha(left < 0.3 && Math.floor(time / 70) % 2 ? 0.5 : 1);
				w.ring.clear().lineStyle(5, left < 0.3 ? 0xff6b5e : 0xfff2a8, 0.9)
					.beginPath().arc(x, y, 40, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left).strokePath();
			}
		} else if (touching && touching.red && time >= this.nextWeakAt) this.spawnWeak(touching, time);
		// mano de "toca aquí"
		if (!touching) return;
		const learned = this.tapsDone >= TAP_LEARNED;
		if (learned) tut.mark("rock");
		if (touching.plates || (learned && !touching.red)) return;   // la blindada se rompe fusionando, no tocando
		if (time - Math.max(this.lastTapAt, this.contactSince, this.tapHintAt) < (learned ? TAP_HINT_IDLE_LEARNED : TAP_HINT_IDLE)) return;
		if (this.overheatMs > 0 && !this.weak) return;
		const p = this.weak ? { x: this.weak.img.x, y: this.weak.img.y } : this.rockTapPoint(touching);
		this.tapHintAt = time + 2200;
		this.tapHand(p.x, p.y);
	}

	/** Punto visible de la roca donde sugerir el toque (bajo la punta, a un lado de la broca). */
	private rockTapPoint(r: Rock) {
		const y = Math.min(r.img.y + r.img.displayHeight * 0.55, UI_Y - 70, TIP_Y + 110);
		return { x: Phaser.Math.Clamp(r.x + Math.min(90, r.img.displayWidth * 0.25), 60, W - 60), y: Math.max(y, TIP_Y + 30) };
	}

	private spawnWeak(r: Rock, time: number) {
		const top = r.img.y;
		const y0 = TIP_Y + 35, y1 = Math.min(top + r.img.displayHeight - 35, UI_Y - 60);
		if (y1 - y0 < 30) { this.nextWeakAt = time + 400; return; }
		const half = Math.max(40, Math.min(r.img.displayWidth * 0.32, 210));
		const side = Math.random() < 0.5 ? -1 : 1;
		const wp = this.bossFx.weakPoint(r.img, y0, y1, 60, W - 60);   // en el jefe rocoso, sobre sus grietas naranjas
		const x = wp ? wp.x : Phaser.Math.Clamp(r.x + side * Phaser.Math.Between(25, Math.round(half)), 60, W - 60);
		const y = wp ? wp.y : Phaser.Math.Between(y0, y1);
		const scale = r.final ? 1.25 : 1.1;
		const img = this.add.image(x, y, "weakSpot").setDepth(6).setScale(0).setAngle(Phaser.Math.Between(0, 359))
			.setBlendMode(Phaser.BlendModes.ADD).setTint(this.bossFx.tagOf(r.img) === "golem" ? 0x7ff6ff : 0xffffff)
			.setInteractive(new Phaser.Geom.Circle(32, 32, 42), Phaser.Geom.Circle.Contains);
		img.on("pointerdown", () => this.hitWeak());
		const ring = this.add.graphics().setDepth(6.1);
		this.weak = { img, ring, r, ox: x - r.img.x, oy: y - r.img.y, born: time, life: WEAK_LIFE_MS * (r.final ? 0.85 : 1), scale };
		sfx.play("weakSpawn");
		this.sparkFx.explode(4, x, y);
		if (!this.weakTipShown) {   // la primera vez se enseña con la mano
			this.weakTipShown = true;
			this.weak.life += 900;
			this.tapHintAt = time + 2200;
			this.tapHand(x, y);
		}
	}

	private clearWeak(time: number) {
		const w = this.weak;
		if (!w) return;
		this.weak = null;
		w.ring.destroy();
		w.img.disableInteractive();
		this.tweens.add({ targets: w.img, alpha: 0, scale: w.img.scale * 0.5, duration: 160, onComplete: () => w.img.destroy() });
		this.nextWeakAt = time + Phaser.Math.Between(WEAK_GAP_MS[0], WEAK_GAP_MS[1]);
	}

	/** Tocó la grieta a tiempo: golpe fuerte al jefe y el taladro se enfría. */
	private hitWeak() {
		const w = this.weak;
		if (!w) return;
		const r = w.r, x = w.img.x, y = w.img.y, now = this.time.now;
		this.weak = null;
		w.ring.destroy(); w.img.destroy();
		this.nextWeakAt = now + Phaser.Math.Between(WEAK_GAP_MS[0], WEAK_GAP_MS[1]);
		if (!this.rocks.includes(r) || r.hp <= 0) return;
		this.lastTapAt = now; this.tapsDone++;
		r.hp -= r.maxHp * (r.final ? WEAK_DMG_FINAL : WEAK_DMG) / this.guardOf(r);
		const golem = this.bossFx.tagOf(r.img) === "golem";
		this.heat = Math.max(0, this.heat - WEAK_COOL * (golem ? GOLEM_COOL : 1));
		if (golem) this.steamFx.explode(12, x, y);   // el gólem: la grieta celeste suelta vapor (enfría)
		sfx.play("weakHit");
		this.recoil = Math.min(this.recoil, -3 * DP);
		this.kickCabin(45);
		this.squashRock(r, 2);
		const flashC = this.add.circle(x, y, 26, 0xfff2a8, 1).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: flashC, scale: 3.2, alpha: 0, duration: 260, ease: "Cubic.easeOut", onComplete: () => flashC.destroy() });
		const ring = this.add.circle(x, y, 30).setStrokeStyle(6, 0xffd23f, 1).setDepth(7);
		this.tweens.add({ targets: ring, scale: 2.6, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
		this.starFx.setParticleTint(0xffd23f);
		this.starFx.explode(14, x, y);
		this.sparkFx.explode(16, x, y);
		this.chunkFx.explode(6, x, y);
		this.shakeCam(140, 0.005);
		this.afterRockDamage(r);
	}

	/** Mano que toca sobre el punto (con el anillo de tapHint): enseña que se puede tocar. */
	/** Manito que toca tres veces: un solo anillo fino que se abre con cada toque (Pat: la señal se veía sobrecargada). */
	private tapHand(x: number, y: number) {
		this.clearTutHand();   // nunca dos manitos (ni sus anillos) encima
		const hand = this.add.image(x, y + 18, "tapHand").setOrigin(0.4, 0).setDepth(85).setAlpha(0);
		const ring = this.add.circle(x, y, 26).setStrokeStyle(3, 0xffffff, 1).setDepth(84).setAlpha(0);
		const objs: Phaser.GameObjects.GameObject[] = [hand, ring];
		this.tutObjs = objs;
		this.tweens.add({ targets: hand, alpha: 1, duration: 150 });
		this.tweens.add({ targets: hand, y, scaleX: 0.9, scaleY: 0.9, duration: 200, delay: 250, yoyo: true, hold: 120, repeat: 2, repeatDelay: 180,
			onYoyo: () => { ring.setScale(0.8).setAlpha(0.9); this.tweens.add({ targets: ring, scale: 1.6, alpha: 0, duration: 380, ease: "Cubic.easeOut" }); },
			onComplete: () => this.tweens.add({ targets: hand, alpha: 0, duration: 200, onComplete: () => this.clearTutHand(objs) }) });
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
			this.bossBanner(!!danger.final);
			poki.measure("boss", this.bossId(danger), "start");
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
		const target = active ? Math.min(3, (0.25 + 1.5 * this.throttle) * (1 + Math.log2(power) * 0.3) * (this.grinding ? 1.5 : 1)) : 0;   // la palanca = giro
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
		this.bitPower.update(dt, Math.floor(this.bitPhase) % BIT_FRAMES, this.rigBit.y, this.motorShown, this.overheatMs > 0 ? 1 : this.needPowerK);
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
	private bossBanner(final = false) {
		sfx.play(final ? "finalAlert" : "bossAlert");
		// el guardián usa una calavera dibujada (no depende de la fuente del dispositivo)
		// el triángulo de alerta también es dibujado ("⚠" dependía de la fuente del dispositivo)
		const k = final ? 7 : 140 / GLYPH_BOX;
		const t1 = this.add.image(W / 2, 430 + DY, final ? "skullIcon" : "icoWarn").setTint(final ? 0xffffff : 0xff3b30)
			.setOrigin(0.5).setDepth(66).setScale(3 * k).setAlpha(0);
		this.tweens.add({ targets: t1, scale: k, alpha: 1, duration: 260, ease: "Back.easeOut",
			onComplete: () => this.shakeCam(300, 0.008) });
		this.tweens.add({ targets: t1, scale: 1.06 * k, duration: 220, yoyo: true, repeat: 3, delay: 300 });
		this.tweens.add({ targets: t1, alpha: 0, y: "-=30", delay: 2200, duration: 400, onComplete: () => t1.destroy() });
	}

	// =====================================================================
	// Desgaste de la broca
	// =====================================================================

	/** Potencia de la broca: gastada pierde hasta BIT_WORN_LOSS; rota, se queda en BIT_BROKEN_MUL. */
	private bitMul() {
		if (this.bitHp <= 0) return BIT_BROKEN_MUL;
		return 1 - BIT_WORN_LOSS * Math.pow(1 - this.bitHp, 1.5);
	}

	/** Gasta la broca (cantidad base: se multiplica por la broca equipada y el Blindaje). */
	private wearBit(base: number) {
		if (this.bitHp <= 0 || base <= 0 || this.exiting) return;
		this.bitHp = Math.max(0, this.bitHp - base * BIT_WEAR_SCALE * upg.bitWear() * upg.armor());
		if (this.bitHp <= 0) this.breakBit();
	}

	/** Se rompe: estallido de metal, temblor fuerte (deja grieta en pantalla) y la pista de repararla. */
	private breakBit() {
		sfx.play("coreShatter");
		sfx.play("rockSmash");
		this.bitAlarmAt = this.time.now + 600; this.bitHandAt = this.time.now + 900;   // alarma y manito enseguida
		this.chunkFx.explode(18, W / 2, TIP_Y - 30);
		this.sparkFx.explode(40, W / 2, TIP_Y - 20);
		this.steamFx.explode(12, W / 2, TIP_Y - 120);
		this.recoil = -5 * DP;
		this.kickCabin(90);
		this.shakeCam(380, 0.011, true);
	}

	/**
	 * Cada frame: la broca se oscurece y pierde el brillo al gastarse, al final se ve oxidada y rota queda al rojo;
	 * cada vez más chispas en la punta y humo cuando está muy gastada. Barra de vida y avisos (rota: alarma, llave, gema de broca).
	 */
	private updateBit(time: number, dt: number, active: boolean) {
		const wear = 1 - this.bitHp, broken = this.bitHp <= 0;
		this.bitShown += (this.bitHp - this.bitShown) * Math.min(1, dt * 6);
		// color (si el calor no está tiñendo el vehículo): acero → gris opaco → óxido → al rojo (rota, late)
		// sobrecalentamiento (Pat, 18 dic): solo la punta se pone al rojo, más cuanto más calor (late cerca del tope)
		const hk = Phaser.Math.Clamp((this.heat - 0.08) / 0.8, 0, 1);
		this.needPowerK += (hk - this.needPowerK) * Math.min(1, dt * 6);
		if (this.overheatMs <= 0) {
			const lerp = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
			let c = [255, 255, 255];
			if (broken) {
				const k = 0.5 + 0.5 * Math.sin(time / 170);
				c = [Math.round(200 + 55 * k), Math.round(70 + 40 * k), Math.round(40 + 20 * k)];
			} else if (wear > 0.03) {
				const dull = [150, 146, 140], rust = [150, 92, 62];
				c = wear < 0.55 ? lerp([255, 255, 255], dull, wear / 0.55) : lerp(dull, rust, (wear - 0.55) / 0.45);
			}
			if (this.needPowerK > 0.02) c = lerp(c, [255, 60, 30], Math.min(1, this.needPowerK * (this.needPowerK > 0.7 ? 0.8 + 0.2 * Math.sin(time / 90) : 1)));
			if (broken || wear > 0.03 || this.needPowerK > 0.02) this.rigBit.setTint(Phaser.Display.Color.GetColor(c[0], c[1], c[2]));
			else if (this.needPowerWas) this.rigBit.clearTint();
			this.needPowerWas = this.needPowerK > 0.02;
		}
		// chispas en la punta: desde el 15 % de desgaste, cada vez más seguidas y más
		if (active && wear > 0.15) {
			this.bitSparkT -= dt;
			if (this.bitSparkT <= 0) {
				this.bitSparkT = broken ? 0.05 : 0.4 - 0.32 * wear;
				const n = broken ? 4 : 1 + Math.round(wear * 3);
				this.sparkFx.explode(n, W / 2 + Phaser.Math.Between(-22, 22), TIP_Y - Phaser.Math.Between(2, 40));
				if (wear > 0.5 && Math.random() < wear) this.sparkFx.explode(1, W / 2 + Phaser.Math.Between(-55, 55), TIP_Y - Phaser.Math.Between(40, 140));
			}
		}
		// humo cuando está muy gastada (también parada, si está rota)
		if ((active && wear > 0.65) || broken) {
			this.bitSmokeT -= dt;
			if (this.bitSmokeT <= 0) {
				this.bitSmokeT = broken ? 0.12 : 0.5 - 0.35 * (wear - 0.65) / 0.35;
				this.steamFx.explode(1, W / 2 + Phaser.Math.Between(-45, 45), TIP_Y - Phaser.Math.Between(30, 160));
			}
		}

		const g = this.bitG;
		g.clear();
		// pista: si hay una gema de broca en el tablero y la broca está baja (o rota), anillo de "tócala" cada ~4 s
		const bitGem = this.boardRepairs.findIndex(x => x?.bit && x.ready);
		if (bitGem >= 0 && (broken || this.bitHp < 0.35) && time >= this.bitHandAt && !this.tutObjs.length && !this.exiting) {
			this.bitHandAt = time + 4000;
			const r = this.slotRect(bitGem);
			this.tapHint(r.cx, r.cy, BIT_GEM_COLOR);
		}
		// rota: alarma cada ~4 s, llave que late sobre la broca y la gema de broca del tablero con borde naranja
		const warn = broken && !this.exiting;
		this.bitWarn.setVisible(warn);
		this.bitSlotG.clear();
		if (warn) {
			if (time >= this.bitAlarmAt) { sfx.play("bitAlarm"); this.bitAlarmAt = time + 4000; }
			const k = 0.5 + 0.5 * Math.sin(time / 140);
			this.bitWarn.setScale(0.92 + 0.16 * k).setAngle(Math.sin(time / 260) * 10);
			this.bitWarn.y = TIP_Y - 130 + this.drill.y;
			const sg = this.bitSlotG;
			sg.lineStyle(5, BIT_GEM_COLOR, 0.35 + 0.6 * k);
			this.boardRepairs.forEach((x, i) => {
				if (!x?.bit) return;
				const r = this.slotRect(i);
				sg.strokeRoundedRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 12);
			});
		}
		// arrastrando una gema con la broca dañada: aro verde que late sobre la broca (soltarla ahí la repara)
		if (this.drag && this.bitHp < 0.98 && !this.exiting) {
			const over = this.inDrill(this.drag.px, this.drag.py);
			g.lineStyle(over ? 7 : 4, 0x9dff6b, over ? 1 : 0.5 + 0.3 * Math.sin(time / 150));
			g.strokeCircle(W / 2, TIP_Y - 110 + this.drill.y, over ? 104 : 96);
		}
		// manito que lleva una gema a la broca: una vez al bajar del 35 %; rota y sin gema de broca en el tablero, cada ~5 s
		if (this.bitHp > 0.5) this.bitHinted = false;
		const handDue = bitGem < 0 && (broken ? time >= this.bitHandAt : this.bitHp < 0.35 && !this.bitHinted);
		if (handDue && !this.drag && !this.tutObjs.length && !this.exiting) {
			let best = -1;
			for (let i = 0; i < SLOTS; i++) if (this.canDrag(i) && (best < 0 || this.tokens[i]!.color < this.tokens[best]!.color)) best = i;
			if (best >= 0) {
				this.bitHinted = true;
				this.bitHandAt = time + 5000;
				const r = this.slotRect(best);
				this.dragHand(r.cx, r.cy, W / 2, TIP_Y - 110 + this.drill.y, this.tokens[best]!.color);
			}
		}
		// rota: círculo rojo alrededor de la broca, titilando a la vez que su columna del panel
		if (broken && !this.exiting && !this.drag) {
			const on = Math.floor(time / 150) % 2 === 1;
			this.bitSlotG.lineStyle(on ? 6 : 4, 0xff3b30, on ? 0.95 : 0.3);
			this.bitSlotG.strokeCircle(W / 2, TIP_Y - 110 + this.drill.y, 100);
		}
	}

	// =====================================================================
	// Drones del guardián: se pegan al casco y lo carcomen (láser: todos fuera; fusión: uno o algunos)
	// =====================================================================

	private updateDrones(time: number, dt: number) {
		const r = this.blockingRock();
		const fighting = !!r && !!r.final && this.inContact(r) && !this.exiting && !this.towing && !this.laserDive && !this.laserBurning;
		const ftag = fighting ? this.bossFx.tagOf(r!.img) ?? "" : "";
		const volcano = !!SPLAT_TEX[ftag];   // volcán, árbol o charco: tapan casillas vacías en vez de mandar drones
		this.updateLava(dt, volcano ? r! : null, SPLAT_TEX[ftag]);
		this.updateTricks(time, dt);
		this.updateEmbed(dt, time);
		this.updateQueen();
		this.updateCrab();
		this.updateHeart();
		this.updateBear(time);
		const noDrones = volcano || (fighting && this.bossFx.tagOf(r!.img) === "queen");
		const from = fighting && !noDrones ? { x: r!.x + Phaser.Math.Between(-140, 140), y: Math.min(r!.img.y + Phaser.Math.Between(60, 140), UI_Y - 50) } : null;
		const rig = { x: this.drill.x, top: this.drill.y + this.rigBase.y };
		if (this.drones.update(dt, fighting && !noDrones, from, rig, time) && from) {
			// aviso: la boca del guardián se abre un instante (anillo rojo) y sale el bicho
			sfx.play("bossDrop");
			const ring = this.add.circle(from.x, from.y, 16).setStrokeStyle(5, 0xff3b30, 1).setDepth(9.9);
			this.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 380, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
			this.chunkFx.explode(4, from.x, from.y);
		}
		// atacándolo, el guardián suelta gemas de a poco (munición para fusionar y reventar drones)
		if (fighting && this.drilling && this.tokens[CORE] && this.overheatMs <= 0) this.finalDropT += dt * Math.min(1, 0.4 + this.throttle);
		if (fighting && this.finalDropT >= FINAL_DROP_S) {
			const free = this.slotOpen.filter((o, i) => o && !this.tokens[i]).length;
			if (free >= FINAL_DROP_FREE) { this.finalDropT = 0; this.bossDrop(r!); }
			else this.finalDropT = FINAL_DROP_S;   // espera a que haya lugar
		}
		const n = this.drones.stuck;
		if (n <= 0) return;
		this.damageHull(DRONE_BITE * n * dt);
		for (const d of this.drones.pick(n)) {
			if (Math.random() < dt * 1.2) { this.sparkFx.explode(2, d.img.x, d.img.y + 6); if (Math.random() < 0.3) sfx.play("bugHit"); }
		}
	}

	// ---------- Reina de cristal: escudo de facetas ----------

	/** Multiplicador de daño del guardián (blindado; la reina con escudo, más). */
	/** Lo que la BROCA (molienda y choque) le hace de menos a una roca: el osito de malvavisco es blandito. */
	private drillArmor(r: Rock) { return r.red && this.bossFx.tagOf(r.img) === "bear" ? BEAR_DRILL : 1; }

	/** Lo que divide todo golpe a una roca o jefe: su blindaje de mundo alto (late) entre la fuerza del nivel del jugador
	 *  (Pat, 23 dic: el nivel también debe ayudar a eliminar enemigos, sobre todo a los superiores). */
	private guardOf(r: Rock) {
		const high = r.red ? Phaser.Math.Clamp((this.world - LATE_FROM) / (LATE_FULL - LATE_FROM), 0, 1) : 0;
		return (r.late ?? 1) / (1 + (LV_FORCE + LV_FORCE_HIGH * high) * (mergeLevel(save.xp()).lv - 1));
	}

	/** Blindaje de una roca: el del guardián y el de las pinzas del cangrejo. */
	private armorOf(r: Rock) { return 1 / this.guardOf(r) * (r.final ? this.finalArmor(r) : 1) * (this.crab?.r === r ? CRAB_ARMOR[this.crab.rings.size] ?? 1 : 1) * this.trickArmor(r); }
	private finalArmor(r: Rock) { return FINAL_ARMOR * (this.queen?.r === r && this.queenFacets() > 0 ? QUEEN_SHIELD_ARMOR : 1); }
	private queenFacets() { return this.queen ? this.queen.facets.filter(Boolean).length : 0; }
	/** ¿La reina está sin escudo? (el láser le pega doble) */
	private queenBare(r: Rock) { return this.queen?.r === r && this.queen.facets.length > 0 && this.queenFacets() === 0; }

	private buildFacetTexture() {
		if (this.textures.exists("facet")) return;
		this.canvasTex("facet", 14, 18, ctx => {
			const P = (c: string, x: number, y: number, w: number, h: number) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
			// rombo de cristal: borde oscuro, cuerpo celeste/lila y brillo
			const rows = [[6, 2], [5, 4], [4, 6], [3, 8], [2, 10], [1, 12], [1, 12], [2, 10], [2, 10], [3, 8], [3, 8], [4, 6], [4, 6], [5, 4], [5, 4], [6, 2]];
			rows.forEach(([x, w], y) => P("#2a1e4a", x, y + 1, w, 1));
			rows.forEach(([x, w], y) => { if (w > 2) P(y < 7 ? "#bff6ff" : "#9a7af0", x + 1, y + 1, w - 2, 1); });
			P("#ffffff", 5, 4, 2, 4); P("#7fe8ff", 7, 6, 2, 5);
		});
	}

	/** Posición de la faceta k (arco sobre el cuerpo de la reina). */
	private facetPos(r: Rock, k: number, time: number) {
		const n = QUEEN_FACETS, t = (k + 0.5) / n * 2 - 1;   // -1..1
		const x = r.x + t * r.img.displayWidth * 0.36;
		const y = r.img.y + r.img.displayHeight * 0.3 + t * t * 34 + Math.sin(time / 380 + k) * 4;
		return { x, y };
	}

	// ---------- Corazón del planeta (mundo 13) ----------

	/** Cada frame: cambia de fase con la vida (otra coraza y otro ataque al casco). */
	private updateHeart() {
		const h = this.heart;
		if (!h) return;
		if (!this.rocks.includes(h.r) || h.r.hp <= 0) { this.heart = null; return; }
		const f = h.r.hp / h.r.maxHp;
		const phase = f > HEART_PHASE_AT[0] ? 1 : f > HEART_PHASE_AT[1] ? 2 : 3;
		// solo el láser lo termina: quien llega sin haber creado un Diamante en este mundo lo recibe en la última fase
		if (phase === 3 && !this.laserOn && !this.laserComing && !this.exiting) this.showLaser(true);
		if (phase === h.phase) return;
		h.phase = phase;
		const r = h.r, x = r.x, y = Math.min(r.img.y + 80, UI_Y - 40);
		r.img.setTexture(ROCK_HEART_TEX(phase));
		this.drones.killAll(0xffffff);
		this.drones.setLook(phase === 3 ? HAIL_TEX : DRONE_TEX);
		// la coraza vieja revienta
		sfx.play("bigBreak"); this.shakeCam(500, 0.012);
		this.chunkFx.explode(40, x, y); this.sparkFx.explode(24, x, y);
		this.starFx.setParticleTint(phase === 3 ? 0xff7ab8 : 0x6fd6ff); this.starFx.explode(30, x, y);
		this.bossFx.hit(r.img, 2);
		const ring = this.add.circle(x, y, 80).setStrokeStyle(10, phase === 3 ? 0xff7ab8 : 0x6fd6ff, 1).setDepth(7);
		this.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 600, onComplete: () => ring.destroy() });
	}

	// =====================================================================
	// Trucos de los enemigos (Pat, 22 dic): ver las constantes SHELL_*, EYE_*, BOMB_*, PUNCH_*, CLAMP_*, GRAB_*…
	// =====================================================================

	/** Multiplicador de daño que pone el truco (caparazón, ojo, tenaza, costra de la galleta). */
	private trickArmor(r: Rock) {
		if (r.img.texture.key === "rk_galletaGuardian") return r.hp / r.maxHp > COOKIE_SOFT_AT ? COOKIE_HARD : COOKIE_SOFT;
		const T = this.trick;
		if (T.r !== r) return 1;
		const tag = this.bossFx.tagOf(r.img);
		if (tag === "shell") return T.phase ? SHELL_HIDDEN : SHELL_OPEN;
		if (tag === "eye") return T.phase ? EYE_OPEN : EYE_CLOSED;
		if (tag === "clamp") return T.phase ? CLAMP_ARMOR : CLAMP_FREE;
		return 1;
	}

	private get tipPos() { return { x: this.drill.x, y: TIP_Y + this.drill.y }; }

	/** Anillo de color alrededor del enemigo mientras dura su truco (null = sin anillo). `k`: intensidad del latido. */
	private setAura(r: Rock | null, color = 0, k = 1) {
		const T = this.trick;
		if (!r) { T.aura?.destroy(); T.aura = null; return; }
		const x = r.x, y = Math.min(r.img.y + 70, UI_Y - 50);
		if (!T.aura) T.aura = this.add.circle(x, y, 120).setDepth(6.9).setBlendMode(Phaser.BlendModes.ADD);
		const pulse = 0.5 + 0.5 * Math.sin(this.time.now / (k > 1 ? 90 : 180));
		T.aura.setPosition(x, y).setStrokeStyle(8 + 6 * pulse * k, color, Math.min(1, 0.35 + 0.45 * pulse * k)).setScale(1 + 0.06 * pulse * k);
	}

	/** ¿Puede la manito enseñar ahora este truco? (las primeras TRICK_HINTS veces, sin pisar otra ayuda) */
	private hintOk(key: string) {
		const n = this.trickHints[key] ?? 0, now = this.time.now;
		if (n >= TRICK_HINTS || now < this.tutHintAt || this.drag || this.leverDrag || this.autoMerge) return false;
		this.trickHints[key] = n + 1;
		this.tutHintAt = now + 1900;
		return true;
	}

	/** Cada frame: el truco del enemigo contra el que está apoyado el taladro. */
	private updateTricks(time: number, dt: number) {
		const r = this.blockingRock() ?? null;
		if (this.trick.r !== r) {   // enemigo nuevo: se olvida el anterior
			const old = this.trick;
			if (old.r && old.r.img.active) this.bossFx.setMood(old.r.img, null);
			old.fx?.destroy(); old.aura?.destroy();
			const t0 = r ? this.bossFx.tagOf(r.img) : "";
			// que el truco se vea enseguida: el caparazón se cierra al segundo, el ojo se abre pronto, puño/tenaza/tentáculo a 1 s
			const t = t0 === "shell" ? SHELL_OPEN_S - 1 : t0 === "eye" ? EYE_CLOSED_S - 1.5 : 0;
			this.trick = { r, t, next: 1, phase: 0, n: 0, fx: null, aura: null, tick: 0 };
		}
		const T = this.trick;
		const tag = r ? this.bossFx.tagOf(r.img) ?? "" : "";
		if (r && !this.inContact(r)) this.setAura(null);
		this.updateGrabs(tag === "grab");
		if (!r || !this.inContact(r) || this.towing || this.laserDive || this.laserBurning) {
			if (tag === "clamp" && T.phase) this.releaseClamp();
			return;
		}
		const frac = r.hp / r.maxHp;
		if (r.img.texture.key === "rk_galletaGuardian" && frac <= COOKIE_SOFT_AT && !T.n) {   // se le cae la costra
			T.n = 1;
			this.burstFx.setParticleTint(0xc89058); this.burstFx.explode(30, r.x, Math.min(r.img.y + 60, UI_Y - 40));
			this.chunkFx.explode(14, r.x, Math.min(r.img.y + 60, UI_Y - 40));
			sfx.play("rockBreak"); this.shakeCam(260, 0.006);
		}
		T.t += dt;
		switch (tag) {
			case "shell": {   // 0 asomado, 1 escondido
				if (T.phase) {   // escondido: la broca rebota (chispas grises y ✕ sobre la punta)
					this.setAura(r, 0x9aa4b4, 0.5);
					T.tick += dt;
					if (T.tick >= 0.7) { T.tick = 0; const tip = this.tipPos; this.sparkFx.explode(6, tip.x, tip.y); this.iconPop(tip.x + 50, tip.y - 30, "✕", "#c8d0dc", 30); }
				} else this.setAura(r, 0xffd23a, 1);
				if (T.t < (T.phase ? SHELL_HIDE_S : SHELL_OPEN_S)) break;
				T.t = 0; T.phase = 1 - T.phase;
				this.bossFx.setMood(r.img, T.phase ? { tint: 0x6c6c7c, sy: 0.8 } : null);
				sfx.play(T.phase ? "glassTink" : "weakSpawn");
				if (!T.phase) {   // se asoma: ¡ahora!
					const y = Math.min(r.img.y + 30, UI_Y - 40);
					this.sparkFx.explode(14, r.x, y); this.iconPop(r.x, y - 20, "★", "#ffd23a", 44);
				} else this.shakeCam(120, 0.004);
				break;
			}
			case "eye": {     // 0 cerrado, 1 abierto
				this.setAura(r, T.phase ? 0xffd23a : 0x6a5a70, T.phase ? 1 : 0.35);
				if (T.t < (T.phase ? EYE_OPEN_S : EYE_CLOSED_S)) break;
				T.t = 0; T.phase = 1 - T.phase;
				this.bossFx.setMood(r.img, T.phase ? null : { tint: 0x6a5a66, sy: 0.96 });
				if (T.phase) {
					this.iconPop(r.x, Math.min(r.img.y + 30, UI_Y - 60), "★", "#ffd23a", 44);
					sfx.play("weakSpawn");
					const ring = this.add.circle(r.x, Math.min(r.img.y + 70, UI_Y - 50), 40).setStrokeStyle(8, 0xffe066, 1).setDepth(7);
					this.tweens.add({ targets: ring, scale: 2.6, alpha: 0, duration: 500, onComplete: () => ring.destroy() });
				}
				break;
			}
			case "bomb": {    // mecha: parpadea cada vez más rápido
				const f = Math.min(1, T.t / BOMB_FUSE_S);
				const on = Math.floor(time / (420 - 330 * f)) % 2 === 0;
				this.bossFx.setMood(r.img, { tint: on ? 0xffffff : 0xff7a6a, sy: 1 });
				if (Math.random() < dt * (6 + 20 * f)) this.sparkFx.explode(1, r.x + r.img.displayWidth * 0.2, r.img.y - 6);
				this.setAura(r, 0xff3b30, 0.6 + f);
				if (T.t > 0.8 && !T.n) { T.n = 1; const p = this.tutMergePair(-1); if (p && this.hintOk("bomb")) { const a = this.slotRect(p[0]), b = this.slotRect(p[1]); this.dragHand(a.cx, a.cy, b.cx, b.cy, this.tokens[p[0]]!.color); } }
				if (T.t >= BOMB_FUSE_S) { this.explodeBomb(r, false); T.n = 0; }
				break;
			}
			case "punch": this.updatePunch(r, dt); break;
			case "clamp": this.updateClamp(r, dt); break;
			case "grab": {
				if (T.t < T.next) break;
				T.t = 0; T.next = Phaser.Math.FloatBetween(GRAB_EVERY[0], GRAB_EVERY[1]);
				this.grabGem(r);
				break;
			}
			case "tiers": {   // se cae un piso y suelta 2 gemas
				if (T.phase >= TIER_AT.length || frac > TIER_AT[T.phase]) break;
				T.phase++;
				const y = Math.min(r.img.y + 40, UI_Y - 50);
				for (const c of [0xff4a4a, 0xffa030, 0xffe040, 0x4ad06a, 0x40a0ff, 0xa060ff]) {
					this.burstFx.setParticleTint(c); this.burstFx.explode(6, r.x + Phaser.Math.Between(-120, 120), y);
				}
				this.chunkFx.explode(16, r.x, y);
				sfx.play("bigBreak"); this.shakeCam(380, 0.007);
				this.bossDrop(r); this.time.delayedCall(180, () => { if (this.rocks.includes(r)) this.bossDrop(r); });
				break;
			}
		}
	}

	/** Cada fusión: le explota la cereza, el gusano pierde un pedazo, un tentáculo suelta su gema. */
	private trickMerge(slot: number, type: number) {
		const T = this.trick, r = T.r;
		if (!r || !this.inContact(r)) return;
		const tag = this.bossFx.tagOf(r.img);
		const s = this.slotRect(slot), col = lvColor(type);
		const shoot = (done: () => void) => {
			const orb = this.add.image(s.cx, s.cy, "star").setTint(col).setDepth(48).setScale(2.2).setBlendMode(Phaser.BlendModes.ADD);
			this.tweens.add({ targets: orb, x: r.x, y: Math.min(r.img.y + 40, UI_Y - 40), duration: 300, delay: 60, ease: "Cubic.easeIn",
				onComplete: () => { orb.destroy(); if (this.rocks.includes(r) && r.hp > 0) done(); } });
		};
		if (tag === "bomb" && T.t > 0.6) { T.t = 0; T.n = 0; shoot(() => this.explodeBomb(r, true)); }
		else if (tag === "worm") shoot(() => {
			this.damageRock(r, WORM_BITE, 0xff6ab0);
			for (const c of [0xff5a8a, 0x5adf6a, 0xffd040]) { this.burstFx.setParticleTint(c); this.burstFx.explode(6, r.x, Math.min(r.img.y + 40, UI_Y - 40)); }
		});
		else if (tag === "grab") {
			const k = this.boardGrab.findIndex(g => !!g);
			if (k >= 0) this.freeGrab(k);
		}
	}

	/** La cereza revienta: contra ella misma (si fusionaron a tiempo) o contra el casco. */
	private explodeBomb(r: Rock, self: boolean) {
		this.trick.t = 0;
		const x = r.x, y = Math.min(r.img.y + 30, UI_Y - 40);
		const boom = this.add.circle(x, y, 50, 0xff7a2a, 0.9).setDepth(9).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: boom, scale: 3.2, alpha: 0, duration: 360, onComplete: () => boom.destroy() });
		this.sparkFx.explode(24, x, y);
		sfx.play("bigBreak");
		if (self) this.damageRock(r, BOMB_SELF, 0xff5030);
		else { this.damageHull(BOMB_HULL, true); this.shakeCam(300, 0.008); }
	}

	/** Frutilla robot: espera, carga el puño (anillo que se cierra sobre la broca) y pega; con la palanca abajo falla. */
	private updatePunch(r: Rock, dt: number) {
		const T = this.trick, tip = this.tipPos;
		if (!T.phase) {
			if (T.t < T.next) return;
			T.phase = 1; T.t = 0;
			this.bossFx.setMood(r.img, { tint: 0xff9a9a, sy: 1.04 });
			sfx.play("bossSummon");
			T.fx = this.add.circle(tip.x, tip.y - 40, 150).setStrokeStyle(8, 0xff3b30, 0.9).setDepth(9.8);
			this.tweens.add({ targets: T.fx, scale: 0.25, duration: PUNCH_WINDUP * 1000, ease: "Quad.easeIn" });
			this.iconPop(tip.x, tip.y - 150, "⚠", "#ff5a3a", 48);
			this.setAura(r, 0xff3b30, 1.4);
			if (this.throttle > PUNCH_DODGE && this.hintOk("punch")) {   // la manito baja la palanca
				const cx = LEVER_X + LEVER_W / 2;
				this.dragHand(cx, this.handle.y, cx, this.leverY(0.15) + HANDLE_H / 2);
			}
			return;
		}
		T.fx?.setPosition(tip.x, tip.y - 40);
		if (T.t < PUNCH_WINDUP) return;
		T.fx?.destroy(); T.fx = null;
		T.phase = 0; T.t = 0; T.next = Phaser.Math.FloatBetween(PUNCH_EVERY[0], PUNCH_EVERY[1]);
		this.bossFx.setMood(r.img, null); this.setAura(null);
		if (this.throttle <= PUNCH_DODGE) {   // falla: el robot se desequilibra
			sfx.play("slotMiss");
			this.sparkFx.explode(14, r.x, Math.min(r.img.y + 40, UI_Y - 40));
			this.bossFx.hit(r.img, 1);
			this.iconPop(r.x, Math.min(r.img.y + 20, UI_Y - 60), "★", "#ffd23a", 44);
		} else {
			sfx.play("rockSmash");
			this.damageHull(PUNCH_HULL, true);
			this.shakeCam(260, 0.008);
			this.chunkFx.explode(8, tip.x, tip.y - 80);
		}
	}

	/** Nave tenaza: agarra la broca un rato (le hace poco); forzando la palanca se suelta. */
	private updateClamp(r: Rock, dt: number) {
		const T = this.trick, tip = this.tipPos;
		if (!T.phase) {
			if (T.t < T.next) return;
			T.phase = 1; T.t = 0; T.n = 0;
			this.bossFx.setMood(r.img, { tint: 0xffb8b8, sy: 1 });
			sfx.play("bugLand");
			T.fx = this.add.circle(tip.x, tip.y - 30, 70).setStrokeStyle(10, 0xff5a3a, 0.9).setDepth(9.8);
			this.tweens.add({ targets: T.fx, scale: 0.85, duration: 260, yoyo: true, repeat: -1 });
			this.iconPop(tip.x, tip.y - 150, "⚠", "#ff5a3a", 48);
			this.shakeCam(160, 0.005);
			if (this.hintOk("clamp")) {   // la manito sube la palanca a fondo
				const cx = LEVER_X + LEVER_W / 2;
				this.dragHand(cx, this.handle.y, cx, this.leverY(1) + HANDLE_H / 2);
			}
			return;
		}
		T.fx?.setPosition(tip.x, tip.y - 30);
		this.setAura(r, 0xff5a3a, 1.2);
		if (Math.random() < dt * 8) this.sparkFx.explode(1, tip.x + Phaser.Math.Between(-40, 40), tip.y - 20);
		T.n = this.forceK > 0.4 ? T.n + dt : 0;
		if (T.n >= 0.4 || T.t >= CLAMP_MAX_S) this.releaseClamp();
	}

	private releaseClamp() {
		const T = this.trick, tip = this.tipPos;
		T.fx?.destroy(); T.fx = null;
		T.phase = 0; T.t = 0; T.n = 0; T.next = Phaser.Math.FloatBetween(CLAMP_EVERY[0], CLAMP_EVERY[1]);
		if (T.r && T.r.img.active) this.bossFx.setMood(T.r.img, null);
		this.setAura(null);
		this.sparkFx.explode(12, tip.x, tip.y - 30);
		sfx.play("glassTink");
	}

	/** Esfera de tentáculos: un tentáculo atrapa una gema del tablero (no se puede mover) hasta que lo tocan. */
	private grabGem(r: Rock) {
		if (this.boardGrab.filter(Boolean).length >= GRAB_MAX) return;
		const cand = [...Array(SLOTS).keys()].filter(i => this.slotOpen[i] && this.tokens[i] && this.landed(i) && !this.slotBlocked(i)
			&& !this.hiddenSlots.has(i) && this.drag?.from !== i);
		if (!cand.length) return;
		const i = Phaser.Utils.Array.GetRandom(cand), sr = this.slotRect(i);
		this.buildTentacleTexture();
		const img = this.add.image(sr.cx, sr.cy + sr.h * 0.1, "tentacleGrab").setDisplaySize(sr.w - 6, sr.h - 6).setDepth(34.6);
		const sx = img.scaleX, sy = img.scaleY;
		img.setScale(sx * 0.2, sy * 0.2);
		this.tweens.add({ targets: img, scaleX: sx, scaleY: sy, duration: 220, ease: "Back.easeOut" });
		this.boardGrab[i] = img; this.grabUntil[i] = this.time.now + GRAB_LIFE;
		this.tweens.add({ targets: img, angle: { from: -6, to: 6 }, duration: 380, yoyo: true, repeat: -1, delay: 240 });
		if (this.hintOk("grab")) this.time.delayedCall(450, () => { if (this.boardGrab[i] === img) this.tapHand(sr.cx, sr.cy); });
		const ring = this.add.circle(r.x, Math.min(r.img.y + 60, UI_Y - 40), 20).setStrokeStyle(5, 0xb060ff, 1).setDepth(9.9);
		this.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
		sfx.play("bugLand");
		this.updateSlots();
	}

	/** Suelta la gema (toque, fusión, o se cansa solo). */
	private freeGrab(i: number, fx = true) {
		const img = this.boardGrab[i];
		if (!img) return;
		this.boardGrab[i] = null;
		this.tweens.killTweensOf(img);
		this.tweens.add({ targets: img, scale: img.scale * 0.2, alpha: 0, duration: fx ? 200 : 500, onComplete: () => img.destroy() });
		if (fx) { this.burstFx.setParticleTint(0xb060ff); this.burstFx.explode(10, img.x, img.y); sfx.play("bugSquash"); }
		this.updateSlots();
	}

	private updateGrabs(fighting: boolean) {
		const now = this.time.now;
		this.boardGrab.forEach((g, i) => { if (g && (!fighting || now >= this.grabUntil[i])) this.freeGrab(i, false); });
	}

	private buildTentacleTexture() {
		if (this.textures.exists("tentacleGrab")) return;
		this.canvasTex("tentacleGrab", 32, 32, ctx => {
			const P = (c: string, x: number, y: number, w: number, h: number) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
			// tentáculo que sube desde abajo y se enrosca sobre la gema
			const path: [number, number, number][] = [[14, 28, 6], [13, 24, 6], [12, 20, 6], [12, 16, 5], [14, 12, 5], [17, 9, 5], [21, 8, 4], [24, 10, 4], [25, 14, 3], [23, 17, 3], [20, 17, 3]];
			for (const [x, y, w] of path) P("#2a0a3a", x - 1, y - 1, w + 2, 6);
			for (const [x, y, w] of path) P("#8a3ad0", x, y, w, 4);
			for (const [x, y, w] of path) P("#c080ff", x, y, Math.max(1, w - 3), 1);
			for (const [x, y] of [[13, 22], [12, 17], [16, 11], [22, 9]]) P("#f0d0ff", x + 1, y + 2, 2, 2);
		});
	}

	/** Libre para una gema nueva (sin bichos, lava, tentáculos ni gema en camino). */
	private freeSlot() {
		return this.tokens.slice(0, SLOTS).findIndex((t, i) => t === null && this.slotOpen[i] && !this.slotBlocked(i) && this.arriving[i] < 0.001 && !this.hiddenSlots.has(i));
	}

	/** Gema incrustada en el guardián cuando no quedan pares (ver EMBED_*). */
	private updateEmbed(dt: number, time: number) {
		const r = this.blockingRock();
		this.updateForceGems(r ?? null, dt);
		const fighting = !!r && !!r.final && this.inContact(r) && !this.exiting && !this.towing && !this.laserDive;
		const e = this.embed;
		if (!fighting) {
			if (e) { e.img.destroy(); e.glow.destroy(); this.embed = null; }
			this.noPairT = 0; return;
		}
		if (!e) {
			const full = this.freeSlot() < 0;   // sin lugar: solo sirve la pareja de una gema que se pueda fusionar ya
			const mine = this.tokens.slice(0, SLOTS).filter((t, i): t is Token => !!t && t.color + 1 < GEM_TYPES.length && (!full || this.embedTwin(t.color, i) === i));
			if (this.hasPair() || !mine.length || this.drag || this.autoMerge) { this.noPairT = 0; return; }
			this.noPairT += dt;
			if (this.noPairT < EMBED_WAIT_S) return;
			this.noPairT = 0;
			const type = Math.min(...mine.map(t => t.color));   // pareja de la más baja: la que se puede fusionar enseguida
			const ox = Phaser.Math.Between(-110, 110);
			const y = Math.min(r!.img.y + 70, UI_Y - 60);
			const glow = this.add.circle(r!.x + ox, y, 34, lvColor(type), 0.55).setDepth(7.4).setBlendMode(Phaser.BlendModes.ADD);
			const img = this.add.image(r!.x + ox, y, gemKey(type)).setDepth(7.5).setScale(0);
			this.tweens.add({ targets: img, scale: 0.85, duration: 320, ease: "Back.easeOut" });
			this.embed = { img, glow, type, t: 0, pull: 0, ox };
			sfx.play("weakSpawn");
			// las primeras veces, la manito empuja la palanca a fondo
			if (this.embedHints < EMBED_HINTS && !this.leverDrag && time >= this.tutHintAt) {
				this.embedHints++; this.tutHintAt = time + 1900;
				const cx = LEVER_X + LEVER_W / 2;
				this.dragHand(cx, this.handle.y, cx, this.leverY(1) + HANDLE_H / 2);
			}
			return;
		}
		e.t += dt;
		e.pull = this.forceK > 0.3 ? e.pull + dt : Math.max(0, e.pull - dt * 0.5);
		const shake = e.pull > 0 ? Phaser.Math.FloatBetween(-1, 1) * 6 * (e.pull / EMBED_PULL_S) : 0;
		const x = r!.x + e.ox + shake, y = Math.min(r!.img.y + 70, UI_Y - 60) + Math.sin(time / 260) * 3;
		e.img.setPosition(x, y); e.glow.setPosition(x, y).setScale(1 + 0.25 * Math.sin(time / 180) + e.pull);
		if (e.pull > 0 && Math.random() < dt * 20) this.sparkFx.explode(1, x, y);
		if (e.pull >= EMBED_PULL_S || e.t >= EMBED_AUTO_S) this.popEmbed();
	}

	/** Forzando contra un jefe rojo o un guardián, salta una gema cada FORCE_GEM_S (ver FORCE_GEM_*). */
	private updateForceGems(r: Rock | null, dt: number) {
		const big = !!r && (r.red || !!r.final) && this.inContact(r) && !this.exiting && !this.towing && !this.laserDive && !this.laserBurning;
		if (!big) return;
		const F = this.forceGem;
		if (F.r !== r) { F.r = r; F.t = 0; F.n = 0; }
		if (this.forceK <= 0.3 || this.embed || this.drag) return;
		const tip = this.tipPos;
		if (Math.random() < dt * 18) this.sparkFx.explode(1, tip.x + Phaser.Math.Between(-30, 30), tip.y + 6);   // chorro de chispas
		if (F.n >= FORCE_GEM_MAX[r!.final ? 1 : 0]) return;
		F.t += dt;
		if (F.t < FORCE_GEM_S) return;
		F.t = 0;
		const mine = this.tokens.slice(0, SLOTS).filter((t): t is Token => !!t && t.color + 1 < GEM_TYPES.length);
		const type = mine.length ? Math.min(...mine.map(t => t.color)) : this.pickGemType(Math.max(r!.row, 2));
		if (this.freeSlot() < 0 && this.embedTwin(type) < 0) return;   // sin lugar ni pareja: espera
		F.n++;
		const x = tip.x + Phaser.Math.Between(-40, 40), y = Math.min(tip.y + 20, UI_Y - 40);
		const glow = this.add.circle(x, y, 30, lvColor(type), 0.55).setDepth(47).setBlendMode(Phaser.BlendModes.ADD);
		const img = this.add.image(x, y, gemKey(type)).setDepth(48).setScale(0.85);
		this.chunkFx.explode(8, x, y); this.sparkFx.explode(12, x, y);
		this.bossFx.hit(r!.img, 1);
		const e = { img, glow, type, t: 0, pull: 0, ox: 0 };
		this.tweens.add({ targets: [img, glow], y: y - 70, duration: 180, ease: "Quad.easeOut", onComplete: () => {
			if (this.scene.isActive()) this.popEmbed(e); else { img.destroy(); glow.destroy(); }
		} });
	}

	/** La gema incrustada (o una arrancada forzando) salta al tablero; sin lugar, se une con su pareja o espera. */
	private popEmbed(e = this.embed!) {
		const slot = this.freeSlot();
		if (slot < 0) {
			const twin = this.embedTwin(e.type);
			if (twin >= 0) { this.embedFuse(e, twin); return; }
			if (e === this.embed) { e.pull = 0; e.t = EMBED_AUTO_S - 1; return; }
			e.img.destroy(); e.glow.destroy(); return;   // la arrancada se perdió el lugar: se deshace
		}
		if (e === this.embed) this.embed = null;
		this.tokens[slot] = { color: e.type, charge: 1 };
		this.hiddenSlots.add(slot);
		this.updateSlots();
		const sr = this.slotRect(slot);
		sfx.play("gem");
		this.chunkFx.explode(10, e.img.x, e.img.y);
		e.glow.destroy();
		this.tweens.add({ targets: e.img, x: sr.cx, y: sr.cy, scale: GS, angle: 360, duration: 520, ease: "Cubic.easeInOut", onComplete: () => {
			e.img.destroy();
			this.hiddenSlots.delete(slot);
			this.starFx.explode(10, sr.cx, sr.cy);
			this.tweens.add({ targets: this.slotFill[slot], scale: GS * 1.2, duration: 120, yoyo: true });
			this.updateSlots();
		} });
	}

	/** Casillero con una gema `type` lista para fusionar (desde `from`), o -1. */
	private embedTwin(type: number, from = 0) {
		return this.tokens.findIndex((t, i) => i >= from && i < SLOTS && t?.color === type && this.canDrag(i) && !this.slotBlocked(i) && this.drag?.from !== i);
	}

	/** Tablero lleno: la gema incrustada vuela a su pareja y se funden (cuenta como fusión del juego, no del jugador). */
	private embedFuse(e: { img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Arc; type: number }, twin: number) {
		if (e === this.embed) this.embed = null;
		const sr = this.slotRect(twin);
		sfx.play("gem");
		this.chunkFx.explode(10, e.img.x, e.img.y);
		e.glow.destroy();
		e.img.setDepth(84);
		this.tweens.add({ targets: e.img, x: sr.cx, y: sr.cy, scale: GS, angle: 360, duration: 520, ease: "Cubic.easeInOut", onComplete: () => {
			e.img.destroy();
			if (this.exiting || this.towing) return;
			const to = this.tokens[twin]?.color === e.type && this.canDrag(twin) && !this.slotBlocked(twin) && this.drag?.from !== twin ? twin : this.embedTwin(e.type);
			if (to >= 0) {
				this.autoMerging = true;
				this.fuseAt(to, 1);
				this.autoMerging = false; this.mergedNow = false;
			} else {   // la pareja se fue mientras volaba: queda en un casillero libre, si hay
				const slot = this.freeSlot();
				if (slot >= 0) this.tokens[slot] = { color: e.type, charge: 1 };
			}
			this.updateSlots();
		} });
	}

	/** Navecitas de la nodriza: la nave flecha en chiquito (si su arte ya llegó), en lugar de los drones. */
	private miniShipTex() {
		if (this.textures.exists("miniShip")) return "miniShip";
		if (!this.textures.exists("rk_naveFlecha")) return DRONE_TEX;
		const src = this.textures.get("rk_naveFlecha").getSourceImage() as HTMLImageElement;
		const w = 30, h = Math.round(src.height * w / src.width);
		this.canvasTex("miniShip", w, h, ctx => { ctx.imageSmoothingEnabled = true; ctx.drawImage(src, 0, 0, w, h); }, false);
		return "miniShip";
	}

	/** El erizo de cristal roto deja 2 erizos chiquitos (rocas comunes) un poco más abajo en el túnel. */
	private splitUrchin(r: Rock, cx: number, cy: number) {
		if (!this.scene.isActive()) return;
		URCHIN_SPLIT_ROWS.forEach((dRow, k) => {
			const row = r.row + dRow, x = W / 2 + (k ? 36 : -36);
			const tex = r.img.texture.key;
			const src = this.textures.get(tex).getSourceImage() as { width: number };
			const scale = URCHIN_MINI_W / src.width;
			const img = this.add.image(x, -300, tex).setOrigin(0.5, 0).setScale(0.05).setDepth(3);
			const crack = this.add.image(x, -300, "crack1").setOrigin(0.5, 0).setScale(scale).setDepth(3.1).setVisible(false);
			const bar = this.add.graphics().setDepth(ROCK_BAR_DEPTH);
			const hp = rockHp(row) * this.worldHp() * 0.6;
			const rock: Rock = { img, crack, bar, row, x, hp, maxHp: hp, hitT: 0, touched: false, dps: 0, dpsText: this.rockWarnIcons(x, -300, 22),
				red: false, green: false, scale, dropAt: 1 };
			for (let j = -1; j <= 3; j++) this.noGemRows.add(row + j);
			img.setInteractive({ useHandCursor: true }).on("pointerdown", (p: Phaser.Input.Pointer) => this.tapRock(rock, p.worldX, p.y));
			this.rocks.push(rock);
			// salen del erizo roto girando hasta su lugar
			this.tweens.add({ targets: img, scale, angle: { from: (k ? 1 : -1) * 360, to: 0 }, duration: 450, ease: "Back.easeOut" });
			this.starFx.setParticleTint(0x9ff3ff); this.starFx.explode(10, cx, cy);
		});
		sfx.play("glassTink");
	}

	// ---------- Osito de malvavisco ----------

	private bearBoingAt = 0;

	/** Mientras la broca lo muele, el osito se hunde y la devuelve: rebote blandito con polvito de azúcar. */
	private updateBear(time: number) {
		const r = this.blockingRock();
		if (!r || !r.red || r.final || this.bossFx.tagOf(r.img) !== "bear" || !this.inContact(r) || !this.grinding) return;
		if (time < this.bearBoingAt) return;
		this.bearBoingAt = time + BEAR_BOING_MS;
		this.tweens.killTweensOf(r.img);
		r.img.setScale(r.scale);
		this.tweens.add({ targets: r.img, scaleX: r.scale * 1.08, scaleY: r.scale * 0.9, duration: 110, yoyo: true, ease: "Sine.easeOut" });
		this.recoil = Math.min(this.recoil, -2.5 * DP);
		this.burstFx.setParticleTint(0xfff0f6); this.burstFx.explode(6, W / 2 + Phaser.Math.Between(-40, 40), TIP_Y - 4);
		sfx.play("bugLand");
	}

	// ---------- Cangrejo de cuarzo ----------

	/** Un anillo brillante (y tocable) sobre cada pinza. */
	private spawnCrab(r: Rock) {
		this.crab?.rings.forEach(c => c.destroy());
		const rings = new Map<number, Phaser.GameObjects.Arc>();
		for (const t of this.bossFx.clawTips(r.img)) {
			const c = this.add.circle(t.x, t.y, 30, 0x9ff3ff, 0.18).setStrokeStyle(4, 0x9ff3ff, 0.9).setDepth(6.6)
				.setBlendMode(Phaser.BlendModes.ADD);
			c.setInteractive(new Phaser.Geom.Circle(30, 30, 52), Phaser.Geom.Circle.Contains)
				.on("pointerdown", () => this.breakCrabClaw(t.i));
			rings.set(t.i, c);
		}
		this.crab = { r, rings, bounceAt: 0, hintAt: 0 };
	}

	/** Cada frame: los anillos siguen las pinzas; si una pinza frena la broca, rebota con chispas de cuarzo. */
	private updateCrab() {
		const c = this.crab;
		if (!c) return;
		const r = c.r, now = this.time.now;
		if (!this.rocks.includes(r) || r.hp <= 0) { c.rings.forEach(o => o.destroy()); this.crab = null; return; }
		const tips = this.bossFx.clawTips(r.img);
		const pulse = 0.5 + 0.5 * Math.sin(now / 160);
		for (const t of tips) {
			const o = c.rings.get(t.i);
			if (!o) continue;
			const show = r.img.visible && t.y < UI_Y - 20 && t.y > 40;
			o.setPosition(t.x, t.y).setVisible(show).setScale(0.9 + 0.25 * pulse).setAlpha(0.55 + 0.45 * pulse);
			if (o.input) o.input.enabled = show;
		}
		if (!c.rings.size || !this.inContact(r) || !this.grinding) return;
		if (now >= c.bounceAt) {
			// la pinza traba la broca: rebota, chispas celestes y "clanc" de cristal
			c.bounceAt = now + CRAB_BOUNCE_MS;
			this.recoil = Math.min(this.recoil, -3.5 * DP);
			this.kickCabin(20);
			this.starFx.setParticleTint(0x9ff3ff); this.starFx.explode(5, W / 2 + Phaser.Math.Between(-30, 30), TIP_Y - 6);
			this.sparkFx.explode(6, W / 2, TIP_Y - 4);
			sfx.play("glassTink");
			this.shakeCam(70, 0.002);
		}
		if (now >= c.hintAt && tips.length) {
			c.hintAt = now + CRAB_HINT_MS;
			const t = tips.find(t => c.rings.get(t.i)?.visible);
			if (t) this.tapHint(t.x, t.y, 0x9ff3ff);
		}
	}

	/** Toque en una pinza: se rompe y sale volando; sin pinzas el cangrejo queda expuesto. */
	private breakCrabClaw(i: number) {
		const c = this.crab;
		if (!c || this.mergeGate || !c.rings.has(i)) return;
		const r = c.r, o = c.rings.get(i)!;
		const x = o.x, y = o.y;
		o.destroy(); c.rings.delete(i);
		this.bossFx.breakClaw(r.img, i);
		this.lastTapAt = this.time.now; this.tapsDone++;
		sfx.play("weakHit"); sfx.play("glassTink");
		const boom = this.add.circle(x, y, 26, 0x9ff3ff, 0.9).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: boom, scale: 3, alpha: 0, duration: 300, onComplete: () => boom.destroy() });
		this.starFx.setParticleTint(0x9ff3ff); this.starFx.explode(16, x, y);
		this.sparkFx.explode(10, x, y);
		this.chunkFx.explode(6, x, y);
		this.squashRock(r, 1.6);
		this.shakeCam(160, 0.005);
		if (!c.rings.size) {
			// sin pinzas: el caparazón queda expuesto (destello grande)
			sfx.play("coreShatter");
			this.bossFx.hit(r.img, 2);
			this.starFx.explode(20, r.x, Math.min(r.img.y + 60, UI_Y - 30));
		}
	}

	/** Cada frame: aparece/vuelve a crecer el escudo y las facetas siguen a la reina. */
	private updateQueen() {
		const q = this.queen;
		if (!q) return;
		const r = q.r, now = this.time.now;
		if (!this.rocks.includes(r) || r.hp <= 0) {   // murió: el escudo se deshace
			q.facets.forEach(f => f?.destroy()); this.queen = null; return;
		}
		const near = r.img.y < UI_Y + 40;
		if (!q.facets.length && near) this.growShield(q, false);
		else if (q.facets.length && this.queenFacets() === 0 && now >= q.regrowAt) this.growShield(q, true);
		q.facets.forEach((f, k) => {
			if (!f) return;
			const p = this.facetPos(r, k, now);
			f.setPosition(p.x, p.y).setVisible(p.y < UI_Y - 20).setAngle(Math.sin(now / 500 + k) * 8);
		});
	}

	private growShield(q: NonNullable<typeof this.queen>, regrow: boolean) {
		this.buildFacetTexture();
		const now = this.time.now;
		q.facets.forEach(f => f?.destroy());
		q.facets = [...Array(QUEEN_FACETS).keys()].map(k => {
			const p = this.facetPos(q.r, k, now);
			const f = this.add.image(p.x, p.y, "facet").setScale(0).setDepth(6.5);
			if (q.r.img.texture.key === "rk_reyCacao") f.setTint(0xe0a860);   // el trono del Rey Cacao: dorado y chocolate
			this.tweens.add({ targets: f, scale: 3, duration: 260, delay: k * 70, ease: "Back.easeOut" });
			return f;
		});
		if (regrow) { sfx.play("weakSpawn"); this.sparkFx.explode(10, q.r.x, q.r.img.y + 60); }
	}

	/** Cada fusión manda una chispa que rompe la faceta más cercana; sin facetas, la reina queda expuesta al láser. */
	private mergeBreakFacet(slot: number, type: number) {
		const q = this.queen;
		if (!q || !this.finalInContact()) return;
		const k = q.facets.findIndex(f => f && f.visible && !f.getData("hit"));
		if (k < 0) return;
		const f = q.facets[k]!, s = this.slotRect(slot), col = lvColor(type);
		f.setData("hit", true);
		const orb = this.add.image(s.cx, s.cy, "star").setTint(col).setDepth(48).setScale(2.2).setBlendMode(Phaser.BlendModes.ADD);
		const o = { t: 0 };
		this.tweens.add({ targets: o, t: 1, duration: 300, delay: 60, ease: "Cubic.easeIn",
			onUpdate: () => orb.setPosition(Phaser.Math.Linear(s.cx, f.x, o.t), Phaser.Math.Linear(s.cy, f.y, o.t)),
			onComplete: () => {
				orb.destroy();
				if (this.queen !== q || q.facets[k] !== f) return;
				q.facets[k] = null;
				this.starFx.setParticleTint(0x9ff3ff); this.starFx.explode(12, f.x, f.y);
				this.sparkFx.explode(8, f.x, f.y);
				sfx.play("glassTink");
				this.tweens.add({ targets: f, scale: 4.5, alpha: 0, angle: 90, duration: 220, onComplete: () => f.destroy() });
				if (this.queenFacets() === 0) {
					// sin escudo: destello y la reina tiembla; el láser ahora le pega doble
					q.regrowAt = this.time.now + QUEEN_REGROW_MS;
					sfx.play("coreShatter");
					this.shakeCam(200, 0.006);
					this.bossFx.hit(q.r.img, 2);
					this.starFx.explode(24, q.r.x, q.r.img.y + 60);
				}
			} });
	}

	// ---------- Lava del volcán ----------

	/** Cada frame: el volcán (si `r`) escupe lava cada tanto; la lava vieja se enfría sola. */
	private updateLava(dt: number, r: Rock | null, tex = "lavaSlab") {
		const now = this.time.now;
		this.boardLava.forEach((l, i) => { if (l && now >= l.until) this.coolLava(i, false); });
		if (!r) { this.lavaT = Math.min(this.lavaT, LAVA_EVERY[0] - LAVA_FIRST); return; }
		this.lavaT += dt;
		if (this.lavaT < LAVA_EVERY[0]) return;
		if (this.boardLava.filter(Boolean).length >= LAVA_MAX) return;
		const free = [...Array(SLOTS).keys()].filter(i => this.slotOpen[i] && !this.tokens[i] && !this.slotBlocked(i) && this.arriving[i] < 0.001);
		if (!free.length) return;
		this.lavaT = LAVA_EVERY[0] - Phaser.Math.FloatBetween(LAVA_EVERY[0], LAVA_EVERY[1]);   // próximo en 5,5–8,5 s
		this.spitLava(r, Phaser.Utils.Array.GetRandom(free), tex);
	}

	private buildLavaTexture() {
		if (!this.textures.exists("rootSlab")) this.canvasTex("rootSlab", 32, 32, ctx => {
			const P = (c: string, x: number, y: number, w: number, h: number) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
			// maraña de raíces con hojitas
			for (const [x, y, w, h] of [[2, 6, 28, 4], [4, 14, 24, 4], [3, 22, 26, 4], [7, 2, 4, 28], [17, 3, 4, 26], [25, 5, 4, 22]]) { P("#2a1a0c", x - 1, y - 1, w + 2, h + 2); P("#6b4423", x, y, w, h); }
			for (const [x, y] of [[8, 7], [18, 15], [26, 23], [9, 23], [25, 7]]) P("#9a6a3a", x, y, 3, 2);
			for (const [x, y] of [[12, 10], [22, 19], [5, 18]]) { P("#2f5a2a", x, y, 4, 3); P("#5f9a46", x + 1, y, 2, 2); }
		});
		if (!this.textures.exists("chocoSlab")) this.canvasTex("chocoSlab", 32, 32, ctx => {
			const P = (c: string, x: number, y: number, w: number, h: number) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
			P("#1e0e06", 3, 4, 26, 24); P("#4a2410", 4, 5, 24, 22); P("#6b3a1c", 6, 7, 19, 15); P("#8a5230", 9, 9, 7, 4);
			for (const [x, y, h] of [[6, 26, 4], [14, 27, 3], [22, 26, 5]]) { P("#1e0e06", x - 1, y, 5, h + 1); P("#4a2410", x, y, 3, h); }
			P("#c08060", 10, 10, 3, 2);
		});
		if (this.textures.exists("lavaSlab")) return;
		this.canvasTex("lavaSlab", 32, 32, ctx => {
			const P = (c: string, x: number, y: number, w: number, h: number) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
			P("#3a1408", 2, 2, 28, 28); P("#7a2410", 3, 3, 26, 26);
			P("#d84a14", 5, 5, 22, 22); P("#ff8a2a", 7, 8, 18, 15); P("#ffd060", 10, 11, 9, 7); P("#fff2a8", 12, 12, 4, 3);
			// costra oscura
			for (const [x, y, w, h] of [[4, 4, 6, 3], [22, 5, 6, 4], [5, 22, 5, 5], [20, 23, 7, 4], [14, 26, 5, 2], [25, 13, 3, 6]]) P("#4a1a0c", x, y, w, h);
		});
	}

	/** El volcán escupe una bola de lava que cae en el casillero `slot` y lo tapa. */
	private spitLava(r: Rock, slot: number, tex = "lavaSlab") {
		this.buildLavaTexture();
		const s = this.slotRect(slot);
		const x0 = r.x + Phaser.Math.Between(-30, 30), y0 = Math.max(TIP_Y + 20, Math.min(r.img.y + 20, UI_Y - 40));
		const col = tex === "rootSlab" ? 0x8a5a2a : tex === "chocoSlab" ? 0x6b3a1c : 0xff8a2a;
		sfx.play("bossDrop");
		this.burstFx.setParticleTint(col); this.burstFx.explode(10, x0, y0);
		const blob = this.add.circle(x0, y0, 14, col).setStrokeStyle(4, tex === "lavaSlab" ? 0xffd060 : 0x2a1a0c).setDepth(47);
		const lava = { img: this.add.image(s.cx, s.cy, tex).setDisplaySize(s.w - 10, s.h - 10).setDepth(34.5).setVisible(false), until: Infinity, tex };
		this.boardLava[slot] = lava;   // reservado ya: que no caiga otra cosa mientras vuela
		const o = { t: 0 };
		this.tweens.add({
			targets: o, t: 1, duration: 650, ease: "Sine.easeIn",
			onUpdate: () => blob.setPosition(Phaser.Math.Linear(x0, s.cx, o.t), Phaser.Math.Linear(y0, s.cy, o.t) - Math.sin(o.t * Math.PI) * 160),
			onComplete: () => {
				blob.destroy();
				if (this.boardLava[slot] !== lava) { lava.img.destroy(); return; }
				lava.until = this.time.now + LAVA_LIFE;
				const sx = lava.img.scaleX, sy = lava.img.scaleY;
				lava.img.setVisible(true).setScale(sx * 0.4, sy * 0.4);
				this.tweens.add({ targets: lava.img, scaleX: sx, scaleY: sy, duration: 160, ease: "Back.easeOut" });
				this.burstFx.setParticleTint(col); this.burstFx.explode(12, s.cx, s.cy);
				sfx.play("rockSmash");
				this.shakeCam(80, 0.003);
				this.updateSlots();
			}
		});
		this.updateSlots();
	}

	/** Apaga la lava del casillero `i` (vapor). */
	private coolLava(i: number, fx = true) {
		const l = this.boardLava[i];
		if (!l) return;
		this.boardLava[i] = null;
		const s = this.slotRect(i);
		this.tweens.killTweensOf(l.img);
		this.tweens.add({ targets: l.img, alpha: 0, duration: fx ? 260 : 700, onComplete: () => l.img.destroy() });
		if (l.img.visible && l.tex !== "lavaSlab") {   // raíces cortadas / chocolate limpiado: se encogen
			this.tweens.add({ targets: l.img, scale: l.img.scale * 0.3, duration: fx ? 260 : 700 });
			this.burstFx.setParticleTint(l.tex === "rootSlab" ? 0x8a5a2a : 0x6b3a1c); this.burstFx.explode(fx ? 10 : 4, s.cx, s.cy);
			if (fx) sfx.play("bugSquash");
		} else if (l.img.visible) {
			l.img.setTint(0x6a6a6a);
			this.steamFx.explode(fx ? 14 : 6, s.cx, s.cy);
			if (fx) sfx.play("glassTink");
		}
		this.updateSlots();
	}

	private coolAllLava() { this.boardLava.forEach((_, i) => this.coolLava(i)); }

	/** Cada fusión manda una chispa que apaga la lava más cercana. */
	private mergeCoolLava(slot: number, type: number) {
		const s = this.slotRect(slot);
		let best = -1, bd = Infinity;
		this.boardLava.forEach((l, i) => {
			if (!l || !l.img.visible || l.img.getData("cooling")) return;
			const r = this.slotRect(i), d = (r.cx - s.cx) ** 2 + (r.cy - s.cy) ** 2;
			if (d < bd) { bd = d; best = i; }
		});
		if (best < 0) return;
		const l = this.boardLava[best]!, t = this.slotRect(best), col = lvColor(type);
		l.img.setData("cooling", true);
		const orb = this.add.image(s.cx, s.cy, "star").setTint(col).setDepth(48).setScale(2.2).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: orb, x: t.cx, y: t.cy, duration: 260, delay: 60, ease: "Cubic.easeIn", onComplete: () => {
			orb.destroy();
			if (this.boardLava[best] === l) this.coolLava(best);
		} });
	}

	/** Tocar la lava: está caliente, no se puede (tiembla). */
	private knockLava(i: number) {
		const l = this.boardLava[i];
		if (!l || !l.img.visible || this.tweens.isTweening(l.img)) return;
		if (l.tex === "chocoSlab") { this.coolLava(i); return; }   // el chocolate se limpia tocándolo
		sfx.play("nope");
		const x = l.img.x;
		this.tweens.add({ targets: l.img, x: { from: x - 3, to: x + 3 }, duration: 40, yoyo: true, repeat: 2, onComplete: () => l.img.setX(x) });
	}

	/** El mega láser fríe a todos los drones pegados. */
	private zapAllDrones() {
		this.cannons.killAll();
		if (this.drones.alive <= 0) return;
		this.starFx.setParticleTint(LASER_COLOR);
		for (const d of this.drones.pick(99)) this.starFx.explode(8, d.img.x, d.img.y);
		this.drones.killAll(LASER_COLOR);
		sfx.play("bugSquash");
	}

	/** Cada fusión manda una chispa del color de la gema que revienta 1 drone (2 desde Lv.10, 3 desde Lv.16). */
	private mergeZapDrones(slot: number, type: number) {
		if (this.drones.alive <= 0) return;
		const tier = gemStep(type);
		const targets = this.drones.pick(1 + (tier >= 3 ? 1 : 0) + (tier >= 5 ? 1 : 0), true);
		const s = this.slotRect(slot), col = lvColor(type);
		targets.forEach((d, i) => {
			const orb = this.add.image(s.cx, s.cy, "star").setTint(col).setDepth(48).setScale(2.2).setBlendMode(Phaser.BlendModes.ADD);
			const o = { t: 0 };
			this.tweens.add({
				targets: o, t: 1, duration: 300, delay: 60 + i * 90, ease: "Cubic.easeIn",
				onUpdate: () => orb.setPosition(Phaser.Math.Linear(s.cx, d.img.x, o.t), Phaser.Math.Linear(s.cy, d.img.y, o.t)).setScale(2.2 + o.t),
				onComplete: () => {
					orb.destroy();
					if (!d.img.active) return;
					this.starFx.setParticleTint(col); this.starFx.explode(10, d.img.x, d.img.y);
					this.sparkFx.explode(6, d.img.x, d.img.y);
					sfx.play("bugSquash");
					this.drones.kill(d, col);
				}
			});
		});
	}

	// =====================================================================
	// Casco (hull): daño general del vehículo, aparte de la broca
	// =====================================================================

	/** Potencia según el casco: sano no afecta; por debajo de HULL_WEAK_AT pierde hasta HULL_WEAK_LOSS. */
	private hullMul() {
		if (this.hullHp >= HULL_WEAK_AT) return 1;
		return 1 - HULL_WEAK_LOSS * (1 - this.hullHp / HULL_WEAK_AT);
	}

	/** Daña el casco (cantidad base × Blindaje). En 0 el taladro se avería y la grúa lo lleva al taller. */
	private damageHull(base: number, hit = false) {
		if (this.hullHp <= 0 || !(base > 0) || this.exiting || this.towing) return;
		const was = this.hullHp;
		this.hullHp = Math.max(0, this.hullHp - base * upg.armor());
		save.setHull(this.hullHp);
		// golpe que se nota: esquirlas de chapa del casco
		if (hit && was - this.hullHp > 0.008) this.chunkFx.explode(3 + Math.round((was - this.hullHp) * 150), W / 2 + Phaser.Math.Between(-60, 60), TIP_Y - Phaser.Math.Between(120, 260));
		if (this.hullHp <= 0) this.breakdown();
	}

	/**
	 * Cada frame: capa de daño sobre la pintura (por etapas), humo negro desde 50 %, chispas y
	 * chisporroteo desde 25 %, y la barra del casco (solo si está dañado) a la izquierda de la de la broca.
	 */
	private updateHull(time: number, dt: number, active: boolean) {
		const hp = this.hullHp;
		this.hullShown += (hp - this.hullShown) * Math.min(1, dt * 6);
		this.hullSkin?.set(this.hullShown);
		this.hullSkin?.sync();
		const top = this.drill.y + this.rigBase.y;   // borde de arriba del vehículo en pantalla
		if (hp < 0.5 || this.towing) {
			this.hullSmokeT -= dt;
			if (this.hullSmokeT <= 0) {
				const k = 1 - hp / 0.5;   // 0 a 50 % … 1 a 0 %
				this.hullSmokeT = (active ? 0.45 : 0.8) - 0.33 * k;
				this.hullSmokeFx.explode(1 + Math.round(k * 2), this.drill.x + Phaser.Math.Between(-90, 90), top + Phaser.Math.Between(80, 330));
			}
		}
		if (hp < 0.25 && !this.towing) {
			this.hullSparkT -= dt;
			if (this.hullSparkT <= 0) {
				this.hullSparkT = 0.25 + Math.random() * 0.9 * (hp / 0.25 + 0.3);
				this.sparkFx.explode(2 + Math.round(Math.random() * 3), this.drill.x + Phaser.Math.Between(-100, 100), top + Phaser.Math.Between(60, 360));
			}
			if (!this.hullWarned) { this.hullWarned = true; sfx.play("coreCrack"); }
		} else if (hp > 0.3) this.hullWarned = false;
	}

	/**
	 * Gema de reparación: salta de la roca y cae en un casillero libre del tablero (lo ocupa, como un bicho).
	 * Al tocarla estalla y suelta una llave de tuerca que vuela a la barra del casco y lo repara.
	 * Con el tablero lleno estalla en el aire y suelta la llave igual (no se pierde).
	 */
	private dropRepairGem(x: number, y: number, bit = false) {
		const tint = bit ? BIT_GEM_COLOR : 0x4fe8d0;
		const glow = this.add.image(x, y, "softGlow").setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setDepth(45.5).setScale(0.2).setAlpha(0.8);
		// arte de Pat (repairGemArt, 144 px) si está cargado; si no, la gema dibujada (48 px)
		// gema de broca: arte de Pat (bitRepairGemArt, 144 px) si está cargado; si no, la dibujada
		const artKey = bit ? "bitRepairGemArt" : "repairGemArt";
		const art = this.textures.exists(artKey), k = art ? 48 / 144 : 1;
		const gem = this.add.image(x, y, art ? artKey : bit ? "bitRepairGem" : "repairGem").setDepth(46).setScale(0.2 * k);
		const hx = Phaser.Math.Clamp(x + Phaser.Math.Between(-60, 60), 90, W - 90), hy = Math.max(200, y - 110);
		sfx.play("discover");
		this.starFx.setParticleTint(tint); this.starFx.explode(14, x, y);
		const slot = this.tokens.slice(0, SLOTS).findIndex((t, i) => t === null && this.slotOpen[i] && !this.slotBlocked(i));
		const rep = slot >= 0 ? { img: gem, glow, ready: false, bit } : null;
		if (slot >= 0) { this.boardRepairs[slot] = rep; this.updateSlots(); }
		// salta de la roca…
		this.tweens.add({ targets: gem, scale: 1.2 * k, duration: 380, ease: "Back.easeOut" });
		this.tweens.add({ targets: glow, scale: 1.2, duration: 380, ease: "Back.easeOut" });
		this.tweens.add({ targets: [gem, glow], x: hx, y: hy, duration: 380, ease: "Back.easeOut",
			onComplete: () => {
				if (slot < 0) { this.burstRepair(gem, glow, bit); return; }
				// …y cae a su casillero
				const r = this.slotRect(slot);
				this.tweens.add({ targets: gem, scale: 1.5 * k, delay: 250, duration: 420, ease: "Cubic.easeIn" });
				this.tweens.add({ targets: [gem, glow], x: r.cx, y: r.cy, delay: 250, duration: 420, ease: "Cubic.easeIn",
					onComplete: () => {
						if (this.boardRepairs[slot] !== rep) return;
						rep!.ready = true;
						sfx.play("drop");
						this.starFx.setParticleTint(tint); this.starFx.explode(8, r.cx, r.cy);
						glow.setScale(1.1).setAlpha(0.55);
						this.tweens.add({ targets: glow, scale: 1.5, alpha: 0.85, duration: 500, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
						this.tweens.add({ targets: gem, scale: 1.62 * k, duration: 500, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
						this.tapHint(r.cx, r.cy, tint);
					} });
			} });
	}

	/** Toque en el casillero con gema de reparación: estalla y suelta la llave. */
	private popRepairGem(i: number) {
		const rep = this.boardRepairs[i];
		if (!rep || !rep.ready) return;
		this.boardRepairs[i] = null;
		this.updateSlots();
		this.burstRepair(rep.img, rep.glow, rep.bit);
	}

	/** Estallido naranja de la gema de broca: una broquita nueva vuela a la barra de la broca y la repara. */
	private burstBitRepair(gem: Phaser.GameObjects.Image, glow: Phaser.GameObjects.Image) {
		const x = gem.x, y = gem.y;
		this.tweens.killTweensOf([gem, glow]);
		gem.destroy(); glow.destroy();
		sfx.play("weakHit");
		this.starFx.setParticleTint(BIT_GEM_COLOR); this.starFx.explode(18, x, y);
		this.burstFx.setParticleTint(0xe0a020); this.burstFx.explode(12, x, y);
		const ring = this.add.circle(x, y, 26).setStrokeStyle(6, 0xffeaa0, 1).setDepth(47);
		this.tweens.add({ targets: ring, scale: 2.4, alpha: 0, duration: 320, onComplete: () => ring.destroy() });
		const tx = BIT_BAR.x + BIT_BAR.w / 2, ty = BIT_BAR.y - 30;
		const icon = this.add.image(x, y, "bitIcon").setDepth(48).setScale(0.4);
		this.tweens.add({ targets: icon, y: y - 70, scale: 1.4, angle: 200, duration: 300, ease: "Back.easeOut",
			onComplete: () => this.tweens.add({
				targets: icon, x: tx, y: ty, scale: 0.8, angle: 720, duration: 520, delay: 80, ease: "Cubic.easeIn",
				onComplete: () => {
					icon.destroy();
					if (this.towing || this.exiting) return;
					this.bitHp = Math.min(1, this.bitHp + Phaser.Math.FloatBetween(BIT_GEM_HEAL[0], BIT_GEM_HEAL[1]));
					sfx.play("merge", 3);
					this.starFx.setParticleTint(BIT_GEM_COLOR); this.starFx.explode(16, tx, ty);
					this.starFx.explode(12, W / 2, TIP_Y - 90);
					this.iconPop(tx, ty - 40, "▲", "#9dff6b", 34);
					this.kickCabin(30);
				}
			}) });
	}

	/** Estallido verde de la gema y la llave de tuerca que gira y vuela a la barra del casco; al llegar repara. */
	private burstRepair(gem: Phaser.GameObjects.Image, glow: Phaser.GameObjects.Image, bit = false) {
		if (bit) return this.burstBitRepair(gem, glow);
		const x = gem.x, y = gem.y;
		this.tweens.killTweensOf([gem, glow]);
		gem.destroy(); glow.destroy();
		sfx.play("weakHit");
		this.starFx.setParticleTint(0x4fe8d0); this.starFx.explode(18, x, y);
		this.burstFx.setParticleTint(0x2fc9b0); this.burstFx.explode(12, x, y);
		const ring = this.add.circle(x, y, 26).setStrokeStyle(6, 0x9ff8ec, 1).setDepth(47);
		this.tweens.add({ targets: ring, scale: 2.4, alpha: 0, duration: 320, onComplete: () => ring.destroy() });
		const tx = HULL_BAR.x + HULL_BAR.w / 2, ty = HULL_BAR.y - 30;
		const key = this.add.image(x, y, "wrenchIcon").setDepth(48).setScale(0.4);
		this.tweens.add({ targets: key, y: y - 70, scale: 1.4, angle: 200, duration: 300, ease: "Back.easeOut",
			onComplete: () => this.tweens.add({
				targets: key, x: tx, y: ty, scale: 0.8, angle: 560, duration: 520, delay: 80, ease: "Cubic.easeIn",
				onComplete: () => {
					key.destroy();
					if (this.towing || this.exiting) return;
					this.hullHp = Math.min(1, this.hullHp + Phaser.Math.FloatBetween(REPAIR_GEM_HEAL[0], REPAIR_GEM_HEAL[1]));
					save.setHull(this.hullHp);
					sfx.play("merge", 3);
					this.starFx.setParticleTint(0x4fe8d0); this.starFx.explode(16, tx, ty);
					this.iconPop(tx, ty - 40, "▲", "#9dff6b", 34);
				}
			}) });
	}

	/** Soltar sobre la broca: el taladro en pantalla o la columna de la broca del panel de indicadores. */
	private inDrill(x: number, y: number) {
		if (this.exiting || this.towing) return false;
		const r = DRILL_DROP, ry = r.y + this.drill.y;
		const c = { x: BIT_BAR.x - 17, y: GAUGE_PANEL.y, w: GAUGE_COL, h: GAUGE_PANEL.h };
		const m = 40, mc = 16;   // margen: soltar cerca de la broca o de su columna también vale
		return (x >= r.x - m && x <= r.x + r.w + m && y >= ry - m && y <= ry + r.h + m)
			|| (x >= c.x - mc && x <= c.x + c.w + mc && y >= c.y - mc && y <= c.y + c.h + mc);
	}

	/** Gema soltada sobre la broca: se funde en ella y la repara (más cuanto mejor es la gema: Cuarzo 20 % … Diamante 100 %). */
	private repairBit(from: number, img: Phaser.GameObjects.Image): boolean {
		const tok = this.tokens[from];
		if (!tok) return false;
		if (this.bitHp >= 0.98) {
			this.iconPop(BIT_BAR.x + BIT_BAR.w / 2, BIT_BAR.y - 70, "✕", "#c9ced6", 30);
			sfx.play("nope");
			return false;
		}
		this.tokens[from] = null;
		this.updateSlots();
		const color = GEM_TYPES[tok.color].color;
		const bx = W / 2, by = TIP_Y - 90 + this.drill.y;
		sfx.play("merge", gemStep(tok.color));
		this.tweens.add({
			targets: img, x: bx, y: by, scale: 0.5, alpha: 0.2, duration: 220, ease: "Cubic.easeIn",
			onComplete: () => {
				img.destroy();
				this.bitHp = Math.min(1, this.bitHp + bitRepair(tok.color));
				this.gaugeFlash[1] = 350;
				const ring = this.add.circle(bx, by, 40).setStrokeStyle(6, color, 1).setDepth(12);
				this.tweens.add({ targets: ring, scale: 2.4, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
				this.starFx.setParticleTint(color);
				this.starFx.explode(16, bx, by);
				this.starFx.explode(10, BIT_BAR.x + BIT_BAR.w / 2, BIT_BAR.y + BIT_BAR.h / 2);
				this.iconPop(BIT_BAR.x + BIT_BAR.w / 2, BIT_BAR.y - 70, "▲", "#9dff6b", 34);
				this.kickCabin(30);
			}
		});
		return true;
	}

	/** Panel fijo de indicadores (casco | broca | calor): placa de metal, casilleros hundidos e íconos dibujados. */
	private buildGauges() {
		this.buildGaugeTextures();
		const g = this.add.graphics().setDepth(30);
		const P = GAUGE_PANEL;
		this.drawPanel(g, P.x, P.y, P.w, P.h, 9);
		this.gaugeIcons = [];
		["gaugeHull", "gaugeBit", "gaugeHeat"].forEach((key, i) => {
			const b = gaugeBar(i), cx = b.x + b.w / 2;
			if (i > 0) { g.fillStyle(UI_EDGE_DARK, 0.8); g.fillRect(P.x + GAUGE_PAD + GAUGE_COL * i - 1, P.y + 14, 2, P.h - 26); g.fillStyle(UI_HI, 1); g.fillRect(P.x + GAUGE_PAD + GAUGE_COL * i + 1, P.y + 14, 1, P.h - 26); }
			this.drawWell(g, cx - 23, b.y - 54, 46, 46, 8);                 // ícono
			this.drawWell(g, b.x - 5, b.y - 5, b.w + 10, b.h + 10, 7);       // barra
			this.gaugeIcons.push(this.add.image(cx, b.y - 30, key).setDepth(31.5));
		});
		this.gaugeG = this.add.graphics().setDepth(31);
		this.gaugeLast = [this.hullHp, this.bitHp, this.heat];
	}

	/** Cada frame: rellenos de las tres barras, destello al cambiar, y la que está en peligro titila en rojo y su ícono late. */
	private drawGauges(time: number, dt: number) {
		const g = this.gaugeG;
		if (!g) return;
		g.clear();
		const hot = this.overheatMs > 0;
		const vals = [Phaser.Math.Clamp(this.hullShown, 0, 1), Phaser.Math.Clamp(this.bitShown, 0, 1), Phaser.Math.Clamp(hot ? 1 : this.heat, 0, 1)];
		// destello cuando baja de golpe (golpe al casco o a la broca) o el calor sube rápido
		const now = [this.hullHp, this.bitHp, this.heat];
		for (let i = 0; i < 3; i++) {
			const d = i === 2 ? now[i] - this.gaugeLast[i] : this.gaugeLast[i] - now[i];
			if (d > (i === 2 ? 0.08 : 0.004)) this.gaugeFlash[i] = 260;
			this.gaugeLast[i] = now[i];
			this.gaugeFlash[i] = Math.max(0, this.gaugeFlash[i] - dt * 1000);
		}
		const blink = Math.floor(time / 150) % 2 === 1;
		const danger = [vals[0] < 0.25, vals[1] < 0.25, hot || vals[2] > 0.8];
		const colors = [
			vals[0] > 0.5 ? 0x5ad36a : vals[0] > 0.25 ? 0xffb347 : 0xff3b30,      // casco: verde → naranja → rojo
			vals[1] > 0.5 ? 0x7cc8ff : vals[1] > 0.25 ? 0xffb347 : 0xff3b30,      // broca: acero azulado → naranja → rojo
			vals[2] > 0.8 || hot ? 0xff3b30 : vals[2] > 0.5 ? 0xffb347 : 0xffd23a, // calor: amarillo → naranja → rojo
		];
		for (let i = 0; i < 3; i++) {
			const b = gaugeBar(i), f = vals[i];
			if (i === 2) {   // escala del termómetro: marcas y franja roja arriba (zona de sobrecalentarse)
				g.fillStyle(0xff3b30, 0.22); g.fillRect(b.x, b.y, b.w, b.h * 0.2);
			}
			if (f > 0.003) {
				const fh = Math.max(4, b.h * f);
				g.fillStyle(colors[i], i === 2 && hot && blink ? 0.55 : 1);
				g.fillRoundedRect(b.x, b.y + b.h - fh, b.w, fh, 4);
				g.fillStyle(0xffffff, 0.28); g.fillRect(b.x + 3, b.y + b.h - fh + 3, 4, Math.max(0, fh - 6));   // brillo
			}
			for (let k = 1; k < 5; k++) { g.fillStyle(0x000000, 0.35); g.fillRect(b.x, b.y + b.h * k / 5, b.w, 2); }   // segmentos
			if (this.gaugeFlash[i] > 0) { g.fillStyle(0xffffff, 0.6 * this.gaugeFlash[i] / 260); g.fillRoundedRect(b.x - 4, b.y - 58, b.w + 8, b.h + 62, 6); }
			const icon = this.gaugeIcons[i];
			if (i === 1 && this.drag && this.bitHp < 0.98 && !this.exiting) {   // arrastrando una gema: la columna de la broca también la recibe
				const cx = b.x + b.w / 2;
				g.lineStyle(4, 0x9dff6b, 0.55 + 0.4 * Math.sin(time / 150));
				g.strokeRoundedRect(cx - GAUGE_COL / 2 + 2, b.y - 58, GAUGE_COL - 4, b.h + 66, 8);
				icon.setScale(1).clearTint();
			} else if (danger[i] && !this.exiting) {
				const cx = b.x + b.w / 2;
				g.lineStyle(4, 0xff3b30, blink ? 1 : 0.3);
				g.strokeRoundedRect(cx - GAUGE_COL / 2 + 2, b.y - 58, GAUGE_COL - 4, b.h + 66, 8);
				icon.setScale(1 + 0.12 * (0.5 + 0.5 * Math.sin(time / 110))).setTint(blink ? 0xff8a80 : 0xffffff);
			} else icon.setScale(1).clearTint();
		}
	}

	/** Íconos del panel (dibujados, 44 px): taladro (casco), broca y termómetro con llama (calor). */
	private buildGaugeTextures() {
		if (this.textures.exists("gaugeHull")) return;
		const S = 44;
		this.canvasTex("gaugeHull", S, S, ctx => {   // el vehículo: cabina, cuerpo amarillo con la gema del núcleo y patas
			ctx.lineJoin = "round";
			const o = "#14100a";
			ctx.fillStyle = o; ctx.fillRect(13, 4, 18, 11); ctx.fillRect(6, 12, 32, 22); ctx.fillRect(9, 32, 8, 8); ctx.fillRect(27, 32, 8, 8);
			ctx.fillStyle = "#f2b733"; ctx.fillRect(15, 6, 14, 8);                 // cabina
			ctx.fillStyle = "#8fe3ff"; ctx.fillRect(18, 7, 8, 5);                  // vidrio
			ctx.fillStyle = "#f2b733"; ctx.fillRect(8, 14, 28, 18);                // cuerpo
			ctx.fillStyle = "#ffd76a"; ctx.fillRect(8, 14, 28, 3);
			ctx.fillStyle = "#b9831c"; ctx.fillRect(8, 29, 28, 3);
			ctx.fillStyle = "#7a838d"; ctx.fillRect(11, 32, 4, 6); ctx.fillRect(29, 32, 4, 6);   // patas
			ctx.fillStyle = o; ctx.beginPath(); ctx.arc(22, 23, 7, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = "#3fd6e8"; ctx.beginPath(); ctx.moveTo(22, 17.5); ctx.lineTo(27, 23); ctx.lineTo(22, 28.5); ctx.lineTo(17, 23); ctx.closePath(); ctx.fill();
			ctx.fillStyle = "#c9f6ff"; ctx.fillRect(20, 20, 2, 3);
		}, false);
		this.canvasTex("gaugeBit", S, S, ctx => {     // broca: cono de acero con la rosca
			ctx.lineJoin = "round";
			const cone = () => { ctx.beginPath(); ctx.moveTo(9, 9); ctx.lineTo(35, 9); ctx.lineTo(22, 41); ctx.closePath(); };
			ctx.lineWidth = 5; ctx.strokeStyle = "#101318"; cone(); ctx.stroke();
			ctx.fillStyle = "#d9dee5"; cone(); ctx.fill();
			ctx.save(); cone(); ctx.clip();
			ctx.fillStyle = "#8a929c"; for (let k = 0; k < 5; k++) { ctx.beginPath(); const y = 12 + k * 6; ctx.moveTo(6, y); ctx.lineTo(38, y + 5); ctx.lineTo(38, y + 7.5); ctx.lineTo(6, y + 2.5); ctx.closePath(); ctx.fill(); }
			ctx.fillStyle = "#ffffff"; ctx.fillRect(12, 10, 3, 6);
			ctx.restore();
			ctx.fillStyle = "#101318"; ctx.fillRect(6, 3, 32, 8);
			ctx.fillStyle = "#9aa2ab"; ctx.fillRect(8, 5, 28, 4);
		}, false);
		this.canvasTex("gaugeHeat", S, S, ctx => {    // termómetro con llamita
			ctx.lineCap = "round";
			ctx.strokeStyle = "#101318"; ctx.lineWidth = 13; ctx.beginPath(); ctx.moveTo(17, 7); ctx.lineTo(17, 30); ctx.stroke();
			ctx.fillStyle = "#101318"; ctx.beginPath(); ctx.arc(17, 33, 9.5, 0, Math.PI * 2); ctx.fill();
			ctx.strokeStyle = "#e8edf3"; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(17, 7); ctx.lineTo(17, 30); ctx.stroke();
			ctx.strokeStyle = "#ff3b30"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(17, 16); ctx.lineTo(17, 30); ctx.stroke();
			ctx.fillStyle = "#ff3b30"; ctx.beginPath(); ctx.arc(17, 33, 6.5, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = "#ffb3ad"; ctx.beginPath(); ctx.arc(15, 31, 2, 0, Math.PI * 2); ctx.fill();
			// llama
			const flame = (sc: number, col: string) => {
				ctx.fillStyle = col; ctx.beginPath();
				ctx.moveTo(32, 12 - 9 * sc); ctx.bezierCurveTo(32 + 9 * sc, 12, 32 + 8 * sc, 12 + 10 * sc, 32, 12 + 11 * sc);
				ctx.bezierCurveTo(32 - 8 * sc, 12 + 10 * sc, 32 - 9 * sc, 12, 32, 12 - 9 * sc); ctx.fill();
			};
			flame(1.25, "#101318"); flame(1, "#ff7a1a"); flame(0.55, "#ffe14a");
		}, false);
	}

	/** Casco en 0: estalla, se para y echa humo; luego baja una grúa y se lo lleva al taller (se sigue en el mismo lugar). */
	private breakdown() {
		if (this.towing) return;
		this.towing = true;
		poki.measure("hull", `w${this.world}-${Math.floor(this.depthPx / T)}m`, "breakdown");
		this.cannons.flee();
		this.drones.killAll(0xffffff);
		this.coolAllLava();
		this.grinding = false;
		sfx.play("coreShatter"); sfx.play("rockSmash");
		this.chunkFx.explode(26, W / 2, TIP_Y - 200);
		this.sparkFx.explode(50, W / 2, TIP_Y - 160);
		this.hullSmokeFx.explode(24, W / 2, TIP_Y - 240);
		this.kickCabin(120);
		this.shakeCam(420, 0.011, true);
		save.flush(this.coins);
		progress.flush();
		this.time.delayedCall(1300, () => this.towAway());
	}

	/** La grúa: un cable con gancho baja desde arriba, engancha la cabina y sube el taladro. */
	private towAway() {
		const cable = this.add.graphics().setDepth(10.6);
		const st = { hook: -40, lift: 0 };
		const cabTop = () => this.rigBase.y + this.dropY + 4;
		const draw = () => {
			const y = Math.min(st.hook, cabTop());
			cable.clear();
			cable.lineStyle(6, 0x1a1c20, 1); cable.lineBetween(W / 2, -10, W / 2, y);
			cable.lineStyle(2, 0x8a919c, 1); cable.lineBetween(W / 2 - 1, -10, W / 2 - 1, y);
			// gancho
			cable.fillStyle(0xf2c94c, 1); cable.fillRect(W / 2 - 12, y - 18, 24, 12);
			cable.lineStyle(5, 0xc9ced6, 1);
			cable.beginPath(); cable.arc(W / 2, y + 6, 10, Math.PI * 1.1, Math.PI * 0.1, true); cable.strokePath();
		};
		sfx.play("lever");
		this.tweens.add({
			targets: st, hook: cabTop(), duration: 700, ease: "Quad.easeOut", onUpdate: draw,
			onComplete: () => {
				sfx.play("click"); this.kickCabin(40);
				this.tweens.add({
					targets: st, lift: 1, delay: 300, duration: 1200, ease: "Quad.easeIn",
					onUpdate: () => { this.dropY = -st.lift * (TIP_Y + 400); st.hook = cabTop(); draw(); this.drill.setAngle(Math.sin(this.time.now / 160) * 3 * st.lift); },
					onComplete: () => {
						this.cameras.main.fadeOut(400, 0, 0, 0);
						this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
							const snap = this.snapshot();
							save.flush(this.coins);
							// si el guardián cayó mientras lo remolcaban (un toque o una fusión de último momento), el mundo está
							// ganado: pasa al siguiente (antes llegaba al taller sin partida y volvía a empezar en el mundo 1)
							this.scene.start("Garage", snap?.stage === "dig" ? { tow: snap.dig } : this.nextWorldCarry());
						});
					}
				});
			}
		});
	}

	/** Sobrecalentado: pega menos, y cada vez menos mientras más tiempo siga así. */
	private overheatDmgMul() {
		if (this.overheatMs <= 0) return 1;
		const k = Phaser.Math.Clamp((this.time.now - this.overheatSince) / OVERHEAT_DMG_FADE, 0, 1);
		return OVERHEAT_DMG_START + (OVERHEAT_DMG_MIN - OVERHEAT_DMG_START) * k;
	}

	private overheat() {
		this.heat = 1;
		if (this.overheatMs > 0) { this.overheatMs = OVERHEAT_MS; return; }   // sigue recalentado: no se corta (ni vuelve a estallar)
		this.overheatMs = OVERHEAT_MS;
		this.overheatSince = this.time.now;
		if (this.forceK > 0) countLever("overheat");
		this.overheatCharge = Math.max(0.01, this.tokens[CORE]?.charge ?? 1);
		sfx.play("overheat");
		this.damageHull(HULL_OVERHEAT_HIT);
		this.shakeCam(250, 0.007);
		this.steamFx.explode(30, W / 2, TIP_Y - 150);
	}

	/** Medidor de calor junto a la roca roja y zona segura marcada en la palanca. */
	private drawHeat(time: number) {
		const g = this.heatG, z = this.leverZoneG;
		g.clear(); z.clear();
		const yBot = UI_Y + UI_H - 14, x0 = LEVER_X + 10, w0 = LEVER_W - 20;
		// zona de forzar: rayado naranja sobre el tope del pedal; al forzarla se enciende y late más rápido con el calor
		const yCap = this.leverY(PEDAL_TOP) + HANDLE_H / 2, yMax = UI_Y + 14;
		z.fillStyle(0xff7a2a, 0.22); z.fillRoundedRect(x0, yMax, w0, yCap - yMax, 8);
		z.fillStyle(0xff9a4a, 0.35);
		for (let yy = yMax + 6; yy < yCap - 4; yy += 14) z.fillRect(x0 + 3, yy, w0 - 6, 5);
		if (this.forceK > 0) {
			z.fillStyle(0xff4a2a, 0.6 + 0.3 * Math.sin(time / Phaser.Math.Linear(90, 35, Math.min(1, this.heat))));
			const yF = this.leverY(this.throttle) + HANDLE_H / 2;
			z.fillRect(x0, yF, w0, yCap - yF);
		}
		z.fillStyle(0xffb070, 0.95); z.fillRect(x0 - 4, yCap - 2, w0 + 8, 4);
		// pedal: el riel se llena hasta donde está el mango, verde (despacio) → amarillo → rojo (a fondo)
		if (!this.mergeGate && this.throttle > 0) {
			const pedal = Math.min(1, this.throttle / PEDAL_TOP);
			const yTop = this.leverY(Math.min(this.throttle, PEDAL_TOP)) + HANDLE_H / 2;
			z.fillStyle(pedalColor(pedal), 0.55 + 0.12 * Math.sin(time / Phaser.Math.Linear(260, 80, pedal)));
			z.fillRoundedRect(x0, yTop, w0, yBot - yTop, 8);
		}
	}

	/** Primer contacto: la velocidad que traía el taladro se convierte en daño. */
	private rockImpact(r: Rock, speed: number) {
		const mps = speed;   // velocidad real del pedal: solo cuenta para el golpe al casco
		// la fuerza del choque la da el motor; ir rápido ayuda un poco
		speed = 3.25 * corePower(this.forceLv()) * (0.65 + 0.35 * this.pedalV) * this.overheatDmgMul() * Math.sqrt(this.forceMul());
		r.touched = true;
		if (r.plates) return this.hardBounce(r, mps);
		const gem = Math.sqrt(rockPower(this.forceLv()));
		let dmg = ROCK_IMPACT * Math.pow(Math.max(0, speed), ROCK_IMPACT_EXP) * gem * (this.boostMs > 0 ? 1.3 : 1) * eraPower() * this.bitMul() * this.hullMul() * this.armorOf(r) * this.drillArmor(r);
		const crit = speed > 1 && Math.random() < this.critChance(speed);
		if (crit) dmg *= CRIT_MUL;
		if (r.red) dmg = Math.min(dmg, r.maxHp * (crit ? CRIT_BOSS_CAP : BOSS_IMPACT_CAP) / this.guardOf(r), r.hp * 0.95);   // al jefe nunca de un golpe
		if (crit) this.critFx(r, dmg);
		if (r.introCoins && r.maxHp < 0.5) dmg = Math.max(dmg, r.hp);   // roca piñata del arranque: revienta al primer choque
		const oneShot = !r.red && dmg >= r.hp;
		if (this.forcing && this.drillBuffMs <= 0)   // choque con la palanca forzada: calienta un poco más
			this.heat = Math.min(0.99, this.heat + BUMP_HEAT_HIT * upg.heat());
		if (oneShot) {
			// ¡la atraviesa! casi sin rebote, cámara lenta breve y sigue de largo
			this.recoil = -1 * DP;
			this.kickCabin(30);
			r.hp = 0;
			this.wearBit(BIT_ONESHOT);
			this.oneShotFx(r, speed);
			this.afterRockDamage(r);
			return;
		}
		this.recoil = -Math.min(5, 1.5 + speed) * DP;   // la broca rebota hacia arriba
		// choque contra roca dura: la broca se gasta según la velocidad (más contra jefes)
		if (this.drillBuffMs <= 0) this.wearBit(BIT_IMPACT * Math.pow(Math.max(0, speed), BIT_IMPACT_EXP) * (r.red ? BIT_RED_MUL : 1));
		// choque fuerte: el casco se abolla (aunque la broca diamante proteja la punta)
		this.pedalHullHit(mps, r.red ? HULL_RED_MUL : 1);
		this.kickCabin(40 + Math.min(speed, 5) * 14);
		sfx.play("rockHit", speed);
		if (dmg < 0.05) return;
		r.hp -= dmg;
		this.afterRockDamage(r);
		this.shakeCam(120 + speed * 15, 0.003 + speed * 0.0008);
		this.sparkFx.explode(8 + Math.round(speed * 3), W / 2, TIP_Y);
		this.bitsOf(r).explode(4 + Math.round(speed), W / 2, TIP_Y + 10);
	}

	/** Golpe al casco según lo rápido que venía. */
	private pedalHullHit(mps: number, k: number) {
		if (mps > PEDAL_HULL_FROM) this.damageHull(Math.min(HULL_IMPACT_CAP, PEDAL_HULL_HIT * (mps - PEDAL_HULL_FROM)) * k, true);
	}

	/** Choque contra una roca blindada: no le hace nada, el taladro rebota con ruido de metal. */
	private hardBounce(r: Rock, mps: number) {
		this.recoil = -7 * DP;
		this.kickCabin(110);
		this.pedalHullHit(mps, HULL_RED_MUL);
		sfx.play("rockHit", 6); sfx.play("glassTink");
		this.sparkFx.explode(26, W / 2, TIP_Y);
		this.shakeCam(220, 0.004 + mps * 0.0004);
		this.squashRock(r, 1.6);
	}

	/** Probabilidad de golpe crítico al primer impacto: velocidad, palanca, broca equipada (menos desgaste = mejor),
	 *  mejora "Potencia" y turbo; una broca gastada pierde puntería. */
	private critChance(speed: number) {
		const bitQ = 1 / upg.bitWear() - 1;                  // Acero 0 … Magma ~1,2
		let c = CRIT_BASE + CRIT_PER_SPEED * Math.min(speed, CRIT_SPEED_CAP) + CRIT_THROTTLE * this.throttle
			+ CRIT_BIT * bitQ + CRIT_POWER_UPG * (upg.power() - 1);
		if (this.boostMs > 0) c *= 1.3;
		c *= 0.4 + 0.6 * this.bitHp;
		return Phaser.Math.Clamp(c, 0, CRIT_MAX);
	}

	/** Crítico estilo ARPG: el daño como número grande amarillo que salta en arco desde la roca y se desvanece,
	 *  con un destello corto en la roca y un golpe seco. Sin cartel ni cámara lenta. */
	private critFx(r: Rock, dmg: number) {
		const x0 = r.x + Phaser.Math.Between(-20, 20), y0 = TIP_Y - 10;
		sfx.play("weakHit");
		if (r.img.active) {
			r.img.setTint(0xffe9a0);
			this.time.delayedCall(70, () => { if (r.img.active) { r.img.clearTint(); if (r.green) r.img.setTint(0x7dff8a); } });
		}
		this.sparkFx.explode(16, W / 2, TIP_Y);
		const dir = Math.random() < 0.5 ? -1 : 1;                // sale hacia un lado para no tapar a la roca
		const t = this.add.text(x0, y0, `${Math.max(1, Math.round(dmg * CRIT_NUM_SCALE))}`, {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(58), color: "#ffffff", stroke: "#6b1d00", strokeThickness: 10,
			shadow: { offsetX: 0, offsetY: 5, color: "#000000", blur: 0, fill: true, stroke: true }
		}).setOrigin(0.5).setDepth(66).setScale(0.3);
		t.setTint(0xfff6b0, 0xfff6b0, 0xffb020, 0xffb020);       // degradado amarillo → naranja
		this.tweens.add({ targets: t, scale: 1.25, duration: 110, ease: "Quad.easeOut", yoyo: false,
			onComplete: () => this.tweens.add({ targets: t, scale: 1, duration: 120, ease: "Quad.easeIn" }) });
		this.tweens.add({ targets: t, x: x0 + dir * Phaser.Math.Between(110, 160), duration: 900, ease: "Linear" });
		this.tweens.add({ targets: t, y: y0 - 150, duration: 380, ease: "Quad.easeOut",
			onComplete: () => this.tweens.add({ targets: t, y: y0 - 60, duration: 520, ease: "Quad.easeIn" }) });
		this.tweens.add({ targets: t, alpha: 0, delay: 700, duration: 300, onComplete: () => t.destroy() });
	}

	// =====================================================================
	// CADENA DE FUSIONES: fusiones seguidas dentro de la ventana suben ×2, ×3…; premio: reparar el equipo
	// =====================================================================

	/** Fusión propia (arrastre o toque) en el casillero `slot`. */
	private chainMerge(slot: number) {
		if (this.introDemo || this.towing || this.exiting) return;
		if (this.chainN > 0 && this.chainLeft > 0) this.chainN++;
		else { this.chainN = 1; this.chainFullDone = false; }
		this.chainLeft = CHAIN_WINDOW_MS;
		this.chainSlot = slot;
		if (this.chainN < 2) return;
		this.chainShow();
		const full = this.chainN >= CHAIN_FULL && !this.chainFullDone;
		if (full) { this.chainFullDone = true; this.chainFullRepair(slot); }
		else this.chainLinkRepair(slot);
		if (this.chainN === CHAIN_FULL) poki.measure("chain", `x${CHAIN_FULL}`, "reached");
		if (this.chainN === SLOT_CHAIN) this.time.delayedCall(500, () => this.openGemSlot());
	}

	/** El ×N grande sobre la última fusión, con un anillo que se vacía con el tiempo que queda. */
	private chainShow() {
		const r = this.slotRect(this.chainSlot);
		const col = CHAIN_COLORS[Math.min(this.chainN - 2, CHAIN_COLORS.length - 1)];
		if (!this.chainText || !this.chainText.active) {
			this.chainText = this.add.text(0, 0, "", {
				fontFamily: LV_FONT, fontSize: "54px", color: "#ffffff", stroke: "#3a1400", strokeThickness: 10,
				shadow: { offsetX: 0, offsetY: 5, color: "#000000", blur: 0, fill: true, stroke: true }
			}).setOrigin(0.5).setDepth(66);
			this.chainRing = this.add.graphics().setDepth(65.9);
		}
		const t = this.chainText;
		this.tweens.killTweensOf(t);
		const size = Math.min(1.6, 1 + 0.12 * (this.chainN - 2));
		t.setText(`x${this.chainN}`).setPosition(r.cx, r.cy - 64).setAlpha(1).setScale(0.3 * size).setAngle(Phaser.Math.Between(-8, 8));
		t.setTint(0xffffff, 0xffffff, col, col);
		this.tweens.add({ targets: t, scale: 1.3 * size, duration: 110, ease: "Quad.easeOut",
			onComplete: () => this.tweens.add({ targets: t, scale: size, duration: 140, ease: "Quad.easeIn" }) });
		this.starFx.setParticleTint(col); this.starFx.explode(6 + 2 * this.chainN, r.cx, r.cy - 40);
		sfx.play("chain", this.chainN);   // nota que sube en armonía por eslabón; ×5 con remate
	}

	/** Cada frame: el reloj de la cadena (se detiene mientras arrastra) y el anillo alrededor del ×N. */
	private updateChain(delta: number) {
		if (this.chainN <= 0) return;
		if (!this.drag && !this.hiddenSlots.size) this.chainLeft -= delta;   // arrastrando o con una gema saltando: espera
		const g = this.chainRing, t = this.chainText;
		if (this.chainLeft <= 0) {
			this.chainN = 0; this.chainLeft = 0;
			g?.clear();
			if (t?.active) this.tweens.add({ targets: t, alpha: 0, y: t.y - 30, scale: t.scaleX * 0.7, duration: 260 });
			return;
		}
		if (!g || !t?.active || this.chainN < 2) return;
		const k = this.chainLeft / CHAIN_WINDOW_MS;
		const col = CHAIN_COLORS[Math.min(this.chainN - 2, CHAIN_COLORS.length - 1)];
		g.clear();
		g.lineStyle(7, 0x000000, 0.45).beginPath().arc(t.x, t.y, 46, 0, Math.PI * 2).strokePath();
		g.lineStyle(5, k < 0.35 ? 0xff5040 : col, 1).beginPath()
			.arc(t.x, t.y, 46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k).strokePath();
	}

	// =====================================================================
	// TRAGAMONEDAS DE GEMAS: sale con la cadena ×SLOT_CHAIN y transforma el tablero
	// =====================================================================

	/** Casilleros del tablero con una gema que la máquina puede tocar (sin el Diamante final). */
	private slotGems() {
		const out: number[] = [];
		for (let i = 0; i < SLOTS; i++) {
			const t = this.tokens[i];
			if (t && t.color < FINAL_GEM && this.slotOpen[i] && !this.slotBlocked(i) && this.landed(i) && !this.hiddenSlots.has(i) && this.drag?.from !== i) out.push(i);
		}
		return out;
	}

	/** Gemas que pueden salir de premio: las del tablero (y una más arriba si todas son iguales). */
	private slotPrizes() {
		const set = new Set(this.slotGems().map(i => this.tokens[i]!.color));
		if (set.size === 1) { const c = [...set][0]; if (c + 1 < FINAL_GEM) set.add(c + 1); }
		return [...set].sort((a, b) => a - b);
	}

	private openGemSlot() {
		if (this.gemSlot || this.towing || this.exiting || this.introDemo || this.mergeGate) return;
		const prizes = this.slotPrizes();
		if (!prizes.length) return;
		// lo que gira: las gemas del tablero, y si son pocas, otras más bajas ya conocidas para que se vea variado
		const show = new Set(prizes);
		for (let k = 0; k < 20 && show.size < 4; k++) {
			const c = Phaser.Math.Between(0, Math.max(...prizes));
			if (this.unlocked[c] || c <= 2) show.add(c);
		}
		this.slotShow = [...show];
		this.slotBusy = true;
		this.slotAdUsed = false;
		const y = UI_Y - 120 - SLOT_H / 2 - 100;
		const m = new GemSlot(this, W / 2 - 10, y, 70, gemKey);
		m.popIn();
		this.gemSlot = m;
		sfx.play("discover");
		poki.measure("slot", "machine", "visible");
		this.spinGemSlot(false);
	}

	/** Elige el resultado y hace girar la máquina. `ad`: giro pagado con anuncio (siempre gana algo). */
	private spinGemSlot(ad: boolean) {
		const m = this.gemSlot;
		if (!m) return;
		const prizes = this.slotPrizes();
		if (!prizes.length) { this.closeGemSlot(); return; }
		const res = this.rollGemSlot(prizes, ad);
		m.spin(this.slotShow, res, () => this.resolveGemSlot(res));
	}

	/** Tres gemas para los rodillos. */
	private rollGemSlot(prizes: number[], ad: boolean): number[] {
		const gems = this.slotGems();
		// premio: más probable el que más gemas hace subir (y el que más hay)
		const weight = (c: number) => {
			const lifts = gems.filter(i => this.tokens[i]!.color < c).length;
			const have = gems.filter(i => this.tokens[i]!.color === c).length;
			return lifts > 0 ? 1 + have + lifts * 0.5 : 0.15;
		};
		const total = prizes.reduce((a, c) => a + weight(c), 0);
		let r = Math.random() * total, prize = prizes[prizes.length - 1];
		for (const c of prizes) { r -= weight(c); if (r <= 0) { prize = c; break; } }
		const q = Math.random();
		const kind = ad ? (q < 0.45 ? 3 : 2) : q < SLOT_P3 ? 3 : q < SLOT_P3 + SLOT_P2 ? 2 : 0;
		const others = this.slotShow.filter(c => c !== prize);
		if (kind === 3 || !others.length) return [prize, prize, prize];
		if (kind === 2) {
			const res = [prize, prize, prize];
			res[Phaser.Math.Between(0, 2)] = Phaser.Utils.Array.GetRandom(others);
			return res;
		}
		// nada: tres distintas (si no alcanzan, la del medio distinta y las de los costados también)
		const pick = Phaser.Utils.Array.Shuffle([...this.slotShow]);
		if (pick.length >= 3) return pick.slice(0, 3);
		return [pick[0], pick[1] ?? pick[0], pick[0] === pick[1] ? pick[0] : pick[1]];
	}

	private resolveGemSlot(res: number[]) {
		const m = this.gemSlot;
		if (!m) return;
		const [a, b, c] = res;
		const three = a === b && b === c;
		const two = !three && (a === b || b === c || a === c);
		if (three || two) {
			const prize = three ? a : (a === b || a === c) ? a : b;
			const wins = [0, 1, 2].filter(k => res[k] === prize);
			m.celebrate(three ? "jackpot" : "win", wins, lvColor(prize));
			sfx.play(three ? "slotJackpot" : "slotWin");
			if (three) { this.confettiFx.explode(70, m.box.x, m.box.y - 60); this.shakeCam(220, 0.004); }
			poki.measure("slot", three ? "x3" : "x2", "win");
			this.time.delayedCall(750, () => this.slotTransform(prize, three ? 1 : SLOT_HALF, wins));
			return;
		}
		m.celebrate("miss", [], 0);
		sfx.play("slotMiss");
		poki.measure("slot", "miss", "lose");
		this.time.delayedCall(250, () => this.slotConsolation());
		if (!this.slotAdUsed) {
			this.time.delayedCall(500, () => this.gemSlot?.showAdButton(SLOT_AD_MS, () => this.slotAdSpin(), () => this.closeGemSlot()));
		} else this.time.delayedCall(1500, () => this.closeGemSlot());
	}

	/** Las gemas del premio vuelan de las ventanas ganadoras al tablero y suben de nivel las más bajas. Nunca baja ninguna. */
	private slotTransform(prize: number, part: number, wins: number[]) {
		const m = this.gemSlot;
		if (!m) return;
		let targets = this.slotGems().filter(i => this.tokens[i]!.color < prize);
		if (part < 1) targets = Phaser.Utils.Array.Shuffle(targets).slice(0, Math.max(1, Math.ceil(targets.length * part)));
		targets.sort((p, q) => p - q);
		const DUR = 420, GAP = 70;
		targets.forEach((i, n) => {
			const from = m.winPos(wins[n % wins.length]);
			const r = this.slotRect(i);
			const g = this.add.image(from.x, from.y, gemKey(prize)).setDepth(81).setScale(GS * 0.9);
			const trail = this.add.particles(0, 0, "star", {
				follow: g, lifespan: 260, speed: 20, scale: { start: 0.8, end: 0 }, tint: lvColor(prize), blendMode: Phaser.BlendModes.ADD, frequency: 16
			}).setDepth(80);
			this.tweens.add({
				targets: g, x: r.cx, y: r.cy, scale: GS * 1.15, duration: DUR, delay: n * GAP, ease: "Cubic.easeIn",
				onStart: () => sfx.play("pickup"),
				onComplete: () => {
					g.destroy(); trail.stop(); this.time.delayedCall(300, () => trail.destroy());
					const t = this.tokens[i];
					if (t && t.color < prize && t.color < FINAL_GEM) this.tokens[i] = { color: prize, charge: t.charge };
					const flash = this.add.rectangle(r.cx, r.cy, r.w, r.h, 0xffffff, 0.8).setDepth(40).setBlendMode(Phaser.BlendModes.ADD);
					this.tweens.add({ targets: flash, alpha: 0, duration: 260, onComplete: () => flash.destroy() });
					this.starFx.setParticleTint(lvColor(prize)); this.starFx.explode(8, r.cx, r.cy);
					sfx.play("gem");
					this.updateSlots();
				},
			});
		});
		const end = targets.length ? (targets.length - 1) * GAP + DUR + 250 : 300;
		this.time.delayedCall(Math.max(500, end - 300), () => this.closeGemSlot(false));
		this.time.delayedCall(end, () => this.slotCascade());
	}

	/** Cascada: las gemas iguales se unen solas, de a una, empezando por las más bajas, hasta que no queden pares. */
	private slotCascade(retry = 3) {
		if (!this.scene.isActive()) return;
		const gems = this.slotGems();
		let pair: [number, number] | null = null;
		const byColor = new Map<number, number[]>();
		for (const i of gems) { const c = this.tokens[i]!.color; if (c + 1 >= FINAL_GEM + 1) continue; byColor.set(c, [...(byColor.get(c) ?? []), i]); }
		for (const c of [...byColor.keys()].sort((p, q) => p - q)) {
			const list = byColor.get(c)!;
			if (list.length >= 2) { pair = [list[1], list[0]]; break; }
		}
		if (!pair) {
			// el núcleo puede devolver al tablero una gema que hace par con otra: se mira un rato más (≈1,5 s)
			if (retry > 0) { this.time.delayedCall(500, () => this.slotCascade(retry - 1)); return; }
			this.slotBusy = false; this.updateSlots(); return;
		}
		const [from, to] = pair;
		const rf = this.slotRect(from), rt = this.slotRect(to);
		const img = this.add.image(rf.cx, rf.cy, gemKey(this.tokens[from]!.color)).setScale(GS).setDepth(80);
		this.hiddenSlots.add(from);
		this.updateSlots();
		const lift = 40 + Math.min(60, Math.abs(rt.cx - rf.cx) * 0.25);
		const hop = { t: 0 };
		this.tweens.add({
			targets: hop, t: 1, duration: 220, ease: "Sine.easeInOut",
			onUpdate: () => {
				img.setPosition(rf.cx + (rt.cx - rf.cx) * hop.t, rf.cy + (rt.cy - rf.cy) * hop.t - Math.sin(hop.t * Math.PI) * lift);
				img.setScale(GS * (1.15 + 0.15 * Math.sin(hop.t * Math.PI)));
			},
			onComplete: () => {
				img.destroy();
				this.hiddenSlots.delete(from);
				if (this.canMergeInto(from, to)) this.drop(from, to);
				this.mergedNow = false;
				this.updateSlots();
				this.time.delayedCall(SLOT_CASCADE_MS - 220 + 80, () => this.slotCascade());
			},
		});
	}

	/** Nada: monedas de consuelo que caen de la bandeja al contador. */
	private slotConsolation() {
		const m = this.gemSlot;
		if (!m) return;
		const n = Math.max(5, Math.round(adReward(this.world) * SLOT_CONSOLATION));
		const pieces = coinPieces(n);
		const x0 = m.box.x, y0 = m.box.y + SLOT_H / 2 - 36;
		sfx.play("coin");
		pieces.forEach((v, k) => {
			const coin = this.add.image(x0, y0, pileKey(v)).setDepth(72).setScale(coinScale(v));
			const midX = x0 + Phaser.Math.Between(-90, 90), midY = y0 + Phaser.Math.Between(20, 70);
			this.tweens.add({ targets: coin, x: midX, y: midY, duration: 260, delay: k * 50, ease: "Quad.easeOut",
				onComplete: () => this.tweens.add({ targets: coin, x: this.coinIcon.x, y: this.coinIcon.y, scale: 0.6, duration: 480, delay: 120, ease: "Cubic.easeIn",
					onComplete: () => { coin.destroy(); this.coins += v; this.bumpCoins(v); } }) });
		});
	}

	/** "Girar otra vez": anuncio con recompensa; si lo ve entero, la máquina gira de nuevo y siempre gana algo. */
	private async slotAdSpin() {
		if (!this.gemSlot) return;
		this.slotAdUsed = true;
		poki.measure("slot", "respin", "interact");
		sfx.play("click");
		this.input.enabled = false;
		poki.gameplayStop();
		this.scene.pause();
		const ok = poki.mode === "poki" ? await poki.rewarded() : await this.fakeAdOverlay();
		this.scene.resume();
		this.input.enabled = true;
		poki.gameplayStart();
		if (!this.gemSlot) return;
		if (!ok) { this.closeGemSlot(); return; }
		poki.measure("slot", "respin", "complete");
		this.spinGemSlot(true);
	}

	/** Fuera de Poki no hay anuncios: velo de prueba de 3 s (HTML, porque la escena queda en pausa). */
	private fakeAdOverlay(): Promise<boolean> {
		return new Promise(done => {
			sfx.pauseForAd(true);
			const d = document.createElement("div");
			d.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.88);color:#fff;font:bold 28px sans-serif;display:flex;align-items:center;justify-content:center;z-index:9999;text-align:center";
			d.textContent = "ANUNCIO DE PRUEBA (3)";
			document.body.appendChild(d);
			let k = 3;
			const id = setInterval(() => {
				k--; d.textContent = `ANUNCIO DE PRUEBA (${k})`;
				if (k <= 0) { clearInterval(id); d.remove(); sfx.pauseForAd(false); done(true); }
			}, 1000);
		});
	}

	/** Se va la máquina. `free`: el tablero vuelve a manos del jugador (si no, lo libera la cascada). */
	private closeGemSlot(free = true) {
		const m = this.gemSlot;
		this.gemSlot = null;
		m?.close();
		if (free) { this.slotBusy = false; this.updateSlots(); }
	}

	/** Eslabón ×2, ×3…: una chispa de la fusión va al panel y repara un poco casco y broca. */
	private chainLinkRepair(slot: number) {
		const r = this.slotRect(slot);
		const heal = CHAIN_LINK_HEAL;
		const targets: [number, number, string][] = [];
		if (this.hullHp < 1) targets.push([HULL_BAR.x + HULL_BAR.w / 2, HULL_BAR.y - 30, "wrenchIcon"]);
		if (this.bitHp < 1) targets.push([BIT_BAR.x + BIT_BAR.w / 2, BIT_BAR.y - 30, "bitIcon"]);
		this.hullHp = Math.min(1, this.hullHp + heal); save.setHull(this.hullHp);
		this.bitHp = Math.min(1, this.bitHp + heal);
		for (const [tx, ty, key] of targets) {
			const ic = this.add.image(r.cx, r.cy, key).setDepth(48).setScale(0.5);
			this.tweens.add({ targets: ic, x: tx, y: ty, angle: 360, scale: 0.75, duration: 420, ease: "Cubic.easeIn",
				onComplete: () => { ic.destroy(); this.starFx.setParticleTint(0x9dff6b); this.starFx.explode(8, tx, ty); } });
		}
	}

	/** ×5: todo el equipo queda como nuevo (casco, broca y calor) con un destello grande. */
	private chainFullRepair(slot: number) {
		const r = this.slotRect(slot);
		this.hullHp = 1; save.setHull(1);
		this.bitHp = 1;
		this.heat = 0; this.overheatMs = 0;
		sfx.play("finalFusion");
		this.cameras.main.flash(160, 190, 255, 200);
		this.confettiFx.explode(40, W / 2, TIP_Y - 120);
		const ring = this.add.circle(r.cx, r.cy, 30).setStrokeStyle(8, 0x9dff6b, 1).setDepth(66);
		this.tweens.add({ targets: ring, scale: 5, alpha: 0, duration: 520, onComplete: () => ring.destroy() });
		const bars: [number, number, string][] = [
			[HULL_BAR.x + HULL_BAR.w / 2, HULL_BAR.y - 30, "wrenchIcon"], [BIT_BAR.x + BIT_BAR.w / 2, BIT_BAR.y - 30, "bitIcon"]];
		bars.forEach(([tx, ty, key], i) => {
			const ic = this.add.image(r.cx, r.cy, key).setDepth(48).setScale(0.4);
			this.tweens.add({ targets: ic, y: r.cy - 80, scale: 1.5, angle: 200, duration: 280, delay: 60 * i, ease: "Back.easeOut",
				onComplete: () => this.tweens.add({ targets: ic, x: tx, y: ty, scale: 0.9, angle: 720, duration: 480, ease: "Cubic.easeIn",
					onComplete: () => {
						ic.destroy();
						this.starFx.setParticleTint(0x9dff6b); this.starFx.explode(18, tx, ty);
						this.iconPop(tx, ty - 40, "▲", "#9dff6b", 34);
					} }) });
		});
		// el taladro brilla verde: equipo nuevo
		const tx = this.drill.x, ty = TIP_Y - VEH_H * DP * 0.45;
		const glow = this.add.ellipse(tx, ty, VEH_W * DP * 1.1, VEH_H * DP * 0.9, 0x9dff6b, 0.5).setDepth(11).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: glow, scale: 1.4, alpha: 0, duration: 700, onComplete: () => glow.destroy() });
		this.kickCabin(30);
	}

	/** Roca reventada de un solo golpe: destello, chispas a lo grande y texto. */
	/** Roca piñata del arranque: late en dorado para que se vea que trae premio. */
	private introGlint(img: Phaser.GameObjects.Image) {
		const k = { v: 0 };
		this.tweens.add({ targets: k, v: 1, duration: 520, yoyo: true, repeat: -1, ease: "Sine.easeInOut",
			onUpdate: () => { if (img.active) img.setTint(Phaser.Display.Color.GetColor(255, 255 - 40 * k.v, 255 - 150 * k.v)); } });
	}

	private oneShotFx(r: Rock, speed: number) {
		const cy = r.img.y + r.img.displayHeight / 2;
		this.shakeCam(180, 0.008);
		this.cameras.main.flash(90, 255, 240, 200);
		sfx.play("rockSmash");
		this.sparkFx.explode(30, W / 2, TIP_Y);
		this.bitsOf(r).explode(14, r.x, cy);
		this.tweens.timeScale = 0.4;                         // golpe seco: un instante a cámara lenta
		this.time.delayedCall(90, () => { this.tweens.timeScale = 1; });
		if (speed > 14) this.sparkFx.explode(20, r.x, cy);
	}

	/** Sin barra de vida (Pat: tapaba a los enemigos). Solo avisos con iconos: sobrecalentado o jefe rojo con demasiada potencia. */
	private drawRockBar(r: Rock, y: number) {
		r.bar.clear();
		r.dpsText.setVisible(false);
		if (r.final) { this.drawFinalBar(r, y); return; }
		if (r.hp <= 0 || y > ROCK_BAR_MAX_Y) return;
		const grindingThis = this.grinding && this.blockingRock() === r;
		const hot = this.overheatMs > 0 && grindingThis, redHot = false;
		if (hot || redHot) { r.dpsText.setPosition(r.x, Math.min(y + 6, ROCK_BAR_MAX_Y)).setVisible(true); this.setRockWarn(r, hot); }
	}

	/** Barra de vida del guardián final, arriba de la pantalla (a Pat le gusta esta): siempre visible mientras está en pantalla;
	 *  con el mega láser listo, el marco late en su color porque es su punto débil. */
	private drawFinalBar(r: Rock, y: number) {
		if (r.hp <= 0 || y > UI_Y - 40) return;
		const g = r.bar, w = 460, bh = 14, bx = r.x - w / 2, by = 150;
		g.fillStyle(0x000000, 0.7); g.fillRoundedRect(bx - 3, by - 3, w + 6, bh + 6, 5);
		const f = Math.max(0, r.hp / r.maxHp);
		g.fillStyle(f > 0.5 ? 0xe0c040 : 0xd9534f, 1); g.fillRoundedRect(bx, by, Math.max(4, w * f), bh, 3);
		const ready = this.laserOn && this.laserCharge >= 1 && !this.laserDive;
		const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 140);
		g.lineStyle(ready ? 3 + 2 * pulse : 2, ready ? LASER_COLOR : 0xff4a3a, ready ? 0.6 + 0.4 * pulse : 0.9);
		g.strokeRoundedRect(bx - 3, by - 3, w + 6, bh + 6, 5);
		const grindingThis = this.grinding && this.blockingRock() === r;
		if (this.overheatMs > 0 && grindingThis) { r.dpsText.setPosition(r.x, by + bh + 6).setVisible(true); this.setRockWarn(r, true); }
	}

	/** Nombre estable de un jefe para Poki: "w1-boss1", "w1-boss2"… o "w1-guardian". */
	private bossId(r: Rock) {
		return r.final ? `w${this.world}-guardian` : `w${this.world}-boss${Math.max(1, this.bossIndex(r.row) + 1)}`;
	}

	/** Trozos que suelta una roca: los del color de su mundo; los jefes, los grises de siempre. */
	private bitsOf(r: Rock) { return r.red ? this.chunkFx : this.rockBitFx; }

	private breakRock(r: Rock) {
		const cx = r.x, cy = Math.min(r.img.y + r.img.displayHeight / 2, UI_Y - 80);
		if (!r.final && this.bossFx.tagOf(r.img) === "urchin") this.time.delayedCall(60, () => this.splitUrchin(r, cx, cy));
		this.bossFx.shatter(r.img, UI_Y);
		const bottomPx = r.row * T + r.img.displayHeight;     // fondo de la roca (en px de mundo)
		r.img.setVisible(false); r.crack.setVisible(false); r.bar.clear();
		r.img.destroy(); r.crack.destroy(); r.bar.destroy(); r.dpsText.destroy(); r.plateImgs?.forEach(p => p.destroy());
		this.rocks = this.rocks.filter(x => x !== r);
		sfx.play(r.final ? "finalBreak" : r.red ? "bigBreak" : "rockBreak");
		if (r.red) poki.measure("boss", this.bossId(r), "complete");
		const giftGem = r.red && !r.final && (!tut.done("bossGem") || Math.random() < BOSS_GEM_CHANCE);
		if (giftGem) this.bossGiftGem(r.x, Math.min(r.img.y + r.img.displayHeight / 2, UI_Y - 80));
		if (r.red && !r.final && this.world === BOSS_LOCK_WORLD && this.bossIndex(r.row) >= BOSS_LOCK_FROM) this.bossBreaksLock(cx, cy, giftGem ? BOSS_LOCK_WAIT_GEM : BOSS_LOCK_WAIT);
		// estallido
		this.bitsOf(r).explode(26, cx, cy);
		this.sparkFx.explode(12, cx, cy);
		this.emitters[bandIndexForRow(r.row)].explode(18, cx, cy);
		const flashC = this.add.circle(cx, cy, 50, 0xffffff, 0.9).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: flashC, scale: 2.2, alpha: 0, duration: 220, onComplete: () => flashC.destroy() });
		this.shakeCam(220, 0.008);
		// boost
		this.boostMs = Math.min(this.boostMs + ROCK_BOOST_MS, 8000);
		if (r.final) { this.chunkFx.explode(40, cx, cy - 60); this.shakeCam(600, 0.014); this.coolAllLava(); }
		// a veces, con el casco dañado: gema de reparación
		if (!r.final && this.hullHp < 0.98 && !this.towing && Math.random() < (r.red ? REPAIR_GEM_BOSS : REPAIR_GEM_CHANCE)) this.dropRepairGem(cx, cy);
		// con la broca dañada: gema de reparación de broca (rota y sin ninguna esperando en el tablero, sale seguro)
		else if (!r.final && this.bitHp < 0.98 && !this.towing) {
			const waiting = this.boardRepairs.some(x => x?.bit);
			const p = this.bitHp <= 0 ? (waiting ? 0 : 1) : this.bitHp < 0.35 ? BIT_GEM_LOW : r.red ? BIT_GEM_BOSS : BIT_GEM_CHANCE;
			if (Math.random() < p) this.dropRepairGem(cx, cy, true);
		}
		// monedas: salen volando y van al contador del HUD
		const n = r.introCoins ?? Math.max(1, Math.round((3 + Math.floor(r.maxHp / (r.tough ?? 1) / (r.red ? RED_HP_MUL : 1) / 2)) * (r.red ? RED_COIN_MUL : 1) * coinMul(this.world)));
		// guardián: lluvia caótica (finalCoinBurst); el resto, en montones si son muchas
		const pieces = r.final ? [] : coinPieces(n);
		if (r.final) this.finalCoinBurst(cx, cy, n);
		pieces.forEach((v, k) => {
			const coin = this.add.image(cx, cy, pileKey(v)).setDepth(46).setScale(1.2 * coinScale(v));
			const ang = Phaser.Math.FloatBetween(-Math.PI, 0), dist = Phaser.Math.Between(50, 130);
			this.tweens.add({
				targets: coin, x: cx + Math.cos(ang) * dist, y: cy + Math.sin(ang) * dist, duration: 260, ease: "Cubic.easeOut",
				onComplete: () => this.tweens.add({
					targets: coin, x: this.coinIcon.x, y: this.coinIcon.y, scale: 0.6, duration: 420, delay: k * 45, ease: "Cubic.easeIn",
					onComplete: () => { coin.destroy(); if (!r.final) this.coins += v; this.bumpCoins(v); }
				})
			});
			this.tweens.add({ targets: coin, angle: 360, duration: 600, repeat: 1 });
		});
		const label = this.add.text(cx, cy - 20, `+${fmtPrice(n)}`, {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(30), color: "#f2c94c", stroke: "#3a2a05", strokeThickness: 6
		}).setOrigin(0.5).setDepth(47);
		this.tweens.add({ targets: label, y: cy - 90, alpha: 0, duration: 900, ease: "Cubic.easeOut", onComplete: () => label.destroy() });
		if (r.final) {
			this.coins += n;     // ya cuentan: la escena se reinicia antes de que lleguen todas las monedas
			this.worldExit(bottomPx);
		}
	}

	/**
	 * Lluvia de monedas del guardián final: salen disparadas en todas direcciones, rebotan contra el piso
	 * y las paredes girando como monedas de verdad, y algunas "vienen hacia la cámara" (crecen mucho y
	 * pasan por encima del HUD) antes de alejarse. Después vuelan al contador como las demás.
	 * Solo es efecto: las monedas ya se sumaron en breakRock.
	 */
	private finalCoinBurst(cx: number, cy: number, n: number) {
		const rnd = Phaser.Math.FloatBetween;
		// mismos montones que coinPieces, pero con hasta FINAL_COINS_SHOWN piezas
		const unit = PILE_STEPS.find(s => n / s <= FINAL_COINS_SHOWN) ?? Math.ceil(n / FINAL_COINS_SHOWN);
		const pieces: number[] = [];
		for (let left = n; left > 0; left -= unit) pieces.push(Math.min(unit, left));
		const floor = UI_Y - 24, left = 24, right = W - 24;
		for (let k = 0; k < pieces.length; k++) {
			const v = pieces[k], big = coinScale(v);
			const coin = this.add.image(cx + rnd(-70, 70), cy + rnd(-50, 30), pileKey(v)).setDepth(46).setScale(1.2 * big);
			const toCam = Math.random() < FINAL_COINS_TO_CAM;
			const peak = toCam ? rnd(2.5, 5.5) : rnd(-0.25, 0.6);    // cuánto crece (se acerca) en el punto más cercano
			let vx = rnd(-560, 560), vy = rnd(-1250, -300);
			let phase = rnd(0, Math.PI * 2);
			const spin = rnd(9, 24) * (Math.random() < 0.5 ? -1 : 1);
			const tilt = rnd(-25, 25);
			const life = rnd(850, 1500) + (toCam ? 250 : 0);
			this.tweens.addCounter({
				from: 0, to: 1, duration: life, delay: k * 6,
				onUpdate: tw => {
					const dt = Math.min(0.05, this.game.loop.delta / 1000), t = tw.getValue() ?? 0;
					const z = Math.max(0.6, 1 + peak * Math.sin(Math.PI * t));
					vy += 2300 * dt;
					coin.x += vx * dt * (0.5 + 0.5 * z);   // de cerca se mueven más rápido en pantalla (paralaje)
					coin.y += vy * dt * (0.5 + 0.5 * z);
					if (coin.y > floor && vy > 0) { coin.y = floor; vy *= -0.55; vx *= 0.75; }
					if (coin.x < left && vx < 0) { coin.x = left; vx *= -0.7; }
					if (coin.x > right && vx > 0) { coin.x = right; vx *= -0.7; }
					phase += spin * dt;
					const sc = 1.2 * big * z;
					coin.setScale(sc * Math.max(0.12, Math.abs(Math.cos(phase))), sc).setAngle(tilt * Math.sin(phase * 0.5));
					coin.setDepth(z > 1.8 ? 90 : 46).setAlpha(z > 3 ? 0.9 : 1);
				},
				onComplete: () => {
					coin.setDepth(46).setAlpha(1).setAngle(0);
					this.tweens.add({
						targets: coin, x: this.coinIcon.x, y: this.coinIcon.y, scaleX: 0.6, scaleY: 0.6,
						duration: 420, delay: (k % 12) * 30, ease: "Cubic.easeIn",
						onComplete: () => { coin.destroy(); this.bumpCoins(v); }
					});
				}
			});
		}
	}

	// =====================================================================
	// Paso al mundo siguiente
	// =====================================================================

	/**
	 * El taladro atraviesa los restos del guardián y sigue solo por un túnel misterioso
	 * (MYSTERY_M m sin gemas ni enemigos): se va oscureciendo, flotan motas violetas y
	 * algo late bajo tierra. Al final frena, retumba y se abre el abismo.
	 */
	private worldExit(bottomPx: number) {
		if (this.exiting) return;
		this.exiting = true;
		poki.measure("world", this.world, "complete");
		this.drones.killAll(0xffffff);
		this.cannons.flee();
		this.heat = 0; this.overheatMs = 0;
		this.bagFinalGems();
		progress.flush();   // guardián roto: si se cierra ahora, se retoma en el taller
		this.cameras.main.flash(300, 255, 255, 255);
		// motas violetas que suben lentamente por el túnel
		this.mysteryFx = this.add.particles(0, 0, "px", {
			x: { min: SHAFT_L * T, max: (SHAFT_R + 1) * T }, y: { min: 200, max: UI_Y - 40 },
			speedY: { min: -60, max: -20 }, speedX: { min: -12, max: 12 }, lifespan: 2600,
			alpha: { start: 0.9, end: 0 }, scale: { min: 0.5, max: 1.1 },
			tint: [0xb48cff, 0x7f6bff, 0xe0c8ff], blendMode: Phaser.BlendModes.ADD, frequency: 70, emitting: false
		}).setDepth(9.5);
		// latido violeta desde abajo
		const glow = this.add.image(W / 2, UI_Y + 40, "softGlow").setTint(0x7a4ad0).setBlendMode(Phaser.BlendModes.ADD)
			.setDepth(9.4).setScale(10, 4).setAlpha(0);
		const p = { d: this.depthPx, k: 0 };
		const target = bottomPx + T * (4 + MYSTERY_M);
		this.time.delayedCall(900, () => this.mysteryFx?.start());
		this.tweens.add({
			targets: p, d: target, k: 1, delay: 500, duration: MYSTERY_MS, ease: "Sine.easeInOut",
			onUpdate: () => {
				this.depthPx = p.d; this.digRows();
				this.mystery = Math.min(1, p.k * 2.2);
				glow.setAlpha(Math.min(0.55, p.k * 0.8) * (0.7 + 0.3 * Math.sin(this.time.now / 260)));
			},
			onComplete: () => {
				// retumba y se abre el abismo
				this.shakeCam(800, 0.005);
				this.tweens.add({ targets: glow, alpha: 0.9, scaleY: 6, duration: 700 });
				this.time.delayedCall(800, () => { this.mysteryFx?.stop(); this.fallToNextWorld(); });
			}
		});
	}

	/** Mundo superado: las gemas finales que quedaron en el tablero suben al taladro; en el taller se cuentan y van a la vitrina. */
	private bagFinalGems() {
		let k = 0;
		for (let i = 0; i < SLOTS; i++) {
			if (this.tokens[i]?.color !== FINAL_GEM || this.drag?.from === i) continue;   // la que se está arrastrando se cuenta igual (nextWorldCarry)
			this.tokens[i] = null;
			this.finalsBagged++;
			const r = this.slotRect(i);
			const gem = this.add.image(r.cx, r.cy, gemKey(FINAL_GEM)).setScale(GS).setDepth(80);
			const wait = 500 + k++ * 130;
			this.tweens.add({ targets: gem, y: r.cy - 26, scale: GS * 1.25, duration: 220, delay: wait, ease: "Back.easeOut" });
			this.tweens.add({
				targets: gem, x: W / 2, y: TIP_Y - 230, scale: GS * 0.4, duration: 460, delay: wait + 260, ease: "Cubic.easeIn",
				onComplete: () => {
					gem.destroy(); sfx.play("pickup"); this.kickCabin(30);
					this.starFx.setParticleTint(finalGemColor(this.world)); this.starFx.explode(10, W / 2, TIP_Y - 230);
				}
			});
		}
		if (k) { this.giftSlot = -1; this.updateSlots(); }
	}

	/** Se abre un abismo bajo la broca y el taladro cae al mundo siguiente. */
	private fallToNextWorld() {
		const hole = this.add.graphics().setDepth(4).setPosition(W / 2, TIP_Y - 30);
		const hw = (SHAFT_R - SHAFT_L + 1) * T / 2, depth = H - TIP_Y + 60;
		hole.fillStyle(0x05030a, 1);
		hole.beginPath(); hole.moveTo(-hw, 0);
		for (let k = 0; k <= 8; k++) hole.lineTo(-hw + (2 * hw * k) / 8, (k % 2) * 14);
		hole.lineTo(W / 2 + 40, depth); hole.lineTo(-W / 2 - 40, depth); hole.closePath(); hole.fillPath();
		hole.fillStyle(0x4a2a7a, 0.6); hole.fillEllipse(0, depth * 0.55, hw * 2.2, depth * 0.5);
		hole.setScale(0.05, 1);
		this.tweens.add({ targets: hole, scaleX: 1, duration: 260, ease: "Back.easeOut" });
		sfx.play("fall");
		this.chunkFx.explode(24, W / 2, TIP_Y);
		this.emitters[bandIndexForRow(Math.floor(this.depthPx / T))].explode(30, W / 2, TIP_Y);
		this.shakeCam(350, 0.01);
		const d = { y: 0 };
		this.tweens.add({
			targets: d, y: H, delay: 250, duration: 900, ease: "Quad.easeIn",
			onUpdate: () => { this.dropY = d.y; this.drill.setAngle(d.y / H * 10); }
		});
		this.time.delayedCall(700, () => {
			this.cameras.main.fadeOut(500, 0, 0, 0);
			this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => { save.flush(this.coins); this.scene.start("Garage", this.nextWorldCarry()); });
		});
	}

	private nextWorldCarry(): WorldCarry {
		// las gemas finales no pasan al mundo siguiente: van a la vitrina del taller (Pat, 22 dic)
		const finals = this.finalsBagged + this.tokens.slice(0, SLOTS).filter(t => t?.color === FINAL_GEM).length;
		const board = this.tokens.slice(0, SLOTS).filter((t): t is Token => !!t && t.color !== FINAL_GEM)
			.sort((a, b) => b.color - a.color || b.charge - a.charge).slice(0, WORLD_KEEP_SLOTS)
			.map(t => ({ ...t }));
		const core = this.tokens[CORE];
		if (planetOf(this.world + 1) !== planetOf(this.world))   // planeta nuevo: no pasan gemas (vuelven a empezar desde Cuarzo)
			return { world: this.world + 1, coins: this.coins, unlocked: [], board: [], core: null, newEra: true, finals };
		return { world: this.world + 1, coins: this.coins, unlocked: [...this.unlocked], board, core: core ? { ...core } : null, motor: this.motorLv, finals };
	}

	/** Al llegar a un mundo nuevo: el taladro cae desde el cielo y se anuncia el mundo. */
	private enterWorldFx() {
		this.cameras.main.fadeIn(500, 0, 0, 0);
		this.dropY = -TIP_Y - 100;
		const d = { y: this.dropY };
		this.tweens.add({
			targets: d, y: 0, delay: 250, duration: 1000, ease: "Bounce.easeOut",
			onUpdate: () => { this.dropY = d.y; },
			onComplete: () => { this.dropY = 0; this.shakeCam(200, 0.006); sfx.play("land"); this.time.delayedCall(150, () => sfx.play("world")); }
		});
		const th = worldTheme(this.world);
		this.warp?.jump();
		const t1 = this.add.text(W / 2, 330, tl("MUNDO {0}", this.world), {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(64), color: "#ffffff", stroke: "#0a0e14", strokeThickness: 10
		}).setOrigin(0.5).setDepth(66).setScale(2.5).setAlpha(0);
		const t2 = this.add.text(W / 2, 395, tl(th.name), {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(24), color: "#f2c94c", stroke: "#000000", strokeThickness: 6, align: "center"
		}).setOrigin(0.5, 0).setDepth(66).setAlpha(0);
		this.tweens.add({ targets: t1, scale: 1, alpha: 1, delay: 300, duration: 350, ease: "Back.easeOut" });
		this.tweens.add({ targets: t2, alpha: 1, delay: 650, duration: 300 });
		this.tweens.add({ targets: [t1, t2], alpha: 0, y: "-=30", delay: 3000, duration: 500, onComplete: () => { t1.destroy(); t2.destroy(); } });
		const at = locate(this.world);
		if (gemSet > 0 && at.first && at.planet === 0) this.time.delayedCall(1300, () => this.newEraFx());   // era nueva: gemas con engarce
	}

	/** Colores de las capas según el mundo (se aplican antes de generar las texturas del terreno). */
	private applyWorldTheme() {
		const th = worldTheme(this.world);
		BANDS.forEach((b, i) => {
			const c = th.bands[i] ?? th.bands[th.bands.length - 1]; b.base = c[0]; b.dark = c[1]; b.light = c[2];
			b.name = th.names?.[i] ?? BAND_NAMES[i];
		});
		surfaceTop = th.top ?? GRASS_TOP;
		surfaceSprinkles = !!th.sprinkles;
		surfaceSpace = !!th.space;
	}

	private mergeBoost(type: number, slot = -1) {
		// si el taladro está moliendo una roca, la fusión la golpea
		const rock = this.blockingRock();
		if (rock && slot >= 0 && (this.grinding || (rock.plates && rock.row * T - this.depthPx < HARD_REACH))) this.mergeStrike(rock, slot, type);
		if (slot >= 0) { this.mergeZapDrones(slot, type); this.mergeCoolLava(slot, type); this.mergeBreakFacet(slot, type); this.trickMerge(slot, type); this.chargeCannons(slot, type); }
	}

	/**
	 * Turbo de fusión que se entiende: un rayo amarillo sale de la fusión, vuela al taladro y lo enciende
	 * (destello, halo amarillo y líneas de velocidad); después sigue al velocímetro, donde un anillo se vacía.
	 */
	private boostBoltFly(slot: number) {
		const s = this.slotRect(slot);
		const tx = this.drill.x, ty = TIP_Y - VEH_H * DP * 0.45;
		const bolt = this.glyph(s.cx, s.cy, "icoBolt", 0xffd23f, 30).setDepth(60);
		const k = bolt.scaleX;
		const trail = this.add.particles(0, 0, "star", {
			follow: bolt, lifespan: 300, speed: 30, scale: { start: 0.9, end: 0 }, tint: 0xffd23f, blendMode: Phaser.BlendModes.ADD, frequency: 12
		}).setDepth(59);
		bolt.setScale(k * 0.4);
		this.tweens.add({ targets: bolt, scale: k * 1.6, duration: 160, ease: "Back.easeOut" });
		this.tweens.add({
			targets: bolt, x: tx, y: ty, duration: 380, delay: 140, ease: "Cubic.easeIn",
			onComplete: () => {
				trail.stop();
				this.time.delayedCall(320, () => trail.destroy());
				// el taladro "se enciende"
				const flash = this.add.ellipse(tx, ty, VEH_W * DP * 0.9, VEH_H * DP * 0.75, 0xfff2a8, 0.45).setDepth(11).setBlendMode(Phaser.BlendModes.ADD);
				this.tweens.add({ targets: flash, scale: 1.25, alpha: 0, duration: 340, onComplete: () => flash.destroy() });
				this.sparkFx.explode(14, tx, TIP_Y - 10);
				this.speedLines.explode(24);
				this.tweens.add({ targets: bolt, scale: k * 2.4, duration: 120, yoyo: true });
				// y sigue al velocímetro (donde queda el rayo con su anillo)
				const bx = this.speedBolt.visible ? this.speedBolt.x : SPEEDO.x + SPEEDO.w / 2, by = this.speedText.y;
				this.tweens.add({ targets: bolt, x: bx, y: by, scale: k, duration: 320, delay: 240, ease: "Cubic.easeInOut",
					onComplete: () => { bolt.destroy(); this.tweens.add({ targets: this.speedBolt, scale: { from: this.speedBolt.scaleX * 1.8, to: this.speedBolt.scaleX }, duration: 220 }); } });
			}
		});
	}

	/** Descarga de energía desde el casillero de la fusión hasta la roca: le quita vida de golpe. */
	private mergeStrike(r: Rock, slot: number, type: number) {
		const s = this.slotRect(slot);
		const tx = r.x, ty = r.img.y + r.img.displayHeight * 0.45;
		const col = lvColor(type);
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
				const frac = r.plates ? 1 / r.plates : (MERGE_STRIKE + 0.02 * gemStep(type)) * this.armorOf(r);   // blindada: una placa por fusión
				r.hp -= r.maxHp * frac;
				const boom = this.add.circle(tx, ty, 40, col, 0.9).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
				this.tweens.add({ targets: boom, scale: 2.6, alpha: 0, duration: 260, onComplete: () => boom.destroy() });
				this.sparkFx.explode(16, tx, ty);
				this.chunkFx.explode(8, tx, ty);
				this.shakeCam(140, 0.005);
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
		sfx.play("bossDrop");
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
			if (i === this.giftSlot && t.color === FINAL_GEM) continue;   // el Diamante regalado es para el láser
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
		// Pat: la gema se vuelve luz en su casillero y viaja SOLA al núcleo como estela de energía
		// (antes volaba la gema entera y parecía que había que arrastrarla al núcleo)
		const melt = this.add.image(from.cx, from.cy, gemKey(up.color)).setScale(GS).setDepth(80);
		const meltW = this.add.image(from.cx, from.cy, gemKey(up.color)).setScale(GS).setDepth(80.1)
			.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
		this.tweens.add({ targets: meltW, alpha: 1, duration: 110 });
		this.tweens.add({ targets: [melt, meltW], scale: GS * 0.25, duration: 170, delay: 60, ease: "Cubic.easeIn",
			onComplete: () => { melt.destroy(); meltW.destroy(); } });
		this.time.delayedCall(170, () => {
			const color = lvColor(up.color);
			this.energyStreak(from.cx, from.cy, to.cx, to.cy, color, 1, 420, () => {
				this.hiddenSlots.delete(CORE); this.gemToEnergy(up.color); this.corePulse(color, 1); this.updateSlots(); this.coreEquipped();
			});
			this.energyStreak(from.cx, from.cy, to.cx, to.cy, color, 0.45, 380, undefined, 0.22);
			this.energyStreak(from.cx, from.cy, to.cx, to.cy, 0xffffff, 0.4, 400, undefined, -0.18);
		});
		if (core) {
			// la energía que queda vuelve a ser gema al salir del núcleo
			const flyDown = this.add.image(to.cx, to.cy, gemKey(core.color)).setScale(GS * 0.3).setDepth(79).setAlpha(0.85);
			this.tweens.add({ targets: flyDown, scale: GS, duration: 300, ease: "Back.easeOut" });
			this.tweens.add({
				targets: flyDown, x: from.cx, y: from.cy, duration: 380, ease: "Cubic.easeInOut",
				onComplete: () => { flyDown.destroy(); this.hiddenSlots.delete(best); this.updateSlots(); }
			});
		}
		this.autoCoreWait = AUTO_CORE_DELAY;
		this.updateSlots();
	}

	/** Estela de energía (pixel art) que viaja sola de (x0,y0) al núcleo en una curva suave.
	 *  size 1 = cometa principal; < 1 = hilo fino. bend: curvatura (± lado); por defecto alterna. */
	private energyStreak(x0: number, y0: number, x1: number, y1: number, color: number, size: number, dur: number,
		onArrive?: () => void, bend?: number) {
		const side = bend ?? (this.streakSide = -this.streakSide) * 0.12;
		const dx = x1 - x0, dy = y1 - y0, len = Math.max(1, Math.hypot(dx, dy));
		const cx = (x0 + x1) / 2 - (dy / len) * len * side, cy = (y0 + y1) / 2 + (dx / len) * len * side - 24 * size;
		const halo = this.add.image(x0, y0, "softGlow").setTint(color).setBlendMode(Phaser.BlendModes.ADD).setDepth(80.9)
			.setScale(0.35 + 0.65 * size).setAlpha(0.9);
		const head = this.add.circle(x0, y0, 13 * size + 3, color, 1).setDepth(81).setBlendMode(Phaser.BlendModes.ADD);
		const core = this.add.circle(x0, y0, 6 * size + 2, 0xffffff, 1).setDepth(81.1);
		let lastX = x0, lastY = y0;
		const P = size >= 0.8 ? 9 : 5;
		this.tweens.addCounter({
			from: 0, to: 1, duration: dur, ease: "Sine.easeIn",
			onUpdate: tw => {
				const t = tw.getValue() ?? 0, u = 1 - t;
				const x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
				head.setPosition(x, y); core.setPosition(x, y); halo.setPosition(x, y);
				// rastro: cuadraditos que se apagan, rellenando el tramo recorrido en este cuadro
				const seg = Math.hypot(x - lastX, y - lastY), n = Math.max(1, Math.ceil(seg / (P * 1.2)));
				for (let k = 1; k <= n; k++) {
					const px = lastX + (x - lastX) * (k / n), py = lastY + (y - lastY) * (k / n);
					const j = size >= 0.8 ? Phaser.Math.Between(-3, 3) : 0;
					const sq = this.add.rectangle(Math.round(px + j), Math.round(py + j), P, P, (k + Math.round(t * 10)) % 4 ? color : 0xffffff, 1)
						.setDepth(80.5).setBlendMode(Phaser.BlendModes.ADD);
					this.tweens.add({ targets: sq, alpha: 0, scale: 0.3, duration: 260 + 240 * size, onComplete: () => sq.destroy() });
				}
				lastX = x; lastY = y;
			},
			onComplete: () => { head.destroy(); core.destroy(); halo.destroy(); onArrive?.(); }
		});
	}

	/** Pulso del núcleo cuando llega energía: anillo que se abre y destello del marco. */
	private corePulse(color: number, k: number) {
		const r = this.slotRect(CORE);
		const ring = this.add.rectangle(r.cx, r.cy, r.w + 6, r.h + 6).setStrokeStyle(6 * k + 2, color, 1).setDepth(33.5)
			.setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: ring, scaleX: 1 + 0.35 * k, scaleY: 1 + 0.25 * k, alpha: 0, duration: 380 + 200 * k, ease: "Cubic.easeOut",
			onComplete: () => ring.destroy() });
		if (k >= 1) {
			const ring2 = this.add.rectangle(r.cx, r.cy, r.w + 6, r.h + 6).setStrokeStyle(4, 0xffffff, 1).setDepth(33.5)
				.setBlendMode(Phaser.BlendModes.ADD);
			this.tweens.add({ targets: ring2, scaleX: 1.5, scaleY: 1.35, alpha: 0, duration: 700, delay: 120, ease: "Cubic.easeOut",
				onComplete: () => ring2.destroy() });
		}
	}

	/** Con poca energía en el núcleo, hilos de energía salen solos de la mejor gema del tablero hacia el núcleo:
	 *  se ve que la siguiente ya está "conectada" y que nadie tiene que llevarla. */
	private updateCoreTrickle(delta: number) {
		const core = this.tokens[CORE];
		if (this.drag || this.hiddenSlots.size || this.mergeGate || !core || this.throttle <= 0.01) { this.trickleMs = 0; return; }
		if (core.charge - this.arriving[CORE] > 0.35) { this.trickleMs = 0; return; }
		this.trickleMs -= delta;
		if (this.trickleMs > 0) return;
		this.trickleMs = 1500;
		let best = -1;
		for (let i = 0; i < SLOTS; i++) {
			const t = this.tokens[i];
			if (!t || !this.landed(i) || t.charge < 0.01 || (i === this.giftSlot && t.color === FINAL_GEM)) continue;
			if (best < 0 || t.color > this.tokens[best]!.color) best = i;
		}
		if (best < 0) return;
		const a = this.slotRect(best), b = this.slotRect(CORE), color = lvColor(this.tokens[best]!.color);
		this.energyStreak(a.cx, a.cy, b.cx, b.cy, color, 0.55, 520, () => this.corePulse(color, 0.5));
	}

	/** Gema soltada sobre el núcleo: rebota con un temblor de vuelta a su casillero
	 *  y la manito muestra un par que sí se puede fusionar. */
	private bounceOffCore(from: number, img: Phaser.GameObjects.Image) {
		const r = this.slotRect(from), c = this.slotRect(CORE);
		const dx = r.cx - c.cx, dy = r.cy - c.cy, d = Math.max(1, Math.hypot(dx, dy));
		const kx = img.x + (dx / d) * 46, ky = img.y + (dy / d) * 46 - 20;
		this.tweens.add({ targets: img, x: kx, y: ky, scale: GS * 1.1, duration: 130, ease: "Quad.easeOut",
			onComplete: () => this.tweens.add({
				targets: img, x: r.cx, y: r.cy, scale: GS, duration: 300, ease: "Back.easeOut",
				onComplete: () => {
					img.destroy(); this.updateSlots();
					this.tweens.add({ targets: [this.slotFill[from]], angle: { from: -10, to: 10 }, duration: 50, yoyo: true, repeat: 2,
						onComplete: () => this.slotFill[from].setAngle(0) });
				}
			}) });
		this.updateSlots();
		this.time.delayedCall(520, () => {
			if (this.drag || this.mergeGate) return;
			const pair = this.tutMergePair(from);
			if (!pair) return;
			const a = this.slotRect(pair[0]), b = this.slotRect(pair[1]);
			this.dragHand(a.cx, a.cy, b.cx, b.cy, this.tokens[pair[0]]?.color);
		});
	}

	/** Pat: la gema que entra al núcleo se convierte en energía. Destello del color de la gema,
	 *  chispas que se meten al casillero y la energía sube desde abajo hasta su carga. */
	private gemToEnergy(type: number) {
		const r = this.slotRect(CORE), color = lvColor(type);
		sfx.play("coreCharge", gemStep(type));
		const flash = this.add.image(r.cx, r.cy, gemKey(type)).setScale(GS * 1.15).setDepth(80)
			.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
		this.tweens.add({ targets: flash, scaleX: GS * 0.2, scaleY: GS * 1.6, alpha: 0, duration: 260, ease: "Cubic.easeIn", onComplete: () => flash.destroy() });
		const glow = this.add.circle(r.cx, r.cy, 30, color, 0.8).setDepth(32.5).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: glow, scale: 1.8, alpha: 0, duration: 420, ease: "Quad.easeOut", onComplete: () => glow.destroy() });
		// chispas en pixel que caen y se funden con el líquido
		for (let k = 0; k < 14; k++) {
			const px = r.cx + Phaser.Math.Between(-24, 24), py = r.cy + Phaser.Math.Between(-28, 8);
			const sq = this.add.rectangle(px, py, 4, 4, k % 3 ? color : 0xffffff).setDepth(32.55).setBlendMode(Phaser.BlendModes.ADD);
			this.tweens.add({ targets: sq, y: r.y + r.h - 12 - Phaser.Math.Between(0, 20), alpha: 0.2, duration: 260 + k * 22,
				ease: "Quad.easeIn", onComplete: () => sq.destroy() });
		}
		this.coreFillK = 0;
		this.tweens.addCounter({ from: 0, to: 1, duration: 650, delay: 120, ease: "Cubic.easeOut",
			onUpdate: tw => { this.coreFillK = tw.getValue() ?? 1; }, onComplete: () => { this.coreFillK = 1; } });
	}

	/** Energía del núcleo (pixel art): líquido brillante del color del nivel, con oleaje y burbujas;
	 *  la altura es la carga. Sobrecalentado se pone al rojo. */
	private drawCoreEnergy(time: number) {
		const g = this.coreEnergyG;
		g.clear();
		const t = this.tokens[CORE];
		if (!t || this.hiddenSlots.has(CORE)) return;
		const charge = Phaser.Math.Clamp((t.charge - this.arriving[CORE]) * this.coreFillK, 0, 1);
		if (charge <= 0.002) return;
		const r = this.slotRect(CORE), P = 3;
		const x0 = r.x + 5, x1 = r.x + r.w - 5, yb = r.y + r.h - 5, top = r.y + 8;
		const H = yb - top, lvl = yb - H * charge;
		const c0 = lvColor(t.color), hk = this.coreHotK;
		const mix = (sh: number, to: number) => Math.round(((c0 >> sh) & 255) * (1 - hk) + to * hk);
		const cr = mix(16, 255), cg = mix(8, 59), cb = mix(0, 31);
		const rgb = (k: number, add = 0) => Phaser.Display.Color.GetColor(Math.min(255, cr * k + add), Math.min(255, cg * k + add), Math.min(255, cb * k + add));
		const base = rgb(0.85), dark = rgb(0.5), mid = rgb(1, 30), lite = rgb(1, 110);
		const pulse = 0.85 + 0.15 * Math.sin(time / 260);
		// cuerpo: oscuro abajo, más claro arriba, en bandas de pixel
		for (let y = yb - P; y >= lvl - P; y -= P) {
			const k = (y - lvl) / Math.max(1, yb - lvl);   // 0 arriba … 1 abajo
			g.fillStyle(k > 0.7 ? dark : k > 0.3 ? base : mid, 0.95 * pulse);
			g.fillRect(x0, Math.max(y, lvl), x1 - x0, P);
		}
		// superficie con oleaje
		for (let x = x0; x < x1; x += P) {
			const wv = Math.round(Math.sin(time / 180 + x * 0.18) * 1.5 + Math.sin(time / 95 + x * 0.07));
			const y = Math.max(top, lvl + wv - P);
			g.fillStyle(lite, 0.95); g.fillRect(x, y, P, P);
			g.fillStyle(0xffffff, 0.5 * pulse); if ((x / P) % 4 < 1) g.fillRect(x, y, P, P);
		}
		// burbujas de energía que suben
		for (let k = 0; k < 6; k++) {
			const sp = 22 + k * 7, ph = (time / 1000 * sp + k * 37) % Math.max(1, H * charge);
			const bx = x0 + 6 + ((k * 29) % Math.max(1, x1 - x0 - 12));
			const by = Math.round((yb - ph) / P) * P;
			if (by > lvl + 2) { g.fillStyle(lite, 0.75); g.fillRect(bx, by, P, P); }
		}
		// brillo vertical a la izquierda (vidrio del tanque)
		g.fillStyle(0xffffff, 0.12); g.fillRect(x0 + P, lvl, P, yb - lvl);
	}

	private coreEquipped() {
		this.tweens.add({ targets: this.coreGlow, scale: 2.2, duration: 160, yoyo: true });
	}

	private spawnRowGem(row: number) {
		if (row < 2 || row < this.resumeFrom || this.noGemRows.has(row)) return;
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
			slot = toks.slice(0, SLOTS).findIndex((t, i) => t === null && this.slotOpen[i] && !this.slotBlocked(i));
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
		[...this.cannons.carried, ...this.worldGems].filter(g => g.type >= 0).sort((a, b) => a.row - b.row).forEach(g => {
			const k = this.findSlot(virt, g.type);
			if (k >= 0) virt[k]!.charge = Math.min(1, virt[k]!.charge + CHARGE_PER_GEM);
		});
		const tokens = virt.slice(0, SLOTS).filter((t): t is Token => t !== null);   // solo tablero
		const core = virt[CORE];
		// el tipo i "abre gemela" si todas sus gemas del tablero están al 100 % y el núcleo no la absorbería
		const twinReady = (i: number) => i + 1 < GEM_TYPES.length && onBoard(i).length > 0
			&& onBoard(i).every(t => t.charge >= 0.999);
		const freeSlots = virt.slice(0, SLOTS).filter((t, i) => t === null && this.slotOpen[i] && !this.slotBlocked(i)).length;
		const onBoard = (i: number) => tokens.filter(t => t.color === i);
		const pair = this.hasPair(virt);

		// gemelas: tipos del tablero (de cualquier nivel, aunque no caigan solos a esta profundidad)
		// cuyas gemas están todas al 100 % → una más de ese tipo abre casillero nuevo = par inmediato.
		// Se prefieren las de nivel más alto, para que también lleguen gemas altas (Pat, 19 dic).
		const twins = [...new Set(tokens.map(t => t.color))].filter(i => this.unlocked[i] && twinReady(i));
		if (twins.length && freeSlots > 0 && Phaser.Math.RND.frac() < (pair ? TWIN_CHANCE_PAIR : TWIN_CHANCE_NO_PAIR)) {
			const tw = twins.map(i => 1 + i * 0.25);
			let r = Phaser.Math.RND.frac() * tw.reduce((a, b) => a + b, 0);
			for (let k = 0; k < twins.length; k++) { r -= tw[k]; if (r <= 0) return twins[k]; }
			return twins[twins.length - 1];
		}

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
		if (g.shell) { popShell(this, g.shell); g.shell = undefined; this.gemBugKilled(g.type, g.img.x, g.img.y); }   // lo aplastó la broca (o el láser)
		if (g.type < 0) { g.type = this.pickGemType(g.row); g.img.setTexture(gemKey(g.type)); }
		g.img.setDepth(40).setVisible(true);

		// la gema recarga el casillero del tablero de su tipo con menos carga; si no, abre uno nuevo
		// (el núcleo nunca se recarga con gemas recolectadas)
		const slot = this.findSlot(this.tokens, g.type);
		if (slot < 0) { this.bounceOffFullBoard(g); return; }
		this.gemsWithoutPair = this.hasPair() ? 0 : this.gemsWithoutPair + 1;
		sfx.play("gem", g.type);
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
				const at = this.tokens.indexOf(tok);   // la gema pudo moverse o fusionarse mientras la carga volaba
				if (at >= 0) this.arriving[at] = Math.max(0, this.arriving[at] - add);
				this.updateSlots();
				if (opensSlot && at >= 0) {
					const rr = this.slotRect(at);
					const ring = this.add.circle(rr.cx, rr.cy, 26).setStrokeStyle(4, lvColor(tok.color), 1).setDepth(36);
					this.tweens.add({ targets: ring, scale: 1.9, alpha: 0, duration: 320, onComplete: () => ring.destroy() });
					this.tweens.add({ targets: this.slotDim[at], scale: { from: 0.4, to: 1.25 }, duration: 260, ease: "Back.easeOut" });
				}
				if (at >= 0 && tok.charge >= 0.999 && this.arriving[at] < 0.001) {
					this.tweens.add({ targets: this.slotFill[at], scale: GS * 1.2, duration: 120, yoyo: true });
				}
			}
		});
	}

	private buildCatalog() {
		this.catalogItems = [];
		const bg = this.add.rectangle(0, 0, 690, 860, 0x15171c, 0.96).setRounded(26).setStrokeStyle(3, 0xffd23f, 0.8)
			.setInteractive().on("pointerdown", () => this.toggleCatalog());
		const title = this.add.text(0, -392, gemEra > 0 ? tl("GEMAS DE {0}", upper(tl(SETTINGS[gemSet].name))) : tl("COLECCIÓN DE GEMAS"), {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(30), color: "#ffd23f"
		}).setOrigin(0.5);
		const hint = this.add.text(0, 400, tl("2 gemas iguales → la siguiente gema. Cada gema nueva empieza a caer."), {
			fontFamily: FONT, fontSize: fs(17), color: "#8b919a", align: "center", wordWrap: { width: 600 }
		}).setOrigin(0.5);
		const children: Phaser.GameObjects.GameObject[] = [bg, title, hint];
		const COLS_C = 5;
		const colX = (c: number) => -260 + c * 130;
		const rowY = (r: number) => -230 + r * 165;

		// escalera de niveles: una franja que va del color de Lv.1 al de Lv.20 (más a la derecha, más poderosa)
		const strip = this.add.graphics();
		GEM_TYPES.forEach((_, i) => { strip.fillStyle(lvColor(i), 1); strip.fillRect(-250 + i * 25, -346, 25, 14); });
		strip.lineStyle(2, 0x0a0e14, 1).strokeRect(-250, -346, 500, 14);
		children.push(strip);
		[[0, -262], [GEM_TYPES.length - 1, 262]].forEach(([t, x]) => children.push(this.add.text(x, -339, pips(t), {
			fontFamily: LV_FONT, fontStyle: "bold", fontSize: 13, color: css(lvColor(t)), stroke: "#0a0e14", strokeThickness: 3
		}).setOrigin(t ? 0 : 1, 0.5)));

		GEM_TYPES.forEach((g, i) => {
			const c = i % COLS_C, r = Math.floor(i / COLS_C);
			const x = colX(c), y = rowY(r);
			const frame = this.add.rectangle(x, y, 74, 74, SLOT).setRounded(14).setStrokeStyle(4, lvColor(i), 1);
			const img = this.add.image(x, y, gemKey(i)).setScale(0.95);
			const name = this.add.text(x, y + 46, "", { fontFamily: FONT, fontSize: fs(13), color: "#ffffff", align: "center" }).setOrigin(0.5, 0);
			children.push(frame, img, name);
			children.push(this.add.text(x, y - 50, pips(i), {
				fontFamily: LV_FONT, fontStyle: "bold", fontSize: 14, color: css(lvColor(i)), stroke: "#0a0e14", strokeThickness: 4
			}).setOrigin(0.5, 0.5));
			// flecha "2×" hacia la siguiente gema (al final de fila, baja a la siguiente)
			if (i + 1 < GEM_TYPES.length) {
				const end = c === COLS_C - 1;
				children.push(this.add.text(end ? x + 0 : x + 65, end ? y + 90 : y, end ? "2× ↓" : "2×\n›", {
					fontFamily: FONT, fontStyle: "bold", fontSize: fs(13), color: "#8b919a", align: "center", lineSpacing: -6
				}).setOrigin(0.5));
			}
			this.catalogItems.push({ img, name });
		});
		this.catalog = this.add.container(W / 2, 560 + DY / 2, children).setDepth(70).setVisible(false);
	}

	private toggleCatalog() {
		const show = !this.catalog.visible;
		this.catalog.setVisible(show);
		sfx.play("click");
		if (!show) return;
		GEM_TYPES.forEach((g, i) => {
			const it = this.catalogItems[i];
			const on = this.unlocked[i];
			it.img.setAlpha(on ? 1 : 0.15);
			it.name.setText(on ? `${tl(g.name)}\nx${fmtMult(i)}` : "???").setColor(on ? "#ffffff" : "#6b717a");
		});
	}

	// =====================================================================
	// HUD / debug
	// =====================================================================

	private mergedNow = false;   // la última suelta fue una fusión (ya sonó "merge")
	private muteBtn!: Phaser.GameObjects.Container;
	private muteIcon!: Phaser.GameObjects.Graphics;

	/** Botón de silencio arriba a la izquierda. */
	private buildMuteButton() {
		// arte de Pat (static/assets/ui/btnSfx_on/off, btnMusic_on/off); si falta, el botón dibujado
		const art = this.textures.exists("btnSfx_on") && this.textures.exists("btnMusic_on");
		const bx = art ? 44 : 48;
		const bg = art ? this.add.image(0, 0, "btnSfx_on") : this.metalButtonBg(58);
		this.muteIcon = this.add.graphics();
		this.muteBtn = this.add.container(bx, COIN_Y, [bg, this.muteIcon]).setDepth(21).setSize(64, 64)
			.setInteractive({ useHandCursor: true });
		this.muteBtn.on("pointerdown", () => this.toggleMute());
		this.drawMuteIcon();
		// música: botón propio al lado
		const mbg = art ? this.add.image(0, 0, "btnMusic_on") : this.metalButtonBg(58);
		this.musicIcon = this.add.graphics();
		this.musicBtn = this.add.container(bx + 72, COIN_Y, [mbg, this.musicIcon]).setDepth(21).setSize(64, 64)
			.setInteractive({ useHandCursor: true });
		this.musicBtn.on("pointerdown", () => this.toggleMusic());
		this.drawMusicIcon();
		this.buildSettingsButton(bx);
	}

	private settingsOpen = false;
	private gearBtn?: Phaser.GameObjects.Container;
	private vitrinaBtn?: Phaser.GameObjects.Container;   // abre la vitrina de gemas finales (desde la primera gema)

	/** WL: monedas en la esquina de arriba a la izquierda y engranaje en la de la derecha (siguen el ancho del lienzo). */
	private placeCorners(side: number) {
		if (!WL) return;
		if (this.gearBtn?.scene) this.gearBtn.setX(W + side - 50);
		if (this.vitrinaBtn?.scene) this.vitrinaBtn.setX(W + side - 122);
		if (this.coinText?.scene) this.layoutCoinHud();
	}

	/** Engranaje arriba a la izquierda (en lugar de los botones de sonido y música; M y B siguen andando):
	 *  abre el mismo panel que el taller (efectos, música, reiniciar) + Salir. Abierto, el juego queda en pausa
	 *  y se avisa a Poki (gameplayStop; al cerrar, gameplayStart). */
	private buildSettingsButton(bx: number) {
		this.muteBtn.setVisible(false).disableInteractive();
		this.musicBtn.setVisible(false).disableInteractive();
		const ic = this.add.graphics();
		ic.fillStyle(0xdfe4ea, 1);
		for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; ic.fillCircle(Math.cos(a) * 14, Math.sin(a) * 14, 5); }
		ic.fillCircle(0, 0, 14);
		ic.fillStyle(PANEL, 1); ic.fillCircle(0, 0, 6);
		const gear = this.add.container(bx, COIN_Y, [this.metalButtonBg(58), ic]).setDepth(21).setSize(64, 64)
			.setInteractive({ useHandCursor: true });
		this.gearBtn = gear;
		this.placeCorners(sideNow(this));
		const veil = this.add.rectangle(W / 2, H / 2, VW, H, 0x000000, 0.45).setDepth(199).setVisible(false);
		const panel = buildSettingsPanel(this, WL ? W / 2 : 30 + SETTINGS_W / 2, COIN_Y + 44 + settingsH(true) / 2, 201, v => {
			if (v === this.settingsOpen) return;
			veil.setVisible(v);
			this.pauseGame(v);
		}, () => this.quitToGarage());
		gear.on("pointerdown", () => {
			if (this.exiting || this.towing) return;
			sfx.play("click"); panel.show(!panel.visible());
		});
		this.buildVitrinaButton(bx + 72);
	}

	/** Vitrina de gemas finales (Pat, 22 dic: poder volver a abrirla): junto al engranaje, con el juego en pausa.
	 *  No sale hasta tener la primera gema, para no distraer al que recién empieza. */
	private buildVitrinaButton(x: number) {
		this.vitrinaBtn = undefined;
		vitrina.ensure(this.world - 1);
		if (vitrina.total() === 0) return;
		const view = new VitrinaView(this, 201);
		const btn = this.vitrinaBtn = this.add.container(x, COIN_Y, [this.metalButtonBg(58), ...vitrinaIcon(this, 42, 44)]).setDepth(21).setSize(64, 64)
			.setInteractive({ useHandCursor: true });
		this.placeCorners(sideNow(this));
		btn.on("pointerdown", () => {
			if (this.exiting || this.towing || this.settingsOpen) return;
			sfx.play("click");
			poki.measure("vitrina", "open_dig", "interact");
			this.pauseGame(true);
			view.browse(() => this.pauseGame(false));
		});
	}

	/** Pausa con un panel abierto (ajustes o vitrina); avisa a Poki. */
	private pauseGame(v: boolean) {
		this.settingsOpen = v;
		if (v) {
			this.leverDrag = false;
			sfx.drill(false, 0, 1, false, false, false);
			this.tweens.pauseAll();
			this.time.paused = true;
			poki.gameplayStop();
		} else {
			this.tweens.resumeAll();
			this.time.paused = false;
			poki.gameplayStart();
		}
	}

	/** Salir (ajustes): guarda la partida y va al taller; desde ahí "Excavar" sigue en el mismo lugar.
	 *  poki.gameplayStop ya se llamó al abrir los ajustes (y el taller lo vuelve a llamar). */
	private quitToGarage() {
		if (this.towing || this.exiting) return;
		poki.measure("settings", "quit", "interact");
		this.towing = true;   // nada más del juego reacciona mientras se va
		this.input.enabled = false;
		this.tweens.resumeAll();
		this.time.paused = false;
		sfx.drill(false, 0, 1, false, false, false);
		const snap = this.snapshot();
		save.flush(this.coins);
		progress.flush();
		this.cameras.main.fadeOut(300, 0, 0, 0);
		this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
			this.scene.start("Garage", { tow: snap && snap.stage === "dig" ? snap.dig : null, quit: true });
		});
	}

	/** Fondo de botón cuadrado de metal (maqueta): marco gris, cara oscura y remaches. */
	private metalButtonBg(size: number) {
		const g = this.add.graphics(), h = size / 2;
		g.fillStyle(0x000000, 0.4); g.fillRoundedRect(-h + 2, -h + 5, size, size, 9);
		g.fillStyle(UI_EDGE_DARK, 1); g.fillRoundedRect(-h - 2, -h - 2, size + 4, size + 4, 10);
		g.fillStyle(UI_EDGE, 1); g.fillRoundedRect(-h, -h, size, size, 8);
		g.fillStyle(UI_EDGE_SH, 1); g.fillRoundedRect(-h + 2, -h + 3, size - 4, size - 5, 7);
		g.fillStyle(PANEL, 1); g.fillRoundedRect(-h + 4, -h + 4, size - 8, size - 8, 6);
		g.fillStyle(0xffffff, 0.06); g.fillRoundedRect(-h + 6, -h + 6, size - 12, (size - 12) / 2, 4);
		return g;
	}

	private musicBtn!: Phaser.GameObjects.Container;
	private musicIcon!: Phaser.GameObjects.Graphics;

	private toggleMusic() {
		sfx.toggleMusic();
		sfx.play("click");
		this.drawMusicIcon();
		this.tweens.add({ targets: this.musicBtn, scale: 1.15, duration: 70, yoyo: true });
	}

	/** Nota musical; tachada en rojo si la música está apagada. */
	private drawMusicIcon() {
		const g = this.musicIcon;
		g.clear();
		const bgImg = this.musicBtn.list[0];
		if (bgImg instanceof Phaser.GameObjects.Image) { bgImg.setTexture(sfx.musicOff ? "btnMusic_off" : "btnMusic_on"); return; }
		g.fillStyle(0xffffff, sfx.musicOff ? 0.55 : 1);
		g.fillEllipse(-7, 9, 13, 10);
		g.fillEllipse(9, 5, 13, 10);
		g.fillRect(-2, -14, 3, 23);
		g.fillRect(14, -18, 3, 23);
		g.fillTriangle(-2, -14, 17, -18, 17, -11);
		g.fillTriangle(-2, -14, 17, -11, -2, -7);
		if (sfx.musicOff) {
			g.lineStyle(4, 0xff6b5e, 1);
			g.lineBetween(-16, -16, 18, 18);
		}
	}

	private toggleMute() {
		sfx.toggleMute();
		if (!sfx.muted) sfx.play("click");
		this.drawMuteIcon();
		this.tweens.add({ targets: this.muteBtn, scale: 1.15, duration: 70, yoyo: true });
	}

	private drawMuteIcon() {
		const g = this.muteIcon;
		g.clear();
		const bgImg = this.muteBtn.list[0];
		if (bgImg instanceof Phaser.GameObjects.Image) { bgImg.setTexture(sfx.muted ? "btnSfx_off" : "btnSfx_on"); return; }
		g.fillStyle(0xffffff, 1);
		g.fillRect(-14, -6, 8, 12);
		g.fillTriangle(-7, -6, 4, -15, 4, 15);
		g.fillTriangle(-7, -6, 4, 15, -7, 6);
		if (sfx.muted) {
			g.lineStyle(4, 0xff6b5e, 1);
			g.lineBetween(9, -7, 19, 7); g.lineBetween(19, -7, 9, 7);
		} else {
			g.lineStyle(3, 0xffffff, 1);
			g.beginPath(); g.arc(4, 0, 9, -0.9, 0.9); g.strokePath();
			g.beginPath(); g.arc(4, 0, 16, -0.9, 0.9); g.strokePath();
		}
	}

	private buildHud() {
		// contador de monedas: el objetivo principal, grande y arriba
		this.textures.get("coinHud").setFilter(Phaser.Textures.FilterMode.NEAREST);   // pixel art nítido
		this.coinIcon = this.add.image(0, COIN_Y, "coinHud").setDepth(21);
		this.coinText = this.add.text(0, COIN_Y + 2, "0", {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(56), color: "#ffffff",
			stroke: "#0a0e14", strokeThickness: 8
		}).setOrigin(0, 0.5).setDepth(21);
		this.layoutCoinHud();
		this.buildMinimap();
		this.warn = this.add.text(W / 2, 112, "", {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(26), color: "#ff6b5e", align: "center", stroke: "#000000", strokeThickness: 6
		}).setOrigin(0.5, 0).setDepth(25).setVisible(false);
		this.msg = this.add.text(W / 2, UI_Y - 70, "", {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(30), color: "#ffffff", stroke: "#000000", strokeThickness: 6
		}).setOrigin(0.5).setDepth(45).setAlpha(0);
		// degradado oscuro bajo la UI para que el tablero "flote" sobre el terreno
		this.add.image(VX, UI_Y - 140, "uiShade").setOrigin(0, 0).setDepth(29);
	}

	/** Centra icono + número arriba de la pantalla. */
	private layoutCoinHud() {
		const gap = 14, iw = this.coinIcon.displayWidth;
		const total = iw + gap + this.coinText.width;
		// WL (propuesta de Pat): arriba a la izquierda de la pantalla (arriba al centro lo tapa el taladro, que sube)
		const x0 = WL ? -sideNow(this) + 34 : W / 2 - total / 2;
		this.coinIcon.setX(x0 + iw / 2);
		this.coinText.setX(x0 + iw + gap);
	}

	/** El número sube de a poco hasta el valor real (y baja al pagar). */
	private updateCoinHud(dt: number) {
		if (this.coinShown === this.coins) return;
		const d = this.coins - this.coinShown;
		const step = Math.max(1, Math.abs(d) * Math.min(1, dt * 10));
		this.coinShown = d > 0 ? Math.min(this.coins, this.coinShown + step) : Math.max(this.coins, this.coinShown - step);
		this.coinText.setText(fmtCoins(this.coinShown));
		this.layoutCoinHud();
	}

	private bumpCoins(v = 1) {
		sfx.play("coin");
		this.tweens.killTweensOf(this.coinIcon);
		this.coinIcon.setScale(1);
		this.tweens.add({ targets: this.coinIcon, scale: v >= 10 ? 1.32 : v > 1 ? 1.24 : 1.18, duration: v > 1 ? 90 : 70, yoyo: true });
	}

	private buildMinimap() {
		const { x, y, w, h } = MINI;
		const g = this.add.graphics().setDepth(30);
		this.drawPanel(g, x, y, w, h, 18);
		this.drawWell(g, x + 10, y + 12, w - 20, h - 22, 10);
		// placa del mundo y la profundidad (maqueta): marco propio encima del minimapa
		this.drawPanel(g, x + 6, y - 66, w - 12, 56, 8, false);
		this.miniG = this.add.graphics().setDepth(31);
		this.miniRockG = this.add.graphics().setDepth(32.5);
		this.miniDepth = this.add.text(x + w / 2, y - 14, "0m", {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(22), color: "#ffffff", stroke: "#0a0e14", strokeThickness: 5
		}).setOrigin(0.5, 1).setDepth(31);
		this.worldText = this.add.text(x + w / 2, y - 40, tl("MUNDO {0}", this.world), {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(15), color: "#f2c94c", stroke: "#0a0e14", strokeThickness: 4
		}).setOrigin(0.5, 1).setDepth(31);
		this.miniFinalLabel = this.add.text(0, 0, "", {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(12), color: "#ff8a7a", align: "center", stroke: "#0a0e14", strokeThickness: 4
		}).setOrigin(0.5, 0).setDepth(32.6).setVisible(false);
		this.miniSkull = this.add.image(0, 0, "skullIcon").setDepth(32.7).setVisible(false);
		for (let i = 0; i < 2; i++) this.miniLabels.push(this.add.text(0, 0, "", {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(13), color: "#ffffff", align: "center", stroke: "#0a0e14", strokeThickness: 4
		}).setOrigin(0.5, 0).setDepth(32).setVisible(false));
	}

	/** Rocas que aún no existen pero ya están decididas (misma tirada que spawnRowRock). */
	private forecastRocks(toRow: number) {
		const key = this.rockScanRow * 10000 + toRow;
		if (this.rockForecast.key === key) return this.rockForecast.list;
		const st = { last: this.lastRockRow, nextBoss: this.nextBossRow };
		const list: { row: number; red: boolean }[] = [];
		for (let row = Math.max(0, this.rockScanRow + 1); row <= toRow; row++) {
			const r = this.rollRockRow(row, st);
			if (r.rock) list.push({ row, red: r.red });
		}
		this.rockForecast = { key, list };
		return list;
	}

	private drawMinimap(time: number) {
		const { x, y, w, h, behind, ahead } = MINI;
		const ix = x + 14, iw = w - 28, iy = y + 18, ih = h - 34;
		const m = this.depthPx / T;
		const top = m - behind, span = behind + ahead;
		const toY = (row: number) => iy + (row - top) / span * ih;
		const g = this.miniG;
		g.clear();
		this.miniDepth.setText(`${Math.max(0, Math.floor(m))}m`);
		// capas (lo ya excavado, más oscuro)
		const tipY = toY(m);
		this.miniLabels.forEach(l => l.setVisible(false));
		let li = 0;
		for (let b = 0; b < BANDS.length; b++) {
			const from = Math.max(top, BANDS[b].from), to = Math.min(top + span, b + 1 < BANDS.length ? BANDS[b + 1].from : Infinity);
			if (to <= from) continue;
			const y0 = toY(from), y1 = toY(to);
			const c = BANDS[b].base;
			g.fillStyle(shade(c, 0.45), 1); g.fillRect(ix, y0, iw, Math.max(0, Math.min(y1, tipY) - y0));
			if (y1 > tipY) { const s0 = Math.max(y0, tipY); g.fillStyle(shade(c, 1.15), 1); g.fillRect(ix, s0, iw, y1 - s0); }
			// nombre y metro de la capa que viene
			if (BANDS[b].from > m && BANDS[b].from < top + span && li < this.miniLabels.length) {
				g.fillStyle(0xffffff, 0.8); g.fillRect(ix, y0 - 1, iw, 2);
				const lab = this.miniLabels[li++];
				lab.setText(`${tl(BANDS[b].name)}\n${BANDS[b].from}m`).setPosition(ix + iw / 2, y0 + 3).setVisible(y0 + 34 < iy + ih);
			}
		}
		// el túnel excavado
		g.fillStyle(0x000000, 0.35); g.fillRect(ix + iw / 2 - 4, iy, 8, Math.max(0, tipY - iy));
		// marcas cada 10 m
		g.fillStyle(0xffffff, 0.35);
		for (let k = Math.ceil(top / 10) * 10; k < top + span; k += 10) g.fillRect(ix, toY(k), k % 50 === 0 ? 14 : 8, 2);
		// rocas: las que ya existen y las que vienen
		const rocks: { row: number; red: boolean }[] = this.rocks.filter(r => r.hp > 0).map(r => ({ row: r.row, red: r.red }));
		rocks.push(...this.forecastRocks(Math.ceil(top + span)));
		const pulse = 0.5 + 0.5 * Math.sin(time / 180);
		const rg = this.miniRockG;
		rg.clear();
		for (const r of rocks) {
			const ry = toY(r.row + ROCK_ROWS / 2);
			if (ry < iy + 4 || ry > iy + ih - 4) continue;
			const cx = ix + iw / 2;
			if (r.red) {
				rg.fillStyle(0xff3b2f, 0.25 + 0.3 * pulse); rg.fillCircle(cx, ry, 14 + 3 * pulse);
				rg.fillStyle(0x1a0f0d, 1); rg.fillCircle(cx, ry, 11);
				rg.fillStyle(0xff4a3a, 1); rg.fillCircle(cx, ry, 9);
				rg.fillStyle(0xffffff, 0.6); rg.fillCircle(cx - 3, ry - 3, 2.5);
			} else {
				rg.fillStyle(0x1a0f0d, 1); rg.fillCircle(cx, ry, 8);
				rg.fillStyle(0xe0342a, 1); rg.fillCircle(cx, ry, 6);
			}
		}
		// jefe final: calavera grande y, debajo, el abismo hacia el mundo siguiente
		this.miniFinalLabel.setVisible(false);
		this.miniSkull.setVisible(false);
		if (this.finalRow >= 0) {
			const cx = ix + iw / 2;
			const fy = toY(this.finalRow + 4);
			const mys = Math.max(iy, toY(this.finalRow + 9));
			const abyss = Math.max(iy, toY(this.finalRow + 9 + MYSTERY_M));
			if (mys < iy + ih && abyss > mys) { g.fillStyle(0x2a1a4a, 0.85); g.fillRect(ix, mys, iw, Math.min(abyss, iy + ih) - mys); }
			if (abyss < iy + ih) {
				g.fillStyle(0x05030a, 1); g.fillRect(ix, abyss, iw, iy + ih - abyss);
				g.fillStyle(0x7a4ad0, 0.35 + 0.2 * pulse); g.fillRect(ix, abyss, iw, 3);
			}
			if (fy >= iy + 4 && fy <= iy + ih - 4) {
				rg.fillStyle(0xff3b2f, 0.3 + 0.3 * pulse); rg.fillCircle(cx, fy, 22 + 4 * pulse);
				rg.fillStyle(0x1a0f0d, 1); rg.fillCircle(cx, fy, 18);
				this.miniSkull.setPosition(cx, fy).setScale(1.7).setAlpha(1).setVisible(true);
				this.miniFinalLabel.setText(`${tl("GUARDIÁN")}\n${tl("MUNDO {0}", this.world + 1)} ↓`).setPosition(cx, Math.min(fy + 24, iy + ih - 30)).setVisible(true);
			} else if (fy > iy + ih - 4) {
				// todavía fuera de vista: flecha roja latiendo en el borde inferior
				const by = iy + ih - 4;
				rg.fillStyle(0xff3b2f, 0.6 + 0.4 * pulse); rg.fillTriangle(cx - 8, by - 8, cx + 8, by - 8, cx, by);
				this.miniSkull.setPosition(cx, by - 22).setScale(1.3).setAlpha(0.75 + 0.25 * pulse).setVisible(true);
				this.miniFinalLabel.setText(`${tl("GUARDIÁN")}\n${this.finalRow}m`).setPosition(cx, by - 80).setVisible(true);
				this.miniLabels.forEach(l => { if (l.visible && l.y > by - 108) l.setVisible(false); });   // que no se encimen
			}
		}
		if (this.skullFlying) this.miniSkull.setVisible(false);
		this.drawMiniLaser(rg, toY, ix, iw, iy, ih, time);
		// el taladro: flecha blanca
		if (tipY >= iy && tipY <= iy + ih) {
			const cx = ix + iw / 2;
			rg.fillStyle(0x0a0e14, 1); rg.fillTriangle(cx - 9, tipY - 12, cx + 9, tipY - 12, cx, tipY + 3);
			rg.fillStyle(0xffffff, 1); rg.fillTriangle(cx - 6, tipY - 10, cx + 6, tipY - 10, cx, tipY);
		}
	}

	private speedBarRect(i: number) {
		const { x, y, w, h } = SPEEDO;
		const total = SPEED_N * SPEED_BW + (SPEED_N - 1) * SPEED_GAP, x0 = Math.round(x + (w - total) / 2);
		const bottom = y + h - 16, hMax = h - 16 - 56;
		const bh = Math.round(SPEED_HMIN + (hMax - SPEED_HMIN) * i / (SPEED_N - 1));
		return { x: x0 + i * (SPEED_BW + SPEED_GAP), y: bottom - bh, w: SPEED_BW, h: bh };
	}

	private buildSpeedometer() {
		const { x, y, w, h } = SPEEDO;
		const g = this.add.graphics().setDepth(30);
		this.drawPanel(g, x, y, w, h, 18);
		this.speedWellG = this.add.graphics().setDepth(30.2);
		this.speedWellsFor = -2;
		this.speedNeedle = this.add.graphics().setDepth(31);
		this.speedText = this.add.text(x + w / 2, y + 30, "", {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(26), color: "#ffffff", align: "center",
			stroke: "#0a0e14", strokeThickness: 5
		}).setOrigin(0.5).setDepth(32);
		this.speedBolt = this.glyph(0, 0, "icoBolt", 0xffd23f, 26).setDepth(32).setVisible(false);
		this.boostRing = this.add.graphics().setDepth(32);
	}

	/** Ranuras de las barritas: las habilitadas con borde del color de su gema, las bloqueadas apenas marcadas. */
	private drawSpeedWells() {
		const top = SPEED_N;   // pedal: todas disponibles
		if (this.speedWellsFor === top) return;
		this.speedWellsFor = top;
		const g = this.speedWellG; g.clear();
		for (let i = 0; i < SPEED_N; i++) {
			const r = this.speedBarRect(i);
			if (i <= top) {
				g.fillStyle(pedalColor(i / SPEED_N), 0.45); g.fillRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
				g.fillStyle(UI_EDGE_DARK, 1); g.fillRect(r.x, r.y, r.w, r.h);
			} else {
				g.fillStyle(UI_EDGE_DARK, 0.55); g.fillRect(r.x, r.y + r.h - 4, r.w, 4);   // bloqueada: solo un piso gris
				g.fillStyle(UI_WELL_LIP, 0.35); g.fillRect(r.x, r.y, r.w, r.h - 5);
			}
		}
	}

	/** Barrita nueva (gema de nivel nuevo): se enciende con destello blanco y estrellitas de su color. */
	private speedBarFx(i: number) {
		const r = this.speedBarRect(Math.min(i, SPEED_N - 1));
		const cx = r.x + r.w / 2, cy = r.y + r.h / 2, color = lvColor(i);
		const flash = this.add.rectangle(cx, cy, r.w + 6, r.h + 10, 0xffffff, 1).setDepth(33).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: flash, scaleX: 3, alpha: 0, duration: 600, ease: "Cubic.easeOut", onComplete: () => flash.destroy() });
		const beam = this.add.rectangle(cx, r.y, r.w + 2, 4, color, 1).setDepth(33);
		this.tweens.add({ targets: beam, y: r.y - 26, alpha: 0, duration: 700, repeat: 1, onComplete: () => beam.destroy() });
		this.starFx.setParticleTint(color);
		this.starFx.explode(8, cx, r.y);
		this.speedBarFlashAt = this.time.now;
		this.speedBarFlashI = i;
	}

	private drawSpeedometer(time: number, boosting: boolean) {
		const { max } = SPEEDO;
		let v = Math.max(0, this.speedShown);
		if (v < 0.05) v = 0;
		this.drawSpeedWells();
		const g = this.speedNeedle;
		g.clear();
		// velocidad máxima con la palanca a fondo (sin turbo): llena todas las barritas habilitadas
		const core = this.tokens[CORE];
		const band = BANDS[bandIndexForRow(Math.floor(this.depthPx / T))];
		this.topMarker = core ? PEDAL_MAX_MPS / Math.sqrt(band.hardness) : 0;
		this.topMarkerShown += (this.topMarker - this.topMarkerShown) * 0.08;
		const lit = SPEED_N;
		// cuántas barritas se llenan: proporción de la máxima; con turbo se pasa y asoma la siguiente (todavía bloqueada)
		const ratio = this.topMarkerShown > 0.3 ? v / this.topMarkerShown : 0;
		const fill = Math.min(lit, ratio * lit);   // nunca pasa de las barritas desbloqueadas
		const sinceNew = time - this.speedBarFlashAt;
		for (let i = 0; i < SPEED_N; i++) {
			if (i >= Math.ceil(fill - 0.001)) break;
			const r = this.speedBarRect(i);
			let f = Phaser.Math.Clamp(fill - i, 0, 1);
			if (f > 0 && v > 0) f = Math.min(1, f + Math.sin(time / 30 + i) * 0.05);   // tiembla un poco al moverse
			if (f <= 0.05) continue;
			const fh = Math.max(2, r.h * f);
			const locked = i >= lit;
			const c = locked ? 0xffd23f : pedalColor(i / SPEED_N);
			g.fillStyle(c, locked ? (Math.floor(time / 90) % 2 ? 0.9 : 0.35) : 1);
			g.fillRect(r.x, r.y + r.h - fh, r.w, fh);
			g.fillStyle(0xffffff, 0.35); g.fillRect(r.x, r.y + r.h - fh, 1, fh);   // brillo lateral
			// turbo: las encendidas destellan; la nueva brilla un rato
			if ((boosting && Math.floor(time / 90) % 2 === 0) || (i === this.speedBarFlashI && sinceNew < 1500 && Math.floor(time / 110) % 2 === 0)) {
				g.fillStyle(0xffffff, 0.5); g.fillRect(r.x, r.y + r.h - fh, r.w, fh);
			}
		}
		const color = boosting ? 0xffd23f : ratio > 0.97 ? 0xff8a70 : 0xffffff;
		const num = v < 10 ? v.toFixed(1) : String(Math.round(v));
		this.speedText.setText(`${num} m/s`).setColor(css(color))
			.setFontSize(fs(num.length > 3 || boosting ? 22 : 26));
		this.speedText.setX(SPEEDO.x + SPEEDO.w / 2 - (boosting ? 10 : 0));
		this.speedBolt.setVisible(boosting).setPosition(this.speedText.x + this.speedText.width / 2 + 11, this.speedText.y);
		// turbo: halo amarillo detrás del taladro y anillo alrededor del rayo que se vacía con el tiempo que queda
		const left = boosting && this.boostPeak > 0 ? Phaser.Math.Clamp(this.boostMs / this.boostPeak, 0, 1) : 0;
		this.boostAura.setAlpha(boosting ? (0.18 + 0.12 * Math.sin(time / 70)) * (0.4 + 0.6 * left) : 0)
			.setScale(1 + 0.04 * Math.sin(time / 50));
		const rg = this.boostRing; rg.clear();
		if (boosting) {
			const bx = this.speedBolt.x, by = this.speedBolt.y, rr = 19;
			rg.lineStyle(4, 0x000000, 0.5); rg.strokeCircle(bx, by, rr);
			rg.lineStyle(4, 0xffd23f, 1); rg.beginPath();
			rg.arc(bx, by, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left, false); rg.strokePath();
		}
	}

	/** Más oscuro cuanto más hondo; los faros se notan a medida que baja la luz. */
	private updateLighting(time: number) {
		const m = this.depthPx / T;
		this.darkLevel = Phaser.Math.Clamp((m - 4) / 140, 0, 1);
		this.darkness.setAlpha(Math.max(this.darkLevel * 0.82, this.mystery * 0.9));
		const on = this.drilling ? 1 : 0.55;
		const flicker = 0.92 + 0.08 * Math.sin(time / 47) * Math.sin(time / 131);
		this.beams.forEach(b => b.setAlpha((0.1 + 0.28 * this.darkLevel) * on * flicker * (this.dropY === 0 ? 1 : 0)));
	}

	/** Calor: la gema del núcleo (casillero y ojo de buey) tiembla más cuanto más caliente; sobrecalentada, a tope y rojiza. */
	private shakeCoreGem(hot: boolean) {
		const fill = this.slotFill[CORE], r = this.slotRect(CORE);
		if (!hot) {
			this.coreHotK = 0;
			if (this.coreShaking) {
				this.coreShaking = false;
				fill.setPosition(r.cx, r.cy).setAngle(0).clearTint();
				this.coreGem.setX(this.coreGlow.x).setAngle(0);
			}
			return;
		}
		this.coreShaking = true;
		const over = this.overheatMs > 0;
		// sobrecalentada se pone al rojo de a poco (sin parpadeo) mientras se funde
		const c = this.tokens[CORE];
		const melt = over && c ? Phaser.Math.Clamp(1 - c.charge / this.overheatCharge, 0, 1) : 0;
		const glow = over ? Phaser.Math.Clamp((OVERHEAT_MS - this.overheatMs) / 600, 0, 1) : 0;
		const k = Math.max(glow * 0.6, melt);
		this.coreHotK = over ? k : 0;
		const red = Phaser.Display.Color.GetColor(255, Math.round(255 - 200 * k), Math.round(255 - 215 * k));
		const a = over ? 4 + 3 * k : 1 + 2.5 * (this.heat - HEAT_SHAKE_FROM) / (1 - HEAT_SHAKE_FROM);
		const j = () => Phaser.Math.FloatBetween(-a, a);
		if (!this.hiddenSlots.has(CORE) && this.drag?.from !== CORE && this.arriving[CORE] < 0.001) {
			fill.setPosition(r.cx + j(), r.cy + j()).setAngle(j() * 2);
			if (over) fill.setTint(red); else fill.clearTint();
		}
		this.coreGem.setX(this.coreGlow.x + j() * 0.5).setAngle(j() * 2);
		if (over) this.coreGem.setTint(red);
	}

	/** Sin lugar en el tablero: la gema vuela hacia él, choca contra el borde (un destello blanco corto) y se rompe en esquirlas. */
	private bounceOffFullBoard(g: WorldGem) {
		const color = lvColor(g.type);
		const tx = Phaser.Math.Clamp(g.img.x, MATCH_X + 40, MATCH_X + MATCH_W - 40), ty = UI_Y - 4;
		this.tweens.add({
			targets: g.img, x: tx, y: ty, scale: 0.8, duration: 380, ease: "Cubic.easeIn",
			onComplete: () => {
				g.img.destroy();
				sfx.play("tapRock");
				// "no cabe": solo un destello corto en el borde de arriba donde choca (Pat no quiere el tablero teñido de rojo)
				const edge = this.add.rectangle(tx, ty + 4, 90, 6, 0xffffff, 0.85).setDepth(37).setBlendMode(Phaser.BlendModes.ADD);
				this.tweens.add({ targets: edge, alpha: 0, scaleX: 1.6, duration: 260, ease: "Quad.easeOut", onComplete: () => edge.destroy() });
				// destello y esquirlas que rebotan hacia arriba y caen
				const flash = this.add.circle(tx, ty, 18, 0xffffff, 0.9).setDepth(81).setBlendMode(Phaser.BlendModes.ADD);
				this.tweens.add({ targets: flash, scale: 1.7, alpha: 0, duration: 160, onComplete: () => flash.destroy() });
				this.burstFx.setParticleTint(color);
				this.burstFx.explode(10, tx, ty);
				const n = 6;
				for (let k = 0; k < n; k++) {
					const a = -Math.PI + (k + 0.5) / n * Math.PI + Phaser.Math.FloatBetween(-0.25, 0.25);   // abanico hacia arriba
					const d = Phaser.Math.Between(35, 70), sz = Phaser.Math.Between(6, 11);
					const shard = this.add.triangle(tx, ty, 0, 0, sz, sz * 0.35, sz * 0.3, sz * 1.2, color)
						.setStrokeStyle(2, 0xffffff, 0.6).setDepth(80).setAngle(Phaser.Math.Between(0, 360));
					this.tweens.add({ targets: shard, x: tx + Math.cos(a) * d, duration: 520, ease: "Cubic.easeOut" });
					this.tweens.add({ targets: shard, y: ty + Math.sin(a) * d * 0.9, duration: 220, ease: "Quad.easeOut", yoyo: true, hold: 0 });
					this.tweens.add({ targets: shard, angle: shard.angle + Phaser.Math.Between(-300, 300), alpha: 0, scale: 0.4,
						delay: 150, duration: 370, onComplete: () => shard.destroy() });
				}
			}
		});
	}

	/** Icono que salta y se desvanece (reemplaza a los avisos de texto). */
	private iconPop(x: number, y: number, icon: string, color: string, size = 36) {
		const key = GLYPH_KEYS[icon];
		const t = key ? this.glyph(x, y, key, Phaser.Display.Color.HexStringToColor(color).color, size * 1.25).setDepth(85)
			: this.add.text(x, y, icon, {
				fontFamily: FONT, fontStyle: "bold", fontSize: fs(size), color, stroke: "#000000", strokeThickness: 6, align: "center"
			}).setOrigin(0.5).setDepth(85);
		const s1 = t.scaleX; t.setScale(s1 * 0.3);
		this.tweens.add({ targets: t, scale: s1, duration: 160, ease: "Back.easeOut" });
		this.tweens.add({ targets: t, y: y - 40, alpha: 0, delay: 500, duration: 400, onComplete: () => t.destroy() });
	}

	// =====================================================================
	// TUTORIAL: manito sin texto (Tutorial.ts guarda lo aprendido)
	// =====================================================================

	/** Cada frame: si toca un paso del tutorial y el jugador no hace nada, la manita lo enseña. */
	private updateTutorial() {
		const now = this.time.now;
		if (this.introDemo || this.drag || this.exiting || this.catalog.visible || now < this.tutHintAt) return;
		const idle = now - Math.max(this.lastInputAt, this.tutHintAt, this.tutStart);
		const wait = (step: string) => idle >= (this.tutShown.has(step) ? TUT_IDLE : TUT_FIRST);

		// Al comienzo, con las primeras gemas, la manito enseña PRIMERO a unir las iguales; si tampoco subió la palanca,
		// se turnan: fusión → palanca → fusión… La fusión insiste hasta que la logre (aunque toque otras cosas).
		const mergePair = tut.done("merge") ? null : this.tutMergePair(this.tutPrefer);
		const powerTodo = !tut.done("power") && !this.mergeGate && now - this.tutStart > 0 && this.firstLaunchAt > 0 && now - this.firstLaunchAt > POWER_HINT_AFTER_LAUNCH;
		if (mergePair && (!powerTodo || this.tutLast !== "merge")) {
			const since = now - Math.max(this.lastInputAt, this.tutStart);
			const after = this.mergeGate ? 500 : this.tutShown.has("merge") ? TUT_MERGE_AFTER_TOUCH : TUT_FIRST;
			if (since < after || now - this.tutHintAt < (this.mergeGate ? 500 : TUT_MERGE_GAP)) return;
			this.tutShown.add("merge"); this.tutLast = "merge";
			const a = this.slotRect(mergePair[0]);
			this.tapHand(a.cx, a.cy); this.tutHintAt = now + 2400;   // basta con tocarla (sin apilar manitos)
			return;
		}
		// primer candado: va antes que la palanca, porque casi la mitad nunca la mueve y así tampoco veía esta manito
		if (this.lockSpot >= 0) {
			if (this.lockHintAt === 0) this.lockHintAt = now + LOCK_SPOT_HINT_FIRST;
			if (now >= this.lockHintAt && now - this.lastInputAt >= LOCK_SPOT_IDLE) {
				this.pointAtLock(this.lockSpot, LOCK_SPOT_HINT_EVERY);
				this.lockCoinTrail(this.lockSpot);
				return;
			}
		}
		// palanca: subirla
		if (powerTodo) {
			if (!wait("power") && !(mergePair && now - this.tutHintAt >= TUT_MERGE_GAP)) return;
			const cx = LEVER_X + LEVER_W / 2;
			this.tutShown.add("power"); this.tutLast = "power";
			this.dragHand(cx, this.leverY(0) + HANDLE_H / 2, cx, this.leverY(PEDAL_TOP) + HANDLE_H / 2);
			return;
		}
		if (!tut.done("merge")) return;   // sin par todavía: esperar a que haya dos iguales
		// avisos de una sola vez: bicho en el tablero, modificador listo, tablero atascado (la trituradora ya se enseña sola)
		if (!tut.done("bug")) {
			const i = this.boardBugs.findIndex(b => b && b.ready);
			if (i >= 0 && wait("bug")) { const r = this.slotRect(i); this.tutTap("bug", r.cx, r.cy); return; }
		}
		if (!tut.done("mod")) {
			const k = this.boardMods.findIndex(m => m && m.ready && !m.active);
			if (k >= 0 && wait("mod")) { const r = this.modRect(k); this.tutTap("mod", r.cx, r.cy); return; }
		}
		// modificador listo y útil sin usar: la manito lo señala de vez en cuando hasta que aprende a usarlos
		const usable = (m: BoardMod | null) => !!m && m.ready && !m.active && this.modUseful(m);
		const mk = usable(this.boardMods[SWAP_SLOT]) ? SWAP_SLOT : this.boardMods.findIndex(usable);   // sin pares, primero el "cambio"
		if (mk >= 0 && this.modHintAt === 0) this.modHintAt = now + MOD_HINT_FIRST;
		if (mk >= 0 && now >= this.modHintAt && now - this.lastInputAt >= 1500) {
			this.modHintAt = now + (this.modUses < MOD_HINT_LEARNED ? MOD_HINT_NEWBIE : MOD_HINT_EVERY);
			this.tutHintAt = now + 1900;
			const r = this.modRect(mk);
			this.tapHand(r.cx, r.cy);
			return;
		}
		if (this.lockSpot >= 0) return;   // el primer candado ya se señaló arriba, con su propio ritmo
		// candado: si alcanza para el más barato, la manito lo señala de vez en cuando (no siempre)
		const lock = this.cheapestAffordableLock();
		if (lock < 0) { this.lockHintAt = 0; return; }
		const newbie = !tut.done("lock");
		if (this.lockHintAt === 0) { this.lockHintAt = now + (newbie ? 1500 : LOCK_HINT_FIRST); return; }
		if (now < this.lockHintAt || now - this.lastInputAt < 1500) return;
		this.pointAtLock(lock, newbie ? LOCK_HINT_NEWBIE : LOCK_HINT_EVERY);
	}

	/** La manito señala el candado `i`; no vuelve a hacerlo hasta dentro de `every` ms. */
	private pointAtLock(i: number, every: number) {
		this.lockHintAt = this.time.now + every;
		this.tutHintAt = this.time.now + 1900;
		const r = this.slotRect(i);
		this.tapHand(r.cx, r.cy);
		this.lockHintsShown++;
	}

	// =====================================================================
	// TARJETAS ANIMADAS (Demo.ts): la 1.ª vez que una mecánica entra en juego, se pausa y se muestra en loop
	// =====================================================================

	/** Cada frame: ¿toca mostrar alguna tarjeta? (una a la vez, separadas por unos segundos). */
	private updateDemos(time: number) {
		// condiciones (se miden aunque no toque mostrar: "desde cuándo" pasa cada cosa)
		const need = (id: DemoId, learned?: boolean) => !tut.done(`demo_${id}` as TutStep) && !learned;
		const rock = this.grinding ? this.blockingRock() : null;
		const want: Partial<Record<DemoId, boolean>> = {
			rock: need("rock", tut.done("rock")) && this.grinding && !!rock && !rock.red && !rock.plates,
			heat: need("heat") && !!rock && false,   // el pedal no calienta
			bug: need("bug", tut.done("bug")) && this.boardBugs.some(b => b && b.ready),
			// candado: solo si de verdad no los abre (lleva rato con monedas, ignoró varias veces la manito y nunca compró uno)
			lock: need("lock", tut.done("lock") || this.slotOpen.filter(Boolean).length > LOCK_PRICE.filter(p => p === 0).length) && this.cheapestAffordableLock() >= 0 && this.lockHintsShown >= LOCK_DEMO_HINTS,
			repair: need("repair") && this.bitHp < DEMO_REPAIR_HP,
		};
		for (const id of Object.keys(want) as DemoId[]) {
			if (!want[id]) this.demoSince.delete(id);
			else if (!this.demoSince.has(id)) this.demoSince.set(id, time);
		}
		if (this.drag || this.exiting || this.towing || this.laserDive || this.catalog.visible || this.mergeGate || this.introDemo) return;
		if (time - this.lastInputAt < 250) return;   // no interrumpir un toque
		// el calor es el único urgente (sobrecalentarse para el taladro): sale enseguida, solo respeta una pausa corta
		if (want.heat && time >= this.demoUrgentAt) return this.showDemo("heat");
		// las demás esperan: una sola tarjeta cada DEMO_GAP_MS de juego y DEMO_GAP_M metros (y nada en los primeros
		// DEMO_FIRST_MS), y solo si el jugador lleva un rato sin descubrirlo solo (si lo hace por su cuenta, ya no sale)
		if (time < Math.max(this.demoAt, Math.max(this.tutStart, this.firstLaunchAt) + DEMO_FIRST_MS) || this.depthPx / T < this.demoDepthM) return;
		for (const id of ["bug", "repair", "rock", "lock"] as DemoId[]) {
			const since = this.demoSince.get(id);
			if (since !== undefined && time - since >= DEMO_WAIT_MS[id]!) return this.showDemo(id);
		}
	}

	/** Cada frame (mundo 1): ¿el jugador no está entendiendo el match? → cuadro que lo explica (fusión = velocidad). */
	private updateMergeHelp(time: number, delta: number) {
		if (this.world !== 1 || this.ownMerges >= MHELP_LEARNED || tut.done("demo_merge2" as TutStep)) return;
		if (this.introDemo || this.exiting || this.towing || this.laserDive || this.catalog.visible || this.settingsOpen || this.gemSlot) return;
		const dt = Math.min(delta, 100);
		this.mhelpWait = Math.max(0, this.mhelpWait - dt);
		if (this.mergeGate) this.mhelpGate += dt;
		else if (this.tutMergePair(-1)) this.mhelpIdle += dt;
		if (this.mhelpWait > 0 || this.drag || this.autoMerge || this.hiddenSlots.size) return;
		if (time - this.lastInputAt < 700) return;   // no en medio de un toque
		// con un jefe cerca espera un poco (en la compuerta no: el taladro está quieto y la alerta puede quedar prendida)
		if (!this.mergeGate && this.alertLevel > 0.2 && this.mhelpIdle < MHELP_IDLE_MS * 1.5) return;
		let reason = "";
		if (this.mergeGate) {
			if (this.mhelpTaps >= MHELP_GATE_TAPS) reason = "gate_taps";
			else if (this.mhelpGate >= MHELP_GATE_MS) reason = "gate_time";
		} else if (!this.tutMergePair(-1)) return;   // que al cerrarlo pueda practicar enseguida
		else if (this.mhelpDrops >= MHELP_BAD_DROPS) reason = "bad_drops";
		else if (this.mhelpIdle >= MHELP_IDLE_MS) reason = "no_merge";
		if (!reason) return;
		poki.measure("merge_help", reason, "visible");
		this.showDemo("merge");
	}

	/** Se cerró el cuadro del match: cuentas a cero y la manito señala enseguida el par real. */
	private afterMergeHelp(second: boolean) {
		if (second) tut.mark("demo_merge2" as TutStep);
		this.mhelpIdle = 0; this.mhelpGate = 0; this.mhelpTaps = 0; this.mhelpDrops = 0; this.mhelpWait = MHELP_GAP_MS;
		this.autoPairSince = this.game.loop.time;   // la fusión de ejemplo espera: ahora le toca al jugador
		if (this.mergeGate) return;                  // en la compuerta la manito ya insiste sola
		this.time.delayedCall(350, () => {
			const pair = this.drag ? null : this.tutMergePair(-1);
			if (!pair) return;
			const a = this.slotRect(pair[0]);
			this.tapMergeHinted = true;
			this.tutHintAt = this.time.now + 1900;
			this.tapHand(a.cx, a.cy);
		});
	}

	/** Pausa la excavación y muestra la tarjeta `id`; al cerrarla sigue todo igual. */
	private showDemo(id: DemoId) {
		if (this.scene.isActive("Demo")) return;
		this.clearTutHand();
		this.leverDrag = false;
		sfx.drill(false, 0, 1, false, false, false);
		this.speedBanner?.setVisible(false);   // el cuadro del match lleva el mismo cartel
		this.scene.launch("Demo", {
			id, veh: vehicleKey(this), gems: [gemKey(0), gemKey(1), gemKey(2)],
			onClose: (skipAll: boolean) => {
				const again = tut.done(`demo_${id}` as TutStep);
				poki.measure("card", id, skipAll ? "skip" : "interact");
				tut.mark(`demo_${id}` as TutStep);
				poki.gameplayStart();   // se cerró con un toque del jugador
				if (skipAll) for (const d of DEMO_IDS) tut.mark(`demo_${d}` as TutStep);   // "saltar": no mostrar más tarjetas
				this.scene.resume();
				const now = this.time.now;
				this.demoAt = now + DEMO_GAP_MS;               // que el juego respire entre una tarjeta y otra
				this.demoUrgentAt = now + DEMO_URGENT_GAP_MS;
				this.demoDepthM = this.depthPx / T + DEMO_GAP_M;
				this.demoSince.clear();
				this.lastInputAt = now;                       // la manito de ayuda espera un poco tras la tarjeta
				this.tutHintAt = Math.max(this.tutHintAt, now + 400 - TUT_MERGE_GAP);
				this.speedBanner?.setVisible(true);
				if (id === "merge") this.afterMergeHelp(again);
				else this.mhelpWait = Math.max(this.mhelpWait, 10000);   // dos cuadros seguidos cansan
			},
		});
		this.scene.bringToTop("Demo");
		poki.measure("card", id, "visible");
		this.scene.pause();
		poki.gameplayStop();   // tarjeta = pausa para Poki
	}

	/** 1.ª partida: oscurece todo menos las dos gemas para que solo se pueda mirar (y tocar) eso. */
	private buildMergeGate() {
		if (!this.mergeGate) return;
		this.firstLaunchAt = -1;
		const a = this.slotRect(0), b = this.slotRect(1);
		const x0 = Math.min(a.x, b.x) - 14, y0 = Math.min(a.y, b.y) - 14;
		const x1 = Math.max(a.x + a.w, b.x + b.w) + 14, y1 = Math.max(a.y + a.h, b.y + b.h) + 14;
		const g = this.add.graphics().setDepth(36).setAlpha(0);
		g.fillStyle(0x05080d, 0.62);
		const L = -W * 3, R = W * 4, T0 = -H, B = H * 2;   // de sobra (en PC la cámara se corre a los lados)
		g.fillRect(L, T0, R - L, y0 - T0); g.fillRect(L, y1, R - L, B - y1);
		g.fillRect(L, y0, x0 - L, y1 - y0); g.fillRect(x1, y0, R - x1, y1 - y0);
		g.lineStyle(5, 0xfff2a8, 0.9).strokeRoundedRect(x0, y0, x1 - x0, y1 - y0, 16);
		this.tweens.add({ targets: g, alpha: 1, duration: 400 });
		this.gateShade = g;
	}

	/** Primera fusión lograda: se abre la compuerta y el taladro sale disparado (fusión = velocidad). */
	private launchAfterFirstMerge(slot: number) {
		if (!this.mergeGate) return;
		this.mergeGate = false;
		this.firstLaunchAt = this.time.now;
		this.hideSpeedBanner();
		const g = this.gateShade; this.gateShade = undefined;
		if (g) this.tweens.add({ targets: g, alpha: 0, duration: 300, onComplete: () => g.destroy() });
		this.setThrottle(PEDAL_START, true);
		this.leverLive = true;
		// destello, onda expansiva y rayo grande desde la fusión al taladro
		const tx = this.drill.x, ty = TIP_Y - VEH_H * DP * 0.45;
		const flash = this.add.rectangle(-W * 3, -H, W * 7, H * 3, 0xfff2a8, 0.55).setOrigin(0).setDepth(77).setBlendMode(Phaser.BlendModes.ADD);
		this.tweens.add({ targets: flash, alpha: 0, duration: 450, onComplete: () => flash.destroy() });
		for (let k = 0; k < 3; k++) {
			const ring = this.add.circle(tx, ty, 60, 0xffd23f, 0).setStrokeStyle(10 - k * 2, 0xffd23f, 1).setDepth(12);
			this.tweens.add({ targets: ring, scale: 5 + k, alpha: 0, duration: 650, delay: k * 110, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
		}
		this.sparkFx.explode(40, tx, TIP_Y - 10);
		this.speedLines.explode(60);
		this.kickCabin(60);
		this.shakeCam(500, 0.009, false);
		sfx.play("finalFusion");
		void slot;
	}

	/** Casillero bloqueado más barato que ya se puede pagar (o -1). */
	private cheapestAffordableLock() {
		let best = -1;
		for (let i = 0; i < SLOTS; i++) {
			if (this.slotOpen[i] || i === this.lockBreaking || this.coins < this.lockPrice(i)) continue;
			if (best < 0 || this.lockPrice(i) < this.lockPrice(best)) best = i;
		}
		return best;
	}

	/** Dos casilleros con gemas iguales que se pueden fusionar (o null). */
	private tutMergePair(prefer = -1): [number, number] | null {
		if (prefer >= 0 && prefer < SLOTS) {
			const a = this.tokens[prefer];
			if (a && this.slotOpen[prefer] && this.canDrag(prefer) && a.color + 1 < GEM_TYPES.length) {
				for (let j = 0; j < SLOTS; j++) {
					const b = this.tokens[j];
					if (j !== prefer && b && b.color === a.color && this.slotOpen[j] && !this.slotBlocked(j)) return [prefer, j];
				}
			}
		}
		for (let i = 0; i < SLOTS; i++) {
			const a = this.tokens[i];
			if (!a || !this.slotOpen[i] || !this.canDrag(i) || a.color + 1 >= GEM_TYPES.length) continue;
			for (let j = i + 1; j < SLOTS; j++) {
				const b = this.tokens[j];
				if (b && b.color === a.color && this.slotOpen[j] && this.canDrag(j) && !this.slotBlocked(j)) return [i, j];
			}
		}
		return null;
	}

	// =====================================================================
	// FUSIÓN DE EJEMPLO: si hay dos gemas iguales y el jugador no las une, el juego une un par solo (con la manito)
	// =====================================================================

	/** Una vez por partida, con el jugador quieto y un par a la vista: la manito muestra que basta con tocar una gema. */
	private updateTapMergeHint(time: number) {
		if (this.tapMergeHinted || this.introDemo || this.drag || this.autoMerge || time - this.lastInputAt <= 1200 || time < this.tutHintAt) return;
		const pair = this.tutMergePair(-1);
		if (!pair) return;
		this.tapMergeHinted = true;
		this.tutHintAt = time + 1900;
		const r = this.slotRect(pair[0]);
		this.tapHand(r.cx, r.cy);
	}

	/** Cada frame: ¿toca hacer una fusión de ejemplo? */
	private updateAutoMerge(time: number) {
		if (this.autoMerge) return;
		const pair = tut.done("merge") && !this.mergeGate ? this.tutMergePair(-1) : null;
		// sin par: se reinicia la espera solo si falta un rato (una gema en vuelo o que llega no cuenta)
		if (!pair) { if (time - this.autoPairSeen > 3000) this.autoPairSince = 0; return; }
		this.autoPairSeen = time;
		if (this.autoPairSince === 0) this.autoPairSince = time;
		if (this.drag || this.exiting || this.towing || this.laserDive || this.catalog.visible || this.hiddenSlots.size) return;
		if (this.scene.isActive("Demo")) return;
		if (time - this.lastInputAt < 1500 || time < this.tutHintAt) return;   // no pisar un toque ni otra manito
		const wait = this.ownMerges >= AUTO_MERGE_PRO ? AUTO_MERGE_WAIT_PRO : AUTO_MERGE_WAIT;
		const since = Math.max(this.autoPairSince, this.lastOwnMergeAt, this.tutStart);
		if (time - since < wait || (this.lastAutoMergeAt > 0 && time - this.lastAutoMergeAt < AUTO_MERGE_GAP)) return;
		this.startAutoMerge(pair[0], pair[1]);
	}

	/** La manito levanta la gema real de `a`, la lleva hasta `b` y las fusiona (con todo el festejo y el impulso). */
	private startAutoMerge(a: number, b: number, k = 1, done?: () => void) {
		const t = this.tokens[a];
		if (!t) return;
		this.clearTutHand();
		const ra = this.slotRect(a), rb = this.slotRect(b);
		this.hiddenSlots.add(a);
		this.updateSlots();
		const gem = this.add.image(ra.cx, ra.cy, gemKey(t.color)).setScale(GS).setDepth(80);
		const hand = this.add.image(ra.cx, ra.cy + 30, "tapHand").setOrigin(0.4, 0).setDepth(86).setAlpha(0).setScale(1.25);
		const ring = this.add.circle(rb.cx, rb.cy, 34).setStrokeStyle(5, 0x9dff6b, 1).setDepth(84).setAlpha(0);
		const objs: Phaser.GameObjects.GameObject[] = [gem, hand, ring];
		this.autoMerge = { a, b, objs };
		this.tutHintAt = this.time.now + 2000 * k;   // que la manito del tutorial no se cruce
		sfx.play("pickup");
		// la manito aparece y aprieta la gema; la gema se levanta
		this.tweens.add({ targets: hand, alpha: 1, y: ra.cy + 6, duration: 260 * k, ease: "Cubic.easeOut" });
		this.tweens.add({ targets: hand, scale: 1.08, duration: 120 * k, delay: 320 * k });
		this.tweens.add({ targets: gem, scale: GS * 1.32, duration: 140 * k, delay: 340 * k, yoyo: true, hold: 60 * k });
		this.tweens.add({ targets: ring, alpha: { from: 0, to: 1 }, scale: { from: 1.7, to: 1 }, duration: 300 * k, delay: 420 * k });
		// la lleva hasta la igual
		const move = { duration: 800 * k, delay: 560 * k, ease: "Sine.easeInOut" };
		this.tweens.add({ targets: gem, x: rb.cx, y: rb.cy, ...move });
		this.tweens.add({ targets: hand, x: rb.cx, y: rb.cy + 6, ...move });
		this.time.delayedCall((560 + 800) * k, () => {
			if (this.autoMerge?.objs !== objs) return;   // cancelada
			this.autoMerge = null;
			this.hiddenSlots.delete(a);
			gem.destroy(); ring.destroy();
			if (this.canMergeInto(a, b)) {
				this.autoMerging = !this.introDemo;
				this.drop(a, b);
				this.autoMerging = false;
				this.mergedNow = false;
				this.lastAutoMergeAt = this.time.now;
				done?.();
			}
			this.updateSlots();
			this.tweens.add({ targets: hand, scale: 1.25, alpha: 0, duration: 260, delay: 120, onComplete: () => hand.destroy() });
		});
	}

	/** 1.ª partida: cartel, cadena de fusiones de ejemplo (el taladro acelera con cada una) y luego el turno del jugador. */
	private updateIntroDemo(time: number) {
		if (!this.introDemo || this.autoMerge || this.catalog.visible || this.settingsOpen) return;
		if (this.introNextAt === 0) { this.introNextAt = this.tutStart + INTRO_FIRST; this.time.delayedCall(250, () => this.showSpeedBanner()); }
		if (time < this.introNextAt) return;
		if (this.introStep >= INTRO_PAIRS.length) { this.endIntroDemo(); return; }
		const [a, b] = INTRO_PAIRS[this.introStep];
		if (!this.canMergeInto(a, b) || !this.canDrag(a)) { this.endIntroDemo(); return; }
		const step = this.introStep++;
		this.introNextAt = Infinity;   // espera a que termine esta fusión
		this.startAutoMerge(a, b, step === 0 ? 1 : 0.7, () => {
			// fusión = motor: el taladro baja despacio y la broca crece con cada una
			this.setThrottle(0.3, true);
			this.pulseSpeedBanner();
			this.introNextAt = this.time.now + (this.introStep >= INTRO_PAIRS.length ? INTRO_END : INTRO_GAP);
		});
	}

	/** Termina la demostración del inicio (sola o porque el jugador tocó) y cierra la compuerta: ahora le toca a él. */
	private endIntroDemo() {
		if (!this.introDemo) return;
		this.introDemo = false;
		this.cancelAutoMerge();
		this.lastAutoMergeAt = 0;
		this.mergeGate = true;
		this.tutStart = this.time.now;   // la manito cuenta desde aquí
		this.boostMs = 0;
		this.setThrottle(0, true);
		if (!this.speedBanner) this.showSpeedBanner();
		this.buildMergeGate();
	}

	/** Cartel grande "MATCH FOR SPEED!" sobre el tablero; se queda hasta la 1.ª fusión del jugador. */
	private showSpeedBanner() {
		if (this.speedBanner || (!this.introDemo && !this.mergeGate)) return;
		const x = MATCH_X + MATCH_W / 2, y = UI_Y - 110;
		const t = this.add.text(x, y, tl("¡UNE PARA MÁS FUERZA!"), {
			fontFamily: FONT, fontStyle: "bold", fontSize: fs(46), color: "#ffe066", stroke: "#0a0e14", strokeThickness: 10, align: "center",
		}).setOrigin(0.5).setDepth(90);
		t.setShadow(0, 5, "#000000", 0, true, true);
		if (t.width > W - 40) t.setScale((W - 40) / t.width);
		const s1 = t.scaleX;
		t.setScale(s1 * 2.4).setAlpha(0);
		this.tweens.add({ targets: t, scale: s1, alpha: 1, duration: 320, ease: "Back.easeOut" });
		this.tweens.add({ targets: t, y: y - 6, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut", delay: 320 });
		t.setData("s1", s1);
		this.speedBanner = t;
	}

	/** Cada fusión de ejemplo: el cartel late. */
	private pulseSpeedBanner() {
		const t = this.speedBanner;
		if (!t) return;
		const s1 = t.getData("s1") as number;
		this.tweens.add({ targets: t, scale: s1 * 1.22, duration: 110, yoyo: true, ease: "Quad.easeOut" });
	}

	private hideSpeedBanner() {
		const t = this.speedBanner;
		if (!t) return;
		this.speedBanner = undefined;
		this.tweens.killTweensOf(t);
		this.tweens.add({ targets: t, scale: t.scaleX * 1.5, alpha: 0, y: t.y - 30, duration: 380, ease: "Cubic.easeOut", onComplete: () => t.destroy() });
	}

	/** El jugador tocó una gema en medio de la fusión de ejemplo: todo vuelve a su lugar. */
	private cancelAutoMerge() {
		const m = this.autoMerge;
		if (!m) return;
		this.autoMerge = null;
		m.objs.forEach(o => { this.tweens.killTweensOf(o); o.destroy(); });
		this.hiddenSlots.delete(m.a);
		this.lastAutoMergeAt = this.time.now;
		this.updateSlots();
	}

	/** Manito que toca (paso de tutorial `step`). */
	private tutTap(step: string, x: number, y: number) {
		this.tutShown.add(step);
		this.tutHintAt = this.time.now + 1900;
		this.tapHand(x, y);
	}

	/** Manito que aprieta en (x0,y0), arrastra hasta (x1,y1) y suelta; con `gem`, lleva una gema fantasma. */
	private dragHand(x0: number, y0: number, x1: number, y1: number, gem?: number) {
		this.clearTutHand();
		const hand = this.add.image(x0, y0 + 26, "tapHand").setOrigin(0.4, 0).setDepth(86).setAlpha(0).setScale(1.25);
		const ring = this.add.circle(x0, y0, 30).setStrokeStyle(5, 0xfff2a8, 1).setDepth(84).setAlpha(0);
		const ghost = gem !== undefined ? this.add.image(x0, y0, gemKey(gem)).setScale(GS).setDepth(85).setAlpha(0) : null;
		const objs: Phaser.GameObjects.GameObject[] = ghost ? [hand, ring, ghost] : [hand, ring];
		this.tutObjs = objs;
		const move = { duration: 750, delay: 520, ease: "Sine.easeInOut" };
		this.tweens.add({ targets: hand, alpha: 1, y: y0 + 4, duration: 260, ease: "Cubic.easeOut" });
		this.tweens.add({ targets: hand, scale: 1.08, duration: 120, delay: 300 });                     // aprieta
		this.tweens.add({ targets: ring, alpha: { from: 0, to: 1 }, scale: { from: 1.6, to: 0.9 }, duration: 220, delay: 300 });
		if (ghost) this.tweens.add({ targets: ghost, alpha: 0.85, scale: 1.45, duration: 160, delay: 320 });
		this.tweens.add({ targets: hand, x: x1, y: y1 + 4, ...move });
		this.tweens.add({ targets: ring, x: x1, y: y1, ...move });
		if (ghost) this.tweens.add({ targets: ghost, x: x1, y: y1, ...move });
		this.tweens.add({ targets: hand, scale: 1.25, duration: 120, delay: 1300 });                       // suelta
		this.tweens.add({ targets: ring, scale: 1.8, alpha: 0, duration: 260, delay: 1300 });
		if (ghost) this.tweens.add({ targets: ghost, alpha: 0, scale: 1.7, duration: 220, delay: 1300 });
		this.tweens.add({ targets: hand, alpha: 0, duration: 220, delay: 1480, onComplete: () => this.clearTutHand(objs) });
		this.tutHintAt = this.time.now + 1700;
	}

	private clearTutHand(only?: Phaser.GameObjects.GameObject[]) {
		if (only && only !== this.tutObjs) { only.forEach(o => { this.tweens.killTweensOf(o); o.destroy(); }); return; }
		this.tutObjs.forEach(o => { this.tweens.killTweensOf(o); o.destroy(); });
		this.tutObjs = [];
	}

	/** Pista de "toca aquí": anillo que se cierra sobre el objetivo, tres veces. */
	private tapHint(x: number, y: number, color: number) {
		const ring = this.add.circle(x, y, 34).setStrokeStyle(5, color, 1).setDepth(84);
		const dot = this.add.circle(x, y, 9, 0xffffff, 0.9).setDepth(84).setAlpha(0);
		this.tweens.add({ targets: ring, scale: { from: 1.8, to: 0.7 }, alpha: { from: 0, to: 1 }, duration: 450, repeat: 2, repeatDelay: 250 });
		this.tweens.add({ targets: dot, alpha: { from: 0, to: 0.9 }, scale: { from: 1.5, to: 0.8 }, duration: 200, delay: 300,
			yoyo: true, repeat: 2, repeatDelay: 500, onComplete: () => { ring.destroy(); dot.destroy(); } });
	}

	/** Temblor de cámara suavizado; los golpes extremos dejan grietas en pantalla. */
	private shakeCam(ms: number, i: number, crack = false) {
		const soft = i <= SHAKE_SOFT_FROM ? i : Math.min(SHAKE_MAX, SHAKE_SOFT_FROM + (i - SHAKE_SOFT_FROM) * 0.25);
		this.cameras.main.shake(ms, soft);
		if (crack) this.screenCrack(i);
	}

	private crackCount = 0;
	private crackAt = -9999;

	/** Grietas de vidrio sobre la cámara: aparecen de golpe y se desvanecen en ~2,5 s. */
	/** Falta potencia de giro: grieta en pantalla (siempre, sin importar la broca) y flecha en la palanca para subirla. */
	private powerCrack() {
		const now = this.time.now;
		if (now - this.powerCrackAt < POWER_CRACK_GAP || this.laserDive || this.exiting) return;
		this.powerCrackAt = now;
		this.screenCrack(CRACK_FROM + 0.004, true);   // Pat (21 dic): sin flecha en la palanca; la potencia ahora la dan las fusiones
	}
	private powerCrackAt = -99999;
	private needPowerK = 0;           // 0..1: calor mostrado en la punta (tinte rojo)
	private needPowerWas = false;
	private underPowerMs = 0;

	private screenCrack(power: number, force = false) {
		const now = this.time.now;
		if (this.crackCount >= CRACK_MAX || now - this.crackAt < 350) return;
		// mejores brocas aguantan más: Acero siempre, Oro 70 %, Cristal 45 %, Magma 25 %, Titanio 18 % … Rubí 5 % (y con menos rayos)
		const bit = Math.max(0, BITS.findIndex(b => b.id === save.equipped("bit")));
		if (!force && Math.random() > [1, 0.7, 0.45, 0.25, 0.18, 0.12, 0.08, 0.05][Math.min(bit, 7)]) return;
		this.crackAt = now;
		this.crackCount++;
		const R = Phaser.Math.Between, F = Phaser.Math.FloatBetween;
		const k = Phaser.Math.Clamp((power - CRACK_FROM) / 0.01, 0, 1);     // 0 leve … 1 brutal
		// impacto cerca de los bordes para no tapar el taladro
		const ox = Math.random() < 0.5 ? R(30, 210) : R(W - 210, W - 30);
		const oy = R(140, H - 360);
		const g = this.add.graphics().setDepth(CRACK_DEPTH);
		const n = Math.max(3, R(6, 8) + Math.round(k * 3) - bit);
		const rays: { x: number; y: number }[][] = [];
		const line = (pts: { x: number; y: number }[], w0: number) => {
			for (let j = 1; j < pts.length; j++) {
				const w = Math.max(1, w0 * (1 - j / pts.length));
				g.lineStyle(w + 2, 0x000000, 0.35);
				g.lineBetween(pts[j - 1].x + 1.5, pts[j - 1].y + 1.5, pts[j].x + 1.5, pts[j].y + 1.5);
				g.lineStyle(w, 0xffffff, 0.85);
				g.lineBetween(pts[j - 1].x, pts[j - 1].y, pts[j].x, pts[j].y);
			}
		};
		const walk = (x: number, y: number, a: number, len: number) => {
			const pts = [{ x, y }];
			let d = 0;
			while (d < len) {
				const step = F(16, 32);
				a += F(-0.32, 0.32);
				x += Math.cos(a) * step; y += Math.sin(a) * step; d += step;
				pts.push({ x, y });
			}
			return pts;
		};
		for (let r = 0; r < n; r++) {
			const a = (r / n) * Math.PI * 2 + F(-0.25, 0.25);
			const pts = walk(ox, oy, a, F(140, 260) * (1 + k * 0.8));
			rays.push(pts);
			line(pts, 4);
			// ramitas
			for (let j = 2; j < pts.length - 1; j++) {
				if (Math.random() < 0.22) line(walk(pts[j].x, pts[j].y, a + (Math.random() < 0.5 ? -1 : 1) * F(0.5, 1.1), F(30, 90)), 1.6);
			}
		}
		// anillos de telaraña entre rayos vecinos
		g.lineStyle(1.5, 0xffffff, 0.6);
		for (const ring of [2, 4, 7]) {
			for (let r = 0; r < rays.length; r++) {
				const p = rays[r][ring], q = rays[(r + 1) % rays.length][ring];
				if (p && q && Math.random() < 0.75) {
					const mx = (p.x + q.x) / 2 + F(-6, 6), my = (p.y + q.y) / 2 + F(-6, 6);
					g.lineBetween(p.x, p.y, mx, my); g.lineBetween(mx, my, q.x, q.y);
				}
			}
		}
		// punto de impacto
		g.fillStyle(0xffffff, 0.55); g.fillCircle(ox, oy, 7 + k * 5);
		g.fillStyle(0xffffff, 0.18); g.fillCircle(ox, oy, 22 + k * 10);
		g.setAlpha(0);
		this.tweens.add({ targets: g, alpha: 1, duration: 40 });
		this.tweens.add({ targets: g, alpha: 0, delay: CRACK_HOLD, duration: CRACK_FADE, ease: "Quad.easeIn",
			onComplete: () => { g.destroy(); this.crackCount = Math.max(0, this.crackCount - 1); } });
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

	/**
	 * Íconos chicos dibujados (★ ✕ ▲ ▼ ♨ ⚠ ⚡): blancos con borde negro, se tiñen con setTint.
	 * Antes eran caracteres de texto; Geo no los trae y cada dispositivo ponía su propia fuente
	 * (en la Mac de Pat la estrella salía como "复").
	 */
	private buildGlyphTextures() {
		if (this.textures.exists("icoStar")) return;
		const B = GLYPH_BOX, c = B / 2, O = 7;   // O = grosor del borde negro
		const solid = (key: string, path: (ctx: CanvasRenderingContext2D) => void, extra?: (ctx: CanvasRenderingContext2D) => void) =>
			this.canvasTex(key, B, B, ctx => {
				ctx.lineJoin = "round"; ctx.lineCap = "round";
				ctx.beginPath(); path(ctx); ctx.closePath();
				ctx.lineWidth = O * 2; ctx.strokeStyle = "#000"; ctx.stroke();
				ctx.fillStyle = "#fff"; ctx.fill();
				extra?.(ctx);
			}, false);
		const lines = (key: string, w: number, path: (ctx: CanvasRenderingContext2D) => void) =>
			this.canvasTex(key, B, B, ctx => {
				ctx.lineJoin = "round"; ctx.lineCap = "round";
				ctx.beginPath(); path(ctx);
				ctx.lineWidth = w + O * 2; ctx.strokeStyle = "#000"; ctx.stroke();
				ctx.lineWidth = w; ctx.strokeStyle = "#fff"; ctx.stroke();
			}, false);
		solid("icoStar", ctx => {
			for (let i = 0; i < 10; i++) {
				const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 12 : 27;
				ctx.lineTo(c + Math.cos(a) * rr, c + 2 + Math.sin(a) * rr);
			}
		});
		lines("icoCross", 9, ctx => { ctx.moveTo(c - 15, c - 15); ctx.lineTo(c + 15, c + 15); ctx.moveTo(c + 15, c - 15); ctx.lineTo(c - 15, c + 15); });
		solid("icoUp", ctx => { ctx.moveTo(c, c - 18); ctx.lineTo(c + 22, c + 15); ctx.lineTo(c - 22, c + 15); });
		solid("icoDown", ctx => { ctx.moveTo(c, c + 18); ctx.lineTo(c + 22, c - 15); ctx.lineTo(c - 22, c - 15); });
		solid("icoBolt", ctx => {
			[[6, -27], [-14, 3], [-1, 3], [-6, 27], [15, -5], [2, -5], [9, -27]].forEach(([x, y]) => ctx.lineTo(c + x, c + y));
		});
		solid("icoWarn", ctx => { ctx.moveTo(c, c - 24); ctx.lineTo(c + 27, c + 22); ctx.lineTo(c - 27, c + 22); }, ctx => {
			ctx.fillStyle = "#1a0000";
			ctx.beginPath(); ctx.moveTo(c - 4, c - 10); ctx.lineTo(c + 4, c - 10); ctx.lineTo(c + 2.5, c + 7); ctx.lineTo(c - 2.5, c + 7); ctx.closePath(); ctx.fill();
			ctx.beginPath(); ctx.arc(c, c + 14, 3.6, 0, Math.PI * 2); ctx.fill();
		});
		lines("icoHot", 5, ctx => {   // ♨: cuenco con tres vapores
			ctx.moveTo(c - 22, c + 6); ctx.quadraticCurveTo(c, c + 34, c + 22, c + 6);
			for (const dx of [-10, 0, 10]) {
				ctx.moveTo(c + dx, c + 6);
				ctx.bezierCurveTo(c + dx - 7, c - 2, c + dx + 7, c - 10, c + dx, c - 20);
			}
		});
	}

	/** Ícono dibujado de `size` px, teñido. */
	private glyph(x: number, y: number, key: string, tint: number, size: number) {
		return this.add.image(x, y, key).setTint(tint).setScale(size / GLYPH_BOX);
	}

	/** Avisos sobre una roca: ♨▼ (sobrecalentado) o ▼▼ (jefe rojo con demasiada potencia). */
	private rockWarnIcons(x: number, y: number, size: number) {
		const a = this.glyph(-size * 0.6, size / 2, "icoDown", 0xff6b5e, size), b = this.glyph(size * 0.6, size / 2, "icoDown", 0xff6b5e, size);
		return this.add.container(x, y, [a, b]).setDepth(ROCK_BAR_DEPTH).setVisible(false);
	}

	private setRockWarn(r: Rock, hot: boolean) {
		(r.dpsText.list[0] as Phaser.GameObjects.Image).setTexture(hot ? "icoHot" : "icoDown");
	}

	/** Vida del bicho: puntitos llenos/vacíos alineados a la derecha (x, y = esquina inferior derecha). */
	private drawBugPips(g: Phaser.GameObjects.Graphics, x: number, y: number, hp: number, maxHp: number) {
		g.clear();
		const rr = 5, step = 13;
		for (let i = 0; i < maxHp; i++) {
			const px = x - rr - (maxHp - 1 - i) * step, py = y - rr;
			g.fillStyle(0x3a1f1c, 1); g.fillCircle(px, py, rr + 2);
			if (i < hp) { g.fillStyle(0xffb3a7, 1); g.fillCircle(px, py, rr); }
			else { g.lineStyle(2, 0xffb3a7, 1); g.strokeCircle(px, py, rr - 1); }
		}
	}

	/**
	 * Calavera de alerta del guardián, en pixel art (15×15, se escala con NEAREST).
	 * Antes era el carácter "☠" del sistema, que según el dispositivo se veía al revés o distinto.
	 */
	private buildSkullTexture() {
		const rows = [
			"....#######....",
			"..###########..",
			".#############.",
			".#############.",
			"###############",
			"###ooo###ooo###",
			"##oooo###oooo##",
			"##oooo###oooo##",
			"###oo##o##oo###",
			".######o######.",
			"..####ooo####..",
			"...#########...",
			"...#o#o#o#o#...",
			"...#########...",
			"....#######....",
		];
		const S = 15, P = 1;
		this.canvasTex("skullIcon", S + 2, S + 2, ctx => {
			const on = (x: number, y: number) => rows[y]?.[x] === "#" || rows[y]?.[x] === "o";   // "o" = hueco oscuro (ojos, nariz, dientes)
			// contorno oscuro
			ctx.fillStyle = "#1a0000";
			for (let y = -1; y <= S; y++) for (let x = -1; x <= S; x++) {
				if (on(x, y)) continue;
				if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) ctx.fillRect((x + 1) * P, (y + 1) * P, P, P);
			}
			for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
				if (!on(x, y)) continue;
				ctx.fillStyle = rows[y][x] === "o" ? "#1a0000" : y < 3 && x > 3 && x < 8 ? "#ff8a80" : "#ff3b30";   // brillo arriba a la izquierda
				ctx.fillRect((x + 1) * P, (y + 1) * P, P, P);
			}
		});
	}

	/**
	 * Placeholder del jefe final: golem de roca en pixel art (115×92, se ve a FINAL_BOSS_W px de ancho).
	 * Si Preload ya cargó arte con la clave FINAL_BOSS_TEX, no se dibuja nada y se usa ese arte.
	 */
	private buildFinalBossTexture() {
		this.buildSkullTexture();
		this.buildGlyphTextures();
		if (this.textures.exists(FINAL_BOSS_TEX)) return;
		const BW = 115, BH = 92;
		const pal = ["#2b2c33", "#4f515c", "#737684", "#9a9daa", "#c4c6d0", "#e1e3ea"];
		const rng = new Phaser.Math.RandomDataGenerator(["finalboss"]);
		const bumps = Array.from({ length: 18 }, () => rng.realInRange(-0.05, 0.08));
		const horn = (x: number, y: number, hx: number) => { const dx = Math.abs(x + 0.5 - hx); return y >= 1 + dx * 1.7 && y < BH * 0.32 && dx < 8; };
		const inside = (x: number, y: number) => {
			const nx = (x + 0.5 - BW / 2) / (BW / 2 - 1), ny = (y + 0.5 - BH * 0.56) / (BH * 0.44 - 1);
			const a = Math.atan2(ny, nx), k = Math.floor(((a + Math.PI) / (2 * Math.PI)) * 18) % 18;
			return nx * nx + ny * ny - (ny > 0.55 ? 0.35 : 0) <= 1 + bumps[k] || horn(x, y, BW * 0.24) || horn(x, y, BW * 0.76);
		};
		const mask: boolean[][] = [];
		for (let y = 0; y < BH; y++) { mask.push([]); for (let x = 0; x < BW; x++) mask[y].push(inside(x, y)); }
		this.canvasTex(FINAL_BOSS_TEX, BW, BH, ctx => {
			const px = (x: number, y: number, c: string, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
			for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
				if (!mask[y][x]) continue;
				const edge = !mask[y - 1]?.[x] || !mask[y + 1]?.[x] || !mask[y][x - 1] || !mask[y][x + 1];
				if (edge) { px(x, y, pal[0]); continue; }
				// placas de roca: bandas de luz con algo de ruido
				const plate = Math.sin(x * 0.35 + Math.sin(y * 0.2) * 2) * 0.12;
				const light = -((x - BW / 2) / BW) * 0.9 - ((y - BH / 2) / BH) * 1.5 + plate + rng.realInRange(-0.12, 0.12);
				px(x, y, light > 0.55 ? pal[5] : light > 0.3 ? pal[4] : light > 0 ? pal[3] : light > -0.35 ? pal[2] : pal[1]);
			}
			// grietas propias
			for (let l = 0; l < 7; l++) {
				let x = rng.between(12, BW - 13), y = rng.between(14, BH - 12);
				for (let k = 0; k < 7; k++) { if (mask[y]?.[x]) px(x, y, pal[0]); x += rng.between(-1, 1); y += rng.between(0, 1); }
			}
			// ojos: cuencas oscuras, brillo y cejas enojadas
			const eyes = [Math.round(BW * 0.37), Math.round(BW * 0.63)], ey = Math.round(BH * 0.42);
			eyes.forEach((ex, i) => {
				px(ex - 6, ey - 3, "#120c0c", 12, 8);
				px(ex - 5, ey - 2, "#ff8a1e", 10, 6);
				px(ex - 4, ey - 1, "#ffe14a", 8, 4);
				px(ex - 1, ey, "#ffffff", 2, 2);
				const dir = i === 0 ? 1 : -1;
				for (let k = 0; k < 12; k++) px(ex - 6 + k, ey - 7 + Math.floor((dir > 0 ? k : 11 - k) / 3), pal[0], 1, 3);
			});
			// boca con dientes
			const my = Math.round(BH * 0.66), mx0 = Math.round(BW * 0.3), mx1 = Math.round(BW * 0.7);
			px(mx0, my, "#120c0c", mx1 - mx0, 9);
			px(mx0 + 1, my + 3, "#5a1010", mx1 - mx0 - 2, 5);
			for (let x = mx0 + 2; x < mx1 - 2; x += 5) { px(x, my, pal[4], 3, 3); px(x + 1, my + 3, pal[4], 1, 1); }
			for (let x = mx0 + 4; x < mx1 - 2; x += 5) px(x, my + 7, pal[3], 3, 2);
			// cristales incrustados (más adelante serán criaturas rocosas con arte propio)
			for (const [cx, cy] of [[14, 50], [100, 46], [26, 72], [90, 74], [57, 18]] as [number, number][]) {
				if (!mask[cy]?.[cx]) continue;
				px(cx - 1, cy - 4, "#1a3a4a", 3, 9); px(cx - 3, cy - 1, "#1a3a4a", 7, 3);
				px(cx, cy - 3, "#7ff6ff", 1, 7); px(cx - 2, cy, "#7ff6ff", 5, 1); px(cx, cy - 2, "#ffffff", 1, 2);
			}
		});
	}

	private buildSpriteTextures() {
		this.canvasTex("px", 5, 5, ctx => { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, 5, 5); });
		this.canvasTex("vignette", VW, H, ctx => {
			// borde rojo que se desvanece hacia el centro (en pantallas anchas, hasta los bordes del lienzo)
			const g = ctx.createRadialGradient(VW / 2, H / 2, Math.min(VW, H) * 0.4, VW / 2, H / 2, Math.hypot(VW, H) * 0.5);
			g.addColorStop(0, "rgba(255,40,30,0)");
			g.addColorStop(0.62, "rgba(255,30,20,0.3)");
			g.addColorStop(1, "rgba(230,0,0,1)");
			ctx.fillStyle = g; ctx.fillRect(0, 0, VW, H);
		}, false);
		// botón de la palanca: rojo brillante con borde claro (suave, sin pixel)
		this.canvasTex("leverBtn", LEVER_W, HANDLE_H, ctx => {
			const rr = (x: number, y: number, w: number, h: number, r: number) => {
				ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
				ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
			};
			const w = LEVER_W, h = HANDLE_H;
			ctx.fillStyle = "#0a0e14"; rr(0, 0, w, h, 14); ctx.fill();
			ctx.fillStyle = "#dfe8f1"; rr(3, 3, w - 6, h - 6, 12); ctx.fill();
			ctx.fillStyle = "#5c120c"; rr(7, 7, w - 14, h - 14, 9); ctx.fill();
			const gr = ctx.createLinearGradient(0, 9, 0, h - 9);
			gr.addColorStop(0, "#ff7a5c"); gr.addColorStop(0.45, "#e8402c"); gr.addColorStop(1, "#a3221a");
			ctx.fillStyle = gr; rr(9, 9, w - 18, h - 20, 8); ctx.fill();
			ctx.fillStyle = "rgba(255,255,255,0.28)"; rr(13, 12, w - 26, h * 0.26, 6); ctx.fill();
			ctx.fillStyle = "rgba(0,0,0,0.18)"; rr(9, h - 22, w - 18, 12, 6); ctx.fill();
		}, false);
		// degradado bajo la UI
		this.canvasTex("uiShade", VW, H - UI_Y + 140, ctx => {
			const gr = ctx.createLinearGradient(0, 0, 0, H - UI_Y + 140);
			gr.addColorStop(0, "rgba(5,8,12,0)"); gr.addColorStop(0.35, "rgba(5,8,12,0.55)"); gr.addColorStop(1, "rgba(5,8,12,0.95)");
			ctx.fillStyle = gr; ctx.fillRect(0, 0, VW, H - UI_Y + 140);
		}, false);
		// oscuridad: negro con un hueco de luz alrededor del taladro y hacia abajo (lo que viene)
		this.canvasTex("darkness", VW, H, ctx => {
			ctx.fillStyle = "rgb(4,6,10)"; ctx.fillRect(0, 0, VW, H);
			ctx.translate(SIDE, 0);   // los huecos van sobre el taladro (x de juego)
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
		// las rocas de cada mundo se dibujan en WorldRocks.ts; aquí queda la silueta genérica para las grietas de los jefes
		buildWorldRocks(this, worldSlot(this.world));
		const RP = 5, RW = 21, RH = 17;
		const inRock = (x: number, y: number) => {
			const nx = (x + 0.5 - RW / 2) / (RW / 2 - 0.5), ny = (y + 0.5 - RH / 2 - 0.6) / (RH / 2 - 1);
			return nx * nx + ny * ny <= 1;
		};
		// grietas por etapas (jefes; las rocas de mundo traen las suyas, ver crackKey)
		for (let st = 1; st <= 3; st++) {
			this.canvasTex(`crack${st}`, RW * RP, RH * RP, ctx => {
				const rng = new Phaser.Math.RandomDataGenerator(["crack"]);
				ctx.fillStyle = "#2a2b31";
				const lines = st * 2;
				for (let l = 0; l < lines; l++) {
					let x = rng.between(6, RW - 7), y = rng.between(3, 6);
					const steps = 3 + st * 2;
					for (let k = 0; k < steps; k++) {
						if (inRock(x, y)) ctx.fillRect(x * RP, y * RP, RP, RP);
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
		// moneda que vale varias (niveles avanzados): la misma de frente, con halo dorado y un destello
		this.canvasTex("coinBig", 36, 36, ctx => {
			const g = ctx.createRadialGradient(18, 18, 6, 18, 18, 18);
			g.addColorStop(0, "rgba(255,230,120,0.85)"); g.addColorStop(0.6, "rgba(255,200,60,0.35)"); g.addColorStop(1, "rgba(255,190,40,0)");
			ctx.fillStyle = g; ctx.fillRect(0, 0, 36, 36);
			ctx.drawImage(this.textures.get("coin").getSourceImage() as CanvasImageSource, 6, 6);
			ctx.fillStyle = "#ffffff";       // destello en cruz arriba a la derecha
			ctx.fillRect(27, 3, 2, 8); ctx.fillRect(24, 6, 8, 2);
		});
		// chispa de energía que viaja de la fusión a la palanca: núcleo blanco y halo celeste
		// placa de acero de las rocas blindadas (pixel de 4 px, remaches a los lados)
		this.canvasTex("hardPlate", 208, 48, ctx => {
			const px = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x * 4, y * 4, w * 4, h * 4); };
			px(1, 0, 50, 12, "#14181f"); px(0, 1, 52, 10, "#14181f");
			px(1, 1, 50, 10, "#7d8ba0"); px(1, 1, 50, 2, "#c4d0e0"); px(1, 9, 50, 2, "#4b5668");
			for (let x = 12; x < 40; x += 8) { px(x, 4, 4, 4, "#f2b632"); px(x + 4, 4, 4, 4, "#2a2f38"); }
			for (const x of [4, 45]) { px(x, 4, 3, 4, "#14181f"); px(x, 4, 2, 3, "#e6edf6"); }
		});
		this.canvasTex("leverSpark", 56, 56, ctx => {
			const g = ctx.createRadialGradient(28, 28, 0, 28, 28, 28);
			g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.22, "rgba(200,250,255,1)");
			g.addColorStop(0.5, "rgba(80,220,255,0.55)"); g.addColorStop(1, "rgba(40,180,255,0)");
			ctx.fillStyle = g; ctx.fillRect(0, 0, 56, 56);
		}, false);
		this.canvasTex("powerIcon", 44, 44, ctx => {
			ctx.lineCap = "round";
			for (const [c, lw] of [["#5c120c", 11], ["#ffffff", 6]] as [string, number][]) {
				ctx.strokeStyle = c; ctx.lineWidth = lw;
				ctx.beginPath(); ctx.arc(22, 24, 14, -Math.PI / 2 + 0.75, -Math.PI / 2 - 0.75 + Math.PI * 2); ctx.stroke();
				ctx.beginPath(); ctx.moveTo(22, 6); ctx.lineTo(22, 22); ctx.stroke();
			}
		}, false);
		this.canvasTex("weakSpot", 64, 64, ctx => {
			const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
			g.addColorStop(0, "rgba(255,250,215,1)"); g.addColorStop(0.35, "rgba(255,190,60,0.7)"); g.addColorStop(1, "rgba(255,110,20,0)");
			ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
			ctx.lineJoin = "round"; ctx.lineCap = "round";
			const arms = [[[32, 32], [26, 22], [29, 14], [24, 5]], [[32, 32], [41, 27], [48, 31], [58, 24]],
				[[32, 32], [36, 42], [31, 50], [35, 60]], [[32, 32], [22, 36], [13, 33], [5, 38]]];
			for (const [c, lw] of [["rgba(120,40,0,0.85)", 7], ["#fffbe8", 3]] as [string, number][]) {
				ctx.strokeStyle = c; ctx.lineWidth = lw;
				for (const a of arms) { ctx.beginPath(); a.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
			}
		}, false);
		this.canvasTex("tapHand", 56, 56, ctx => {
			const rows = [".....oo.......", "....owwo......", "....owwo......", "....owwo......", "....owwooo....", "....owwowwooo.",
				".oo.owwowwowwo", "owwoowwwwwwwwo", "owwwowwwwwwwwo", ".owwwwwwwwwwwo", "..owwwwwwwwwwo", "...owwwwwwwwo.", "....owwwwwwo..", "....oooooooo.."];
			rows.forEach((row, y) => [...row].forEach((ch, x) => {
				if (ch === ".") return;
				ctx.fillStyle = ch === "o" ? "#1a1a1a" : "#ffffff"; ctx.fillRect(x * 4, y * 4, 4, 4);
			}));
		});
		// gema de reparación: esmeralda octogonal con una llave blanca
		this.canvasTex("repairGem", 48, 48, ctx => {
			const oct = (r: number) => { ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4; ctx[k ? "lineTo" : "moveTo"](24 + Math.cos(a) * r, 24 + Math.sin(a) * r); } ctx.closePath(); };
			oct(23); ctx.fillStyle = "#0b3a1a"; ctx.fill();
			oct(20); ctx.fillStyle = "#1d8a3e"; ctx.fill();
			ctx.save(); oct(20); ctx.clip();
			ctx.fillStyle = "#2fbf5a"; ctx.fillRect(4, 4, 40, 34);
			ctx.fillStyle = "#8ff0a0"; ctx.beginPath(); ctx.moveTo(4, 4); ctx.lineTo(30, 4); ctx.lineTo(4, 30); ctx.closePath(); ctx.fill();
			ctx.restore();
			const wrench = (c: string, w: number, head: number, tail: number) => {
				ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = "round";
				ctx.beginPath(); ctx.moveTo(14, 34); ctx.lineTo(29, 19); ctx.stroke();
				ctx.fillStyle = c; ctx.beginPath(); ctx.arc(31, 17, head, 0, Math.PI * 2); ctx.fill();
				ctx.beginPath(); ctx.arc(14, 34, tail, 0, Math.PI * 2); ctx.fill();
			};
			wrench("#0b3a1a", 10, 10, 7); wrench("#ffffff", 6, 7, 4.5);
			ctx.fillStyle = "#2fbf5a"; ctx.save(); ctx.translate(31, 17); ctx.rotate(-Math.PI / 4); ctx.fillRect(-3, -10, 6, 8); ctx.restore();   // boca de la llave
			ctx.fillStyle = "#2fbf5a"; ctx.beginPath(); ctx.arc(14, 34, 2, 0, Math.PI * 2); ctx.fill();
		}, false);
		// gema de reparación de broca dibujada (respaldo si falta el arte de Pat bitRepairGemArt)
		const drawBit = (ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) => {
			const tri = () => { ctx.beginPath(); ctx.moveTo(cx - 10 * s, cy - 11 * s); ctx.lineTo(cx + 10 * s, cy - 11 * s); ctx.lineTo(cx, cy + 13 * s); ctx.closePath(); };
			ctx.lineJoin = "round"; ctx.lineWidth = 5 * s; ctx.strokeStyle = "#2a1404"; tri(); ctx.stroke();
			ctx.fillStyle = "#e8edf3"; tri(); ctx.fill();
			ctx.fillStyle = "#8a929c";
			for (let k = 0; k < 3; k++) { const y = cy - 7 * s + k * 6 * s, w = (8 - k * 2.6) * s; ctx.fillRect(cx - w, y, w * 2, 2 * s); }
			ctx.fillStyle = "#2a1404"; ctx.fillRect(cx - 12 * s, cy - 15 * s, 24 * s, 5 * s);
			ctx.fillStyle = "#c9ced6"; ctx.fillRect(cx - 10.5 * s, cy - 14 * s, 21 * s, 3 * s);
		};
		this.canvasTex("bitRepairGem", 48, 48, ctx => {
			const oct = (r: number) => { ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4; ctx[k ? "lineTo" : "moveTo"](24 + Math.cos(a) * r, 24 + Math.sin(a) * r); } ctx.closePath(); };
			oct(23); ctx.fillStyle = "#3a1a04"; ctx.fill();
			oct(20); ctx.fillStyle = "#c8601a"; ctx.fill();
			ctx.save(); oct(20); ctx.clip();
			ctx.fillStyle = "#f28a2a"; ctx.fillRect(4, 4, 40, 34);
			ctx.fillStyle = "#ffd29a"; ctx.beginPath(); ctx.moveTo(4, 4); ctx.lineTo(30, 4); ctx.lineTo(4, 30); ctx.closePath(); ctx.fill();
			ctx.restore();
			drawBit(ctx, 24, 25, 1);
		}, false);
		// broquita que sale al reventar la gema de broca y vuela a su barra
		this.canvasTex("bitIcon", 40, 40, ctx => drawBit(ctx, 20, 21, 1.2), false);
		// llave de tuerca (sale al reventar la gema de reparación)
		this.canvasTex("wrenchIcon", 40, 40, ctx => {
			const wrench = (c: string, w: number, head: number, tail: number) => {
				ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = "round";
				ctx.beginPath(); ctx.moveTo(9, 31); ctx.lineTo(25, 15); ctx.stroke();
				ctx.fillStyle = c; ctx.beginPath(); ctx.arc(28, 12, head, 0, Math.PI * 2); ctx.fill();
				ctx.beginPath(); ctx.arc(9, 31, tail, 0, Math.PI * 2); ctx.fill();
			};
			wrench("#0b3a1a", 11, 11, 8); wrench("#e8edf3", 7, 8, 5);
			ctx.save(); ctx.translate(28, 12); ctx.rotate(-Math.PI / 4); ctx.clearRect(-3.5, -12, 7, 9); ctx.restore();   // boca de la llave
			ctx.fillStyle = "#0b3a1a"; ctx.beginPath(); ctx.arc(9, 31, 2.2, 0, Math.PI * 2); ctx.fill();
		}, false);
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
		// modificadores
		const modBase = (ctx: CanvasRenderingContext2D, edge: string) => {
			ctx.fillStyle = "#0a0e14"; ctx.beginPath(); ctx.arc(28, 28, 26, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = "#1b2636"; ctx.beginPath(); ctx.arc(28, 28, 22, 0, Math.PI * 2); ctx.fill();
			ctx.strokeStyle = edge; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(28, 28, 23, 0, Math.PI * 2); ctx.stroke();
		};
		const poly = (ctx: CanvasRenderingContext2D, pts: number[], fill: string, line = "#0a0e14") => {
			ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
			for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
			ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = line; ctx.lineWidth = 2.5; ctx.stroke();
		};
		this.canvasTex("modRayo", 56, 56, ctx => {
			modBase(ctx, "#7ff6ff");
			poly(ctx, [32, 8, 16, 31, 26, 31, 21, 48, 40, 23, 29, 23], "#ffe14d");
			poly(ctx, [30, 13, 21, 27, 25, 27], "#fff7c2", "#fff7c2");
		}, false);
		this.canvasTex("modBomba", 56, 56, ctx => {
			modBase(ctx, "#ff9f43");
			ctx.fillStyle = "#0a0e14"; ctx.beginPath(); ctx.arc(26, 32, 14, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = "#3a3f4c"; ctx.beginPath(); ctx.arc(26, 32, 12, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = "#8a93a6"; ctx.beginPath(); ctx.arc(21, 27, 4, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = "#6b6f7a"; ctx.fillRect(31, 15, 7, 7);
			ctx.strokeStyle = "#c99a2e"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(35, 15); ctx.quadraticCurveTo(38, 8, 43, 10); ctx.stroke();
			poly(ctx, [44, 4, 46, 9, 51, 10, 46, 12, 44, 17, 42, 12, 37, 10, 42, 9], "#ffd23f", "#ff6b2e");
		}, false);
		this.canvasTex("modBroca", 56, 56, ctx => {
			modBase(ctx, "#9dff6b");
			poly(ctx, [14, 14, 42, 14, 42, 20, 14, 20], "#a9bccf");
			poly(ctx, [15, 20, 41, 20, 28, 49], "#c8fbff");
			ctx.strokeStyle = "#5fc7d9"; ctx.lineWidth = 3;
			for (const [a, b, c, d] of [[18, 26, 36, 22], [21, 33, 35, 30], [24, 40, 32, 38]]) { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); }
			poly(ctx, [24, 22, 28, 22, 26, 30], "#ffffff", "#ffffff");
		}, false);
		this.canvasTex("modCambio", 56, 56, ctx => {
			modBase(ctx, "#ff7ae0");
			// dos gemas distintas y el rayo que convierte una en otra
			const gem = (x: number, y: number, c: string, hi: string) => {
				poly(ctx, [x, y - 12, x + 10, y, x, y + 12, x - 10, y], c);
				poly(ctx, [x, y - 8, x + 4, y - 2, x - 4, y - 2], hi, hi);
			};
			gem(17, 30, "#2fd0c0", "#b8fff4");
			gem(39, 30, "#ff8a2b", "#ffd9a8");
			poly(ctx, [33, 10, 20, 32, 27, 32, 22, 49, 37, 26, 30, 26], "#ffe14d");
		}, false);
		GEM_TYPES.forEach((g, i) => {
			// gema final (Diamante): distinta a las demás porque sirve para cargar el láser; sin engarce de era
			if (i === FINAL_GEM) this.canvasTex(gemKey(i), 66, 66, ctx => paintFinalGem(ctx, finalGemColor(this.world)), true);
			else this.canvasTex(gemKey(i), 66, 66, ctx => this.paintGem(ctx, g, gemSet), true);
		});
		this.buildCrusherTextures();   // pixel art: filtro nearest
	}

	/**
	 * Silueta de una gema rasterizada en una rejilla S×S: distancia al borde de cada píxel (-1 = fuera),
	 * centro de masa y distancia máxima. `inner` < 1 achica la piedra (engarzadas).
	 */
	private gemSilhouette(g: GemType, S: number, inner: number) {
		const small = document.createElement("canvas");
		small.width = S; small.height = S;
		const ctx = small.getContext("2d")!;
		ctx.translate(S / 2, S / 2);
		ctx.scale(S / 64 * inner, S / 64 * inner);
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

		path();
		ctx.fillStyle = "#000"; ctx.fill();
		const data = ctx.getImageData(0, 0, S, S).data;
		const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < S && y < S && data[(y * S + x) * 4 + 3] > 110;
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
		let maxD = 0, cx = 0, cy = 0, n = 0;
		for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
			if (dist[y][x] < 0) continue;
			maxD = Math.max(maxD, dist[y][x]); cx += x; cy += y; n++;
		}
		return { dist, maxD, cx: cx / n, cy: cy / n };
	}

	/**
	 * Gema en pixel art tallado, al estilo del arte de Pat (gema turquesa): contorno muy oscuro, facetas planas
	 * con luz desde arriba-izquierda, aristas como líneas CLARAS de 1 px, mesa central y destellos en cruz.
	 * Se pinta a 66×66 (1 px = 1 px de textura). Las gemas con forma "diamond" usan el arte de Pat
	 * (gemArtDiamond, recoloreado por tipo). El engarce se sigue dibujando sobre la rejilla de 33×33.
	 */
	private paintGem(out: CanvasRenderingContext2D, g: GemType, setting = 0) {
		const inner = setting ? 0.8 : 1;
		if (g.shape === "diamond" && this.textures.exists("gemArtDiamond")) this.paintGemArt(out, g, inner);
		else this.paintStone(out, g, inner);
		if (setting) {
			const lo = this.gemSilhouette(g, 33, inner);
			this.paintSetting(out, lo.dist, lo.cx, lo.cy, 33, 2, setting);
		}
	}

	/** Arte de Pat recoloreado: cada píxel conserva su luz relativa al tono medio de la gema original. */
	private paintGemArt(out: CanvasRenderingContext2D, g: GemType, inner: number) {
		const src = this.textures.get("gemArtDiamond").getSourceImage() as HTMLImageElement | HTMLCanvasElement;
		const w = src.width, h = src.height;
		const c = document.createElement("canvas"); c.width = w; c.height = h;
		const cx = c.getContext("2d")!;
		cx.drawImage(src, 0, 0);
		const img = cx.getImageData(0, 0, w, h), d = img.data;
		const BASE = 0x3cc8c8;   // turquesa medio del arte original
		const lum = (r: number, gg: number, b: number) => r * 0.3 + gg * 0.59 + b * 0.11;
		const baseL = lum((BASE >> 16) & 255, (BASE >> 8) & 255, BASE & 255);
		const keep = g.name === "Cuarzo";   // la de Pat tal cual
		if (!keep) for (let i = 0; i < d.length; i += 4) {
			if (d[i + 3] === 0) continue;
			const f = lum(d[i], d[i + 1], d[i + 2]) / baseL;
			const col = f > 1.35 ? shade(0xffffff, 0.75 + f * 0.17) : shade(g.color, f);
			// las luces muy claras se mezclan hacia blanco (brillos), el resto toma el color del tipo
			const mix = Math.max(0, Math.min(1, (f - 1.2) / 0.6));
			const tc = shade(g.color, f);
			d[i] = Math.round(((tc >> 16) & 255) * (1 - mix) + ((col >> 16) & 255) * mix);
			d[i + 1] = Math.round(((tc >> 8) & 255) * (1 - mix) + ((col >> 8) & 255) * mix);
			d[i + 2] = Math.round((tc & 255) * (1 - mix) + (col & 255) * mix);
		}
		cx.putImageData(img, 0, 0);
		out.imageSmoothingEnabled = false;
		const k = inner === 1 ? 1 : Math.round(Math.max(w, h) * inner) / Math.max(w, h);   // 1:1 para que el pixel art quede nítido
		const dw = Math.round(w * k), dh = Math.round(h * k);
		out.drawImage(c, Math.round((66 - dw) / 2), Math.round((66 - dh) / 2), dw, dh);
	}

	private paintStone(out: CanvasRenderingContext2D, g: GemType, inner: number) {
		const S = 66;
		const { dist, maxD, cx, cy } = this.gemSilhouette(g, S, inner);
		const tableD = maxD >= 9 ? Math.max(5, Math.round(maxD * 0.58)) : 99;   // a partir de aquí es "mesa"
		// las gemas muy claras (Perla, Ópalo, Diamante) bajan un poco el tono base para que las facetas se lean
		const L = ((g.color >> 16) & 255) * 0.3 + ((g.color >> 8) & 255) * 0.59 + (g.color & 255) * 0.11;
		const base = L > 190 ? shade(g.color, 0.74) : g.color;
		const col = (f: number) => css(shade(base, f));
		const outline = css(shade(base, 0.22));
		const px = (x: number, y: number, c: string) => { out.fillStyle = c; out.fillRect(x, y, 1, 1); };
		const sector = (x: number, y: number) => Math.round(Math.atan2(y - cy, x - cx) / (Math.PI / 4));
		const lightOf = (sec: number) => { const sa = sec * (Math.PI / 4); return -(Math.cos(sa) * 0.62 + Math.sin(sa) * 0.78); };
		const faceF = (l: number) => l > 0.6 ? 1.42 : l > 0.2 ? 1.2 : l > -0.2 ? 1.0 : l > -0.6 ? 0.8 : 0.64;
		for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
			const d = dist[y][x];
			if (d < 0) continue;
			if (d === 0) { px(x, y, outline); continue; }
			const rim = ((x - cx) * 0.62 + (y - cy) * 0.78) / Math.max(1, maxD);   // -1 arriba-izq … 1 abajo-der
			if (d >= tableD) {
				// mesa: casi plana, un poco más clara arriba-izquierda (como la de Pat)
				px(x, y, col(rim < -0.25 ? 1.3 : rim < 0.15 ? 1.17 : 1.06));
				continue;
			}
			if (d === tableD - 1) { px(x, y, col(1.75)); continue; }   // arista clara alrededor de la mesa
			px(x, y, col(faceF(lightOf(sector(x, y)))));
			// filo interior: claro arriba-izquierda, oscuro abajo-derecha
			if (d === 1) px(x, y, col(rim < -0.1 ? 1.65 : rim > 0.25 ? 0.5 : faceF(lightOf(sector(x, y)))));
		}
		// aristas entre facetas de la corona: líneas claras de 1 px (en el arte de Pat las aristas brillan)
		for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
			const d = dist[y][x];
			if (d <= 1 || d >= tableD - 1) continue;
			if (sector(x, y) !== sector(x + 1, y + 1)) px(x, y, col(lightOf(sector(x, y)) > -0.2 ? 1.6 : 1.3));
		}
		// destellos en cruz sobre la mesa (o sobre la piedra si es chica)
		const R = Math.max(3, maxD);
		const star = (sx: number, sy: number, arm: number) => {
			sx = Math.round(sx); sy = Math.round(sy);
			if (!(dist[sy]?.[sx] >= 2)) return;
			px(sx, sy, "#ffffff");
			for (let k = 1; k <= arm; k++) {
				const a = k === arm ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.85)";
				for (const [ox, oy] of [[k, 0], [-k, 0], [0, k], [0, -k]]) if (dist[sy + oy]?.[sx + ox] >= 1) px(sx + ox, sy + oy, a);
			}
		};
		star(cx - R * 0.45, cy - R * 0.4, 3);
		star(cx + R * 0.4, cy + R * 0.3, 2);
		const dot = (x: number, y: number) => { x = Math.round(x); y = Math.round(y); if (dist[y]?.[x] >= 2) px(x, y, "rgba(255,255,255,0.7)"); };
		dot(cx + R * 0.15, cy - R * 0.55); dot(cx - R * 0.6, cy + R * 0.2); dot(cx + R * 0.05, cy + R * 0.1);
	}

	/** Engarce en pixel art alrededor de una gema ya pintada (rejilla S×S de P px): aro de metal, garras y adornos. */
	private paintSetting(out: CanvasRenderingContext2D, dist: number[][], cx: number, cy: number, S: number, P: number, kind: number) {
		const st = SETTINGS[kind];
		const [dk, md, lt, hi] = st.metal;
		const candy = kind >= 5;   // Marshmallow / Cake: sin garras de metal, contorno de color
		const LINE = kind === 5 ? 0x6a2a4e : kind === 6 ? 0x24100a : 0x0a0e14;
		const px = (x: number, y: number, c: number, a = 1) => {
			if (x < 0 || y < 0 || x >= S || y >= S) return;
			out.globalAlpha = a; out.fillStyle = css(c); out.fillRect(x * P, y * P, P, P); out.globalAlpha = 1;
		};
		// distancia hacia afuera de la piedra (8 vecinos: aro parejo)
		const od: number[][] = dist.map(row => row.map(d => d >= 0 ? 0 : Infinity));
		const q: [number, number][] = [];
		for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (od[y][x] === 0) q.push([x, y]);
		for (let k = 0; k < q.length; k++) {
			const [x, y] = q[k];
			for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
				const nx = x + dx, ny = y + dy;
				if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
				if (od[ny][nx] > od[y][x] + 1) { od[ny][nx] = od[y][x] + 1; q.push([nx, ny]); }
			}
		}
		const O = (x: number, y: number) => (x < 0 || y < 0 || x >= S || y >= S) ? Infinity : od[y][x];
		// luz desde arriba-izquierda, como la piedra
		const light = (x: number, y: number) => { const dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy) || 1; return -(dx * 0.62 + dy * 0.78) / l; };
		const metal = (l: number) => l > 0.55 ? lt : l > -0.3 ? md : dk;
		// recorre un rayo desde el centro hasta el primer píxel que cumple `ok`
		const ray = (deg: number, ok: (x: number, y: number) => boolean): [number, number] | null => {
			const a = deg * Math.PI / 180;
			for (let t = 0; t < S; t += 0.5) {
				const x = Math.round(cx + Math.cos(a) * t), y = Math.round(cy + Math.sin(a) * t);
				if (x < 0 || y < 0 || x >= S || y >= S) return null;
				if (ok(x, y)) return [x, y];
			}
			return null;
		};

		// 1) aro: 2 píxeles de metal + contorno
		// Cake: la crema cubre la mitad de arriba del aro y chorrea en algunas columnas
		const frosted = (x: number, y: number) => y <= cy - 3 + ((x * 7) % 5 === 0 ? 5 : (x * 3) % 4 === 1 ? 2 : 0);
		for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
			const o = od[y][x], l = light(x, y);
			if (o === 3) { px(x, y, LINE); continue; }
			if (o !== 1 && o !== 2) continue;
			if (kind === 5) {
				// Marshmallow: aro trenzado de malvavisco rosa y blanco
				const white = ((x + y) >> 1) % 2 === 0;
				px(x, y, white ? (l > -0.4 ? lt : md) : (l > 0.2 ? md : dk));
				if (o === 2 && white && l > 0.6) px(x, y, hi);
			} else if (kind === 6) {
				// Cake: bizcocho de chocolate con crema por encima
				if (frosted(x, y)) px(x, y, o === 2 && l > 0.5 ? hi : lt);
				else px(x, y, l > 0.2 ? md : dk);
			} else if (o === 1) px(x, y, l > 0.2 ? md : dk);
			else px(x, y, l > 0.85 ? hi : metal(l));
		}
		// sombra bajo la crema (Cake): un píxel más oscuro donde termina cada chorreado
		if (kind === 6) for (let y = 1; y < S; y++) for (let x = 0; x < S; x++) {
			const o = od[y][x];
			if ((o === 1 || o === 2) && !frosted(x, y) && frosted(x, y - 1) && (od[y - 1][x] === 1 || od[y - 1][x] === 2)) px(x, y, 0xc8a882);
		}
		// 2) adornos de cada engarce (por fuera del aro)
		const spike = (deg: number, len: number, tip: number) => {
			const a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
			const start = ray(deg, (x, y) => O(x, y) >= 2);
			if (!start) return;
			for (let s = 0; s <= len; s++) {
				const x = Math.round(start[0] + ca * s), y = Math.round(start[1] + sa * s);
				const wide = s < len - 1;
				if (wide) for (const [ox, oy] of [[-sa, ca], [sa, -ca]]) {
					const wx = Math.round(x + ox), wy = Math.round(y + oy);
					if (O(wx, wy) >= 3) px(wx, wy, light(wx, wy) > 0 ? lt : dk);
				}
				px(x, y, s === len ? tip : metal(light(x, y) + 0.3));
			}
		};
		if (kind === 2) {
			// Oro: corona de tres puntas arriba
			for (const d of [-115, -90, -65]) spike(d, d === -90 ? 2 : 1, hi);
		} else if (kind === 3) {
			// Obsidiana: esquirlas afiladas alrededor y runas que brillan en el aro
			for (const d of [-90, -30, 30, 90, 150, 210]) spike(d, 2, st.glow);
			for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (od[y][x] === 2 && (x * 7 + y * 13) % 6 === 0) px(x, y, st.glow);
		} else if (kind === 5) {
			// Marshmallow: cuatro malvaviscos esponjosos en las diagonales
			for (const d of [-135, -45, 45, 135]) {
				const a = d * Math.PI / 180;
				const p = ray(d, (x, y) => O(x, y) >= 3);
				if (!p) continue;
				const mx = p[0] + Math.round(Math.cos(a) * 1.5), my = p[1] + Math.round(Math.sin(a) * 1.5);
				for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
					const r = dx * dx + dy * dy;
					if (r > 5) continue;
					const x = mx + dx, y = my + dy;
					if (O(x, y) < 3) continue;
					px(x, y, r >= 4 ? LINE : dx + dy >= 1 ? md : lt);
				}
				px(mx - 1, my - 1, hi);
			}
		} else if (kind === 6) {
			// Cake: chispitas de colores en el chocolate y una cereza arriba
			const SPRINKLE = [0xff5a8a, 0x5ad0ff, 0xffd84a, 0x7ce07c, 0xb08cff];
			for (let y = 0; y < S; y++) for (let x = 0; x < S; x++)
				if (od[y][x] === 2 && !frosted(x, y) && (x * 5 + y * 3) % 5 === 0) px(x, y, SPRINKLE[(x + y * 2) % SPRINKLE.length]);
			const top = ray(-90, (x, y) => O(x, y) >= 3);
			if (top) {
				const [chx, chy] = [top[0], top[1] - 1];
				for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
					const r = dx * dx + dy * dy;
					if (r > 5) continue;
					px(chx + dx, chy + dy, r >= 4 ? LINE : dx + dy >= 1 ? 0xb0182e : st.glow);
				}
				px(chx - 1, chy - 1, 0xffffff);
				px(chx + 1, chy - 3, 0x3c7a2c); px(chx + 2, chy - 4, 0x3c7a2c);   // rabito
			}
		} else if (kind === 4) {
			// Estelar: destellos en las diagonales y polvo de estrellas en el aro
			for (const d of [-135, -45, 45, 135]) {
				const p = ray(d, (x, y) => O(x, y) >= 4);
				if (!p) continue;
				const [x, y] = [p[0] + Math.round(Math.cos(d * Math.PI / 180)), p[1] + Math.round(Math.sin(d * Math.PI / 180))];
				for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) px(x + ox, y + oy, st.glow, 0.85);
				px(x, y, 0xffffff);
			}
			for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (od[y][x] === 2 && (x * 5 + y * 11) % 7 === 0) px(x, y, hi);
		}
		// 3) garras que sujetan la piedra (montadas sobre el borde de la piedra)
		const claws = candy ? [] : kind === 1 || kind === 2 ? [-135, -45, 45, 135] : [-90, 0, 90, 180];
		for (const d of claws) {
			const e = ray(d, (x, y) => O(x, y) >= 1);
			if (!e) continue;
			const a = d * Math.PI / 180;
			const ex = Math.round(e[0] - Math.cos(a)), ey = Math.round(e[1] - Math.sin(a));   // un píxel dentro de la piedra
			// garra chica: punta clara sobre la piedra, base de metal y sombra hacia adentro
			const ix = Math.round(ex - Math.cos(a)), iy = Math.round(ey - Math.sin(a));
			if (O(ix, iy) === 0) px(ix, iy, LINE, 0.7);
			px(ex, ey, hi);
			px(e[0], e[1], lt);
			const pxp = Math.round(-Math.sin(a)), pyp = Math.round(Math.cos(a));
			px(e[0] + pxp, e[1] + pyp, md); px(e[0] - pxp, e[1] - pyp, md);
		}
		// 4) Acero: remaches en los ejes del aro
		if (kind === 1) for (const d of [-90, 0, 90, 180]) {
			const p = ray(d, (x, y) => O(x, y) === 2);
			if (p) { px(p[0], p[1], hi); }
		}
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
		// era Estelar: estrellas sueltas (y alguna en cruz) sobre la capa, como mirar el espacio
		const STARS = [0xffffff, 0xcfeeff, 0xfff0c0, 0xe4d8ff];
		const paintStars = (ctx: CanvasRenderingContext2D, ox: number, rng: Phaser.Math.RandomDataGenerator, band: Band) => {
			const n = rng.between(1, 3);
			for (let k = 0; k < n; k++) {
				const x = rng.between(1, N - 2), y = rng.between(1, N - 2), c = STARS[rng.between(0, STARS.length - 1)];
				if (rng.frac() < 0.2) {
					dot(ctx, ox, x - 1, y, band.light); dot(ctx, ox, x + 1, y, band.light);
					dot(ctx, ox, x, y - 1, band.light); dot(ctx, ox, x, y + 1, band.light);
				}
				dot(ctx, ox, x, y, rng.frac() < 0.5 ? c : shade(c, 0.7));
			}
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
			if (surfaceSpace) paintStars(ctx, ox, rng, band);
		};
		const tunnelColor = (band: Band) => shade(band.dark, 0.45);
		const tunnelPx = (ctx: CanvasRenderingContext2D, ox: number, x: number, y: number, band: Band, rng: Phaser.Math.RandomDataGenerator) => {
			const base = tunnelColor(band);
			let c = rng.frac() < 0.07 ? shade(band.dark, 0.65) : base;
			if (x === 2 || x === 7) c = shade(base, 0.75);
			if (surfaceSpace && rng.frac() < 0.025) c = shade(band.light, 0.8);   // estrellas lejanas en el fondo del túnel
			dot(ctx, ox, x, y, c);
		};

		const ids: TileIds = { grass: 0, solid: [], trans: [], tunC: [], tunL: [], tunR: [] };
		ids.grass = add((ctx, ox) => {
			paintSolid(ctx, ox, BANDS[0], "grass");
			const rng = new Phaser.Math.RandomDataGenerator(["grass-top"]);
			for (let x = 0; x < N; x++) {
				const h = 2 + (rng.frac() < 0.4 ? 1 : 0);
				for (let y = 0; y <= h; y++) dot(ctx, ox, x, y, y === 0 ? surfaceTop[0] : y === h ? surfaceTop[2] : surfaceTop[1]);
			}
			if (surfaceSprinkles) {   // pastel: chispitas de colores sobre la crema
				const SPRINKLE = [0xff5a8a, 0x5ad0ff, 0xffd84a, 0x7ce07c, 0xb08cff];
				for (let k = 0; k < 3; k++) dot(ctx, ox, rng.between(0, N - 1), rng.between(1, 2), SPRINKLE[rng.between(0, SPRINKLE.length - 1)]);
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
