// Staged scenes, opened with ?shot=cover, ?shot=aim, ?shot=measure or
// ?shot=title. Each one arranges a real mid-match position with the game's
// own stones and state, then freezes the clock so the scene can be looked
// at (and photographed) exactly as arranged. Live play never uses these.
'use strict';

var LC = window.LC || (window.LC = {});

LC.Shots = (function () {
  var C = LC.Config;
  var U = LC.Utils;
  var Ph = LC.Physics;

  function stone(team, x, y, angle) {
    var s = Ph.makeStone(team, x, y);
    s.state = 'rest';
    s.angle = angle || 0;
    s.crossedHog = true;
    s.touched = true;
    return s;
  }

  // A house with both clubs in it: amber counting one, teal close behind,
  // a teal guard out front and an amber stone on the wing.
  function houseStones() {
    return [
      stone(0, C.house.x - 14, C.house.y - 20, 0.7), // amber, shot stone
      stone(1, C.house.x + 34, C.house.y + 30, -0.4), // teal, second
      stone(0, C.house.x - 74, C.house.y + 52, 1.9), // amber, third
      stone(1, C.house.x + 82, C.house.y - 58, 0.2), // teal, fourth
      stone(1, C.house.x - C.rings[0] - 58, C.house.y - 8, -1.1), // teal guard
      stone(0, C.house.x - 128, C.house.y + 96, 2.6), // amber wing guard
    ];
  }

  function baseMatch(G) {
    G.screen = 'play';
    G.paused = false;
    G.help = false;
    G.difficultyIndex = 1;
    G.difficultyLabel = C.difficulties[1].label;
    G.rng = U.makeRng(20261228);
    G.frozen = true;
    G.time = 42;
  }

  function setupCover(G, api) {
    baseMatch(G);
    G.endIndex = 2;
    G.scores = [[2, 0], [0, 1]];
    G.totals = [2, 1];
    G.hammer = 0;
    G.thrown = [4, 3];
    G.deliveries = 7;
    G.turnTeam = 0;
    G.phase = 'slide';
    G.deliveredBy = 0;
    G.callIndex = 0;
    G.spin = -1;
    G.power = 0.49;
    G.stones = houseStones();

    // The delivered amber stone, mid-sheet and curling in, brush down.
    var runner = stone(0, 742, C.house.y + 34, 2.2);
    runner.state = 'sliding';
    runner.vx = 238;
    runner.vy = -26;
    runner.spin = -1;
    for (var i = 0; i < 46; i++) {
      var t = i / 46;
      runner.trail.push({
        x: 742 - (1 - t) * 330,
        y: C.house.y + 34 + (1 - t) * (1 - t) * 58,
      });
    }
    G.stones.push(runner);
    G.delivered = runner;
    G.sweeping = true;
    G.aiSweeping = false;
    G.brush = {
      visible: true,
      x: runner.x + 34,
      y: runner.y - 16,
      angle: Math.PI / 2 - 0.18,
      lean: 0.6,
      team: 0,
    };
    // Brush marks along the last stretch of the stone's path.
    G.brushMarks = [];
    for (var m = 0; m < 26; m++) {
      var mt = m / 26;
      G.brushMarks.push({
        x: 500 + mt * 262,
        y: C.house.y + 78 - mt * 56 + Math.sin(mt * 9) * 7,
        angle: Math.PI / 2 - 0.15,
        alpha: 0.25 + mt * 0.7,
      });
    }
    G.counting = Ph.counting(G.stones);
    api.setMessage(
      'Stone away — sweep it home',
      'Amber counting one. Hold SPACE / mouse or scrub the mouse to sweep.'
    );
  }

  function setupAim(G, api) {
    baseMatch(G);
    G.endIndex = 1;
    G.scores = [[1], [0]];
    G.totals = [1, 0];
    G.hammer = 1;
    G.thrown = [3, 3];
    G.deliveries = 6;
    G.turnTeam = 0;
    G.phase = 'aim';
    G.callIndex = 0; // Draw
    G.spin = -1; // in-turn, bending up toward the button
    G.aimAngle = 0.05;
    G.power = C.calls[0].previewPower;
    G.stones = houseStones();
    G.counting = Ph.counting(G.stones);
    api.setMessage(
      'Your stone — 3 stones left this end',
      'You are counting 1. Another draw builds the score. Aim with the mouse, hold to set weight.'
    );
  }

  function setupMeasure(G, api) {
    baseMatch(G);
    G.endIndex = 2;
    G.scores = [[2, 0], [0, 1]];
    G.totals = [2, 1];
    G.hammer = 0;
    G.thrown = [6, 6];
    G.deliveries = 12;
    G.turnTeam = 0;
    G.callIndex = 0;
    G.spin = 1;
    G.stones = [
      stone(0, C.house.x - 10, C.house.y - 16, 0.7),
      stone(0, C.house.x + 42, C.house.y + 26, 2.1),
      stone(1, C.house.x + 78, C.house.y - 44, -0.5),
      stone(1, C.house.x - 96, C.house.y + 60, 1.2),
      stone(1, C.house.x - C.rings[0] - 58, C.house.y - 8, -1.1),
      stone(0, C.house.x - 150, C.house.y - 110, 0.3),
    ];
    api.beginMeasure();
    G.frozen = true;
  }

  function setupTitle(G, api) {
    baseMatch(G);
    G.screen = 'title';
    G.phase = 'aim';
    G.endIndex = 0;
    G.scores = [[], []];
    G.totals = [0, 0];
    G.hammer = 0;
    G.thrown = [0, 0];
    G.deliveries = 0;
    G.turnTeam = 0;
    G.stones = houseStones();
    G.counting = Ph.counting(G.stones);
    api.setMessage('Welcome to Lanternlight', 'Choose an opponent and take the ice.');
  }

  function setup(name, G, api) {
    if (name === 'cover') setupCover(G, api);
    else if (name === 'aim') setupAim(G, api);
    else if (name === 'measure') setupMeasure(G, api);
    else if (name === 'title') setupTitle(G, api);
    else setupTitle(G, api);
  }

  return { setup: setup };
})();
