// Small shared helpers: maths, a seedable random source, easing, and the
// geometry questions the rest of the game keeps asking.
'use strict';

var LC = window.LC || (window.LC = {});

LC.Utils = (function () {
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function dist(x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function angleOf(dx, dy) {
    return Math.atan2(dy, dx);
  }

  // Wrap an angle into (-PI, PI].
  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a <= -Math.PI) a += Math.PI * 2;
    return a;
  }

  // Deterministic random source (mulberry32). The game seeds it from the
  // clock for live play and from a fixed number for the staged scenes, so a
  // staged scene looks the same every time it is opened.
  function makeRng(seed) {
    var s = (seed >>> 0) || 1;
    function next() {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      next: next,
      range: function (lo, hi) {
        return lo + next() * (hi - lo);
      },
      int: function (lo, hi) {
        return Math.floor(lo + next() * (hi - lo + 1));
      },
      pick: function (arr) {
        return arr[Math.floor(next() * arr.length)];
      },
      // Roughly normal error with the given standard deviation, built from
      // three uniforms so the tails stay tame.
      gauss: function (sigma) {
        var u = next() + next() + next() - 1.5; // -1.5..1.5, bell shaped
        return u * 2 * sigma * 0.577;
      },
    };
  }

  var ease = {
    outCubic: function (t) {
      return 1 - Math.pow(1 - t, 3);
    },
    inOut: function (t) {
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    },
    outBack: function (t) {
      var c = 1.70158;
      var u = t - 1;
      return 1 + (c + 1) * u * u * u + c * u * u;
    },
  };

  // Distance from a stone centre to the button, in the centimetres the
  // measurement callout reports. The 12-foot ring (118 px) is 1.83 m in
  // radius on a real sheet, so one pixel is about 1.55 cm.
  function cmFromButton(px) {
    return Math.round(px * 1.55);
  }

  function formatClock(seconds) {
    var m = Math.floor(seconds / 60);
    var s = Math.floor(seconds % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  // Is a point inside a button rectangle? Buttons are plain {x,y,w,h}.
  function inRect(x, y, r) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  // Rounded rectangle path on a canvas context.
  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.arcTo(x + w, y, x + w, y + rr, rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    ctx.lineTo(x + rr, y + h);
    ctx.arcTo(x, y + h, x, y + h - rr, rr);
    ctx.lineTo(x, y + rr);
    ctx.arcTo(x, y, x + rr, y, rr);
    ctx.closePath();
  }

  // Ordinal words for ends: "first end", "second end", ... "extra end".
  function endName(endIndex, regulationEnds) {
    if (endIndex >= regulationEnds) return 'Extra end';
    var names = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];
    return (names[endIndex] || 'End ' + (endIndex + 1)) + ' end';
  }

  return {
    clamp: clamp,
    lerp: lerp,
    dist: dist,
    angleOf: angleOf,
    wrapAngle: wrapAngle,
    makeRng: makeRng,
    ease: ease,
    cmFromButton: cmFromButton,
    formatClock: formatClock,
    inRect: inRect,
    roundRect: roundRect,
    endName: endName,
  };
})();
