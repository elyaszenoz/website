// Central Bank Simulator: the economic models.
// Quarterly, annualised percentages. Pure functions so the model can be tested in Node.
// See simulator-models.html for the equations in plain language.
(function (root) {
  'use strict';
  var TARGET = 2.0;
  var QUARTERS = 24;

  function rng(seed) { // mulberry32
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function normal(r) { var u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function q4(x) { return Math.round(x * 4) / 4; }

  // ---------------------------------------------------------------- models
  var MODELS = {
    basic: {
      id: 'basic', level: 1, name: 'Closed economy', open: false, toolkit: false,
      blurb: 'One economy, one instrument. Learn how the policy rate moves demand, inflation and expectations.'
    },
    open: {
      id: 'open', level: 2, name: 'Open economy', open: true, toolkit: false,
      blurb: 'Adds an exchange rate. Your rate moves the currency, and the currency moves import prices and exports.'
    },
    full: {
      id: 'full', level: 3, name: 'Full toolkit', open: true, toolkit: true,
      blurb: 'Adds forward guidance, quantitative easing, a credit cycle that can end in a financial crisis, and a capital buffer for banks.'
    }
  };

  // ---------------------------------------------------------------- events
  // demand/supply: shocks to the output gap / inflation (pp), decaying each quarter.
  // rstar: permanent change in the neutral rate. credit: jump in the credit gap.
  // prem: currency risk premium (+ = stronger currency). rrF: foreign real rate.
  var EVENTS = [
    { id: 'energy', headline: 'Energy prices surge after a supply disruption', detail: 'Cost pressure pushes inflation up while output suffers.', supply: 1.8, demand: -0.4, decay: 0.65 },
    { id: 'housing', headline: 'Housing market overheats as credit expands', detail: 'Strong demand and fast credit growth.', demand: 1.2, credit: 2, decay: 0.75 },
    { id: 'bank', headline: 'Regional bank failure shakes confidence', detail: 'Lending tightens and the neutral rate falls.', demand: -1.6, credit: -2, rstar: -0.5, decay: 0.65 },
    { id: 'tech', headline: 'Productivity gains from new technology', detail: 'Supply capacity grows, easing price pressure.', supply: -0.6, rstar: 0.3, decay: 0.8 },
    { id: 'fiscal', headline: 'Government announces a large fiscal stimulus', detail: 'Public spending adds to demand for several quarters.', demand: 1.2, decay: 0.8 },
    { id: 'global', headline: 'Global slowdown hits exports', detail: 'Foreign demand weakens.', demand: -1.4, decay: 0.7 },
    { id: 'wages', headline: 'Wage negotiations deliver large settlements', detail: 'Higher labour costs feed into prices.', supply: 1.1, decay: 0.7 },
    { id: 'foreign', models: ['open', 'full'], headline: 'A major foreign central bank raises rates sharply', detail: 'Capital flows abroad and your currency weakens unless you follow.', rrF: 1.5, demand: -0.3, decay: 0.7 },
    { id: 'capital', models: ['open', 'full'], headline: 'Investors pull money out of the country', detail: 'The currency drops sharply, pushing up import prices.', prem: -5, decay: 0.7 },
    { id: 'exports', models: ['open', 'full'], headline: 'Commodity export boom lifts the currency', detail: 'Export income rises and the currency strengthens.', demand: 0.7, prem: 3, decay: 0.75 },
    { id: 'mmf', models: ['full'], headline: 'A large money market fund breaks the buck and funding markets freeze', detail: 'Funding markets seize up and lenders pull back.', demand: -1.2, credit: -1.5, decay: 0.6 }
  ];
  function eventById(id) { for (var k = 0; k < EVENTS.length; k++) if (EVENTS[k].id === id) return EVENTS[k]; return null; }

  // ---------------------------------------------------------------- scenarios
  var SCENARIOS = {
    random: {
      id: 'random', name: 'Random term', piMax: 7,
      blurb: 'You inherit inflation a little above target. Four surprises arrive at random.',
      init: { pi: 3.6, y: 0.8, i: 2.5, cred: 0.55, rstar: 1, cg: 1.5 }, scripted: {}, random: 4
    },
    stagflation: {
      id: 'stagflation', name: 'Stagflation', piMax: 11,
      blurb: 'Inflation is 8%, growth is weak and few people believe the target. Win back credibility without wrecking the economy.',
      init: { pi: 8, y: -0.5, i: 4.5, cred: 0.25, rstar: 1, cg: 0 },
      scripted: { 2: { id: 'energy2', headline: 'A second oil price shock hits', detail: 'Energy costs jump again just as inflation looked like peaking.', supply: 1.5, demand: -0.4, decay: 0.65 } },
      random: 2, pool: ['wages', 'fiscal', 'tech', 'housing', 'exports', 'capital', 'foreign']
    },
    trap: {
      id: 'trap', name: 'Liquidity trap', piMax: 7,
      blurb: 'Rates are almost at zero, the economy is in a slump and prices barely rise. Get inflation back to 2%.',
      init: { pi: 0.3, y: -3, i: 0.25, cred: 0.55, rstar: 0, cg: -3 },
      scripted: { 1: eventById('global') }, random: 2
    },
    boom: {
      id: 'boom', name: 'Credit boom', piMax: 7,
      blurb: 'Credit is surging, house prices are climbing and the economy runs hot. Cool it down without a crash.',
      init: { pi: 2.9, y: 2.0, i: 1.5, cred: 0.65, rstar: 1, cg: 5 },
      scripted: { 2: eventById('housing') }, random: 2
    }
  };

  // Points = 100 − scale × average loss. Scales are calibrated so that a simple
  // Taylor-rule autopilot scores about 72 in each scenario and model.
  var SCALE = {
    random: { basic: 20.1, open: 28.1, full: 28.2 },
    stagflation: { basic: 11.7, open: 13.5, full: 13.4 },
    trap: { basic: 17.6, open: 28.6, full: 36.6 },
    boom: { basic: 19.8, open: 24.7, full: 27.4 }
  };

  function schedule(r, sc, M) {
    var out = {}, used = {}, taken = {};
    Object.keys(sc.scripted).forEach(function (q) { out[q] = sc.scripted[q]; used[+q] = 1; taken[sc.scripted[q].id] = 1; });
    var pool = EVENTS.filter(function (e) { return (!e.models || e.models.indexOf(M.id) >= 0) && !taken[e.id] && (!sc.pool || sc.pool.indexOf(e.id) >= 0); });
    for (var k = 0; k < sc.random && pool.length; k++) {
      var e = pool.splice(Math.floor(r() * pool.length), 1)[0];
      var q, tries = 0;
      do { q = 3 + Math.floor(r() * 19); tries++; } while ((used[q] || used[q - 1] || used[q + 1]) && tries < 200);
      used[q] = 1; out[q] = e;
    }
    return out;
  }

  function newGame(seed, modelId, scenarioId) {
    var M = MODELS[modelId] || MODELS.basic, sc = SCENARIOS[scenarioId] || SCENARIOS.random;
    var r = rng(seed), I = sc.init;
    var s = {
      seed: seed, model: M, scenario: sc, r: r, events: schedule(r, sc, M),
      t: 0, over: false, fired: false, strikes: 0,
      pi: I.pi, y: I.y, i: I.i, cred: I.cred, rstar: I.rstar,
      e: 0, prem: 0, rrF: 1,                       // open economy
      cg: M.toolkit ? I.cg : 0, qe: 0, ccyb: 0, fg: 0, // full toolkit
      crisisNext: false, crisisBuffer: 0, lastCrisis: -99,
      dShock: 0, sShock: 0, decay: 0.7,
      history: []
    };
    s.rrPrev = s.i - expected(s, 0);
    return s;
  }

  // Expected inflation: the credible share is anchored at the target; the rest is
  // backward-looking, with a small pull towards the target.
  function expected(s, fg) { return s.cred * TARGET + (1 - s.cred) * (0.8 * s.pi + 0.2 * TARGET) - 0.25 * (fg || 0) * s.cred; }
  function crisisRisk(cg) { return 1 / (1 + Math.exp(5.5 - 0.55 * cg)); }

  function applyShock(s, ev) {
    s.dShock += ev.demand || 0;
    s.sShock += ev.supply || 0;
    s.rstar += ev.rstar || 0;
    if (ev.decay) s.decay = ev.decay;
    if (s.model.toolkit) s.cg += ev.credit || 0;
    if (s.model.open) { s.prem += ev.prem || 0; s.rrF += ev.rrF || 0; }
  }

  // Advance one quarter. pol = { i, qe, ccyb, fg }. det = true runs without
  // noise, events or crises (used for staff projections).
  function step(s, pol, det) {
    if (s.over) return null;
    var M = s.model;
    var i = clamp(q4(pol.i), 0, 15);
    var qe = M.toolkit ? clamp(Math.round(pol.qe || 0), 0, 40) : 0;
    var ccyb = M.toolkit ? clamp(Math.round((pol.ccyb || 0) * 2) / 2, 0, 2.5) : 0;
    var fg = M.toolkit ? clamp(pol.fg | 0, -1, 1) : 0;
    var prevI = s.i;

    var ev = det ? null : (s.events[s.t] || null);
    var crisis = !det && s.crisisNext;
    if (ev) applyShock(s, ev);
    if (crisis) {
      applyShock(s, { demand: -2.6 + 0.6 * s.crisisBuffer, rstar: -0.4, decay: 0.75 });
      s.cg = -4; s.crisisNext = false;
    }
    var ed = det ? 0 : normal(s.r), es = det ? 0 : normal(s.r), uc = det ? 1 : s.r();

    // forward guidance given last quarter: was it honoured?
    var broke = M.toolkit && ((s.fg > 0 && i < prevI) || (s.fg < 0 && i > prevI));

    var piE = expected(s, fg);
    var rr = i - piE;
    var longAdj = M.toolkit ? 0.35 * fg * s.cred - 0.05 * qe : 0;   // expected rate path + term premium
    var stance = 0.5 * (rr + s.rrPrev) + longAdj - s.rstar;        // policy works with a lag

    var e = s.e;
    if (M.open) e = clamp(0.55 * s.e + 1.1 * (rr + longAdj - s.rrF) + s.prem, -15, 15);

    var y = 0.8 * s.y - 0.35 * stance + s.dShock + 0.3 * ed - (M.open ? 0.05 * e : 0) - 0.1 * ccyb;
    var pi = piE + 0.35 * y + s.sShock + 0.2 * es - (M.open ? 0.05 * e : 0);
    var u = 4.8 - 0.5 * y;

    var risk = 0;
    if (M.toolkit) {
      s.cg = clamp(0.85 * s.cg + 0.3 * y - 0.2 * (rr + longAdj - s.rstar) + 0.03 * qe - 0.25 * ccyb, -10, 15);
      risk = crisisRisk(s.cg);
      if (!det && uc < risk && s.t - s.lastCrisis > 6 && s.t < QUARTERS - 1) {
        s.crisisNext = true; s.crisisBuffer = ccyb; s.lastCrisis = s.t;
      }
    }

    // credibility: earned slowly, lost faster
    // credit is given for progress too: inflation moving clearly towards target
    var miss = Math.abs(pi - TARGET), prevMiss = Math.abs(s.pi - TARGET);
    if (miss < 1) s.cred += 0.02;
    else if (prevMiss - miss > 0.3) s.cred += 0.015;
    else s.cred -= Math.min(0.06, 0.03 * (miss - 1));
    if (broke) s.cred -= 0.08;
    else if (M.toolkit && s.fg !== 0) s.cred += 0.01;
    if (M.toolkit && qe > 20 && pi > 3) s.cred -= 0.02;
    s.cred = clamp(s.cred, 0.1, 0.95);

    s.dShock *= s.decay; s.sShock *= s.decay;
    if (M.open) { s.prem *= 0.6; s.rrF = 1 + 0.9 * (s.rrF - 1); }
    s.rrPrev = rr; s.y = y; s.pi = pi; s.i = i; s.e = e; s.qe = qe; s.ccyb = ccyb; s.fg = fg;

    var lPi = (pi - TARGET) * (pi - TARGET), lY = 0.5 * y * y, lI = 0.25 * (i - prevI) * (i - prevI);
    var rec = {
      t: s.t, i: i, di: i - prevI, qe: qe, ccyb: ccyb, fg: fg, pi: pi, y: y, u: u, e: e, rr: rr, piE: piE,
      cg: s.cg, risk: risk, cred: s.cred, loss: lPi + lY + lI, lPi: lPi, lY: lY, lI: lI,
      event: ev, crisis: crisis, broke: broke
    };
    s.history.push(rec);
    s.t += 1;

    s.strikes = (pi > s.scenario.piMax || pi < -2.5 || y < -6) ? s.strikes + 1 : 0;
    if (s.strikes >= 2) { s.over = true; s.fired = true; }
    if (s.t >= QUARTERS) s.over = true;
    return rec;
  }

  // Staff projection: n quarters ahead at a fixed policy, no new shocks.
  function project(s, pol, n) {
    var c = {}, k;
    for (k in s) c[k] = s[k];
    c.history = []; c.over = false; c.strikes = 0;
    var out = [];
    for (var j = 0; j < n && c.t < QUARTERS; j++) {
      var rec = step(c, j === 0 ? pol : { i: pol.i, qe: pol.qe, ccyb: pol.ccyb, fg: 0 }, true);
      if (!rec) break;
      out.push(rec); c.over = false;
    }
    return out;
  }

  // ---------------------------------------------------------------- the board
  function rateWithin(s, x, cap) { cap = cap || 1; return clamp(q4(x), Math.max(0, s.i - cap), s.i + cap); }
  function taylorRaw(s) { return s.rstar + s.pi + 0.5 * (s.pi - TARGET) + 0.5 * s.y; }

  function advice(s) {
    var M = s.model, gap = s.pi - TARGET, base = s.rstar + s.pi;
    var raw = { staff: taylorRaw(s), hawk: base + 1.0 * gap + 0.2 * s.y + 0.25, dove: base + 0.25 * gap + 0.9 * s.y - 0.25 };
    var out = {};
    ['staff', 'hawk', 'dove'].forEach(function (who) {
      var p = { i: rateWithin(s, raw[who], who === 'dove' ? 0.5 : 1), qe: s.qe, ccyb: s.ccyb, fg: 0 };
      if (M.toolkit) {
        var push = raw[who] < 0;
        p.qe = push ? Math.min(40, s.qe + (who === 'hawk' ? 0 : 5)) : (raw[who] > 1.5 && s.qe > 0 ? Math.max(0, s.qe - 5) : s.qe);
        var target = clamp(Math.round(clamp(s.cg * 0.4, 0, 2.5) * 2) / 2, 0, 2.5);
        p.ccyb = clamp(target, s.ccyb - 0.5, s.ccyb + 0.5);
        if (s.crisisNext || (s.history.length && s.history[s.history.length - 1].crisis)) p.ccyb = 0;
        p.fg = push && who !== 'hawk' ? -1 : 0;
      }
      // honour last quarter's guidance
      if (s.fg < 0 && p.i > s.i) p.i = s.i;
      if (s.fg > 0 && p.i < s.i) p.i = s.i;
      p.raw = raw[who];
      out[who] = p;
    });
    return out;
  }

  function autopilot(seed, modelId, scenarioId) {
    var g = newGame(seed, modelId, scenarioId);
    while (!g.over) step(g, advice(g).staff);
    return g;
  }

  function score(s) {
    var h = s.history; if (!h.length) return null;
    function mean(f) { return h.reduce(function (a, r) { return a + r[f]; }, 0) / h.length; }
    var L = mean('loss');
    var scale = (SCALE[s.scenario.id] || {})[s.model.id] || 18;
    var pts = Math.max(0, Math.min(100, Math.round(100 - scale * L)));
    if (s.fired) pts = Math.min(pts, 25);
    var grade = pts >= 80 ? 'A' : pts >= 68 ? 'B' : pts >= 55 ? 'C' : pts >= 40 ? 'D' : 'F';
    return {
      loss: L, lPi: mean('lPi'), lY: mean('lY'), lI: mean('lI'), points: pts, grade: grade,
      avgPi: mean('pi'), inBand: h.filter(function (r) { return Math.abs(r.pi - TARGET) <= 1; }).length,
      quarters: h.length, crises: h.filter(function (r) { return r.crisis; }).length
    };
  }

  function quarterLabel(t) { return (2027 + Math.floor(t / 4)) + ' Q' + (t % 4 + 1); }

  root.CBSim = {
    TARGET: TARGET, QUARTERS: QUARTERS, MODELS: MODELS, SCENARIOS: SCENARIOS, SCALE: SCALE, EVENTS: EVENTS,
    newGame: newGame, step: step, project: project, advice: advice, autopilot: autopilot, score: score,
    expected: expected, crisisRisk: crisisRisk, taylorRaw: taylorRaw, quarterLabel: quarterLabel
  };
})(typeof window !== 'undefined' ? window : globalThis);
