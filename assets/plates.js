// The four diagrams on the home page. Each function turns one slider value into
// SVG shapes and a sentence; no dependencies.
(function () {
  var L = 40, B = 190; // origin of every diagram, in a 320 × 215 drawing
  function line(cls, x1, y1, x2, y2) { return '<path class="' + cls + '" d="M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'L' + x2.toFixed(1) + ' ' + y2.toFixed(1) + '"/>'; }
  function label(x, y, t, cls, anchor) { return '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '"' + (cls ? ' class="' + cls + '"' : '') + (anchor ? ' text-anchor="' + anchor + '"' : '') + '>' + t + '</text>'; }
  function dot(x, y) { return '<circle class="d-dot" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="8"/>'; }
  function axes(across, up) { return '<path class="d-axis" d="M' + L + ' 14V' + B + 'H308"/>' + label(L - 12, 22, up, '', 'end') + label(306, B + 20, across, '', 'end'); }

  var draw = {
    // IS–LM with fixed prices: more money moves LM to the right along IS.
    money: function (m) {
      var k = 130 / 220, x = 170 + m / 2, y = 40 + k * (x - 60);
      function lm(shift, cls) {
        var x1 = Math.max(46, 60 + shift), x2 = Math.min(286, 280 + shift);
        return line(cls, x1, 170 - k * (x1 - 60 - shift), x2, 170 - k * (x2 - 60 - shift));
      }
      var end = Math.min(286, 280 + m);
      return {
        svg: axes('Y', 'i') + (m ? lm(0, 'd-ghost') : '') + line('d-ghost', L, y, x, y) + line('d-ghost', x, y, x, B) +
          line('d-line', 60, 40, 280, 170) + lm(m, 'd-line') + label(66, 34, 'IS') + label(end + 7, 170 - k * (end - 60 - m) + 3, 'LM') + dot(x, y),
        say: m > 0 ? 'More money: the interest rate falls and output rises.' : m < 0 ? 'Less money: the interest rate rises and output falls.' : 'One interest rate and one level of output balance the goods and money markets.'
      };
    },
    // Linear demand P = 100 − Q and supply P = Q with a tax wedge t.
    tax: function (t) {
      var q = (100 - t) / 2, X = function (v) { return L + 3.2 * v; }, Y = function (v) { return B - 1.7 * v; };
      var revenue = t * q, loss = t * t / 4;
      return {
        svg: '<rect class="d-rev" x="' + L + '" y="' + Y(100 - q).toFixed(1) + '" width="' + (X(q) - L).toFixed(1) + '" height="' + (1.7 * t).toFixed(1) + '"/>' +
          '<path class="d-loss" d="M' + X(q).toFixed(1) + ' ' + Y(100 - q).toFixed(1) + 'V' + Y(q).toFixed(1) + 'L' + X(50) + ' ' + Y(50) + 'Z"/>' +
          axes('Q', 'P') + line('d-line', X(0), Y(100), X(80), Y(20)) + line('d-line', X(0), Y(0), X(80), Y(80)) +
          label(X(80) + 6, Y(80) + 4, 'S') + label(X(80) + 6, Y(20) + 6, 'D') +
          (t >= 14 && q >= 22 ? label((L + X(q)) / 2, Y(50) + 5, 'revenue', 'on', 'middle') : '') +
          (t >= 38 ? label(X(q) + 6, Y(50) + 5, 'loss', 'on') : ''),
        say: t === 0 ? 'No tax: every trade that benefits buyer and seller happens.' :
          'A tax of ' + t + ' raises ' + Math.round(revenue).toLocaleString('en') + ' in revenue and costs ' + Math.round(loss).toLocaleString('en') + ' in deadweight loss.' + (t > 50 ? ' A lower tax would raise more.' : '')
      };
    },
    // Guns and butter: a quarter-circle production frontier.
    war: function (g) {
      var f = function (v) { return 100 * Math.sqrt(1 - v * v / 1e4); }, b = f(g), cost = b - f(g + 1);
      var x = L + 2.5 * g, y = B - 1.62 * b;
      return {
        svg: '<path class="d-can" d="M' + L + ' ' + B + 'V28A250 162 0 0 1 290 ' + B + 'Z"/>' + axes('guns', '') + label(L + 8, 20, 'butter') +
          line('d-ghost', L, y, x, y) + line('d-ghost', x, y, x, B) + dot(x, y),
        say: g + ' guns leave room for ' + Math.round(b) + ' butter. The next gun costs ' + (cost < 0.05 ? 'almost no' : cost.toFixed(1)) + ' butter.'
      };
    }
  };
  document.querySelectorAll('[data-plate]').forEach(function (plate) {
    var input = plate.querySelector('input'), svg = plate.querySelector('svg'), say = plate.querySelector('.say');
    function update() {
      var r = draw[plate.getAttribute('data-plate')](+input.value);
      svg.innerHTML = r.svg; say.textContent = r.say;
    }
    input.addEventListener('input', update); update();
  });

  // Prisoner's dilemma: pick an outcome and see who would rather switch.
  var cells = document.querySelectorAll('.matrix button'), verdict = document.getElementById('game-say');
  cells.forEach(function (cell) {
    cell.addEventListener('click', function () {
      cells.forEach(function (c) { c.setAttribute('aria-pressed', String(c === cell)); });
      verdict.textContent = cell.getAttribute('data-say');
    });
  });
})();
