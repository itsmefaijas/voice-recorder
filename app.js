(function () {
  'use strict';
  var W = window.Wav, $ = function (id) { return document.getElementById(id); };
  var AC = window.AudioContext || window.webkitAudioContext, ac = null, rec = null, chunks = [], stream = null, t0 = 0, raf = 0, an = null;
  var buf = null, name = 'voice', origUrl = null, playing = null;
  function ctx() { if (!ac) ac = new AC(); return ac; }
  if (!navigator.mediaDevices || !window.MediaRecorder || !AC) { $('rec').disabled = true; $('msg').textContent = 'This browser cannot record audio here. You can still open an audio file if it plays audio.'; }
  function stamp() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()); }
  function meter() {
    if (!rec) return;
    var data = new Uint8Array(an.fftSize); an.getByteTimeDomainData(data); var m = 0; for (var i = 0; i < data.length; i++) m = Math.max(m, Math.abs(data[i] - 128) / 128);
    $('meter').firstChild.style.width = Math.min(100, m * 140) + '%'; if (rec.state === 'recording') $('timer').textContent = W.clock((Date.now() - t0 - pausedMs) / 1000);
    raf = (window.requestAnimationFrame || setTimeout)(meter, 50);
  }
  async function start() {
    var nr = $('nr').checked;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: nr, noiseSuppression: nr, autoGainControl: nr } }); }
    catch (e) { $('msg').textContent = 'Microphone permission was refused.'; return; }
    var src = ctx().createMediaStreamSource(stream); an = ctx().createAnalyser(); an.fftSize = 1024; src.connect(an);
    chunks = []; rec = new MediaRecorder(stream);
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = function () { stream.getTracks().forEach(function (t) { t.stop(); }); var b = new Blob(chunks, { type: rec.mimeType || 'audio/webm' }); rec = null; $('pauseRec').hidden = true; addTake(b, 'voice-' + stamp()); };
    await countdown(+$('cd').value);
    rec.start(250); t0 = Date.now(); pausedMs = 0; $('pauseRec').hidden = false; $('pauseRec').textContent = 'Pause'; $('rec').textContent = 'Stop'; $('rec').classList.add('on'); $('msg').textContent = 'Recording…'; meter();
  }
  var takes = [], pausedMs = 0, pauseAt = 0;
  function countdown(n) { return new Promise(function (res) { if (!n) { res(); return; } (function step(k) { if (k <= 0) { res(); return; } $('msg').textContent = 'Starting in ' + k + '…'; setTimeout(function () { step(k - 1); }, 1000); })(n); }); }
  function addTake(blob, base) {
    takes.push({ blob: blob, name: base, n: takes.length + 1 }); drawTakes(takes.length - 1); load(blob, base);
  }
  function drawTakes(active) {
    var box = $('takes'); box.textContent = ''; if (takes.length < 2) return;
    box.appendChild(document.createTextNode('Takes: '));
    takes.forEach(function (t, i) { var b = document.createElement('button'); b.type = 'button'; b.textContent = 'Take ' + t.n; b.setAttribute('aria-pressed', String(i === active)); b.onclick = function () { drawTakes(i); load(t.blob, t.name); }; box.appendChild(b); });
  }
  $('pauseRec').onclick = function () {
    if (!rec) return;
    if (rec.state === 'recording') { rec.pause(); pauseAt = Date.now(); $('pauseRec').textContent = 'Resume'; $('msg').textContent = 'Paused'; }
    else if (rec.state === 'paused') { rec.resume(); pausedMs += Date.now() - pauseAt; $('pauseRec').textContent = 'Pause'; $('msg').textContent = 'Recording…'; }
  };
  function stop() { if (rec && rec.state !== 'inactive') rec.stop(); $('rec').textContent = 'Record'; $('rec').classList.remove('on'); $('meter').firstChild.style.width = '0'; }
  function load(blob, base) {
    name = base; if (origUrl) URL.revokeObjectURL(origUrl); origUrl = URL.createObjectURL(blob);
    $('orig').href = origUrl; $('orig').download = base + '.' + (/ogg/.test(blob.type) ? 'ogg' : /mp4|m4a|aac/.test(blob.type) ? 'm4a' : /mpeg|mp3/.test(blob.type) ? 'mp3' : /wav/.test(blob.type) ? 'wav' : 'webm');
    blob.arrayBuffer().then(function (ab) { return ctx().decodeAudioData(ab); }).then(function (b) {
      buf = b; $('start').value = 0; $('end').value = 1000; $('edit').hidden = false; $('msg').textContent = 'Recorded ' + W.clock(b.duration) + '. Trim it below.'; draw();
    }).catch(function () { $('msg').textContent = 'Could not read that audio.'; });
  }
  function channels() { var c = []; for (var i = 0; i < buf.numberOfChannels; i++) c.push(buf.getChannelData(i)); return c; }
  function sel() { var a = +$('start').value / 1000 * buf.duration, b = +$('end').value / 1000 * buf.duration; return { a: Math.min(a, b), b: Math.max(a, b) }; }
  function draw() {
    if (!buf) return;
    var cv = $('wave'), g = cv.getContext('2d'), w = cv.width, h = cv.height, p = W.peaks(W.mono(channels()), w), s = sel();
    $('startOut').textContent = W.clock(s.a); $('endOut').textContent = W.clock(s.b); $('info').textContent = 'Selection ' + W.clock(s.b - s.a);
    if (!g) return;
    g.clearRect(0, 0, w, h);
    for (var x = 0; x < w; x++) { var t = x / w * buf.duration; g.fillStyle = t >= s.a && t <= s.b ? '#74D3F4' : 'rgba(116,211,244,.25)'; g.fillRect(x, h / 2 + p[x][0] * h / 2, 1, Math.max(1, (p[x][1] - p[x][0]) * h / 2)); }
  }
  var lastNote = '';
  function render() {
    var s = sel(), ch = W.slice(channels(), buf.sampleRate, s.a, s.b), notes = [];
    if ($('mono').checked) ch = [W.mono(ch)];
    if ($('hp').checked) ch = W.highPass(ch, buf.sampleRate, 80);
    if ($('tight').checked) { var t = W.tightenPauses(ch, buf.sampleRate, 0.02, +$('gap').value, 0.4); ch = t.channels; if (t.gaps) notes.push('shortened ' + t.gaps + ' pause' + (t.gaps === 1 ? '' : 's') + ' (' + t.removed.toFixed(1) + ' s)'); }
    var v = $('vol').value;
    if (v === 'peak') ch = W.normalize(ch, 0.9);
    else if (v !== 'none') { var l = W.loudness(ch, v === 'loud' ? -14 : -18, 0.95); ch = l.channels; notes.push((l.gainDb >= 0 ? '+' : '') + l.gainDb + ' dB' + (l.limited ? ' (held back to avoid distortion)' : '')); }
    lastNote = notes.join(', ');
    return W.fade(ch, buf.sampleRate, 0.01);
  }
  $('rec').onclick = function () { rec ? stop() : start(); };
  ['start', 'end'].forEach(function (k) { $(k).addEventListener('input', draw); });
  $('auto').onclick = function () { var b = W.soundBounds(W.mono(channels()), buf.sampleRate, 0.02, 0.15); $('start').value = Math.floor(b.start / buf.duration * 1000); $('end').value = Math.ceil(b.end / buf.duration * 1000); draw(); };
  $('play').onclick = function () {
    if (playing) { try { playing.stop(); } catch (e) {} playing = null; $('play').textContent = 'Play selection'; return; }
    var ch = render(), b = ctx().createBuffer(ch.length, ch[0].length, buf.sampleRate); ch.forEach(function (c, i) { b.getChannelData(i).set(c); });
    playing = ctx().createBufferSource(); playing.buffer = b; playing.connect(ctx().destination); playing.onended = function () { playing = null; $('play').textContent = 'Play selection'; }; playing.start(); $('play').textContent = 'Stop';
  };
  $('wav').onclick = function () {
    var bytes = W.encode(render(), buf.sampleRate), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })); a.download = name + '.wav'; a.click();
    $('info').textContent = name + '.wav · ' + (bytes.length / 1048576).toFixed(2) + ' MB' + (lastNote ? ' · ' + lastNote : '');
  };
  $('file').addEventListener('change', function () { var f = $('file').files[0]; if (f) addTake(f, f.name.replace(/\.[^.]+$/, '') + '-edit'); });
})();
