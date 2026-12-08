// Las escenas generadas por Phaser Editor usan `Phaser` como global.
// El build ESM de Phaser 4 no lo expone, así que lo hacemos aquí.
// Este import debe ir PRIMERO en index.ts.
import * as Phaser from "phaser";
(window as any).Phaser = Phaser;
