// The moving lines behind every page. They are not decoration drawn by hand but the
// phase portrait of a small textbook model: output gap on the horizontal axis,
// inflation (distance from target) on the vertical one, one quarter per time step.
//
//   demand   y' = 0.9 y - 0.35 (r - r*)
//   prices   p' = p + 0.35 y'
//   policy   r - r* = 0.5 p + 0.5 y          (Taylor 1993)
//
// Written as x' = M x, M has complex eigenvalues of modulus 0.85, so every starting
// point spirals into the target at the centre. The light moves in that direction.
(function () {
  var M = [0.725, -0.175, 0.25375, 0.93875];
  var re = (M[0] + M[3]) / 2, im = Math.sqrt(M[0] * M[3] - M[1] * M[2] - re * re);
  var decay = Math.log(Math.hypot(re, im)), turn = Math.atan2(im, re);
  var J = [(M[0] - re) / im, M[1] / im, M[2] / im, (M[3] - re) / im];
  // position after s quarters (s may be a fraction), starting from (y, p)
  function at(s, y, p) {
    var g = Math.exp(decay * s), c = g * Math.cos(turn * s), d = g * Math.sin(turn * s);
    return [c * y + d * (J[0] * y + J[1] * p), c * p + d * (J[2] * y + J[3] * p)];
  }

  var canvas = document.createElement('canvas'), ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return;
  canvas.className = 'flow'; canvas.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(canvas, document.body.firstChild);

  var home = document.body.classList.contains('home');
  var still = !home || matchMedia('(prefers-reduced-motion: reduce)').matches;
  var LINES = 96, STEPS = 84, SPAN = 15; // quarters drawn per line
  var paths = [], sheet = 1, W, H, unit, base, light, mouse = { x: 0, y: 0, k: 0, to: 0 };

  function build() {
    var ratio = Math.min(window.devicePixelRatio || 1, 1.75);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * ratio; canvas.height = H * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    unit = Math.max(W, H * 1.35) * 0.5;
    paths = [];
    for (var n = 0; n < LINES; n++) {
      var a = 2 * Math.PI * n / LINES, y0 = 1.75 * Math.cos(a), p0 = 1.75 * Math.sin(a), pts = new Float32Array(2 * STEPS);
      for (var k = 0; k < STEPS; k++) {
        var q = at(SPAN * k / (STEPS - 1), y0, p0);
        pts[2 * k] = W / 2 + q[0] * unit; pts[2 * k + 1] = H / 2 - q[1] * unit * 0.82;
      }
      paths.push({ pts: pts, phase: (n * 0.618034) % 1 });
    }
    colours();
  }
  function colours() {
    var css = getComputedStyle(document.documentElement);
    function ramp(names) {
      var g = ctx.createLinearGradient(W * 0.35, 0, W * 0.65, H);
      names.forEach(function (c, i) { g.addColorStop(i / (names.length - 1), css.getPropertyValue(c).trim()); });
      return g;
    }
    sheet = parseFloat(css.getPropertyValue('--sheet')) || 1;
    base = ramp(['--flow-high', '--flow-mid', '--flow-low']);
    light = ramp(['--glow-high', '--glow-mid', '--glow-low']);
  }
  // one point of a path; k may lie between two stored points
  function point(pts, k) {
    var i = Math.min(Math.floor(k), STEPS - 2), f = k - i;
    var x = pts[2 * i] + f * (pts[2 * i + 2] - pts[2 * i]), y = pts[2 * i + 1] + f * (pts[2 * i + 3] - pts[2 * i + 1]);
    if (mouse.k > 0.01) { // the surface bulges softly under the pointer
      var dx = x - mouse.x, dy = y - mouse.y, m = 1.1 * mouse.k * Math.exp(-(dx * dx + dy * dy) / 26000) / (1 + Math.hypot(dx, dy) / 60);
      x += dx * m; y += dy * m;
    }
    return [x, y];
  }
  function trace(pts, from, to) {
    var q = point(pts, from); ctx.moveTo(q[0], q[1]);
    for (var k = Math.floor(from) + 1; k < to; k++) { q = point(pts, k); ctx.lineTo(q[0], q[1]); }
    q = point(pts, to); ctx.lineTo(q[0], q[1]);
  }
  // a sheet of colour between two paths
  function ribbon(a, b) {
    var k, q;
    ctx.beginPath(); trace(a, 0, STEPS - 1);
    for (k = STEPS - 1; k >= 0; k--) { q = point(b, k); ctx.lineTo(q[0], q[1]); }
    ctx.fill();
  }
  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = light;
    for (var n = 0; n < LINES; n += 16) {
      for (var w = 9; w > 0; w -= 2) { // five nested sheets give each ribbon a soft edge
        ctx.globalAlpha = 0.03 * sheet * (1 + 0.45 * Math.sin(t / 5200 + n));
        ribbon(paths[(n + 9 - w) % LINES].pts, paths[(n + 9 + w) % LINES].pts);
      }
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1; ctx.strokeStyle = base; ctx.beginPath();
    paths.forEach(function (p) { trace(p.pts, 0, STEPS - 1); });
    ctx.stroke();
    if (still) return;
    ctx.lineWidth = 1.4; ctx.strokeStyle = light;
    for (var tail = 14; tail > 0; tail -= 2) { // overlapping tails fade out behind the head
      ctx.globalAlpha = 0.16; ctx.beginPath();
      for (var i = 0; i < LINES; i += 4) {
        var head = ((t / 22000 + paths[i].phase) % 1) * (STEPS + 14), from = Math.max(0, head - tail), to = Math.min(STEPS - 1, head);
        if (to > from) trace(paths[i].pts, from, to);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  var last = 0;
  function frame(t) {
    if (!still) requestAnimationFrame(frame);
    if (t - last < 30 || window.scrollY > H * 1.1) return; // about 30 frames a second, resting once scrolled past
    last = t; mouse.k += (mouse.to - mouse.k) * 0.08;
    draw(t);
  }
  build(); draw(0); if (!still) requestAnimationFrame(frame);
  var wait;
  addEventListener('resize', function () {
    if (window.innerWidth === W && Math.abs(window.innerHeight - H) < 120) return; // phone address bar
    clearTimeout(wait); wait = setTimeout(function () { build(); draw(last); }, 120);
  });
  if (!still && matchMedia('(hover: hover)').matches) {
    addEventListener('pointermove', function (e) { mouse.x = e.clientX; mouse.y = e.clientY; mouse.to = 1; }, { passive: true });
    document.addEventListener('pointerleave', function () { mouse.to = 0; });
  }
  function recolour() { colours(); draw(last); }
  new MutationObserver(recolour).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolour);
})();

// Liquid glass: bend what lies behind the edge of each .lens element. Only Chromium
// browsers can refract a backdrop; the others keep the plain frosted glass from the CSS.
(function () {
  var brands = navigator.userAgentData && navigator.userAgentData.brands;
  if (!brands || !brands.some(function (b) { return b.brand === 'Chromium'; })) return;
  var NS = 'http://www.w3.org/2000/svg', defs = document.createElementNS(NS, 'svg');
  defs.setAttribute('width', 0); defs.setAttribute('height', 0); defs.setAttribute('aria-hidden', 'true'); defs.style.position = 'absolute';
  document.body.appendChild(defs);

  function map(w, h, r, edge) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data;
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) {
      var px = i + 0.5 - w / 2, py = j + 0.5 - h / 2, qx = Math.abs(px) - w / 2 + r, qy = Math.abs(py) - h / 2 + r;
      var ox = Math.max(qx, 0), oy = Math.max(qy, 0), len = Math.hypot(ox, oy), depth = r - len - Math.min(Math.max(qx, qy), 0);
      var nx = len ? ox / len : qx > qy ? 1 : 0, ny = len ? oy / len : qx > qy ? 0 : 1;
      var m = depth < edge ? Math.pow(1 - Math.max(depth, 0) / edge, 2) : 0, k = 4 * (j * w + i);
      d[k] = 128 - 127 * m * nx * Math.sign(px); d[k + 1] = 128 - 127 * m * ny * Math.sign(py); d[k + 2] = 128; d[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return c.toDataURL();
  }
  function make(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); parent.appendChild(e); return e; }
  document.querySelectorAll('.lens').forEach(function (el, n) {
    var id = 'lens-' + n, size = '', filter = make('filter', { id: id, filterUnits: 'userSpaceOnUse', x: 0, y: 0, 'color-interpolation-filters': 'sRGB' }, defs);
    make('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: el.dataset.blur || 3, result: 'soft' }, filter);
    var image = make('feImage', { x: 0, y: 0, result: 'map', preserveAspectRatio: 'none' }, filter);
    make('feDisplacementMap', { in: 'soft', in2: 'map', scale: 70, xChannelSelector: 'R', yChannelSelector: 'G' }, filter);
    new ResizeObserver(function () {
      var w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
      if (!w || !h || size === w + 'x' + h) return;
      size = w + 'x' + h;
      var r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
      [filter, image].forEach(function (e) { e.setAttribute('width', w); e.setAttribute('height', h); });
      image.setAttribute('href', map(w, h, r, Math.min(26, h / 2)));
      el.style.backdropFilter = 'url(#' + id + ') saturate(1.5)';
    }).observe(el);
  });
})();
