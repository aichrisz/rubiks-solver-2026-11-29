// Cubie model used by this entry's two-phase solver.
// Facelet order is Kociemba's: U R F D L B, nine facelets per face, read row by row from outside.
// Moves are numbered face * 3 + power, where power 0 = quarter, 1 = half, 2 = inverse quarter
// (half-turn metric: each of the 18 tokens costs one move).

export const FACES = 'URFDLB';

// Corner slots: URF UFL ULB UBR DFR DLF DBL DRB.  Edge slots: UR UF UL UB DR DF DL DB FR FL BL BR.
const [URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB] = [0, 1, 2, 3, 4, 5, 6, 7];
const [UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const at = (face, n) => 9 * FACES.indexOf(face) + n - 1;

// Which stickers show a corner/edge's three/two colours at its home slot.
const CORNER_STICKERS = [
  [at('U', 9), at('R', 1), at('F', 3)], [at('U', 7), at('F', 1), at('L', 3)],
  [at('U', 1), at('L', 1), at('B', 3)], [at('U', 3), at('B', 1), at('R', 3)],
  [at('D', 3), at('F', 9), at('R', 7)], [at('D', 1), at('L', 9), at('F', 7)],
  [at('D', 7), at('B', 9), at('L', 7)], [at('D', 9), at('R', 9), at('B', 7)],
];
const EDGE_STICKERS = [
  [at('U', 6), at('R', 2)], [at('U', 8), at('F', 2)], [at('U', 4), at('L', 2)], [at('U', 2), at('B', 2)],
  [at('D', 6), at('R', 8)], [at('D', 2), at('F', 8)], [at('D', 4), at('L', 8)], [at('D', 8), at('B', 8)],
  [at('F', 6), at('R', 4)], [at('F', 4), at('L', 6)], [at('B', 6), at('L', 4)], [at('B', 4), at('R', 6)],
];
const CORNER_NAMES = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_NAMES = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

// One clockwise quarter turn of U, R, F, D, L, B as a permutation of cubies plus orientation delta.
export const QUARTER = Object.freeze([
  { cp: [UBR, URF, UFL, ULB, DFR, DLF, DBL, DRB], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [UB, UR, UF, UL, DR, DF, DL, DB, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [DFR, UFL, ULB, URF, DRB, DLF, DBL, UBR], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [FR, UF, UL, UB, BR, DF, DL, DB, DR, FL, BL, UR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [UFL, DLF, ULB, UBR, URF, DFR, DBL, DRB], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [UR, FL, UL, UB, DR, FR, DL, DB, UF, DF, BL, BR], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [URF, UFL, ULB, UBR, DLF, DBL, DRB, DFR], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [UR, UF, UL, UB, DF, DL, DB, DR, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, ULB, DBL, UBR, DFR, UFL, DLF, DRB], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [UR, UF, BL, UB, DR, DF, FL, DB, FR, UL, DL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, UFL, UBR, DRB, DFR, DLF, ULB, DBL], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [UR, UF, UL, BR, DR, DF, DL, BL, FR, FL, UB, DB], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
]);

export class Cube {
  constructor(state) {
    this.cp = state ? state.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = state ? state.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = state ? state.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = state ? state.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  copy() { return new Cube(this); }

  // this := this * m, corners / edges separately.
  mulCorners(m) {
    const cp = new Array(8), co = new Array(8);
    for (let to = 0; to < 8; to++) {
      const from = m.cp[to];
      cp[to] = this.cp[from];
      co[to] = (this.co[from] + m.co[to]) % 3;
    }
    this.cp = cp; this.co = co;
    return this;
  }

  mulEdges(m) {
    const ep = new Array(12), eo = new Array(12);
    for (let to = 0; to < 12; to++) {
      const from = m.ep[to];
      ep[to] = this.ep[from];
      eo[to] = (this.eo[from] + m.eo[to]) % 2;
    }
    this.ep = ep; this.eo = eo;
    return this;
  }

  turn(code) {
    const quarter = QUARTER[(code / 3) | 0];
    const times = 1 + (code % 3);
    for (let k = 0; k < times; k++) this.mulCorners(quarter).mulEdges(quarter);
    return this;
  }

  apply(codes) { for (const m of codes) this.turn(m); return this; }

  solved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  facelets() {
    const out = new Array(54);
    for (let f = 0; f < 6; f++) out[9 * f + 4] = FACES[f];
    for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CORNER_STICKERS[i][(n + this.co[i]) % 3]] = CORNER_NAMES[this.cp[i]][n];
    for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EDGE_STICKERS[i][(n + this.eo[i]) % 2]] = EDGE_NAMES[this.ep[i]][n];
    return out.join('');
  }

  static fromFacelets(s) {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let f = 0; f < 6; f++) if (s[9 * f + 4] !== FACES[f]) return null;
    const c = new Cube();
    const usedC = new Set();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_STICKERS[i][ori]] !== 'U' && s[CORNER_STICKERS[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const a = s[CORNER_STICKERS[i][(ori + 1) % 3]];
      const b = s[CORNER_STICKERS[i][(ori + 2) % 3]];
      const j = CORNER_NAMES.findIndex((name) => name[0] === s[CORNER_STICKERS[i][ori]] && name[1] === a && name[2] === b);
      if (j < 0 || usedC.has(j)) return null;
      usedC.add(j); c.cp[i] = j; c.co[i] = ori;
    }
    const usedE = new Set();
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_STICKERS[i][0]], b = s[EDGE_STICKERS[i][1]];
      let j = EDGE_NAMES.findIndex((name) => name[0] === a && name[1] === b);
      let ori = 0;
      if (j < 0) { j = EDGE_NAMES.findIndex((name) => name[0] === b && name[1] === a); ori = 1; }
      if (j < 0 || usedE.has(j)) return null;
      usedE.add(j); c.ep[i] = j; c.eo[i] = ori;
    }
    return c.facelets() === s ? c : null;
  }
}

export const moveName = (code) => FACES[(code / 3) | 0] + ['', '2', "'"][code % 3];

export function parseMoves(text) {
  const out = [];
  for (const token of text.split(/\s+/)) {
    if (token === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(token);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2));
  }
  return out;
}
