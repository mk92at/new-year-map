/* Sound: everything is scheduled on the audio clock against the instant of midnight, so it lands on the beat.
   Built in: a short synthesised countdown and the traditional melody of Auld Lang Syne (words: Robert Burns, public domain).
   Own files are decoded in the browser and kept in IndexedDB. Nothing is uploaded. */
const Sound = (() => {
  const defaults = { ring: 'hours', before: 'built', after: 'built', zero: '', tube: '', vol: .8 };
  let cfg = { ...defaults }; try { cfg = { ...defaults, ...JSON.parse(localStorage.getItem('sound')) }; } catch {}
  const save = () => { try { localStorage.setItem('sound', JSON.stringify(cfg)); } catch {} };
  let ac = null, master = null, plan = null, on = false; const files = {};
  const LEAD = 30, BEAT = .62, START = 2.6;
  const hz = n => 440 * 2 ** ((n - 69) / 12);

  /* own files */
  const db = new Promise((ok, no) => { try { const r = indexedDB.open('new-year-map', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = no; } catch (e) { no(e); } }); db.catch(() => {});
  const store = async (mode, f) => { const s = (await db).transaction('files', mode).objectStore('files'); return new Promise((ok, no) => { const r = f(s); r.onsuccess = () => ok(r.result); r.onerror = no; }); };
  const names = {};
  const ready = Promise.all(['before', 'after'].map(async k => { try { const f = await store('readonly', s => s.get(k)); if (f) { names[k] = f.name; files[k] = { blob: f.blob }; } } catch {} }));
  async function decode(k) { const f = files[k]; if (f && !f.buffer) f.buffer = await context().decodeAudioData(await f.blob.arrayBuffer()); return f?.buffer; }
  async function setFile(k, file) {
    const old = files[k]; files[k] = { blob: file };
    try { await decode(k); } catch { old ? files[k] = old : delete files[k]; return false; }
    names[k] = file.name; cancel(); try { await store('readwrite', s => s.put({ name: file.name, blob: file }, k)); } catch {}   // private windows may refuse to store, playing still works
    return true;
  }
  function zero() { const m = String(cfg.zero).trim().replace(',', '.').match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/); return m ? (+m[1] || 0) * 60 + +m[2] : NaN; }
  const tubeId = () => cfg.tube.match(/(?:[?&]v=|youtu\.be\/|\/live\/|\/embed\/|\/shorts\/)([\w-]{11})(?![\w-])/)?.[1] || '';
  function problem() {
    if (cfg.before === 'file') { if (!files.before) return 'needFile'; const z = zero(); if (!(z > 0) || (files.before.buffer && z > files.before.buffer.duration)) return 'badZero'; }
    if (cfg.after === 'file' && !files.after) return 'needFile';
    if (cfg.after === 'tube' && !tubeId()) return 'badTube';
    return '';
  }

  function context() { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = cfg.vol; const c = ac.createDynamicsCompressor(); master.connect(c); c.connect(ac.destination); } return ac; }
  function bus() { const g = ac.createGain(); g.connect(master); return g; }
  function note(out, at, len, n, vol, type = 'triangle', cut = 0) {
    if (at < ac.currentTime - .02) return; const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = hz(n); let to = o;
    if (cut) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cut * .5, at); f.frequency.linearRampToValueAtTime(cut, at + .06); o.connect(f); to = f; }
    to.connect(g); g.connect(out); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + .02); g.gain.setValueAtTime(vol, Math.max(at + .02, at + len * .6)); g.gain.exponentialRampToValueAtTime(.0008, at + len + .12); o.start(at); o.stop(at + len + .15);
  }
  let hiss = null;
  function noise(out, at, len, from, to, vol, rise) {
    if (at < ac.currentTime - .02) return; if (!hiss) { hiss = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = hiss; s.loop = true; f.type = 'bandpass'; f.Q.value = .8; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + len);
    g.gain.setValueAtTime(rise ? .0008 : vol, at); g.gain.exponentialRampToValueAtTime(rise ? vol : .0008, at + len); s.connect(f); f.connect(g); g.connect(out); s.start(at); s.stop(at + len);
  }
  function countdown(out, T) {           // 30 calm seconds: one chord every five, one soft note per second, then a scale up to F on midnight
    const chords = [[41, 57, 60, 65], [38, 57, 62, 65], [34, 58, 62, 65], [43, 58, 62, 67], [36, 58, 60, 64], [36, 58, 64, 67]], bells = [65, 69, 72, 69, 65, 62, 65, 69, 65, 62, 58, 62, 65, 70, 65, 62, 67, 70, 67, 62];
    const pad = (c, at, len, k) => { note(out, at, len, c[0], .07 + .19 * k); note(out, at, len, c[0] + 12, .03 + .07 * k); for (const n of c.slice(1)) note(out, at, len, n, .014 + .036 * k, 'sawtooth', 700 + 400 * k); };
    chords.forEach((c, i) => pad(c, T - 30 + i * 5, i < 5 ? 7.4 : 4, i / 6)); pad(chords[5], T - 2.5, 2.6, 1);      // each chord fades while the next one enters
    bells.forEach((n, i) => { note(out, T - 30 + i, .9, n, .06 + .04 * i / 20); });
    [60, 62, 64, 65, 67, 69, 70, 72, 74, 76].forEach((n, i) => { note(out, T - 10 + i, .85, n, .12 + i * .008); note(out, T - 10 + i, .85, n - 12, .05); });
    noise(out, T - 3, 3, 300, 2500, .07, true);
    noise(out, T, 2.6, 5000, 500, .5, false); for (const n of [29, 41, 53, 60, 65, 69, 72, 77]) note(out, T, 2.2, n, n < 50 ? .26 : .1, n < 50 ? 'triangle' : 'sawtooth', 2600);
  }
  /* Melody in F: [note, beats]. Verse, chorus, chorus. */
  const VERSE = [[60, 1], [65, 1.5], [65, .5], [65, 1], [69, 1], [67, 1.5], [65, .5], [67, 1], [69, 1], [65, 1.5], [65, .5], [69, 1], [72, 1], [74, 3], [74, 1], [72, 1.5], [69, .5], [69, 1], [65, 1], [67, 1.5], [65, .5], [67, 1], [69, 1], [65, 1.5], [62, .5], [62, 1], [60, 1], [65, 3]];
  const CHORUS = [[74, 1], [72, 1.5], [69, .5], [69, 1], [65, 1], [67, 1.5], [65, .5], [67, 1], [74, 1], [72, 1.5], [69, .5], [69, 1], [72, 1], [74, 3], [74, 1], [72, 1.5], [69, .5], [69, 1], [65, 1], [67, 1.5], [65, .5], [67, 1], [69, 1], [65, 1.5], [62, .5], [62, 1], [60, 1], [65, 3]];
  const CHORDS = [[41, 57, 60, 65], [36, 58, 60, 64], [41, 57, 60, 65], [34, 58, 62, 65], [41, 57, 60, 65], [36, 58, 60, 64], [34, 58, 62, 65], [41, 57, 60, 65]];
  const WORDS = ['Should auld acquaintance be forgot', 'and never brought to mind?', 'Should auld acquaintance be forgot', 'and auld lang syne?', ...[0, 1].flatMap(() => ['For auld lang syne, my dear,', 'for auld lang syne,', "we'll tak' a cup o' kindness yet", 'for auld lang syne.'])];
  const LENGTH = START + 97 * BEAT;
  function auld(out, T) {
    let t = T + START; [...VERSE, ...CHORUS, ...CHORUS].forEach(([n, b], i, all) => { const len = b * BEAT * (i === all.length - 1 ? 1.6 : .94); note(out, t, len, n, .16, 'sawtooth', 2200); note(out, t, len, n + 12, .07, 'triangle'); if (i > VERSE.length + CHORUS.length) note(out, t, len, n - 12, .1, 'sawtooth', 1200); t += b * BEAT; });
    for (let bar = 0; bar < 24; bar++) { const c = CHORDS[bar % 8], at = T + START + BEAT * (1 + bar * 4); note(out, at, BEAT * 1.8, c[0], .3); note(out, at + 2 * BEAT, BEAT * 1.6, c[0] + (bar % 8 === 6 ? 2 : 7) - (bar % 8 === 6 ? 0 : 12), .24); for (const n of c.slice(1)) note(out, at, BEAT * 3.8, n, .045, 'sawtooth', 900); if (bar >= 8) for (let b = 1; b < 4; b += 2) noise(out, at + b * BEAT, .12, 2500, 1800, .12, false); }
  }
  function lyrics(s) { const i = Math.floor((s - START + BEAT * .6) / (8 * BEAT)); return s < LENGTH && i >= 0 && i < WORDS.length ? [WORDS[i], WORDS[i + 1] || ''] : null; }

  function clip(out, buffer, at, offset, fadeIn) { const now = ac.currentTime, late = Math.max(0, now - at); if (offset + late >= buffer.duration) return; const s = ac.createBufferSource(); s.buffer = buffer; s.connect(out); if (fadeIn) { out.gain.setValueAtTime(0, at); out.gain.linearRampToValueAtTime(1, at + fadeIn); } s.start(at + late, offset + late); }
  const lead = () => cfg.before === 'file' && zero() > 0 ? Math.min(zero(), 300) : LEAD;
  function cancel(fade = .15) { if (!plan) return; for (const b of plan.buses) { b.gain.cancelScheduledValues(ac.currentTime); b.gain.setTargetAtTime(0, ac.currentTime, fade / 3); setTimeout(() => b.disconnect(), fade * 1000 + 300); } plan = null; }
  function schedule(key, inSeconds) {
    cancel(1.5); const T = ac.currentTime + inSeconds, a = bus(), b = bus(); plan = { key, T, buses: [a, b] };
    if (cfg.before === 'file' && files.before?.buffer && zero() > 0) { const l = lead(); clip(a, files.before.buffer, T - l, zero() - l); a.gain.setValueAtTime(1, Math.max(ac.currentTime, T + 1.5)); a.gain.linearRampToValueAtTime(0, Math.max(ac.currentTime + .1, T + 5)); } else countdown(a, T);
    if (cfg.after === 'file' && files.after?.buffer) clip(b, files.after.buffer, T + (cfg.before === 'file' ? 2 : 1), 0, 2); else if (cfg.after === 'built') auld(b, T);
  }
  /* called several times a second with the next ring: key and seconds until midnight */
  function tick(key, inSeconds) {
    if (!on || test) return; if (ac.state !== 'running') { ac.resume(); return; }
    if (key && inSeconds > 0 && inSeconds <= lead()) { if (plan?.key !== key || Math.abs(plan.T - ac.currentTime - inSeconds) > .25) schedule(key, inSeconds); }
    else if (plan && key && plan.key === key) cancel();   // the clock was moved
  }
  async function turn(want) {
    if (!want) { on = false; stopTest(); cancel(); return ''; }
    context(); ac.resume(); await ready; for (const k of ['before', 'after']) if (cfg[k] === 'file') try { await decode(k); } catch { return 'badFile'; }
    const p = problem(); if (p) return p; on = true; return '';
  }
  let test = 0; function stopTest() { if (test) { clearTimeout(test); test = 0; cancel(); } }
  async function tryOut(done) { if (test) { stopTest(); done(); return ''; } context(); await ac.resume(); await ready; for (const k of ['before', 'after']) if (cfg[k] === 'file') try { await decode(k); } catch { return 'badFile'; } const p = problem(); if (p) return p; schedule('test', 8); test = setTimeout(() => { stopTest(); done(); }, 32000); return ''; }
  return { cfg, names, ready, save, setFile, problem, tick, turn, tryOut, stopTest, lyrics, tubeId, cancel, lead, get on() { return on; }, get testing() { return !!test; }, volume(v) { cfg.vol = v; if (master) master.gain.setTargetAtTime(v, ac.currentTime, .05); save(); }, state: () => ({ on, plan: plan && { key: plan.key, in: plan.T - ac.currentTime }, ctx: ac?.state }), _render: { countdown, auld, LENGTH, use(c, m) { ac = c; master = m; hiss = null; } } };
})();
