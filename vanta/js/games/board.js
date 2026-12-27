// A wall of 3D tiles with real buttons laid over it, shared by Mines, Tower and Keno.
import { h } from '../ui.js';
export function board(c, o, label, tap) {
  const S = c.view({ shadow: 8 }),
    T = c.V.scenes.tiles(S, o),
    pads = T.cells.map((cell, i) => {
      const b = h('button', { type: 'button', disabled: true, 'aria-label': label(i), onclick: () => tap(i) });
      S.cover(b, cell.a, cell.b);
      b.addEventListener('pointerenter', e => {
        if (e.pointerType === 'mouse' && !b.disabled) cell.lift(0.13);
      });
      b.addEventListener('pointerleave', () => cell.g.position.z && cell.lift(0));
      b.addEventListener('pointerdown', () => !b.disabled && cell.lift(-0.1));
      return b;
    });
  return { S, T, pads, cells: T.cells };
}
