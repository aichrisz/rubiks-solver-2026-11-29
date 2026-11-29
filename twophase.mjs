// Kociemba two-phase search used by this entry. Phase 1 drives twist, flip and the slice edges into
// the subgroup <U, D, R2, F2, L2, B2>; phase 2 solves inside that subgroup with U D and half turns.
// Two pruning tables bound each phase. The driver is deterministic: it spends a fixed node budget,
// never wall-clock time or randomness, and keeps the shortest solution seen.

import { QUARTER, Cube } from './cube.mjs';

const choose = (n, k) => {
  if (n < k) return 0;
  if (k > n / 2) k = n - k;
  let v = 1;
  for (let i = n, j = 1; i !== n - k; i--, j++) { v *= i; v /= j; }
  return v;
};
const factorial = (n) => { let v = 1; for (let i = 2; i <= n; i++) v *= i; return v; };
const shiftLeft = (a, l, r) => { const t = a[l]; for (let i = l; i < r; i++) a[i] = a[i + 1]; a[r] = t; };
const shiftRight = (a, l, r) => { const t = a[r]; for (let i = r; i > l; i--) a[i] = a[i - 1]; a[l] = t; };

/** Rank/unrank the cubies lo..hi of one cubie array (corner or edge permutation). */
function permutationCoord(isCorner, lo, hi, reversed = false) {
  const span = hi - lo;
  const radix = factorial(span + 1);
  const other = isCorner ? 7 : 11;
  const field = isCorner ? 'cp' : 'ep';
  const work = new Array(span + 1).fill(0);
  return {
    encode(cube, index) {
      for (let i = 0; i <= span; i++) work[i] = i + lo;
      let b = index % radix, a = (index / radix) | 0;
      const perm = cube[field];
      for (let i = 0; i <= other; i++) perm[i] = -1;
      for (let j = 1; j <= span; j++) {
        let k = b % (j + 1);
        b = (b / (j + 1)) | 0;
        while (k-- > 0) shiftRight(work, 0, j);
      }
      let x = span;
      if (reversed) {
        for (let j = 0; j <= other; j++) {
          const w = choose(other - j, x + 1);
          if (a - w >= 0) { perm[j] = work[span - x]; a -= w; x--; }
        }
      } else {
        for (let j = other; j >= 0; j--) {
          const w = choose(j, x + 1);
          if (a - w >= 0) { perm[j] = work[x]; a -= w; x--; }
        }
      }
      return cube;
    },
    decode(cube) {
      const perm = cube[field];
      for (let i = 0; i <= span; i++) work[i] = -1;
      let a = 0, b = 0, x = 0;
      if (reversed) {
        for (let j = other; j >= 0; j--) if (lo <= perm[j] && perm[j] <= hi) { a += choose(other - j, x + 1); work[span - x] = perm[j]; x++; }
      } else {
        for (let j = 0; j <= other; j++) if (lo <= perm[j] && perm[j] <= hi) { a += choose(j, x + 1); work[x] = perm[j]; x++; }
      }
      for (let j = span; j >= 0; j--) {
        let k = 0;
        while (work[j] !== lo + j) { shiftLeft(work, 0, j); k++; }
        b = (j + 1) * b + k;
      }
      return a * radix + b;
    },
  };
}

const COORD = {
  twist: {
    encode(cube, value) {
      let parity = 0;
      for (let i = 6; i >= 0; i--) { const o = value % 3; value = (value / 3) | 0; cube.co[i] = o; parity += o; }
      cube.co[7] = (3 - (parity % 3)) % 3;
      return cube;
    },
    decode(cube) { let v = 0; for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i]; return v; },
  },
  flip: {
    encode(cube, value) {
      let parity = 0;
      for (let i = 10; i >= 0; i--) { const o = value % 2; value = (value / 2) | 0; cube.eo[i] = o; parity += o; }
      cube.eo[11] = (2 - (parity % 2)) % 2;
      return cube;
    },
    decode(cube) { let v = 0; for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i]; return v; },
  },
  URFtoDLF: permutationCoord(true, 0, 5),
  URtoUL: permutationCoord(false, 0, 2),
  UBtoDF: permutationCoord(false, 3, 5),
  URtoDF: permutationCoord(false, 0, 5),
  FRtoBR: permutationCoord(false, 8, 11, true),
};

const cornerParity = (cube) => {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
};

const N_TWIST = 2187, N_FLIP = 2048, N_FRB = 11880, N_SLICE = 495, N_SLICE2 = 24;
const N_URFDLF = 20160, N_URTODF = 20160, N_URTOUL = 1320, N_UBTODF = 1320;

// Half-turn phase-2 moves: U U2 U' R2 F2 D D2 D' L2 B2.
const P2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_P2 = new Uint8Array(18);
for (const m of P2) IN_P2[m] = 1;

// Never repeat a face; opposite faces appear only in U D, R L, F B order.
const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const list = [];
  for (let face = 0; face < 6; face++) if (last === 6 || (face !== last && face !== last - 3)) for (let p = 0; p < 3; p++) list.push(face * 3 + p);
  return Int8Array.from(list);
});
const NEXT2 = Array.from({ length: 7 }, (_, last) => Int8Array.from(P2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))));

const PARITY_FLIP = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

const TABLE = {};

function buildMoveTable(isCorner, coord, size) {
  const t = new Int32Array(size * 18);
  const cube = new Cube();
  const mul = isCorner ? 'mulCorners' : 'mulEdges';
  for (let i = 0; i < size; i++) {
    COORD[coord].encode(cube, i);
    for (let f = 0; f < 6; f++) {
      for (let p = 0; p < 3; p++) {
        cube[mul](QUARTER[f]);
        t[i * 18 + f * 3 + p] = COORD[coord].decode(cube);
      }
      cube[mul](QUARTER[f]);
    }
  }
  return t;
}

function buildPrune(size, moves, next) {
  const t = new Uint8Array(size).fill(255);
  t[0] = 0;
  let done = 1;
  for (let depth = 0; done < size; depth++) {
    for (let i = 0; i < size; i++) {
      if (t[i] !== depth) continue;
      for (const m of moves) {
        const j = next(i, m);
        if (t[j] === 255) { t[j] = depth + 1; done++; }
      }
    }
  }
  return t;
}

/** Build all coordinate move tables and pruning tables once. */
export function buildTables() {
  if (TABLE.ready) return;
  TABLE.twist = buildMoveTable(true, 'twist', N_TWIST);
  TABLE.flip = buildMoveTable(false, 'flip', N_FLIP);
  TABLE.frtobr = buildMoveTable(false, 'FRtoBR', N_FRB);
  TABLE.urftodlf = buildMoveTable(true, 'URFtoDLF', N_URFDLF);
  TABLE.urtodf = buildMoveTable(false, 'URtoDF', N_URTODF);
  TABLE.urtoul = buildMoveTable(false, 'URtoUL', N_URTOUL);
  TABLE.ubtodf = buildMoveTable(false, 'UBtoDF', N_UBTODF);

  TABLE.merge = new Int32Array(336 * 336);
  const a = new Cube(), b = new Cube();
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      COORD.URtoUL.encode(a, x);
      COORD.UBtoDF.encode(b, y);
      let clash = false;
      for (let i = 0; i < 8; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) { clash = true; break; }
          b.ep[i] = a.ep[i];
        }
      }
      TABLE.merge[x * 336 + y] = clash ? -1 : COORD.URtoDF.decode(b);
    }
  }

  const all = Array.from({ length: 18 }, (_, m) => m);
  TABLE.sliceTwist = buildPrune(N_SLICE * N_TWIST, all, (i, m) => {
    const slice = i % N_SLICE, twist = (i / N_SLICE) | 0;
    return TABLE.twist[twist * 18 + m] * N_SLICE + ((TABLE.frtobr[slice * 24 * 18 + m] / 24) | 0);
  });
  TABLE.sliceFlip = buildPrune(N_SLICE * N_FLIP, all, (i, m) => {
    const slice = i % N_SLICE, flip = (i / N_SLICE) | 0;
    return TABLE.flip[flip * 18 + m] * N_SLICE + ((TABLE.frtobr[slice * 24 * 18 + m] / 24) | 0);
  });
  TABLE.sliceURFDLF = buildPrune(N_SLICE2 * N_URFDLF * 2, P2, (i, m) => {
    const parity = i % 2, slice = ((i / 2) | 0) % N_SLICE2, c = (i / 2 / N_SLICE2) | 0;
    return (TABLE.urftodlf[c * 18 + m] * N_SLICE2 + TABLE.frtobr[slice * 18 + m]) * 2 + PARITY_FLIP[parity][m];
  });
  TABLE.sliceURTODF = buildPrune(N_SLICE2 * N_URTODF * 2, P2, (i, m) => {
    const parity = i % 2, slice = ((i / 2) | 0) % N_SLICE2, c = (i / 2 / N_SLICE2) | 0;
    return (TABLE.urtodf[c * 18 + m] * N_SLICE2 + TABLE.frtobr[slice * 18 + m]) * 2 + PARITY_FLIP[parity][m];
  });
  TABLE.ready = true;
}

/**
 * Shortest solution found inside the fixed node budget.  {maxLength, nodes, first}:
 * first stops at the first solution; otherwise the search keeps shortening it until the budget is spent.
 * Returns {moves, nodes}; moves is null when nothing fits.
 */
export function solve(cube, { maxLength = 22, nodes = Infinity, first = false } = {}) {
  buildTables();
  const flip0 = COORD.flip.decode(cube);
  const twist0 = COORD.twist.decode(cube);
  const frtobr0 = COORD.FRtoBR.decode(cube);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = cornerParity(cube);
  const urftodlf0 = COORD.URFtoDLF.decode(cube);
  const urtoul0 = COORD.URtoUL.decode(cube);
  const ubtodf0 = COORD.UBtoDF.decode(cube);

  const path = new Int8Array(64);
  let best = null, bestLen = maxLength + 1;
  let spent = 0, halt = false;

  const lower1 = (flip, twist, slice) => Math.max(TABLE.sliceFlip[N_SLICE * flip + slice], TABLE.sliceTwist[N_SLICE * twist + slice]);
  const lower2 = (urtodf, urftodlf, frtobr, parity) => Math.max(
    TABLE.sliceURTODF[(N_SLICE2 * urtodf + frtobr) * 2 + parity],
    TABLE.sliceURFDLF[(N_SLICE2 * urftodlf + frtobr) * 2 + parity]);

  function phase2(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
    if (++spent > nodes) { halt = true; return false; }
    if (togo === 0) return lower2(urtodf, urftodlf, frtobr, parity) === 0;
    if (lower2(urtodf, urftodlf, frtobr, parity) > togo) return false;
    const allowed = NEXT2[last];
    for (let k = 0; k < allowed.length; k++) {
      const m = allowed[k];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1, TABLE.urtodf[urtodf * 18 + m], TABLE.urftodlf[urftodlf * 18 + m],
                 TABLE.frtobr[frtobr * 18 + m], PARITY_FLIP[parity][m], (m / 3) | 0)) return true;
      if (halt) return false;
    }
    return false;
  }

  function enterPhase2(d1) {
    let urftodlf = urftodlf0, frtobr = frtobr0, parity = parity0;
    let urtoul = urtoul0, ubtodf = ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = TABLE.urftodlf[urftodlf * 18 + m];
      frtobr = TABLE.frtobr[frtobr * 18 + m];
      parity = PARITY_FLIP[parity][m];
      urtoul = TABLE.urtoul[urtoul * 18 + m];
      ubtodf = TABLE.ubtodf[ubtodf * 18 + m];
    }
    const urtodf = TABLE.merge[urtoul * 336 + ubtodf];
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = lower2(urtodf, urftodlf, frtobr, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urtodf, urftodlf, frtobr, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (first) halt = true;
        return;
      }
      if (halt) return;
    }
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodes) { halt = true; return; }
    if (togo === 0) {
      if (lower1(flip, twist, slice) === 0 && (depth === 0 || !IN_P2[path[depth - 1]])) enterPhase2(depth);
      return;
    }
    if (lower1(flip, twist, slice) > togo) return;
    const allowed = NEXT1[last];
    for (let k = 0; k < allowed.length; k++) {
      const m = allowed[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1, TABLE.flip[flip * 18 + m], TABLE.twist[twist * 18 + m],
             (TABLE.frtobr[slice * 24 * 18 + m] / 24) | 0, (m / 3) | 0);
      if (halt) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !halt; d1++) phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: Math.min(spent, nodes) };
}
