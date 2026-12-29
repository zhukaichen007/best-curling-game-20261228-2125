// Keyboard and mouse. Input only translates events into game calls and
// keeps the pointer state (position, buttons, scrub speed) that main.js
// reads each frame; every rule lives in main.js.
'use strict';

var LC = window.LC || (window.LC = {});

LC.Input = (function () {
  var C = LC.Config;
  var U = LC.Utils;

  // Pointer state in logical 1280x720 coordinates.
  var pointer = {
    x: C.W / 2,
    y: C.H / 2,
    down: false,
    scrub: 0, // recent mouse speed, px/s — fast scrubbing sweeps
    lastMoveAt: 0,
  };
  var keys = {};
  var game = null;
  var canvas = null;

  function toLogical(event) {
    var rect = canvas.getBoundingClientRect();
    var scale = Math.min(rect.width / C.W, rect.height / C.H);
    var offsetX = (rect.width - C.W * scale) / 2;
    var offsetY = (rect.height - C.H * scale) / 2;
    return {
      x: (event.clientX - rect.left - offsetX) / scale,
      y: (event.clientY - rect.top - offsetY) / scale,
    };
  }

  function buttonAt(x, y) {
    var list = LC.Render.buttons;
    // Later buttons were drawn on top, so test from the end.
    for (var i = list.length - 1; i >= 0; i--) {
      if (U.inRect(x, y, list[i])) return list[i];
    }
    return null;
  }

  function onMouseMove(event) {
    var p = toLogical(event);
    var now = performance.now();
    var dt = Math.max(1, now - pointer.lastMoveAt) / 1000;
    var moved = U.dist(p.x, p.y, pointer.x, pointer.y);
    // Scrub speed decays in main.js; here it only ever jumps up.
    pointer.scrub = Math.max(pointer.scrub, moved / dt);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.lastMoveAt = now;
    if (game) game.onPointerMove(p.x, p.y);
  }

  function onMouseDown(event) {
    if (event.button !== 0) return;
    LC.Audio.ensure();
    var p = toLogical(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    var btn = buttonAt(p.x, p.y);
    if (btn && game) {
      game.onButton(btn.id);
      return;
    }
    if (game) game.onPress(p.x, p.y);
  }

  function onMouseUp(event) {
    if (event.button !== 0) return;
    var p = toLogical(event);
    pointer.down = false;
    if (game) game.onRelease(p.x, p.y);
  }

  function onTouch(event, kind) {
    // Touch mirrors the mouse: drag aims, hold charges and sweeps.
    event.preventDefault();
    LC.Audio.ensure();
    var touch = event.changedTouches[0];
    if (!touch) return;
    var p = toLogical(touch);
    if (kind === 'start') {
      pointer.x = p.x;
      pointer.y = p.y;
      pointer.down = true;
      var btn = buttonAt(p.x, p.y);
      if (btn && game) {
        game.onButton(btn.id);
        return;
      }
      if (game) game.onPointerMove(p.x, p.y);
      if (game) game.onPress(p.x, p.y);
    } else if (kind === 'move') {
      var now = performance.now();
      var dt = Math.max(1, now - pointer.lastMoveAt) / 1000;
      pointer.scrub = Math.max(pointer.scrub, U.dist(p.x, p.y, pointer.x, pointer.y) / dt);
      pointer.x = p.x;
      pointer.y = p.y;
      pointer.lastMoveAt = now;
      if (game) game.onPointerMove(p.x, p.y);
    } else {
      pointer.down = false;
      if (game) game.onRelease(p.x, p.y);
    }
  }

  function onKeyDown(event) {
    var key = event.key.toLowerCase();
    if (keys[key]) return;
    keys[key] = true;
    if (key === ' ' || key === 'arrowup' || key === 'arrowdown') event.preventDefault();
    LC.Audio.ensure();
    if (game) game.onKey(key, true);
  }

  function onKeyUp(event) {
    var key = event.key.toLowerCase();
    keys[key] = false;
    if (game) game.onKey(key, false);
  }

  function attach(canvasEl, gameApi) {
    canvas = canvasEl;
    game = gameApi;
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('touchstart', function (e) { onTouch(e, 'start'); }, { passive: false });
    canvas.addEventListener('touchmove', function (e) { onTouch(e, 'move'); }, { passive: false });
    canvas.addEventListener('touchend', function (e) { onTouch(e, 'end'); }, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', function () {
      keys = {};
      pointer.down = false;
      if (game) game.onBlur();
    });
  }

  function isDown(key) {
    return !!keys[key];
  }

  // Called once per frame by main.js: scrub speed fades unless the mouse
  // keeps moving fast.
  function decayScrub(dt) {
    pointer.scrub *= Math.pow(0.02, dt); // fast decay, ~0.25 s memory
    if (pointer.scrub < 1) pointer.scrub = 0;
  }

  return {
    attach: attach,
    pointer: pointer,
    isDown: isDown,
    decayScrub: decayScrub,
  };
})();
