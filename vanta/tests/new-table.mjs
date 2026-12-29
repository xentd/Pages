/* Prints the numbers of Tomb of Khepri and Thunderhall as a C header, so tests/new.c plays the same slots. */
import { SLOTS, SLOT_CAP } from '../js/core/slots.js';
import { orbOf } from '../js/core/slots-new.js';
const { tomb, storm } = SLOTS;
const arr = (name, v) => `static const double ${name}[${v.length}] = {${v}};`;
const grid = (name, rows) =>
  `static const double ${name}[${rows.length}][${rows[0].length}] = {${rows.map(r => `{${r}}`)}};`;
const weights = S => {
  const w = Object.fromEntries(S.weights);
  return S.symbols.map(x => w[x]);
};
const free = (n, S) =>
  `enum { ${n}_NEED = ${S.free.need}, ${n}_SPINS = ${S.free.spins}, ${n}_MORE = ${S.free.more}, ${n}_MOST = ${S.free.most}, ${n}_BUY = ${S.buy}, ${n}_SYMS = ${S.symbols.length} };`;
console.log(
  [
    `enum { CAP = ${SLOT_CAP} };`,
    arr('TOMB_W', weights(tomb)),
    grid(
      'TOMB_P',
      tomb.symbols.map(x => tomb.pays[x]),
    ),
    `static const int LINES[${tomb.lines.length}][5] = {${tomb.lines.map(r => `{${r}}`)}};`,
    `enum { TOMB_LINES = ${tomb.lines.length} };`,
    arr('TOMB_GIFT', tomb.free.pays),
    free('TOMB', tomb),
    arr('STORM_W', weights(storm)),
    grid(
      'STORM_P',
      storm.symbols.map(x => storm.pays[x] || [0, 0, 0]),
    ),
    arr('STORM_ORB', storm.symbols.map(orbOf)),
    arr('STORM_GIFT', storm.free.pays),
    free('STORM', storm),
  ].join('\n'),
);
