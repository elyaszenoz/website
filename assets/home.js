// The opening of the home page. The page itself is laid out in its final form (index.html and
// style.css). At the top of the page this script gathers the pieces into two small overviews,
// Projects and CV; the visitor's own scrolling makes them separate and fall into place. Once they
// have all landed the page stays open, so scrolling back up shows it to its very top. Without JavaScript, or for
// visitors who prefer less motion, the final layout is simply there.
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var root = document.querySelector('.columns'), written = [].slice.call(root.querySelectorAll('.column')), columns = written;
  var endnote = root.querySelector('.endnote'), frames = written.map(function (c) {
    var f = document.createElement('div'); f.className = 'frame'; c.insertBefore(f, c.firstChild); return c.frame = f;
  });
  var pieces = [], length = 1, now = 0, open = false, running = false, loaded = false, last = 0;

  // Where each piece is in the final layout, and where it sits in the overview.
  function measure() {
    pieces.forEach(function (p) { p.el.style.transform = p.el.style.opacity = ''; });
    frames.forEach(function (f) { f.style.transform = ''; });
    pieces = [];
    var small = innerWidth < 600, stacked = innerWidth < 860, pad = small ? 14 : 24;
    var projectRow = small ? 58 : 105, cvRow = small ? 51 : 63, thumb = small ? 76 : Math.min(168, root.clientWidth * (stacked ? 0.17 : 0.13)), shrink = small ? 0.72 : 0.8;
    columns = stacked ? written.slice().reverse() : written; // on narrow screens the CV comes first (see .columns in style.css)
    var shift = 0; // there, the second overview moves up to sit right below the first
    columns.forEach(function (column, c) {
      var box = column.getBoundingClientRect(), top = pad * 0.6, items = column.querySelectorAll('.cards > li');
      function add(el, x, y, scale, turn, art) {
        var r = el.getBoundingClientRect(), left = r.left - box.left, up = r.top - box.top;
        var p = { el: el, x: x - left, y: shift + y - up, scale: scale, turn: turn || 0, art: art, card: el.closest('.card'), column: c, left: left, top: up, height: r.height };
        pieces.push(p); return p;
      }
      var head = column.querySelector('.column-head'), inner = box.width - 2 * pad;
      add(head, pad, top, inner / box.width);
      var y = top + head.offsetHeight * inner / box.width + (small ? 6 : 12);
      items.forEach(function (li, i) {
        var art = li.querySelector('.art'), text = li.querySelector('.work-head, .cv-head');
        if (art) {
          var s = thumb / art.offsetWidth;
          var picture = add(art, pad, y + (projectRow - art.offsetHeight * s) / 2, s, i % 2 ? -1 : 1);
          add(text, pad + thumb + (small ? 12 : 18), y + (projectRow - text.offsetHeight * shrink) / 2, shrink, 0, picture);
        } else {
          add(text, pad, y + (cvRow - text.firstElementChild.offsetHeight) / 2, Math.min(1, inner / text.offsetWidth));
        }
        y += art ? projectRow : cvRow;
      });
      column.frame.style.height = y + pad * 0.5 + 'px';
      column.frame.style.transform = 'translateY(' + shift + 'px)';
      if (stacked && !c) shift = box.top + y + pad * 0.5 + 12 - columns[1].getBoundingClientRect().top;
    });
    // The lowest piece falls first, so no piece runs into the next one.
    var cards = [];
    columns.forEach(function (column) { cards = cards.concat([].slice.call(column.querySelectorAll('.cards > li'))); });
    pieces.forEach(function (p) {
      var list = stacked ? cards : cards.filter(function (li) { return columns[p.column].contains(li); });
      var li = p.el.closest('li') || columns[p.column].querySelector('.cards > li');
      p.order = 1 - (list.indexOf(li) + (p.card ? 1 : 0.5)) / list.length;
    });
  }

  function clamp(v) { return Math.max(0, Math.min(1, v)); }
  function place() {
    var LAG = 0.35;
    pieces.forEach(function (p) {
      var t = clamp(now * (1 + LAG) - LAG * p.order), e = t * t * (3 - 2 * t), rest = 1 - e;
      var x = p.x * rest, y = p.y * rest;
      p.size = 1 + (p.scale - 1) * rest; p.now = y;
      if (p.art) { // a project's name steps from beside its picture to below it while it is faded out
        p.el.style.opacity = e < 0.2 ? clamp(1 - e / 0.1) : clamp((e - 0.3) / 0.3);
        if (e >= 0.1) { var a = p.art; x = (p.left - a.left) * -0.4 * rest; y = a.top + a.now + a.height * a.size + (p.top - a.top - a.height) - p.top; }
        else { x = p.x; y = p.y + p.art.now - p.art.y; }
      }
      p.el.style.transform = rest ? 'translate(' + x + 'px,' + y + 'px) scale(' + p.size + ') rotate(' + p.turn * 5 * e * rest + 'deg)' : '';
      if (p.card) p.card.style.setProperty('--e', e);
    });
    frames.forEach(function (f) { f.style.opacity = clamp(1 - now * 2.2); });
    endnote.style.setProperty('--e', now);
    root.classList.toggle('gathered', now < 0.98); root.classList.toggle('falling', now > 0 && now < 1);
  }
  function target() {
    if (scrollY >= length) open = true; // from here on nothing gathers again
    return open ? 1 : clamp(scrollY / length);
  }
  function frame(time) {
    var goal = target(), passed = Math.min(50, time - last || 16); last = time;
    now += (goal - now) * (1 - Math.exp(-passed / 110)); // trails the scroll a little, like something with weight
    if (Math.abs(goal - now) < 0.001) { now = goal; running = false; }
    place();
    if (running) requestAnimationFrame(frame);
  }
  function wake() {
    if (!loaded) { now = target(); place(); return; } // the browser restores the scroll position after a refresh: no animation then
    if (!running && target() !== now) { running = true; last = performance.now(); requestAnimationFrame(frame); }
  }
  function reset() {
    measure();
    var room = document.documentElement.scrollHeight - innerHeight;
    if (room < 80) open = true; // the whole page fits the window, so there is nothing to scroll
    length = Math.max(1, Math.min(Math.max(480, innerHeight * 0.6), room - 2));
    if (!running) now = target();
    place();
  }

  reset();
  document.documentElement.classList.remove('waiting');
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(reset);
  addEventListener('load', function () { reset(); setTimeout(function () { loaded = true; }, 100); });
  addEventListener('scroll', wake, { passive: true });
  var width = innerWidth, tall = innerHeight, wait;
  addEventListener('resize', function () {
    if (innerWidth === width && Math.abs(innerHeight - tall) < 120) return; // phone address bar
    width = innerWidth; tall = innerHeight; clearTimeout(wait); wait = setTimeout(reset, 100);
  });
})();
