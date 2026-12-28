/* Prints the numbers of Fox Storm, Iron Rush and Wyrmhold as a C header, so tests/more.c plays the same slots. */
import { SLOTS, SLOT_CAP } from '../js/core/slots.js';
const arr = (name, v) => `static const double ${name}[${v.length}] = {${v}};`;
const grid = (name, rows) =>
  `static const double ${name}[${rows.length}][${rows[0].length}] = {${rows.map(r => `{${r}}`)}};`;
const { fox, rush, wyrm } = SLOTS;
const weights = S => {
  const w = Object.fromEntries(S.weights);
  return S.symbols.map(x => w[x]);
};
const H = rush.hold;
console.log(
  [
    `enum { CAP = ${SLOT_CAP} };`,
    arr('FOX_W', weights(fox)),
    grid(
      'FOX_P',
      fox.symbols.map(x => fox.pays[x] || Array(11).fill(0)),
    ),
    arr('FOX_SPINS', fox.free.spins),
    `enum { FOX_HEAT = ${fox.heat}, FOX_NEED = ${fox.free.need}, FOX_MORE = ${fox.free.more}, FOX_MOST = ${fox.free.most}, FOX_LEN = ${fox.free.spins.length} };`,
    arr('RUSH_W', weights(rush)),
    grid(
      'RUSH_P',
      rush.symbols.map(x => rush.pays[x] || [0, 0, 0]),
    ),
    `static const int LINES[20][5] = {${rush.lines.map(r => `{${r}}`)}};`,
    arr(
      'BOX_V',
      H.values.map(v => v[0]),
    ),
    arr(
      'BOX_W',
      H.values.map(v => v[1]),
    ),
    `enum { BOXES = ${H.values.length}, HOLD_NEED = ${H.need}, GOES = ${H.goes}, P_BOX = ${H.box}, P_TRAIN = ${H.train}, GRAND = ${H.grand} };`,
    arr('WYRM_W', weights(wyrm)),
    grid(
      'WYRM_P',
      wyrm.symbols.map(x => wyrm.pays[x] || [0, 0, 0, 0]),
    ),
    arr(
      'TALL_V',
      wyrm.tall.map(v => v[0]),
    ),
    arr(
      'TALL_W',
      wyrm.tall.map(v => v[1]),
    ),
    `enum { TALLS = ${wyrm.tall.length}, WYRM_NEED = ${wyrm.free.need}, WYRM_SPINS = ${wyrm.free.spins}, WYRM_EXTRA = ${wyrm.free.extra}, WYRM_MORE = ${wyrm.free.more}, WYRM_MOST = ${wyrm.free.most} };`,
    `enum { BUY_FOX = ${fox.buy}, BUY_RUSH = ${rush.buy}, BUY_WYRM = ${wyrm.buy} };`,
  ].join('\n'),
);
