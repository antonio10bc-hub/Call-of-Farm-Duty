// La paleta maestra del juego (docs/art-bible.md, §1): 32 colores con su papel. Todo color base nuevo
// (materiales, partículas, UI, color script) sale de aquí. Los colores de los patos son la única
// excepción (contenido que se colecciona) y #ffffff solo se usa en fogonazos y destellos.
export const PAL = {
    ink: 0x2a1a0e,          // contorno, texto; lo más oscuro (nunca negro)
    umber: 0x5a3a22,        // sombra de madera y tierra, sombra de contacto de día
    woodDark: 0x6a4524,
    wood: 0x9a6a3a,
    soil: 0x8a5a34,
    path: 0xd9b77a,
    kraft: 0xecd8a8,
    cream: 0xfff3d6,
    white: 0xf6f3ea,        // blanco de material (lana, nubes)
    stone: 0x9a948a,
    slate: 0x4a4a54,
    gunmetal: 0x34373e,
    leaf: 0x3d9a34,
    grassShade: 0x5a9e32,
    grass: 0x8fd45a,
    grassLight: 0xb6e070,
    nightDeep: 0x1e2a5a,
    night: 0x3a4880,
    water: 0x3a6ab8,
    sky: 0x9fdcff,
    horizon: 0xd8f2ff,
    barn: 0xc8402e,
    coral: 0xf07a5a,
    orange: 0xe8902a,
    harvest: 0xe8b830,
    gold: 0xffd23f,         // recompensa
    pink: 0xff8fb0,
    alien: 0x7dff4a,        // peligro: solo los alienígenas
    ufo: 0x5af0ff,
    alienMagenta: 0xff7ae0,
    violet: 0x9a5ae8,
    flash: 0xffffff,        // solo VFX
};
