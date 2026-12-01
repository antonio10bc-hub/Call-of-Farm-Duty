// La historia: los regalos del trigo mágico y la llamada del mercader
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import './debug.js';
import { $, G, merchantClock, sfx, state } from './ctx.js';
import { BARN_DEF, farm, rig, rigFocus } from './world.js';
import { prologue } from './prologue.js';
import { magicReveal, refreshGates, reveals, stage, stageBusy, stageHide, updateCounts, vParcel } from './hud.js';
import { select } from './meadow.js';
import { leaveMap, tapBtn } from './input.js';
import { inCine } from './shop.js';
import { frameWell, townCine, wellCine } from './well.js';
import { openMerchant } from './merchant.js';
import { caughtN, maybeDuckSecret, villageFull } from './ducks.js';
import { VILLAGE } from '../content/merchants.js';
import { DUCKS } from '../content/ducks.js';
import { MEADOW } from '../world/DuckPond.js';
import { groundAt } from '../world/valley.js';
import { FARM, toWorld } from '../content/farm.js';
import { L } from '../core/I18n.js';

// ---------- La historia: los regalos del trigo mágico y la llamada del mercader ----------
// Cuando toca (y con la granja tranquila: sin menús ni cinemáticas), el trigo mágico brota en el
// mapa, habla y deja su regalo: con el trigo a nivel 2, las rachas de cultivos; a nivel 3, las
// alienígenas (y empiezan a venir alienígenas); al máximo, la caja sorpresa. Con los tomates al
// máximo llama el mercader y viene por primera vez; tras la primera venta, el trigo mágico abre la
// casa (y las parcelas, a la venta). Cada cosa, una vez (state.story)
// Dónde brota en el pueblo (en la plaza, algo por delante) y en el prado (ya en el mundo: no está en una parcela)
function townAt() {
    const p = vParcel(VILLAGE.cx, VILLAGE.cz + 4);
    return { cx: p.x, cz: p.z };
}
function pondAt() {
    const P = MEADOW.ponds[0], x = P.x + P.r + 2, z = P.z + P.r * 0.5;
    return { cx: x, cz: z, world: { x, y: groundAt(x, z), z } };
}
// La parcela a la venta donde salta el trigo (la primera que aún no es tuya)
function landAt() {
    const l = FARM.lands.find((x) => x.sale && !state.lands[x.id]) || FARM.lands[0], [x0, z0, x1, z1] = l.rect;
    return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
}
// El campo con torreta que ya ha terminado de llegar (la caída de los sacos y la torreta)
const turretField = () => Object.keys(state.fields).find((id) => state.fields[id].turrets && farm.fields[id] && !farm.fields[id].drop);
const STORY = {
    crop: {
        when: () => state.fields.wheat.unlocked && state.fields.wheat.level >= 1,
        at: () => farm.fields.wheat.rect,
        lines: [
            L("YOU'RE DOING REALLY WELL!", '¡LO ESTÁS HACIENDO MUY BIEN!'),
            L('I HAVE A GIFT FOR YOU.', 'TENGO UN REGALO PARA TI.'),
            L('HARVEST LOTS OF CROPS IN A ROW AND YOU CAN THROW SPECIAL GRENADES.', 'SI RECOGES MUCHOS CULTIVOS SEGUIDOS, PUEDES LANZAR GRANADAS ESPECIALES.'),
        ],
        gift: 1,
        stage: [L('NEW: CROP STREAKS!', '¡NUEVO: RACHAS DE CULTIVOS!'), L('HARVEST IN A ROW TO EARN GRENADES', 'RECOGE SEGUIDO PARA GANAR GRANADAS')],
    },
    alien: {
        when: () => state.fields.wheat.unlocked && state.fields.wheat.level >= 2,
        at: () => farm.fields.wheat.rect,
        lines: [
            L('GOT A SECOND?', '¿TIENES UN SEGUNDO?'),
            L('CAREFUL...', 'TEN CUIDADO...'),
            L('SOMETIMES THEY WILL TRY TO STEAL YOUR CROPS.', 'A VECES INTENTARÁN ROBARTE LOS CULTIVOS.'),
            L("I'LL LEAVE YOU A SECRET TOOL TO HELP YOU DEFEND THEM.", 'TE DEJO UNA HERRAMIENTA SECRETA PARA FACILITARTE LA DEFENSA.'),
            L('SHOOT THE THIEVES TO EARN IT. YOU WILL FIND IT IN THE ARMORY, WITH YOUR OTHER STREAKS.', 'ABATE A LOS LADRONES PARA GANARLA. LA TIENES EN EL ARMAMENTO, CON TUS OTRAS RACHAS.'),
        ],
        gift: 3,
        stage: [L('NEW: ALIEN STREAKS!', '¡NUEVO: RACHAS ALIENÍGENAS!'), L('SHOOT THE THIEVES: MISSILE, BOMBER AND NUKE', 'ABATE A LOS LADRONES: MISIL, BOMBARDERO Y NUCLEAR')],
    },
    box: {
        when: () => state.fields.wheat.unlocked && state.maxed('wheat'),
        at: () => farm.fields.wheat.rect,
        lines: [
            L('YOUR WHEAT IS AT ITS BEST!', '¡TU TRIGO ESTÁ AL MÁXIMO!'),
            L('ONE MORE UPGRADE AND YOU CAN AUTOMATE IT.', 'SI LO SUBES UN NIVEL MÁS, PODRÁS AUTOMATIZARLO.'),
            L("AND FOR THE NEXT TIME YOU HARVEST, I'LL LEAVE YOU A GIFT...", 'Y PARA LA PRÓXIMA VEZ QUE RECOJAS CULTIVOS, TE DEJO UN REGALO...'),
            L("PAY ATTENTION NEXT TIME YOU HARVEST: WHEN YOU LEAST EXPECT IT, IT WILL APPEAR!", '¡PRESTA ATENCIÓN LA PRÓXIMA VEZ QUE RECOJAS EL CULTIVO: CUANDO MENOS TE LO ESPERES, APARECERÁ!'),
        ],
        gift: 2,
        stage: [L('NEW: MYSTERY BOX!', '¡NUEVO: CAJA SORPRESA!'), L('IT SHOWS UP ON A TOWER: JUMP THERE AND SHOOT IT', 'SALE EN UNA TORRE: SALTA A ELLA Y DISPÁRALE')],
    },
    house: {
        when: () => state.story.sold,
        // (la casa está aparcada: con la primera venta se abren las parcelas, a la venta)
        // (la primera venta es en el menú del mercader: brota en el pueblo, donde está la vista)
        at: () => (FARM.house.hidden ? townAt() : { cx: farm.byId.house.def.x, cz: farm.byId.house.def.z + 4.5 }),
        lines: FARM.house.hidden ? [
            L('YOUR FIRST SALE! WELL DONE.', '¡TU PRIMERA VENTA! BIEN HECHO.'),
            L('I HAVE AN IDEA FOR THAT MONEY...', 'SE ME OCURRE UNA IDEA PARA USAR ESE DINERO...'),
            L('WITH GOLD YOU CAN BUY ANY PLOT YOU LIKE: PIGS, COWS, SHEEP, HENS... GROW YOUR FARM!', 'CON EL ORO PODRÁS COMPRAR LAS PARCELAS QUE QUIERAS: CERDOS, VACAS, OVEJAS, GALLINAS... ¡AMPLÍA TU GRANJA!'),
        ] : [
            L('YOUR FIRST SALE! WELL DONE.', '¡TU PRIMERA VENTA! BIEN HECHO.'),
            L('I HAVE AN IDEA FOR THAT MONEY...', 'SE ME OCURRE UNA IDEA PARA USAR ESE DINERO...'),
            L('A HOUSE OF YOUR OWN! AND WITH GOLD YOU CAN BUY ANY PLOT YOU LIKE.', '¡TU PROPIA CASA! Y CON EL ORO PODRÁS COMPRAR LAS PARCELAS QUE QUIERAS.'),
        ],
        gift: 2,
        hop: { 2: landAt }, // (y la última frase, ya en una parcela a la venta)
        give: () => (FARM.house.hidden ? refreshGates() : revealHouse()),
        stage: FARM.house.hidden ? [L('PLOTS FOR SALE!', '¡PARCELAS A LA VENTA!'), L('BUY THEM WITH GOLD, IN ANY ORDER', 'CÓMPRALAS CON ORO, EN EL ORDEN QUE QUIERAS')]
            : [L('HOUSE UNLOCKED!', '¡CASA DESBLOQUEADA!'), L('AND THE PLOTS ARE FOR SALE', 'Y LAS PARCELAS, A LA VENTA')],
    },
    // ---------- Los hitos de después (cada uno con sus frases; sin regalo: su cartel al irse) ----------
    // El pueblo, en sus niveles ya celebrados (state.villageLv: después de su cinemática)
    town1: {
        when: () => state.villageLv >= 1,
        at: townAt,
        after: 1.2, // (tras la foto del nivel, un respiro)
        lines: [
            L('SEE THAT CRATER? SOMETHING FELL THERE A LONG TIME AGO.', '¿VES ESE CRÁTER? ALGO CAYÓ AHÍ HACE MUCHO.'),
            L('NOW IT IS A PLAZA.', 'AHORA ES UNA PLAZA.'),
            L('EVERYTHING YOU BUY FROM THE MERCHANTS WILL MAKE THE VILLAGE GROW.', 'CADA COSA QUE COMPRES A LOS MERCADERES HARÁ CRECER EL PUEBLO.'),
            L('KEEP IT UP!', '¡SIGUE ASÍ!'),
        ],
        stage: [L('YOUR VILLAGE IS BORN!', '¡NACE TU PUEBLO!'), L('BUY DECORATIONS TO MAKE IT GROW', 'COMPRA ADORNOS PARA QUE CREZCA')],
    },
    town2: {
        when: () => state.villageLv >= 2,
        at: townAt,
        after: 1.2, // (tras la foto del nivel, un respiro)
        lines: [
            L('MORE NEIGHBOURS ARE COMING. ALL VERY... NORMAL.', 'VIENEN MÁS VECINOS. TODOS MUY... NORMALES.'),
            L("DON'T ASK WHY THEY GLOW.", 'NO PREGUNTES POR QUÉ BRILLAN.'),
            L('TREAT THEM WELL AND THEY WILL PAY YOU BETTER.', 'TRÁTALOS BIEN Y TE PAGARÁN MEJOR.'),
        ],
        stage: [L('NEW NEIGHBOURS!', '¡NUEVOS VECINOS!'), L('EARN THEIR TRUST', 'GÁNATE SU CONFIANZA')],
    },
    town5: {
        when: () => state.villageLv >= 5,
        at: townAt,
        after: 1.2, // (tras la foto del nivel, un respiro)
        lines: [
            L("YOU'RE HALFWAY THERE.", 'YA VAS POR LA MITAD.'),
            L('SEE THAT AVENUE? IT LEADS TO THE MOTHERSHIP.', '¿VES ESA AVENIDA? LLEVA A LA NAVE MADRE.'),
            L("THEY DIDN'T COME FOR THE WOOL, FARMER. THEY CAME FOR SOMETHING THAT GROWS HERE.", 'ELLOS NO VINIERON POR LA LANA, GRANJERO. VINIERON POR ALGO QUE CRECE AQUÍ.'),
        ],
        stage: [L('HALF A VILLAGE!', '¡MEDIO PUEBLO!'), L('KEEP IT GROWING', 'SIGUE HACIÉNDOLO CRECER')],
    },
    // El pueblo completo: justo antes de la cinemática de los patos (que espera a esta visita)
    full: {
        when: () => villageFull() && !state.ducks.open,
        at: townAt,
        after: 1.2, // (tras la foto del nivel, un respiro)
        lines: [
            L('LOOK WHAT YOU HAVE BUILT. FROM A CRATER TO A CITY.', 'MIRA LO QUE HAS LEVANTADO. DE UN CRÁTER A UNA CIUDAD.'),
            L('AND NOT A SINGLE DECORATION MISSING. YOU DID IT.', 'Y SIN QUE FALTE NI UN ADORNO. LO HAS CONSEGUIDO.'),
            L('NOW LISTEN... CAN YOU HEAR IT?', 'AHORA ESCUCHA... ¿LO OYES?'),
            L('QUACK.', 'CUAC.'),
            L('THEY WERE ALWAYS HERE, HIDING. NOW THEY TRUST YOU.', 'SIEMPRE ESTUVIERON AQUÍ, ESCONDIDOS. YA CONFÍAN EN TI.'),
        ],
    },
    // La primera torreta (en su campo)
    turret: {
        when: () => !!turretField(),
        after: 2.2,
        at: () => {
            const id = turretField();
            return farm.fields[id] ? farm.fields[id].rect : farm.fields.wheat.rect;
        },
        lines: [
            L('A TURRET! NOW THE FIELD WORKS FOR YOU.', '¡UNA TORRETA! AHORA EL CAMPO TRABAJA PARA TI.'),
            L("DON'T FORGET TO KEEP IT FED WITH AMMO.", 'NO TE OLVIDES DE TENERLA BIEN DE MUNICIÓN.'),
        ],
        stage: [L('AUTOMATIC FARM!', '¡GRANJA AUTOMÁTICA!'), L('THE TURRETS HARVEST BY THEMSELVES', 'LAS TORRETAS RECOGEN SOLAS')],
    },
    // El primer deseo en el pozo (junto al granero)
    wish: {
        when: () => (state.arsenal.wishes | 0) > 0,
        at: () => ({ cx: 137.6, cz: 16.4 }),
        frame: () => {
            rig.zoomTarget = 1.1;
            frameWell(136.3, 16);
        },
        lines: [
            L('AH, THE WISHING WELL.', 'AH, EL POZO DE LOS DESEOS.'),
            L('I ONCE WISHED NOT TO BE JUST A PLAIN STALK OF WHEAT...', 'YO LE PEDÍ UNA VEZ NO SER UN SIMPLE TRIGO...'),
            L('...AND HERE I AM, TALKING TO YOU. CAREFUL WHAT YOU WISH FOR.', '...Y AQUÍ ME TIENES, HABLANDO CONTIGO. CUIDADO CON LO QUE PIDES.'),
        ],
    },
    // Los patos: el primer vuelo, las islas y el final secreto (en el prado)
    flown: {
        when: () => state.ducks.flown,
        at: pondAt,
        lines: [
            L('I KNEW YOU COULD FLY!', '¡SABÍA QUE PODÍAS VOLAR!'),
            L('WELL, THE DUCK FLIES. YOU JUST HOLD ON.', 'BUENO, EL PATO VUELA. TÚ TE AGARRAS.'),
        ],
    },
    wilds: {
        when: () => state.ducks.wilds,
        at: pondAt,
        lines: [
            L('EIGHT FLOATING ISLANDS.', 'OCHO ISLAS FLOTANTES.'),
            L('I WAS BORN ON ONE OF THEM, YOU KNOW?', 'YO NACÍ EN UNA DE ELLAS, ¿SABES?'),
            L('THE RAREST DUCKS LIVE UP THERE.', 'LOS PATOS MÁS RAROS VIVEN ALLÍ ARRIBA.'),
        ],
    },
    ending: {
        when: () => caughtN() >= DUCKS.length,
        at: pondAt,
        lines: [
            L('ALL THE DUCKS. ALL OF THEM.', 'TODOS LOS PATOS. TODOS.'),
            L("YOU DON'T NEED ME ANYMORE, FARMER.", 'YA NO ME NECESITAS, GRANJERO.'),
            L('I TOLD YOU WE WOULD MEET AGAIN...', 'TE DIJE QUE VOLVERÍAMOS A ENCONTRARNOS...'),
            L("...AND THAT IT WOULDN'T TAKE YOU A LIFETIME.", '...Y QUE NO TARDARÍAS TODA UNA VIDA.'),
        ],
        stage: [L('THE END?', '¿FIN?'), L('THANKS FOR PLAYING', 'GRACIAS POR JUGAR')],
    },
};
let storyBusy = false;

const STEP_NAMES = {
    crop: L('WHEAT LV2: CROP STREAKS', 'TRIGO NV2: RACHAS'), alien: L('WHEAT LV3: ALIENS', 'TRIGO NV3: ALIENÍGENAS'), box: L('WHEAT MAX: BOX', 'TRIGO MÁX: CAJA'),
    merchant: L('MERCHANT CALL', 'LLAMADA DEL MERCADER'), house: L('FIRST SALE', 'PRIMERA VENTA'), town1: L('VILLAGE BORN', 'NACE EL PUEBLO'),
    town2: L('NEW NEIGHBOURS', 'NUEVOS VECINOS'), town5: L('HALF A VILLAGE', 'MEDIO PUEBLO'), town10: L('CITY', 'CIUDAD'), full: L('VILLAGE COMPLETE', 'PUEBLO COMPLETO'),
    turret: L('FIRST TURRET', 'PRIMERA TORRETA'), wish: L('FIRST WISH', 'PRIMER DESEO'), flown: L('FIRST FLIGHT', 'PRIMER VUELO'), wilds: L('THE ISLANDS', 'LAS ISLAS'), ending: L('SECRET ENDING', 'FINAL SECRETO'),
};
// DEBUG: cada momento de la historia, uno a uno (ya contado o no; el mercader, con su llamada)
function playStory(step) {
    $('debug').classList.add('hidden');
    if (storyBusy || prologue.active) return;
    if (step === 'merchant') return merchantCall(true);
    const give = STORY[step].give;
    STORY[step].give = null; // (sin volver a abrir nada: solo las frases)
    magicVisit(step);
    STORY[step].give = give;
}
{
    const box = $('dbg-story');
    [...Object.keys(STORY).slice(0, 3), 'merchant', ...Object.keys(STORY).slice(3)].forEach((k, i) => {
        const b = document.createElement('button');
        b.className = 'unlock-one';
        b.textContent = `${i + 1}. ${STEP_NAMES[k]}`;
        b.addEventListener('click', (e) => {
            e.stopPropagation();
            sfx.play('ui');
            playStory(k);
        });
        box.appendChild(b);
    });
}
const menuOpen = (but = []) => ['streaks', 'debug', 'settings', 'ufo-shop', 'merchant', 'well', 'call'].some((id) => !but.includes(id) && !$(id).classList.contains('hidden'));
// Cada paso, cuando toca y tras su respiro (after s desde que toca)
const since = {};
function ready(k) {
    const S = STORY[k];
    if (state.story[k] || !S.when()) {
        delete since[k];
        return false;
    }
    if (since[k] === undefined) since[k] = G.time;
    return G.time - since[k] >= (S.after || 0);
}
function checkStory() {
    if (state.gatesOff || storyBusy || G.mode !== 'farm' || inCine() || prologue.active || farm.introT < 2.5 || reveals.length || stageBusy()) return;
    // Los del pueblo: tras su cinemática y su foto, también con el menú del mercader abierto
    if (!townCine && !wellCine && !G.duckCine && !G.wildsCine && !document.body.classList.contains('photo') && !menuOpen(['merchant'])) {
        // (solo el más alto que toque: los de debajo se dan por vistos, para no encadenar visitas)
        // (la primera venta, igual: el menú se cierra y brota en el pueblo)
        if (state.story.merchant && !state.story.house && STORY.house.when()) return magicVisit('house');
        const town = TOWN_STEPS.filter((k) => ready(k));
        if (town.length) {
            for (const k of town.slice(0, -1)) state.tell(k);
            return magicVisit(town[town.length - 1]);
        }
    }
    if (menuOpen()) return;
    const step = ['crop', 'alien', 'box'].find((k) => !state.story[k] && STORY[k].when());
    if (step) return magicVisit(step);
    if (!state.story.merchant && state.fields.wool.unlocked && state.maxed('wool')) return merchantCall();
    if (!state.story.house && STORY.house.when()) return magicVisit('house');
    if (townCine || wellCine || G.duckCine || G.wildsCine) return;
    const later = LATER.find((k) => ready(k));
    if (later) return magicVisit(later);
}
const TOWN_STEPS = ['town1', 'town2', 'town5', 'full'];
// (al acabar la foto del pueblo: si el trigo tiene algo que decir, el menú espera a que acabe)
G.townStoryNext = () => !state.gatesOff && TOWN_STEPS.some((k) => !state.story[k] && STORY[k].when());
const LATER = ['turret', 'flown', 'wilds', 'ending'];
// El pozo: la primera vez que se abre, el trigo sale a su lado (con la hoja abierta)
G.onWellOpen = () => {
    if (!state.gatesOff && !state.story.wish && !storyBusy && !prologue.active) magicVisit('wish');
};

// El trigo mágico brota donde toca, habla y deja su regalo (con su cartel)
function magicVisit(step) {
    const S = STORY[step], r = S.at();
    storyBusy = true;
    // (con el menú del mercader abierto, se aparta mientras habla y luego vuelve)
    const merchantMenu = G.reopenMenu || (!$('merchant').classList.contains('hidden') && TOWN_STEPS.includes(step) ? G.curM : null);
    G.reopenMenu = null;
    $('merchant').classList.add('hidden');
    if (!S.frame) select(null);
    leaveMap(false);
    // (el trigo flota alto: la vista algo por detrás, o algo más arriba en el prado, para que se
    // vea entero; algo lejos, para que los carteles no lo tapen)
    if (S.frame) S.frame();
    else {
        if (r.world) rigFocus(r.world.x, r.world.z, r.world.y + 2); // (world: ya en el mundo; ojo, los rect de los campos tienen su propio w, el ancho)
        else rig.focus(r.cx, r.cz - 1.5);
        rig.zoomTarget = 1.5;
    }
    // (el regalo, al decirlo; los hitos sin regalo cuentan ya al empezar; su cartel grande, cuando
    // ya se ha ido; hop: en esa frase salta a otro sitio)
    if (S.gift === undefined) state.tell(step);
    const on = {};
    if (S.gift !== undefined) {
        on[S.gift] = () => {
            state.tell(step);
            if (S.give) S.give();
            sfx.play('achievement');
            updateCounts();
        };
    }
    for (const [i, to] of Object.entries(S.hop || {})) {
        on[i] = {
            then: on[i],
            hop: () => {
                const p = to();
                rig.focus(p.cx, p.cz - 1.5);
                return toWorld(p.cx, p.cz);
            },
        };
    }
    stageHide();
    // (si la vista viene de lejos, el trigo brota cuando ya ha llegado)
    const tw = r.world || toWorld(r.cx, r.cz), far = Math.hypot(rig.fx - tw.x, rig.fz - tw.z) > 15 && !S.frame;
    if (far) prologue.hooks.cine(true);
    setTimeout(() => prologue.visit(r.cx, r.cz, S.lines, on, () => {
        storyBusy = false;
        if (merchantMenu) openMerchant(merchantMenu);
        else if (!S.frame) rig.zoomTarget = 1;
        updateCounts();
        if (S.stage) setTimeout(() => stage(...S.stage), 200);
        if (step === 'full') maybeDuckSecret(); // (y ya, la cinemática de los patos, que esperaba a esta visita)
    }, r.world), far ? 1400 : 0);
}

// La llamada del mercader: suena hasta que se contesta; habla, cuelga y viene por primera vez
const CALL = [
    L('HELLO, NEIGHBOUR! I AM THE MERCHANT. A HUMAN, LIKE YOU. VERY NORMAL.', '¡HOLA, VECINO! SOY EL MERCADER. UN HUMANO, COMO TÚ. MUY NORMAL.'),
    L('WORD IS YOUR WOOL IS THE FINEST IN THE VALLEY.', 'ME HAN DICHO QUE TU LANA ES LA MEJOR DEL VALLE.'),
    L('I BUY CROPS AT A GOOD PRICE: IN GOLD COINS. REAL GOLD.', 'TE COMPRO LA COSECHA A BUEN PRECIO: EN MONEDAS DE ORO. DE ORO DE VERDAD.'),
    L("I'M ON MY WAY, BY CAR. DROP BY MY STALL WHENEVER YOU LIKE.", 'VOY PARA ALLÁ, EN MI COCHE. PÁSATE POR MI PUESTO CUANDO QUIERAS.'),
];
let callAt = -1, ringT = 0;
let callReplay = false;
function merchantCall(replay = false) {
    callReplay = replay;
    storyBusy = true;
    select(null);
    callAt = -1;
    $('call').classList.add('ringing');
    $('call').classList.remove('hidden');
    $('call-btn').textContent = L('ANSWER', 'CONTESTAR');
    ringT = 0;
}
function updateCall(dt) {
    if ($('call').classList.contains('hidden') || callAt >= 0) return;
    if ((ringT -= dt) <= 0) {
        ringT = 1.1;
        sfx.play('ring');
    }
}
$('call').addEventListener('pointerdown', (e) => e.stopPropagation());
tapBtn('call-btn', () => {
    sfx.play('ui');
    if (++callAt < CALL.length) {
        $('call').classList.remove('ringing');
        $('call-line').textContent = CALL[callAt];
        $('call-btn').textContent = callAt === CALL.length - 1 ? L('HANG UP', 'COLGAR') : L('NEXT', 'SIGUIENTE');
        return;
    }
    // Cuelga: ya es de la granja y viene ya (el ovni-coche entra por su surco)
    $('call').classList.add('hidden');
    if (callReplay) {
        storyBusy = false;
        return;
    }
    state.tell('merchant');
    refreshGates();
    merchantClock.arriveNow();
    const at = vParcel(farm.village.byId.m0.spot.x, farm.village.byId.m0.spot.z);
    rig.focus(at.x, at.z);
    rig.zoomTarget = 1.2;
    storyBusy = false;
    updateCounts();
});

// La casa se desbloquea con magia (la de antes, en ruinas, sale de la tierra girando); desde
// ahora se arregla y se mejora, y las parcelas están a la venta
function revealHouse() {
    const h = farm.byId.house;
    refreshGates();
    magicReveal(h.def.x, h.def.z, [{ o: h.root, x: h.def.x, z: h.def.z, delay: 0 }], { beamW: 4, ring: 12 });
    rig.focus(h.def.x, h.def.z + 1);
}

export { storyBusy, menuOpen, checkStory, updateCall };
