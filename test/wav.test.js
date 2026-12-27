const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../wav.js');
const sine = (n, amp, rate = 8000) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin(2 * Math.PI * 440 * i / rate));
test('encode / decode round trip', () => {
  const s = sine(800, 0.5), wav = W.encode([s], 8000);
  assert.equal(String.fromCharCode(...wav.slice(0, 4)), 'RIFF'); assert.equal(String.fromCharCode(...wav.slice(8, 12)), 'WAVE');
  assert.equal(wav.length, 44 + 1600);
  const d = W.decode(wav); assert.equal(d.rate, 8000); assert.ok(Math.abs(d.channels[0][100] - s[100]) < 1e-4);
  assert.equal(W.encode([s, s], 8000).length, 44 + 3200);
});
test('peaks, normalise, mono', () => {
  const p = W.peaks(Float32Array.from([0, 0.5, -0.25, 0.125]), 2); assert.deepEqual(p, [[0, 0.5], [-0.25, 0.125]]);
  const n = W.normalize([sine(800, 0.2)]); assert.ok(Math.abs(W.peak(n) - 0.95) < 1e-6);
  assert.deepEqual(Array.from(W.mono([Float32Array.from([1, 0]), Float32Array.from([0, 0])])), [0.5, 0]);
});
test('trim helpers', () => {
  const s = new Float32Array(8000); s.set(sine(2000, 0.5), 3000);
  const b = W.soundBounds(s, 8000, 0.02, 0);
  assert.ok(b.start > 0.37 && b.start < 0.38 && b.end > 0.62 && b.end <= 0.625, JSON.stringify(b));
  assert.equal(W.slice([s], 8000, 0.25, 0.5)[0].length, 2000);
  const f = W.fade([Float32Array.from([1, 1, 1, 1])], 100, 0.02); assert.equal(f[0][0], 0); assert.equal(f[0][3], 0);
  assert.equal(W.clock(75.25), '1:15.3');
  assert.equal(W.soundBounds(new Float32Array(10), 10).end, 1);
});

test('tighten long pauses', () => {
  const rate = 8000, s = new Float32Array(rate * 4); s.set(sine(rate, 0.5), 0); s.set(sine(rate, 0.5), rate * 3); // 1 s talk, 2 s silence, 1 s talk
  const r = W.tightenPauses([s], rate, 0.02, 0.8, 0.4);
  assert.equal(r.gaps, 1); assert.ok(Math.abs(r.removed - 1.6) < 0.03, String(r.removed));
  assert.ok(Math.abs(r.channels[0].length / rate - 2.4) < 0.03);
  const short = new Float32Array(rate * 2); short.set(sine(rate * 0.5, 0.5), 0); short.set(sine(rate * 0.5, 0.5), rate * 1.1);
  assert.equal(W.tightenPauses([short], rate, 0.02, 0.8, 0.4).gaps, 0);
  const lead = new Float32Array(rate * 3); lead.set(sine(rate, 0.5), rate * 2);
  assert.equal(W.tightenPauses([lead], rate).gaps, 0, 'leading silence is left to the trim');
});

test('high-pass and loudness', () => {
  const rate = 8000, dc = new Float32Array(rate).fill(0.5), hp = W.highPass([dc], rate, 80)[0];
  assert.ok(Math.abs(hp[rate - 1]) < 0.01, 'steady offset removed');
  const voice = sine(rate, 0.5), kept = W.highPass([voice], rate, 80)[0];
  assert.ok(W.peak([kept.subarray(1000)]) > 0.45, '440 Hz passes');
  const quiet = [sine(rate, 0.05)], r = W.loudness(quiet, -18);
  assert.ok(Math.abs(W.rmsDb(r.channels) + 18) < 0.1 && !r.limited);
  const lim = W.loudness([sine(rate, 0.05)], -3); assert.ok(lim.limited && W.peak(lim.channels) <= 0.9501);
  assert.equal(W.rmsDb([new Float32Array(10)]), -Infinity);
});
