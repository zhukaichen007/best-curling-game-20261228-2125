// Drawing the rink: a lantern-lit sheet under a mountain night, the
// scoreboard that never leaves the top of the screen, stones with granite
// bodies and coloured handles, the aiming guide, the brush and its trail,
// and the title / help / measurement / result overlays.
//
// Render.draw(ctx, G) paints one frame from the game state G (owned by
// main.js) and rebuilds Render.buttons, the clickable rectangles input.js
// hit-tests against. Nothing here mutates the game.
'use strict';

var LC = window.LC || (window.LC = {});

LC.Render = (function () {
  var C = LC.Config;
  var U = LC.Utils;
  var Ph = LC.Physics;
  var Pal = C.palette;

  var buttons = [];
  var iceCanvas = null;
  var pebbleSeed = 20261228;

  function font(size, family, weight) {
    return (weight ? weight + ' ' : '') + size + 'px ' + (family || C.fonts.body);
  }

  function text(ctx, str, x, y, size, color, align, family, weight) {
    ctx.font = font(size, family, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  // Shorten a line with an ellipsis so it fits maxWidth at the given font.
  function fitLine(ctx, str, size, family, weight, maxWidth) {
    ctx.font = font(size, family, weight);
    if (ctx.measureText(str).width <= maxWidth) return str;
    var out = str;
    while (out.length > 4 && ctx.measureText(out + '…').width > maxWidth) {
      out = out.slice(0, -1);
    }
    return out.replace(/\s+$/, '') + '…';
  }

  // ---- pre-rendered ice -------------------------------------------------
  // Pebble texture, skate scuffs and the painted lines never change, so
  // they are painted once onto an offscreen canvas and blitted each frame.
  function buildIce() {
    iceCanvas = document.createElement('canvas');
    iceCanvas.width = C.W;
    iceCanvas.height = C.H;
    var ctx = iceCanvas.getContext('2d');
    var rng = U.makeRng(pebbleSeed);
    var sh = C.sheet;

    // Night sky and the ridge behind the rink.
    var sky = ctx.createLinearGradient(0, 0, 0, C.H);
    sky.addColorStop(0, '#0d1734');
    sky.addColorStop(0.55, Pal.night);
    sky.addColorStop(1, Pal.nightDeep);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, C.W, C.H);

    // Stars.
    for (var i = 0; i < 160; i++) {
      var sx = rng.range(0, C.W);
      var sy = rng.range(0, 96);
      ctx.fillStyle = 'rgba(230,238,255,' + rng.range(0.25, 0.9).toFixed(2) + ')';
      ctx.fillRect(sx, sy, rng.range(1, 2.2), rng.range(1, 2.2));
    }
    // Moon.
    ctx.fillStyle = '#f2ead2';
    ctx.beginPath();
    ctx.arc(1218, 40, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(13,23,52,0.9)';
    ctx.beginPath();
    ctx.arc(1227, 34, 14, 0, Math.PI * 2);
    ctx.fill();

    // Mountain silhouettes along the very top and bottom edges.
    drawRidge(ctx, rng, 96, 26, '#16224a');
    drawRidge(ctx, rng, C.H, 30, '#101a3a');

    // Wooden boards around the sheet.
    ctx.fillStyle = Pal.board;
    U.roundRect(ctx, sh.left - 14, sh.top - 14, sh.width + 28, sh.height + 28, 14);
    ctx.fill();
    ctx.strokeStyle = Pal.boardLight;
    ctx.lineWidth = 2;
    U.roundRect(ctx, sh.left - 14, sh.top - 14, sh.width + 28, sh.height + 28, 14);
    ctx.stroke();
    // Board planks.
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    for (var px = sh.left - 14; px < sh.right + 14; px += 64) {
      ctx.beginPath();
      ctx.moveTo(px, sh.top - 14);
      ctx.lineTo(px, sh.top - 2);
      ctx.moveTo(px, sh.bottom + 2);
      ctx.lineTo(px, sh.bottom + 14);
      ctx.stroke();
    }

    // The ice itself.
    var ice = ctx.createLinearGradient(0, sh.top, 0, sh.bottom);
    ice.addColorStop(0, Pal.iceTop);
    ice.addColorStop(0.5, Pal.iceMid);
    ice.addColorStop(1, Pal.iceBottom);
    ctx.fillStyle = ice;
    ctx.fillRect(sh.left, sh.top, sh.width, sh.height);

    // Long polishing streaks down the sheet.
    for (var sIdx = 0; sIdx < 46; sIdx++) {
      var yy = rng.range(sh.top + 6, sh.bottom - 6);
      ctx.strokeStyle = 'rgba(255,255,255,' + rng.range(0.04, 0.13).toFixed(2) + ')';
      ctx.lineWidth = rng.range(2, 7);
      ctx.beginPath();
      ctx.moveTo(sh.left + rng.range(0, 160), yy);
      ctx.lineTo(sh.right - rng.range(0, 160), yy + rng.range(-4, 4));
      ctx.stroke();
    }

    // Pebble: thousands of tiny frozen droplets that give the ice its grip.
    for (var p = 0; p < 2600; p++) {
      var pxx = rng.range(sh.left + 2, sh.right - 2);
      var pyy = rng.range(sh.top + 2, sh.bottom - 2);
      ctx.fillStyle =
        rng.next() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(120,160,190,0.28)';
      ctx.beginPath();
      ctx.arc(pxx, pyy, rng.range(0.7, 1.7), 0, Math.PI * 2);
      ctx.fill();
    }

    drawHouseAndLines(ctx);
    drawLanterns(ctx, rng);
  }

  function drawRidge(ctx, rng, baseY, height, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    var x = 0;
    while (x < C.W) {
      var peakW = rng.range(90, 210);
      ctx.lineTo(x + peakW / 2, baseY - rng.range(height * 0.4, height));
      ctx.lineTo(x + peakW, baseY);
      x += peakW;
    }
    ctx.lineTo(C.W, baseY);
    ctx.closePath();
    ctx.fill();
  }

  function drawHouseAndLines(ctx) {
    var sh = C.sheet;
    var hx = C.house.x;
    var hy = C.house.y;

    // House rings, painted under the ice sheen.
    var ringColors = [Pal.ringOuter, Pal.ringMid, Pal.ringInner, Pal.button];
    for (var i = 0; i < C.rings.length; i++) {
      ctx.fillStyle = ringColors[i];
      ctx.beginPath();
      ctx.arc(hx, hy, C.rings[i], 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(30,60,95,0.5)';
    ctx.lineWidth = 1.5;
    for (var j = 0; j < C.rings.length; j++) {
      ctx.beginPath();
      ctx.arc(hx, hy, C.rings[j], 0, Math.PI * 2);
      ctx.stroke();
    }
    // Button cross.
    ctx.strokeStyle = 'rgba(30,60,95,0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hx - 9, hy);
    ctx.lineTo(hx + 9, hy);
    ctx.moveTo(hx, hy - 9);
    ctx.lineTo(hx, hy + 9);
    ctx.stroke();

    // Centre line, tee line, back line.
    ctx.strokeStyle = Pal.iceLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sh.left, C.lines.centreY);
    ctx.lineTo(sh.right, C.lines.centreY);
    ctx.moveTo(C.lines.tee, sh.top);
    ctx.lineTo(C.lines.tee, sh.bottom);
    ctx.moveTo(C.lines.back, sh.top);
    ctx.lineTo(C.lines.back, sh.bottom);
    ctx.stroke();

    // Hog line, in red, with its label.
    ctx.strokeStyle = Pal.hogLine;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(C.lines.hog, sh.top);
    ctx.lineTo(C.lines.hog, sh.bottom);
    ctx.stroke();
    text(ctx, 'HOG LINE', C.lines.hog - 8, sh.top + 16, 12, 'rgba(150,45,38,0.85)', 'right', C.fonts.small, 'bold');
    text(ctx, 'BACK LINE', C.lines.back - 6, sh.top + 16, 11, 'rgba(38,84,124,0.8)', 'right', C.fonts.small, 'bold');
    text(ctx, 'TEE', C.lines.tee + 5, sh.bottom - 14, 11, 'rgba(38,84,124,0.8)', 'left', C.fonts.small, 'bold');

    // Free guard zone shading between hog line and house.
    ctx.fillStyle = 'rgba(232,196,130,0.07)';
    ctx.fillRect(C.lines.hog, sh.top, hx - C.rings[0] - C.lines.hog, sh.height);
    text(
      ctx,
      'FREE GUARD ZONE',
      (C.lines.hog + hx - C.rings[0]) / 2,
      sh.bottom - 14,
      11,
      'rgba(120,90,40,0.75)',
      'center',
      C.fonts.small,
      'bold'
    );

    // The hack: two rubber footholds the deliverer pushes from.
    ctx.fillStyle = '#33404f';
    U.roundRect(ctx, C.hack.x - 26, C.hack.y - 30, 16, 24, 4);
    ctx.fill();
    U.roundRect(ctx, C.hack.x - 26, C.hack.y + 6, 16, 24, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(C.hack.x - 24, C.hack.y - 28, 12, 3);
    ctx.fillRect(C.hack.x - 24, C.hack.y + 8, 12, 3);
    text(ctx, 'HACK', C.hack.x - 18, C.hack.y + 48, 11, 'rgba(38,84,124,0.8)', 'center', C.fonts.small, 'bold');

    // Side lines.
    ctx.strokeStyle = 'rgba(38,84,124,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeRect(sh.left + 1, sh.top + 1, sh.width - 2, sh.height - 2);
  }

  // Paper lanterns strung along both boards — the club's namesake.
  function drawLanterns(ctx, rng) {
    var sh = C.sheet;
    var rows = [sh.top - 14, sh.bottom + 14];
    for (var r = 0; r < rows.length; r++) {
      for (var x = 70; x < C.W - 40; x += 118) {
        var jitter = rng.range(-6, 6);
        drawLantern(ctx, x + jitter, rows[r], 9, r === 0 ? '#ffb45e' : '#ff9d5c');
      }
    }
  }

  function drawLantern(ctx, x, y, r, color) {
    var glow = ctx.createRadialGradient(x, y, 0, x, y, r * 3.4);
    glow.addColorStop(0, 'rgba(255,180,90,0.5)');
    glow.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.82, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,60,20,0.55)';
    ctx.lineWidth = 1;
    for (var i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.ellipse(x, y, Math.abs(r * 0.82 * (i === 0 ? 0.35 : 0.8)), r, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#5a3a1a';
    ctx.fillRect(x - 3, y - r - 3, 6, 4);
    ctx.fillRect(x - 3, y + r - 1, 6, 4);
  }

  // ---- stones -----------------------------------------------------------
  function drawStone(ctx, s, opts) {
    opts = opts || {};
    var team = C.teams[s.team] || C.teams[0];
    var r = C.stoneR;
    var alpha = opts.alpha !== undefined ? opts.alpha : 1;
    ctx.save();
    ctx.globalAlpha = alpha;

    // Shadow.
    ctx.fillStyle = 'rgba(20,40,60,0.35)';
    ctx.beginPath();
    ctx.ellipse(s.x + 3, s.y + 5, r, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();

    // Granite body with a lit rim.
    var body = ctx.createRadialGradient(s.x - 5, s.y - 6, 2, s.x, s.y, r);
    body.addColorStop(0, Pal.graniteLight);
    body.addColorStop(0.55, Pal.granite);
    body.addColorStop(1, Pal.graniteDark);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,50,62,0.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Running band.
    ctx.strokeStyle = 'rgba(240,246,250,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r - 2.5, 0, Math.PI * 2);
    ctx.stroke();

    // Handle: a coloured grip across the top, turning as the stone curls.
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle || 0);
    ctx.fillStyle = team.handleDark;
    U.roundRect(ctx, -r * 0.62, -4.5, r * 1.24, 9, 4.5);
    ctx.fill();
    ctx.fillStyle = team.handle;
    U.roundRect(ctx, -r * 0.62, -4.5, r * 1.24, 6, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    U.roundRect(ctx, -r * 0.5, -3.6, r * 0.7, 2.2, 1.1);
    ctx.fill();
    // Handle posts.
    ctx.fillStyle = team.handleDark;
    ctx.beginPath();
    ctx.arc(-r * 0.45, 0, 3, 0, Math.PI * 2);
    ctx.arc(r * 0.45, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Counting stones wear a gold ring; the last delivered stone pulses.
    if (opts.counting) {
      ctx.strokeStyle = 'rgba(255,205,90,0.95)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r + 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (s.flash > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (s.flash * 0.8).toFixed(2) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r + 2 + (1 - s.flash) * 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawTrail(ctx, s) {
    if (!s.trail || s.trail.length < 3) return;
    var team = C.teams[s.team] || C.teams[0];
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 2; i < s.trail.length; i += 2) {
      var t = i / s.trail.length;
      ctx.strokeStyle = team.glow.replace(/[\d.]+\)$/, (t * 0.4).toFixed(2) + ')');
      ctx.lineWidth = 3 + t * 9;
      ctx.beginPath();
      ctx.moveTo(s.trail[i - 2].x, s.trail[i - 2].y);
      ctx.lineTo(s.trail[i].x, s.trail[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Brush marks left on the ice where sweeping happened: short pale strokes
  // across the stone's path that fade over a few seconds.
  function drawBrushMarks(ctx, marks) {
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < marks.length; i++) {
      var m = marks[i];
      ctx.strokeStyle = 'rgba(255,255,255,' + (m.alpha * 0.55).toFixed(2) + ')';
      ctx.lineWidth = 4;
      var dx = Math.cos(m.angle) * 13;
      var dy = Math.sin(m.angle) * 13;
      ctx.beginPath();
      ctx.moveTo(m.x - dx, m.y - dy);
      ctx.lineTo(m.x + dx, m.y + dy);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(170,205,230,' + (m.alpha * 0.5).toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(m.x - dx, m.y - dy + 4);
      ctx.lineTo(m.x + dx, m.y + dy + 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  // The brush itself, working the ice just in front of the stone.
  function drawBrush(ctx, G) {
    var b = G.brush;
    if (!b || !b.visible) return;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    // Handle reaching back toward the sweeper.
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-58, -34);
    ctx.stroke();
    ctx.strokeStyle = '#96683e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.lineTo(-58, -35);
    ctx.stroke();
    // Brush head.
    ctx.fillStyle = '#3d4b5c';
    U.roundRect(ctx, -17, -6, 34, 12, 4);
    ctx.fill();
    ctx.fillStyle = '#e8c482';
    U.roundRect(ctx, -17, -6, 34, 4, 2);
    ctx.fill();
    // Bristles.
    ctx.strokeStyle = 'rgba(240,240,230,0.9)';
    ctx.lineWidth = 1.6;
    for (var i = -14; i <= 14; i += 4) {
      ctx.beginPath();
      ctx.moveTo(i, 5);
      ctx.lineTo(i + b.lean * 4, 11);
      ctx.stroke();
    }
    ctx.restore();

    // Sweeper's mitten on the handle end.
    ctx.fillStyle = C.teams[b.team].handle;
    ctx.beginPath();
    ctx.arc(b.x - 58 * Math.cos(b.angle) + 34 * Math.sin(b.angle),
            b.y - 58 * Math.sin(b.angle) - 34 * Math.cos(b.angle), 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- aiming guide -----------------------------------------------------
  function drawAimGuide(ctx, G) {
    var call = C.calls[G.callIndex];
    var power = G.phase === 'charge' ? G.power : call.previewPower;
    var speed = Ph.speedForPower(power);
    var angle = G.phase === 'aiAim' && G.aiPlan ? G.aiPlan.angle : G.aimAngle;
    var spin = G.phase === 'aiAim' && G.aiPlan ? G.aiPlan.spin : G.spin;
    if (G.phase === 'aiAim' && G.aiPlan) speed = G.aiPlan.speed;
    var sim = Ph.predict(G.stones, C.hack.x, C.hack.y, angle, speed, spin);

    // Target marker for the call.
    var target = G.phase === 'aiAim' && G.aiPlan ? G.aiPlan.target : call.target;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,205,90,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(target.x, target.y, C.stoneR + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(target.x - 6, target.y);
    ctx.lineTo(target.x + 6, target.y);
    ctx.moveTo(target.x, target.y - 6);
    ctx.lineTo(target.x, target.y + 6);
    ctx.stroke();
    text(ctx, call.label.toUpperCase(), target.x, target.y - C.stoneR - 18, 12, 'rgba(120,85,25,0.95)', 'center', C.fonts.small, 'bold');
    ctx.restore();

    // Dotted predicted path, bending with the chosen turn.
    ctx.save();
    for (var i = 0; i < sim.points.length; i++) {
      var p = sim.points[i];
      var t = i / Math.max(1, sim.points.length - 1);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.95 - t * 0.45).toFixed(2) + ')';
      ctx.strokeStyle = 'rgba(38,84,124,0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    if (sim.contact) {
      // Show the meeting point and the struck stone's likely line.
      ctx.strokeStyle = 'rgba(194,59,49,0.95)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sim.contact.x, sim.contact.y, C.stoneR, 0, Math.PI * 2);
      ctx.stroke();
      var cs = sim.contact.stone;
      var dx = cs.x - sim.contact.x;
      var dy = cs.y - sim.contact.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      ctx.strokeStyle = 'rgba(194,59,49,0.75)';
      ctx.setLineDash([4, 5]);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cs.x, cs.y);
      ctx.lineTo(cs.x + (dx / d) * 120, cs.y + (dy / d) * 120);
      ctx.stroke();
      ctx.setLineDash([]);
      text(ctx, 'CONTACT', sim.contact.x, sim.contact.y - C.stoneR - 14, 11, 'rgba(160,45,38,0.95)', 'center', C.fonts.small, 'bold');
    } else {
      // Ghost of where the stone would stop.
      ctx.save();
      ctx.globalAlpha = 0.55;
      drawStone(ctx, { x: sim.stop.x, y: sim.stop.y, team: G.turnTeam, angle: spin * 0.8, flash: 0 }, {});
      ctx.restore();
      ctx.strokeStyle = 'rgba(38,84,124,0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sim.stop.x, sim.stop.y, C.stoneR + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Curl arrow beside the hack: which way the turn will bend the stone.
    var ax = C.hack.x + 34;
    var ay = C.hack.y + spin * 44;
    ctx.strokeStyle = C.teams[G.turnTeam].handleDark;
    ctx.fillStyle = C.teams[G.turnTeam].handleDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(C.hack.x + 6, C.hack.y, 46, spin > 0 ? 0.25 : -0.25, spin > 0 ? 1.15 : -1.15, spin < 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ax + 12, ay);
    ctx.lineTo(ax - 2, ay - spin * 9);
    ctx.lineTo(ax - 2, ay + spin * 9);
    ctx.closePath();
    ctx.fill();
    text(ctx, spin > 0 ? 'OUT-TURN' : 'IN-TURN', C.hack.x + 6, C.hack.y + spin * 66, 11, C.teams[G.turnTeam].handleDark, 'center', C.fonts.small, 'bold');
  }

  // ---- scoreboard -------------------------------------------------------
  function drawScoreboard(ctx, G) {
    // Panel.
    ctx.fillStyle = Pal.panel;
    ctx.fillRect(0, 0, C.W, 88);
    ctx.fillStyle = 'rgba(232,196,130,0.85)';
    ctx.fillRect(0, 88, C.W, 2);

    // Club name and match state, left.
    text(ctx, 'LANTERNLIGHT CURLING CLUB', 22, 24, 19, Pal.parchment, 'left', C.fonts.title, 'bold');
    var endLabel = G.endIndex >= C.match.ends
      ? 'EXTRA END'
      : 'END ' + (G.endIndex + 1) + ' OF ' + C.match.ends;
    text(ctx, endLabel, 22, 52, 15, Pal.gold, 'left', C.fonts.small, 'bold');
    // Hammer chip.
    var hammerTeam = C.teams[G.hammer];
    var chipX = 150;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    U.roundRect(ctx, chipX, 40, 196, 26, 13);
    ctx.fill();
    ctx.strokeStyle = hammerTeam.handle;
    ctx.lineWidth = 1.5;
    U.roundRect(ctx, chipX, 40, 196, 26, 13);
    ctx.stroke();
    drawHammerIcon(ctx, chipX + 18, 53, hammerTeam.handle);
    text(ctx, 'HAMMER: ' + hammerTeam.name.toUpperCase(), chipX + 34, 53, 13, hammerTeam.ink, 'left', C.fonts.small, 'bold');
    text(ctx, G.difficultyLabel, 22, 76, 12, Pal.parchmentDim, 'left', C.fonts.small);

    // Per-end score grid, centre.
    var gridX = 392;
    var colW = 44;
    var endsShown = Math.max(C.match.ends, G.scores[0].length);
    text(ctx, '', gridX, 16, 12, Pal.parchmentDim, 'left', C.fonts.small);
    for (var e = 0; e < endsShown; e++) {
      var label = e >= C.match.ends ? 'X' : String(e + 1);
      var isCurrent = e === G.endIndex && G.screen === 'play';
      text(ctx, label, gridX + 104 + e * colW + colW / 2, 17, 13,
        isCurrent ? Pal.gold : Pal.parchmentDim, 'center', C.fonts.small, 'bold');
    }
    text(ctx, 'TOTAL', gridX + 104 + endsShown * colW + 34, 17, 12, Pal.parchmentDim, 'center', C.fonts.small, 'bold');
    for (var t = 0; t < 2; t++) {
      var y = 40 + t * 30;
      var team = C.teams[t];
      // Handle dot.
      ctx.fillStyle = team.handle;
      ctx.beginPath();
      ctx.arc(gridX + 10, y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(gridX + 7, y - 3, 2.6, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, team.name + (t === 0 ? ' (you)' : ''), gridX + 24, y, 15, team.ink, 'left', C.fonts.body, 'bold');
      for (var e2 = 0; e2 < endsShown; e2++) {
        var v = G.scores[t][e2];
        var cellX = gridX + 104 + e2 * colW;
        if (e2 === G.endIndex && G.screen === 'play') {
          ctx.fillStyle = 'rgba(232,196,130,0.14)';
          U.roundRect(ctx, cellX + 3, y - 13, colW - 6, 26, 5);
          ctx.fill();
        }
        text(ctx, v === undefined ? '·' : String(v), cellX + colW / 2, y, 16,
          v ? Pal.parchment : Pal.parchmentDim, 'center', C.fonts.small, 'bold');
      }
      text(ctx, String(G.totals[t]), gridX + 104 + endsShown * colW + 34, y, 21,
        Pal.parchment, 'center', C.fonts.title, 'bold');
    }

    // Counting chip and stones remaining, right.
    var rightX = 918;
    var count = G.counting;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    U.roundRect(ctx, rightX, 10, 208, 34, 8);
    ctx.fill();
    if (count && count.team >= 0) {
      var ct = C.teams[count.team];
      ctx.strokeStyle = ct.handle;
      ctx.lineWidth = 1.5;
      U.roundRect(ctx, rightX, 10, 208, 34, 8);
      ctx.stroke();
      text(ctx, 'COUNTING: ' + ct.name.toUpperCase() + ' × ' + count.count,
        rightX + 104, 27, 14, ct.ink, 'center', C.fonts.small, 'bold');
    } else {
      text(ctx, 'COUNTING: —', rightX + 104, 27, 14, Pal.parchmentDim, 'center', C.fonts.small, 'bold');
    }
    // Stones remaining as little handle dots, amber row over teal row.
    for (var t2 = 0; t2 < 2; t2++) {
      var left = C.match.stonesPerEnd - G.thrown[t2];
      var yy = 58 + t2 * 17;
      text(ctx, C.teams[t2].name, rightX, yy, 11, C.teams[t2].ink, 'left', C.fonts.small, 'bold');
      for (var sIdx = 0; sIdx < C.match.stonesPerEnd; sIdx++) {
        ctx.beginPath();
        ctx.arc(rightX + 58 + sIdx * 20, yy, 6.5, 0, Math.PI * 2);
        if (sIdx < left) {
          ctx.fillStyle = C.teams[t2].handle;
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.3)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
      if (G.screen === 'play' && G.turnTeam === t2 && (G.phase === 'aim' || G.phase === 'charge' || G.phase === 'aiAim')) {
        text(ctx, '◀ to throw', rightX + 58 + C.match.stonesPerEnd * 20 + 4, yy, 11, Pal.gold, 'left', C.fonts.small, 'bold');
      }
    }

    // Small round buttons: sound, pause, help.
    drawIconButton(ctx, 'mute', 1184, 12, 34, G.muted ? '✕' : '♪', G.mouse);
    drawIconButton(ctx, 'pause', 1226, 12, 34, '❚❚', G.mouse);
    drawIconButton(ctx, 'help', 1184, 52, 34, '?', G.mouse);
    drawIconButton(ctx, 'restart', 1226, 52, 34, '↺', G.mouse);
  }

  function drawHammerIcon(ctx, x, y, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.6);
    ctx.fillStyle = color;
    ctx.fillRect(-2, -2, 4, 15);
    U.roundRect(ctx, -9, -10, 18, 9, 2);
    ctx.fill();
    ctx.restore();
  }

  function drawIconButton(ctx, id, x, y, size, glyph, mouse) {
    var hover = mouse && U.inRect(mouse.x, mouse.y, { x: x, y: y, w: size, h: size });
    ctx.fillStyle = hover ? 'rgba(232,196,130,0.3)' : 'rgba(255,255,255,0.1)';
    U.roundRect(ctx, x, y, size, size, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,196,130,0.5)';
    ctx.lineWidth = 1;
    U.roundRect(ctx, x, y, size, size, 8);
    ctx.stroke();
    text(ctx, glyph, x + size / 2, y + size / 2 + 1, 15, Pal.parchment, 'center', C.fonts.small, 'bold');
    buttons.push({ id: id, x: x, y: y, w: size, h: size });
  }

  // ---- bottom control bar ----------------------------------------------
  function drawBottomBar(ctx, G) {
    ctx.fillStyle = Pal.panel;
    ctx.fillRect(0, 656, C.W, 64);
    ctx.fillStyle = 'rgba(232,196,130,0.85)';
    ctx.fillRect(0, 654, C.W, 2);

    var myTurn = G.screen === 'play' && G.turnTeam === 0 &&
      (G.phase === 'aim' || G.phase === 'charge');

    // Shot-call buttons.
    text(ctx, 'CALL', 22, 672, 11, Pal.parchmentDim, 'left', C.fonts.small, 'bold');
    for (var i = 0; i < C.calls.length; i++) {
      var call = C.calls[i];
      var bx = 22 + i * 118;
      var by = 682;
      var bw = 108;
      var bh = 30;
      var selected = G.callIndex === i;
      var hover = G.mouse && U.inRect(G.mouse.x, G.mouse.y, { x: bx, y: by, w: bw, h: bh });
      ctx.fillStyle = selected
        ? 'rgba(232,163,61,0.9)'
        : hover && myTurn
          ? 'rgba(255,255,255,0.18)'
          : 'rgba(255,255,255,0.08)';
      U.roundRect(ctx, bx, by, bw, bh, 8);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffd9a0' : 'rgba(232,196,130,0.45)';
      ctx.lineWidth = selected ? 2 : 1;
      U.roundRect(ctx, bx, by, bw, bh, 8);
      ctx.stroke();
      text(ctx, call.label + '  [' + call.key + ']', bx + bw / 2, by + bh / 2, 14,
        selected ? '#2a1a05' : Pal.parchment, 'center', C.fonts.small, 'bold');
      buttons.push({ id: 'call:' + i, x: bx, y: by, w: bw, h: bh });
    }

    // Curl buttons.
    text(ctx, 'TURN', 392, 672, 11, Pal.parchmentDim, 'left', C.fonts.small, 'bold');
    var curls = [
      { id: 'curl:-1', label: '◀ In [A]', spin: -1 },
      { id: 'curl:1', label: 'Out [D] ▶', spin: 1 },
    ];
    for (var ci = 0; ci < curls.length; ci++) {
      var cx = 392 + ci * 104;
      var selectedCurl = G.spin === curls[ci].spin;
      ctx.fillStyle = selectedCurl ? 'rgba(47,179,168,0.85)' : 'rgba(255,255,255,0.08)';
      U.roundRect(ctx, cx, 682, 96, 30, 8);
      ctx.fill();
      ctx.strokeStyle = selectedCurl ? '#b8f2ec' : 'rgba(232,196,130,0.45)';
      ctx.lineWidth = selectedCurl ? 2 : 1;
      U.roundRect(ctx, cx, 682, 96, 30, 8);
      ctx.stroke();
      text(ctx, curls[ci].label, cx + 48, 697, 13,
        selectedCurl ? '#06231f' : Pal.parchment, 'center', C.fonts.small, 'bold');
      buttons.push({ id: curls[ci].id, x: cx, y: 682, w: 96, h: 30 });
    }

    // Message / hint line, clipped to the space before the weight meter.
    text(ctx, fitLine(ctx, G.message || '', 15, C.fonts.body, 'bold', 404), 612, 676, 15, Pal.parchment, 'left', C.fonts.body, 'bold');
    text(ctx, fitLine(ctx, G.subMessage || '', 12.5, C.fonts.small, null, 404), 612, 700, 12.5, Pal.parchmentDim, 'left', C.fonts.small);

    // Weight meter with guard / draw / takeout zones.
    var mx = 1032;
    var mw = 226;
    text(ctx, 'WEIGHT', mx, 672, 11, Pal.parchmentDim, 'left', C.fonts.small, 'bold');
    var power = G.phase === 'charge'
      ? G.power
      : G.phase === 'aiAim' && G.aiPlan
        ? G.aiPlan.power
        : C.calls[G.callIndex].previewPower;
    var pct = Math.round(power * 100);
    text(ctx, pct + '%', mx + mw, 672, 13, Pal.gold, 'right', C.fonts.small, 'bold');
    // Track.
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    U.roundRect(ctx, mx, 684, mw, 16, 8);
    ctx.fill();
    // Zone ticks.
    var zones = [
      { at: 0.4, label: 'guard' },
      { at: 0.48, label: 'draw' },
      { at: 0.84, label: 'hit' },
    ];
    for (var zi = 0; zi < zones.length; zi++) {
      var zx = mx + zones[zi].at * mw;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(zx, 682);
      ctx.lineTo(zx, 702);
      ctx.stroke();
      text(ctx, zones[zi].label, zx + (zi === 0 ? -12 : zi === 1 ? 12 : 0), 712, 10, Pal.parchmentDim, 'center', C.fonts.small);
    }
    // Fill.
    var grad = ctx.createLinearGradient(mx, 0, mx + mw, 0);
    grad.addColorStop(0, '#2fb3a8');
    grad.addColorStop(0.55, '#e8c482');
    grad.addColorStop(1, '#c23b31');
    ctx.fillStyle = grad;
    if (power > 0.01) {
      U.roundRect(ctx, mx, 684, Math.max(14, mw * power), 16, 8);
      ctx.fill();
    }
    // Needle.
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    var nx = mx + mw * power;
    ctx.moveTo(nx, 680);
    ctx.lineTo(nx - 5, 672);
    ctx.lineTo(nx + 5, 672);
    ctx.closePath();
    ctx.fill();
  }

  // Sweeping prompt while a stone slides.
  function drawSweepPrompt(ctx, G) {
    if (G.phase !== 'slide') return;
    var mine = G.deliveredBy === 0;
    var label;
    if (G.sweeping) label = 'SWEEPING — friction down, line held';
    else if (mine) label = 'Hold SPACE / mouse, or scrub the mouse, to SWEEP';
    else label = G.aiSweeping ? 'Frosthaven sweeps…' : 'Stone running…';
    var w = 430;
    var x = (C.W - w) / 2;
    ctx.fillStyle = G.sweeping ? 'rgba(146,90,20,0.92)' : 'rgba(10,18,38,0.85)';
    U.roundRect(ctx, x, 610, w, 34, 17);
    ctx.fill();
    ctx.strokeStyle = Pal.gold;
    ctx.lineWidth = 1.5;
    U.roundRect(ctx, x, 610, w, 34, 17);
    ctx.stroke();
    text(ctx, label, C.W / 2, 627, 15, '#fff3da', 'center', C.fonts.small, 'bold');
  }

  // ---- overlays ---------------------------------------------------------
  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(7,12,28,0.72)';
    ctx.fillRect(0, 0, C.W, C.H);
    ctx.fillStyle = Pal.panel;
    U.roundRect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = Pal.panelEdge;
    ctx.lineWidth = 2;
    U.roundRect(ctx, x, y, w, h, 16);
    ctx.stroke();
  }

  function bigButton(ctx, G, id, x, y, w, h, label, primary) {
    var hover = G.mouse && U.inRect(G.mouse.x, G.mouse.y, { x: x, y: y, w: w, h: h });
    ctx.fillStyle = primary
      ? hover
        ? '#f0b254'
        : '#e8a33d'
      : hover
        ? 'rgba(255,255,255,0.2)'
        : 'rgba(255,255,255,0.09)';
    U.roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = primary ? '#ffd9a0' : 'rgba(232,196,130,0.55)';
    ctx.lineWidth = 1.5;
    U.roundRect(ctx, x, y, w, h, 10);
    ctx.stroke();
    text(ctx, label, x + w / 2, y + h / 2, 17, primary ? '#2a1a05' : Pal.parchment,
      'center', C.fonts.body, 'bold');
    buttons.push({ id: id, x: x, y: y, w: w, h: h });
  }

  function drawTitle(ctx, G) {
    panel(ctx, 330, 120, 620, 470);
    drawLantern(ctx, 430, 196, 20, '#ffb45e');
    drawLantern(ctx, 850, 196, 20, '#ffb45e');
    text(ctx, 'Lanternlight', 640, 196, 54, Pal.parchment, 'center', C.fonts.title, 'bold');
    text(ctx, 'C U R L I N G   C L U B', 640, 240, 21, Pal.gold, 'center', C.fonts.small, 'bold');
    text(ctx, 'Four ends under the mountain lanterns. You skip Amber;', 640, 282, 16, Pal.parchmentDim, 'center');
    text(ctx, 'the Frosthaven skip throws Teal. Closest to the button counts.', 640, 306, 16, Pal.parchmentDim, 'center');

    text(ctx, 'CHOOSE YOUR OPPONENT', 640, 348, 12, Pal.parchmentDim, 'center', C.fonts.small, 'bold');
    for (var i = 0; i < C.difficulties.length; i++) {
      var d = C.difficulties[i];
      var bx = 408 + i * 156;
      var selected = G.difficultyIndex === i;
      ctx.fillStyle = selected ? 'rgba(47,179,168,0.85)' : 'rgba(255,255,255,0.08)';
      U.roundRect(ctx, bx, 364, 146, 40, 9);
      ctx.fill();
      ctx.strokeStyle = selected ? '#b8f2ec' : 'rgba(232,196,130,0.45)';
      ctx.lineWidth = selected ? 2 : 1;
      U.roundRect(ctx, bx, 364, 146, 40, 9);
      ctx.stroke();
      text(ctx, d.label, bx + 73, 384, 15, selected ? '#06231f' : Pal.parchment, 'center', C.fonts.small, 'bold');
      buttons.push({ id: 'difficulty:' + i, x: bx, y: 364, w: 146, h: 40 });
    }

    bigButton(ctx, G, 'start', 520, 430, 240, 54, 'Take the ice', true);
    bigButton(ctx, G, 'help', 520, 498, 240, 44, 'How to play', false);
    text(ctx, 'Mouse aims · hold to set weight · release to deliver · sweep to carry it home',
      640, 566, 13, Pal.parchmentDim, 'center', C.fonts.small);
  }

  function drawHelp(ctx, G) {
    panel(ctx, 250, 84, 780, 552);
    text(ctx, 'How a match runs', 640, 124, 30, Pal.parchment, 'center', C.fonts.title, 'bold');
    var lines = [
      ['The match', '4 ends, 6 stones per team per end. Teams alternate deliveries;'],
      ['', 'the hammer team throws the last stone of the end.'],
      ['Scoring', 'Only the team with the stone closest to the button scores:'],
      ['', 'one point for each of its stones closer than your best.'],
      ['Hammer', 'The scoring team gives up the hammer. A blank end (nobody'],
      ['', 'scores) keeps the hammer where it is. Tied after 4 ends? Extra end.'],
      ['Aiming', 'Move the mouse to set the line. A / D (or the TURN buttons)'],
      ['', 'choose in-turn or out-turn — the stone bends that way as it slows.'],
      ['Weight', 'Hold mouse or SPACE: the meter sweeps. Release to deliver.'],
      ['', 'Guard weight stops short, draw weight reaches the button,'],
      ['', 'hit weight removes stones. The dotted line previews the shot.'],
      ['Sweeping', 'While your stone slides, hold SPACE / mouse or scrub the'],
      ['', 'mouse fast. Sweeping cuts friction and holds the line straighter.'],
      ['Lines', 'A stone that stops short of the hog line without touching'],
      ['', 'another stone is removed. Stones fully past the back line or'],
      ['', 'across a side line are out. The free guard zone is simplified'],
      ['', 'here: guards may be played on at any time.'],
      ['Calls', 'Keys 1 / 2 / 3 call Draw, Takeout or Guard and move the'],
      ['', 'target marker. P pauses, M mutes, R restarts the match.'],
    ];
    var y = 162;
    for (var i = 0; i < lines.length; i++) {
      if (lines[i][0]) text(ctx, lines[i][0], 300, y, 15, Pal.gold, 'left', C.fonts.small, 'bold');
      text(ctx, lines[i][1], 430, y, 15, Pal.parchment, 'left', C.fonts.body);
      y += 22.5;
    }
    bigButton(ctx, G, 'closeHelp', 545, 576, 190, 44, 'Back to the ice', true);
  }

  function drawMeasure(ctx, G) {
    // Lines from the button to every counting stone, with distances.
    var info = G.measure;
    if (!info) return;
    var order = info.order;
    for (var i = 0; i < order.length; i++) {
      var s = order[i];
      var countingStone = info.scorers.indexOf(s) >= 0;
      ctx.strokeStyle = countingStone ? 'rgba(255,205,90,0.95)' : 'rgba(90,110,135,0.7)';
      ctx.lineWidth = countingStone ? 2.5 : 1.5;
      ctx.setLineDash(countingStone ? [] : [4, 4]);
      ctx.beginPath();
      ctx.moveTo(C.house.x, C.house.y);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
      ctx.setLineDash([]);
      var mx = (C.house.x + s.x) / 2;
      var my = (C.house.y + s.y) / 2 - 12;
      var label = U.cmFromButton(Ph.distToButton(s)) + ' cm';
      ctx.font = font(12, C.fonts.small, 'bold');
      var tw = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(10,18,38,0.88)';
      U.roundRect(ctx, mx - tw / 2, my - 10, tw, 20, 6);
      ctx.fill();
      text(ctx, label, mx, my, 12, countingStone ? '#ffd9a0' : Pal.parchmentDim, 'center', C.fonts.small, 'bold');
    }

    // Verdict panel.
    var w = 520;
    var x = (C.W - w) / 2;
    ctx.fillStyle = Pal.panel;
    U.roundRect(ctx, x, 118, w, 92, 14);
    ctx.fill();
    ctx.strokeStyle = Pal.panelEdge;
    ctx.lineWidth = 2;
    U.roundRect(ctx, x, 118, w, 92, 14);
    ctx.stroke();
    text(ctx, info.headline, C.W / 2, 148, 26, Pal.parchment, 'center', C.fonts.title, 'bold');
    text(ctx, info.detail, C.W / 2, 182, 15, Pal.parchmentDim, 'center', C.fonts.body);
  }

  function drawBanner(ctx, G) {
    if (!G.banner) return;
    var t = U.clamp(G.banner.t / 0.35, 0, 1);
    var scale = 0.9 + 0.1 * U.ease.outBack(t);
    ctx.save();
    ctx.translate(C.W / 2, 300);
    ctx.scale(scale, scale);
    ctx.globalAlpha = Math.min(1, t * 1.6);
    ctx.font = font(46, C.fonts.title, 'bold');
    var w = ctx.measureText(G.banner.title).width + 90;
    ctx.fillStyle = 'rgba(10,18,38,0.9)';
    U.roundRect(ctx, -w / 2, -52, w, 104, 16);
    ctx.fill();
    ctx.strokeStyle = Pal.gold;
    ctx.lineWidth = 2;
    U.roundRect(ctx, -w / 2, -52, w, 104, 16);
    ctx.stroke();
    text(ctx, G.banner.title, 0, -16, 46, Pal.parchment, 'center', C.fonts.title, 'bold');
    text(ctx, G.banner.sub, 0, 24, 17, Pal.parchmentDim, 'center', C.fonts.body);
    ctx.restore();
  }

  function drawResult(ctx, G) {
    panel(ctx, 340, 150, 600, 420);
    var won = G.winner === 0;
    drawLantern(ctx, 470, 232, 18, won ? '#ffb45e' : '#7fb8b2');
    drawLantern(ctx, 810, 232, 18, won ? '#ffb45e' : '#7fb8b2');
    text(ctx, won ? 'The lanterns are yours' : 'Frosthaven takes it', 640, 232, 36,
      Pal.parchment, 'center', C.fonts.title, 'bold');
    text(ctx, 'Amber ' + G.totals[0] + ' — ' + G.totals[1] + ' Teal', 640, 286, 26,
      Pal.gold, 'center', C.fonts.title, 'bold');
    var detail = won
      ? 'A skip\u2019s match: weight read true, line held, house yours.'
      : 'The visiting skip read the ice a touch better tonight.';
    text(ctx, detail, 640, 326, 16, Pal.parchmentDim, 'center');
    // End-by-end recap.
    var recap = [];
    for (var e = 0; e < G.scores[0].length; e++) {
      recap.push((e >= C.match.ends ? 'X' : e + 1) + ': ' + G.scores[0][e] + '–' + G.scores[1][e]);
    }
    text(ctx, 'Ends   ' + recap.join('    '), 640, 366, 15, Pal.parchment, 'center', C.fonts.small);
    text(ctx, 'Stones thrown: ' + G.stats.thrown + '   ·   Takeouts landed: ' + G.stats.takeouts +
      '   ·   Sweep time: ' + U.formatClock(G.stats.sweepSeconds),
      640, 396, 14, Pal.parchmentDim, 'center', C.fonts.small);
    bigButton(ctx, G, 'rematch', 500, 436, 280, 54, 'Rematch', true);
    bigButton(ctx, G, 'toTitle', 500, 502, 280, 44, 'Change opponent', false);
  }

  function drawPause(ctx, G) {
    panel(ctx, 440, 220, 400, 280);
    text(ctx, 'Paused', 640, 282, 36, Pal.parchment, 'center', C.fonts.title, 'bold');
    text(ctx, 'The ice waits. So do the lanterns.', 640, 322, 15, Pal.parchmentDim, 'center');
    bigButton(ctx, G, 'resume', 520, 352, 240, 50, 'Resume', true);
    bigButton(ctx, G, 'restart', 520, 416, 240, 44, 'Restart match', false);
  }

  // ---- one frame ---------------------------------------------------------
  function draw(ctx, G) {
    if (!iceCanvas) buildIce();
    buttons = [];
    ctx.drawImage(iceCanvas, 0, 0);

    // Brush trail under the stones, trails under that.
    drawBrushMarks(ctx, G.brushMarks);
    var countingSet = {};
    if (G.counting && G.counting.stones) {
      for (var ci = 0; ci < G.counting.stones.length; ci++) {
        countingSet[G.counting.stones[ci].id] = true;
      }
    }
    var i;
    for (i = 0; i < G.stones.length; i++) {
      if (G.stones[i].state === 'sliding') drawTrail(ctx, G.stones[i]);
    }
    // Resting stones first, sliding stones on top.
    var ordered = G.stones.slice().sort(function (a, b) {
      return (a.state === 'sliding' ? 1 : 0) - (b.state === 'sliding' ? 1 : 0);
    });
    for (i = 0; i < ordered.length; i++) {
      var s = ordered[i];
      if (s.state === 'removed') continue;
      var alpha = s.state === 'out' ? Math.max(0, 1 - (s.outAge || 0) * 1.4) : 1;
      if (alpha <= 0) continue;
      drawStone(ctx, s, { counting: !!countingSet[s.id], alpha: alpha });
    }

    // The stone waiting in the hack while aiming.
    if (G.screen === 'play' && (G.phase === 'aim' || G.phase === 'charge' || G.phase === 'aiAim')) {
      var waiting = {
        x: C.hack.x,
        y: C.hack.y,
        team: G.turnTeam,
        angle: G.spin * 0.5 + Math.sin(G.time * 2) * 0.04,
        flash: 0,
      };
      drawStone(ctx, waiting, {});
      drawAimGuide(ctx, G);
    }

    drawBrush(ctx, G);
    drawScoreboard(ctx, G);
    drawBottomBar(ctx, G);
    drawSweepPrompt(ctx, G);

    if (G.phase === 'measure') drawMeasure(ctx, G);
    drawBanner(ctx, G);

    if (G.screen === 'title') drawTitle(ctx, G);
    if (G.screen === 'over') drawResult(ctx, G);
    if (G.help) drawHelp(ctx, G);
    else if (G.paused && G.screen === 'play') drawPause(ctx, G);
  }

  return {
    draw: draw,
    get buttons() {
      return buttons;
    },
  };
})();
