// Lanternlight Curling Club — shared constants.
//
// The whole game is drawn on one logical 1280x720 canvas and scaled to fit
// the window, so every coordinate in the code below lives in that space.
// The sheet runs left to right: hack on the left, house on the right,
// scoreboard across the top, controls along the bottom.
'use strict';

var LC = window.LC || (window.LC = {});

LC.Config = (function () {
  var W = 1280;
  var H = 720;

  // Sheet geometry (logical pixels).
  var sheet = {
    left: 34,
    right: 1246,
    top: 104,
    bottom: 642,
  };
  sheet.width = sheet.right - sheet.left;
  sheet.height = sheet.bottom - sheet.top;
  sheet.cy = (sheet.top + sheet.bottom) / 2; // centre line height

  var hack = { x: 118, y: sheet.cy };
  var house = { x: 1092, y: sheet.cy };
  // House rings, outside in: 12-foot, 8-foot, 4-foot, button.
  var rings = [118, 79, 40, 13];

  var lines = {
    hog: 332, // a delivered stone must fully cross this to stay in play
    tee: house.x,
    back: house.x + 140, // fully past this and the stone is out
    centreY: sheet.cy,
  };

  var stoneR = 15;

  // Match shape: four ends, six stones a side each end keeps an end to a
  // couple of minutes while still building a real house.
  var match = {
    ends: 4,
    stonesPerEnd: 6,
  };

  // Two clubs. Amber is the player, teal is the visiting skip.
  var teams = [
    {
      id: 0,
      key: 'amber',
      name: 'Amber',
      club: 'Lanternlight',
      handle: '#e8a33d',
      handleDark: '#9c6414',
      glow: 'rgba(232,163,61,0.55)',
      ink: '#ffd9a0',
    },
    {
      id: 1,
      key: 'teal',
      name: 'Teal',
      club: 'Frosthaven',
      handle: '#2fb3a8',
      handleDark: '#14665f',
      glow: 'rgba(47,179,168,0.55)',
      ink: '#b8f2ec',
    },
  ];

  // Ice physics, in pixels and seconds. Friction is a constant deceleration,
  // which makes stopping distance v^2 / (2a) and keeps the weight meter
  // honest: the same release speed always travels the same distance.
  var physics = {
    friction: 68, // px/s^2 of deceleration on unswept ice
    sweepFrictionFactor: 0.62, // sweeping a stone cuts its friction to this
    sweepCurlFactor: 0.4, // ... and holds its line straighter by this
    curlAccel: 11, // peak sideways acceleration from the turn, px/s^2
    curlFullSpeed: 430, // at/above this speed the turn barely bites
    restitution: 0.93, // stone-on-stone bounciness
    stopSpeed: 4, // below this a stone is called stopped
    maxAimAngle: 0.24, // radians either side of straight down the sheet
  };

  // Delivery weight: the power meter runs 0..1 and maps onto release speed.
  // Draw weight to the button sits near the middle of the meter, a firm
  // takeout near the top, a short guard low down.
  var weight = {
    minSpeed: 150,
    maxSpeed: 600,
    chargeSeconds: 1.5, // hold time for a full 0 -> 1 sweep of the meter
  };

  // Shot calls the skip can make before a delivery. Each carries the weight
  // the aiming guide previews and where the target marker sits.
  var calls = [
    {
      id: 'draw',
      label: 'Draw',
      key: '1',
      blurb: 'Slide it into the house and stop near the button.',
      previewPower: 0.48,
      target: { x: house.x, y: house.y },
    },
    {
      id: 'takeout',
      label: 'Takeout',
      key: '2',
      blurb: 'Hit their counting stone hard enough to remove it.',
      previewPower: 0.84,
      target: { x: house.x, y: house.y },
    },
    {
      id: 'guard',
      label: 'Guard',
      key: '3',
      blurb: 'Stop short, in front of the house, as a shield.',
      previewPower: 0.4,
      target: { x: house.x - rings[0] - 46, y: house.y },
    },
  ];

  // The visiting skip at three strengths. Error is one standard deviation of
  // aim angle (radians) and of release speed (fraction).
  var difficulties = [
    { id: 'club', label: 'Club Night', angleError: 0.016, speedError: 0.045, sweepSkill: 0.35 },
    { id: 'league', label: 'League', angleError: 0.009, speedError: 0.026, sweepSkill: 0.6 },
    { id: 'skip', label: 'Master Skip', angleError: 0.0045, speedError: 0.014, sweepSkill: 0.85 },
  ];

  // Palette for the lantern-lit mountain rink.
  var palette = {
    night: '#0b1226',
    nightDeep: '#070d1d',
    board: '#4a3220',
    boardLight: '#6b4a2c',
    iceTop: '#dceef5',
    iceMid: '#c3dde9',
    iceBottom: '#a9c9dc',
    iceLine: 'rgba(38,84,124,0.55)',
    hogLine: 'rgba(196,60,52,0.8)',
    ringOuter: '#2c5f9e',
    ringMid: '#eef4f8',
    ringInner: '#c23b31',
    button: '#f4f7fa',
    granite: '#8d97a3',
    graniteDark: '#5d6672',
    graniteLight: '#c7ced6',
    panel: 'rgba(10,18,38,0.88)',
    panelEdge: 'rgba(232,196,130,0.5)',
    parchment: '#f3e5c8',
    parchmentDim: '#c9b48c',
    gold: '#e8c482',
  };

  var fonts = {
    title: 'Georgia, "Times New Roman", serif',
    body: 'Georgia, "Times New Roman", serif',
    small: '"Segoe UI", system-ui, sans-serif',
  };

  return {
    W: W,
    H: H,
    sheet: sheet,
    hack: hack,
    house: house,
    rings: rings,
    lines: lines,
    stoneR: stoneR,
    match: match,
    teams: teams,
    physics: physics,
    weight: weight,
    calls: calls,
    difficulties: difficulties,
    palette: palette,
    fonts: fonts,
  };
})();
