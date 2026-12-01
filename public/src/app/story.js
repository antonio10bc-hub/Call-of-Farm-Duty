// La historia: los regalos del trigo mágico y la llamada del mercader
// (parte de lo que era main.js; el orden de los imports de app/ mantiene el orden de arranque)
import './debug.js';
import { $, G, merchantClock, sfx, state } from './ctx.js';
import { BARN_DEF, farm, rig } from './world.js';
import { prologue } from './prologue.js';
import { magicReveal, refreshGates, reveals, stage, updateCounts, vParcel } from './hud.js';
import { select } from './meadow.js';
import { leaveMap, tapBtn } from './input.js';
import { inCine } from './shop.js';
import { FARM } from '../content/farm.js';
import { L } from '../core/I18n.js';

// ---------- La historia: los regalos del trigo mágico y la llamada del mercader ----------
// Cuando toca (y con la granja tranquila: sin menús ni cinemáticas), el trigo mágico brota en el
// mapa, habla y deja su regalo: con el trigo a nivel 2, las rachas de cultivos; a nivel 3, las
// alienígenas (y empiezan a venir alienígenas); al máximo, la caja sorpresa. Con los tomates al
// máximo llama el mercader y viene por primera vez; tras la primera venta, el trigo mágico abre la
// casa (y las parcelas, a la venta). Cada cosa, una vez (state.story)
const STORY = {
    crop: {
        when: () => state.fields.wheat.unlocked && state.fields.wheat.level >= 1,
        at: () => farm.fields.wheat.rect,
        lines: [
            L("YOU'RE DOING REALLY WELL!", '¡LO ESTÁS HACIENDO MUY BIEN!'),
            L('I HAVE A GIFT FOR YOU.', 'TENGO UN REGALO PARA TI.'),
            L('HARVEST IN A ROW AND YOU WILL EARN GRENADES.', 'RECOGE SEGUIDO Y GANARÁS GRANADAS.'),
            L('YOU CAN SEE AND MANAGE YOUR STREAKS IN THE ARMORY, IN YOUR BARN.', 'PUEDES VER Y GESTIONAR TUS RACHAS EN EL ARMAMENTO, EN TU GRANERO.'),
        ],
        gift: 1,
        stage: [L('NEW: CROP STREAKS!', '¡NUEVO: RACHAS DE CULTIVOS!'), L('HARVEST IN A ROW TO EARN GRENADES', 'RECOGE SEGUIDO PARA GANAR GRANADAS')],
    },
    alien: {
        when: () => state.fields.wheat.unlocked && state.fields.wheat.level >= 2,
        at: () => farm.fields.wheat.rect,
        lines: [
            L('CAREFUL...', 'TEN CUIDADO...'),
            L('SOMETIMES THEY TRY TO STEAL YOUR CROPS.', 'A VECES INTENTAN ROBARTE LOS CULTIVOS.'),
            L("I'LL LEAVE YOU A SECRET TOOL TO HELP YOU DEFEND THEM.", 'TE DEJO UNA HERRAMIENTA SECRETA PARA FACILITARTE LA DEFENSA.'),
            L('SHOOT THE THIEVES TO EARN IT. YOU WILL FIND IT IN THE ARMORY, WITH YOUR OTHER STREAKS.', 'ABATE A LOS LADRONES PARA GANARLA. LA TIENES EN EL ARMAMENTO, CON TUS OTRAS RACHAS.'),
        ],
        gift: 2,
        stage: [L('NEW: ALIEN STREAKS!', '¡NUEVO: RACHAS ALIENÍGENAS!'), L('SHOOT THE THIEVES: MISSILE, BOMBER AND NUKE', 'ABATE A LOS LADRONES: MISIL, BOMBARDERO Y NUCLEAR')],
    },
    box: {
        when: () => state.fields.wheat.unlocked && state.maxed('wheat'),
        at: () => farm.fields.wheat.rect,
        lines: [
            L('YOUR WHEAT IS AT ITS BEST!', '¡TU TRIGO ESTÁ AL MÁXIMO!'),
            L('ONE MORE UPGRADE AND YOU CAN AUTOMATE IT.', 'SI LO SUBES UN NIVEL MÁS, PODRÁS AUTOMATIZARLO.'),
            L("AND FOR NEXT TIME, I'LL LEAVE YOU A GIFT TO MAKE HARVESTING EASIER.", 'Y PARA LA PRÓXIMA VEZ, TE DEJO UN REGALO QUE TE AYUDARÁ A COSECHAR MÁS FÁCILMENTE.'),
            L('IT WILL SHOW UP NEXT TIME YOU HARVEST SOMETHING. LOOK AT THE TOWERS ACROSS FROM YOU.', 'APARECERÁ LA PRÓXIMA VEZ QUE COSECHES ALGO. MIRA EN LAS TORRES DE ENFRENTE.'),
        ],
        gift: 2,
        stage: [L('NEW: MYSTERY BOX!', '¡NUEVO: CAJA SORPRESA!'), L('IT SHOWS UP ON A TOWER: JUMP THERE AND SHOOT IT', 'SALE EN UNA TORRE: SALTA A ELLA Y DISPÁRALE')],
    },
    house: {
        when: () => state.story.sold,
        // (la casa está aparcada: con la primera venta se abren las parcelas, a la venta)
        at: () => (FARM.house.hidden ? { cx: BARN_DEF.x, cz: BARN_DEF.z + 6 } : { cx: farm.byId.house.def.x, cz: farm.byId.house.def.z + 4.5 }),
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
        give: () => (FARM.house.hidden ? refreshGates() : revealHouse()),
        stage: FARM.house.hidden ? [L('PLOTS FOR SALE!', '¡PARCELAS A LA VENTA!'), L('BUY THEM WITH GOLD, IN ANY ORDER', 'CÓMPRALAS CON ORO, EN EL ORDEN QUE QUIERAS')]
            : [L('HOUSE UNLOCKED!', '¡CASA DESBLOQUEADA!'), L('AND THE PLOTS ARE FOR SALE', 'Y LAS PARCELAS, A LA VENTA')],
    },
};
let storyBusy = false;
const menuOpen = () => ['streaks', 'debug', 'settings', 'ufo-shop', 'merchant', 'well', 'call'].some((id) => !$(id).classList.contains('hidden'));
function checkStory() {
    if (state.gatesOff || storyBusy || G.mode !== 'farm' || inCine() || prologue.active || farm.introT < 2.5 || reveals.length || menuOpen()) return;
    const step = ['crop', 'alien', 'box'].find((k) => !state.story[k] && STORY[k].when());
    if (step) return magicVisit(step);
    if (!state.story.merchant && state.fields.wool.unlocked && state.maxed('wool')) return merchantCall();
    if (!state.story.house && STORY.house.when()) return magicVisit('house');
}

// El trigo mágico brota donde toca, habla y deja su regalo (con su cartel)
function magicVisit(step) {
    const S = STORY[step], r = S.at();
    storyBusy = true;
    select(null);
    leaveMap(false);
    rig.focus(r.cx, r.cz - 1.5); // (el trigo flota alto: la vista algo por detrás, para que se vea entero)
    rig.zoomTarget = 1.2;
    // (el regalo, al decirlo; su cartel grande, cuando ya se ha ido)
    prologue.visit(r.cx, r.cz, S.lines, {
        [S.gift]: () => {
            state.tell(step);
            if (S.give) S.give();
            sfx.play('achievement');
            updateCounts();
        },
    }, () => {
        storyBusy = false;
        rig.zoomTarget = 1;
        updateCounts();
        setTimeout(() => stage(...S.stage), 200);
    });
}

// La llamada del mercader: suena hasta que se contesta; habla, cuelga y viene por primera vez
const CALL = [
    L('HELLO, NEIGHBOUR! I AM THE MERCHANT. A HUMAN, LIKE YOU. VERY NORMAL.', '¡HOLA, VECINO! SOY EL MERCADER. UN HUMANO, COMO TÚ. MUY NORMAL.'),
    L('WORD IS YOUR WOOL IS THE FINEST IN THE VALLEY.', 'ME HAN DICHO QUE TU LANA ES LA MEJOR DEL VALLE.'),
    L('I BUY CROPS AT A GOOD PRICE: IN GOLD COINS. REAL GOLD.', 'TE COMPRO LA COSECHA A BUEN PRECIO: EN MONEDAS DE ORO. DE ORO DE VERDAD.'),
    L("I'M ON MY WAY, BY CAR. DROP BY MY STALL WHENEVER YOU LIKE.", 'VOY PARA ALLÁ, EN MI COCHE. PÁSATE POR MI PUESTO CUANDO QUIERAS.'),
];
let callAt = -1, ringT = 0;
function merchantCall() {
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
