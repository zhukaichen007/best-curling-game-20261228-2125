// The visiting skip. She reads the house the way a skip does — who is
// counting, what is guarded, how many stones are left — picks a call
// (draw, takeout or guard), then finds the line and weight for it by
// simulating candidate deliveries on the same physics the player faces.
// Difficulty is execution error layered on top of that plan, so a stronger
// skip is not playing a different game, just throwing it truer.
'use strict';

var LC = window.LC || (window.LC = {});

LC.AI = (function () {
  var C = LC.Config;
  var U = LC.Utils;
  var Ph = LC.Physics;

  // Stones of each team that sit in front of the house, shielding what is
  // behind them. A guard only matters if it is roughly on the centre line.
  function guardsFor(stones, team) {
    return Ph.liveStones(stones).filter(function (s) {
      return (
        s.team === team &&
        s.x > C.lines.hog &&
        s.x < C.house.x - C.rings[0] + 10 &&
        Math.abs(s.y - C.house.y) < 78
      );
    });
  }

  // Is there a clear lane to strike this stone? A guard sitting on the line
  // from the hack to the target makes the takeout a low-percentage throw.
  function laneBlocked(stones, target) {
    var live = Ph.liveStones(stones);
    for (var i = 0; i < live.length; i++) {
      var s = live[i];
      if (s === target) continue;
      if (s.x >= target.x - 6) continue;
      // Distance from s to the segment hack -> target.
      var ax = C.hack.x;
      var ay = C.hack.y;
      var bx = target.x;
      var by = target.y;
      var dx = bx - ax;
      var dy = by - ay;
      var len2 = dx * dx + dy * dy;
      var t = ((s.x - ax) * dx + (s.y - ay) * dy) / len2;
      if (t < 0.15 || t > 0.98) continue;
      var px = ax + dx * t;
      var py = ay + dy * t;
      if (U.dist(s.x, s.y, px, py) < C.stoneR * 1.7) return s;
    }
    return null;
  }

  // Choose the call. ctx: { stones, team, hammerTeam, thrownByTeam,
  // stonesLeftMine, stonesLeftTheirs, endIndex, scoreDiff }
  // scoreDiff is my total minus theirs, for late-match appetite.
  function chooseCall(ctx) {
    var stones = ctx.stones;
    var me = ctx.team;
    var count = Ph.counting(stones);
    var myGuards = guardsFor(stones, me);
    var lastStone = ctx.stonesLeftMine === 1;
    var haveHammer = ctx.hammerTeam === me;

    // Nobody counting yet: build the house. With hammer, a centre guard
    // early invites a steal attempt we can answer; without, draw first.
    if (count.team === -1) {
      if (ctx.thrownByTeam === 0 && haveHammer && ctx.stonesLeftTheirs > 3) {
        return { call: 'guard', reason: 'Centre guard to start the end' };
      }
      return { call: 'draw', reason: 'Draw to the button' };
    }

    if (count.team !== me) {
      // They are counting. Their best stone is the problem.
      var target = count.stones.length ? Ph.houseOrder(stones)[0] : null;
      var blocker = target ? laneBlocked(stones, target) : null;
      if (target && !blocker) {
        return { call: 'takeout', target: target, reason: 'Remove their counting stone' };
      }
      if (target && blocker && blocker.team !== me) {
        // Guarded counting stone: peel the guard if it is late, else draw
        // around it and try to out-count.
        if (ctx.stonesLeftMine <= 2) {
          return { call: 'takeout', target: blocker, reason: 'Peel the guard away' };
        }
        return { call: 'draw', reason: 'Draw around the guard' };
      }
      return { call: 'draw', reason: 'Draw in and out-count them' };
    }

    // We are counting. Protect it, then grow it.
    if (myGuards.length === 0 && !lastStone && ctx.stonesLeftTheirs >= 2) {
      return { call: 'guard', reason: 'Guard the counting stone' };
    }
    if (count.count === 1 && ctx.stonesLeftTheirs >= 1 && !lastStone) {
      return { call: 'draw', reason: 'Draw for a second counter' };
    }
    if (lastStone && haveHammer && count.count >= 1) {
      // Already scoring with the hammer stone in hand: the safest throw
      // that keeps the point is a draw that cannot hurt us.
      return { call: 'draw', reason: 'Hammer draw to close the end' };
    }
    return { call: 'draw', reason: 'Draw another into the house' };
  }

  // Where a draw or guard should finish. Draws aim a little past the button
  // or tucked beside our own counter; guards sit on the centre line in
  // front of the house.
  function targetPoint(ctx, call) {
    var stones = ctx.stones;
    var count = Ph.counting(stones);
    if (call === 'guard') {
      // Slightly offset so the guard covers the counting stone's lane.
      var coverY = C.house.y;
      if (count.team === ctx.team && count.stones.length) {
        coverY = U.lerp(C.house.y, count.stones[0].y, 0.55);
      }
      return { x: C.house.x - C.rings[0] - 52, y: coverY };
    }
    // Draw: if they count, finish closer than their best; if we count,
    // finish beside our best without knocking it.
    if (count.team !== -1 && count.team !== ctx.team && count.stones.length) {
      var theirs = Ph.houseOrder(stones)[0];
      return {
        x: U.clamp(theirs.x - 6, C.house.x - 60, C.house.x + 40),
        y: U.clamp(theirs.y + (theirs.y < C.house.y ? 34 : -34), C.house.y - 70, C.house.y + 70),
      };
    }
    if (count.team === ctx.team && count.stones.length) {
      var ours = count.stones[0];
      return {
        x: U.clamp(ours.x + 30, C.house.x - 50, C.house.x + 78),
        y: U.clamp(ours.y + (ours.y < C.house.y ? 40 : -40), C.house.y - 78, C.house.y + 78),
      };
    }
    return { x: C.house.x + 8, y: C.house.y };
  }

  // Find line and weight by trying candidate deliveries against the real
  // physics. For a draw/guard the score is how close the ghost stops to the
  // target (with a penalty for clipping another stone); for a takeout it is
  // whether the ghost meets the target stone, and how squarely.
  function solveDelivery(ctx, call, target, targetStone) {
    var stones = ctx.stones;
    var best = null;
    var spins = [-1, 1];
    for (var si = 0; si < spins.length; si++) {
      var spin = spins[si];
      for (var ai = -12; ai <= 12; ai++) {
        var angle = ai * 0.007;
        for (var wi = 0; wi <= 8; wi++) {
          var speed;
          if (call === 'takeout') {
            speed = 415 + wi * 17;
          } else if (call === 'guard') {
            speed = Ph.speedToReach(C.hack.x, target.x) - 24 + wi * 6;
          } else {
            speed = Ph.speedToReach(C.hack.x, target.x) - 26 + wi * 6.5;
          }
          var sim = Ph.predict(stones, C.hack.x, C.hack.y, angle, speed, spin);
          var score;
          if (call === 'takeout') {
            if (!sim.contact || sim.contact.stone !== targetStone) {
              score = 4000 + U.dist(sim.stop.x, sim.stop.y, targetStone.x, targetStone.y);
            } else {
              // Square contact: ghost centre level with target centre.
              var offset = Math.abs(sim.contact.y - targetStone.y);
              score = offset * 6 + Math.abs(sim.contact.speed - 285) * 0.16;
            }
          } else {
            score = U.dist(sim.stop.x, sim.stop.y, target.x, target.y);
            if (sim.contact) score += 260; // clipping a stone ruins a draw
            if (sim.stop.x - C.stoneR <= C.lines.hog) score += 600;
          }
          if (!best || score < best.score) {
            best = { angle: angle, speed: speed, spin: spin, score: score };
          }
        }
      }
    }
    return best;
  }

  // Full plan for one AI delivery, execution error included.
  // difficulty: an entry from Config.difficulties. rng: Utils rng.
  function plan(ctx, difficulty, rng) {
    var choice = chooseCall(ctx);
    var target = choice.target
      ? { x: choice.target.x, y: choice.target.y }
      : targetPoint(ctx, choice.call);
    var solved = solveDelivery(ctx, choice.call, target, choice.target || null);

    var angle = solved.angle + rng.gauss(difficulty.angleError);
    var speed = solved.speed * (1 + rng.gauss(difficulty.speedError));
    speed = U.clamp(speed, C.weight.minSpeed, C.weight.maxSpeed);

    // Sweeping plan: sweep a draw that is dying short, never sweep a
    // takeout (it is already travelling), sometimes sweep a guard.
    var willSweep =
      choice.call === 'draw'
        ? rng.next() < difficulty.sweepSkill
        : choice.call === 'guard'
          ? rng.next() < difficulty.sweepSkill * 0.6
          : false;

    return {
      call: choice.call,
      reason: choice.reason,
      angle: angle,
      speed: speed,
      power: Ph.powerForSpeed(speed),
      spin: solved.spin,
      target: target,
      targetStone: choice.target || null,
      willSweep: willSweep,
    };
  }

  // A one-line hint for the player, from the same reading of the house.
  // Shown under the shot-call buttons so the calls teach themselves.
  function hintFor(ctx) {
    var choice = chooseCall(ctx);
    var count = Ph.counting(ctx.stones);
    if (count.team === -1) return 'House is empty — a draw to the button sets the end.';
    if (count.team === ctx.team) {
      return (
        'You are counting ' + count.count + '. ' +
        (choice.call === 'guard'
          ? 'A guard shields it from their takeout.'
          : 'Another draw builds the score.')
      );
    }
    return (
      'They are counting ' + count.count + '. ' +
      (choice.call === 'takeout'
        ? 'A takeout on their best stone clears the house.'
        : 'Draw in closer than their best stone.')
    );
  }

  return {
    chooseCall: chooseCall,
    targetPoint: targetPoint,
    solveDelivery: solveDelivery,
    plan: plan,
    hintFor: hintFor,
    guardsFor: guardsFor,
    laneBlocked: laneBlocked,
  };
})();
