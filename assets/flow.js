// The lines behind the top of every page: a calm sheet of fine lines that drifts slowly
// and gives way like water when the pointer or a finger moves across it. Purely decorative.
// It moves on the home page only and stands still for visitors who prefer less motion.
(function () {
  var canvas = document.createElement('canvas'), ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return;
  canvas.className = 'flow'; canvas.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(canvas, document.body.firstChild);

  var still = !document.body.classList.contains('home') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  var CELL = 18, STEP = 1000 / 60; // size of a water cell in pixels, length of a time step in ms
  var W, H, lines, points, cols, rows, height, speed, lineColour, glowColours;
  var pointer = { x: 0, y: 0, atX: 0, atY: 0, on: 0, to: 0 };

  function build() {
    var ratio = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    lines = Math.round(Math.min(64, Math.max(34, H / 17)));
    points = Math.ceil(W / 14) + 1;
    cols = Math.ceil(W / CELL) + 3; rows = Math.ceil(H / CELL) + 3;
    height = new Float32Array(cols * rows); speed = new Float32Array(cols * rows);
    colours();
  }
  function colours() {
    var css = getComputedStyle(document.documentElement);
    function get(name) { return css.getPropertyValue(name).trim(); }
    lineColour = ctx.createLinearGradient(0, H * 0.1, W, H * 0.9);
    ['--flow-a', '--flow-b', '--flow-c'].forEach(function (name, i) { lineColour.addColorStop(i / 2, get(name)); });
    glowColours = [get('--glow'), get('--glow-end')];
  }

  // The water: every cell is pulled towards the mean of its neighbours and slowly comes to rest.
  function ripple() {
    var x, y, k;
    for (y = 1; y < rows - 1; y++) for (x = 1; x < cols - 1; x++) {
      k = y * cols + x;
      speed[k] = (speed[k] + 0.3 * ((height[k - 1] + height[k + 1] + height[k - cols] + height[k + cols]) / 4 - height[k])) * 0.972;
    }
    for (k = 0; k < height.length; k++) height[k] = (height[k] + speed[k]) * 0.994;
  }
  function push(px, py, force) {
    var cx = px / CELL + 1, cy = py / CELL + 1, R = 7;
    for (var y = Math.max(1, Math.floor(cy - R)); y <= Math.min(rows - 2, cy + R); y++)
      for (var x = Math.max(1, Math.floor(cx - R)); x <= Math.min(cols - 2, cx + R); x++)
        speed[y * cols + x] += force * Math.exp(-((x - cx) * (x - cx) + (y - cy) * (y - cy)) / 9);
  }
  function step() {
    // the wake follows the pointer with a short delay, so quick or jerky moves stay smooth
    var dx = (pointer.x - pointer.atX) * 0.14, dy = (pointer.y - pointer.atY) * 0.14, moved = Math.hypot(dx, dy);
    pointer.atX += dx; pointer.atY += dy; pointer.on += (pointer.to - pointer.on) * 0.05;
    if (moved > 0.2) push(pointer.atX, pointer.atY, Math.min(moved, 16) * 0.11);
    ripple();
  }
  function water(x, y) { // height between the cells, as a quadratic spline over 3 x 3 of them
    var gx = x / CELL + 1, gy = y / CELL + 1, i = Math.round(gx), j = Math.round(gy), k = j * cols + i;
    if (j < 1 || j > rows - 2 || i < 1 || i > cols - 2) return 0;
    var fx = gx - i, fy = gy - j, a = (0.5 - fx) * (0.5 - fx) / 2, b = 0.75 - fx * fx, c = (0.5 + fx) * (0.5 + fx) / 2;
    function row(m) { return a * height[m - 1] + b * height[m] + c * height[m + 1]; }
    return (0.5 - fy) * (0.5 - fy) / 2 * row(k - cols) + (0.75 - fy * fy) * row(k) + (0.5 + fy) * (0.5 + fy) / 2 * row(k + cols);
  }

  function draw(t) {
    var stretch = Math.min(W / H, 2.2) / W, gap = W / (points - 1), px, py, qx, qy;
    t /= 1000;
    ctx.clearRect(0, 0, W, H);
    ctx.beginPath();
    for (var n = 0; n < lines; n++) {
      var u = -0.25 + 1.5 * n / (lines - 1);
      for (var i = 0; i < points; i++) {
        var x = i * gap, s = x * stretch;
        // the slopes in u add up to less than one, so lines draw together in folds but never cross
        var y = H * (u + 0.13 * (0.5 - x / W) + 0.12 * Math.sin(1.9 * s + 3.4 * u + 0.16 * t) + 0.07 * Math.sin(3.1 * s - 5.6 * u - 0.11 * t + 1));
        if (!still) y += water(x, y);
        // curves through the midpoints keep the lines round
        if (!i) ctx.moveTo(x, y); else { qx = (px + x) / 2; qy = (py + y) / 2; if (i === 1) ctx.lineTo(qx, qy); else ctx.quadraticCurveTo(px, py, qx, qy); }
        px = x; py = y;
      }
      ctx.lineTo(px, py);
    }
    ctx.lineWidth = 1; ctx.strokeStyle = lineColour; ctx.stroke();
    if (pointer.on > 0.01) { // the same lines catch a little light around the pointer
      var light = ctx.createRadialGradient(pointer.atX, pointer.atY, 0, pointer.atX, pointer.atY, 280);
      light.addColorStop(0, glowColours[0]); light.addColorStop(1, glowColours[1]);
      ctx.save(); // clipped, so only a small part of the canvas is painted twice
      var region = new Path2D(); region.rect(pointer.atX - 280, pointer.atY - 280, 560, 560); ctx.clip(region);
      ctx.globalAlpha = pointer.on; ctx.strokeStyle = light; ctx.stroke();
      ctx.restore();
    }
  }

  var last = 0, clock = 0, debt = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    var passed = Math.min(now - last, 60); last = now;
    if (window.scrollY > H) return; // rest once scrolled out of view
    clock += passed; debt += passed;
    while (debt >= STEP) { step(); debt -= STEP; }
    draw(clock);
  }
  build(); draw(0); if (!still) requestAnimationFrame(frame);

  var wait;
  addEventListener('resize', function () {
    if (canvas.clientWidth === W && Math.abs(canvas.clientHeight - H) < 120) return; // phone address bar
    clearTimeout(wait); wait = setTimeout(function () { build(); draw(clock); }, 120);
  });
  if (!still) {
    var follow = function (e) {
      pointer.x = e.clientX; pointer.y = e.clientY + window.scrollY;
      if (!pointer.to) { pointer.atX = pointer.x; pointer.atY = pointer.y; pointer.to = 1; } // enter without a splash
    };
    addEventListener('pointermove', follow, { passive: true });
    addEventListener('pointerdown', function (e) { follow(e); push(pointer.x, pointer.y, 1.3); }, { passive: true });
    var leave = function () { pointer.to = 0; };
    document.documentElement.addEventListener('pointerleave', leave);
    addEventListener('pointercancel', leave);
    addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') leave(); });
  }
  function recolour() { colours(); draw(clock); }
  new MutationObserver(recolour).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolour);
})();
