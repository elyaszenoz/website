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

  // ---------------------------------------------------------------- how people form expectations
  // Each one can be combined with each model above. All four are tracked in every
  // game from the same data, so the policy desk can compare what they would predict.
  var BELIEFS = {
    trust: {
      id: 'trust', name: 'Full trust', tag: 'Gentle start', meter: 'Trust',
      blurb: 'The textbook case. Almost everyone expects 2% whatever happens, so your moves work in nearly straight lines.'
    },
    cred: {
      id: 'cred', name: 'Credibility', tag: 'Standard', meter: 'Credibility',
      blurb: 'Trust is earned slowly and lost quickly. Miss the target for long and people start to extrapolate.'
    },
    crowd: {
      id: 'crowd', name: 'Rival forecasts', tag: 'Moody', meter: 'Believers',
      blurb: 'Some people trust the target, others follow the trend. Whoever forecast better lately wins over the crowd.'
    },
    memory: {
      id: 'memory', name: 'Long memory', tag: 'Slow, then sudden', meter: 'Anchoring',
      blurb: 'People hold a long-run view and rarely revise it. After a run of big misses they rethink fast, and the anchor slips.'
    }
  };
  var BELIEF_IDS = ['trust', 'cred', 'crowd', 'memory'];
  var MYSTERY = {
    id: 'mystery', name: 'Mystery', tag: 'Detective mode',
    blurb: 'One of the four, but you are not told which. Compare their forecasts with what happens and work it out.'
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
  // Things the government can do and the central bank cannot. The player can switch
  // them on to stir up the economy; the autopilots then face them in the same quarter.
  var GOV = [
    { id: 'tariffs', name: 'Raise tariffs', headline: 'The government raises tariffs on imports', detail: 'Import prices jump and trade suffers.', supply: 1.5, demand: -0.4, decay: 0.65 },
    { id: 'labour', name: 'Restrict migration', headline: 'New migration rules shrink the workforce', detail: 'Firms compete for fewer workers and costs keep rising.', supply: 0.8, demand: 0.2, rstar: -0.2, decay: 0.85 },
    { id: 'deficit', name: 'Spend on credit', headline: 'Parliament passes a large deficit-financed budget', detail: 'Extra demand for several quarters, and a higher neutral rate.', demand: 1.3, rstar: 0.5, decay: 0.8 }
  ];
  function govById(id) { for (var k = 0; k < GOV.length; k++) if (GOV[k].id === id) return GOV[k]; return null; }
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
    },
    crash: {
      id: 'crash', name: 'Great Recession', piMax: 7,
      blurb: 'Loosely based on 2007. House prices have peaked, banks are stretched and nobody knows how bad it will get.',
      init: { pi: 2.7, y: 1.0, i: 4.75, cred: 0.7, rstar: 1.5, cg: 4 },
      scripted: {
        1: { id: 'bust', headline: 'House prices fall and mortgage losses mount', detail: 'Builders stop hiring and banks grow cautious.', demand: -0.8, credit: -1, rstar: -0.3, decay: 0.7 },
        4: { id: 'lehman', headline: 'A large investment bank collapses', detail: 'Lending between banks stops almost overnight.', demand: -1.9, credit: -3, rstar: -0.8, decay: 0.65 }
      },
      random: 1, pool: ['energy', 'global', 'fiscal', 'capital', 'tech']
    },
    reopening: {
      id: 'reopening', name: 'Reopening', piMax: 10,
      blurb: 'Loosely based on 2021. The economy wakes up with rates near zero, full wallets and empty shelves. Is this inflation passing or not?',
      init: { pi: 1.4, y: -1.5, i: 0.25, cred: 0.75, rstar: 0.5, cg: 1 },
      scripted: {
        1: { id: 'cheques', headline: 'Households spend the savings they built up', detail: 'Demand comes back faster than firms can hire.', demand: 1.3, decay: 0.8 },
        3: { id: 'chains', headline: 'Supply chains jam and shelves stay empty', detail: 'Shipping costs multiply. Many call the price rises temporary.', supply: 1.1, decay: 0.7 },
        6: { id: 'gas', headline: 'War abroad sends gas and food prices up', detail: 'Energy bills jump across the country.', supply: 1.2, demand: -0.4, decay: 0.65 }
      },
      random: 1, pool: ['wages', 'bank', 'global', 'tech', 'foreign', 'capital']
    }
  };

  // Points = 100 − scale × average loss. Scales are calibrated so that a simple
  // Taylor-rule autopilot scores about 72 in every combination (tools/calibrate.js).
  var SCALE = {
    random: {
      trust: { basic: 22.6, open: 33.8, full: 32.1 },
      cred: { basic: 20.1, open: 28.1, full: 28.2 },
      crowd: { basic: 19.5, open: 29.8, full: 28.4 },
      memory: { basic: 15.6, open: 22.5, full: 22.1 }
    },
    stagflation: {
      trust: { basic: 30.6, open: 34.5, full: 34.1 },
      cred: { basic: 11.7, open: 13.5, full: 13.4 },
      crowd: { basic: 9.4, open: 9.4, full: 9.3 },
      memory: { basic: 3.9, open: 4.4, full: 4.3 }
    },
    trap: {
      trust: { basic: 25, open: 36, full: 42.6 },
      cred: { basic: 17.6, open: 28.6, full: 36.6 },
      crowd: { basic: 16.7, open: 29.9, full: 37.6 },
      memory: { basic: 12.4, open: 22.7, full: 34.5 }
    },
    boom: {
      trust: { basic: 21.8, open: 27.9, full: 30.3 },
      cred: { basic: 19.8, open: 24.7, full: 27.4 },
      crowd: { basic: 18.1, open: 23.7, full: 26.2 },
      memory: { basic: 14.6, open: 18.6, full: 21.4 }
    },
    crash: {
      trust: { basic: 16.5, open: 19.7, full: 21.2 },
      cred: { basic: 15, open: 18.6, full: 19.9 },
      crowd: { basic: 12.7, open: 17.6, full: 19.2 },
      memory: { basic: 13.7, open: 17.2, full: 19.1 }
    },
    reopening: {
      trust: { basic: 18, open: 19.2, full: 20.2 },
      cred: { basic: 16, open: 16.8, full: 18 },
      crowd: { basic: 9.8, open: 10.9, full: 12.2 },
      memory: { basic: 13.1, open: 14.2, full: 15.4 }
    }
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

  // What a public with a starting credibility c believes on day one, in each model.
  function newBeliefs(c, pi) {
    return {
      trust: { cred: 0.9 },
      cred: { cred: c },
      crowd: { cred: c, ea: 0, ex: 0 },
      memory: { cred: c, lr: 2 + 0.7 * (1 - c) * (pi - 2), gain: 0.03 + 0.17 * (1 - c), miss: 1.2 * (1 - c) }
    };
  }
  function mysteryPick(seed) { return BELIEF_IDS[Math.floor(rng((seed ^ 0x5bd1e995) >>> 0)() * 4)]; }

  function newGame(seed, modelId, scenarioId, beliefId) {
    var M = MODELS[modelId] || MODELS.basic, sc = SCENARIOS[scenarioId] || SCENARIOS.random;
    var r = rng(seed), I = sc.init;
    var mystery = beliefId === 'mystery';
    var B = BELIEFS[mystery ? mysteryPick(seed) : beliefId] || BELIEFS.cred;
    var bel = newBeliefs(I.cred, I.pi);
    var s = {
      seed: seed, model: M, scenario: sc, belief: B, mystery: mystery, bel: bel, gov: {}, r: r, events: schedule(r, sc, M),
      t: 0, over: false, fired: false, strikes: 0,
      pi: I.pi, piLag: I.pi, y: I.y, i: I.i, cred: bel[B.id].cred, rstar: I.rstar,
      P: 100, N: 100,                              // price level and nominal GDP index
      e: 0, prem: 0, rrF: 1,                       // open economy
      cg: M.toolkit ? I.cg : 0, qe: 0, ccyb: 0, fg: 0, // full toolkit
      crisisNext: false, crisisBuffer: 0, lastCrisis: -99,
      dShock: 0, sShock: 0, decay: 0.7,
      history: []
    };
    s.rrPrev = s.i - expected(s, 0);
    return s;
  }

  function trendForecast(s) { return 0.85 * s.pi + 0.15 * TARGET + 0.1 * (s.pi - s.piLag); }
  // Expected inflation. fg is this quarter's guidance: signalling hikes lowers it.
  function expected(s, fg) {
    var c = s.cred, b = s.bel[s.belief.id], base;
    if (s.belief.id === 'crowd') base = c * TARGET + (1 - c) * trendForecast(s);   // believers and trend followers
    else if (s.belief.id === 'memory') base = 0.75 * b.lr + 0.25 * s.pi;                          // long-run view plus the news
    else base = c * TARGET + (1 - c) * (0.8 * s.pi + 0.2 * TARGET);                               // trusting share anchored at the target
    return base - 0.25 * (fg || 0) * c;
  }
  // The same economy seen through another expectations model.
  function through(s, beliefId) {
    var c = {}, k;
    for (k in s) c[k] = s[k];
    c.belief = BELIEFS[beliefId]; c.cred = s.bel[beliefId].cred;
    return c;
  }
  // Update every model's public after inflation pi. Returns new objects, so that
  // projections can run on a shallow copy of the game.
  function learn(s, pi, broke, kept, printing) {
    var old = s.bel, adj = (broke ? -0.08 : kept ? 0.01 : 0) - (printing ? 0.02 : 0), n = {}, c, w;
    var miss = Math.abs(pi - TARGET), prevMiss = Math.abs(s.pi - TARGET);
    n.trust = { cred: clamp(old.trust.cred + 0.02 + adj, 0.5, 0.9) };
    // credibility: earned slowly, lost faster; credit is given for clear progress too
    c = old.cred.cred;
    if (miss < 1) c += 0.02; else if (prevMiss - miss > 0.3) c += 0.015; else c -= Math.min(0.06, 0.03 * (miss - 1));
    n.cred = { cred: clamp(c + adj, 0.1, 0.95) };
    // rival forecasts: the rule with smaller recent squared errors gains followers
    var trend = trendForecast(s);
    var ea = 0.7 * old.crowd.ea + (pi - TARGET) * (pi - TARGET), ex = 0.7 * old.crowd.ex + (pi - trend) * (pi - trend);
    w = 1 / (1 + Math.exp(clamp(0.5 * (ea - ex) - 1.6, -20, 20)));
    n.crowd = { cred: clamp(0.65 * old.crowd.cred + 0.35 * w + adj, 0.2, 0.95), ea: ea, ex: ex };
    // long memory: small misses harden the view, a run of large ones reopens it
    var m = old.memory, err = Math.abs(pi - (0.75 * m.lr + 0.25 * s.pi));
    var run = 0.7 * m.miss + 0.3 * err, gain = run > 1.2 ? 0.2 : Math.max(0.03, 0.8 * m.gain);
    if (broke) gain = Math.min(0.2, gain + 0.08);
    var lr = m.lr + gain * (pi - m.lr) + 0.04 * (TARGET - m.lr);
    n.memory = { lr: lr, miss: run, gain: gain, cred: clamp(0.95 - 0.2 * Math.abs(lr - TARGET) - 1.5 * (gain - 0.03), 0.1, 0.95) };
    return n;
  }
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
    var gov = det ? [] : (s.gov[s.t] || []).map(govById);
    if (ev) applyShock(s, ev);
    gov.forEach(function (g) { applyShock(s, g); });
    if (crisis) {
      applyShock(s, { demand: -2.6 + 0.6 * s.crisisBuffer, rstar: -0.4, decay: 0.75 });
      s.cg = -4; s.crisisNext = false;
    }
    var ed = det ? 0 : normal(s.r), es = det ? 0 : normal(s.r), uc = det ? 1 : s.r();

    // forward guidance given last quarter: was it honoured?
    var broke = M.toolkit && ((s.fg > 0 && i < prevI) || (s.fg < 0 && i > prevI));

    var piE = expected(s, fg), views = null;
    if (!det) { views = {}; BELIEF_IDS.forEach(function (id) { views[id] = expected(through(s, id), fg); }); }
    var rr = i - piE;
    var longAdj = M.toolkit ? 0.35 * fg * s.cred - 0.05 * qe : 0;   // expected rate path + term premium
    var stance = 0.5 * (rr + s.rrPrev) + longAdj - s.rstar;        // policy works with a lag

    var e = s.e;
    if (M.open) e = clamp(0.55 * s.e + 1.1 * (rr + longAdj - s.rrF) + s.prem, -15, 15);

    var y = 0.8 * s.y - 0.35 * stance + s.dShock + 0.3 * ed - (M.open ? 0.05 * e : 0) - 0.1 * ccyb;
    var pi = piE + 0.35 * y + s.sShock + 0.2 * es - (M.open ? 0.05 * e : 0);
    var u = 4.8 - 0.5 * y;
    // how far off each expectations model was about inflation, given what else happened
    var misses = null;
    if (views) { misses = {}; BELIEF_IDS.forEach(function (id) { misses[id] = Math.abs(piE + 0.2 * es - views[id]); }); }

    var risk = 0;
    if (M.toolkit) {
      s.cg = clamp(0.85 * s.cg + 0.3 * y - 0.2 * (rr + longAdj - s.rstar) + 0.03 * qe - 0.25 * ccyb, -10, 15);
      risk = crisisRisk(s.cg);
      if (!det && uc < risk && s.t - s.lastCrisis > 6 && s.t < QUARTERS - 1) {
        s.crisisNext = true; s.crisisBuffer = ccyb; s.lastCrisis = s.t;
      }
    }

    s.bel = learn(s, pi, broke, M.toolkit && s.fg !== 0, M.toolkit && qe > 20 && pi > 3);
    s.cred = s.bel[s.belief.id].cred;

    s.P *= 1 + pi / 400;
    s.N = s.P * (1 + y / 100) / (1 + s.scenario.init.y / 100) * Math.pow(1.005, s.t + 1);
    s.dShock *= s.decay; s.sShock *= s.decay;
    if (M.open) { s.prem *= 0.6; s.rrF = 1 + 0.9 * (s.rrF - 1); }
    s.rrPrev = rr; s.y = y; s.piLag = s.pi; s.pi = pi; s.i = i; s.e = e; s.qe = qe; s.ccyb = ccyb; s.fg = fg;

    var lPi = (pi - TARGET) * (pi - TARGET), lY = 0.5 * y * y, lI = 0.25 * (i - prevI) * (i - prevI);
    var rec = {
      t: s.t, i: i, di: i - prevI, qe: qe, ccyb: ccyb, fg: fg, pi: pi, y: y, u: u, e: e, rr: rr, piE: piE,
      cg: s.cg, risk: risk, cred: s.cred, loss: lPi + lY + lI, lPi: lPi, lY: lY, lI: lI,
      P: s.P, N: s.N, misses: misses,
      event: ev, gov: gov, crisis: crisis, broke: broke
    };
    s.history.push(rec);
    s.t += 1;

    s.strikes = (pi > s.scenario.piMax || pi < -2.5 || y < -6) ? s.strikes + 1 : 0;
    if (s.strikes >= 2) { s.over = true; s.fired = true; }
    if (s.t >= QUARTERS) s.over = true;
    return rec;
  }

  // Staff projection: n quarters ahead at a fixed policy, no new shocks, seen
  // through one expectations model (the true one if none is given).
  function project(s, pol, n, beliefId) {
    var c = through(s, beliefId || s.belief.id);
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

  // Nominal GDP level targeting: aim for a path that grows 4% a year and make up
  // part of past misses. Other instruments follow the chief economist.
  function ngdpGap(s) { return 100 * Math.log(s.N / (100 * Math.pow(1.01, s.t))); }
  function ngdpRule(s) {
    var p = advice(s).staff, raw = s.rstar + s.pi + 0.5 * clamp(ngdpGap(s), -4, 4) + 0.25 * (s.pi - TARGET);
    p.i = rateWithin(s, raw); p.raw = raw;
    if (s.fg < 0 && p.i > s.i) p.i = s.i;
    if (s.fg > 0 && p.i < s.i) p.i = s.i;
    return p;
  }
  var STRATEGIES = {
    taylor: function (s) { return advice(s).staff; },
    ngdp: ngdpRule,
    hold: function (s) { return { i: s.i, qe: s.qe, ccyb: s.ccyb, fg: 0 }; }
  };
  // Replay a game's economy, with the same shocks and government measures, under a fixed rule.
  function replay(g, strategy, quarters) {
    var c = newGame(g.seed, g.model.id, g.scenario.id, g.mystery ? 'mystery' : g.belief.id);
    c.gov = g.gov;
    while (!c.over && c.t < (quarters == null ? QUARTERS : quarters)) step(c, STRATEGIES[strategy](c));
    return c;
  }

  // Game codes such as STA-2C-1Z9K3F: scenario, model level and expectations, seed.
  var CODE_SC = { random: 'RND', stagflation: 'STA', trap: 'ZLB', boom: 'BOO', crash: 'GFC', reopening: 'REO' };
  var CODE_B = { trust: 'T', cred: 'C', crowd: 'R', memory: 'L', mystery: 'M' };
  function keyOf(o, v) { for (var k in o) if (o[k] === v) return k; return null; }
  function encode(g) { return CODE_SC[g.scenario.id] + '-' + g.model.level + CODE_B[g.mystery ? 'mystery' : g.belief.id] + '-' + g.seed.toString(36).toUpperCase(); }
  function decode(code) {
    var m = /^([A-Z]{3})-([123])([TCRLM])-([0-9A-Z]{1,6})$/.exec(String(code || '').trim().toUpperCase());
    var sc = m && keyOf(CODE_SC, m[1]);
    if (!sc) return null;
    return { scenario: sc, model: ['basic', 'open', 'full'][+m[2] - 1], belief: keyOf(CODE_B, m[3]), seed: parseInt(m[4], 36) };
  }

  function score(s) {
    var h = s.history; if (!h.length) return null;
    function mean(f) { return h.reduce(function (a, r) { return a + r[f]; }, 0) / h.length; }
    var L = mean('loss');
    var scale = ((SCALE[s.scenario.id] || {})[s.belief.id] || {})[s.model.id] || 18;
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
    BELIEFS: BELIEFS, BELIEF_IDS: BELIEF_IDS, MYSTERY: MYSTERY, GOV: GOV, STRATEGIES: STRATEGIES,
    newGame: newGame, step: step, project: project, through: through, advice: advice, replay: replay, score: score,
    encode: encode, decode: decode, ngdpGap: ngdpGap,
    expected: expected, crisisRisk: crisisRisk, taylorRaw: taylorRaw, quarterLabel: quarterLabel
  };
})(typeof window !== 'undefined' ? window : globalThis);
