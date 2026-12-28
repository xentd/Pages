/* Prints Abyss's numbers as a C header, so tests/abyss.c always plays the same slot as the site. */
import { SLOTS, SLOT_CAP } from '../js/core/slots.js';
const S = SLOTS.abyss;
const w = Object.fromEntries(S.weights);
console.log(`static const int WEIGHT[9] = {${S.symbols.map(x => w[x])}};
static const double PAYS[9][3] = {${S.symbols.map(x => `{${S.pays[x] || [0, 0, 0]}}`)}};
#define DEPTHS ${S.depth.length}
static const double DEPTH[DEPTHS] = {${S.depth}};
static const double GIFT[3] = {${S.free.pays}};
enum { NEED = ${S.free.need}, SPINS = ${S.free.spins}, MORE = ${S.free.more}, MOST = ${S.free.most}, CAP = ${SLOT_CAP} };`);
