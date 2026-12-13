// Central Bank Simulator: page logic, charts and board. Depends on sim-model.js.
(function () {
  'use strict';
  var S = window.CBSim;
  var $ = function (id) { return document.getElementById(id); };
  var NS = 'http://www.w3.org/2000/svg';

  var setup = { model: 'basic', scenario: 'random' };
  var game = null, prop = null, start0 = null, autoGame = null, quitArmed = null;

  // ------------------------------------------------------------ formatting
  function num(x, d) { d = d == null ? 1 : d; var r = Math.abs(x).toFixed(d); return (x < 0 && +r !== 0 ? '−' : '') + r; }
  function sgn(x, d) { d = d == null ? 1 : d; var r = Math.abs(x).toFixed(d); return +r === 0 ? '±' + r : (x > 0 ? '+' : '−') + r; }
  function pct(x, d) { return num(x, d) + '%'; }
  function rate(x) { return x.toFixed(2) + '%'; }
  function bp(x) { var b = Math.round(x * 100); return b === 0 ? '±0 bp' : (b > 0 ? '+' : '−') + Math.abs(b) + ' bp'; }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function store(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null');
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { return null; }
    return v;
  }
  function bestKey() { return 'cbsim-best-' + setup.model + '-' + setup.scenario; }
  function text(el, v) { el.textContent = v; return el; }
  function make(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Scroll an element to the top of the view unless it is already near the top.
  function bringIntoView(el) {
    var top = el.getBoundingClientRect().top;
    if (top >= 0 && top < window.innerHeight * 0.35) return;
    el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }
  // Briefly highlight what changed after a decision.
  function flash(el) {
    if (calm || !el || el.hidden) return;
    el.classList.remove('is-new'); void el.offsetWidth; el.classList.add('is-new');
  }

  // ------------------------------------------------------------ setup screen
  function choice(group, value, title, body, tag) {
    var label = make('label', 'choice');
    var input = make('input'); input.type = 'radio'; input.name = group; input.value = value; input.id = group + '-' + value;
    var box = make('span', 'choice-body');
    var top = make('span', 'choice-top');
    top.appendChild(make('strong', null, title));
    if (tag) top.appendChild(make('span', 'choice-tag', tag));
    box.appendChild(top);
    box.appendChild(make('span', 'choice-text', body));
    label.appendChild(input); label.appendChild(box);
    input.checked = setup[group] === value;
    input.addEventListener('change', function () { setup[group] = value; store('cbsim-setup', setup); updateBest(); });
    return label;
  }
  function buildSetup() {
    var saved = store('cbsim-setup');
    if (saved && S.MODELS[saved.model] && S.SCENARIOS[saved.scenario]) setup = saved;
    var m = $('setup-models'), sc = $('setup-scenarios');
    Object.keys(S.MODELS).forEach(function (id) {
      var M = S.MODELS[id];
      m.appendChild(choice('model', id, M.name, M.blurb, 'Level ' + M.level));
    });
    var hints = { random: 'Good first game', stagflation: 'Hard', trap: 'Try it with the full toolkit', boom: 'Watch the credit gap' };
    Object.keys(S.SCENARIOS).forEach(function (id) {
      var X = S.SCENARIOS[id];
      sc.appendChild(choice('scenario', id, X.name, X.blurb, hints[id]));
    });
    updateBest();
  }
  function updateBest() {
    var b = store(bestKey());
    text($('setup-best'), b ? 'Your best with this setup: ' + b.points + ' points (' + b.grade + ').' : 'No score yet for this setup.');
  }

  // ------------------------------------------------------------ game start
  function startGame(seed) {
    var sd = seed == null ? Math.floor(Math.random() * 1e9) : seed;
    game = S.newGame(sd, setup.model, setup.scenario);
    start0 = { pi: game.pi, y: game.y, i: game.i, e: 100, cg: game.cg, u: 4.8 - 0.5 * game.y };
    autoGame = null;
    prop = { i: game.i, qe: 0, ccyb: 0, fg: 0 };
    $('setup').hidden = true;
    $('game').hidden = false;
    $('end').hidden = true;
    $('play').hidden = false;
    $('result').hidden = true;
    $('log-body').innerHTML = '';
    $('tk').hidden = !game.model.toolkit;
    $('tk-note').hidden = !game.model.toolkit;
    Array.prototype.forEach.call(document.querySelectorAll('.log-tk'), function (th) { th.hidden = !game.model.toolkit; });
    text($('game-label'), game.model.name + ' · ' + game.scenario.name);
    resetQuit();
    buildKpis();
    buildCharts();
    render();
    bringIntoView($('game'));
  }

  function showSetup() {
    $('game').hidden = true;
    $('setup').hidden = false;
    updateBest();
    bringIntoView($('sim'));
  }
  function resetQuit() { quitArmed = null; text($('quit'), 'Change setup'); }

  // ------------------------------------------------------------ indicators
  var KPI = {
    pi: {
      label: 'Inflation', value: function (s) { return pct(s.pi); },
      note: function (s) { var d = s.pi - 2; return Math.abs(d) <= 1 ? 'Inside 1–3% band' : d > 0 ? 'Above target' : 'Below target'; },
      state: function (s) { var d = Math.abs(s.pi - 2); return d <= 1 ? 'ok' : d <= 2.5 ? 'warn' : 'bad'; }
    },
    pie: {
      label: 'Expected inflation', value: function (s) { return pct(S.expected(s, 0)); },
      note: function () { return 'What people expect next'; }
    },
    y: {
      label: 'Output gap', value: function (s) { return sgn(s.y) + '%'; },
      note: function (s) {
        if (s.model.toolkit) return 'Unemployment ' + pct(4.8 - 0.5 * s.y);
        return Math.abs(s.y) < 0.75 ? 'Near potential' : s.y > 0 ? 'Overheating' : 'Spare capacity';
      },
      state: function (s) { var a = Math.abs(s.y); return a < 1.25 ? 'ok' : a < 2.5 ? 'warn' : 'bad'; }
    },
    u: {
      label: 'Unemployment', value: function (s) { return pct(4.8 - 0.5 * s.y); },
      note: function () { return 'Natural rate 4.8%'; }
    },
    i: {
      label: 'Policy rate', value: function (s) { return rate(s.i); },
      note: function (s) {
        if (s.model.toolkit) return 'Real rate ' + pct(s.i - S.expected(s, 0));
        var h = s.history; if (!h.length) return 'Inherited';
        var d = h[h.length - 1].di; return Math.abs(d) < 1e-9 ? 'Held last quarter' : 'Last move ' + bp(d);
      }
    },
    rr: {
      label: 'Real rate', value: function (s) { return pct(s.i - S.expected(s, 0)); },
      note: function (s) {
        var d = s.i - S.expected(s, 0) - s.rstar;
        return (d > 0.5 ? 'Restrictive' : d < -0.5 ? 'Stimulative' : 'Roughly neutral') + ' · r* ≈ ' + pct(s.rstar);
      }
    },
    e: {
      label: 'Exchange rate', value: function (s) { return (100 + s.e).toFixed(1); },
      note: function (s) { return s.e > 1 ? 'Stronger currency' : s.e < -1 ? 'Weaker currency' : 'Near baseline 100'; },
      state: function (s) { return Math.abs(s.e) > 8 ? 'warn' : 'ok'; }
    },
    cg: {
      label: 'Credit gap', value: function (s) { return sgn(s.cg) + ' pp'; },
      note: function (s) { return s.cg > 4 ? 'Credit boom' : s.cg < -2 ? 'Credit crunch' : 'Normal credit growth'; },
      state: function (s) { return s.cg > 6 ? 'bad' : s.cg > 4 ? 'warn' : 'ok'; }
    },
    risk: {
      label: 'Crisis risk', value: function (s) { return pct(100 * S.crisisRisk(s.cg)); },
      note: function () { return 'Chance of a crisis next quarter'; },
      state: function (s) { var r = S.crisisRisk(s.cg); return r > 0.06 ? 'bad' : r > 0.025 ? 'warn' : 'ok'; }
    }
  };
  function kpiKeys(M) {
    if (M.toolkit) return ['pi', 'y', 'i', 'e', 'cg', 'risk'];
    if (M.open) return ['pi', 'y', 'u', 'i', 'rr', 'e'];
    return ['pi', 'pie', 'y', 'u', 'i', 'rr'];
  }
  function buildKpis() {
    var wrap = $('kpis'); wrap.innerHTML = '';
    kpiKeys(game.model).forEach(function (k) {
      var tile = make('div', 'kpi'); tile.id = 'kpi-' + k;
      tile.appendChild(make('span', 'kpi-label', KPI[k].label));
      var v = make('span', 'kpi-value'); v.id = 'kpi-' + k + '-v'; tile.appendChild(v);
      var n = make('span', 'kpi-note'); n.id = 'kpi-' + k + '-n'; tile.appendChild(n);
      wrap.appendChild(tile);
    });
  }
  function renderKpis() {
    kpiKeys(game.model).forEach(function (k) {
      var d = KPI[k];
      text($('kpi-' + k + '-v'), d.value(game));
      text($('kpi-' + k + '-n'), d.note(game));
      if (d.state) $('kpi-' + k).setAttribute('data-state', d.state(game)); else $('kpi-' + k).removeAttribute('data-state');
    });
  }

  // ------------------------------------------------------------ charts
  function chartDefs(M) {
    var list = [
      { key: 'pi', title: 'Inflation', unit: '%, target 2%, band 1–3%', cls: 'l-pi', min: 0, max: 5, band: [1, 3], ref: 2, get: function (r) { return r.pi; } },
      { key: 'y', title: 'Output gap', unit: '% of potential', cls: 'l-y', min: -3, max: 3, get: function (r) { return r.y; } },
      { key: 'i', title: 'Policy rate', unit: '%', cls: 'l-i', min: 0, max: 6, stepped: true, get: function (r) { return r.i; } }
    ];
    if (M.open) list.push({ key: 'e', title: 'Exchange rate', unit: 'index, baseline 100', cls: 'l-e', min: 96, max: 104, ref: 100, get: function (r) { return 100 + r.e; } });
    if (M.toolkit) list.push({ key: 'cg', title: 'Credit gap', unit: 'pp, shaded above 4 = danger zone', cls: 'l-cg', min: -4, max: 6, danger: 4, get: function (r) { return r.cg; } });
    return list;
  }
  function buildCharts() {
    var wrap = $('charts'); wrap.innerHTML = '';
    chartDefs(game.model).forEach(function (c) {
      var fig = make('figure', 'chart');
      var cap = make('figcaption');
      cap.appendChild(make('span', 'key ' + c.cls));
      cap.appendChild(make('strong', null, c.title));
      cap.appendChild(make('span', 'muted', ' · ' + c.unit));
      fig.appendChild(cap);
      var svg = document.createElementNS(NS, 'svg'); svg.id = 'chart-' + c.key;
      svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', c.title + ' by quarter');
      fig.appendChild(svg);
      wrap.appendChild(fig);
    });
  }
  function el(tag, attrs, txt) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (txt != null) e.textContent = txt;
    return e;
  }
  function drawChart(c, proj) {
    var svg = $('chart-' + c.key); if (!svg) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var W = Math.max(260, Math.round(svg.parentNode.clientWidth || 600));
    var H = W < 480 ? 118 : 132, L = 30, R = 8, T = 8, B = 20, N = S.QUARTERS;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    var hist = [start0[c.key]].concat(game.history.map(c.get));
    var pv = proj.map(c.get);
    var lo = c.min, hi = c.max;
    hist.concat(pv).forEach(function (v) { if (v < lo) lo = Math.floor(v - 0.5); if (v > hi) hi = Math.ceil(v + 0.5); });
    var x = function (p) { return L + (W - L - R) * p / N; };
    var y = function (v) { return T + (H - T - B) * (hi - v) / (hi - lo); };
    if (c.band) svg.appendChild(el('rect', { x: L, y: y(c.band[1]), width: W - L - R, height: y(c.band[0]) - y(c.band[1]), class: 'c-band' }));
    if (c.danger != null && c.danger < hi) svg.appendChild(el('rect', { x: L, y: y(hi), width: W - L - R, height: y(c.danger) - y(hi), class: 'c-danger' }));
    var span = hi - lo, stepV = span > 16 ? 4 : span >= 8 ? 2 : 1;
    for (var v = Math.ceil(lo / stepV) * stepV; v <= hi; v += stepV) {
      svg.appendChild(el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: v === 0 ? 'c-zero' : 'c-grid' }));
      svg.appendChild(el('text', { x: L - 6, y: y(v) + 3.5, 'text-anchor': 'end', class: 'c-tick' }, num(v, 0)));
    }
    if (c.ref != null) svg.appendChild(el('line', { x1: L, x2: W - R, y1: y(c.ref), y2: y(c.ref), class: 'c-ref' }));
    for (var yr = 0; yr < N / 4; yr++) {
      svg.appendChild(el('line', { x1: x(yr * 4), x2: x(yr * 4), y1: H - B, y2: H - B + 4, class: 'c-axis' }));
      svg.appendChild(el('text', { x: x(yr * 4 + 2), y: H - 5, 'text-anchor': 'middle', class: 'c-tick' }, W < 480 ? "'" + (27 + yr) : String(2027 + yr)));
    }
    game.history.forEach(function (r) {
      if (r.event || r.crisis) svg.appendChild(el('line', { x1: x(r.t + 0.5), x2: x(r.t + 0.5), y1: T, y2: H - B, class: r.crisis ? 'c-crisis' : 'c-event' }));
    });
    function path(vals, p0, stepped) {
      return vals.map(function (v, k) {
        var p = p0 + k, px = x(p).toFixed(1), py = y(v).toFixed(1);
        if (!stepped || k === 0) return (k ? 'L' : 'M') + px + ' ' + py;
        return 'L' + x(p - 1).toFixed(1) + ' ' + py + ' L' + px + ' ' + py;
      }).join(' ');
    }
    var lastP = hist.length - 1;
    if (pv.length) svg.appendChild(el('path', { d: path([hist[lastP]].concat(pv), lastP, c.stepped), class: 'c-proj ' + c.cls }));
    svg.appendChild(el('path', { d: path(hist, 0, c.stepped), class: 'c-line ' + c.cls }));
    svg.appendChild(el('circle', { cx: x(lastP), cy: y(hist[lastP]), r: 3.5, class: 'c-dot ' + c.cls }));
  }
  function drawCharts() {
    var proj = game.over ? [] : S.project(game, prop, 8);
    chartDefs(game.model).forEach(function (c) { drawChart(c, proj); });
    if (!proj.length) { text($('proj-note'), ''); return; }
    var p1 = proj[0], p4 = proj[Math.min(3, proj.length - 1)];
    text($('proj-note'), 'Staff projection at your proposed setting: inflation ' + pct(p1.pi) + ' next quarter and ' + pct(p4.pi) +
      ' in a year, output gap ' + sgn(p4.y) + '% in a year. It assumes no new shocks.');
  }

  // ------------------------------------------------------------ news & result
  function renderNews() {
    var s = game, ev = s.over ? null : s.events[s.t], tag, head, detail, kind = '';
    if (s.crisisNext && !s.over) {
      tag = 'Financial crisis'; kind = 'crisis';
      head = 'A financial crisis breaks out as overextended lenders fail';
      detail = 'Credit collapses and demand falls sharply this quarter.' + (s.crisisBuffer > 0 ? ' Your capital buffer of ' + s.crisisBuffer.toFixed(1) + '% absorbs part of the losses. Releasing it now helps banks keep lending.' : ' Banks had no extra capital buffer to absorb the losses.');
      if (ev) detail += ' Also this quarter: ' + ev.headline.toLowerCase() + '.';
    } else if (ev) {
      tag = 'Breaking'; kind = 'event'; head = ev.headline; detail = ev.detail + ' It hits the economy this quarter.';
    } else if (s.t === 0) {
      tag = 'Your first briefing'; head = s.scenario.name; detail = s.scenario.blurb;
    } else if (s.over) {
      tag = 'Term over'; head = s.fired ? 'Parliament has asked for your resignation' : 'Your six-year term is complete'; detail = 'Your report is below.';
    } else {
      tag = 'Markets'; head = commentary(s); detail = 'Expected inflation: ' + pct(S.expected(s, 0)) + '. Neutral real rate (r*): about ' + pct(s.rstar) + '.';
    }
    $('news').setAttribute('data-kind', kind);
    text($('news-tag'), tag); text($('news-head'), head); text($('news-detail'), detail);
  }
  function commentary(s) {
    if (s.pi > 5) return 'Inflation is running hot and patience is wearing thin';
    if (s.pi < 0) return 'Prices are falling. Deflation fears are spreading';
    if (s.pi < 1) return 'Inflation is stuck well below target';
    if (s.y < -2) return 'The economy is in recession';
    if (s.y > 2) return 'The economy is overheating';
    if (s.model.toolkit && s.cg > 4) return 'Credit is growing fast. Analysts warn of a bubble';
    if (Math.abs(s.pi - 2) < 0.5 && Math.abs(s.y) < 1) return 'A quiet quarter. The economy is close to balance';
    return s.pi > 2 ? 'Inflation is still above target' : 'Inflation is still below target';
  }
  function renderResult(rec) {
    if (!rec) { $('result').hidden = true; return; }
    $('result').hidden = false;
    var move = Math.abs(rec.di) < 1e-9 ? 'You held at ' + rate(rec.i) : 'You ' + (rec.di > 0 ? 'raised' : 'cut') + ' to ' + rate(rec.i) + ' (' + bp(rec.di) + ')';
    var bits = [move + '. Inflation came in at ' + pct(rec.pi) + ', the output gap at ' + sgn(rec.y) + '%.'];
    if (rec.broke) bits.push('You went against last quarter\'s guidance, and credibility took a hit.');
    text($('result-text'), bits.join(' '));
    text($('result-q'), S.quarterLabel(rec.t));
  }

  // ------------------------------------------------------------ decision
  // Markets judge a decision against what they expected (the chief economist's
  // recommendation, which respects the 100 bp cap), plus the direction of travel.
  function stanceOf(p) {
    var exp = S.advice(game).staff;
    return clamp(0.9 * (p.i - exp.i) + 0.3 * (p.i - game.i) + 0.35 * (p.fg || 0) - 0.03 * ((p.qe || 0) - exp.qe), -1, 1);
  }
  function stanceLabel(v) { return v > 0.35 ? 'Hawkish' : v > 0.1 ? 'Slightly hawkish' : v < -0.35 ? 'Dovish' : v < -0.1 ? 'Slightly dovish' : 'Neutral'; }

  function renderDecision() {
    var d = prop.i - game.i;
    text($('d-rate'), rate(prop.i));
    var ch = $('d-change'); text(ch, Math.abs(d) < 1e-9 ? 'Hold' : bp(d)); ch.setAttribute('data-dir', d > 0 ? 'up' : d < 0 ? 'down' : 'flat');
    $('d-down').disabled = prop.i <= 0 || d <= -1 + 1e-9;
    $('d-up').disabled = d >= 1 - 1e-9;
    if (game.model.toolkit) {
      text($('d-qe'), prop.qe + '% of GDP');
      var dq = prop.qe - game.qe; text($('d-qe-ch'), dq === 0 ? 'No change' : (dq > 0 ? 'Buy ' : 'Sell ') + Math.abs(dq) + '% of GDP');
      $('d-qe-down').disabled = prop.qe <= 0 || dq <= -5;
      $('d-qe-up').disabled = prop.qe >= 40 || dq >= 5;
      text($('d-ccyb'), prop.ccyb.toFixed(1) + '%');
      var db = prop.ccyb - game.ccyb; text($('d-ccyb-ch'), Math.abs(db) < 1e-9 ? 'No change' : (db > 0 ? 'Raise ' : 'Release ') + Math.abs(db).toFixed(1) + ' pp');
      $('d-ccyb-down').disabled = prop.ccyb <= 0;
      $('d-ccyb-up').disabled = prop.ccyb >= 2.5 || db >= 0.5 - 1e-9;
      Array.prototype.forEach.call(document.querySelectorAll('[data-fg]'), function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-fg') === prop.fg)); });
      text($('d-fg-note'), game.fg > 0 ? 'Last quarter you signalled hikes. Cutting now would break that promise.' :
        game.fg < 0 ? 'Last quarter you signalled low rates. Raising now would break that promise.' :
        'Guidance moves expectations straight away. Next quarter you must not move against it.');
    }
    var st = stanceOf(prop);
    $('m-needle').style.left = (50 + 50 * st) + '%';
    text($('m-label'), stanceLabel(st));
    $('d-go').disabled = game.over;
    drawCharts();
  }
  function nudge(field, dlt) {
    if (!game || game.over) return;
    if (field === 'i') prop.i = clamp(Math.round((prop.i + dlt) * 4) / 4, Math.max(0, game.i - 1), game.i + 1);
    else if (field === 'qe') prop.qe = clamp(prop.qe + dlt, Math.max(0, game.qe - 5), Math.min(40, game.qe + 5));
    else if (field === 'ccyb') prop.ccyb = clamp(Math.round((prop.ccyb + dlt) * 2) / 2, 0, Math.min(2.5, game.ccyb + 0.5));
    renderDecision();
  }

  // ------------------------------------------------------------ the board
  var PEOPLE = {
    staff: { role: 'Chief economist', view: 'Follows a Taylor rule' },
    hawk: { role: 'Board member', view: 'Hawk · inflation first' },
    dove: { role: 'Board member', view: 'Dove · jobs first, small steps' }
  };
  function describe(p) {
    var d = p.i - game.i, parts = [];
    parts.push(Math.abs(d) < 1e-9 ? 'Hold at ' + rate(p.i) : (d > 0 ? 'Raise' : 'Cut') + ' to ' + rate(p.i) + ' (' + bp(d) + ')');
    if (game.model.toolkit) {
      if (p.qe !== game.qe) parts.push((p.qe > game.qe ? 'buy ' : 'sell ') + Math.abs(p.qe - game.qe) + '% of GDP in bonds');
      if (Math.abs(p.ccyb - game.ccyb) > 1e-9) parts.push((p.ccyb > game.ccyb ? 'raise' : 'release') + ' the buffer to ' + p.ccyb.toFixed(1) + '%');
      if (p.fg) parts.push(p.fg < 0 ? 'signal low rates' : 'signal hikes');
    }
    return parts.join(', ');
  }
  function reason(who, p) {
    var s = game, pi = pct(s.pi), u = pct(4.8 - 0.5 * s.y);
    if (who === 'staff') {
      var raw = p.raw, cap = raw >= 0 && Math.abs(raw - p.i) > 0.13;
      var t = 'The rule gives ' + pct(raw, 2) + ': neutral rate ' + pct(s.rstar) + ' plus inflation ' + pi + ', plus half the inflation and output gaps.';
      if (raw < 0) t += s.model.toolkit ? ' Rates cannot go below zero, so I would use bond purchases and guidance.' : ' Rates cannot go below zero.';
      else if (cap) t += (s.fg !== 0 ? ' I would also keep last quarter\'s promise.' : ' Moves are capped at 100 bp a quarter.');
      return t;
    }
    if (who === 'hawk') {
      if (s.pi > 3) return 'Inflation at ' + pi + ' is the problem. If we hesitate, expectations drift and the cure gets more painful.';
      if (s.pi < 1) return 'Inflation is low, but cutting fast risks the next overshoot. Patience.';
      if (s.model.toolkit && s.cg > 4) return 'Credit is booming. Cheap money now means a crisis later.';
      return 'Inflation is close to target. Let\'s keep it there and not get complacent.';
    }
    if (Math.abs(p.raw - p.i) > 0.3 && Math.abs(p.i - s.i) >= 0.5 - 1e-9 && p.raw >= 0) return 'The direction is right, but I prefer steps of at most 50 bp. Big moves shake confidence.';
    if (s.y < -1) return 'The output gap is ' + sgn(s.y) + '% and unemployment ' + u + '. People need jobs before we chase decimals.';
    if (s.y > 1) return 'The economy is hot, but braking hard could tip it into recession.';
    if (s.pi > 3) return 'Much of this inflation comes from costs we cannot control. Crushing demand won\'t fix it quickly.';
    return 'The economy is near balance. There is no need for drama.';
  }
  // Advice starts hidden so players decide on their own first.
  function setBoard(open) {
    var t = $('board-toggle');
    t.setAttribute('aria-expanded', open ? 'true' : 'false');
    text(t, open ? 'Hide advice' : 'Show advice');
    $('board-list').hidden = !open;
    $('board-hint').hidden = open;
  }
  function renderBoard() {
    var wrap = $('board-list'); wrap.innerHTML = '';
    var adv = S.advice(game);
    ['staff', 'hawk', 'dove'].forEach(function (who) {
      var p = adv[who], card = make('div', 'advisor'); card.setAttribute('data-who', who);
      var head = make('div', 'advisor-head');
      head.appendChild(make('span', 'advisor-role', PEOPLE[who].role));
      head.appendChild(make('span', 'advisor-view', PEOPLE[who].view));
      card.appendChild(head);
      card.appendChild(make('p', 'advisor-rec', describe(p)));
      card.appendChild(make('p', 'advisor-why', reason(who, p)));
      var b = make('button', 'btn-link', 'Use this'); b.type = 'button';
      b.setAttribute('aria-label', 'Use the ' + PEOPLE[who].view.split(' ·')[0].toLowerCase() + ' recommendation');
      b.addEventListener('click', function () { prop = { i: p.i, qe: p.qe, ccyb: p.ccyb, fg: p.fg }; renderDecision(); $('d-go').focus(); });
      card.appendChild(b);
      wrap.appendChild(card);
    });
  }

  // ------------------------------------------------------------ main render
  function render() {
    var s = game, h = s.history;
    text($('q-label'), s.over ? 'Term complete' : S.quarterLabel(s.t));
    text($('q-progress'), s.over ? h.length + ' of ' + S.QUARTERS + ' quarters' : 'Quarter ' + (s.t + 1) + ' of ' + S.QUARTERS);
    $('q-bar').style.width = (100 * s.t / S.QUARTERS) + '%';
    var c = Math.round(s.cred * 100);
    text($('cred-v'), c + '%');
    $('cred-bar').style.width = c + '%';
    $('cred-bar').setAttribute('data-state', c >= 60 ? 'ok' : c >= 35 ? 'warn' : 'bad');
    renderNews();
    renderKpis();
    renderResult(h[h.length - 1]);
    if (!s.over) { renderBoard(); renderDecision(); }
    else { drawCharts(); finish(); }
  }

  function announce() {
    if (!game || game.over) return;
    var rec = S.step(game, prop);
    prop = { i: game.i, qe: game.qe, ccyb: game.ccyb, fg: 0 };
    addLog(rec);
    render();
    bringIntoView($('game'));
    flash($('result')); flash($('news'));
  }

  function addLog(r) {
    var tr = document.createElement('tr');
    var cells = [S.quarterLabel(r.t), rate(r.i), Math.abs(r.di) < 1e-9 ? '—' : bp(r.di)];
    if (game.model.toolkit) cells.push(r.qe + '%', r.ccyb.toFixed(1) + '%', r.fg > 0 ? 'Hikes' : r.fg < 0 ? 'Low rates' : '—');
    cells.push(pct(r.pi), sgn(r.y) + '%', r.crisis ? 'Financial crisis' + (r.event ? '; ' + r.event.headline : '') : r.event ? r.event.headline : '');
    cells.forEach(function (v, k) { tr.appendChild(make('td', k === cells.length - 1 ? 'log-ev' : null, v)); });
    $('log-body').insertBefore(tr, $('log-body').firstChild);
  }

  // ------------------------------------------------------------ end of term
  function finish() {
    var sc = S.score(game);
    if (!autoGame) autoGame = S.autopilot(game.seed, game.model.id, game.scenario.id);
    var ac = S.score(autoGame);
    $('play').hidden = true;
    $('end').hidden = false;
    text($('e-grade'), sc.grade);
    text($('e-points'), sc.points + ' points');
    text($('e-title'), game.fired ? 'Dismissed after ' + sc.quarters + ' quarters' :
      sc.grade === 'A' ? 'A textbook term' : sc.grade === 'B' ? 'A steady hand' : sc.grade === 'C' ? 'You got through it' : sc.grade === 'D' ? 'A bumpy ride' : 'A rough term');
    var why = game.fired ? (game.pi > game.scenario.piMax ? 'Inflation ran out of control.' : game.pi < -2.5 ? 'The economy slid into deflation.' : 'A deep recession took hold.') + ' Parliament asked for your resignation. ' : '';
    text($('e-text'), why + 'Average inflation was ' + pct(sc.avgPi) + ', and inflation stayed inside the 1–3% band in ' + sc.inBand + ' of ' + sc.quarters + ' quarters.' +
      (game.model.toolkit ? ' Financial crises: ' + sc.crises + '.' : ''));

    var diff = sc.points - ac.points;
    $('vs-you').style.width = Math.max(1, sc.points) + '%'; text($('vs-you-v'), String(sc.points));
    $('vs-auto').style.width = Math.max(1, ac.points) + '%'; text($('vs-auto-v'), ac.points + (autoGame.fired ? ' (dismissed)' : ''));
    text($('vs-text'), diff > 0 ? 'You beat the Taylor-rule autopilot by ' + diff + ' points on exactly the same shocks.' :
      diff < 0 ? 'The Taylor-rule autopilot scored ' + (-diff) + ' points more on exactly the same shocks.' : 'You tied with the Taylor-rule autopilot on the same shocks.');

    var tot = (sc.lPi + sc.lY + sc.lI) || 1;
    [['b-pi', sc.lPi], ['b-y', sc.lY], ['b-i', sc.lI]].forEach(function (a) {
      var share = Math.round(100 * a[1] / tot);
      $(a[0]).style.width = share + '%'; text($(a[0] + '-v'), share + '%');
    });

    var best = store(bestKey());
    if (!best || sc.points > best.points) { store(bestKey(), { points: sc.points, grade: sc.grade }); text($('e-best'), 'New personal best for this setup.'); }
    else text($('e-best'), 'Your best for this setup: ' + best.points + ' points (' + best.grade + ').');
    $('copy-fallback').hidden = true;
  }
  function resultText() {
    var sc = S.score(game), ac = S.score(autoGame);
    return 'Central Bank Simulator · ' + game.model.name + ', ' + game.scenario.name + ': ' + sc.points + ' points (' + sc.grade + '). Taylor-rule autopilot: ' + ac.points + '.';
  }

  // ------------------------------------------------------------ wiring
  document.addEventListener('DOMContentLoaded', function () {
    if (!$('sim')) return;
    buildSetup();
    $('start').addEventListener('click', function () { startGame(); });
    $('d-down').addEventListener('click', function () { nudge('i', -0.25); });
    $('d-up').addEventListener('click', function () { nudge('i', 0.25); });
    $('d-qe-down').addEventListener('click', function () { nudge('qe', -5); });
    $('d-qe-up').addEventListener('click', function () { nudge('qe', 5); });
    $('d-ccyb-down').addEventListener('click', function () { nudge('ccyb', -0.5); });
    $('d-ccyb-up').addEventListener('click', function () { nudge('ccyb', 0.5); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-fg]'), function (b) {
      b.addEventListener('click', function () { prop.fg = +b.getAttribute('data-fg'); renderDecision(); });
    });
    $('board-toggle').addEventListener('click', function () { setBoard(this.getAttribute('aria-expanded') !== 'true'); });
    $('d-reset').addEventListener('click', function () { prop = { i: game.i, qe: game.qe, ccyb: game.ccyb, fg: 0 }; renderDecision(); });
    $('d-go').addEventListener('click', announce);
    $('e-replay').addEventListener('click', function () { startGame(game.seed); });
    $('e-again').addEventListener('click', function () { startGame(); });
    $('e-setup').addEventListener('click', showSetup);
    $('quit').addEventListener('click', function () {
      if (game.over || quitArmed) { clearTimeout(quitArmed); resetQuit(); showSetup(); return; }
      text($('quit'), 'Click again to leave this term');
      quitArmed = setTimeout(resetQuit, 3000);
    });
    $('e-copy').addEventListener('click', function () {
      var t = resultText(), btn = $('e-copy');
      function fallback() { text($('copy-fallback'), t); $('copy-fallback').hidden = false; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(function () { text(btn, 'Copied'); setTimeout(function () { text(btn, 'Copy result'); }, 1600); }, fallback);
      } else fallback();
    });
    // Arrow keys move the rate while the decision panel has focus, or while nothing
    // else has focus and the rate is on screen. Otherwise they scroll as usual.
    document.addEventListener('keydown', function (e) {
      if (!game || game.over || $('game').hidden || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      var a = document.activeElement;
      if (!$('play').contains(a)) {
        if (a && a !== document.body) return;
        var r = $('d-rate').getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) return;
      }
      nudge('i', e.key === 'ArrowUp' ? 0.25 : -0.25);
      e.preventDefault();
    });
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (game && !$('game').hidden) drawCharts(); }, 150); });
  });
})();
