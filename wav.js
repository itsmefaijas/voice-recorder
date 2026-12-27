/* Audio helpers: WAV encoding, peaks, trim, normalise. Browser: window.Wav. Node: require('./wav.js'). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Wav = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function mono(channels) {
    if (channels.length === 1) return channels[0];
    var n = channels[0].length, out = new Float32Array(n);
    for (var i = 0; i < n; i++) { var s = 0; for (var c = 0; c < channels.length; c++) s += channels[c][i]; out[i] = s / channels.length; }
    return out;
  }
  /** 16-bit PCM WAV bytes from one or more Float32Array channels */
  function encode(channels, rate) {
    var nc = channels.length, n = channels[0].length, data = n * nc * 2, buf = new ArrayBuffer(44 + data), v = new DataView(buf), o = 0;
    function str(s) { for (var i = 0; i < s.length; i++) v.setUint8(o++, s.charCodeAt(i)); }
    str('RIFF'); v.setUint32(o, 36 + data, true); o += 4; str('WAVE'); str('fmt '); v.setUint32(o, 16, true); o += 4;
    v.setUint16(o, 1, true); o += 2; v.setUint16(o, nc, true); o += 2; v.setUint32(o, rate, true); o += 4;
    v.setUint32(o, rate * nc * 2, true); o += 4; v.setUint16(o, nc * 2, true); o += 2; v.setUint16(o, 16, true); o += 2;
    str('data'); v.setUint32(o, data, true); o += 4;
    for (var i = 0; i < n; i++) for (var c = 0; c < nc; c++) { var s = Math.max(-1, Math.min(1, channels[c][i])); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7FFF, true); o += 2; }
    return new Uint8Array(buf);
  }
  /** read back a 16-bit PCM WAV (for tests and re-import) */
  function decode(bytes) {
    var v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), nc = v.getUint16(22, true), rate = v.getUint32(24, true), len = v.getUint32(40, true) / 2 / nc, ch = [];
    for (var c = 0; c < nc; c++) ch.push(new Float32Array(len));
    for (var i = 0, o = 44; i < len; i++) for (c = 0; c < nc; c++, o += 2) ch[c][i] = v.getInt16(o, true) / (v.getInt16(o, true) < 0 ? 0x8000 : 0x7FFF);
    return { rate: rate, channels: ch };
  }
  /** min/max per bucket for drawing a waveform */
  function peaks(s, buckets) {
    var out = [], step = s.length / buckets;
    for (var b = 0; b < buckets; b++) { var lo = 0, hi = 0, a = Math.floor(b * step), e = Math.max(a + 1, Math.floor((b + 1) * step)); for (var i = a; i < e && i < s.length; i++) { if (s[i] < lo) lo = s[i]; if (s[i] > hi) hi = s[i]; } out.push([lo, hi]); }
    return out;
  }
  function slice(channels, rate, start, end) { var a = Math.max(0, Math.floor(start * rate)), b = Math.min(channels[0].length, Math.ceil(end * rate)); return channels.map(function (c) { return c.slice(a, Math.max(a, b)); }); }
  function peak(channels) { var m = 0; channels.forEach(function (c) { for (var i = 0; i < c.length; i++) { var x = Math.abs(c[i]); if (x > m) m = x; } }); return m; }
  /** scale so the loudest sample hits target (default 0.95) */
  function normalize(channels, target) { var p = peak(channels), g = p > 0 ? (target || 0.95) / p : 1; return channels.map(function (c) { var o = new Float32Array(c.length); for (var i = 0; i < c.length; i++) o[i] = c[i] * g; return o; }); }
  /** seconds of sound, skipping quiet start and end; threshold as amplitude */
  function soundBounds(s, rate, threshold, padSec) {
    var t = threshold || 0.02, a = 0, b = s.length - 1;
    while (a < s.length && Math.abs(s[a]) < t) a++;
    while (b > a && Math.abs(s[b]) < t) b--;
    if (a >= s.length) return { start: 0, end: s.length / rate };
    var p = (padSec == null ? 0.15 : padSec) * rate;
    return { start: Math.max(0, a - p) / rate, end: Math.min(s.length, b + 1 + p) / rate };
  }
  /** short fades to avoid clicks at cut points */
  function fade(channels, rate, sec) { var n = Math.floor((sec || 0.01) * rate); return channels.map(function (c) { var o = c.slice(); for (var i = 0; i < n && i < o.length; i++) { var g = i / n; o[i] *= g; o[o.length - 1 - i] *= g; } return o; }); }
  function clock(sec) { sec = Math.max(0, sec); var m = Math.floor(sec / 60), s = sec - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); }

  /** Shorten every quiet gap longer than maxGap seconds down to keepGap seconds (all channels together). */
  function tightenPauses(channels, rate, threshold, maxGap, keepGap) {
    var t = threshold || 0.02, s = mono(channels), win = Math.max(1, Math.round(rate * 0.01)), n = s.length, quiet = [];
    for (var i = 0; i < n; i += win) { var m = 0; for (var k = i; k < Math.min(n, i + win); k++) { var x = Math.abs(s[k]); if (x > m) m = x; } quiet.push(m < t); }
    var keep = [], runStart = -1, maxW = Math.round((maxGap || 0.8) / 0.01), keepW = Math.round((keepGap || 0.4) / 0.01), removed = 0;
    for (var w = 0; w <= quiet.length; w++) {
      if (w < quiet.length && quiet[w]) { if (runStart < 0) runStart = w; continue; }
      if (runStart >= 0) { var len = w - runStart; if (len > maxW && runStart > 0 && w < quiet.length) { var half = Math.floor(keepW / 2); keep.push([runStart + half, w - (keepW - half)]); removed += len - keepW; } runStart = -1; }
    }
    if (!keep.length) return { channels: channels, removed: 0, gaps: 0 };
    var out = channels.map(function (c) {
      var parts = [], last = 0; keep.forEach(function (r) { parts.push(c.subarray(last, r[0] * win)); last = Math.min(c.length, r[1] * win); }); parts.push(c.subarray(last));
      var total = parts.reduce(function (a, p) { return a + p.length; }, 0), o = new Float32Array(total), off = 0; parts.forEach(function (p) { o.set(p, off); off += p.length; }); return o;
    });
    return { channels: out, removed: removed * win / rate, gaps: keep.length };
  }
  /** Remove low rumble (fans, traffic, AC hum below the cutoff) with a simple one-pole high-pass filter. */
  function highPass(channels, rate, cutoff) {
    var rc = 1 / (2 * Math.PI * (cutoff || 80)), dt = 1 / rate, a = rc / (rc + dt);
    return channels.map(function (c) { var o = new Float32Array(c.length), py = 0, px = 0; for (var i = 0; i < c.length; i++) { var y = a * (py + c[i] - px); o[i] = y; py = y; px = c[i]; } return o; });
  }
  /** Average loudness in dBFS (RMS). */
  function rmsDb(channels) { var s = 0, n = 0; channels.forEach(function (c) { for (var i = 0; i < c.length; i++) { s += c[i] * c[i]; n++; } }); return n && s ? 10 * Math.log10(s / n) : -Infinity; }
  /** Bring the average loudness to targetDb (e.g. -18 for voice) without letting peaks pass ceiling. */
  function loudness(channels, targetDb, ceiling) {
    var cur = rmsDb(channels); if (!isFinite(cur)) return { channels: channels, gainDb: 0, limited: false };
    var g = Math.pow(10, (targetDb - cur) / 20), p = peak(channels) * g, cap = ceiling || 0.95, limited = false;
    if (p > cap) { g *= cap / p; limited = true; }
    return { channels: channels.map(function (c) { var o = new Float32Array(c.length); for (var i = 0; i < c.length; i++) o[i] = c[i] * g; return o; }), gainDb: Math.round(20 * Math.log10(g) * 10) / 10, limited: limited };
  }

  return { tightenPauses: tightenPauses, highPass: highPass, rmsDb: rmsDb, loudness: loudness, mono: mono, encode: encode, decode: decode, peaks: peaks, slice: slice, peak: peak, normalize: normalize, soundBounds: soundBounds, fade: fade, clock: clock };
});
