import * as THREE from 'three';
import { box, toon, outline, OUTLINE, bakeRigid, glow } from '../render/materials.js';
import { ContactShadows } from '../render/ContactShadows.js';
import { animalLife, startle } from '../render/animalLife.js';
import { vegetation } from '../render/foliage.js';
import { Settings } from '../core/Settings.js';
import { PAL } from '../content/palette.js';
// Ruido de baja frecuencia (manchas de hierba de unas 10 casillas): suave entre los puntos de una rejilla
const vnoise = (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, s = (t) => t * t * (3 - 2 * t);
    const a = hash(xi, zi, 31), b = hash(xi + 1, zi, 31), c = hash(xi, zi + 1, 31), d = hash(xi + 1, zi + 1, 31);
    return (a + (b - a) * s(fx)) * (1 - s(fz)) + (c + (d - c) * s(fx)) * s(fz);
};
const _m1 = new THREE.Color(), _m2 = new THREE.Color();
const mixHex = (a, b, k) => _m1.setHex(a).lerp(_m2.setHex(b), k).getHex();
// La hierba a manchas (también la del valle, fuera de las parcelas: Scenery)
export function grassPatch(x, z, col) {
    if (!(Settings.art && Settings.artGround)) return col;
    const n = vnoise(x / 11, z / 11) * 0.7 + vnoise(x / 4.5 + 40, z / 4.5) * 0.3;
    return n < 0.36 ? mixHex(col, PAL.grassShade, 0.4) : n > 0.66 ? mixHex(col, PAL.grassLight, 0.3) : col;
}
// El agua: a manchas grandes y sueltas de dos tonos (con AGUA quitado en DEBUG, a cuadros como antes)
export function waterPatch(x, z, chk) {
    if (!(Settings.art && Settings.artWater)) return chk ? 0x4aa8e0 : 0x3f98d4;
    const n = vnoise(x / 14 + 7, z / 14) * 0.65 + vnoise(x / 5 + 90, z / 5) * 0.35;
    return n > 0.6 ? 0x4aa8e0 : 0x3f98d4;
}
import { buildScenery, updateScenery, onPathWorld } from './Scenery.js';
import { G, GN, cellX, cellZ, hash, regionAt, groundAt } from './valley.js';
import { easeOutBack } from '../core/math.js';
import { STRUCTURES, Turret, Sandbags, LandPost } from '../render/structures.js';
import { Plot } from '../render/props.js';
import { Village, villageGeometry, furrowHalf } from '../render/merchants.js';
import { VILLAGE, pavedIn, TOWN } from '../content/merchants.js';
import { WishingWell } from '../render/well.js';
import { Compound } from '../render/compound.js';
import { Life } from './Life.js';
import { Extras } from './Extras.js';
import { MERCHANT } from '../content/merchant.js';
import { junkyard, barrelParts, JUNK } from '../render/junk.js';
import { CROPS } from '../content/crops.js';
import { buildCow, animateCow } from '../render/cow.js';
import { buildSheep, animateSheep } from '../render/sheep.js';
import { buildPig, animatePig } from '../render/pig.js';
import { buildFish, animateFish } from '../render/fish.js';
import { buildChicken, animateChicken } from '../render/chicken.js';
import { buildGoat, animateGoat } from '../render/goat.js';
import { buildHorse, animateHorse } from '../render/horse.js';
import { BARNYARD, SLOTS, BarnPiece } from '../render/barnyard.js';
// Cómo se reparte el rodeo alrededor de su pista, como un rancho (en el orden de BARNYARD.tomato):
// los establos en fila al fondo (arriba en pantalla), con las puertas hacia la pista y a la vista,
// el abrevadero y el corral a los extremos de la fila y el molino detrás; a la derecha, la grada
// mirando a la pista, y delante el cartel de la entrada. side: el lado (0 al fondo, 1 a la
// derecha, 2 delante); t: a lo largo de la fila; out: lo que se aparta de la pista además de su tamaño
const RODEO_LAYOUT = [
    { side: 0, t: 6.4, out: 0 },    // abrevadero y paja
    { side: 0, t: 3.0, out: 0 },    // el establo pequeño
    { side: 2, t: 0, out: 0.4 },    // el cartel de la entrada
    { side: 0, t: -2.4, out: 0 },   // el establo grande
    { side: 1, t: 0, out: 0.2 },    // la grada
    { side: 0, t: 0.6, out: 4.0 },  // el molino, detrás de los establos
    { side: 0, t: -7.0, out: 0 },   // el corral con su abrevadero
];
const RODEO_SIDES = [(5 * Math.PI) / 4, -Math.PI / 4, Math.PI / 4];
// La forma de la pista: lo que se aleja o se acerca al centro en cada ángulo (siempre suave)
const RING_SHAPE = (a) => 1 + 0.12 * Math.sin(2 * a + 0.9) + 0.1 * Math.sin(3 * a + 2.1) + 0.04 * Math.sin(5 * a + 0.4);
// Los prados de vacas, ovejas y gallinas, como una granja de verdad: todo junto en el centro de su
// parcela (alrededor de un patio, donde está el cartel), con el edificio grande al fondo, lo alto
// (silo, molino) detrás a un lado para no tapar nada, los montones junto a la puerta, el corral a
// un lado y el comedero delante; los animales pastan alrededor. En casillas del mundo y en
// pantalla (x a la derecha, y hacia abajo), en el orden de BARNYARD de cada uno (FARMSTEAD)
const YARD_SPOTS = { F: [2.2, 4.0], S: [4.6, -3.8], M: [-1.4, -4.8], B: [-7.0, -3.4], L: [-5.4, -0.2], R: [6.6, 1.2], FL: [-3.6, 4.6] };
const FARMSTEAD = {
    wool: ['F', 'S', 'R', 'M', 'L', 'B', 'FL'],
    milk: ['F', 'S', 'M', 'B', 'L', 'R', 'FL'],
    egg: ['F', 'S', 'B', 'M', 'L', 'R', 'FL'],
};
import { reachAt, FARM, TURRETS, PLACES, toWorld, worldToPlace, inShapeOf, inFieldShape, stretchLocal, floorPlace, worldRect, worldToLocal } from '../content/farm.js';

// Primera persona: lo que se hunden los bancos de nubes del borde, y cuánto suben y crecen las
// nubes que cruzan el valle
const FP_SINK = 8, FP_CLOUD_Y = 28, FP_CLOUD_K = 2.6, FP_CLOUD_H = 4.5; // (H: de alto, más que de ancho: bolas, no tablones)

const _d = new THREE.Object3D();
const _frustum = new THREE.Frustum(), _m4 = new THREE.Matrix4(), _sph = new THREE.Sphere();
const _c = new THREE.Color();
const _c2 = new THREE.Color();
const _p = new THREE.Vector3();
const INTRO_TIME = 2.2;
const PER_TILE = 2; // tallos de trigo por lado de cada casilla de campo (los campos llenan su zona: no muy tupido)

// Casillas que ocupa un campo en un nivel (crece desde su esquina fija hacia dx, dz)
function fieldRect(def, level) {
    const { w, d } = def.levels[level], c = def.corner;
    // (center: crece desde su centro, hacia todos los lados)
    const x = c.center ? Math.round(c.x - w / 2) : c.dx < 0 ? c.x - w : c.x, z = c.center ? Math.round(c.z - d / 2) : c.dz < 0 ? c.z - d : c.z;
    return { x, z, w, d, cx: x + w / 2, cz: z + d / 2 };
}
const inRect = (f, x, z, m = 0) => x >= f.x - m && x < f.x + f.w + m && z >= f.z - m && z < f.z + f.d + m;
// Resto siempre positivo (la parcela de la casa tiene coordenadas negativas)
const mod = (a, n) => ((a % n) + n) % n;
const inParcel = (x, z, m = 0) => [...FARM.parcels, ...FARM.lands.map((l) => l.rect)].some(([x0, z0, x1, z1]) => x >= x0 + m && x < x1 - m && z >= z0 + m && z < z1 - m);
const kindKey = (k) => (!k ? '' : k.mound ? 'mound' : k.field ? (k.locked ? 'junk' : 'field') : k.path ? 'path' : k.strip ? 'strip' : k.pad ? `pad${k.pad}` : k.yard ? 'yard' : k.forest ? 'forest' : k.wild ? 'wild' : 'b');
const FOREST = [0x4f8a36, 0x5a9a3e, 0x4a7a32, 0x5f8a3a, 0x6a7a3a, 0x56703a]; // suelo de bosque: hierba oscura y tierra
const ASPHALT = [0x5c5c62, 0x56565c], CONCRETE = [0x9a948c, 0x8f8a82];
const CRATER = [0x6a4a2a, 0x5a3e24, 0x7a5432, 0x4a3420]; // el fondo del cráter del ovni
const STRAW = [0x9a7a3a, 0x8a6a30, 0xa8843e, 0x94723a];
const MOUND = [0x3f6a30, 0x4a7436, 0x35582c, 0x566a34, 0x8a7a4a, 0x4a5a30]; // la hierba vieja de la montañita del pozo
const MOUND_TOP = [0x3a5a34, 0x44623a, 0x4a5a44, 0x3e5236]; // ... y la de arriba, más apagada
const FLOWERS = 5; // flores por planta del colmenar, como mucho (salen 1 + su nivel)
const TOWN_STONE = [0xc8bca4, 0xb8ac94, 0xd4c8b0]; // la plaza empedrada del pueblo
const TOWN_ROAD = [0xa49a88, 0x968c7a]; // sus calles
const CLEARING = [0x8fbf54, 0x9ab85a, 0xa8a060, 0xb89a64, 0x86b04e]; // el claro del mercader
const rectOf = ([x0, z0, x1, z1]) => ({ x: x0, z: z0, w: x1 - x0, d: z1 - z0 });
const PASTURE = [0xa8e070, 0x9ad962, 0xb4e67a]; // hierba fresca del prado de las vacas
const MUD = [0x7a5232, 0x6a4628, 0x8a5e38]; // el barro de la pocilga
const POND = [0x4aa8e0, 0x3f98d4], SAND = [0xd9c48a, 0xccb67a]; // la laguna del pescador y su orilla
const POOL = [0x2f88c0, 0x2a7eb4], POOL_RIM = [0xc8c4b8, 0xb8b4a8]; // la piscina de las perlas y su borde
// La parcela en venta en la que cae un punto (o ninguna)
const landAt = (x, z) => FARM.lands.find(({ rect: [x0, z0, x1, z1] }) => x >= x0 && x < x1 && z >= z0 && z < z1);
// Parcela sin comprar: todo más oscuro y frío, como en sombra (se multiplica por esto)
const SHADE = [0.62, 0.66, 0.78];
const WAVE = 18; // m/s a los que se retira la sombra al comprarla
// Lo limpio de la parcela de la casa en un nivel (nada en el 0)
const houseClear = (level) => {
    const c = FARM.house.levels[level].clear;
    return c ? rectOf(c) : { x: 0, z: 0, w: 0, d: 0 };
};
const YARD = [0xc4b08a, 0xb8a47e]; // tierra apisonada del recinto del granero
// Trozos del valle de 64×64 casillas: cada malla grande del paisaje se parte así para que lo que
// queda fuera de cámara no se dibuje
const CHUNK = 64;
const chunkKey = (x, z) => `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
// Dónde está en el mundo una entrada animada [x, y, z] (las de una parcela, ya colocadas por layout)
const worldOf = (p) => (p.world ? [p.x, p.y, p.z] : p._w ? [p._w[0], p._w[1] + p.y, p._w[2]] : [p.x, p.y, p.z]);

// Tronco y tres pisos de copa por árbol (cajas para addHulled)
function treeParts(spots, world = false) {
    const trunks = [], leaves = [];
    spots.forEach(([x, z, g = 0, s0], i) => {
        const s = s0 || 0.8 + Math.random() * 0.6;
        trunks.push({ x, y: g + 0.5 * s, z, sx: 0.3 * s, sy: 1.0 * s, sz: 0.3 * s, world });
        leaves.push({ x, y: g + 1.35 * s, z, sx: 1.5 * s, sy: 0.9 * s, sz: 1.5 * s, ry: i * 0.7, k: 0, world });
        leaves.push({ x, y: g + 2.0 * s, z, sx: 1.05 * s, sy: 0.7 * s, sz: 1.05 * s, ry: i * 0.7 + 0.4, k: 1, world });
        leaves.push({ x, y: g + 2.5 * s, z, sx: 0.55 * s, sy: 0.4 * s, sz: 0.55 * s, ry: i * 0.7, k: 2, world });
    });
    return { trunks, leaves };
}

// Mapa de la granja: el sitio de gestión. Césped hasta el horizonte, caminos de tierra, los
// campos de cultivo y edificios que se pueden tocar. Todo se monta en ola al empezar (cae y rebota).
// Un campo bloqueado es un terreno sucio lleno de chatarra con el barril rojo encima del montón.
// Sombras de contacto: el radio de cada animal a escala 1 (en el mapa salen a 0.62-0.9) y el suelo
// bajo un punto (las casillas de campo asoman un poco sobre la altura de su celda)
const HERD_SHADOW = { milk: 1.7, wool: 1.5, truffle: 1.4, egg: 0.8, tomato: 1.7, pumpkin: 1.2 };
const SHADOW_GROUND = (x, z) => groundAt(x, z) + 0.04;

export class Farm {
    // fields: { id: { level, unlocked } } (el estado guardado de cada campo); barnLevel y
    // houseLevel: niveles del granero y de la casa; lands: parcelas en venta ya compradas
    constructor(theme, fields, barnLevel = 0, houseLevel = 0, lands = {}) {
        this.theme = theme;
        this.size = FARM.size;
        const B = FARM.bounds;
        this.cx = (B.x0 + B.x1) / 2;
        this.cz = (B.z0 + B.z1) / 2;
        this.animated = [];
        this.root = new THREE.Group();
        this.shadows = new ContactShadows(this.root);
        this.introT = 0;
        this.clock = 0; // reloj propio para que las plantas nuevas broten al mejorar un campo
        this.decor = []; // entradas animadas que se apartan cuando un campo crece encima
        this.views = FARM.fields.map((def) => {
            const st = fields[def.id];
            // zone: lo que ocupará al máximo; lo que aún no es campo está abandonado
            return { id: def.id, def, crop: def.crop, level: st.level, locked: !st.unlocked, rect: fieldRect(def, st.level), zone: fieldRect(def, def.levels.length - 1), plants: [], meshes: [] };
        });
        this.fields = Object.fromEntries(this.views.map((v) => [v.id, v]));
        this.barnLevel = barnLevel;
        this.zone = rectOf(FARM.barn.zone);
        this.yard = rectOf(FARM.barn.levels[barnLevel].yard);
        this.houseLevel = houseLevel;
        // (la casa, aparcada: sin zona ni patio; su parcela es la pocilga)
        this.houseZone = FARM.house.hidden ? rectOf([0, 0, 0, 0]) : rectOf(FARM.house.zone);
        this.houseYard = FARM.house.hidden ? rectOf([0, 0, 0, 0]) : houseClear(houseLevel);
        // El bosque del comerciante y su claro (el del surco del ovni)
        this.villageZone = rectOf(MERCHANT.site.zone);
        // (el pueblo de los mercaderes: el cráter, sus surcos y el claro de la nave madre)
        const PM = PLACES.find((P) => P.id === 'merchant');
        this.villageReach = (deg) => reachAt(PM, (deg * Math.PI) / 180);
        this.vgeo = Object.values(villageGeometry(this.villageReach));
        this.wild = []; // entradas animadas de la zona abandonada del granero (se apartan al crecer el recinto)
        this.shots = []; // trazadas de las balas de la torreta automática
        this.landOwned = Object.fromEntries(FARM.lands.map((l) => [l.id, !!lands[l.id]]));
        this.landWave = {}; // parcela recién comprada: la onda que retira su sombra { t, x, z }
        // Cada parcela, en su sitio del mapa: un grupo desplazado y a su altura (lo de dentro, en
        // sus coordenadas de siempre)
        this.places = Object.fromEntries(PLACES.map((P) => {
            const g = new THREE.Group(), a = (P.rot || 0) * (Math.PI / 2), c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a));
            const lx = P.from[0] + 15, lz = P.from[1] + 15; // su centro, girado sobre sí mismo
            g.rotation.y = a;
            g.position.set(P.at[0] + 15 - (lx * c + lz * s), P.h, P.at[1] + 15 - (-lx * s + lz * c));
            this.root.add(g);
            return [P.id, g];
        }));
        this.build();
        for (const v of this.views) if (fields[v.id].turrets) this.setTurrets(v.id, false);
    }

    // Lo que hay en una casilla: un campo (bloqueado o no), un camino, un edificio o nada
    kindAt(c, r) {
        // (fuera de la forma de su parcela, nada: ahí está el borde de hierba)
        if (!inShapeOf(c + 0.5, r + 0.5)) return null;
        // El pozo de los deseos: un corro de tierra pisada alrededor
        if (c >= 120 && Math.hypot(c + 0.5 - 135, r + 0.5 - 15) < 3.6) return { yard: true };
        if (c >= 120) return { mound: true }; // (el resto de la montañita del pozo: hierba vieja y oscura)
        // Un campo: su forma, no su rectángulo (lo que sobra del rectángulo, hierba; sin limpiar, abandonado)
        for (const v of this.views) {
            if (!inRect(v.rect, c, r)) continue;
            if (this.inField(v, c + 0.5, r + 0.5)) return { field: v.id, locked: v.locked };
            return v.locked ? { wild: true } : null;
        }
        // Lo que un campo aún no ocupa de su zona: abandonado (se limpia al crecer el campo)
        for (const v of this.views) if (inRect(v.zone, c, r)) return { wild: true };
        for (const [x0, z0, x1, z1] of FARM.paths) if (c >= x0 && c < x1 && r >= z0 && r < z1) return { path: true };
        // El recinto del granero: la pista, las plataformas de hormigón y el resto, tierra apisonada
        if (inRect(this.zone, c, r)) {
            if (inRect(rectOf(FARM.barn.strip), c, r)) return { strip: true };
            const pad = FARM.barn.pads.findIndex((p) => inRect(rectOf(p), c, r));
            if (pad >= 0) return { pad: pad + 1 };
            return inRect(this.yard, c, r) ? { yard: true } : { wild: true };
        }
        // La parcela de la casa: lo que aún no se ha limpiado está abandonado
        if (inRect(this.houseZone, c, r) && !inRect(this.houseYard, c, r)) return { wild: true };
        // El bosque del comerciante: su claro (de borde irregular, a lo largo del surco y alrededor
        // de su puesto) y el resto, suelo de bosque
        if (inRect(this.villageZone, c, r)) return this.inClearing(c + 0.5, r + 0.5) ? { yard: true, clearing: true } : { wild: true, forest: true };
        // Las parcelas en venta: abandonadas hasta que se desbloquea su campo
        for (const l of FARM.lands) if (inRect(rectOf(l.rect), c, r)) return !l.field || this.fields[l.field].locked ? { wild: true } : null;
        for (const s of FARM.structures) if (Math.abs(c + 0.5 - s.x) < s.w / 2 + 0.3 && Math.abs(r + 0.5 - s.z) < s.d / 2 + 0.3) return { building: true };
        return null;
    }

    build() {
        const { theme, root, size } = this;
        // Mar de nubes: un plano enorme bajo todo (el valle asoma entre las nubes del borde)
        const far = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), toon(0xd6e4f2));
        far.rotation.x = -Math.PI / 2;
        far.position.set(this.cx, -0.31, this.cz);
        root.add(far);
        this.sea = far; // (con las Tierras Salvajes abiertas, baja: todo flota)

        // La pista y las plataformas del recinto, rectas en el mundo (en el suelo y en lo de encima)
        const PF = PLACES.find((p) => p.id === 'farm');
        this.barnW = { P: PF, strip: worldRect(PF, FARM.barn.strip), pads: FARM.barn.pads.map((r) => worldRect(PF, r)) };
        this.buildFloor();

        for (const v of this.views) {
            if (v.locked) this.buildJunk(v);
            else this.buildPlants(v);
        }
        this.groves = buildScenery(this);
        this.buildTrees();
        this.pickHints();
        this.buildWild();
        this.buildHints();
        this.buildDecor();
        this.buildClouds();

        // Edificios
        this.structures = FARM.structures.map((s) => {
            const model = new STRUCTURES[s.kind](theme.outline);
            const at = stretchLocal(s.x, s.z);
            model.root.position.set(at.x, 0, at.z);
            model.root.rotation.y = (s.ry || 0) * (Math.PI / 2);
            model.def = s;
            model.base = { y: 0 };
            model.root.traverse((o) => (o.userData.structure = s.id));
            this.groupAt(s.x, s.z).add(model.root);
            return model;
        });
        this.byId = Object.fromEntries(this.structures.map((m) => [m.def.id, m]));
        this.byId.barn.setLevel(this.barnLevel);
        this.byId.house.setLevel(this.houseLevel);
        // Lo comprado en la tienda del ovni para la parcela de la casa, cada cosa en su hueco
        // (la casa personalizable, aparcada: ni se ve ni se toca, y lo de su parcela ni se construye;
        // su parcela es la pocilga)
        if (FARM.house.hidden) this.byId.house.root.visible = false;
        else {
            this.plot = new Plot(theme.outline);
            this.places.house.add(this.plot.root);
        }
        // El pueblo de los mercaderes: el cráter, sus surcos, sus naves y lo que les compras
        this.village = new Village(theme.outline, this.villageReach);
        this.places.merchant.add(this.village.root);
        // El pozo de los deseos, en el centro de su zona
        this.well = new WishingWell(theme.outline);
        this.well.root.position.set(135, 0, 15);
        this.well.root.traverse((o) => (o.userData.well = true));
        this.places.well.add(this.well.root);
        // Lo desvencijado de su montañita (matojos, arbustos, vallas rotas, piedras): a la altura del
        // suelo de cada sitio, solo dentro de su zona
        {
            const PW = PLACES.find((p) => p.id === 'well'), base = new THREE.Vector3();
            this.wellTopH = PW.h;
            this.root.updateMatrixWorld(true);
            this.well.root.getWorldPosition(base);
            this.well.buildShabby((lx, lz) => {
                const x = base.x + lx, z = base.z + lz;
                return regionAt(x, z) === PW.ri ? groundAt(x, z) - base.y : null;
            });
        }
        // El recinto del granero: cada pieza en su sitio, repartidas por toda su zona (tocar
        // cualquiera abre el armamento, como el granero)
        // (compoundOn: sin el granero abierto no se ve; pieces: cada pieza, para que aparezcan
        // con magia al abrirlo)
        this.compound = new Compound(theme.outline);
        this.compoundOn = true;
        // (lo que va sobre una plataforma, a su medida y en su centro)
        const padW = (n) => this.barnW.pads[n - 1];
        this.compound.padHalf = (n) => [(padW(n)[2] - padW(n)[0]) / 2, (padW(n)[3] - padW(n)[1]) / 2];
        this.compoundPieces = FARM.compound.map((c) => {
            const g = this.compound.piece(c.kind, c.pad), at = c.pad ? worldToLocal(this.barnW.P, (padW(c.pad)[0] + padW(c.pad)[2]) / 2, (padW(c.pad)[1] + padW(c.pad)[3]) / 2) : stretchLocal(c.x, c.z);
            // (lo de la pista, en su eje: la pista es recta en el mundo)
            if (c.strip) at.z = worldToLocal(this.barnW.P, 0, (this.barnW.strip[1] + this.barnW.strip[3]) / 2).z;
            g.position.set(at.x, 0, at.z);
            g.rotation.y = (c.ry || 0) * (Math.PI / 2);
            return { g, x: c.x, z: c.z, y: 0, ry: g.rotation.y };
        });
        this.compound.root.traverse((o) => (o.userData.structure = 'barn'));
        FARM.compound.forEach((c, i) => c.structure && this.compoundPieces[i].g.traverse((o) => (o.userData.structure = c.structure)));
        this.compound.root.visible = false;
        this.places.farm.add(this.compound.root);
        // De noche, en el recinto: las luces de la pista y dos focos que barren
        const [sx0, sz0, sx1, sz1] = this.barnW.strip, lights = [];
        for (let x = sx0 + 0.5; x < sx1; x += 1.6) for (const z of [sz0 + 0.2, sz1 - 0.2]) lights.push(worldToLocal(this.barnW.P, x, z));
        this.runwayMat = new THREE.MeshBasicMaterial({ color: 0x6a5a3a });
        const rl = new THREE.InstancedMesh(box(0.3, 0.16, 0.3), this.runwayMat, lights.length);
        lights.forEach((p, i) => rl.setMatrixAt(i, _d.matrix.makeTranslation(p.x, 0.1, p.z)));
        this.compound.root.add(glow(rl));
        // Los focos: una torreta con su poste, su plataforma y el foco arriba, que gira con el haz
        // (el haz sale de su lente, hacia delante y hacia abajo; solo de noche)
        const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff6c0, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending });
        this.lensMat = new THREE.MeshBasicMaterial({ color: 0x8a8670 });
        const part = (g, w, h, d, c, x, y, z) => {
            const m = new THREE.Mesh(box(w, h, d), typeof c === 'number' ? toon(c) : c);
            m.position.set(x, y, z);
            g.add(m);
            const o = new THREE.Mesh(box(w + OUTLINE * 2, h + OUTLINE * 2, d + OUTLINE * 2), outline(theme.outline));
            o.position.copy(m.position);
            g.add(o);
            return m;
        };
        this.searchlights = [[3, 18, 4.2], [27, 18, 4.2]].map(([x, z, H], i) => {
            const at = stretchLocal(x, z), tower = new THREE.Group();
            tower.position.set(at.x, 0, at.z);
            this.compound.root.add(tower);
            for (const [a, b] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) part(tower, 0.12, H, 0.12, 0x3a3030, a, H / 2, b);
            part(tower, 1.3, 0.14, 1.3, 0x7a6a5a, 0, H, 0);
            part(tower, 0.3, 0.5, 0.3, 0x3a3030, 0, H + 0.3, 0);
            const head = new THREE.Group();
            head.position.set(0, H + 0.75, 0);
            tower.add(head);
            const tilt = new THREE.Group();
            tilt.rotation.x = 0.32; // (mirando un poco hacia abajo)
            head.add(tilt);
            part(tilt, 0.7, 0.6, 0.8, 0x4a4a52, 0, 0, 0);
            const lens = glow(new THREE.Mesh(box(0.56, 0.46, 0.06), this.lensMat));
            lens.position.set(0, 0, -0.42);
            tilt.add(lens);
            const beam = new THREE.Mesh(box(0.6, 0.5, 16), beamMat);
            beam.position.set(0, 0, -8.45);
            beam.scale.set(1, 1, 1);
            tilt.add(beam);
            beam.visible = false;
            head.userData = { k: i, beam };
            return head;
        });
        // La vida del agua: patos (uno con lacito), peces que saltan y el molino
        this.life = new Life(theme.outline);
        root.add(this.life.root);
        // Parcelas en venta: su poste de SE VENDE (o tu bandera) y su sombra
        this.landPosts = Object.fromEntries(FARM.lands.map((l) => {
            const post = new LandPost(theme.outline, !!l.soon);
            const at = stretchLocal(l.post.x, l.post.z);
            post.root.position.set(at.x, 0, at.z);
            // (de cara hacia fuera de su parcela)
            post.root.rotation.y = Math.atan2(l.post.x - (l.rect[0] + l.rect[2]) / 2, l.post.z - (l.rect[1] + l.rect[3]) / 2);
            post.setOwned(this.landOwned[l.id], false);
            this.groupAt(l.post.x + (l.post.x < 0 ? 0.5 : -0.5), l.post.z).add(post.root);
            return [l.id, post];
        }));
        // Lo grande (el paisaje, el bosque y la maleza), en trozos: lo que queda fuera de cámara no se
        // dibuja. Las listas que guardan sus entradas (lo abandonado, la decoración...) se quedan
        // con los trozos
        const big = (e) => e.positions.length > 600 && !this.floor.entries.includes(e);
        for (const key of ['wild', 'decor', 'hints']) if (this[key]) this[key] = this[key].flatMap((e) => (big(e) ? this.chunkify(e) : [e]));
        for (const e of [...this.animated]) if (big(e) && e.positions.every((p) => p.world)) this.chunkify(e);
        this.initShade();
        // Todo lo animado (los montones pequeños también) se recorta por cámara, no solo lo troceado
        for (const e of this.animated) if (e.mesh && !e.mesh.frustumCulled && e.positions.length) this.cullable(e);
    }

    // Casillas: hierba, caminos, tierra arada en surcos y tierra sucia de los terrenos abandonados.
    // Cada casilla de la zona de una parcela (en el mundo), con lo que le toca de su cuadrado
    // estirado (c, r: la casilla de sus coordenadas de siempre). Donde las cuatro casillas de una
    // celda de 2×2 son lo mismo (y no campo ni camino), una sola pieza: menos cubos. Se rehace
    // entera cuando algo cambia (un campo crece, se limpia la casa...)
    buildFloor() {
        const old = this.floor, tiles = [];
        for (let k = 0; k < GN * GN; k++) {
            if (!G.inside[k] || G.water[k] || G.reg[k] < 0) continue;
            const P = floorPlace(cellX(k), cellZ(k));
            if (!P) continue;
            const sub = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([a, b]) => {
                const wx = cellX(k) + a, wz = cellZ(k) + b, l = worldToPlace(P, wx, wz);
                const c = Math.min(P.from[0] + 29, Math.max(P.from[0], Math.floor(l.x))), r = Math.min(P.from[1] + 29, Math.max(P.from[1], Math.floor(l.z)));
                return { c, r, k: this.floorKind(P, c, r, wx, wz), wx, wz, h: G.h[k], s: 1 }; // (a la altura de su celda: el pozo, extruido en su zona)
            });
            const key = kindKey(sub[0].k);
            if (key !== 'field' && key !== 'path' && key !== 'strip' && key !== 'pad1' && sub.every((t) => kindKey(t.k) === key)) tiles.push({ ...sub[0], wx: cellX(k), wz: cellZ(k), s: 2, subs: sub.map((t) => [t.c, t.r, t.wx, t.wz]) });
            else tiles.push(...sub);
        }
        for (const t of tiles) {
            const l = landAt(t.c + 0.5, t.r + 0.5);
            t.land = l ? l.id : null;
        }
        // En trozos del valle (lo que queda fuera de cámara no se dibuja); cada casilla sabe en qué
        // malla está (t.mesh) y en qué sitio (t.i)
        this.floor = { tiles, entries: [] };
        const mat = (this.floorMat = this.floorMat || toon(0xffffff, null, false)), groups = new Map(); // (un solo material, también al rehacerlo)
        for (const t of tiles) {
            const key = chunkKey(t.wx, t.wz);
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(t);
        }
        for (const list of groups.values()) {
            const mesh = new THREE.InstancedMesh(box(1, 0.3, 1), mat, list.length);
            list.forEach((t, i) => {
                t.mesh = mesh;
                t.i = i;
                this.paintTile(mesh, t, i);
            });
            const e = this.addAnimated(mesh, list.map((t) => ({ x: t.wx, y: t.h + this.tileY(t.k), z: t.wz, sx: t.s, sz: t.s, world: true })), 0, true);
            this.cullable(e);
            this.floor.entries.push(e);
            if (old) this.layout(e, this.introT);
        }
        if (old) {
            this.animated = this.animated.filter((e) => !old.entries.includes(e));
            for (const e of old.entries) {
                e.mesh.removeFromParent();
                e.mesh.dispose();
            }
        }
    }

    // Que la cámara pueda saltarse una malla de trozos fuera de su vista: su esfera, con margen
    // para la caída y el bote de la entrada
    cullable(e) {
        const m = e.mesh, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        let big = 0;
        for (const p of e.positions) {
            const v = worldOf(p);
            for (let a = 0; a < 3; a++) {
                lo[a] = Math.min(lo[a], v[a]);
                hi[a] = Math.max(hi[a], v[a]);
            }
            big = Math.max(big, p.sx || 1, p.sy || 1, p.sz || 1);
        }
        lo[1] -= 3;
        const c = new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
        m.boundingSphere = new THREE.Sphere(c, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + big * 1.3 + 1);
        m.frustumCulled = true;
    }

    // Parte una entrada grande (en el mundo) en trozos del valle, cada uno su malla
    chunkify(entry) {
        const { mesh, positions, delays } = entry, groups = new Map();
        positions.forEach((p, i) => {
            const w = worldOf(p), key = chunkKey(w[0], w[2]);
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(i);
        });
        const out = [];
        for (const idx of groups.values()) {
            const m = new THREE.InstancedMesh(mesh.geometry, mesh.material, idx.length);
            if (mesh.instanceColor) idx.forEach((j, i) => m.setColorAt(i, _c.fromArray(mesh.instanceColor.array, j * 3)));
            m.instanceMatrix.setUsage(mesh.instanceMatrix.usage);
            const e = { mesh: m, positions: idx.map((j) => positions[j]), delays: idx.map((j) => delays[j]), hull: entry.hull };
            this.root.add(m);
            this.animated.push(e);
            this.layout(e, this.introT);
            this.cullable(e);
            out.push(e);
        }
        this.animated = this.animated.filter((e) => e !== entry);
        mesh.removeFromParent();
        mesh.dispose();
        return out;
    }

    // Lo que hay en una casilla del suelo: lo de kindAt, salvo la pista y las plataformas del
    // recinto, que van por sus rectángulos rectos en el mundo (barnW)
    floorKind(P, c, r, wx, wz) {
        const k = this.kindAt(c, r);
        if (!P || P.id !== 'farm' || !this.barnW || !k || !(k.strip || k.pad || k.yard)) return k;
        const inW = ([x0, z0, x1, z1]) => wx >= x0 && wx < x1 && wz >= z0 && wz < z1;
        if (inW(this.barnW.strip)) return { strip: true };
        const pad = this.barnW.pads.findIndex(inW);
        if (pad >= 0) return { pad: pad + 1 };
        return k.strip || k.pad ? { yard: true } : k;
    }

    tileY(k) {
        return k && k.field ? -0.12 : k && k.path ? -0.17 : -0.15;
    }

    // ¿Cae en la laguna del campo v (o en su orilla, m)? En casillas de sus coordenadas de siempre
    inPond(v, x, z, m = 0) {
        const f = v.rect;
        if (CROPS[v.crop].pool) return Math.abs(x - f.cx) < f.w * 0.36 + m && Math.abs(z - f.cz) < f.d * 0.36 + m; // (la piscina: recta)
        const R = Math.min(f.w, f.d) * 0.42; // (casi todo el campo)
        return Math.hypot(x - f.cx, (z - f.cz) * 1.1) + Math.sin(x * 1.3 + z * 0.7) * 0.4 < R + m;
    }

    paintTile(mesh, t, i) {
        const { theme } = this, { k } = t, c = Math.floor(t.wx), r = Math.floor(t.wz); // (las vetas, por las casillas del mundo)
        const lush = this.lush ? this.lush(t.wx, t.wz) : null; // (el prado de los patos, ya limpio: su suelo)
        const pond = k && k.field && !k.locked && CROPS[this.fields[k.field].crop].pond ? this.fields[k.field] : null;
        const col = lush !== null ? lush : k && k.field
            ? (k.locked ? JUNK.ground[mod(c * 7 + r * 5 + mod(c * r, 3), JUNK.ground.length)]
                : pond && this.inPond(pond, t.c + 0.5, t.r + 0.5) ? (CROPS[pond.crop].pool ? POOL : POND)[(c + r) & 1] : pond && this.inPond(pond, t.c + 0.5, t.r + 0.5, 1) ? (CROPS[pond.crop].pool ? POOL_RIM : SAND)[(c + r) & 1] // (la laguna en el centro, o la piscina)
                : FARMSTEAD[this.fields[k.field].crop] && this.onLane(this.fields[k.field], t.c + 0.5, t.r + 0.5) ? theme.path[mod(c * 7 + r * 3, 2)] // (la senda y el patio de la granja)
                : CROPS[this.fields[k.field].crop].mud ? MUD[mod(c * 3 + r * 5, 3)] : CROPS[this.fields[k.field].crop].pasture || CROPS[this.fields[k.field].crop].meadow ? PASTURE[mod(c * 3 + r * 5, 3)]
                // (el trigo grande, sobre rastrojo de paja: se lee lleno con menos tallos)
                : this.fields[k.field].crop === 'wheat' && this.fields[k.field].level >= 2 ? STRAW[(r & 1) + 2 * mod(c * 3 + r, 2)] : theme.soil[r & 1]) // (el prado, de hierba)
            : k && k.path ? this.pathTile(t, theme.path[mod(c * 7 + r * 3, 2)])
            // La pista: asfalto con la raya del centro a trozos
            : k && k.strip ? (this.stripLine(t) && mod(c, 3) !== 0 ? 0xe8e4d8 : ASPHALT[mod(c + r, 2)])
            // El hormigón (la de la nuclear, con su borde de franjas amarillas y negras)
            : k && k.pad ? (k.pad === 1 && this.padEdge(t) ? (mod(c + r, 2) ? 0xffcc33 : 0x2a2622) : CONCRETE[mod(c + r, 2)])
            // El suelo del bosque: manchas de hierba oscura y tierra
            : k && k.forest ? FOREST[mod(Math.floor(Math.sin(c * 0.37) * 2 + Math.sin(r * 0.29 + c * 0.11) * 2 + mod(c * 3 + r * 5, 3)), FOREST.length)]
            : k && k.wild ? JUNK.ground[mod(c * 5 + r * 7 + mod(c * r, 3), JUNK.ground.length)]
            // El claro del mercader: hierba pisada y calvas de tierra (no un suelo liso)
            : k && k.clearing && this.townTile(t) !== null ? this.townTile(t)
            : k && k.clearing && this.inCrater(t.c + 0.5, t.r + 0.5) ? CRATER[mod(c * 3 + r * 5 + mod(c * r, 2), CRATER.length)]
            : k && k.clearing ? CLEARING[mod(Math.floor(Math.sin(c * 0.5) * 1.6 + Math.sin(r * 0.43 + c * 0.2) * 1.6) + mod(c * 7 + r * 3, 2), CLEARING.length)]
            // La montañita del pozo: hierba vieja y oscura a manchas (arriba, más apagada y morada; abajo,
            // con calvas de tierra seca)
            : k && k.mound ? (t.h >= (this.wellTopH || 0) - 0.01
                ? MOUND_TOP[mod(Math.floor(Math.sin(c * 0.6) * 1.5 + Math.sin(r * 0.5 + c * 0.2) * 1.5) + mod(c * 7 + r * 3, 2), MOUND_TOP.length)]
                : MOUND[mod(Math.floor(Math.sin(c * 0.45) * 2 + Math.sin(r * 0.37 + c * 0.13) * 2) + mod(c * 3 + r * 5, 3), MOUND.length)])
            : k && k.yard ? YARD[mod(c + r, 2)] : this.grassTile(t, theme.grass[mod(c * 5 + r * 3 + mod(c * r, 3), 3)]);
        _c.setHex(col).offsetHSL(0, 0, (hash(c, r, 5) - 0.5) * theme.grassJitter); // (fijo por casilla: al rehacer el suelo no cambia de tono)
        // (su color de verdad se guarda: si es de una parcela sin comprar, se ve en sombra)
        t.col = [_c.r, _c.g, _c.b];
        mesh.setColorAt(i, this.shadeColor(t.col, t.land, t.c + 0.5, t.r + 0.5));
    }

    // Arte, Pilar 2 (DEBUG > ARTE > MANCHAS Y CAMINOS): la hierba a manchas grandes (oscuras y claras, a
    // tres tonos, de la paleta) y los caminos con el borde gastado (a ratos medio hierba)
    grassTile(t, col) {
        return grassPatch(t.wx, t.wz, col);
    }

    pathTile(t, col) {
        if (!(Settings.art && Settings.artGround) || t.s === 2) return col;
        const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const n = this.kindAt(t.c + a, t.r + b); return !n || !n.path; });
        return edge && hash(Math.floor(t.wx * 2), Math.floor(t.wz * 2), 17) < 0.45 ? mixHex(col, this.theme.grass[0], 0.5) : col;
    }

    // ¿Está en el borde de su plataforma de hormigón? (las casillas de sus coordenadas de siempre)
    padEdge(t) {
        const [x0, z0, x1, z1] = this.barnW.pads[t.k.pad - 1], m = (t.s || 1) / 2 + 0.6;
        return t.wx - x0 < m || x1 - t.wx < m || t.wz - z0 < m || z1 - t.wz < m;
    }

    // ¿Cae en la raya del centro de la pista?
    stripLine(t) {
        const [, z0, , z1] = this.barnW.strip;
        return t.s !== 2 && Math.floor(t.wz - (z0 + z1) / 2 + 0.5) === 0;
    }

    // ---------- Parcelas en venta: en sombra hasta comprarlas ----------
    // Lo en sombra que está un punto (0 nada, 1 del todo): sin comprar, 1; recién comprada, se
    // aclara al pasar la onda que sale de su poste
    shadeOf(land, x, z) {
        if (!land) return 0;
        if (!this.landOwned[land]) return 1;
        const w = this.landWave[land];
        return w ? Math.min(1, Math.max(0, (Math.hypot(x - w.x, z - w.z) - w.t * WAVE) / 3)) : 0;
    }

    shadeColor([r, g, b], land, x, z) {
        const f = this.shadeOf(land, x, z);
        return _c.setRGB(r * (1 - f + f * SHADE[0]), g * (1 - f + f * SHADE[1]), b * (1 - f + f * SHADE[2]));
    }

    // Lo que se oscurece: el suelo y lo abandonado (árboles, matorral, chatarra, piedras y el
    // montón del barril) que cae en una parcela en venta. Se guarda su color de verdad
    initShade() {
        this.shaded = []; // (el suelo ya guarda su color y su parcela al hacerse: buildFloor)
        for (const e of [...this.wild, ...this.views.flatMap((v) => v.junk || [])]) {
            if (e.hull) continue;
            const lands = e.positions.map((p) => (landAt(p.x, p.z) || {}).id || null);
            if (!lands.some(Boolean)) continue;
            const m = e.mesh;
            if (!m.instanceColor) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3).fill(1), 3);
            this.shaded.push({ e, lands, base: m.instanceColor.array.slice() });
        }
        this.applyShade();
    }

    applyShade() {
        for (const t of this.floor.tiles) if (t.land) t.mesh.setColorAt(t.i, this.shadeColor(t.col, t.land, t.c + 0.5, t.r + 0.5));
        for (const e of this.floor.entries) e.mesh.instanceColor.needsUpdate = true;
        for (const { e, lands, base } of this.shaded) {
            e.positions.forEach((p, i) => {
                if (!lands[i]) return;
                e.mesh.setColorAt(i, this.shadeColor([base[i * 3], base[i * 3 + 1], base[i * 3 + 2]], lands[i], p.x, p.z));
            });
            e.mesh.instanceColor.needsUpdate = true;
        }
    }

    // Las parcelas, a la venta o no (hasta que la progresión las abre, sin poste de SE VENDE: solo
    // su candado)
    setLandsOpen(on) {
        for (const l of FARM.lands) if (!l.soon && !this.landOwned[l.id]) this.landPosts[l.id].root.visible = on;
    }

    // Parcela comprada: ya es tuya. Su poste salta, se iza tu bandera y la sombra se retira en una
    // onda desde el poste (animate false: ya, sin nada)
    ownLand(id, animate = true) {
        if (this.landOwned[id]) return;
        this.landOwned[id] = true;
        const l = FARM.lands.find((x) => x.id === id);
        this.landPosts[id].setOwned(true, animate);
        if (animate) this.landWave[id] = { t: 0, x: l.post.x, z: l.post.z };
        this.applyShade();
    }

    updateLandWaves(dt) {
        let any = false;
        for (const [id, w] of Object.entries(this.landWave)) {
            w.t += dt;
            any = true;
            // Destellos dorados por el frente de la onda
            const r = w.t * WAVE, [x0, z0, x1, z1] = FARM.lands.find((l) => l.id === id).rect;
            for (let k = 0; k < 6 && this.onLandWave; k++) {
                const a = Math.random() * Math.PI * 2, x = w.x + Math.sin(a) * r, z = w.z + Math.cos(a) * r;
                if (x >= x0 && x < x1 && z >= z0 && z < z1) this.onLandWave(x, z);
            }
            if (r > 50) delete this.landWave[id];
        }
        if (any) this.applyShade();
    }

    // Vuelve a pintar las casillas que han cambiado (un campo crece o se limpia) y aparta la
    // decoración que queda debajo de los campos
    refreshGround() {
        const changed = this.floor.tiles.some((t) => (t.subs || [[t.c, t.r, t.wx, t.wz]]).some(([c, r, wx, wz]) => kindKey(this.floorKind(floorPlace(wx, wz), c, r, wx, wz)) !== kindKey(t.k)));
        // (el trigo pasa a rastrojo de paja al nivel 3: también se repinta)
        const straw = this.fields.wheat && this.fields.wheat.level >= 2;
        if (changed || straw !== this.straw) this.buildFloor();
        this.straw = straw;
        for (const e of this.decor) e.positions.forEach((p) => (p.hide = p.hide || this.views.some((v) => inRect(v.rect, p.x, p.z, 0.4))));
        for (const e of this.wild) e.positions.forEach((p) => (p.hide = p.hide || this.cleared(p.x, p.z)));
        for (const e of this.hints || []) e.positions.forEach((p) => (p.hide = p.hide || !this.fields[p.field].locked));
        for (const e of [...this.decor, ...this.wild, ...(this.hints || [])]) this.layout(e, this.introT);
    }

    // El pueblo de los mercaderes, visto desde un punto de su parcela: dónde cae en su grupo (sin
    // estirar) respecto al centro del cráter
    villageAt(x, z) {
        const l = stretchLocal(x, z);
        return [l.x - VILLAGE.cx, l.z - VILLAGE.cz];
    }

    // El claro de los mercaderes: lo que arrasaron las naves (el cráter, cada surco, más ancho donde
    // se paró, y el claro de la nave madre con su camino al cráter), con el borde ondulado (m: margen)
    inClearing(x, z, m = 0) {
        if (!inRect(this.villageZone, x, z)) return false;
        const [dx, dz] = this.villageAt(x, z), r = Math.hypot(dx, dz);
        const wob = Math.sin(x * 0.9 + z * 0.4) * 0.5 + Math.sin(z * 1.3 - x * 0.5) * 0.4;
        // (el claro entero, hasta el borde de la zona: el pueblo está diseñado entero desde el principio)
        let d = r - (this.villageReach((Math.atan2(dz, dx) * 180) / Math.PI) - 2.5) - wob * 0.5;
        for (const g of this.vgeo) {
            const c = Math.cos(g.a), s = Math.sin(g.a);
            if (g.def.mother) {
                const px = g.pad.x - VILLAGE.cx, pz = g.pad.z - VILLAGE.cz;
                d = Math.min(d, Math.hypot(dx - px, dz - pz) - 9.6 - wob); // (hasta el anillo de su zona de impacto)
                const t = Math.max(0, Math.min(g.padR, dx * c + dz * s));
                d = Math.min(d, Math.hypot(dx - c * t, dz - s * t) - 1.8 - wob * 0.4);
                continue;
            }
            const t = dx * c + dz * s;
            if (t < VILLAGE.R - 1 || t > g.endR + 1.5) continue;
            d = Math.min(d, Math.abs(-dx * s + dz * c) - furrowHalf(g, t) - 1.4 - wob);
        }
        return d < m;
    }

    // ¿En el cráter? (su fondo, de tierra removida)
    inCrater(x, z) {
        if (!inRect(this.villageZone, x, z)) return false;
        const [dx, dz] = this.villageAt(x, z);
        if (Math.hypot(dx, dz) < VILLAGE.R) return true;
        // (y el fondo de la zona de impacto de la nave madre: tierra quemada y removida)
        const M = this.vgeo.find((g) => g.def.mother);
        return !!M && Math.hypot(dx - (M.pad.x - VILLAGE.cx), dz - (M.pad.z - VILLAGE.cz)) < 8.2;
    }

    // El suelo del pueblo según su nivel (content/merchants.js: TOWN): la plaza empedrada en anillos,
    // la calle de alrededor de la plaza, las calles asfaltadas y la avenida de la nave madre (o
    // null: lo de siempre)
    townTile(t) {
        const lv = this.townLv || 0;
        if (lv < TOWN.plaza) return null;
        const [dx, dz] = this.villageAt(t.c + 0.5, t.r + 0.5), r = Math.hypot(dx, dz), c = Math.floor(t.wx), w = Math.floor(t.wz);
        if (r < VILLAGE.R - 0.6) return TOWN_STONE[(Math.floor(r / 1.7) + ((c + w) & 1)) % TOWN_STONE.length];
        if (lv >= TOWN.inner && r > 11 && r < 12.8) return TOWN_ROAD[(c + w) & 1];
        const paved = pavedIn(lv);
        for (const g of this.vgeo) {
            const cs = Math.cos(g.a), sn = Math.sin(g.a), along = dx * cs + dz * sn, side = Math.abs(-dx * sn + dz * cs);
            if (g.def.mother) {
                if (lv >= TOWN.avenue && along > VILLAGE.R - 1 && along < g.padR - 6 && side < 2.2) return TOWN_STONE[(c + w) % TOWN_STONE.length];
                continue;
            }
            if (!paved.includes(g.def.id) || along < VILLAGE.R - 1 || along > g.endR + 1) continue;
            if (side < furrowHalf(g, along) + 0.3) return TOWN_ROAD[(c + w) & 1];
        }
        return null;
    }

    // El nivel del pueblo de los mercaderes: lo que se ve (casas, calles, ronda, barrios, objetos:
    // Village.setTown) y el suelo (se rehace si cambia). Devuelve lo que acaba de aparecer
    setTownLevel(lv, owned, pop = true) {
        const prev = this.townLv, out = this.village.setTown(lv, owned, pop);
        if (lv !== prev) {
            this.townLv = lv;
            // (al subir, de cine: el suelo nuevo se pone cuando ha entrado todo, bajo sus cubos de luz)
            const t = pop && prev !== undefined && lv > prev ? this.village.floorCubes(prev, lv) : 0;
            const go = () => {
                if (this.townLv !== lv) return;
                this.buildFloor();
                this.refreshGround();
            };
            if (t > 0) setTimeout(go, t * 1000);
            else go();
        }
        return out;
    }

    // ¿En el abanico de árboles tumbados a los lados de un surco? (ahí no queda ninguno en pie)
    inFan(x, z) {
        if (!inRect(this.villageZone, x, z)) return false;
        const [dx, dz] = this.villageAt(x, z);
        return this.vgeo.some((g) => {
            if (g.def.mother) return Math.hypot(dx - (g.pad.x - VILLAGE.cx), dz - (g.pad.z - VILLAGE.cz)) < VILLAGE.impact + 0.8; // (su zona de impacto)
            const c = Math.cos(g.a), s = Math.sin(g.a), t = dx * c + dz * s;
            return t > g.parkR && t < g.endR + 2 && Math.abs(-dx * s + dz * c) < furrowHalf(g, t) + 3.4 + (t - g.parkR) * 0.1;
        });
    }

    // ¿Ya está limpio este punto? (dentro del recinto del granero o de un campo)
    cleared(x, z) {
        return inRect(this.yard, x, z, 0.6) || inRect(this.houseYard, x, z, 0.4) || this.inClearing(x, z, 0.4) || this.views.some((v) => inRect(v.rect, x, z, 0.5))
            // Una parcela comprada y desbloqueada: limpia, menos lo que su campo aún no ocupa
            || FARM.lands.some((l) => l.field && !this.fields[l.field].locked && inRect(rectOf(l.rect), x, z) && !inRect(this.fields[l.field].zone, x, z, 0.3));
    }

    // Una zona del valle, limpia (el prado de los patos tras la bomba): fn(x, z) da el color del
    // suelo en un punto del mundo (o null: fuera). Lo abandonado y la decoración que caen en ella
    // se apartan, y su suelo se repinta
    setLush(fn) {
        this.lush = fn;
        this.lushHidden = []; // (lo que se apartó por ella: se puede deshacer)
        for (const e of [...this.wild, ...this.decor]) {
            e.positions.forEach((p) => {
                const w = p.world ? p : toWorld(p.x, p.z);
                if (fn(w.x, w.z) === null || p.hide) return;
                p.hide = true;
                this.lushHidden.push(p);
            });
            this.layout(e, this.introT);
        }
        this.repaintLush(fn);
    }

    // Deshace setLush (DEBUG: el prado de los patos, otra vez abandonado)
    clearLush() {
        const fn = this.lush;
        if (!fn) return;
        this.lush = null;
        for (const p of this.lushHidden || []) p.hide = false;
        this.lushHidden = [];
        for (const e of [...this.wild, ...this.decor]) this.layout(e, this.introT);
        this.repaintLush(fn);
    }

    repaintLush(fn) {
        const meshes = new Set();
        for (const t of this.floor.tiles) {
            if (fn(t.wx, t.wz) === null) continue;
            this.paintTile(t.mesh, t, t.i);
            meshes.add(t.mesh);
        }
        for (const m of meshes) m.instanceColor.needsUpdate = true;
    }

    // Una parcela otra vez sin comprar (DEBUG): su poste y su sombra
    disownLand(id) {
        if (!this.landOwned[id]) return;
        this.landOwned[id] = false;
        delete this.landWave[id];
        this.landPosts[id].setOwned(false, false);
        this.landPosts[id].root.visible = true;
        this.applyShade();
    }

    // La casa sube de nivel: se arregla (del 0 al 1) y se limpia más parcela
    setHouseLevel(level) {
        if (level === this.houseLevel || FARM.house.hidden) return;
        this.houseLevel = level;
        this.houseYard = houseClear(level);
        this.refreshGround();
        this.byId.house.setLevel(level);
        this.byId.house.select();
    }

    // Zonas abandonadas (como un terreno con chatarra, pero en grande): la mitad del granero que
    // aún no es recinto y lo que cada campo aún no ocupa de su zona. Árboles a montones,
    // matorral, chatarra y piedras; se apartan cuando el recinto o el campo crecen encima
    buildWild() {
        const trees = [], pines = [], bush = [], pieces = [], rocks = [];
        // Lo ya puesto (árboles, matas y piedras sin meterse unos en otros), en el mundo (donde se
        // ve, con la parcela estirada), en una rejilla de 2×2: cada sitio nuevo solo se compara con
        // lo de alrededor
        const taken = new Map(), cell = (x, z) => `${Math.floor(x / 2)},${Math.floor(z / 2)}`;
        const crowded = (x, z, m) => {
            const cx = Math.floor(x / 2), cz = Math.floor(z / 2);
            for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
                for (const [a, b, r] of taken.get(`${cx + dx},${cz + dz}`) || []) if (Math.hypot(a - x, b - z) < r + m) return true;
            }
            return false;
        };
        const zones = [{ Z: this.zone, k: 1 }, { Z: this.houseZone, k: 0.8 }, { Z: this.villageZone, k: 0.35, forest: true }, ...this.views.filter((v) => !FARM.lands.some((l) => l.field === v.id)).map((v) => ({ Z: v.zone, k: 0.55 })), ...FARM.lands.map((l) => ({ Z: rectOf(l.rect), k: l.soon ? 0.22 : 0.5 }))]; // (las de un campo en venta, ya con su parcela)
        for (const { Z, k, forest } of zones) {
            // (de lo más barato a lo más caro de comprobar)
            const free = (x, z, m) => inRect(Z, x, z) && !(forest && this.inFan(x, z)) && !inRect(this.yard, x, z, m) && !inRect(this.houseYard, x, z, m) && !this.inClearing(x, z, m) && !this.views.some((v) => inRect(v.rect, x, z, m))
                && !FARM.paths.some(([x0, z0, x1, z1]) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m)
                && !FARM.structures.some((st) => Math.abs(x - st.x) < st.w / 2 + m && Math.abs(z - st.z) < st.d / 2 + m)
                && !FARM.lands.some((l) => Math.hypot(x - l.post.x, z - l.post.z) < m + 1.2) // (ni sobre su poste)
                && !this.hintSpots.some(([hx, hz, hr]) => Math.hypot(hx - x, hz - z) < m + (hr || 0.8)); // (hr: lo que ocupa, si es grande)
            // Lo que estira la parcela en cada punto (área en el mundo de una casilla suya): donde
            // estira más, se ponen más cosas, para que en el mapa quede igual de tupido
            const areaAt = (x, z) => {
                const a = stretchLocal(x, z), b = stretchLocal(x + 1, z), c = stretchLocal(x, z + 1);
                return Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
            };
            let jSum = 0, jMax = 0;
            for (let i = 0; i < 64; i++) {
                const j = areaAt(Z.x + Math.random() * Z.w, Z.z + Math.random() * Z.d);
                jSum += j;
                jMax = Math.max(jMax, j);
            }
            jMax *= 1.15;
            // El bosque, a manchas: más tupido en unas y con claros en otras
            const clump = (w) => 0.25 + 0.75 * Math.min(1, Math.max(0, 0.5 + 0.35 * (Math.sin(w.x * 0.23 + 1.3) + Math.sin(w.z * 0.19 - 0.7) + Math.sin((w.x + w.z) * 0.11))));
            const spots = (n, m) => {
                const out = [];
                for (let j = 0, tries = 0; j < n && tries < n * 60; tries++) {
                    const x = Z.x + Math.random() * Z.w, z = Z.z + Math.random() * Z.d;
                    if (Math.random() * jMax > areaAt(x, z) || !free(x, z, m)) continue;
                    const w = toWorld(x, z);
                    if ((forest && Math.random() > clump(w)) || crowded(w.x, w.z, m) || onPathWorld(w, m)) continue;
                    out.push([x, z]);
                    const key = cell(w.x, w.z);
                    if (!taken.has(key)) taken.set(key, []);
                    taken.get(key).push([w.x, w.z, m]);
                    j++;
                }
                return out;
            };
            // Cantidades según lo que ocupa la zona en el mapa (k: en los campos, algo menos de árbol;
            // matorral, chatarra y piedras, sueltos: las zonas son grandes)
            const area = Z.w * Z.d * (jSum / 64);
            const cap = (n, max) => Math.min(max, Math.round(n)); // (con tope: hay zonas enormes)
            const tr = spots(cap(area * 0.18 * k, forest ? 900 : 200), 1.05);
            // (en el bosque del mercader, la mitad son pinos)
            if (forest) tr.forEach((p, i) => (i % 2 ? pines : trees).push(p));
            else trees.push(...tr);
            bush.push(...spots(cap(area * 0.1, 160), 0.45).map(([x, z]) => { const h = 0.4 + Math.random() * 0.1; return { x, y: h / 2, z, sx: 0.7 + Math.random() * 0.5, sy: h, sz: 0.6 + Math.random() * 0.4, ry: Math.random() * 3 }; })); // (de alto distinto: se solapan)
            // El bosque del comerciante: solo árboles, matorral y piedras (sin chatarra)
            if (!forest) pieces.push(...junkyard({ x0: Z.x, z0: Z.z, x1: Z.x + Z.w, z1: Z.z + Z.d, px: 9999, pz: 9999, count: cap(area * 0.09, 120), s: 0.42, layers: [], inside: (x, z) => free(x, z, 0.4) && !onPathWorld(toWorld(x, z), 0.4) }).pieces);
            rocks.push(...spots(cap(area * 0.03, 50), 0.3).map(([x, z]) => ({ x, y: 0.1, z, sx: 0.45, sy: 0.24, sz: 0.35, ry: Math.random() })));
        }
        const n0 = this.animated.length;
        const { trunks, leaves } = treeParts(trees);
        // Pinos: tronco y tres pisos de copa en punta, verde oscuro
        const pt = [], pl = [];
        pines.forEach(([x, z], i) => {
            const s = 0.85 + Math.random() * 0.6;
            pt.push({ x, y: 0.4 * s, z, sx: 0.28 * s, sy: 0.8 * s, sz: 0.28 * s });
            [[1.6, 0.8, 1.2], [1.15, 0.7, 1.9], [0.7, 0.6, 2.5]].forEach(([w, h, y], k) => pl.push({ x, y: y * s, z, sx: w * s, sy: h * s, sz: w * s, ry: 0.78 + i, k }));
        });
        if (pines.length) {
            this.addHulled(0x6a4424, pt, 0.4);
            const pm = this.addLeafy(0xffffff, pl, 0.45, 0.6);
            pl.forEach((p, i) => pm.setColorAt(i, _c.setHex([0x2f6f3a, 0x377a40, 0x3f8646][p.k]).offsetHSL(0, 0, (Math.random() - 0.5) * 0.05)));
        }
        this.addHulled(0x7a4f2a, trunks, 0.4);
        const lm = this.addLeafy(0xffffff, leaves, 0.45);
        leaves.forEach((p, i) => lm.setColorAt(i, _c.setHex(this.theme.leaves[(p.k + i) % 3]).offsetHSL(0, 0, (Math.random() - 0.5) * 0.06)));
        // Matorral: matas bajas y anchas de hojas oscuras
        const bm = this.addHulled(0xffffff, bush, 0.35);
        bush.forEach((_, i) => bm.setColorAt(i, _c.setHex([0x3d7a2c, 0x4a8a34, 0x5a7a2a][i % 3])));
        const jm = this.addHulled(0xffffff, pieces, 0.35);
        pieces.forEach((p, i) => jm.setColorAt(i, _c.setHex(p.color)));
        this.addHulled(0xa8a49c, rocks, 0.3);
        this.wild = this.animated.slice(n0);
    }

    // Adelantos: en cada terreno aún bloqueado asoman, entre la porquería, unas cuantas plantas de lo
    // que tendrá (espigas, vallas de salto, rocas con su cabra, luciérnagas...). Se van al desbloquearlo
    // Dónde van las plantas de muestra (antes que lo abandonado, que les deja un claro alrededor
    // para que se vean)
    pickHints() {
        this.hintSpots = [];
        this.hintBy = {};
        for (const v of this.views) {
            if (!v.locked) continue;
            // Bastantes (según el tamaño de la zona) y grandes, para que se vea bien lo que vendrá
            const Z = v.zone, spots = [], want = Math.min(34, Math.max(12, Math.round(Z.w * Z.d * 0.07)));
            // (la laguna o la piscina: una sola, grande, en el centro)
            if (v.crop === 'fish' || v.crop === 'sunflower') {
                this.hintBy[v.id] = [[Z.x + Z.w / 2, Z.z + Z.d / 2, 6]];
                this.hintSpots.push(...this.hintBy[v.id]);
                continue;
            }
            for (let tries = 0; spots.length < want && tries < 900; tries++) {
                const x = Z.x + 0.8 + Math.random() * (Z.w - 1.6), z = Z.z + 0.8 + Math.random() * (Z.d - 1.6);
                if (FARM.paths.some(([x0, z0, x1, z1]) => x > x0 - 0.7 && x < x1 + 0.7 && z > z0 - 0.7 && z < z1 + 0.7)) continue;
                if (spots.some(([a, b]) => Math.hypot(a - x, b - z) < 1.5)) continue;
                spots.push([x, z]);
            }
            this.hintBy[v.id] = spots;
            this.hintSpots.push(...spots);
        }
    }

    buildHints() {
        const solid = [], thin = [];
        for (const v of this.views) for (const [x, z] of this.hintBy[v.id] || []) this.hintPlant(v.crop, x, z, v.id, solid, thin);
        this.hints = [];
        if (solid.length) {
            const m = this.addHulled(0xffffff, solid, 0.5);
            solid.forEach((p, i) => m.setColorAt(i, _c.setHex(p.color)));
            this.hints.push(...this.animated.slice(-2));
        }
        if (thin.length) {
            const m = new THREE.InstancedMesh(box(1, 1, 1), toon(0xffffff), thin.length);
            thin.forEach((p, i) => m.setColorAt(i, _c.setHex(p.color)));
            this.hints.push(this.addAnimated(m, thin, 0.5));
        }
    }

    // Una planta de muestra de un cultivo (piezas con contorno en solid; tallos finos en thin)
    hintPlant(crop, x, z, field, solid, thin) {
        const r = Math.random() * Math.PI, k = 1.45; // más grandes que las de verdad, para que se lean
        const add = (list, dx, y, dz, sx, sy, sz, color, ry = 0) => list.push({ x: x + dx * k, y: y * k, z: z + dz * k, sx: sx * k, sy: sy * k, sz: sz * k, ry, color, field });
        if (crop === 'wheat') {
            for (let k = 0; k < 6; k++) {
                const a = k * 1.1 + r, d = 0.08 + (k % 3) * 0.08, h = 0.7 + (k % 2) * 0.2;
                add(thin, Math.sin(a) * d, h / 2, Math.cos(a) * d, 0.05, h, 0.05, 0xd8b040);
                add(thin, Math.sin(a) * d, h + 0.12, Math.cos(a) * d, 0.1, 0.24, 0.1, 0xf6cf4a);
            }
        } else if (crop === 'tomato') {
            // Una valla de salto de muestra (dos postes y sus barras) y una herradura en el suelo
            for (const dx of [-0.42, 0.42]) add(solid, dx, 0.3, 0, 0.1, 0.6, 0.1, 0xc8402e, r);
            add(solid, 0, 0.24, 0, 0.9, 0.07, 0.07, 0xffffff, r);
            add(solid, 0, 0.44, 0, 0.9, 0.07, 0.07, 0xc8402e, r);
            add(solid, 0.2, 0.03, 0.35, 0.3, 0.05, 0.08, 0xe8b830, r);
        } else if (crop === 'pumpkin') {
            // Un montículo de rocas de muestra con su cabra encima
            const C = CROPS.pumpkin, rx = Math.sin(r), rz = Math.cos(r);
            add(solid, 0, 0.2, 0, 1.1, 0.4, 0.9, C.rocks[0]);
            add(solid, 0.1, 0.55, -0.05, 0.7, 0.3, 0.6, C.rocks[2]);
            add(solid, 0, 0.98, 0, 0.26, 0.24, 0.44, C.coat[0], r);
            add(solid, rx * 0.26, 1.2, rz * 0.26, 0.16, 0.18, 0.2, C.coat[0], r);
            add(solid, rx * 0.22, 1.36, rz * 0.22, 0.04, 0.14, 0.04, C.horn, r);
            for (const [a, b] of [[0.08, 0.14], [-0.08, 0.14], [0.08, -0.14], [-0.08, -0.14]]) add(thin, rx * b + rz * a, 0.78, rz * b - rx * a, 0.06, 0.24, 0.06, C.coat[0]);
        } else if (crop === 'milk') {
            // Una vaca de muestra: cuerpo con su mancha, cabeza, patas y la ubre rosa
            const rx = Math.sin(r), rz = Math.cos(r);
            add(solid, 0, 0.62, 0, 0.42, 0.34, 0.8, 0xf6f3ea, r);
            add(solid, 0, 0.8, 0, 0.36, 0.04, 0.24, 0x2a2622, r);
            add(solid, rx * 0.5, 0.74, rz * 0.5, 0.26, 0.24, 0.24, 0xf6f3ea, r);
            add(solid, rx * 0.66, 0.68, rz * 0.66, 0.2, 0.12, 0.08, 0xf2a0b0, r);
            for (const [a, b] of [[0.12, 0.28], [-0.12, 0.28], [0.12, -0.28], [-0.12, -0.28]]) add(solid, rx * b + rz * a, 0.22, rz * b - rx * a, 0.1, 0.44, 0.1, 0xf6f3ea);
            add(solid, -rx * 0.1, 0.4, -rz * 0.1, 0.22, 0.12, 0.2, 0xf2a0b0, r);
        } else if (crop === 'fish') {
            // La laguna de muestra (una sola, grande): agua a cuadros con su orilla de arena, unas
            // cañas y un par de peces saltando
            const R = 3.4;
            for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
                const d = Math.hypot(a, b * 1.1) + Math.sin(a * 1.3 + b * 0.7) * 0.4;
                if (d < R) add(solid, a, 0.02, b, 1, 0.04, 1, (a + b) & 1 ? 0x4aa8e0 : 0x3f98d4);
                else if (d < R + 0.9) {
                    add(solid, a, 0.02, b, 1, 0.04, 1, (a + b) & 1 ? 0xd9c48a : 0xccb67a);
                    if ((a * 7 + b * 3) % 5 === 0) add(thin, a + 0.2, 0.4, b, 0.06, 0.8, 0.06, 0x6a9a3a);
                }
            }
            for (const [dx, dz, c, y] of [[-1, 0.5, 0xf0a040, 1.1], [1.4, -0.8, 0x9ab8d0, 0.8]]) {
                add(solid, dx, y, dz, 0.16, 0.2, 0.42, c, r);
                add(solid, dx + Math.sin(r) * -0.26, y + 0.05, dz + Math.cos(r) * -0.26, 0.04, 0.24, 0.12, 0xd87a28, r);
            }
        } else if (crop === 'truffle') {
            // Un cerdo de muestra: cuerpo rosa, cabeza con su hocico, patas y una mancha de barro
            const rx = Math.sin(r), rz = Math.cos(r);
            add(solid, 0, 0.5, 0, 0.5, 0.42, 0.8, 0xf2a8b0, r);
            add(solid, rx * 0.5, 0.56, rz * 0.5, 0.36, 0.32, 0.28, 0xf2a8b0, r);
            add(solid, rx * 0.68, 0.5, rz * 0.68, 0.2, 0.14, 0.08, 0xe0889a, r);
            add(solid, 0, 0.72, 0, 0.3, 0.04, 0.3, 0x7a5232, r);
            for (const [a, b] of [[0.15, 0.25], [-0.15, 0.25], [0.15, -0.25], [-0.15, -0.25]]) add(solid, rx * b + rz * a, 0.16, rz * b - rx * a, 0.11, 0.32, 0.11, 0xf2a8b0);
        } else if (crop === 'wool') {
            // Una oveja de muestra: su bola de lana, la cabeza oscura y las patas
            const rx = Math.sin(r), rz = Math.cos(r);
            add(solid, 0, 0.62, 0, 0.62, 0.52, 0.72, 0xfaf6ec, r);
            add(solid, 0, 0.9, 0, 0.4, 0.2, 0.44, 0xf0e8d6, r);
            add(solid, rx * 0.42, 0.72, rz * 0.42, 0.22, 0.24, 0.24, 0x3a2e2a, r);
            for (const [a, b] of [[0.13, 0.2], [-0.13, 0.2], [0.13, -0.2], [-0.13, -0.2]]) add(solid, rx * b + rz * a, 0.2, rz * b - rx * a, 0.09, 0.4, 0.09, 0x3a2e2a);
        } else if (crop === 'egg') {
            // Una gallina de muestra: cuerpo, cola, cabeza con cresta y pico, y un huevo al lado
            const rx = Math.sin(r), rz = Math.cos(r);
            add(solid, 0, 0.42, 0, 0.34, 0.3, 0.44, 0xfaf6ec, r);
            add(solid, -rx * 0.24, 0.56, -rz * 0.24, 0.24, 0.26, 0.14, 0xf0e6d0, r);
            add(solid, rx * 0.2, 0.68, rz * 0.2, 0.2, 0.22, 0.2, 0xfaf6ec, r);
            add(solid, rx * 0.2, 0.83, rz * 0.2, 0.06, 0.1, 0.16, 0xe8352a, r);
            add(solid, rx * 0.34, 0.67, rz * 0.34, 0.1, 0.06, 0.1, 0xf0a020, r);
            for (const a of [-0.08, 0.08]) add(thin, rz * a, 0.14, -rx * a, 0.05, 0.28, 0.05, 0xf0a020);
            add(solid, rz * 0.4, 0.17, -rx * 0.4, 0.22, 0.3, 0.22, 0xfff6e6);
        } else if (crop === 'honey') {
            // Una colmena de muestra (cajas con su tejadillo) entre flores, y una abeja
            add(solid, 0, 0.3, 0, 0.6, 0.6, 0.5, 0xf0d080, r);
            add(solid, 0, 0.66, 0, 0.72, 0.1, 0.62, 0xb07a44, r);
            add(solid, 0, 0.12, 0, 0.62, 0.04, 0.52, 0xd8b060, r);
            for (const [dx, dz, c] of [[0.6, 0.3, 0xff7ae0], [-0.5, 0.4, 0xffe03a], [0.3, -0.6, 0x5af0ff]]) {
                add(thin, dx, 0.18, dz, 0.05, 0.36, 0.05, 0x3d8a2c);
                add(solid, dx, 0.4, dz, 0.16, 0.12, 0.16, c);
            }
            add(solid, 0.4, 1.0, 0.1, 0.16, 0.12, 0.12, 0xffd23f);
            add(solid, 0.4, 0.86, 0.1, 0.1, 0.12, 0.1, 0xffb020);
        } else if (crop === 'sunflower') {
            // La piscina de muestra (una sola, grande): agua honda con su borde de hormigón, una
            // almeja abierta con su perla
            const R = 3;
            for (let a = -4; a <= 4; a++) for (let b = -3; b <= 3; b++) {
                const edge = Math.abs(a) > R || Math.abs(b) > R - 1;
                add(solid, a, edge ? 0.18 : 0.02, b, 1, edge ? 0.36 : 0.04, 1, edge ? POOL_RIM[(a + b) & 1] : POOL[(a + b) & 1]);
            }
            const C = CROPS.sunflower;
            add(solid, 0, 0.1, 0, 0.6, 0.12, 0.5, C.shell[0]);
            add(solid, 0, 0.32, -0.18, 0.6, 0.12, 0.5, C.shell[1]);
            add(solid, 0, 0.22, 0.05, 0.18, 0.18, 0.18, C.pearl);
        } else if (crop === 'corn') {
            // Hierba alta de muestra con un par de luciérnagas encima
            const C = CROPS.corn;
            for (const [dx, dz, h] of [[0, 0, 0.9], [0.3, 0.2, 0.7], [-0.25, 0.15, 0.6]]) add(thin, dx, h / 2, dz, 0.06, h, 0.12, C.leaves[0]);
            for (const [dx, y, dz] of [[0.3, 1.1, -0.1], [-0.35, 0.8, 0.3]]) {
                add(solid, dx, y, dz, 0.12, 0.1, 0.18, C.body);
                add(solid, dx, y, dz - 0.14, 0.12, 0.12, 0.12, C.glow);
            }
        }
    }

    // Instante en que brota cada planta: al empezar, en ola desde el centro de la granja; al
    // mejorar, en ola desde el borde del campo viejo (old); al limpiar, desde el centro del campo
    sproutTime(v, x, z, old, fromCenter) {
        if (fromCenter) return this.clock + 0.2 + Math.hypot(x - v.rect.cx, z - v.rect.cz) * 0.12;
        if (!old) return 0.8 + Math.hypot(x - this.cx, z - this.cz) * 0.03;
        const dx = Math.max(0, old.x - x, x - old.x - old.w), dz = Math.max(0, old.z - z, z - old.z - old.d);
        return this.clock + 0.1 + Math.hypot(dx, dz) * 0.12;
    }

    // Plantas del campo v. Se conservan las que ya había (por su sitio) y las nuevas brotan.
    //   Trigo: tallos finos (sin contorno, para que se lean a píxel fino) con su espiga.
    //   Perlas: almejas en el fondo de la piscina, que se abren y se cierran.
    //   Luciérnagas: matas de hierba alta y, de noche, las luciérnagas encima.
    //   (las cabras, como los demás animales: buildHerd)
    buildPlants(v, old = null, fromCenter = false) {
        if (CROPS[v.crop].pasture) return this.buildHerd(v);
        const f = v.rect, wheat = v.crop === 'wheat', n0 = { wheat: v.level >= 2 ? 1.5 : PER_TILE, corn: 1.2, honey: 1.3, sunflower: 0.55 }[v.crop] || 1;
        const prev = new Map(v.plants.map((s) => [s.key, s]));
        v.plants = [];
        for (let tx = f.x; tx < f.x + f.w; tx++) for (let tz = f.z; tz < f.z + f.d; tz++) {
            if (!this.inField(v, tx + 0.5, tz + 0.5)) continue; // (su forma)
            // Donde la parcela se estira para llenar su zona, más plantas por casilla (las mismas por
            // casilla del mundo)
            const a0 = stretchLocal(tx, tz), a1 = stretchLocal(tx + 1, tz), a2 = stretchLocal(tx, tz + 1);
            const k = Math.sqrt(Math.abs((a1.x - a0.x) * (a2.z - a0.z) - (a1.z - a0.z) * (a2.x - a0.x)));
            const n = Math.max(1, Math.min(n0 + 3, Math.round(n0 * k)));
            for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
                const key = `${tx},${tz},${a},${b},${n}`;
                const x = tx + (a + 0.5) / n, z = tz + (b + 0.5) / n;
                const keep = prev.get(key);
                if (keep) {
                    v.plants.push(keep);
                    continue;
                }
                const j = wheat ? 0.12 : n > 1 ? 0.15 : 0.2;
                const w = stretchLocal(x, z);
                v.plants.push({
                    key,
                    wx: w.x,
                    wz: w.z,
                    t0: this.sproutTime(v, x, z, old, fromCenter),
                    x: x + (Math.random() - 0.5) * j,
                    z: z + (Math.random() - 0.5) * j,
                    h: wheat ? 0.75 + Math.random() * 0.3 : 0.85 + Math.random() * 0.25,
                    ph: Math.random() * 6,
                    tilt: (Math.random() - 0.5) * 0.12,
                    ry: Math.random() * Math.PI,
                    tone: Math.random(),
                });
            }
        }
        // (las almejas, solo dentro de la piscina)
        if (v.crop === 'sunflower') v.plants = v.plants.filter((p) => this.inPond(v, p.x, p.z, -0.5));
        for (const m of v.meshes) {
            if (m.parent) m.parent.remove(m);
            m.dispose();
        }
        const count = v.plants.length;
        // (con su madurez: maduro, bota y se le enciende el borde; y el viento, de poco, porque son bajas)
        if (!v.mats) {
            v.ripeU = { value: 0 };
            v.mats = [0, 1, 2, 3].map(() => vegetation(toon(0xffffff), { wind: 2, ripe: v.ripeU }));
        }
        if (wheat) {
            // Tallos y espigas. Las espigas no cambian de color: maduras doradas, con dos tonos
            v.meshes = [this.dynamic(v, new THREE.InstancedMesh(box(1, 1, 1), v.mats[0], count)), this.dynamic(v, new THREE.InstancedMesh(box(1, 1, 1), v.mats[1], count))];
            v.plants.forEach((s, i) => v.meshes[1].setColorAt(i, _c.setHex(s.tone < 0.5 ? CROPS.wheat.ear : CROPS.wheat.earDark)));
        } else if (v.crop === 'honey') {
            // Colmenas (una de cada tres plantas; las demás, matas de flores): caja, tejadillo y
            // dos flores por planta
            // (pocas colmenas, sueltas, y cada vez más flores por planta con el nivel: un prado en flor)
            v.plants.forEach((s, i) => (s.hive = hash(Math.floor(s.x / 4), Math.floor(s.z / 4), 7) < 0.5 && i % 25 === 0));
            v.meshes = [
                this.dynamic(v, new THREE.InstancedMesh(box(1, 1, 1), v.mats[0], count)),
                this.dynamic(v, new THREE.InstancedMesh(box(1, 1, 1), v.mats[1], count)),
                this.dynamic(v, new THREE.InstancedMesh(box(1, 1, 1), v.mats[2], count * FLOWERS)),
                this.dynamic(v, new THREE.InstancedMesh(box(1, 1, 1), v.mats[3], count * FLOWERS)),
                // (por flor k, la planta i va en k * count + i: así solo se dibujan las que tocan)
            ];
            const H = CROPS.honey;
            v.plants.forEach((s, i) => {
                v.meshes[1].setColorAt(i, _c.setHex(H.roof));
                for (let k = 0; k < FLOWERS; k++) {
                    v.meshes[2].setColorAt(k * count + i, _c.setHex(H.flowers[(i * 3 + k * 5) % H.flowers.length]).offsetHSL(0, 0, (hash(i, k, 3) - 0.5) * 0.12));
                    v.meshes[3].setColorAt(k * count + i, _c.setHex(0x4a9a34));
                }
            });
        } else if (v.crop === 'sunflower') {
            // Almejas: la concha de abajo, la de arriba (que se abre), su interior rosa y la perla
            v.meshes = [0, 1, 2, 3].map((k) => this.dynamic(v, new THREE.InstancedMesh(box(1, 1, 1), v.mats[k], count)));
            const C = CROPS.sunflower;
            v.plants.forEach((s, i) => {
                for (const k of [0, 1]) v.meshes[k].setColorAt(i, _c.setHex(C.shell[i % C.shell.length]));
                v.meshes[2].setColorAt(i, _c.setHex(C.inside));
                v.meshes[3].setColorAt(i, _c.setHex(C.pearl));
            });
        } else if (v.crop === 'corn') {
            // Matas de hierba (una por planta y dos briznas largas) y la luciérnaga (que brilla:
            // sin luz)
            if (!v.glowMat) v.glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
            v.meshes = [
                this.dynamic(v, new THREE.InstancedMesh(box(1, 1, 1), v.mats[0], count)),
                this.dynamic(v, new THREE.InstancedMesh(box(1, 1, 1), v.mats[1], count * 2)),
                glow(this.dynamic(v, new THREE.InstancedMesh(box(1, 1, 1), v.glowMat, count))),
            ];
            const C = CROPS.corn;
            v.plants.forEach((s, i) => {
                v.meshes[0].setColorAt(i, _c.setHex(C.leaves[i % 3]).offsetHSL(0, 0, (s.tone - 0.5) * 0.06));
                for (let k = 0; k < 2; k++) v.meshes[1].setColorAt(i * 2 + k, _c.setHex(C.leaves[(k + i + 1) % 3]).offsetHSL(0, 0, (s.tone - 0.5) * 0.06));
                v.meshes[2].setColorAt(i, _c.setHex(C.glow));
            });
        }
        v.fresh = true; // (se colocan ya, sin esperar al siguiente paso de la animación)
        v.settle = v.plants.reduce((t, s) => Math.max(t, s.t0 || 0), 0) + 0.6; // (hasta que acaban de brotar)
        // Lo que queda fuera de cámara no se dibuja: la esfera de todo el campo (en su parcela)
        if (v.plants.length) {
            let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
            for (const p of v.plants) {
                x0 = Math.min(x0, p.wx); x1 = Math.max(x1, p.wx);
                z0 = Math.min(z0, p.wz); z1 = Math.max(z1, p.wz);
            }
            const sphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, 1, (z0 + z1) / 2), Math.hypot(x1 - x0, 3, z1 - z0) / 2 + 2);
            for (const m of v.meshes) {
                m.boundingSphere = sphere;
                m.frustumCulled = true;
            }
        }
    }

    // Terreno abandonado: chatarra oxidada por todo el campo y el montón con el barril rojo
    buildJunk(v) {
        const f = v.rect;
        const { pieces, barrel } = junkyard({ x0: f.x + 0.3, z0: f.z + 0.3, x1: f.x + f.w - 0.3, z1: f.z + f.d - 0.3, px: f.cx, pz: f.cz, count: Math.round(f.w * f.d * 0.6), s: 0.42 });
        const all = [...pieces.filter((p) => this.inField(v, p.x, p.z)), ...barrelParts(barrel)];
        const n0 = this.animated.length;
        const m = this.addHulled(0xffffff, all, 0.3);
        all.forEach((p, i) => m.setColorAt(i, _c.setHex(p.color)));
        v.junk = this.animated.slice(n0); // se quitan al limpiar el terreno
        v.barrelTop = barrel.y + barrel.h;
    }

    // El campo v pasa a otro nivel: la tierra arada se extiende, lo que queda debajo se aparta
    // y las plantas nuevas brotan
    setLevel(id, level) {
        const v = this.fields[id];
        if (level === v.level) return;
        const old = v.rect;
        v.level = level;
        v.rect = fieldRect(v.def, level);
        this.refreshGround();
        if (!v.locked) this.buildPlants(v, old);
    }

    // Torreta automática del campo: sacos terreros en cada esquina (por dentro) y la torreta, que
    // va de unos a otros (pop: aparece con un bote)
    setTurrets(id, pop = true) {
        const v = this.fields[id];
        if (v.turret) return;
        const f = v.rect, m = 0.5, S = 1.35;
        v.bases = [[f.x + m, f.z + m], [f.x + f.w - m, f.z + m], [f.x + f.w - m, f.z + f.d - m], [f.x + m, f.z + f.d - m]].map(([x, z]) => {
            const b = new Sandbags(this.theme.outline), at = stretchLocal(x, z);
            b.root.position.set(at.x, 0, at.z);
            b.root.scale.setScalar(S);
            this.groupAt(f.cx, f.cz).add(b.root);
            return b;
        });
        const t = (v.turret = new Turret(this.theme.outline));
        t.root.scale.setScalar(S);
        t.corner = 2; // empieza en la esquina de la derecha (la de cerca)
        t.root.position.copy(v.bases[2].root.position).setY(v.bases[2].top * S);
        t.yaw = Math.atan2(f.cx - t.root.position.x, f.cz - t.root.position.z);
        t.hopT = TURRETS.hop;
        this.groupAt(f.cx, f.cz).add(t.root);
        if (pop) this.startDrop(v);
    }

    // La llegada de la torreta (al comprarla): los sacos terreros caen del cielo uno a uno en sus
    // esquinas; luego baja la torreta en paracaídas, se posa, suelta el paracaídas, gira la cabeza
    // y suelta una ráfaga de prueba. onDrop(kind, x, z) avisa a main.js de cada golpe ('bag',
    // 'land', 'ready') para el polvo, el sonido y el temblor.
    startDrop(v) {
        const chute = new THREE.Group();
        const RED = 0xc8402e, WHITE = 0xfff3d6;
        for (let i = 0; i < 5; i++) {
            const m = new THREE.Mesh(box(0.5, 0.18, 1.6), toon(i % 2 ? WHITE : RED));
            m.position.set((i - 2) * 0.46, 2.1 - Math.abs(i - 2) * 0.16, 0);
            m.rotation.z = -(i - 2) * 0.22;
            chute.add(m);
        }
        for (const s of [-1, 1]) for (const z of [-0.6, 0.6]) {
            const c = new THREE.Mesh(box(0.03, 1.5, 0.03), toon(0x2a1a0e));
            c.position.set(s * 0.5, 1.2, z);
            c.rotation.z = s * 0.4;
            chute.add(c);
        }
        v.turret.root.add(chute);
        v.drop = { t: 0, chute, y: v.turret.root.position.y, landed: false, bags: v.bases.map(() => false), ready: false };
        for (const b of v.bases) b.root.position.y = 40;
        v.turret.root.position.y = 40;
    }

    updateDrop(v, dt) {
        const D = v.drop, t = (D.t += dt), T = v.turret, S = T.root.scale.x;
        // Los sacos: cada uno cae acelerando y se aplasta un poco al llegar
        v.bases.forEach((b, i) => {
            const a = 0.15 + i * 0.28, k = Math.min(1, Math.max(0, (t - a) / 0.35));
            b.root.position.y = 12 * (1 - k * k);
            const sq = Math.max(0, 1 - (t - a - 0.35) / 0.18);
            b.root.scale.y = S * (k >= 1 ? 1 - 0.3 * sq : 1);
            if (k >= 1 && !D.bags[i]) {
                D.bags[i] = true;
                if (this.onDrop) this.onDrop('bag', b.root.position.x, b.root.position.z);
            }
        });
        // La torreta en paracaídas: baja balanceándose
        const k = Math.min(1, Math.max(0, (t - 1.3) / 1.6));
        T.root.position.y = D.y + 16 * (1 - k);
        T.root.rotation.z = k < 1 ? Math.sin(t * 3) * 0.12 * (1 - k) : 0;
        if (k >= 1 && !D.landed) {
            D.landed = true;
            if (this.onDrop) this.onDrop('land', T.root.position.x, T.root.position.z);
        }
        // Suelta el paracaídas, que cae a un lado y se encoge
        if (D.landed && D.chute.parent) {
            const c = Math.min(1, (t - 2.9) / 0.5);
            D.chute.rotation.z = c * 1.2;
            D.chute.position.set(c * 0.8, -c * 1.2, 0);
            D.chute.scale.setScalar(Math.max(0.0001, 1 - c));
            if (c >= 1) T.root.remove(D.chute);
        }
        // Se despereza: la cabeza da dos vueltas y suelta una ráfaga al aire
        if (t > 3.0) {
            const s = Math.min(1, (t - 3.0) / 0.7);
            T.head.rotation.y = T.yaw + s * Math.PI * 4;
            T.flash.visible = t > 3.3 && Math.sin(t * 60) > 0;
        }
        if (t > 3.8) {
            T.flash.visible = false;
            T.head.rotation.y = T.yaw;
            v.drop = null;
            if (this.onDrop) this.onDrop('ready', T.root.position.x, T.root.position.z);
        }
    }

    // Dónde ha recogido la torreta su última mata (para el +1 del mapa): lo que está acribillando,
    // o una mata al azar
    turretSpot(id) {
        const v = this.fields[id];
        if (!v.turret || !v.plants.length) return null;
        if (v.turret.tgt) return { x: v.turret.tgt.x, z: v.turret.tgt.z };
        const s = v.plants[(Math.random() * v.plants.length) | 0];
        return { x: s.x, z: s.z };
    }

    // La torreta de un campo maduro no para de tirotearlo a ráfagas (elige una mata, la apunta, le
    // suelta su ráfaga y a por otra) y cada poco salta a otra esquina. Cada bala: trazada y
    // onTurretHit(x, z, n). empty: sin munición
    updateTurrets(v, dt, ripe, empty = false) {
        const t = v.turret;
        if (!t.hopping) t.setOff(empty);
        t.update(dt);
        if (t.hopping) return;
        // Sin munición: apagada en su esquina, sin disparar y echando humo (hasta que se recargue)
        if (empty) {
            t.tgt = null;
            if (t.puff && this.onTurretOff) this.onTurretOff(t.root.position.x, t.root.position.y + 0.9 * t.root.scale.y, t.root.position.z);
            return;
        }
        if ((t.hopT -= dt) <= 0 && !t.tgt) {
            t.hopT = TURRETS.hop;
            t.corner = (t.corner + (Math.random() < 0.5 ? 1 : 3)) % 4; // a la esquina de al lado (nunca en diagonal)
            const b = v.bases[t.corner];
            t.hopTo(b.root.position.x, b.top * b.root.scale.y, b.root.position.z);
            return;
        }
        if (!ripe || !v.plants.length) {
            t.tgt = null;
            return;
        }
        if (!t.tgt && (t.cool = (t.cool || 0) - dt) <= 0) {
            const s = v.plants[(Math.random() * v.plants.length) | 0];
            t.tgt = { x: s.x, z: s.z };
            const w = stretchLocal(s.x, s.z);
            t.aimAt(w.x, w.z, 1.3);
            t.shots = TURRETS.burst;
            t.next = 0;
            t.wait = 0.8;
        }
        if (!t.tgt || (!t.aimed && (t.wait -= dt) > 0) || (t.next -= dt) > 0) return;
        t.next = TURRETS.rate;
        t.fire();
        const from = t.muzzle.getWorldPosition(new THREE.Vector3());
        const to = new THREE.Vector3(t.tgt.x + (Math.random() - 0.5) * 0.6, 0.3 + Math.random() * 0.4, t.tgt.z + (Math.random() - 0.5) * 0.6);
        const tw = this.world(to.x, to.y, to.z, new THREE.Vector3()); // (la trazada, en el mundo)
        const beam = new THREE.Mesh(box(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xfff6dc }));
        beam.position.copy(from).lerp(tw, 0.5);
        beam.lookAt(tw);
        beam.scale.set(0.08, 0.08, from.distanceTo(tw));
        this.root.add(beam);
        this.shots.push({ beam, life: 0.06 });
        if (this.onTurretHit) this.onTurretHit(to.x, to.z, t.shots);
        // (los animales de cerca se sobresaltan con el disparo)
        if (v.herd) for (const s of v.plants) if (s.cow && Math.hypot(s.x - to.x, s.z - to.z) < 5) startle(s.cow, 1 - Math.hypot(s.x - to.x, s.z - to.z) / 6);
        if (--t.shots <= 0) {
            t.tgt = null;
            t.cool = TURRETS.cool * (0.5 + Math.random() * 0.6);
        }
    }

    updateShots(dt) {
        this.shots = this.shots.filter((sh) => {
            if ((sh.life -= dt) > 0) return true;
            this.root.remove(sh.beam);
            sh.beam.material.dispose();
            return false;
        });
    }

    // Terreno limpio (tras la explosión del barril): se quita la chatarra, la tierra queda arada
    // y las plantas brotan desde el centro
    unlock(id) {
        const v = this.fields[id];
        if (!v.locked) return;
        // (si es de una parcela en venta, también queda tuya: DEBUG la desbloquea sin comprarla)
        const land = FARM.lands.find((l) => l.field === id);
        if (land) this.ownLand(land.id, false);
        v.locked = false;
        this.shaded = this.shaded.filter((s) => !(v.junk || []).includes(s.e));
        for (const e of v.junk || []) {
            this.animated.splice(this.animated.indexOf(e), 1);
            this.root.remove(e.mesh);
            e.mesh.dispose();
        }
        v.junk = null;
        this.refreshGround();
        this.buildPlants(v, null, true);
    }

    // Árboles: el bosque por los huecos entre parcelas (Scenery decide dónde, en el mundo)
    buildTrees() {
        const { trunks, leaves } = treeParts(this.groves, true);
        this.shadows.trackInstances(this.addHulled(0x7a4f2a, trunks, 0.4), 2.6, SHADOW_GROUND);
        const lm = this.addLeafy(0xffffff, leaves, 0.45);
        leaves.forEach((p, i) => lm.setColorAt(i, _c.setHex(this.theme.leaves[(p.k + i) % 3]).offsetHSL(0, 0, (Math.random() - 0.5) * 0.06)));
    }

    // Matas de hierba alta, flores y piedras sobre el césped libre
    buildDecor() {
        const tufts = [], flowers = [], rocks = [], B = FARM.bounds;
        for (let r = B.z0; r < B.z1; r++) for (let c = B.x0; c < B.x1; c++) {
            if (!inParcel(c, r, 1) || !inShapeOf(c + 0.5, r + 0.5) || this.kindAt(c, r)) continue;
            const x = c + Math.random(), z = r + Math.random();
            if (this.views.some((v) => inRect(v.rect, x, z, 0.4))) continue; // ni pegado a un campo
            const p = Math.random();
            if (p < 0.08) tufts.push({ x, y: 0.12, z, sx: 0.3, sy: 0.24, sz: 0.3, ry: Math.random() });
            else if (p < 0.2) flowers.push({ x, y: 0.05, z, sx: 0.09, sy: 0.1, sz: 0.09 });
            else if (p < 0.215) rocks.push({ x, y: 0.1, z, sx: 0.4, sy: 0.22, sz: 0.3, ry: Math.random() });
        }
        const n0 = this.animated.length;
        const tm = this.addLeafy(0xffffff, tufts, 0.2, 2.5);
        tufts.forEach((_, i) => tm.setColorAt(i, _c.setHex(this.theme.leaves[i % 3])));
        const fm = new THREE.InstancedMesh(box(1, 1, 1), toon(0xffffff), Math.max(1, flowers.length));
        flowers.forEach((_, i) => fm.setColorAt(i, _c.setHex(this.theme.flowers[i % this.theme.flowers.length])));
        this.addAnimated(fm, flowers, 0.2);
        this.addHulled(0xa8a49c, rocks, 0.2);
        this.decor = this.animated.slice(n0);
    }

    // Nubes de cajas que cruzan el valle de lado a lado de la pantalla (todas en dos mallas: la
    // de color y la de contorno; cada fotograma se recolocan sus piezas)
    buildClouds() {
        const V = FARM.valley, parts = [];
        this.clouds = [];
        for (let i = 0; i < 18; i++) {
            const c = { u: Math.random() * V.w, v: 40 + Math.random() * (V.h - 30), y: 10 + Math.random() * 4, speed: 0.3 + Math.random() * 0.3, parts: [] };
            const n = 3 + (i % 3);
            for (let k = 0; k < n; k++) {
                c.parts.push({ dx: k * 1.1 - n * 0.55, dy: Math.random() * 0.3, dz: (Math.random() - 0.5) * 0.8, w: 1.6 + Math.random() * 1.6, h: 0.6 + Math.random() * 0.4, d: 1.2 + Math.random() });
            }
            parts.push(...c.parts);
            this.clouds.push(c);
        }
        this.cloudMesh = new THREE.InstancedMesh(box(1, 1, 1), toon(this.theme.clouds), parts.length);
        this.cloudHull = new THREE.InstancedMesh(box(1, 1, 1), outline(this.theme.outline), parts.length);
        for (const m of [this.cloudMesh, this.cloudHull]) {
            m.frustumCulled = false;
            m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            this.root.add(m);
        }
        this.updateClouds(0);
    }

    // En primera persona (en el prado de los patos): los bancos de nubes del borde, hundidos en el
    // mar de nubes (de cerca eran muros; asoman solo sus copas) y las nubes que cruzan el valle,
    // más arriba y más grandes (a 10-14 de alto parecían tablones flotando). Al salir, como estaban
    setFirstPerson(on) {
        this.fp = on;
        this.findEdgeClouds();
        for (const m of this.edgeClouds) m.position.y = on ? -FP_SINK : 0;
        this.updateClouds(0);
    }

    // Los bancos de nubes del borde del valle: fuera cuando se abren las Tierras Salvajes (el valle ya
    // no acaba ahí)
    // Los bancos de nubes del borde (las nubes y sus contornos): se buscan cada vez, porque se trocean
    // para recortarlos por cámara y sus mallas cambian
    findEdgeClouds() {
        this.edgeClouds = this.animated.filter((e) => e.positions.length && e.positions[0].sink).map((e) => e.mesh);
        return this.edgeClouds;
    }

    setEdgeClouds(on) {
        this.findEdgeClouds();
        this.edgeOff = !on;
        for (const m of this.edgeClouds) m.visible = on && !(this.far && this.animated.find((e) => e.mesh === m)?.hull);
    }

    updateClouds(dt) {
        const V = FARM.valley, fp = this.fp, k = fp ? FP_CLOUD_K : 1, kh = fp ? FP_CLOUD_H : 1, lift = fp ? FP_CLOUD_Y : 0;
        let i = 0;
        for (const c of this.clouds) {
            c.u += c.speed * dt;
            if (c.u > V.w + 30) c.u = -30;
            const [x, z] = V.toXZ(c.u, c.v);
            // (para su sombra en el suelo: el centro, lo alto y lo largo)
            c.x = x;
            c.z = z;
            c.wy = c.y + lift;
            c.rx = c.rx || Math.max(...c.parts.map((p) => Math.abs(p.dx) + p.w / 2)) + 0.4;
            for (const p of c.parts) {
                for (const [m, o] of [[this.cloudMesh, 0], [this.cloudHull, OUTLINE * 2]]) {
                    _d.position.set(x + p.dx * k, c.y + lift + p.dy * kh, z + p.dz * k);
                    _d.rotation.set(0, 0, 0);
                    _d.scale.set(p.w * k + o, p.h * kh + o, p.d * k + o);
                    _d.updateMatrix();
                    m.setMatrixAt(i, _d.matrix);
                }
                i++;
            }
        }
        this.cloudMesh.instanceMatrix.needsUpdate = this.cloudHull.instanceMatrix.needsUpdate = true;
    }

    dynamic(v, mesh) {
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        this.groupAt(v.zone.cx, v.zone.cz).add(mesh);
        return mesh;
    }

    // ¿Dentro de la forma del campo v? (cada campo, la suya)
    inField(v, x, z) {
        const seed = [...v.id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 7;
        return inFieldShape(v.rect, seed, x, z);
    }

    // El grupo de la parcela de un punto (en sus coordenadas de siempre); fuera, el de la raíz
    groupAt(x, z) {
        const P = toWorld(x, z).place;
        return P ? this.places[P.id] : this.root;
    }

    // De las coordenadas de siempre al mundo (out: Vector3)
    world(x, y, z, out = new THREE.Vector3()) {
        const w = toWorld(x, z, y);
        return out.set(w.x, w.y, w.z);
    }

    // Lo que mueve el viento (copas, matas): su color y su contorno, con el mismo vaivén
    addLeafy(color, pts, delay = 0, wind = 1) {
        const mesh = this.addHulled(color, pts, delay), hull = this.animated[this.animated.length - 1].mesh;
        vegetation(mesh.material, { wind });
        vegetation(hull.material, { wind });
        return mesh;
    }

    addHulled(color, pts, delay = 0, still = false) {
        const n = Math.max(1, pts.length);
        const mesh = new THREE.InstancedMesh(box(1, 1, 1), toon(color), n);
        const hull = new THREE.InstancedMesh(box(1, 1, 1), outline(this.theme.outline), n);
        this.addAnimated(mesh, pts, delay, still);
        this.addAnimated(hull, pts.map((p) => ({ ...p, sx: (p.sx || 1) + OUTLINE * 2, sy: (p.sy || 1) + OUTLINE * 2, sz: (p.sz || 1) + OUTLINE * 2 })), delay, still).hull = true;
        return mesh;
    }

    // still: ya en su sitio desde el primer fotograma, sin caer (el terreno: el suelo no se va
    // pintando a trozos al cargar, con el mar de nubes asomando por debajo)
    addAnimated(mesh, positions, extraDelay = 0, still = false) {
        mesh.frustumCulled = false;
        mesh.count = positions.length;
        const delays = positions.map((p) => (still ? -2 : Math.min(1.4, Math.hypot(p.x - this.cx, p.z - this.cz) * 0.035) + extraDelay));
        const entry = { mesh, positions, delays };
        this.animated.push(entry);
        this.root.add(mesh);
        this.layout(entry, 0);
        return entry;
    }

    layout({ mesh, positions, delays }, t) {
        positions.forEach((p, i) => {
            const k = Math.min(1, Math.max(0, (t - delays[i]) / 0.45));
            const s = k <= 0 ? 0.0001 : easeOutBack(k);
            let turn = 0;
            if (p.world) _d.position.set(p.x, p.y - (1 - k) * 3, p.z);
            else {
                // (dónde cae en el mundo se calcula una vez por sitio: estirar la parcela cuesta)
                if (p._lx !== p.x || p._lz !== p.z) {
                    const w = toWorld(p.x, p.z);
                    p._lx = p.x;
                    p._lz = p.z;
                    p._w = [w.x, w.y, w.z, w.place ? (w.place.rot || 0) * (Math.PI / 2) : 0]; // (girado como su parcela)
                }
                _d.position.set(p._w[0], p._w[1] + p.y - (1 - k) * 3, p._w[2]);
                turn = p._w[3];
            }
            _d.rotation.set(p.rx || 0, (p.ry || 0) + turn, p.rz || 0);
            // Lo apartado (bajo el campo) se encoge del todo: aplanado solo, su contorno quedaría como una mancha
            if (p.hide) _d.scale.setScalar(0.0001);
            else _d.scale.set(p.sx || 1, (p.sy || 1) * s, p.sz || 1);
            _d.updateMatrix();
            mesh.setMatrixAt(i, _d.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
    }

    // Lo que hay bajo un rayo de la cámara: un edificio, un campo o nada
    pick(ray) {
        if (ray.intersectObject(this.well.root, true).length) return { well: true };
        const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
        const vh = ray.intersectObject(this.village.root, true).find((h) => shown(h.object));
        if (vh) return { merchant: vh.object.userData.merchant || 'village' };
        const hits = ray.intersectObjects([...this.structures.filter((m) => m.root.visible).map((m) => m.root), this.compound.root], true);
        if (hits.length) return { structure: hits[0].object.userData.structure };
        // El suelo de cada parcela, a su altura: el más cercano en el que caiga el rayo
        let best = null;
        for (const P of PLACES) {
            const t = (P.h - ray.ray.origin.y) / ray.ray.direction.y;
            if (!(t > 0) || (best && t >= best.t)) continue;
            ray.ray.at(t, _p);
            const { x, z } = worldToPlace(P, _p.x, _p.z);
            if (x >= P.from[0] && x < P.from[0] + 30 && z >= P.from[1] && z < P.from[1] + 30) best = { t, x, z };
        }
        if (!best) return null;
        const v = this.views.find((w) => inRect(w.rect, best.x, best.z, 0.2));
        return v ? { field: v.id } : null;
    }

    // Todo ya montado, sin la animación de entrada (al llegar del prólogo: el suelo, los edificios y
    // las plantas ya en su sitio)
    skipIntro() {
        this.introT = INTRO_TIME + 0.5;
        this.clock = Math.max(this.clock, 30);
        for (const a of this.animated) this.layout(a, this.introT);
        for (const m of this.structures) {
            m.landed = true;
            m.root.position.y = 0;
            m.root.scale.setScalar(1);
        }
    }

    // Visto desde muy lejos (el botón MAPA): sin los contornos de lo pequeño (árboles, matas,
    // piedras, setos...) ni la decoración, que a esa distancia no se ven y cuestan mucho
    setFar(on) {
        if (this.far === on) return;
        this.far = on;
        for (const e of this.animated) if (e.hull) e.mesh.visible = !on && !(this.edgeOff && e.positions.length && e.positions[0].sink); // (las del borde, quitadas: siguen fuera)
        for (const e of this.decor) e.mesh.visible = !on;
    }

    // progress: { id: crecimiento de 0 a 1 } de cada campo
    update(dt, time, progress) {
        this.clock += dt;
        if (this.introT < INTRO_TIME + 0.5) {
            this.introT += dt;
            // (solo lo que está entrando: lo que aún no ha empezado sigue escondido y lo que ya ha
            // caído no se mueve; cada entrada guarda cuándo empieza y cuándo acaba)
            for (const a of this.animated) {
                if (a.t0 === undefined) {
                    a.t0 = Math.min(...a.delays);
                    a.t1 = Math.max(...a.delays) + 0.45;
                }
                if (this.introT < a.t0 || a.settled) continue;
                this.layout(a, this.introT);
                if (this.introT >= a.t1) a.settled = true;
            }
        }
        // Los edificios caen del cielo, cada uno a su tiempo
        this.structures.forEach((m, i) => {
            const k = Math.min(1, Math.max(0, (this.introT - 0.5 - i * 0.12) / 0.5));
            m.root.position.y = (1 - k * k) * 8;
            if (k < 1) m.root.scale.setScalar(k <= 0 ? 0.0001 : 1);
            else if (!m.landed) {
                m.landed = true;
                m.root.scale.setScalar(1);
                m.select();
                if (this.onLand && m.root.visible) this.onLand(m);
            }
            m.update(dt, time);
        });
        if (this.plot) this.plot.update(dt, time);
        updateScenery(this, dt);
        this.village.update(dt, time, this.nightK || 0);
        this.well.update(dt, time);
        this.compound.root.visible = this.introT > 1.1 && this.compoundOn; // (aparece con los edificios)
        this.compound.update(dt, time);
        this.life.update(dt, time);
        if (!this.extras) {
            // (las sorpresas, con los edificios ya en su sitio)
            this.extras = new Extras(this.theme.outline, this);
            this.root.add(this.extras.root);
        }
        this.extras.update(dt, time, this.onSparkle);
        const night = (this.nightK || 0) > 0.35;
        this.runwayMat.color.setHex(night ? (Math.sin(time * 3) > 0 ? 0xffe066 : 0xff9a3a) : 0x6a5a3a);
        this.lensMat.color.setHex(night ? 0xfff6c0 : 0x8a8670);
        for (const g of this.searchlights) {
            g.userData.beam.visible = night;
            g.rotation.y = time * 0.45 + g.userData.k * Math.PI;
        }
        for (const post of Object.values(this.landPosts)) post.update(dt, time);
        this.updateLandWaves(dt);
        this.updateShots(dt);

        // Las plantas se mueven a 15 fotogramas por segundo (a saltitos, como el resto del juego:
        // y cuesta cuatro veces menos con los campos grandes)
        this.plantT = (this.plantT || 0) + dt;
        const step = this.plantT >= 1 / 15, pdt = this.plantT;
        if (step) this.plantT = 0;
        if (step && this.camera) {
            this.camera.updateMatrixWorld();
            _frustum.setFromProjectionMatrix(_m4.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
        }
        for (const v of this.views) {
            if (v.locked) continue;
            if (v.ripeU) v.ripeU.value += ((this.ripeOn && !v.herd && (progress[v.id] || 0) >= 1 ? 1 : 0) - v.ripeU.value) * Math.min(1, dt * 3);
            if (v.drop) this.updateDrop(v, dt);
            else if (v.turret) this.updateTurrets(v, dt, (progress[v.id] || 0) >= 1, !!(this.turretEmpty && this.turretEmpty(v.id)));
            if (!step && !v.fresh) continue;
            const p = progress[v.id] || 0, key = Math.round(p * 24);
            // (fuera de cámara no se mueven; de lejos, sin viento: solo cuando crecen)
            // (la esfera del campo está en las coordenadas de su parcela: al mundo con su malla; y
            // mientras brotan, siempre: si no, se quedarían sin brotar)
            const m0 = v.meshes[0], settled = !v.herd && this.clock > (v.settle || 0);
            if (!v.fresh && settled && m0 && m0.boundingSphere && this.camera) {
                m0.updateWorldMatrix(true, false);
                if (!_frustum.intersectsSphere(_sph.copy(m0.boundingSphere).applyMatrix4(m0.matrixWorld))) continue;
            }
            if (!v.fresh && settled && (this.zoom || 1) > 2.6 && v.key === key) continue;
            const recolor = v.fresh || v.key !== key || !!v.herd;
            v.key = key;
            v.fresh = false;
            if (v.crop === 'wheat') this.updateWheat(v, time, p);
            else if (v.crop === 'corn') this.updateCorn(v, time, p);
            else if (v.crop === 'honey') this.updateHoney(v, time, p);
            else if (v.crop === 'sunflower') this.updateSunflower(v, time, p);
            else if (v.herd) this.updateHerd(v, pdt, time, p);
            if (v.barn) for (const b of v.barn) if (b.root.visible) b.update(pdt, time);
            for (const m of v.meshes) {
                m.instanceMatrix.needsUpdate = true;
                if (m.instanceColor && recolor) m.instanceColor.needsUpdate = true; // (el color solo cambia al crecer)
            }
        }

        this.updateClouds(dt);
    }

    // Cuánto ha brotado una planta (con rebote) y a qué tamaño va por su crecimiento p
    grow(s, p) {
        const intro = Math.min(1, Math.max(0, (this.clock - s.t0) / 0.4));
        return (0.1 + 0.9 * Math.min(1, p)) * (intro <= 0 ? 0.0001 : easeOutBack(intro));
    }

    updateWheat(v, time, p) {
        const stages = CROPS.wheat.stages, [stalkMesh, earMesh] = v.meshes;
        const ready = p >= 1;
        v.plants.forEach((s, i) => {
            const h = s.h * this.grow(s, p);
            // El viento: una ola que recorre el campo
            const sway = s.tilt + Math.sin(time * 1.6 - s.x * 0.5 - s.z * 0.3 + s.ph * 0.3) * (ready ? 0.12 : 0.06);
            _d.position.set(s.wx - Math.sin(sway) * h / 2, Math.cos(sway) * h / 2, s.wz);
            _d.rotation.set(0, 0, sway);
            _d.scale.set(0.07, Math.max(0.0001, h), 0.07);
            _d.updateMatrix();
            stalkMesh.setMatrixAt(i, _d.matrix);
            const st = ready ? 3 : p < 0.35 ? 0 : p < 0.7 ? 1 : 2;
            stalkMesh.setColorAt(i, _c.setHex(stages[st]).offsetHSL(0, 0, (s.tone - 0.5) * 0.08));
            // Espiga: aparece al final del crecimiento, en la punta
            const e = p < 0.7 ? 0.0001 : Math.min(1, (p - 0.7) / 0.3);
            _d.position.set(s.wx - Math.sin(sway) * (h + 0.1), Math.cos(sway) * (h + 0.1), s.wz);
            _d.scale.set(0.14 * e, 0.3 * e, 0.14 * e);
            _d.updateMatrix();
            earMesh.setMatrixAt(i, _d.matrix);
        });
    }

    // El prado de las vacas (o de las ovejas): una cada pocas casillas (más pequeñas que en el
    // campo de tiro), paseando y paciendo por su campo. v.plants son ellas (la torreta les dispara)
    buildHerd(v) {
        if (v.crop === 'fish') return this.buildFishes(v);
        const f = v.rect, n = v.crop === 'tomato' ? Math.max(2, Math.min(8, Math.round((f.w * f.d) / 40))) : Math.max(2, Math.min(v.crop === 'egg' ? 22 : 16, Math.round((f.w * f.d) / (v.crop === 'egg' ? 9 : 14))));
        if (!v.herd) {
            v.herd = new THREE.Group();
            this.groupAt(v.zone.cx, v.zone.cz).add(v.herd);
            v.plants = [];
        }
        const ink = outline(this.theme.outline);
        while (v.plants.length < n) {
            const c = v.crop === 'tomato' ? buildHorse(ink) : v.crop === 'wool' ? buildSheep(ink) : v.crop === 'egg' ? buildChicken(ink) : v.crop === 'truffle' ? buildPig(ink) : v.crop === 'pumpkin' ? buildGoat(ink) : buildCow(ink);
            bakeRigid(c.g); // (sus piezas juntas por grupo: se anima igual con muchas menos llamadas)
            c.g.scale.setScalar(0.0001);
            this.shadows.track(c.g, HERD_SHADOW[v.crop] || 0.9, SHADOW_GROUND);
            v.herd.add(c.g);
            v.plants.push({ cow: c, x: f.x + 1 + Math.random() * (f.w - 2), z: f.z + 1 + Math.random() * (f.d - 2), ry: Math.random() * 6, goal: null, speed: 0, wait: Math.random() * 3, t0: this.clock + 0.3 + v.plants.length * 0.12 });
        }
        if (v.crop === 'pumpkin') this.buildRocks(v);
        if (v.crop === 'tomato') this.buildRing(v);
        this.placeBarnyard(v);
        if (FARMSTEAD[v.crop]) this.buildMeadow(v);
    }

    // ¿Cae en la senda del prado (de tierra, desde el patio del centro hacia delante, hasta el
    // borde) o en su patio? En casillas de sus coordenadas de siempre
    onLane(v, x, z) {
        const f = v.rect, dx = x - f.cx, dz = z - f.cz, along = (dx + dz) / Math.SQRT2, side = (dz - dx) / Math.SQRT2;
        if (Math.hypot(dx, dz) < 2.3) return true; // (el patio, donde está el cartel)
        return along > 0 && Math.abs(side + Math.sin(along * 0.45) * 0.9) < 0.75;
    }

    // Lo que hace que el prado no sea liso: piedras con musgo, matas, corros de flores y, en los
    // grandes, algún árbol suelto (sin pisar la granja, la senda ni el patio). Siempre igual en
    // cada sitio (por su casilla); se rehace al crecer
    buildMeadow(v) {
        const f = v.rect, parts = [], obst = [];
        if (v.meadow) for (const m of v.meadow) {
            m.removeFromParent();
            m.dispose();
        }
        const area = f.w * f.d, free = (x, z, r) => this.inField(v, x, z) && !this.onLane(v, x, z) && !this.onLane(v, x + r, z + r) && !this.onLane(v, x - r, z - r)
            && !(v.spots || []).some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + 0.6) && !obst.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 0.8);
        const FLOWERS = [0xfff3d6, 0xffd23f, 0xff8ab8, 0xb87dff];
        for (let k = 0, tries = 0; k < Math.round(area / 26) && tries < 300; tries++) {
            const x = f.x + 1 + hash(tries, f.w, 41) * (f.w - 2), z = f.z + 1 + hash(tries, f.d, 43) * (f.d - 2), t = hash(tries, 7, 47);
            // (el árbol, solo en los grandes y como mucho dos; si no, piedra, mata o flores)
            const kind = t < 0.12 && area > 300 && obst.filter((o) => o.tree).length < 2 ? 'tree' : t < 0.42 ? 'rock' : t < 0.65 ? 'bush' : 'flowers';
            const r = kind === 'tree' ? 1.4 : kind === 'flowers' ? 0.5 : 0.7;
            if (!free(x, z, r)) continue;
            k++;
            const a = hash(tries, 3, 51) * 6;
            if (kind === 'tree') {
                parts.push({ x, z, y: 0.8, w: 0.36, h: 1.6, d: 0.36, color: 0x7a4f2a });
                parts.push({ x, z, y: 2.0, w: 1.9, h: 1.2, d: 1.9, color: this.theme.leaves[1] });
                parts.push({ x: x + 0.15, z: z - 0.1, y: 2.9, w: 1.2, h: 0.7, d: 1.2, color: this.theme.leaves[2] });
            } else if (kind === 'rock') {
                const w = 0.6 + hash(tries, 5, 53) * 0.5;
                parts.push({ x, z, y: 0.2, w, h: 0.4, d: w * 0.8, color: 0x9a948a });
                parts.push({ x: x + 0.12, z, y: 0.42, w: w * 0.6, h: 0.08, d: w * 0.5, color: 0x6a9a3a }); // (el musgo)
            } else if (kind === 'bush') {
                parts.push({ x, z, y: 0.3, w: 0.8, h: 0.6, d: 0.7, color: this.theme.leaves[0] });
                parts.push({ x: x + 0.25, z: z + 0.2, y: 0.25, w: 0.5, h: 0.5, d: 0.5, color: this.theme.leaves[2] });
            } else {
                // (un corro de flores: sin contorno, para que se lean a píxel fino)
                const c = FLOWERS[(tries * 7) % FLOWERS.length];
                for (let i = 0; i < 5; i++) parts.push({ x: x + Math.cos(a + i * 1.3) * 0.35 * (i % 2 ? 1 : 0.5), z: z + Math.sin(a + i * 1.3) * 0.35 * (i % 2 ? 1 : 0.5), y: 0.12, w: 0.16, h: 0.16, d: 0.16, color: i === 2 ? 0xffd23f : c, flat: true });
                continue;
            }
            obst.push({ x, z, r, tree: kind === 'tree' });
        }
        const hulled = parts.filter((p) => !p.flat), all = [...hulled, ...parts.filter((p) => p.flat)];
        const mesh = new THREE.InstancedMesh(box(1, 1, 1), v.rockMat || (v.rockMat = toon(0xffffff)), Math.max(1, all.length)), hull = new THREE.InstancedMesh(box(1, 1, 1), outline(this.theme.outline), Math.max(1, hulled.length));
        mesh.count = all.length;
        hull.count = hulled.length;
        all.forEach((p, i) => {
            const w = stretchLocal(p.x, p.z);
            _d.position.set(w.x, p.y, w.z);
            _d.rotation.set(0, 0, 0);
            _d.scale.set(p.w, p.h, p.d);
            _d.updateMatrix();
            mesh.setMatrixAt(i, _d.matrix);
            mesh.setColorAt(i, _c.setHex(p.color));
            if (i >= hulled.length) return;
            _d.scale.set(p.w + OUTLINE * 2, p.h + OUTLINE * 2, p.d + OUTLINE * 2);
            _d.updateMatrix();
            hull.setMatrixAt(i, _d.matrix);
        });
        v.meadow = [mesh, hull];
        v.herd.add(mesh, hull);
        // (los animales no pasan por las piedras, las matas ni el árbol)
        for (const o of obst) v.spots.push({ x: o.x, z: o.z, r: o.r });
    }

    // El rodeo: una pista grande e irregular (un óvalo con sus entrantes y salientes, como un
    // circuito de campo) en el centro del prado (sin llegar a sus bordes, para que se vea entera), de tierra, con su valla blanca por dentro y por fuera y unas cuantas vallas de
    // salto atravesadas; los caballos dan vueltas por ella (cada uno por su calle) y saltan las
    // vallas. Va en las coordenadas de la parcela pero medida en el mundo (la parcela se estira):
    // así se ve redonda. Se rehace al crecer
    buildRing(v) {
        const f = v.rect, parts = [], dirt = [];
        if (v.ring) for (const m of v.ring) {
            m.removeFromParent();
            m.dispose();
        }
        // (cuánto se estira la parcela en su centro: casillas del mundo por casilla suya)
        const c0 = stretchLocal(f.cx, f.cz), cx1 = stretchLocal(f.cx + 1, f.cz), cz1 = stretchLocal(f.cx, f.cz + 1);
        const kx = Math.hypot(cx1.x - c0.x, cx1.z - c0.z), kz = Math.hypot(cz1.x - c0.x, cz1.z - c0.z);
        const R = Math.max(1.4, (Math.min(f.w * kx, f.d * kz) / 2) * 0.52), rx = R * 1.12, rz = R * 0.92;
        const n = Math.max(24, Math.round(R * 7)), nh = R > 7 ? 4 : 3;
        // (la pista, algo hacia delante: al fondo, sitio para la fila de establos)
        const back = (Math.min(f.w * kx, f.d * kz) / 2) * 0.28, ox = c0.x, oz = c0.z;
        c0.x += Math.cos(Math.PI / 4) * back;
        c0.z += Math.sin(Math.PI / 4) * back;
        v.track = { cx: c0.x, cz: c0.z, ox, oz, rx, rz, kx, kz, m: RING_SHAPE, hw: Math.min(0.95, R * 0.28), hurdles: Array.from({ length: nh }, (_, k) => ((k + 0.5) / nh) * Math.PI * 2) };
        // (en el mundo, alrededor del centro de la parcela: el estiramiento no la deforma)
        const pt = (a, side) => ({ x: c0.x + Math.cos(a) * (rx * RING_SHAPE(a) + side), z: c0.z + Math.sin(a) * (rz * RING_SHAPE(a) + side) });
        const hw = Math.min(0.95, R * 0.28); // (media anchura de la pista: en las pequeñas, más estrecha)
        for (const side of [-hw, hw]) for (let i = 0; i < n; i++) {
            const p = pt((i / n) * Math.PI * 2, side), q = pt(((i + 1) / n) * Math.PI * 2, side);
            parts.push({ x: p.x, z: p.z, y: 0.25, w: 0.1, h: 0.5, d: 0.1, ry: 0, color: 0x8a5a34 });
            parts.push({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, y: 0.4, w: 0.06, h: 0.08, d: Math.hypot(q.x - p.x, q.z - p.z), ry: Math.atan2(q.x - p.x, q.z - p.z), color: 0xfff6e8 });
        }
        for (let i = 0; i < n * 2; i++) {
            const p = pt((i / (n * 2)) * Math.PI * 2, 0), q = pt(((i + 1) / (n * 2)) * Math.PI * 2, 0);
            dirt.push({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, y: 0.02, w: hw * 1.9, h: 0.04, d: Math.hypot(q.x - p.x, q.z - p.z) + 0.15, ry: Math.atan2(q.x - p.x, q.z - p.z), color: i % 2 ? 0xb8925a : 0xc09a62 });
        }
        for (const a of v.track.hurdles) {
            const p = pt(a, -hw * 0.8), q = pt(a, hw * 0.8), ry = Math.atan2(q.x - p.x, q.z - p.z);
            for (const e of [p, q]) parts.push({ x: e.x, z: e.z, y: 0.3, w: 0.12, h: 0.6, d: 0.12, ry: 0, color: 0xc8402e });
            for (const [y, color] of [[0.22, 0xffffff], [0.42, 0xc8402e]]) parts.push({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, y, w: 0.08, h: 0.08, d: hw * 1.6, ry, color });
        }
        // (de todo, una malla con su contorno; la tierra, sin contorno)
        const all = [...parts, ...dirt];
        const mesh = new THREE.InstancedMesh(box(1, 1, 1), v.rockMat || (v.rockMat = toon(0xffffff)), all.length), hull = new THREE.InstancedMesh(box(1, 1, 1), outline(this.theme.outline), parts.length);
        all.forEach((p, i) => {
            const d = p.d;
            _d.position.set(p.x, p.y, p.z);
            _d.rotation.set(0, p.ry, 0);
            _d.scale.set(p.w, p.h, d);
            _d.updateMatrix();
            mesh.setMatrixAt(i, _d.matrix);
            mesh.setColorAt(i, _c.setHex(p.color));
            if (i >= parts.length) return;
            _d.scale.set(p.w + OUTLINE * 2, p.h + OUTLINE * 2, d + OUTLINE * 2);
            _d.updateMatrix();
            hull.setMatrixAt(i, _d.matrix);
        });
        v.ring = [mesh, hull];
        v.herd.add(mesh, hull);
        // (los caballos, repartidos por la pista, cada uno por su calle y a su ritmo)
        v.plants.forEach((s, i) => {
            s.a = (i / v.plants.length) * Math.PI * 2;
            s.lane = ((i % 3) - 1) * hw * 0.4;
            s.sp = 0.85 + Math.random() * 0.3;
        });
    }

    // Los caballos del rodeo: galopan dando vueltas a la pista (más deprisa cuanto más maduro está
    // el campo) y saltan cada valla al pasar
    updateHorses(v, dt, time, p) {
        const f = v.rect, T = v.track;
        if (!T) return;
        for (const s of v.plants) {
            const m = T.m(s.a), rx = T.rx * m + s.lane, rz = T.rz * m + s.lane, speed = (1.4 + Math.min(1, p) * 1.4) * s.sp;
            s.a = (s.a + (speed * dt) / Math.hypot(rx * Math.sin(s.a), rz * Math.cos(s.a))) % (Math.PI * 2);
            let air = 0;
            for (const h of T.hurdles) {
                const d = Math.atan2(Math.sin(s.a - h), Math.cos(s.a - h)) * Math.hypot(rx, rz) * 0.7;
                if (Math.abs(d) < 0.8) air = Math.max(air, 1 - (d / 0.8) ** 2);
            }
            // (en el mundo; en s.x, s.z, más o menos en la parcela: a donde apunta la torreta)
            const w = { x: T.cx + Math.cos(s.a) * rx, z: T.cz + Math.sin(s.a) * rz }, ahead = { x: w.x - Math.sin(s.a) * rx * 0.05, z: w.z + Math.cos(s.a) * rz * 0.05 };
            s.x = f.cx + (w.x - T.ox) / T.kx;
            s.z = f.cz + (w.z - T.oz) / T.kz;
            const g = s.cow.g, intro = Math.min(1, Math.max(0, (this.clock - s.t0) / 0.4));
            g.position.set(w.x, air * 0.55, w.z);
            g.rotation.y = Math.atan2(ahead.x - w.x, ahead.z - w.z);
            g.scale.setScalar(intro <= 0 ? 0.0001 : 0.7 * easeOutBack(intro));
            animateHorse(s.cow, dt, time, speed * 1.6, air);
            animalLife(s.cow, dt, speed, false);
        }
    }

    // El risco de las cabras: montículos de rocas por el campo (más cuanto más grande es) y, en
    // v.perches, lo alto de cada uno: de ahí a otro saltan las cabras. Se rehace al crecer
    buildRocks(v) {
        const f = v.rect, R = CROPS.pumpkin, stones = [];
        if (v.rocks) for (const m of v.rocks) {
            m.removeFromParent();
            m.dispose();
        }
        v.perches = [];
        const n = Math.max(3, Math.min(26, Math.round((f.w * f.d) / 18)));
        for (let i = 0, tries = 0; v.perches.length < n && tries < 400; tries++) {
            const x = f.x + 1 + Math.random() * (f.w - 2), z = f.z + 1 + Math.random() * (f.d - 2);
            if (!this.inField(v, x, z) || v.perches.some((p) => Math.hypot(p.x - x, p.z - z) < 2.2)) continue;
            let y = 0, w = 0.9 + Math.random() * 0.7, d = 0.8 + Math.random() * 0.7;
            for (let k = 0, layers = 1 + ((Math.random() * 3) | 0); k < layers; k++) {
                const h = 0.3 + Math.random() * 0.35;
                stones.push({ x, z, y: y + h / 2, w, h, d, color: R.rocks[(i + k) % R.rocks.length] });
                y += h;
                w *= 0.65;
                d *= 0.65;
            }
            if (Math.random() < 0.4) stones.push({ x, z, y: y + 0.03, w: w * 1.1, h: 0.06, d: d * 1.1, color: R.moss });
            v.perches.push({ x, z, y });
            i++;
        }
        // (de las piedras, una malla con su contorno; en el mundo, como todo lo de la parcela)
        const mesh = new THREE.InstancedMesh(box(1, 1, 1), v.rockMat || (v.rockMat = toon(0xffffff)), Math.max(1, stones.length)), hull = new THREE.InstancedMesh(box(1, 1, 1), outline(this.theme.outline), Math.max(1, stones.length));
        stones.forEach((p, i) => {
            const w = stretchLocal(p.x, p.z);
            _d.position.set(w.x, p.y, w.z);
            _d.rotation.set(0, 0, 0);
            _d.scale.set(p.w, p.h, p.d);
            _d.updateMatrix();
            mesh.setMatrixAt(i, _d.matrix);
            mesh.setColorAt(i, _c.setHex(p.color));
            _d.scale.set(p.w + OUTLINE * 2, p.h + OUTLINE * 2, p.d + OUTLINE * 2);
            _d.updateMatrix();
            hull.setMatrixAt(i, _d.matrix);
        });
        v.rocks = [mesh, hull];
        v.herd.add(mesh, hull);
        // (las cabras, cada una a un montículo)
        v.plants.forEach((s, i) => {
            s.perch = v.perches[i % v.perches.length];
            s.jump = null;
        });
    }

    // Las cabras del mapa: en lo alto de su montículo dan botes y, cada poco, saltan a otro (a
    // veces con voltereta)
    updateGoats(v, dt, time) {
        for (const s of v.plants) {
            if (!s.perch) continue;
            if (!s.jump && (s.wait -= dt) <= 0) {
                const near = v.perches.filter((p) => p !== s.perch && Math.hypot(p.x - s.perch.x, p.z - s.perch.z) < 6);
                const to = Math.random() < 0.3 || !near.length ? s.perch : near[(Math.random() * near.length) | 0];
                const d = Math.hypot(to.x - s.perch.x, to.z - s.perch.z);
                s.jump = { from: s.perch, to, t: 0, T: 0.4 + d * 0.08, h: 0.5 + d * 0.15, flip: Math.random() < 0.3 ? (Math.random() < 0.5 ? -1 : 1) * Math.PI * 2 : 0 };
                if (to !== s.perch) s.ry = Math.atan2(to.x - s.perch.x, to.z - s.perch.z);
            }
            let x = s.perch.x, y = s.perch.y, z = s.perch.z, air = 0, flip = 0;
            const J = s.jump;
            if (J) {
                J.t += dt;
                const k = Math.min(1, J.t / J.T);
                x = J.from.x + (J.to.x - J.from.x) * k;
                z = J.from.z + (J.to.z - J.from.z) * k;
                y = J.from.y + (J.to.y - J.from.y) * k + 4 * J.h * k * (1 - k);
                air = Math.min(1, k * 5, (1 - k) * 5);
                flip = J.flip * k * k * (3 - 2 * k);
                if (k >= 1) {
                    s.perch = J.to;
                    s.jump = null;
                    s.wait = 0.6 + Math.random() * 1.4;
                }
            }
            const g = s.cow.g, intro = Math.min(1, Math.max(0, (this.clock - s.t0) / 0.4)), w = stretchLocal(x, z);
            g.position.set(w.x, y, w.z);
            g.rotation.y = s.ry;
            g.scale.setScalar(intro <= 0 ? 0.0001 : 0.7 * easeOutBack(intro));
            animateGoat(s.cow, dt, time, air, flip);
            animalLife(s.cow, dt, air > 0 ? 1 : 0);
        }
    }

    // Los edificios del prado (render/barnyard.js): los de su nivel y los de antes, cada uno en su
    // sitio junto al borde del campo (se recolocan cuando crece). Los nuevos salen con un bote
    placeBarnyard(v) {
        const defs = BARNYARD[v.crop];
        if (!defs) return;
        if (!v.barn) {
            v.barn = defs.map((d) => new BarnPiece(this.theme.outline, d));
            for (const b of v.barn) {
                b.root.visible = false;
                this.groupAt(v.zone.cx, v.zone.cz).add(b.root);
            }
        }
        const f = v.rect;
        v.spots = [];
        v.barn.forEach((b, i) => {
            const on = !v.locked && v.level + 1 >= b.def.lv;
            // (su hueco, desde el borde de arriba del campo; si cae fuera de su forma, se acerca al centro)
            // (los huecos van en casillas del mundo: la parcela se estira distinto en cada sitio)
            const [ox, oz] = b.def.at || SLOTS[i % SLOTS.length], a0 = stretchLocal(f.cx, f.z + 2.4), kx = Math.hypot(...['x', 'z'].map((c) => stretchLocal(f.cx + 1, f.z + 2.4)[c] - a0[c])), kz = Math.hypot(...['x', 'z'].map((c) => stretchLocal(f.cx, f.z + 3.4)[c] - a0[c]));
            let x = Math.min(f.x + f.w - 1.2, Math.max(f.x + 1.2, f.cx + (ox * 2.1) / kx)), z = Math.min(f.z + f.d - 1.2, f.z + 2.4 + (oz * 2.1) / kz);
            for (let k = 0; k < 8 && !this.inField(v, x, z); k++) {
                x += (f.cx - x) * 0.25;
                z += (f.cz - z) * 0.25;
            }
            let at = stretchLocal(x, z);
            // (los prados de la granja: cada pieza en su sitio del patio, alrededor del centro)
            const Y = FARMSTEAD[v.crop] && YARD_SPOTS[FARMSTEAD[v.crop][i]];
            if (Y) {
                // (si el campo aún es pequeño y no cabe, se arrima al centro)
                const c0 = stretchLocal(f.cx, f.cz);
                let dx = (Y[0] + Y[1]) / Math.SQRT2, dz = (Y[1] - Y[0]) / Math.SQRT2;
                for (let k = 0; k < 6 && !this.inField(v, f.cx + dx / kx, f.cz + dz / kz); k++) { dx *= 0.8; dz *= 0.8; }
                at = { x: c0.x + dx, z: c0.z + dz };
                x = f.cx + dx / kx;
                z = f.cz + dz / kz;
            }
            // (el rodeo: cada pieza en su sitio del rancho, mirando a la pista, sin pisarla ni
            // salirse del prado; si no cabe, no sale)
            const T = v.track;
            let fits = true, ry = 0;
            if (T) {
                const L = RODEO_LAYOUT[i % RODEO_LAYOUT.length], th = RODEO_SIDES[L.side], R = b.def.r * 1.45;
                const ux = Math.cos(th), uz = Math.sin(th), ring = Math.hypot(T.rx * ux, T.rz * uz) * T.m(th) + T.hw;
                const d = ring + 0.8 + R + L.out;
                at.x = T.cx + ux * d - uz * L.t;
                at.z = T.cz + uz * d + ux * L.t;
                ry = Math.atan2(T.cx - at.x, T.cz - at.z);
                const lo = stretchLocal(f.x, f.z), hi = stretchLocal(f.x + f.w, f.z + f.d), m = R * 0.7;
                fits = at.x - m >= lo.x && at.x + m <= hi.x && at.z - m >= lo.z && at.z + m <= hi.z;
            }
            b.root.position.set(at.x, 0, at.z);
            b.root.rotation.y = ry; // (de frente a la cámara; los del rodeo, a su pista)
            if (on && !fits) {
                b.shown = b.root.visible = false;
                return;
            }
            if (on) v.spots.push({ x, z, r: b.def.r * 1.2 });
            if (on && !b.shown && this.introT > 2) b.select();
            b.shown = on;
            b.root.visible = on;
        });
    }

    // Cada vaca pasea hacia un sitio del prado al azar, se para a pacer y vuelve a andar; la ubre
    // se le hincha según madura el campo (a las ovejas, el vellón)
    // La laguna del pescador: unos cuantos peces (de los tres tamaños) que de vez en cuando saltan
    // fuera del agua en arco, con su salpicón (onFishSplash) al salir y al volver. v.plants son ellos
    buildFishes(v) {
        const f = v.rect, n = Math.max(3, Math.min(12, Math.round((f.w * f.d) / 30)));
        if (!v.herd) {
            v.herd = new THREE.Group();
            this.groupAt(v.zone.cx, v.zone.cz).add(v.herd);
            v.plants = [];
        }
        const ink = outline(this.theme.outline);
        while (v.plants.length < n) {
            const c = buildFish(ink, ['s', 'm', 'l'][v.plants.length % 3]);
            c.g.visible = false;
            v.herd.add(c.g);
            v.plants.push({ cow: c, x: f.cx, z: f.cz, jump: null, wait: 0.5 + Math.random() * 5 });
        }
        this.placeBarnyard(v);
    }

    updateFishes(v, dt, ripe) {
        const f = v.rect, R = Math.min(f.w, f.d) * 0.42;
        for (const s of v.plants) {
            if (!s.jump && (s.wait -= dt) <= 0) {
                // Salta desde un sitio de la laguna, hacia dentro (con prisa si el campo está maduro)
                const d = Math.sqrt(Math.random()) * R * 0.6, a = Math.random() * Math.PI * 2, x = f.cx + Math.sin(a) * d, z = f.cz + Math.cos(a) * d;
                const toward = Math.atan2(f.cx - x, f.cz - z) + (Math.random() - 0.5) * 2;
                s.jump = { x, z, y: 0, vx: Math.sin(toward) * 0.8, vz: Math.cos(toward) * 0.8, vy: 3.2 + Math.random() * 1.2 };
                if (this.onFishSplash) this.onFishSplash(x, z);
            }
            const J = s.jump, g = s.cow.g;
            if (J) {
                J.vy -= 9 * dt;
                J.x += J.vx * dt;
                J.z += J.vz * dt;
                J.y += J.vy * dt;
                if (J.y <= 0 && J.vy < 0) {
                    s.jump = null;
                    s.wait = (ripe ? 1 : 3) + Math.random() * 4;
                    if (this.onFishSplash) this.onFishSplash(J.x, J.z);
                }
            }
            g.visible = !!s.jump;
            if (s.jump) {
                const w = stretchLocal(s.jump.x, s.jump.z);
                s.x = s.jump.x;
                s.z = s.jump.z;
                g.position.set(w.x, s.jump.y + 0.1, w.z);
                g.rotation.set(-Math.atan2(s.jump.vy, 0.8), Math.atan2(s.jump.vx, s.jump.vz), 0, 'YXZ');
                g.scale.setScalar({ s: 0.55, m: 0.85, l: 1.3 }[s.cow.size] * 0.6);
                animateFish(s.cow, dt, 1);
            }
        }
    }

    updateHerd(v, dt, time, p) {
        if (v.crop === 'fish') return this.updateFishes(v, dt, p >= 1);
        if (v.crop === 'pumpkin') return this.updateGoats(v, dt, time);
        if (v.crop === 'tomato') return this.updateHorses(v, dt, time, p);
        const f = v.rect;
        for (const s of v.plants) {
            if ((s.wait -= dt) <= 0 && !s.goal) {
                // (un sitio libre del prado: no dentro de un edificio)
                for (let k = 0; k < 12; k++) {
                    s.goal = { x: f.x + 1 + Math.random() * (f.w - 2), z: f.z + 1 + Math.random() * (f.d - 2) };
                    if (!(v.spots || []).some((p) => Math.hypot(p.x - s.goal.x, p.z - s.goal.z) < p.r + 0.6)) break;
                    s.goal = null; // (todos dentro de algún edificio: espera y lo vuelve a intentar)
                    s.wait = 0.5;
                }
            }
            let speed = 0;
            if (s.goal) {
                const dx = s.goal.x - s.x, dz = s.goal.z - s.z, d = Math.hypot(dx, dz);
                if (d < 0.2) {
                    s.goal = null;
                    s.wait = 1.5 + Math.random() * 4;
                } else {
                    speed = v.crop === 'egg' ? 1.4 : 0.8;
                    s.x += (dx / d) * speed * dt;
                    s.z += (dz / d) * speed * dt;
                    const want = Math.atan2(dx, dz);
                    s.ry += Math.atan2(Math.sin(want - s.ry), Math.cos(want - s.ry)) * Math.min(1, dt * 4);
                }
            }
            const g = s.cow.g, intro = Math.min(1, Math.max(0, (this.clock - s.t0) / 0.4));
            const w = stretchLocal(s.x, s.z);
            g.position.set(w.x, 0, w.z);
            g.rotation.y = s.ry;
            g.scale.setScalar(intro <= 0 ? 0.0001 : (v.crop === 'egg' ? 0.9 : 0.62) * easeOutBack(intro));
            if (v.crop === 'egg') {
                // (en el mapa, de vez en cuando aletea con un saltito)
                if (Math.random() < dt * 0.15) s.cow.flap = 0.5;
                animateChicken(s.cow, dt, time, speed, 0);
            } else if (v.crop === 'truffle') animatePig(s.cow, dt, time, speed, 0, p >= 1 ? 1 : 0); // (madura: cada uno con su trufa)
            else (v.crop === 'wool' ? animateSheep : animateCow)(s.cow, dt, time, speed, Math.min(1, p));
            animalLife(s.cow, dt, speed);
        }
    }

    // Prado de luciérnagas: matas de hierba alta que se mecen y, de noche (según madura el campo),
    // las luciérnagas revoloteando por encima de una de cada tres, encendiéndose y apagándose. De
    // día no salen
    updateCorn(v, time, p) {
        const C = CROPS.corn, [tuftMesh, bladeMesh, glowMesh] = v.meshes;
        const dark = Math.min(1, Math.max(0, ((this.nightK || 0) - 0.35) / 0.3)), out = dark * Math.min(1, p * 1.2);
        v.plants.forEach((s, i) => {
            const g = this.grow(s, p), h = s.h * 0.8 * g, sway = Math.sin(time * 1.3 - s.x * 0.4 - s.z * 0.2 + s.ph * 0.3) * 0.1;
            _d.position.set(s.wx, h * 0.2, s.wz);
            _d.rotation.set(0, s.ry, 0);
            _d.scale.set(0.32 * g, Math.max(0.0001, h * 0.4), 0.3 * g);
            _d.updateMatrix();
            tuftMesh.setMatrixAt(i, _d.matrix);
            for (let k = 0; k < 2; k++) {
                const a = s.ry + k * 2.4, tilt = (k ? -1 : 1) * 0.35 + sway;
                _d.position.set(s.wx + Math.sin(a) * 0.08 + Math.sin(tilt) * h * 0.4, h * 0.45, s.wz + Math.cos(a) * 0.08);
                _d.rotation.set(0, a, tilt);
                _d.scale.set(0.04, Math.max(0.0001, h * 0.9), 0.1);
                _d.updateMatrix();
                bladeMesh.setMatrixAt(i * 2 + k, _d.matrix);
            }
            // La luciérnaga: lazos sobre su mata, a su altura, parpadeando
            const on = i % 3 === 0 && out > 0.01, blink = Math.max(0, Math.min(1, Math.sin(time * (1.4 + s.tone) + s.ph * 5) * 2 + 1));
            const e = on ? out * (0.6 + 0.4 * blink) : 0.0001;
            _d.position.set(s.wx + Math.sin(time * 0.7 + s.ph) * 0.5, 0.9 + s.tone * 0.8 + Math.sin(time * 1.1 + s.ph * 2) * 0.25, s.wz + Math.cos(time * 0.6 + s.ph * 1.3) * 0.5);
            _d.rotation.set(0, 0, 0);
            _d.scale.setScalar(Math.max(0.0001, 0.14 * e));
            _d.updateMatrix();
            glowMesh.setMatrixAt(i, _d.matrix);
            glowMesh.setColorAt(i, _c.setHex(C.glowDark).lerp(_c2.setHex(C.glow), blink));
        });
        if (glowMesh.instanceColor) glowMesh.instanceColor.needsUpdate = true; // (parpadean: cambian de color a cada paso)
    }

    // Colmenar: las colmenas (cajas claras con su tejadillo, más llenas de miel al madurar: se
    // doran) y matas de flores que se mecen
    updateHoney(v, time, p) {
        const H = CROPS.honey, [hiveMesh, roofMesh, flowerMesh, stemMesh] = v.meshes, shown = Math.min(FLOWERS, 1 + v.level), n = v.plants.length;
        flowerMesh.count = stemMesh.count = n * shown; // (solo las flores que tocan por el nivel)
        const ripe = Math.min(1, Math.max(0, (p - 0.5) / 0.5));
        v.plants.forEach((s, i) => {
            const g = this.grow(s, p), hv = s.hive ? g : 0.0001;
            _d.rotation.set(0, s.ry, 0);
            _d.position.set(s.wx, 0.4 * hv, s.wz);
            _d.scale.set(0.7 * hv, Math.max(0.0001, 0.8 * hv), 0.6 * hv);
            _d.updateMatrix();
            hiveMesh.setMatrixAt(i, _d.matrix);
            hiveMesh.setColorAt(i, _c.setHex(H.hive).lerp(_c2.setHex(H.fruit), ripe * 0.6));
            _d.position.set(s.wx, 0.86 * hv, s.wz);
            _d.scale.set(0.86 * hv, Math.max(0.0001, 0.14 * hv), 0.76 * hv);
            _d.updateMatrix();
            roofMesh.setMatrixAt(i, _d.matrix);
            // Flores: tallo y corola, repartidas alrededor (las que tocan por el nivel)
            for (let k = 0; k < shown; k++) {
                const on = g, a = s.ry + k * 2.39, d = (s.hive ? 0.6 : 0.1) + (k % 3) * 0.15, hgt = 0.3 + ((k * 7 + i) % 4) * 0.08;
                const sway = Math.sin(time * 1.5 + s.ph + k) * 0.06, x = s.wx + Math.sin(a) * d, z = s.wz + Math.cos(a) * d;
                _d.rotation.set(sway, a, 0);
                _d.position.set(x, hgt * on / 2, z);
                _d.scale.set(0.04 * on, Math.max(0.0001, hgt * on), 0.04 * on);
                _d.updateMatrix();
                stemMesh.setMatrixAt(k * n + i, _d.matrix);
                _d.position.set(x, hgt * on, z);
                _d.scale.set(0.22 * on, Math.max(0.0001, 0.12 * on), 0.22 * on);
                _d.updateMatrix();
                flowerMesh.setMatrixAt(k * n + i, _d.matrix);
            }
        });
    }

    // Almejas: en el fondo de la piscina, cada una se abre y se cierra a su ritmo hacia su lado;
    // maduras, con la perla dentro
    updateSunflower(v, time, p) {
        const [shellMesh, lidMesh, insideMesh, pearlMesh] = v.meshes, ripe = Math.min(1, Math.max(0, (p - 0.6) / 0.4));
        v.plants.forEach((s, i) => {
            const g = this.grow(s, p), open = Math.max(0, Math.sin(time * (0.5 + s.tone * 0.4) + s.ph * 3)) ** 2 * Math.min(1, p * 1.5), ry = s.ry * 2;
            _d.position.set(s.wx, 0.06 * g, s.wz);
            _d.rotation.set(0, ry, 0);
            _d.scale.set(0.42 * g, Math.max(0.0001, 0.08 * g), 0.36 * g);
            _d.updateMatrix();
            shellMesh.setMatrixAt(i, _d.matrix);
            _d.position.y = 0.105 * g;
            _d.scale.set(0.34 * g, Math.max(0.0001, 0.02 * g), 0.28 * g);
            _d.updateMatrix();
            insideMesh.setMatrixAt(i, _d.matrix);
            // La de arriba: gira sobre la bisagra de atrás
            _d.position.set(s.wx, 0.12 * g, s.wz);
            _d.rotation.set(0, ry, 0);
            _d.translateZ(-0.18 * g);
            _d.rotateX(-open * 1.0);
            _d.translateZ(0.18 * g);
            _d.translateY(0.035 * g);
            _d.scale.set(0.43 * g, Math.max(0.0001, 0.07 * g), 0.37 * g);
            _d.updateMatrix();
            lidMesh.setMatrixAt(i, _d.matrix);
            const e = ripe * Math.min(1, open * 3) * g;
            _d.position.set(s.wx, 0.17 * g, s.wz);
            _d.rotation.set(0, ry, 0);
            _d.scale.setScalar(Math.max(0.0001, 0.12 * e));
            _d.updateMatrix();
            pearlMesh.setMatrixAt(i, _d.matrix);
        });
    }

    // Punto en el mundo sobre el centro de un campo (para su cartel y su burbuja)
    fieldTop(id, out = new THREE.Vector3()) {
        const v = this.fields[id], f = v.rect;
        return this.world(f.cx, v.locked ? (v.barrelTop || 1) + 0.6 : 1.4, f.cz, out);
    }
}
