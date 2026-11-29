// Deterministic entry for make.fun's Rubik's Cube solver bounty.
// One view of each cube, Kociemba two-phase. The baseline stops at its first (long) solution;
// this entry spends a fixed node budget looking for a shorter one, then falls back to a
// deterministic first-solution search for any cube the bounded search could not answer.
// Nothing here reads the clock, the environment for variation, or an unseeded random source.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { solve, buildTables } from './twophase.mjs';

const SHORTEN_NODES = 5_000_000; // per cube: bounded shortening pass
const REFINE_NODES = 5_000_000;   // per cube: second pass under a shorter length cap
const FIRST_NODES = 2_000_000;    // per cube: deterministic fallback budget

const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

buildTables();

for (const id of readdirSync(inputDir).sort()) {
  const facelets = readFileSync(join(inputDir, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);

  let moves = solve(cube, { maxLength: 22, nodes: SHORTEN_NODES, first: false }).moves;
  if (moves === null) moves = solve(cube, { maxLength: 22, nodes: FIRST_NODES, first: true }).moves;
  if (moves === null) throw new Error(`${id}: no solution found within the deterministic budget`);

  // A second, still clock-free pass under a tighter cap can only improve the answer:
  // maxLength = length - 1 excludes anything that is not strictly shorter.
  const shorter = solve(cube, { maxLength: moves.length - 1, nodes: REFINE_NODES, first: false }).moves;
  if (shorter !== null && shorter.length < moves.length) moves = shorter;

  mkdirSync(join(outputDir, id), { recursive: true });
  writeFileSync(join(outputDir, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
