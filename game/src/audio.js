// Sound, synthesised with WebAudio: no audio files, everything is built
// from oscillators and filtered noise. The context is created on the first
// user gesture, as browsers require, and every cue checks the mute flag.
'use strict';

var LC = window.LC || (window.LC = {});

LC.Audio = (function () {
  var ctx = null;
  var master = null;
  var muted = false;

  // Looping beds whose gain follows the action: the rumble of a sliding
  // stone and the swish of the brush.
  var slideBed = null;
  var sweepBed = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
    } catch (e) {
      return false;
    }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    slideBed = makeNoiseBed(160, 'lowpass', 0.0);
    sweepBed = makeNoiseBed(2400, 'bandpass', 0.0);
    return true;
  }

  // A looping buffer of white noise through a filter, gain controlled live.
  function makeNoiseBed(freq, type, gain) {
    var len = ctx.sampleRate * 2;
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    var last = 0;
    for (var i = 0; i < len; i++) {
      // Slightly brown noise: softer than white, closer to ice and bristles.
      var white = Math.random() * 2 - 1;
      last = (last + 0.06 * white) / 1.06;
      data[i] = last * 3.2;
    }
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    var filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    if (type === 'bandpass') filter.Q.value = 0.7;
    var g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start();
    return { gain: g, filter: filter };
  }

  function setBed(bed, level, freq) {
    if (!ctx || !bed) return;
    var t = ctx.currentTime;
    bed.gain.gain.setTargetAtTime(level, t, 0.06);
    if (freq) bed.filter.frequency.setTargetAtTime(freq, t, 0.08);
  }

  // Called every frame while stones move. speed is the fastest stone's
  // speed in px/s; sweeping says whether a brush is down.
  function updateBeds(speed, sweeping) {
    if (!ctx) return;
    var slideLevel = speed > 6 ? Math.min(0.34, 0.05 + speed / 1600) : 0;
    setBed(slideBed, slideLevel, 120 + speed * 0.55);
    setBed(sweepBed, sweeping && speed > 6 ? 0.16 : 0, sweeping ? 2600 : 2400);
  }

  function silenceBeds() {
    setBed(slideBed, 0);
    setBed(sweepBed, 0);
  }

  // One short tone with an envelope. Used for chimes, clicks and the bell.
  function tone(freq, dur, type, peak, delay, slideTo) {
    if (!ensure()) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak || 0.2, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  // Granite on granite: a hard click with a short ringing body. strength is
  // 0..1 from the impact speed.
  function clack(strength) {
    if (!ensure()) return;
    var s = Math.max(0.08, Math.min(1, strength));
    var t0 = ctx.currentTime;
    var len = Math.floor(ctx.sampleRate * 0.09);
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) {
      var decay = Math.exp(-i / (ctx.sampleRate * 0.012));
      data[i] = (Math.random() * 2 - 1) * decay;
    }
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 900;
    var g = ctx.createGain();
    g.gain.value = 0.5 * s;
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
    tone(2100 + s * 900, 0.16, 'sine', 0.1 * s);
    tone(3400, 0.08, 'sine', 0.05 * s);
  }

  function release() {
    // The soft push as the stone leaves the hand.
    tone(180, 0.22, 'sine', 0.12, 0, 90);
  }

  function click() {
    tone(880, 0.06, 'triangle', 0.08);
  }

  function callChange() {
    tone(660, 0.07, 'triangle', 0.07);
    tone(990, 0.09, 'triangle', 0.06, 0.05);
  }

  function scoreChime(points) {
    // A little lantern-bell arpeggio, one note per point scored.
    var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];
    var n = Math.max(1, Math.min(notes.length, points || 1));
    for (var i = 0; i < n; i++) {
      tone(notes[i], 0.7, 'sine', 0.16, i * 0.13);
      tone(notes[i] * 2, 0.4, 'sine', 0.05, i * 0.13);
    }
  }

  function blankEnd() {
    tone(392, 0.5, 'sine', 0.12);
    tone(392, 0.6, 'sine', 0.1, 0.22);
  }

  function winFanfare() {
    var notes = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < notes.length; i++) {
      tone(notes[i], 0.9, 'triangle', 0.16, i * 0.16);
    }
    tone(1568, 1.2, 'sine', 0.12, 0.7);
  }

  function loseTone() {
    tone(440, 0.7, 'triangle', 0.12);
    tone(349.23, 0.9, 'triangle', 0.12, 0.3);
    tone(261.63, 1.2, 'triangle', 0.12, 0.65);
  }

  function hogBurn() {
    // A low buzz when a stone fails to cross the hog line.
    tone(140, 0.35, 'sawtooth', 0.05, 0, 110);
  }

  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : 0.9;
    if (muted) silenceBeds();
    return muted;
  }

  function isMuted() {
    return muted;
  }

  return {
    ensure: ensure,
    updateBeds: updateBeds,
    silenceBeds: silenceBeds,
    clack: clack,
    release: release,
    click: click,
    callChange: callChange,
    scoreChime: scoreChime,
    blankEnd: blankEnd,
    winFanfare: winFanfare,
    loseTone: loseTone,
    hogBurn: hogBurn,
    setMuted: setMuted,
    isMuted: isMuted,
  };
})();
