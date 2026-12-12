#!/usr/bin/env node
// Central Bank Simulator: calibration check. Not part of the website itself.
//
// Usage (from the website folder):   node tools/calibrate.js [terms]
//
// Plays every scenario and model many times with four fixed strategies and prints
// the median points and the share of terms that end in dismissal. It also prints
// the SCALE values that would put the autopilot's median at 72 points.
// Run it after changing anything in assets/sim-model.js. Differences of a few
// tenths from the current SCALE are just noise; only update SCALE when the
// autopilot's median drifts more than about two points away from 72.
'use strict';
const path = require('path');
require(path.join(__dirname, '..', 'assets', 'sim-model.js'));
const S = globalThis.CBSim;

const TERMS = Math.max(50, parseInt(process.argv[2], 10) || 400);
const GOAL = 72; // median points for the autopilot

const strategies = {
  'Autopilot': g => S.advice(g).staff,
  'Always hawk': g => S.advice(g).hawk,
  'Always dove': g => S.advice(g).dove,
  'Never move': g => ({ i: g.i, qe: g.qe, ccyb: g.ccyb, fg: 0 })
};
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

const rows = [], scale = {};
for (const sc of Object.keys(S.SCENARIOS)) {
  scale[sc] = {};
  for (const m of Object.keys(S.MODELS)) {
    const row = { Scenario: S.SCENARIOS[sc].name, Model: S.MODELS[m].name };
    for (const [name, pick] of Object.entries(strategies)) {
      const points = [], losses = [];
      let fired = 0;
      for (let k = 1; k <= TERMS; k++) {
        const g = S.newGame(k * 104729 + 11, m, sc); // same seeds as the table on simulator-models.html
        while (!g.over) S.step(g, pick(g));
        const r = S.score(g);
        points.push(r.points);
        if (g.fired) fired++; else losses.push(r.loss);
      }
      row[name] = `${median(points)} · ${Math.round(100 * fired / TERMS)}%`;
      if (name === 'Autopilot') scale[sc][m] = +((100 - GOAL) / median(losses)).toFixed(1);
    }
    rows.push(row);
  }
}

console.log(`\nMedian points · share of terms ending in dismissal (${TERMS} terms per cell)\n`);
console.table(rows);
console.log(`\nSCALE that puts the autopilot's median at ${GOAL} points (assets/sim-model.js):\n`);
console.log('  var SCALE = {\n' + Object.entries(scale).map(([sc, v]) =>
  `    ${sc}: { ${Object.entries(v).map(([m, x]) => `${m}: ${x}`).join(', ')} }`).join(',\n') + '\n  };\n');
