// Lanternlight Curling Club — match state and the turn machine.
//
// Screens: title -> play -> over (rematch returns to play).
// Phases inside play:
//   aim     the player lines up the shot (mouse, turn, call)
//   charge  weight meter sweeping while the button is held
//   aiAim   the visiting skip lines up, guide showing her intent
//   slide   stones are moving; sweeping is live
//   measure end finished, distances from the button on show
//   interlude  a short banner between ends
'use strict';

var LC = window.LC || (window.LC = {});

LC.Game = (function () {
  var C = LC.Config;
  var U = LC.Utils;
  var Ph = LC.Physics;
  var Ai = LC.AI;
  var Au = LC.Audio;

  var G = {
    screen: 'title',
    phase: 'aim',
    time: 0,
    stones: [],
    endIndex: 0,
    hammer: 0,
    scores: [[], []],
    totals: [0, 0],
    thrown: [0, 0],
    deliveries: 0,
    turnTeam: 0,
    aimAngle: 0,
    spin: 1,
    callIndex: 0,
    power: 0,
    chargeT: 0,
    chargeDir: 1,
    aiPlan: null,
    aiAimT: 0,
    delivered: null,
    deliveredBy: 0,
    sweeping: false,
    aiSweeping: false,
    brush: { visible: false, x: 0, y: 0, angle: 0, lean: 0, team: 0 },
    brushMarks: [],
    brushMarkT: 0,
    counting: { team: -1, count: 0, stones: [] },
    measure: null,
    measureT: 0,
    pendingScore: null,
    banner: null,
    bannerNext: null,
    message: '',
    subMessage: '',
    difficultyIndex: 1,
    difficultyLabel: C.difficulties[1].label,
    paused: false,
    help: false,
    muted: false,
    winner: -1,
    stats: { thrown: 0, takeouts: 0, sweepSeconds: 0 },
    mouse: { x: C.W / 2, y: C.H / 2 },
    frozen: false,
    rng: U.makeRng((Date.now() % 2147483647) || 7),
    houseBefore: [],
  };

  var statusEl = null;

  function announce(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  function difficulty() {
    return C.difficulties[G.difficultyIndex];
  }

  function setMessage(main, sub) {
    G.message = main;
    G.subMessage = sub || '';
    announce(main + (sub ? ' ' + sub : ''));
  }

  // ---- match flow -------------------------------------------------------

  function newMatch() {
    G.scores = [[], []];
    G.totals = [0, 0];
    G.endIndex = 0;
    G.hammer = 0; // the home club opens with the hammer
    G.winner = -1;
    G.stats = { thrown: 0, takeouts: 0, sweepSeconds: 0 };
    G.difficultyLabel = difficulty().label;
    G.screen = 'play';
    G.paused = false;
    G.help = false;
    startEnd();
    showBanner(
      U.endName(0, C.match.ends),
      'You hold the hammer — Frosthaven throws first.'
    );
  }

  function startEnd() {
    G.stones = [];
    G.thrown = [0, 0];
    G.deliveries = 0;
    G.delivered = null;
    G.brushMarks = [];
    G.measure = null;
    G.pendingScore = null;
    G.counting = { team: -1, count: 0, stones: [] };
    beginTurn();
  }

  function firstThrower() {
    return 1 - G.hammer;
  }

  function beginTurn() {
    var total = C.match.stonesPerEnd * 2;
    if (G.deliveries >= total) {
      beginMeasure();
      return;
    }
    G.turnTeam = G.deliveries % 2 === 0 ? firstThrower() : G.hammer;
    G.delivered = null;
    G.sweeping = false;
    G.aiSweeping = false;
    G.brush.visible = false;
    G.counting = Ph.counting(G.stones);

    if (G.turnTeam === 0) {
      G.phase = 'aim';
      G.aimAngle = 0;
      G.power = C.calls[G.callIndex].previewPower;
      var hint = Ai.hintFor(aiContext(0));
      setMessage(
        'Your stone — ' + stonesLeftText(0),
        hint + ' Aim with the mouse, hold to set weight.'
      );
    } else {
      G.phase = 'aiAim';
      G.aiAimT = 0;
      G.aiPlan = Ai.plan(aiContext(1), difficulty(), G.rng);
      G.callIndex = callIndexOf(G.aiPlan.call);
      G.spin = G.aiPlan.spin;
      setMessage(
        'Frosthaven to throw — ' + stonesLeftText(1),
        'Their skip calls ' + G.aiPlan.call + ': ' + G.aiPlan.reason.toLowerCase() + '.'
      );
    }
  }

  function stonesLeftText(team) {
    var left = C.match.stonesPerEnd - G.thrown[team];
    return left + (left === 1 ? ' stone' : ' stones') + ' left this end';
  }

  function callIndexOf(id) {
    for (var i = 0; i < C.calls.length; i++) {
      if (C.calls[i].id === id) return i;
    }
    return 0;
  }

  function aiContext(team) {
    return {
      stones: G.stones,
      team: team,
      hammerTeam: G.hammer,
      thrownByTeam: G.thrown[team],
      stonesLeftMine: C.match.stonesPerEnd - G.thrown[team],
      stonesLeftTheirs: C.match.stonesPerEnd - G.thrown[1 - team],
      endIndex: G.endIndex,
      scoreDiff: G.totals[team] - G.totals[1 - team],
    };
  }

  function showBanner(title, sub, next) {
    G.banner = { title: title, sub: sub, t: 0 };
    G.bannerNext = next || null;
  }

  // ---- delivery ---------------------------------------------------------

  function deliver(team, angle, speed, spin) {
    var stone = Ph.makeStone(team, C.hack.x, C.hack.y);
    stone.vx = Math.cos(angle) * speed;
    stone.vy = Math.sin(angle) * speed;
    stone.spin = spin;
    stone.state = 'sliding';
    stone.born = G.time;
    G.stones.push(stone);
    G.delivered = stone;
    G.deliveredBy = team;
    G.thrown[team]++;
    G.deliveries++;
    G.phase = 'slide';
    G.sweeping = false;
    G.aiSweeping = false;
    // Remember which opponent stones were in the house, for the takeout tally.
    G.houseBefore = Ph.liveStones(G.stones).filter(function (s) {
      return s.team !== team && Ph.inHouse(s);
    });
    Au.release();
    if (team === 0) {
      G.stats.thrown++;
      setMessage('Stone away — sweep it home', 'Hold SPACE / mouse or scrub the mouse to sweep.');
    } else {
      setMessage('Frosthaven delivers', G.aiPlan ? G.aiPlan.reason + '.' : '');
    }
    return stone;
  }

  function playerDeliver() {
    var speed = Ph.speedForPower(G.power);
    deliver(0, G.aimAngle, speed, G.spin);
  }

  function aiDeliver() {
    var plan = G.aiPlan;
    deliver(1, plan.angle, plan.speed, plan.spin);
  }

  function onSlideSettled() {
    var events = [];
    var burned = Ph.settleDelivery(G.stones, G.delivered, events);
    // Fade out stones that left play.
    G.stones.forEach(function (s) {
      if (s.state === 'out' && s.outAge === undefined) s.outAge = 0;
    });
    if (G.deliveredBy === 0) {
      var removed = G.houseBefore.filter(function (s) {
        return s.state === 'out' || s.state === 'removed' || !Ph.inHouse(s);
      });
      G.stats.takeouts += removed.length;
    }
    G.counting = Ph.counting(G.stones);
    G.brush.visible = false;
    G.sweeping = false;
    G.aiSweeping = false;
    Au.silenceBeds();

    if (burned) {
      Au.hogBurn();
      setMessage(
        'Burned stone — short of the hog line',
        'It touched nothing, so it comes off. Give it a touch more weight.'
      );
      // A short pause so the player sees why, then the next turn.
      G.phase = 'interlude';
      G.banner = null;
      G.bannerNext = 'nextTurn';
      G.interludeT = 1.5;
      return;
    }
    beginTurn();
  }

  // ---- end scoring ------------------------------------------------------

  function beginMeasure() {
    G.phase = 'measure';
    G.measureT = 0;
    var count = Ph.counting(G.stones);
    var order = Ph.houseOrder(G.stones);
    G.counting = count;
    var headline;
    var detail;
    if (count.team === -1) {
      headline = 'Blank end';
      detail = 'No stone in the house. The hammer stays with ' +
        C.teams[G.hammer].name + '.';
    } else {
      headline = C.teams[count.team].name + ' scores ' + count.count;
      var best = order[0];
      detail = 'Closest stone ' + U.cmFromButton(Ph.distToButton(best)) +
        ' cm from the button. Hammer passes to ' + C.teams[1 - count.team].name + '.';
    }
    G.measure = {
      order: order,
      scorers: count.stones,
      headline: headline,
      detail: detail,
    };
    G.pendingScore = count;
    setMessage(headline, detail);
    if (count.team === 0) Au.scoreChime(count.count);
    else if (count.team === -1) Au.blankEnd();
    else Au.blankEnd();
  }

  function applyScoreAndAdvance() {
    var count = G.pendingScore;
    var a = count.team === 0 ? count.count : 0;
    var b = count.team === 1 ? count.count : 0;
    G.scores[0][G.endIndex] = a;
    G.scores[1][G.endIndex] = b;
    G.totals[0] += a;
    G.totals[1] += b;
    if (count.team >= 0) G.hammer = 1 - count.team;
    G.measure = null;
    G.pendingScore = null;

    var regulationDone = G.endIndex + 1 >= C.match.ends;
    if (regulationDone && G.totals[0] !== G.totals[1]) {
      finishMatch();
      return;
    }
    G.endIndex++;
    var extra = G.endIndex >= C.match.ends;
    startEnd();
    showBanner(
      extra ? 'Extra end' : U.endName(G.endIndex, C.match.ends),
      'Amber ' + G.totals[0] + ' — ' + G.totals[1] + ' Teal · ' +
        C.teams[G.hammer].name + ' holds the hammer.'
    );
  }

  function finishMatch() {
    G.screen = 'over';
    G.phase = 'aim';
    G.winner = G.totals[0] > G.totals[1] ? 0 : 1;
    G.brush.visible = false;
    Au.silenceBeds();
    if (G.winner === 0) Au.winFanfare();
    else Au.loseTone();
    setMessage(
      G.winner === 0 ? 'Match to Amber' : 'Match to Teal',
      'Final: Amber ' + G.totals[0] + ' — ' + G.totals[1] + ' Teal.'
    );
    announce(G.message + ' ' + G.subMessage);
  }

  // ---- per-frame update -------------------------------------------------

  function update(dt) {
    G.time += dt;
    LC.Input.decayScrub(dt);
    G.mouse.x = LC.Input.pointer.x;
    G.mouse.y = LC.Input.pointer.y;

    // Brush marks fade.
    for (var i = G.brushMarks.length - 1; i >= 0; i--) {
      G.brushMarks[i].alpha -= dt * 0.22;
      if (G.brushMarks[i].alpha <= 0) G.brushMarks.splice(i, 1);
    }
    G.stones.forEach(function (s) {
      if (s.state === 'out') s.outAge = (s.outAge || 0) + dt;
    });

    if (G.banner) {
      G.banner.t += dt;
      if (G.banner.t > 2.4) G.banner = null;
    }
    if (G.screen !== 'play' || G.paused || G.help) return;

    if (G.phase === 'charge') {
      G.chargeT += (dt / C.weight.chargeSeconds) * G.chargeDir;
      if (G.chargeT >= 1) {
        G.chargeT = 1;
        G.chargeDir = -1;
      } else if (G.chargeT <= 0) {
        G.chargeT = 0;
        G.chargeDir = 1;
      }
      G.power = G.chargeT;
    } else if (G.phase === 'aiAim') {
      G.aiAimT += dt;
      if (G.aiAimT >= 1.35) aiDeliver();
    } else if (G.phase === 'slide') {
      updateSlide(dt);
    } else if (G.phase === 'measure') {
      G.measureT += dt;
      if (G.measureT >= 3.8) applyScoreAndAdvance();
    } else if (G.phase === 'interlude') {
      G.interludeT -= dt;
      if (G.interludeT <= 0) {
        if (G.bannerNext === 'nextTurn') beginTurn();
        G.bannerNext = null;
      }
    }
  }

  function updateSlide(dt) {
    var stone = G.delivered;
    var wantSweep = false;

    if (G.deliveredBy === 0) {
      wantSweep =
        LC.Input.isDown(' ') ||
        LC.Input.pointer.down ||
        LC.Input.pointer.scrub > 900;
      G.sweeping = wantSweep && stone && Ph.isMoving(stone);
      if (G.sweeping) G.stats.sweepSeconds += dt;
    } else {
      // Their sweepers work a draw that is losing pace in the second half
      // of the sheet; a takeout is left to run.
      var plan = G.aiPlan;
      G.aiSweeping = !!(
        plan &&
        plan.willSweep &&
        stone &&
        Ph.isMoving(stone) &&
        stone.x > 520 &&
        Ph.speedOf(stone) < 330
      );
      wantSweep = G.aiSweeping;
      G.sweeping = G.aiSweeping;
    }

    var sweptId = wantSweep && stone && Ph.isMoving(stone) ? stone.id : -1;
    var events = [];
    Ph.stepWorld(G.stones, dt, sweptId, events);
    for (var i = 0; i < events.length; i++) {
      if (events[i].type === 'clack') Au.clack(events[i].strength);
    }

    G.counting = Ph.counting(G.stones);
    updateBrush(dt, stone, wantSweep);
    Au.updateBeds(Ph.fastest(G.stones), wantSweep);

    if (!Ph.anyMoving(G.stones)) {
      // Let trails settle for a beat before the next turn.
      G.settleT = (G.settleT || 0) + dt;
      if (G.settleT > 0.45) {
        G.settleT = 0;
        onSlideSettled();
      }
    } else {
      G.settleT = 0;
    }
  }

  function updateBrush(dt, stone, sweeping) {
    if (!stone || !Ph.isMoving(stone) || !sweeping) {
      G.brush.visible = false;
      return;
    }
    var speed = Ph.speedOf(stone);
    var ux = stone.vx / speed;
    var uy = stone.vy / speed;
    var sway = Math.sin(G.time * 21) * 15;
    var front = C.stoneR + 15;
    G.brush.x = stone.x + ux * front - uy * sway;
    G.brush.y = stone.y + uy * front + ux * sway;
    G.brush.angle = Math.atan2(uy, ux) + Math.PI / 2 + Math.cos(G.time * 21) * 0.22;
    G.brush.lean = Math.cos(G.time * 21);
    G.brush.team = G.deliveredBy;
    G.brush.visible = true;

    G.brushMarkT -= dt;
    if (G.brushMarkT <= 0) {
      G.brushMarkT = 0.045;
      G.brushMarks.push({
        x: G.brush.x,
        y: G.brush.y,
        angle: G.brush.angle,
        alpha: 0.95,
      });
      if (G.brushMarks.length > 220) G.brushMarks.shift();
    }
  }

  // ---- input handlers (called by input.js) ------------------------------

  function onPointerMove(x, y) {
    G.mouse.x = x;
    G.mouse.y = y;
    if (G.screen === 'play' && G.turnTeam === 0 &&
        (G.phase === 'aim' || G.phase === 'charge') && x > C.hack.x + 30) {
      var angle = Math.atan2(y - C.hack.y, x - C.hack.x);
      G.aimAngle = U.clamp(angle, -C.physics.maxAimAngle, C.physics.maxAimAngle);
    }
  }

  function onPress(x, y) {
    if (G.screen !== 'play' || G.paused || G.help) return;
    if (G.turnTeam === 0 && G.phase === 'aim') {
      G.phase = 'charge';
      G.chargeT = 0;
      G.chargeDir = 1;
      G.power = 0;
      setMessage('Setting the weight…', 'Release to deliver. Guard low, draw middle, hit high.');
    }
  }

  function onRelease(x, y) {
    if (G.screen !== 'play' || G.paused || G.help) return;
    if (G.turnTeam === 0 && G.phase === 'charge') {
      playerDeliver();
    }
  }

  function setCall(index) {
    if (index < 0 || index >= C.calls.length) return;
    G.callIndex = index;
    var call = C.calls[index];
    if (G.phase === 'aim') G.power = call.previewPower;
    Au.callChange();
    if (G.screen === 'play' && G.turnTeam === 0 && G.phase === 'aim') {
      setMessage('Call: ' + call.label, call.blurb + ' ' + Ai.hintFor(aiContext(0)));
    }
  }

  function setSpin(spin) {
    G.spin = spin;
    Au.click();
    if (G.screen === 'play' && G.turnTeam === 0 && G.phase === 'aim') {
      setMessage(
        spin < 0 ? 'In-turn — bends up the sheet' : 'Out-turn — bends down the sheet',
        'The dotted line shows the bend. Sweeping holds it straighter.'
      );
    }
  }

  function onKey(key, down) {
    if (!down) {
      if (key === ' ' && G.screen === 'play' && G.turnTeam === 0 && G.phase === 'charge') {
        playerDeliver();
      }
      return;
    }
    if (key === 'm') {
      toggleMute();
      return;
    }
    if (key === 'h' || key === '?') {
      G.help = !G.help;
      return;
    }
    if (key === 'escape') {
      if (G.help) G.help = false;
      else if (G.screen === 'play') G.paused = !G.paused;
      return;
    }
    if (key === 'p' && G.screen === 'play') {
      G.paused = !G.paused;
      return;
    }
    if (G.help) return;

    if (G.screen === 'title') {
      if (key === 'enter' || key === ' ') newMatch();
      if (key === '1') G.difficultyIndex = 0;
      if (key === '2') G.difficultyIndex = 1;
      if (key === '3') G.difficultyIndex = 2;
      G.difficultyLabel = difficulty().label;
      return;
    }
    if (G.screen === 'over') {
      if (key === 'enter' || key === 'r' || key === ' ') newMatch();
      return;
    }
    if (G.paused) {
      if (key === 'r') newMatch();
      return;
    }
    // In play.
    if (key === 'r') {
      newMatch();
      return;
    }
    if (G.turnTeam !== 0) return;
    if (key === 'a' || key === 'arrowleft') setSpin(-1);
    else if (key === 'd' || key === 'arrowright') setSpin(1);
    else if (key === '1') setCall(0);
    else if (key === '2') setCall(1);
    else if (key === '3') setCall(2);
    else if (key === ' ' && G.phase === 'aim') {
      G.phase = 'charge';
      G.chargeT = 0;
      G.chargeDir = 1;
      G.power = 0;
      setMessage('Setting the weight…', 'Release SPACE to deliver.');
    }
  }

  function toggleMute() {
    G.muted = Au.setMuted(!G.muted);
    setMessage(G.muted ? 'Sound off' : 'Sound on', '');
  }

  function onButton(id) {
    Au.ensure();
    if (id === 'mute') return toggleMute();
    if (id === 'help') {
      G.help = true;
      Au.click();
      return;
    }
    if (id === 'closeHelp') {
      G.help = false;
      Au.click();
      return;
    }
    if (id === 'pause') {
      if (G.screen === 'play') G.paused = !G.paused;
      return;
    }
    if (id === 'resume') {
      G.paused = false;
      return;
    }
    if (id === 'restart') {
      newMatch();
      return;
    }
    if (id === 'start' || id === 'rematch') {
      Au.click();
      newMatch();
      return;
    }
    if (id === 'toTitle') {
      G.screen = 'title';
      G.phase = 'aim';
      return;
    }
    if (id.indexOf('difficulty:') === 0) {
      G.difficultyIndex = parseInt(id.split(':')[1], 10);
      G.difficultyLabel = difficulty().label;
      Au.click();
      return;
    }
    if (id.indexOf('call:') === 0) {
      if (G.turnTeam === 0 && (G.phase === 'aim' || G.phase === 'charge')) {
        setCall(parseInt(id.split(':')[1], 10));
      }
      return;
    }
    if (id.indexOf('curl:') === 0) {
      if (G.turnTeam === 0 && (G.phase === 'aim' || G.phase === 'charge')) {
        setSpin(parseInt(id.split(':')[1], 10));
      }
    }
  }

  function onBlur() {
    if (G.screen === 'play' && G.phase === 'slide') G.paused = true;
  }

  // ---- boot -------------------------------------------------------------

  function fitCanvas(canvas) {
    function resize() {
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
    }
    window.addEventListener('resize', resize);
    resize();
  }

  function boot() {
    var canvas = document.getElementById('game');
    statusEl = document.getElementById('status');
    var ctx = canvas.getContext('2d');
    fitCanvas(canvas);
    LC.Input.attach(canvas, LC.Game);

    // Staged scenes for screenshots: ?shot=cover|aim|measure|title
    var params = new URLSearchParams(window.location.search);
    var shot = params.get('shot');
    if (shot && LC.Shots) {
      LC.Shots.setup(shot, G, {
        newMatch: newMatch,
        startEnd: startEnd,
        beginTurn: beginTurn,
        beginMeasure: beginMeasure,
        setMessage: setMessage,
      });
    } else {
      // A quiet sheet behind the title screen.
      G.stones = [];
      G.counting = { team: -1, count: 0, stones: [] };
      setMessage('Welcome to Lanternlight', 'Choose an opponent and take the ice.');
    }

    var last = performance.now();
    function frame(now) {
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!G.frozen) update(dt);
      else {
        G.mouse.x = LC.Input.pointer.x;
        G.mouse.y = LC.Input.pointer.y;
      }
      // Letterbox the logical stage into the window.
      var scale = Math.min(canvas.width / C.W, canvas.height / C.H);
      var ox = (canvas.width - C.W * scale) / 2;
      var oy = (canvas.height - C.H * scale) / 2;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = C.palette.nightDeep;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, ox, oy);
      LC.Render.draw(ctx, G);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    // Handles for automated play-testing in a headless browser.
    window.__LC = {
      G: G,
      newMatch: newMatch,
      deliverNow: function (power, angle, spin) {
        G.power = power;
        G.aimAngle = angle;
        G.spin = spin;
        playerDeliver();
      },
      setCall: setCall,
      setSpin: setSpin,
      beginMeasure: beginMeasure,
      applyScoreAndAdvance: applyScoreAndAdvance,
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  return {
    G: G,
    newMatch: newMatch,
    onPointerMove: onPointerMove,
    onPress: onPress,
    onRelease: onRelease,
    onKey: onKey,
    onButton: onButton,
    onBlur: onBlur,
  };
})();
