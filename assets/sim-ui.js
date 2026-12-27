// Central Bank Simulator: page logic, charts and board. Depends on sim-model.js.
(function () {
  'use strict';
  var S = window.CBSim;
  var $ = function (id) { return document.getElementById(id); };
  var NS = 'http://www.w3.org/2000/svg';

  var setup = { model: 'basic', belief: 'cred', scenario: 'random' };
  var game = null, prop = null, start0 = null, quitArmed = null;
  var lens = 'cred';       // the expectations model the staff use for projections
  var pilot = 'you';       // who decides: you, taylor or ngdp
  var assisted = 0;        // quarters decided by a rule
  var auto = null, fast = false;
  var view = 'dash';       // which set of charts is on screen
  var compare = {}, alts = {};
  var target = null;       // points to beat, from a shared link
  var tween = 1, frame = null;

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
  function bestKey() { return 'cbsim-best-' + setup.model + '-' + setup.scenario + (setup.belief === 'cred' ? '' : '-' + setup.belief); }
  function text(el, v) { el.textContent = v; return el; }
  function make(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Scroll an element to the top of the view unless it is already near the top.
  function bringIntoView(el) {
    var top = el.getBoundingClientRect().top;
    if (top >= 0 && top < window.innerHeight * 0.35) return;
    el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }
  // While a term is running, a wide enough screen shows the whole game at once and the
  // charts take the room that is left. The same condition is in style.css (one screen).
  var wide = window.matchMedia('(min-width: 1100px) and (min-height: 560px)');
  function oneScreen() { return wide.matches && document.body.classList.contains('playing'); }
  function setPlaying(on) { document.body.classList.toggle('playing', on); }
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
    if (saved && S.MODELS[saved.model] && S.SCENARIOS[saved.scenario]) setup = { model: saved.model, scenario: saved.scenario, belief: saved.belief === 'mystery' || S.BELIEFS[saved.belief] ? saved.belief : 'cred' };
    var m = $('setup-models'), bl = $('setup-beliefs'), sc = $('setup-scenarios');
    S.BELIEF_IDS.map(function (id) { return S.BELIEFS[id]; }).concat(S.MYSTERY).forEach(function (B) {
      bl.appendChild(choice('belief', B.id, B.name, B.blurb, B.tag));
    });
    Object.keys(S.MODELS).forEach(function (id) {
      var M = S.MODELS[id];
      m.appendChild(choice('model', id, M.name, M.blurb, 'Level ' + M.level));
    });
    var hints = { random: 'Good first game', stagflation: 'Hard', trap: 'Try it with the full toolkit', boom: 'Watch the credit gap', crash: 'Brace yourself', reopening: 'Hard to read' };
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

  function showChoice() {
    ['model', 'belief', 'scenario'].forEach(function (g) { $(g + '-' + setup[g]).checked = true; });
    updateBest();
  }
  function shuffle() {
    function pick(o) { var k = Object.keys(o); return k[Math.floor(Math.random() * k.length)]; }
    var beliefs = S.BELIEF_IDS.concat('mystery');
    setup = { model: pick(S.MODELS), scenario: pick(S.SCENARIOS), belief: beliefs[Math.floor(Math.random() * beliefs.length)] };
    showChoice(); startGame();
  }

  // ------------------------------------------------------------ codes and challenges
  // A link such as simulator.html#STA-2C-1Z9K3F~74 opens one exact economy, with a score to beat.
  function readChallenge() {
    var parts = decodeURIComponent(location.hash.slice(1)).split('~'), c = S.decode(parts[0]);
    if (!c) return;
    stopAuto();
    setup = { model: c.model, scenario: c.scenario, belief: c.belief };
    showChoice();
    var pts = parseInt(parts[1], 10);
    pts = pts >= 0 && pts <= 100 ? pts : null;
    $('game').hidden = true; $('setup').hidden = false; $('challenge').hidden = false; setPlaying(false);
    text($('challenge-text'), (pts == null ? 'Someone shared an economy with you: ' : 'Can you beat ' + pts + ' points? You have been challenged on ') +
      setupName(setup) + '. You will face exactly the same shocks.');
    $('challenge-go').onclick = function () { startGame(c.seed, pts); };
  }
  function setupName(x) {
    return S.SCENARIOS[x.scenario].name + ', ' + S.MODELS[x.model].name.toLowerCase() + ', ' + (S.BELIEFS[x.belief] || S.MYSTERY).name.toLowerCase();
  }
  function loadCode() {
    var c = S.decode($('code-in').value);
    $('code-err').hidden = !!c;
    if (!c) return;
    setup = { model: c.model, scenario: c.scenario, belief: c.belief };
    showChoice(); startGame(c.seed);
  }
  function copy(btn, value) {
    var label = btn.textContent;
    function fallback() { var f = $('game').hidden || $('end').hidden ? $('code-fallback') : $('copy-fallback'); text(f, value); f.hidden = false; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(function () { text(btn, 'Copied'); setTimeout(function () { text(btn, label); }, 1600); }, fallback);
    } else fallback();
  }
  function link(points) { return location.href.split('#')[0] + '#' + S.encode(game) + (points == null ? '' : '~' + points); }

  // ------------------------------------------------------------ game start
  function startGame(seed, beat) {
    stopAuto();
    var sd = seed == null ? Math.floor(Math.random() * 1e9) : seed;
    game = S.newGame(sd, setup.model, setup.scenario, setup.belief);
    target = beat == null ? null : beat;
    lens = game.mystery ? 'cred' : game.belief.id;
    assisted = 0; compare = {}; alts = {}; tween = 1;
    start0 = { pi: game.pi, y: game.y, i: game.i, e: 100, cg: game.cg, u: 4.8 - 0.5 * game.y, P: 100, Q: 100 + game.y, N: 100 };
    prop = { i: game.i, qe: 0, ccyb: 0, fg: 0 };
    $('setup').hidden = true;
    $('game').hidden = false;
    setPlaying(true);
    document.body.classList.remove('term-over');
    $('end').hidden = true;
    $('play').hidden = false;
    $('log-body').innerHTML = '';
    $('tk').hidden = !game.model.toolkit;
    Array.prototype.forEach.call(document.querySelectorAll('.log-tk'), function (th) { th.hidden = !game.model.toolkit; });
    text($('game-label'), game.scenario.name + ' · ' + game.model.name + ' · ' + (game.mystery ? S.MYSTERY : game.belief).name + (target == null ? '' : ' · Beat ' + target));
    text($('code'), S.encode(game));
    $('code-fallback').hidden = true;
    setPilot('you');
    buildGov();
    resetQuit();
    buildKpis();
    buildDesk();
    buildCharts();
    fit();
    window.scrollTo(0, 0);
  }

  function showSetup() {
    stopAuto();
    $('challenge').hidden = true;
    $('game').hidden = true;
    $('setup').hidden = false;
    setPlaying(false);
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
      label: 'Expectations', value: function (s) { return pct(S.expected(s, 0)); },
      note: function () { return game.mystery ? 'If ' + S.BELIEFS[lens].name.toLowerCase() + ' is right' : 'Inflation ahead'; }
    },
    y: {
      label: 'Output gap', value: function (s) { return sgn(s.y) + '%'; },
      note: function (s) {
        if (s.model.toolkit) return 'Jobless ' + pct(4.8 - 0.5 * s.y);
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
        var d = h[h.length - 1].di; return Math.abs(d) < 1e-9 ? 'Held' : 'Moved ' + bp(d);
      }
    },
    rr: {
      label: 'Real rate', value: function (s) { return pct(s.i - S.expected(s, 0)); },
      note: function (s) {
        var d = s.i - S.expected(s, 0) - s.rstar;
        return d > 0.5 ? 'Restrictive' : d < -0.5 ? 'Stimulative' : 'Near neutral';
      }
    },
    e: {
      label: 'Exchange rate', value: function (s) { return (100 + s.e).toFixed(1); },
      note: function (s) { return s.e > 1 ? 'Stronger' : s.e < -1 ? 'Weaker' : 'Near 100'; },
      state: function (s) { return Math.abs(s.e) > 8 ? 'warn' : 'ok'; }
    },
    cg: {
      label: 'Credit gap', value: function (s) { return sgn(s.cg) + ' pp'; },
      note: function (s) { return s.cg > 4 ? 'Credit boom' : s.cg < -2 ? 'Credit crunch' : 'Normal growth'; },
      state: function (s) { return s.cg > 6 ? 'bad' : s.cg > 4 || s.cg < -2 ? 'warn' : 'ok'; }
    },
    risk: {
      label: 'Crisis risk', value: function (s) { return pct(100 * S.crisisRisk(s.cg)); },
      note: function () { return 'Next quarter'; },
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
    var v = S.through(game, lens);
    kpiKeys(game.model).forEach(function (k) {
      var d = KPI[k];
      text($('kpi-' + k + '-v'), d.value(v));
      text($('kpi-' + k + '-n'), d.note(v)); $('kpi-' + k + '-n').title = d.note(v);
      if (d.state) $('kpi-' + k).setAttribute('data-state', d.state(v)); else $('kpi-' + k).removeAttribute('data-state');
    });
  }

  // ------------------------------------------------------------ charts
  function chartDefs(M) {
    if (view === 'map') return [];
    if (view === 'levels') return [
      { key: 'P', title: 'Price level', unit: '100 = your first day, thin line = steady 2%', cls: 'l-pi', min: 99, max: 106, get: function (r) { return r.P; }, path: function (k) { return 100 * Math.pow(1.005, k); } },
      { key: 'Q', title: 'Output', unit: 'thin line = what the economy can produce', cls: 'l-y', min: 98, max: 106, get: function (r) { return (100 + r.y) * Math.pow(1.005, r.t + 1); }, path: function (k) { return 100 * Math.pow(1.005, k); } },
      { key: 'N', title: 'Nominal GDP', unit: 'thin line = 4% growth a year', cls: 'l-i', min: 98, max: 108, get: function (r) { return r.N; }, path: function (k) { return 100 * Math.pow(1.01, k); } }
    ];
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
      cap.appendChild(make('span', 'muted chart-unit', '· ' + c.unit));
      var read = make('span', 'chart-read'); read.id = 'read-' + c.key; cap.appendChild(read);
      fig.appendChild(cap);
      var svg = document.createElementNS(NS, 'svg'); svg.id = 'chart-' + c.key;
      svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', c.title + ' by quarter');
      svg.addEventListener('pointermove', function (e) { hover(c, svg, e); });
      svg.addEventListener('pointerleave', function () { text(read, ''); var h = svg.querySelector('.c-hover'); if (h) h.remove(); });
      fig.appendChild(svg);
      wrap.appendChild(fig);
    });
    wrap.setAttribute('data-count', wrap.children.length);
    $('map-wrap').hidden = view !== 'map';
    $('buys').hidden = view !== 'levels';
    Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === view)); });
  }
  // Read a value off a chart by pointing at it.
  function hover(c, svg, e) {
    var g = svg._geo; if (!g) return;
    var box = svg.getBoundingClientRect();
    var k = Math.round(((e.clientX - box.left) * g.W / box.width - g.L) / (g.W - g.L - g.R) * S.QUARTERS);
    var old = svg.querySelector('.c-hover'); if (old) old.remove();
    if (k < 0 || k >= g.hist.length + g.proj.length) { text($('read-' + c.key), ''); return; }
    var past = k < g.hist.length, v = past ? g.hist[k] : g.proj[k - g.hist.length];
    text($('read-' + c.key), (k === 0 ? 'Start' : S.quarterLabel(k - 1)) + (past ? '' : ' projected') + ': ' + num(v, c.key === 'i' ? 2 : 1));
    svg.appendChild(el('line', { x1: g.x(k), x2: g.x(k), y1: g.T, y2: g.H - g.B, class: 'c-hover' }));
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
    var H = oneScreen() ? Math.max(40, svg.clientHeight) : W < 480 ? 118 : 132, L = 30, R = 8, T = 8, B = 20, N = S.QUARTERS;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    var hist = [start0[c.key]].concat(game.history.map(c.get));
    var pv = tween < 1 ? [] : proj.map(c.get);
    var n = hist.length, headX = n - 1;
    if (tween < 1 && n > 1) { hist[n - 1] = hist[n - 2] + (hist[n - 1] - hist[n - 2]) * tween; headX = n - 2 + tween; }
    var others = altLines(function (r) { return c.get(r); }, start0[c.key]);
    var all = hist.concat(pv);
    others.forEach(function (o) { all = all.concat(o.vals); });
    if (c.path) all.push(c.path(S.QUARTERS));
    var lo = c.min, hi = c.max;
    all.forEach(function (v) { if (v < lo) lo = Math.floor(v - 0.5); if (v > hi) hi = Math.ceil(v + 0.5); });
    var x = function (p) { return L + (W - L - R) * p / N; };
    var y = function (v) { return T + (H - T - B) * (hi - v) / (hi - lo); };
    svg._geo = { W: W, H: H, L: L, R: R, T: T, B: B, x: x, hist: hist, proj: pv };
    if (c.band) svg.appendChild(el('rect', { x: L, y: y(c.band[1]), width: W - L - R, height: y(c.band[0]) - y(c.band[1]), class: 'c-band' }));
    if (c.danger != null && c.danger < hi) svg.appendChild(el('rect', { x: L, y: y(hi), width: W - L - R, height: y(c.danger) - y(hi), class: 'c-danger' }));
    var span = hi - lo, stepV = span > 40 ? 20 : span > 24 ? 10 : span > 16 ? 4 : span >= 8 ? 2 : 1;
    while (stepV * (H - T - B) / span < 14) stepV *= 2;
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
      if (r.event || r.crisis || r.gov.length) svg.appendChild(el('line', { x1: x(r.t + 0.5), x2: x(r.t + 0.5), y1: T, y2: H - B, class: r.crisis ? 'c-crisis' : 'c-event' }));
    });
    function path(vals, p0, stepped) {
      return vals.map(function (v, k) {
        var p = p0 + k; if (vals === hist && k === hist.length - 1) p = headX;
        var px = x(p).toFixed(1), py = y(v).toFixed(1);
        if (!stepped || k === 0) return (k ? 'L' : 'M') + px + ' ' + py;
        return 'L' + x(p0 + k - 1).toFixed(1) + ' ' + py + ' L' + px + ' ' + py;
      }).join(' ');
    }
    var lastP = hist.length - 1;
    if (c.path) { var ref = []; for (var q = 0; q <= S.QUARTERS; q++) ref.push(c.path(q)); svg.appendChild(el('path', { d: path(ref, 0), class: 'c-path' })); }
    others.forEach(function (o) { svg.appendChild(el('path', { d: path(o.vals, 0, c.stepped), class: 'c-alt alt-' + o.key })); });
    if (pv.length) svg.appendChild(el('path', { d: path([hist[lastP]].concat(pv), lastP, c.stepped), class: 'c-proj ' + c.cls }));
    svg.appendChild(el('path', { d: path(hist, 0, c.stepped), class: 'c-line ' + c.cls }));
    svg.appendChild(el('circle', { cx: x(headX), cy: y(hist[lastP]), r: 3.5, class: 'c-dot ' + c.cls }));
  }
  // ------------------------------------------------------------ the same term under other rules
  var ALTS = { taylor: 'Taylor rule', ngdp: 'Nominal GDP rule', hold: 'Never move' };
  function altLines(get, first) {
    return Object.keys(ALTS).filter(function (k) { return compare[k] && alts[k]; }).map(function (k) {
      return { key: k, vals: [first].concat(alts[k].history.slice(0, Math.max(0, game.t - (tween < 1 ? 1 : 0))).map(get)) };
    });
  }
  function renderCompare() {
    var ready = game.t >= 4;
    Object.keys(ALTS).forEach(function (k) {
      if (ready) alts[k] = S.replay(game, k, game.t);
      var b = $('cmp-' + k); b.disabled = !ready;
      b.setAttribute('aria-pressed', String(!!compare[k]));
      text($('cmp-' + k + '-v'), ready && compare[k] ? String(S.score(alts[k]).points) : '');
    });
    var pts = ready ? S.score(game).points : null;
    text($('score-v'), pts == null ? '—' : String(pts));
    text($('cmp-note'), ready ? 'Same shocks, different decisions. The number is each rule\'s score so far; yours is ' + pts + '.' : 'Available after your first year.');
  }

  // ------------------------------------------------------------ policy map
  // Inflation against the output gap. The rings join points with equal loss.
  function drawMap(proj) {
    var svg = $('map'); while (svg.firstChild) svg.removeChild(svg.firstChild);
    var W = Math.max(280, Math.round(svg.parentNode.clientWidth || 600)), H = oneScreen() ? Math.max(200, svg.clientHeight) : Math.round(Math.min(520, W * 0.8)), L = 30, R = 10, T = 10, B = 30;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    var pts = [[start0.y, start0.pi]].concat(game.history.map(function (r) { return [r.y, r.pi]; }));
    var n = pts.length;
    if (tween < 1 && n > 1) pts[n - 1] = [0, 1].map(function (j) { return pts[n - 2][j] + (pts[n - 1][j] - pts[n - 2][j]) * tween; });
    var pv = tween < 1 ? [] : proj.map(function (r) { return [r.y, r.pi]; });
    var others = altLines(function (r) { return [r.y, r.pi]; }, pts[0]);
    var x0 = -4, x1 = 4, y0 = -1, y1 = 5;
    others.reduce(function (a, o) { return a.concat(o.vals); }, pts.concat(pv)).forEach(function (p) {
      x0 = Math.min(x0, Math.floor(p[0] - 0.5)); x1 = Math.max(x1, Math.ceil(p[0] + 0.5));
      y0 = Math.min(y0, Math.floor(p[1] - 0.5)); y1 = Math.max(y1, Math.ceil(p[1] + 0.5));
    });
    function X(v) { return L + (W - L - R) * (v - x0) / (x1 - x0); }
    function Y(v) { return T + (H - T - B) * (y1 - v) / (y1 - y0); }
    var v;
    [6, 2, 0.5].forEach(function (loss) {
      svg.appendChild(el('ellipse', { cx: X(0), cy: Y(2), rx: X(Math.sqrt(2 * loss)) - X(0), ry: Y(2) - Y(2 + Math.sqrt(loss)), class: 'm-ring' }));
    });
    for (v = Math.ceil(x0 / 2) * 2; v <= x1; v += 2) {
      svg.appendChild(el('line', { x1: X(v), x2: X(v), y1: T, y2: H - B, class: v === 0 ? 'c-zero' : 'c-grid' }));
      svg.appendChild(el('text', { x: X(v), y: H - B + 13, 'text-anchor': 'middle', class: 'c-tick' }, sgn(v, 0).replace('±', '')));
    }
    var sy = y1 - y0 > 9 ? 2 : 1;
    for (v = Math.ceil(y0 / sy) * sy; v <= y1; v += sy) {
      svg.appendChild(el('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: v === 2 ? 'c-ref' : 'c-grid' }));
      svg.appendChild(el('text', { x: L - 6, y: Y(v) + 3.5, 'text-anchor': 'end', class: 'c-tick' }, num(v, 0)));
    }
    [['Stagflation', L + 8, T + 14, 'start'], ['Overheating', W - R - 8, T + 14, 'end'], ['Slump', L + 8, H - B - 8, 'start'], ['Easy growth', W - R - 8, H - B - 8, 'end']].forEach(function (a) {
      svg.appendChild(el('text', { x: a[1], y: a[2], 'text-anchor': a[3], class: 'm-corner' }, a[0]));
    });
    svg.appendChild(el('text', { x: (L + W - R) / 2, y: H - 3, 'text-anchor': 'middle', class: 'c-tick' }, 'Output gap, %'));
    function d(list) { return list.map(function (p, k) { return (k ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1); }).join(' '); }
    others.forEach(function (o) {
      svg.appendChild(el('path', { d: d(o.vals), class: 'c-alt alt-' + o.key }));
      var e = o.vals[o.vals.length - 1]; svg.appendChild(el('circle', { cx: X(e[0]), cy: Y(e[1]), r: 3, class: 'm-alt alt-' + o.key }));
    });
    for (var k = 1; k < pts.length; k++) svg.appendChild(el('path', { d: d([pts[k - 1], pts[k]]), class: 'm-trail', opacity: Math.max(0.18, 1 - (pts.length - 1 - k) * 0.07).toFixed(2) }));
    pts.forEach(function (p, j) {
      if (j % 4 || j === pts.length - 1) return;
      svg.appendChild(el('circle', { cx: X(p[0]), cy: Y(p[1]), r: 2.5, class: 'm-year' }));
      svg.appendChild(el('text', { x: X(p[0]) + 5, y: Y(p[1]) - 5, class: 'c-tick' }, j ? "'" + (26 + j / 4) : 'Start'));
    });
    var head = pts[pts.length - 1];
    if (pv.length) {
      svg.appendChild(el('path', { d: d([head].concat(pv)), class: 'm-proj' }));
      var last = pv[pv.length - 1]; svg.appendChild(el('circle', { cx: X(last[0]), cy: Y(last[1]), r: 4, class: 'm-end' }));
    }
    svg.appendChild(el('circle', { cx: X(head[0]), cy: Y(head[1]), r: 6.5, class: 'm-you' }));
  }

  function drawCharts() {
    var proj = game.over ? [] : S.project(game, prop, 8, lens);
    chartDefs(game.model).forEach(function (c) { drawChart(c, proj); });
    if (view === 'map') drawMap(proj);
    if (view === 'levels') text($('buys'), '€100 from your first day now buys what €' + (10000 / game.P).toFixed(2) + ' bought then. With steady 2% inflation it would be €' + (100 / Math.pow(1.005, game.t)).toFixed(2) + '.');
    if (!proj.length) { text($('proj-note'), ''); return; }
    var p1 = proj[0], p4 = proj[Math.min(3, proj.length - 1)];
    text($('proj-note'), 'Staff projection at your proposed setting: inflation ' + pct(p1.pi) + ' next quarter and ' + pct(p4.pi) +
      ' in a year, output gap ' + sgn(p4.y) + '% in a year. It assumes no new shocks' + (game.mystery || lens !== game.belief.id ? ' and that “' + S.BELIEFS[lens].name.toLowerCase() + '” is the right model.' : '.'));
  }
  // Let the newest quarter grow into the charts.
  function play(ms) {
    cancelAnimationFrame(frame);
    if (calm || ms < 60 || document.hidden) { tween = 1; drawCharts(); return; }
    var t0 = null; tween = 0;
    frame = requestAnimationFrame(function tick(now) {
      if (t0 == null) t0 = now;
      var k = Math.min(1, (now - t0) / ms);
      tween = 1 - Math.pow(1 - k, 3);
      drawCharts();
      if (k < 1) frame = requestAnimationFrame(tick);
    });
  }

  // ------------------------------------------------------------ model desk
  // Four views of how the public thinks. Each gives its own forecast for the same
  // proposal, and each has a track record.
  function track(id) {
    var h = game.history;
    return h.length ? h.reduce(function (a, r) { return a + r.misses[id]; }, 0) / h.length : null;
  }
  function buildDesk() {
    var wrap = $('desk-rows'); wrap.innerHTML = '';
    S.BELIEF_IDS.forEach(function (id) {
      var b = make('button', 'desk-row'); b.type = 'button'; b.id = 'desk-' + id;
      var name = make('span', 'desk-name', S.BELIEFS[id].name);
      if (!game.mystery && id === game.belief.id) name.appendChild(make('span', 'desk-true', 'this economy'));
      b.appendChild(name);
      var f = make('span', 'desk-num'); f.id = 'desk-' + id + '-f'; b.appendChild(f);
      var m = make('span', 'desk-miss'); var bar = make('span', 'desk-bar'); var fill = make('span'); fill.id = 'desk-' + id + '-b'; bar.appendChild(fill);
      var mv = make('span'); mv.id = 'desk-' + id + '-m'; m.appendChild(bar); m.appendChild(mv); b.appendChild(m);
      b.addEventListener('click', function () { lens = id; renderKpis(); renderHeader(); renderNews(); renderDecision(); });
      wrap.appendChild(b);
    });
    text($('desk-hint'), game.mystery ? 'One of these describes the public. Pick the one you trust: it drives the dashed lines and the expectations you see. The model that keeps missing least is probably right.' :
      'The same decision, seen by four models. Pick one to see its forecast on the charts.');
  }
  function renderDesk() {
    S.BELIEF_IDS.forEach(function (id) {
      var pr = S.project(game, prop, 4, id), m = track(id);
      $('desk-' + id).setAttribute('aria-pressed', String(id === lens));
      text($('desk-' + id + '-f'), pr.length ? pct(pr[pr.length - 1].pi) : '—');
      text($('desk-' + id + '-m'), m == null ? '—' : m.toFixed(1));
      $('desk-' + id + '-b').style.width = m == null ? 0 : Math.min(100, 100 * m / 1.5) + '%';
    });
  }

  // ------------------------------------------------------------ government
  function buildGov() {
    var wrap = $('gov-list'); wrap.innerHTML = '';
    S.GOV.forEach(function (g) {
      var b = make('button', 'gov'); b.type = 'button'; b.id = 'gov-' + g.id; b.setAttribute('aria-pressed', 'false');
      b.appendChild(make('strong', null, g.name)); b.appendChild(make('span', null, g.detail));
      b.addEventListener('click', function () {
        if (game.over) return;
        var now = game.gov[game.t] || [], on = now.indexOf(g.id) >= 0;
        game.gov[game.t] = on ? now.filter(function (x) { return x !== g.id; }) : now.concat(g.id);
        b.setAttribute('aria-pressed', String(!on));
        renderNews(); flash($('news'));
      });
      wrap.appendChild(b);
    });
  }
  function lockGov() {
    Object.keys(game.gov).forEach(function (q) { if (+q < game.t) game.gov[q].forEach(function (id) { $('gov-' + id).disabled = true; }); });
  }
  function interfered() { return Object.keys(game.gov).some(function (q) { return +q < game.t && game.gov[q].length; }); }

  // ------------------------------------------------------------ autopilot and auto-run
  var PILOTS = { you: 'You decide', taylor: 'The Taylor rule decides', ngdp: 'The nominal GDP rule decides' };
  function setPilot(who) {
    pilot = who;
    Array.prototype.forEach.call(document.querySelectorAll('[data-pilot]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-pilot') === who)); });
    if (who !== 'you' && game && !game.over) follow();
  }
  function follow() { var p = S.STRATEGIES[pilot](game); prop = { i: p.i, qe: p.qe, ccyb: p.ccyb, fg: p.fg }; }
  function mine() { if (pilot !== 'you') setPilot('you'); }
  function stopAuto(why) {
    clearTimeout(auto); auto = null;
    text($('auto'), '▶ Auto-run'); $('auto').setAttribute('aria-pressed', 'false');
    text($('auto-note'), why || '');
  }
  function runAuto() {
    auto = setTimeout(function () {
      announce(true);
      if (game.over) { stopAuto(); return; }
      if (pilot === 'you' && (game.events[game.t] || game.crisisNext)) { stopAuto('Paused for the news. Your move.'); return; }
      if (pilot === 'you' && game.strikes) { stopAuto('Paused. Parliament is losing patience.'); return; }
      runAuto();
    }, fast ? 260 : 900);
  }
  function toggleAuto() {
    if (auto) { stopAuto(); return; }
    if (game.over) return;
    text($('auto'), '❚❚ Pause'); $('auto').setAttribute('aria-pressed', 'true');
    text($('auto-note'), pilot === 'you' ? 'Holding your settings until something happens.' : PILOTS[pilot] + '.');
    runAuto();
  }

  // ------------------------------------------------------------ news & result
  function renderNews() {
    var s = game, ev = s.over ? null : s.events[s.t], also = [], tag, head, detail, kind = '';
    if (s.crisisNext && !s.over) {
      tag = 'Financial crisis'; kind = 'crisis';
      head = 'A financial crisis breaks out as overextended lenders fail';
      detail = 'Credit collapses and demand falls. ' + (s.crisisBuffer > 0 ? 'Your ' + s.crisisBuffer.toFixed(1) + '% buffer absorbs some losses; release it to keep banks lending.' : 'Banks had no extra capital buffer to absorb losses.');
      if (ev) also.push(ev.headline);
    } else if (ev) {
      tag = 'Breaking'; kind = 'event'; head = ev.headline; detail = ev.detail + ' It hits the economy this quarter.';
    } else if (s.t === 0) {
      tag = 'Your first briefing'; head = s.scenario.name; detail = s.scenario.blurb;
    } else if (s.over) {
      tag = 'Term over'; head = s.fired ? 'Parliament has asked for your resignation' : 'Your six-year term is complete'; detail = 'Your report is ready.';
    } else {
      tag = 'Markets'; head = commentary(s); detail = 'Expected inflation: ' + pct(S.expected(S.through(s, lens), 0)) + '. Neutral real rate (r*): about ' + pct(s.rstar) + '.';
    }
    var gov = s.over ? [] : S.GOV.filter(function (g) { return (s.gov[s.t] || []).indexOf(g.id) >= 0; });
    if (gov.length && !kind) { tag = 'Government'; kind = 'event'; head = gov[0].headline; detail = gov[0].detail + ' It hits the economy this quarter.'; gov = gov.slice(1); }
    also = also.concat(gov.map(function (g) { return g.headline; }));
    if (also.length) detail = 'Also this quarter: ' + also.join('; ') + '.'; // instead of the detail, so the box keeps its size
    $('strike').hidden = !s.strikes || s.over;
    $('result-text').parentNode.hidden = !$('strike').hidden;   // the warning takes the place of last quarter's result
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
    if (!rec) { text($('result-q'), S.quarterLabel(0)); text($('result-text'), 'Set the rate, then announce your decision.'); return; }
    var move = Math.abs(rec.di) < 1e-9 ? 'You held at ' + rate(rec.i) : 'You ' + (rec.di > 0 ? 'raised' : 'cut') + ' to ' + rate(rec.i);
    text($('result-q'), S.quarterLabel(rec.t));
    text($('result-text'), move + (rec.broke ? ', breaking your guidance' : '') + '. Inflation ' + pct(rec.pi) + ', output gap ' + sgn(rec.y) + '%.');
  }

  // ------------------------------------------------------------ steady boxes
  // Texts change every quarter. Each box gets the height of the longest text it can show,
  // so nothing below it moves. Runs at the start of a term and when the window changes.
  function tallest(box, variants) {
    box.style.minHeight = '';
    var h = 0;
    variants.forEach(function (show) { show(); h = Math.max(h, box.getBoundingClientRect().height); });
    box.style.minHeight = Math.ceil(h) + 'px';
  }
  function reserve() {
    var M = game.model, long = [], moods = ['Inflation is running hot and patience is wearing thin', 'A quiet quarter. The economy is close to balance'];
    function news(head, detail) { return function () { text($('news-tag'), 'Markets'); text($('news-head'), head); text($('news-detail'), detail); }; }
    var items = S.EVENTS.concat(S.GOV).filter(function (e) { return !e.models || e.models.indexOf(M.id) >= 0; });
    long = items.map(function (e) { return news(e.headline, e.detail + ' It hits the economy this quarter.'); });
    moods.forEach(function (m) { long.push(news(m, 'Expected inflation: −0.0%. Neutral real rate (r*): about −0.0%.')); });
    long.push(news(game.scenario.name, game.scenario.blurb));
    var heads = items.map(function (e) { return e.headline; }).sort(function (a, b) { return b.length - a.length; });
    if (M.toolkit) {
      moods.push('A financial crisis breaks out as overextended lenders fail');
      long.push(news(moods[2], 'Credit collapses and demand falls. Your 2.5% buffer absorbs some losses; release it to keep banks lending.'));
    }
    long.push(news(M.toolkit ? moods[2] : heads[0], 'Also this quarter: ' + heads[1] + '.'));
    tallest($('news'), long);

    var said = 'You raised to 10.00%' + (M.toolkit ? ', breaking your guidance' : '') + '. Inflation −0.0%, output gap −0.0%.';
    text($('result-q'), '2028 Q4');
    tallest($('result'), [
      function () { $('strike').hidden = true; $('result-text').parentNode.hidden = false; text($('result-text'), said); },
      function () { $('strike').hidden = false; $('result-text').parentNode.hidden = true; }
    ]);

    tallest($('d-stance'), [function () { text($('d-stance'), 'Real rate −0.0%: 0.0 below neutral, boosts spending'); }]);
    if (M.toolkit) tallest($('d-fg-note'), [function () { text($('d-fg-note'), 'You promised low rates. Raising breaks that.'); }]);
    tallest($('m-label').parentNode, [function () { text($('m-label'), 'Slightly hawkish'); }]);
    tallest($('cmp-note'), [function () { text($('cmp-note'), 'Same shocks, different decisions. The number is each rule\'s score so far; yours is 100.'); }]);
    // indicators: the note may take one more line in some quarters, so every note keeps the room of its longest text
    var notes = { pi: ['Inside 1–3% band'], y: ['Jobless 0.0%', 'Spare capacity'], i: ['Real rate −0.0%', 'Moved +100 bp'], rr: ['Near neutral'], e: ['Near 100'], cg: ['Normal growth'] };
    kpiKeys(M).forEach(function (k) {
      var n = $('kpi-' + k + '-n');
      if (notes[k]) tallest(n, notes[k].map(function (t) { return function () { text(n, t); }; }));
    });
  }
  function fit() { reserve(); render(); measureBoard(); renderBoard(); }

  // ------------------------------------------------------------ decision
  // Markets judge a decision against what they expected (the chief economist's
  // recommendation, which respects the 100 bp cap), plus the direction of travel.
  function stanceOf(p) {
    var exp = S.advice(game).staff;
    return clamp(0.9 * (p.i - exp.i) + 0.3 * (p.i - game.i) + 0.35 * (p.fg || 0) - 0.03 * ((p.qe || 0) - exp.qe), -1, 1);
  }
  function stanceLabel(v) { return v > 0.35 ? 'Hawkish' : v > 0.1 ? 'Slightly hawkish' : v < -0.35 ? 'Dovish' : v < -0.1 ? 'Slightly dovish' : 'Neutral'; }

  function renderDecision() {
    var d = prop.i - game.i, lo = Math.max(0, game.i - 1), hi = Math.min(15, game.i + 1);
    text($('d-rate'), rate(prop.i));
    var sl = $('d-slider'); sl.min = lo; sl.max = hi; sl.value = prop.i;
    sl.setAttribute('aria-valuetext', rate(prop.i) + ', ' + (Math.abs(d) < 1e-9 ? 'hold' : bp(d)));
    text($('s-lo'), rate(lo)); text($('s-hi'), rate(hi));
    var piE = S.expected(S.through(game, lens), prop.fg), neutral = game.rstar + piE, at = clamp((neutral - lo) / (hi - lo), 0, 1);
    $('s-neutral').style.setProperty('--at', at);
    $('s-neutral').setAttribute('data-side', at < 0.2 ? 'left' : at > 0.8 ? 'right' : 'mid');
    text($('s-neutral-v'), (neutral < lo ? '← ' : '') + 'Neutral ≈ ' + pct(neutral) + (neutral > hi ? ' →' : ''));
    var gap = prop.i - neutral;
    text($('d-stance'), 'Real rate ' + pct(prop.i - piE) + (Math.abs(gap) < 0.25 ? ': about neutral, no push either way' :
      ': ' + num(Math.abs(gap)) + (gap > 0 ? ' above neutral, slows spending' : ' below neutral, boosts spending')));
    var ch = $('d-change'); text(ch, Math.abs(d) < 1e-9 ? 'Hold' : bp(d)); ch.setAttribute('data-dir', d > 0 ? 'up' : d < 0 ? 'down' : 'flat');
    $('d-down').disabled = prop.i <= 0 || d <= -1 + 1e-9;
    $('d-up').disabled = d >= 1 - 1e-9;
    if (game.model.toolkit) {
      text($('d-qe'), prop.qe + '%');
      var dq = prop.qe - game.qe; text($('d-qe-ch'), dq === 0 ? 'No change' : (dq > 0 ? 'Buy ' : 'Sell ') + Math.abs(dq) + '%');
      $('d-qe-down').disabled = prop.qe <= 0 || dq <= -5;
      $('d-qe-up').disabled = prop.qe >= 40 || dq >= 5;
      text($('d-ccyb'), prop.ccyb.toFixed(1) + '%');
      var db = prop.ccyb - game.ccyb; text($('d-ccyb-ch'), Math.abs(db) < 1e-9 ? 'No change' : (db > 0 ? '+' : '−') + Math.abs(db).toFixed(1) + ' pp');
      $('d-ccyb-down').disabled = prop.ccyb <= 0;
      $('d-ccyb-up').disabled = prop.ccyb >= 2.5 || db >= 0.5 - 1e-9;
      Array.prototype.forEach.call(document.querySelectorAll('[data-fg]'), function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-fg') === prop.fg)); });
      text($('d-fg-note'), game.fg > 0 ? 'You promised hikes. Cutting breaks that.' :
        game.fg < 0 ? 'You promised low rates. Raising breaks that.' :
        'Next quarter you must not move against it.');
    }
    var st = stanceOf(prop);
    $('m-needle').style.left = (50 + 50 * st) + '%';
    text($('m-label'), stanceLabel(st));
    $('d-go').disabled = game.over;
    renderDesk();
    if (tween === 1) drawCharts();
  }
  function nudge(field, dlt) {
    if (!game || game.over) return;
    mine();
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
  var room = null; // heights that fit the longest recommendation and the longest reason
  function measureBoard() {
    var probe = document.querySelector('#board-list .advisor'); room = null;
    if (!probe || !probe.offsetHeight) return;
    var rec = probe.querySelector('.advisor-rec'), why = probe.querySelector('.advisor-why');
    text(rec, 'Raise to 10.00% (+100 bp)' + (game.model.toolkit ? ', buy 5% of GDP in bonds, release the buffer to 0.0%, signal low rates' : ''));
    room = { rec: rec.offsetHeight + 'px', staff: 0, other: 0 };
    text(why, 'The rule gives −0.00%: neutral rate −0.0% plus inflation −0.0%, plus half the inflation and output gaps. Rates cannot go below zero' + (game.model.toolkit ? ', so I would use bond purchases and guidance.' : '.'));
    room.staff = why.offsetHeight + 'px';
    text(why, 'Inflation at 10.0% is the problem. If we hesitate, expectations drift and the cure gets more painful.');
    room.other = why.offsetHeight + 'px';
  }
  function setBoard(open) {
    var t = $('board-toggle');
    t.setAttribute('aria-expanded', open ? 'true' : 'false');
    text(t, open ? 'Hide advice' : 'Show advice');
    $('board-list').hidden = !open;
    $('board-hint').hidden = open;
    if (open && game) { measureBoard(); renderBoard(); }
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
      var rec = card.appendChild(make('p', 'advisor-rec', describe(p))), why = card.appendChild(make('p', 'advisor-why', reason(who, p)));
      if (room) { rec.style.minHeight = room.rec; why.style.minHeight = who === 'staff' ? room.staff : room.other; }
      var b = make('button', 'btn-link', 'Use this'); b.type = 'button';
      b.setAttribute('aria-label', 'Use the ' + PEOPLE[who].view.split(' ·')[0].toLowerCase() + ' recommendation');
      b.addEventListener('click', function () { mine(); prop = { i: p.i, qe: p.qe, ccyb: p.ccyb, fg: p.fg }; renderDecision(); $('d-go').focus(); });
      card.appendChild(b);
      wrap.appendChild(card);
    });
  }

  // ------------------------------------------------------------ main render
  function renderHeader() {
    var c = Math.round(S.through(game, lens).cred * 100);
    text($('cred-label'), S.BELIEFS[lens].meter);
    text($('cred-v'), c + '%');
    $('cred-bar').style.width = c + '%';
    $('cred-bar').setAttribute('data-state', c >= 60 ? 'ok' : c >= 35 ? 'warn' : 'bad');
  }
  function render() {
    var s = game, h = s.history;
    text($('q-label'), s.over ? 'Term complete' : S.quarterLabel(s.t));
    text($('q-progress'), s.over ? h.length + ' of ' + S.QUARTERS + ' quarters' : 'Quarter ' + (s.t + 1) + ' of ' + S.QUARTERS);
    $('q-bar').style.width = (100 * s.t / S.QUARTERS) + '%';
    renderHeader();
    renderCompare();
    renderNews();
    renderKpis();
    renderResult(h[h.length - 1]);
    if (!s.over) { if (pilot !== 'you') follow(); renderBoard(); renderDecision(); }
    else { stopAuto(); finish(); drawCharts(); }
  }

  function announce(running) {
    if (!game || game.over) return;
    if (auto && !running) stopAuto();
    if (pilot !== 'you') { follow(); assisted++; }
    cancelAnimationFrame(frame); tween = 1;
    var rec = S.step(game, prop);
    prop = { i: game.i, qe: game.qe, ccyb: game.ccyb, fg: 0 };
    addLog(rec);
    lockGov();
    var button = $('d-go'), before = button.getBoundingClientRect().top;
    render();
    // The page stays where the player left it; only the report at the end of a term comes into view.
    if (game.over) { if (oneScreen()) window.scrollTo(0, 0); else bringIntoView($('end')); }
    else window.scrollBy({ top: button.getBoundingClientRect().top - before, behavior: 'instant' });
    play(running && fast ? 150 : 420);
    flash($('result')); flash($('news'));
  }

  function addLog(r) {
    var tr = document.createElement('tr');
    var cells = [S.quarterLabel(r.t), rate(r.i), Math.abs(r.di) < 1e-9 ? '—' : bp(r.di)];
    if (game.model.toolkit) cells.push(r.qe + '%', r.ccyb.toFixed(1) + '%', r.fg > 0 ? 'Hikes' : r.fg < 0 ? 'Low rates' : '—');
    var news = r.gov.map(function (g) { return g.headline; });
    if (r.event) news.unshift(r.event.headline);
    if (r.crisis) news.unshift('Financial crisis');
    cells.push(pct(r.pi), sgn(r.y) + '%', news.join('; '));
    cells.forEach(function (v, k) { tr.appendChild(make('td', k === cells.length - 1 ? 'log-ev' : k > 1 && k < cells.length - 3 ? 'log-more' : null, v)); });
    $('log-body').insertBefore(tr, $('log-body').firstChild);
  }

  // ------------------------------------------------------------ end of term
  function finish() {
    var sc = S.score(game);
    var ends = {}; Object.keys(ALTS).forEach(function (k) { ends[k] = S.score(S.replay(game, k)); });
    var ac = ends.taylor;
    $('play').hidden = true;
    $('end').hidden = false;
    document.body.classList.add('term-over');
    text($('e-grade'), sc.grade);
    text($('e-points'), sc.points + ' points');
    text($('e-title'), game.fired ? 'Dismissed after ' + sc.quarters + ' quarters' :
      sc.grade === 'A' ? 'A textbook term' : sc.grade === 'B' ? 'A steady hand' : sc.grade === 'C' ? 'You got through it' : sc.grade === 'D' ? 'A bumpy ride' : 'A rough term');
    var why = game.fired ? (game.pi > game.scenario.piMax ? 'Inflation ran out of control.' : game.pi < -2.5 ? 'The economy slid into deflation.' : 'A deep recession took hold.') + ' Parliament asked for your resignation. ' : '';
    text($('e-text'), why + 'Average inflation was ' + pct(sc.avgPi) + ', and inflation stayed inside the 1–3% band in ' + sc.inBand + ' of ' + sc.quarters + ' quarters.' +
      (game.model.toolkit ? ' Financial crises: ' + sc.crises + '.' : ''));

    var diff = sc.points - ac.points;
    [['you', sc], ['taylor', ends.taylor], ['ngdp', ends.ngdp], ['hold', ends.hold]].forEach(function (a) {
      $('vs-' + a[0]).style.width = Math.max(1, a[1].points) + '%'; text($('vs-' + a[0] + '-v'), String(a[1].points));
    });
    $('e-mystery').hidden = !game.mystery;
    if (game.mystery) {
      var right = lens === game.belief.id;
      text($('e-mystery-head'), right ? 'Case solved: ' + game.belief.name : 'It was ' + game.belief.name);
      text($('e-mystery-text'), (right ? 'You ended the term trusting the right model. ' : 'You ended the term trusting “' + S.BELIEFS[lens].name.toLowerCase() + '”. ') + game.belief.blurb);
    }
    $('e-target').hidden = target == null;
    if (target != null) text($('e-target'), sc.points > target ? 'Challenge won: ' + sc.points + ' against ' + target + '.' : sc.points === target ? 'A tie with your challenger at ' + target + ' points.' : 'Your challenger keeps the lead with ' + target + ' points.');
    text($('vs-text'), assisted === sc.quarters ? 'A rule made every decision this term. Take over next time and see if you can do better.' : diff > 0 ? 'You beat the Taylor-rule autopilot by ' + diff + ' points on exactly the same shocks.' :
      diff < 0 ? 'The Taylor-rule autopilot scored ' + (-diff) + ' points more on exactly the same shocks.' : 'You tied with the Taylor-rule autopilot on the same shocks.');

    var tot = (sc.lPi + sc.lY + sc.lI) || 1;
    [['b-pi', sc.lPi], ['b-y', sc.lY], ['b-i', sc.lI]].forEach(function (a) {
      var share = Math.round(100 * a[1] / tot);
      $(a[0]).style.width = share + '%'; text($(a[0] + '-v'), share + '%');
    });

    var best = store(bestKey());
    if (assisted || interfered()) text($('e-best'), 'Not counted as a personal best, because ' + (assisted ? 'a rule decided ' + assisted + ' of ' + sc.quarters + ' quarters.' : 'you switched on government measures.'));
    else if (!best || sc.points > best.points) { store(bestKey(), { points: sc.points, grade: sc.grade }); text($('e-best'), 'New personal best for this setup.'); }
    else text($('e-best'), 'Your best for this setup: ' + best.points + ' points (' + best.grade + ').');
    $('copy-fallback').hidden = true;
  }
  function resultText() {
    var sc = S.score(game), ac = S.score(S.replay(game, 'taylor'));
    return 'Central Bank Simulator · ' + setupName(setup) + ': ' + sc.points + ' points (' + sc.grade + '). Taylor-rule autopilot: ' + ac.points + '. Same economy: ' + link(sc.points);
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
      b.addEventListener('click', function () { mine(); prop.fg = +b.getAttribute('data-fg'); renderDecision(); });
    });
    $('board-toggle').addEventListener('click', function () { setBoard(this.getAttribute('aria-expanded') !== 'true'); });
    $('d-reset').addEventListener('click', function () { mine(); prop = { i: game.i, qe: game.qe, ccyb: game.ccyb, fg: 0 }; renderDecision(); });
    $('d-go').addEventListener('click', function () { announce(); });
    $('d-slider').addEventListener('input', function () { nudge('i', +this.value - prop.i); });
    $('auto').addEventListener('click', toggleAuto);
    $('fast').addEventListener('click', function () { fast = !fast; this.setAttribute('aria-pressed', String(fast)); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pilot]'), function (b) {
      b.addEventListener('click', function () {
        setPilot(b.getAttribute('data-pilot'));
        if (pilot === 'you') prop = { i: game.i, qe: game.qe, ccyb: game.ccyb, fg: 0 };
        text($('auto-note'), auto ? PILOTS[pilot] + '.' : '');
        renderDecision();
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (b) {
      b.addEventListener('click', function () { view = b.getAttribute('data-view'); buildCharts(); drawCharts(); });
    });
    Object.keys(ALTS).forEach(function (k) { $('cmp-' + k).addEventListener('click', function () { compare[k] = !compare[k]; renderCompare(); drawCharts(); }); });
    Array.prototype.forEach.call(document.querySelectorAll('.side-tabs button'), function (b) {
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(document.querySelectorAll('.side-tabs button'), function (o) {
          o.setAttribute('aria-pressed', String(o === b));
          $('side-' + o.getAttribute('data-side')).hidden = o !== b;
        });
        if (b.getAttribute('data-side') === 'board' && game && !game.over) { measureBoard(); renderBoard(); }
      });
    });
    // The help window shows the page's own "How to play" and glossary sections.
    $('help-open').addEventListener('click', function () {
      var body = $('help-body');
      if (!body.firstChild) ['how', 'glossary'].forEach(function (id) { var c = $(id).cloneNode(true); c.removeAttribute('id'); body.appendChild(c); });
      stopAuto();
      $('help').showModal();
    });
    $('help-close').addEventListener('click', function () { $('help').close(); });
    $('surprise').addEventListener('click', shuffle);
    $('quick').addEventListener('click', function () { startGame(); });
    $('code-go').addEventListener('click', loadCode);
    $('code-in').addEventListener('keydown', function (e) { if (e.key === 'Enter') loadCode(); });
    $('code-copy').addEventListener('click', function () { copy(this, link()); });
    window.addEventListener('hashchange', readChallenge);
    readChallenge();
    $('e-replay').addEventListener('click', function () { startGame(game.seed, target); });
    $('e-again').addEventListener('click', function () { startGame(); });
    $('e-setup').addEventListener('click', showSetup);
    $('quit').addEventListener('click', function () {
      if (game.over || quitArmed) { clearTimeout(quitArmed); resetQuit(); showSetup(); return; }
      text($('quit'), 'Click again to leave this term');
      quitArmed = setTimeout(resetQuit, 3000);
    });
    $('e-copy').addEventListener('click', function () { copy(this, resultText()); });
    // Space announces. Arrow keys move the rate while the decision panel has focus, or while nothing
    // else has focus and the rate is on screen. Otherwise they scroll as usual.
    document.addEventListener('keydown', function (e) {
      if (!game || game.over || $('game').hidden || $('help').open || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown' && e.key !== ' ') return;
      var a = document.activeElement;
      if (e.key === ' ') { if (e.repeat || (a && a !== document.body && a !== $('d-slider'))) return; }
      else if (a === $('d-slider')) return;                  // the slider handles arrows itself
      if (!$('play').contains(a)) {
        if (a && a !== document.body) return;
        var r = $('d-rate').getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) return;
      }
      if (e.key === ' ') announce(); else nudge('i', e.key === 'ArrowUp' ? 0.25 : -0.25);
      e.preventDefault();
    });
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (!game || $('game').hidden) return; if (game.over) drawCharts(); else fit(); }, 150); });
  });
})();
