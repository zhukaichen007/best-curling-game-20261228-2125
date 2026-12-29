// Ice physics and the rules that fall out of it: friction, curl, collisions,
// stones leaving play, and who is counting.
//
// A stone is a plain object:
//   { id, team, x, y, vx, vy, spin, angle, state, touched, trail, born }
// spin is the turn the skip put on it: -1 curls toward the top of the sheet,
// +1 toward the bottom. state is 'sliding', 'rest', 'out' or 'removed'.
'use strict';

var LC = window.LC || (window.LC = {});

LC.Physics = (function () {
  var C = LC.Config;
  var U = LC.Utils;
  var P = C.physics;
  var nextId = 1;

  function makeStone(team, x, y) {
    return {
      id: nextId++,
      team: team,
      x: x,
      y: y,
      vx: 0,
      vy: 0,
      spin: 1,
      angle: 0,
      state: 'rest',
      touched: false, // has it struck another stone this delivery?
      crossedHog: false,
      trail: [],
      born: 0,
      flash: 0,
    };
  }

  function speedOf(s) {
    return Math.sqrt(s.vx * s.vx + s.vy * s.vy);
  }

  function isMoving(s) {
    return s.state === 'sliding' && speedOf(s) > P.stopSpeed;
  }

  function anyMoving(stones) {
    for (var i = 0; i < stones.length; i++) {
      if (isMoving(stones[i])) return true;
    }
    return false;
  }

  function fastest(stones) {
    var best = 0;
    for (var i = 0; i < stones.length; i++) {
      var v = speedOf(stones[i]);
      if (v > best) best = v;
    }
    return best;
  }

  // Sideways acceleration from the turn. A fast stone runs nearly straight;
  // as it slows the handle bites and the stone bends — the whole art of the
  // game is judging how much bend is left in the last few metres.
  function curlAccel(speed, sweeping) {
    var bite = U.clamp(1.12 - speed / P.curlFullSpeed, 0.06, 1);
    var a = P.curlAccel * bite;
    return sweeping ? a * P.sweepCurlFactor : a;
  }

  function frictionNow(sweeping) {
    return sweeping ? P.friction * P.sweepFrictionFactor : P.friction;
  }

  // Advance one stone by dt. sweptId is the id of the stone being swept, or
  // -1. Returns nothing; collisions are resolved separately.
  function stepStone(s, dt, sweptId) {
    if (s.state !== 'sliding') return;
    var speed = speedOf(s);
    if (speed <= P.stopSpeed) {
      s.vx = 0;
      s.vy = 0;
      s.state = 'rest';
      return;
    }
    var sweeping = s.id === sweptId;
    var ux = s.vx / speed;
    var uy = s.vy / speed;

    // Curl acts across the direction of travel. spin +1 bends the stone
    // toward the bottom of the sheet when travelling left to right, which
    // is the perpendicular (uy, -ux) rotated the other way: (-uy, ux) is
    // the left-hand side, so spin +1 uses (uy, -ux)... in screen coords
    // (y down) travelling +x, spin +1 should push +y, and (uy,-ux) = (0,-1)
    // pushes -y, so the sideways vector is spin * (-uy, ux) with y down
    // giving (0, +1) for spin +1. Correct as written below.
    var ca = curlAccel(speed, sweeping) * s.spin;
    s.vx += -uy * ca * dt;
    s.vy += ux * ca * dt;

    // Friction takes speed off along the line of travel.
    var newSpeed = speedOf(s);
    var decel = frictionNow(sweeping) * dt;
    if (decel >= newSpeed) {
      s.vx = 0;
      s.vy = 0;
      s.state = 'rest';
    } else {
      var k = (newSpeed - decel) / newSpeed;
      s.vx *= k;
      s.vy *= k;
    }

    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.spin * dt * (0.6 + speed / 220);

    if (s.x - C.stoneR > C.lines.hog) s.crossedHog = true;

    // Trail for the renderer: a fading ribbon behind a moving stone.
    s.trail.push({ x: s.x, y: s.y });
    if (s.trail.length > 90) s.trail.shift();
  }

  // Elastic collision between equal masses: exchange the velocity components
  // along the line of centres, keep the tangential parts, lose a little to
  // the restitution. That is what makes a takeout possible — hit it full and
  // the struck stone takes almost all the pace.
  function collidePair(a, b, events) {
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var minD = C.stoneR * 2;
    var d2 = dx * dx + dy * dy;
    if (d2 >= minD * minD || d2 === 0) return;
    var d = Math.sqrt(d2);
    var nx = dx / d;
    var ny = dy / d;

    // Separate overlapping stones so they never stick together.
    var overlap = (minD - d) / 2 + 0.01;
    if (a.state === 'sliding' || b.state === 'sliding') {
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
    }

    var rvx = b.vx - a.vx;
    var rvy = b.vy - a.vy;
    var along = rvx * nx + rvy * ny;
    if (along >= 0) return; // already moving apart

    var impulse = (-(1 + P.restitution) * along) / 2;
    a.vx -= impulse * nx;
    a.vy -= impulse * ny;
    b.vx += impulse * nx;
    b.vy += impulse * ny;

    if (a.state === 'rest' && speedOf(a) > P.stopSpeed) a.state = 'sliding';
    if (b.state === 'rest' && speedOf(b) > P.stopSpeed) b.state = 'sliding';
    a.touched = true;
    b.touched = true;
    a.flash = 1;
    b.flash = 1;
    // A struck stone picks up a whisper of turn from the hit.
    b.spin = b.spin * 0.7 + (a.spin * 0.3);
    if (events) {
      events.push({
        type: 'clack',
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        strength: U.clamp(Math.abs(along) / 420, 0.05, 1),
      });
    }
  }

  // Stones that have fully left the playing surface are out of the end:
  // past the back line, or across either side line. A stone still touching
  // the line is still alive, as on a real sheet.
  function checkOut(s, events) {
    if (s.state === 'out' || s.state === 'removed') return;
    var r = C.stoneR;
    var gone =
      s.x - r > C.lines.back ||
      s.y + r < C.sheet.top ||
      s.y - r > C.sheet.bottom ||
      s.x + r < C.sheet.left;
    if (gone) {
      s.state = 'out';
      s.vx = 0;
      s.vy = 0;
      if (events) events.push({ type: 'out', stone: s });
    }
  }

  // Step the whole sheet. Sub-stepped so a firm takeout cannot tunnel
  // through a resting stone between frames.
  function stepWorld(stones, dt, sweptId, events) {
    var steps = Math.max(1, Math.ceil(dt / (1 / 240)));
    var h = dt / steps;
    for (var n = 0; n < steps; n++) {
      var i, j;
      for (i = 0; i < stones.length; i++) stepStone(stones[i], h, sweptId);
      for (i = 0; i < stones.length; i++) {
        for (j = i + 1; j < stones.length; j++) {
          var a = stones[i];
          var b = stones[j];
          if (a.state === 'out' || a.state === 'removed') continue;
          if (b.state === 'out' || b.state === 'removed') continue;
          if (a.state === 'rest' && b.state === 'rest') continue;
          collidePair(a, b, events);
        }
      }
      for (i = 0; i < stones.length; i++) checkOut(stones[i], events);
    }
    for (var k = 0; k < stones.length; k++) {
      var s = stones[k];
      if (s.state === 'sliding' && speedOf(s) <= P.stopSpeed) {
        s.vx = 0;
        s.vy = 0;
        s.state = 'rest';
      }
      if (s.flash > 0) s.flash = Math.max(0, s.flash - dt * 3);
      if (s.state === 'rest' && s.trail.length) {
        s.trail.splice(0, Math.ceil(s.trail.length / 6));
      }
    }
  }

  // After everything stops: a delivered stone that never crossed the hog
  // line and never touched another stone is burned and removed. Stones it
  // disturbed stay where they lie.
  function settleDelivery(stones, delivered, events) {
    var burned = false;
    if (
      delivered &&
      delivered.state !== 'out' &&
      !delivered.crossedHog &&
      !delivered.touched
    ) {
      delivered.state = 'removed';
      burned = true;
      if (events) events.push({ type: 'burned', stone: delivered });
    }
    // Any other stone knocked short of the hog line stays: only the
    // delivered stone is assessed by the hog rule.
    return burned;
  }

  function liveStones(stones) {
    return stones.filter(function (s) {
      return s.state === 'rest' || s.state === 'sliding';
    });
  }

  function distToButton(s) {
    return U.dist(s.x, s.y, C.house.x, C.house.y);
  }

  // A stone counts if any part of it touches the house.
  function inHouse(s) {
    return distToButton(s) - C.stoneR <= C.rings[0];
  }

  // Who is counting right now, and how many. The team with the closest
  // stone in the house scores one for each of its stones closer than the
  // other team's best. Returns { team: -1|0|1, count, stones: [...] }.
  function counting(stones) {
    var inPlay = liveStones(stones).filter(inHouse);
    if (!inPlay.length) return { team: -1, count: 0, stones: [] };
    inPlay.sort(function (a, b) {
      return distToButton(a) - distToButton(b);
    });
    var leadTeam = inPlay[0].team;
    var oppBest = Infinity;
    var i;
    for (i = 0; i < inPlay.length; i++) {
      if (inPlay[i].team !== leadTeam) {
        oppBest = distToButton(inPlay[i]);
        break;
      }
    }
    var scorers = inPlay.filter(function (s) {
      return s.team === leadTeam && distToButton(s) < oppBest;
    });
    return { team: leadTeam, count: scorers.length, stones: scorers };
  }

  // Every house stone sorted by distance, for the measurement callout.
  function houseOrder(stones) {
    return liveStones(stones)
      .filter(inHouse)
      .sort(function (a, b) {
        return distToButton(a) - distToButton(b);
      });
  }

  // Simulate a delivery without touching the real sheet: the aiming guide.
  // Returns the path points, where the ghost stone would stop, and the first
  // stone it would meet (with the ghost's position at contact).
  function predict(stones, x, y, angle, speed, spin) {
    var ghost = makeStone(-1, x, y);
    ghost.vx = Math.cos(angle) * speed;
    ghost.vy = Math.sin(angle) * speed;
    ghost.spin = spin;
    ghost.state = 'sliding';
    var points = [{ x: x, y: y }];
    var contact = null;
    var dt = 1 / 120;
    var guard = 0;
    while (ghost.state === 'sliding' && guard < 120 * 14) {
      guard++;
      stepStone(ghost, dt, -1);
      ghost.trail.length = 0;
      if (guard % 4 === 0) points.push({ x: ghost.x, y: ghost.y });
      for (var i = 0; i < stones.length; i++) {
        var s = stones[i];
        if (s.state === 'out' || s.state === 'removed') continue;
        if (U.dist(ghost.x, ghost.y, s.x, s.y) < C.stoneR * 2) {
          contact = { stone: s, x: ghost.x, y: ghost.y, speed: speedOf(ghost) };
          break;
        }
      }
      if (contact) break;
      if (ghost.x - C.stoneR > C.lines.back) break;
      if (ghost.y + C.stoneR < C.sheet.top || ghost.y - C.stoneR > C.sheet.bottom) break;
    }
    points.push({ x: ghost.x, y: ghost.y });
    return { points: points, stop: { x: ghost.x, y: ghost.y }, contact: contact };
  }

  // Release speed for a power-meter value, and back.
  function speedForPower(power) {
    return C.weight.minSpeed + (C.weight.maxSpeed - C.weight.minSpeed) * U.clamp(power, 0, 1);
  }
  function powerForSpeed(speed) {
    return U.clamp(
      (speed - C.weight.minSpeed) / (C.weight.maxSpeed - C.weight.minSpeed),
      0,
      1
    );
  }

  // The release speed that stops a stone at a given x if thrown straight
  // with no curl surprises: v = sqrt(2 a d). The skip's starting point for
  // every call; curl and sweeping adjust from there.
  function speedToReach(fromX, toX) {
    var d = Math.max(0, toX - fromX);
    return Math.sqrt(2 * P.friction * d);
  }

  return {
    makeStone: makeStone,
    speedOf: speedOf,
    isMoving: isMoving,
    anyMoving: anyMoving,
    fastest: fastest,
    curlAccel: curlAccel,
    stepWorld: stepWorld,
    settleDelivery: settleDelivery,
    liveStones: liveStones,
    distToButton: distToButton,
    inHouse: inHouse,
    counting: counting,
    houseOrder: houseOrder,
    predict: predict,
    speedForPower: speedForPower,
    powerForSpeed: powerForSpeed,
    speedToReach: speedToReach,
  };
})();
