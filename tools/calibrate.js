#!/usr/bin/env node
// Central Bank Simulator: calibration check. Not part of the website itself.
//
// Usage (from the website folder):   node tools/calibrate.js [terms]
//
// Plays every scenario, model and expectations type many times with five fixed
// strategies. Prints the median points and the share of terms that end in
// dismissal, and the SCALE values that put the Taylor autopilot's median at 72.
// Run it after changing anything in assets/sim-model.js. Differences of a few
// tenths from the current SCALE are just noise; only update SCALE when the
// autopilot's median drifts more than about two points away from 72.
'use strict';
const path = require('path');
require(path.join(__dirname, '..', 'assets', 'sim-model.js'));
const S = globalThis.CBSim;

const TERMS = Math.max(50, parseInt(process.argv[2], 10) || 400);
const GOAL = 72; // median points for the Taylor autopilot

const strategies = {
  'Taylor': S.STRATEGIES.taylor,
  'NGDP': S.STRATEGIES.ngdp,
  'Always hawk': g => S.advice(g).hawk,
  'Always dove': g => S.advice(g).dove,
  'Never move': S.STRATEGIES.hold
};
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
const cell = (points, fired) => `${median(points)} · ${Math.round(100 * fired / points.length)}%`;

const rows = [], pooled = {}, scale = {};
for (const sc of Object.keys(S.SCENARIOS)) {
  scale[sc] = {};
  for (const b of S.BELIEF_IDS) {
    scale[sc][b] = {};
    for (const m of Object.keys(S.MODELS)) {
      const row = { Expectations: S.BELIEFS[b].name, Scenario: S.SCENARIOS[sc].name, Model: S.MODELS[m].name };
      for (const [name, pick] of Object.entries(strategies)) {
        const points = [], losses = [];
        let fired = 0;
        for (let k = 1; k <= TERMS; k++) {
          const g = S.newGame(k * 104729 + 11, m, sc, b); // same seeds as the tables on simulator-models.html
          while (!g.over) S.step(g, pick(g));
          const r = S.score(g);
          points.push(r.points);
          if (g.fired) fired++; else losses.push(r.loss);
        }
        row[name] = cell(points, fired);
        const pool = (pooled[b] = pooled[b] || {})[name] = pooled[b][name] || { points: [], fired: 0 };
        pool.points.push(...points); pool.fired += fired;
        if (name === 'Taylor') scale[sc][b][m] = +((100 - GOAL) / median(losses)).toFixed(1);
      }
      rows.push(row);
    }
  }
}

console.log(`\nMedian points · share of terms ending in dismissal (${TERMS} terms per cell)\n`);
console.table(rows.sort((a, b) => S.BELIEF_IDS.findIndex(k => S.BELIEFS[k].name === a.Expectations) - S.BELIEF_IDS.findIndex(k => S.BELIEFS[k].name === b.Expectations)));
console.log('\nAll scenarios and models pooled, by how people form expectations\n');
console.table(Object.fromEntries(Object.entries(pooled).map(([b, v]) =>
  [S.BELIEFS[b].name, Object.fromEntries(Object.entries(v).map(([n, p]) => [n, cell(p.points, p.fired)]))])));
console.log(`\nSCALE that puts the Taylor autopilot's median at ${GOAL} points (assets/sim-model.js):\n`);
console.log('  var SCALE = {\n' + Object.entries(scale).map(([sc, v]) => `    ${sc}: {\n` + Object.entries(v).map(([b, w]) =>
  `      ${b}: { ${Object.entries(w).map(([m, x]) => `${m}: ${x}`).join(', ')} }`).join(',\n') + '\n    }').join(',\n') + '\n  };\n');
