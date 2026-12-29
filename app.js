/* The map: everything on screen follows from one clock. Instants of New Year come from data/map.json (IANA tzdata). */
const $ = s => document.querySelector(s), SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN, params = new URLSearchParams(location.search);
const el = (tag, parent, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; parent?.append(e); return e; };
const put = (e, v) => { if (e.textContent !== v) e.textContent = v; }, attr = (e, k, v) => { if (e.getAttribute(k) !== v) e.setAttribute(k, v); };
const remember = (k, v) => { try { v === undefined ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} }, recall = k => { try { return localStorage.getItem(k); } catch { return null; } };
let lang = params.get('lang') || recall('lang') || (navigator.language?.startsWith('de') ? 'de' : 'en'); if (!TEXT[lang]) lang = 'en';
const T = (k, v = {}) => TEXT[lang][k].replace(/\{(\w+)\}/g, (_, x) => v[x]);
let shift = params.get('t') ? Date.parse(params.get('t')) - Date.now() : 0, preview = !!shift; if (Number.isNaN(shift)) shift = 0, preview = false;
const now = () => Date.now() + shift;
let map, places, steps, me, NEWYEAR;

const pad = n => String(n).padStart(2, '0');
const rest = ms => { const s = Math.max(0, Math.ceil(ms / SEC)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return (d ? d + (lang === 'de' ? ' T ' : ' d ') : '') + (d || h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`); };
const span = (ms, up) => { const m = Math.max(1, up ? Math.ceil(ms / MIN) : Math.floor(ms / MIN)), h = Math.floor(m / 60); return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };
const formats = {}; const clock = (t, tz, sec) => (formats[tz + !!sec] ??= new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', ...(sec && { second: '2-digit' }), hourCycle: 'h23' })).format(t);

/* Where am I: the device's time zone picks the biggest city in it, the visitor can choose another */
const zoneOf = c => places.tz[c[4]], turnOf = c => NEWYEAR - places.offset[c[4]] * HOUR, country = c => places.countries[c[1]][lang === 'de' ? 1 : 0];
function findMe() {
  try { const c = JSON.parse(recall('city')); if (c && places.tz[c[4]] && Number.isFinite(c[2])) { const k = places.cities.find(x => x[0] === c[0] && x[1] === c[1] && x[2] === c[2]); if (k) return k; } } catch {}
  let tz = Intl.DateTimeFormat().resolvedOptions().timeZone; tz = places.alias[tz] || tz; const i = places.tz.indexOf(tz); return places.cities.find(c => c[4] === i) || places.cities.find(c => zoneOf(c) === 'Europe/London');
}
const named = c => lang === 'de' && CITY_DE[c[0]] || c[0];
const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
function search(q) { q = plain(q.trim()); if (!q) return []; const a = [], b = []; for (const c of places.cities) { const n = c.plain ??= plain(c[0]); if (n.startsWith(q) || [CITY_DE[c[0]], CITY_ALSO[c[0]]].some(x => x && plain(x).startsWith(q))) a.push(c); else if (n.includes(q) || plain(country(c)).startsWith(q)) b.push(c); if (a.length >= 8) break; } return [...a, ...b].slice(0, 8); }

function build() {
  const svg = $('svg'), path = (d, cls) => { const p = document.createElementNS(svg.namespaceURI, 'path'); p.setAttribute('d', d); p.setAttribute('class', cls); return svg.appendChild(p); };
  let bands = ''; for (let u = -11; u <= 11; u += 2) bands += `M${Math.max(-169, u * 15 - 7.5)} -78H${u * 15 + 7.5}V57H${Math.max(-169, u * 15 - 7.5)}Z`; path('', 'sea'); path(bands, 'band');
  for (const s of steps) { s.t = NEWYEAR - s.utc * HOUR; s.el = path(s.land, 'z'); }
  path(map.borders, 'borders'); path(map.dateline, 'date'); path('', 'line');
  for (let u = -11; u <= 13; u++) { const s = el('span', $('#hours')); s.t = NEWYEAR - u * HOUR; s.style.left = (Math.min(Math.max(u * 15, -165), 187) + 169) / 3.6 + '%'; }
}
const xy = ([la, lo]) => [((lo < -169 ? lo + 360 : lo) + 169) / 3.6, (78 - la) / 1.35];
function pin(pos, name, cls) { const d = el('div', $('#pins'), null, cls), [x, y] = xy(pos); d.style.cssText = `left:${x}%;top:${y}%`; el('i', d); el('b', d, name, x > 60 ? 'left' : ''); }
function apart() {      // two labels in each other's way: the northern one moves up, the southern one down
  const [a, b] = [...document.querySelectorAll('#pins > div')], r = e => e.lastChild.getBoundingClientRect(), hit = () => { const p = r(a), q = r(b); return p.left < q.right + 2 && p.right > q.left - 2 && p.top < q.bottom + 2 && p.bottom > q.top - 2; };
  if (!hit()) return; const [n, s] = a.offsetTop <= b.offsetTop ? [a, b] : [b, a]; s.classList.add('low'); if (hit()) n.classList.add('high');
}
addEventListener('resize', () => { drawn = ''; });
const cityOf = s => s.utc === places.offset[me[4]] ? named(me) : s.city[lang === 'de' ? 1 : 0];

function labels() {
  document.documentElement.lang = lang; document.title = T('title'); put($('#b-lang'), T('lang')); $('#b-lang').title = T('langTitle'); put($('#b-place'), T('place')); put($('#b-full'), T('full')); put($('footer p'), T('foot', { v: map.tzdata }));
  put($('#share p'), T('share', { y: map.year })); put($('#mine h2'), T('mine', { c: named(me) })); $('#years').firstChild.textContent = T('old', { y: map.year - 1 }); $('#years').lastChild.textContent = T('new', { y: map.year });
  for (const e of document.querySelectorAll('[data-i]')) put(e, T(e.dataset.i)); put($('#d-place h2'), T('placeTitle')); $('#q').placeholder = T('search'); $('#q').setAttribute('aria-label', T('search')); put($('#d-place .close'), T('close')); put($('#d-sound h2'), T('soundTitle')); put($('#d-sound .lead'), T('lead'));
  const o = $('#s-ring').options; o[0].text = T('hours'); o[1].text = T('all'); o[2].text = T('onlyMine'); for (const s of $('#hours').children) { const c = clock(s.t, zoneOf(me)); s.textContent = c.endsWith(':00') ? +c.slice(0, 2) : c.replace(/^0/, ''); }
  soundButtons(); Cams.labels(); drawn = ''; draw();
}
function soundButtons() { $('#b-sound').textContent = T(Sound.on ? 'soundOn' : 'soundOff'); $('#b-sound').classList.toggle('on', Sound.on); put($('#b-on'), T(Sound.on ? 'turnOff' : 'turnOn')); put($('#b-test'), T(Sound.testing ? 'stop' : 'test')); }

const rings = s => Sound.cfg.ring === 'all' || s.utc === places.offset[me[4]] || (Sound.cfg.ring === 'hours' && s.utc % 1 === 0);
let drawn = '', tube = '', done = null;
function draw() {
  const t = now(), i = steps.findLastIndex(s => t >= s.t), last = steps[i], next = steps[i + 1], since = last ? t - last.t : Infinity, bis = next ? next.t - t : Infinity;
  const party = last && since < 5 * MIN && bis > 90 * SEC, tz = zoneOf(me), mine = turnOf(me);
  put($('#clock b'), clock(t, tz, true)); put($('#clock span'), T('local', { c: named(me) }));
  put($('#next span'), !next && !party ? T('done') : party ? T('now', { c: cityOf(last) }) : T('next', { c: cityOf(next) }) + ' '); put($('#next b'), party || !next ? '' : rest(bis));
  put($('#mine b'), t < mine ? rest(mine - t) : T('wish')); put($('#mine p'), t < mine ? '' : T('since', { t: span(t - mine) })); $('#mine p').hidden = t < mine;
  const at = (NEWYEAR - t) / HOUR * 15; $('#pointer').hidden = at > 191 || at < -169; $('#pointer').style.left = (at + 169) / 3.6 + '%';
  // what changes only once a minute or at a midnight
  const key = [i, party, Math.ceil(bis / MIN), lang, me[0], me[2]].join(); if (key !== drawn) { drawn = key;
    const focus = party ? last : next; steps.forEach((s, k) => attr(s.el, 'class', 'z' + (Math.abs(s.utc % 2) === 1 ? ' odd' : '') + (k <= i ? s === last && party ? ' now' : ' gone' : s === next && !party ? ' next' : '')));
    attr($('.sea'), 'd', last?.sea || ''); attr($('.line'), 'd', next && last?.line || '');
    const foot = last && (last.foot ??= [...last.line.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].reduce((a, p) => +p[2] > a[1] ? [+p[1], +p[2]] : a, [null, -99])[0]); $('#years').hidden = foot == null || foot < -140 || !next; $('#years').lastChild.hidden = foot > (innerWidth < 900 ? 100 : 150); if (foot != null) $('#years').style.left = (foot + 169) / 3.6 + '%';
    for (const s of $('#hours').children) s.className = t >= s.t ? s.t === last?.t && party ? 'now' : 'gone' : ''; for (const s of $('#hours').children) s.classList.toggle('home', s.t >= mine && s.t < mine + HOUR);
    $('#pins').replaceChildren(); const home = [me[2], me[3]]; if (focus && cityOf(focus) !== named(me)) { pin(focus.pos, cityOf(focus)); pin(home, named(me), 'me'); apart(); } else pin(home, named(me), 'me');
    const p = last?.share || 0; put($('#share b'), (p > 0 && p < .1 ? (p * 100).toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : p > .99 && p < 1 && next ? '99' : Math.round(p * 100)) + ' %');
    const z = $('#zones'); z.replaceChildren(); const list = (s, cls, head, n) => { const d = el('div', z, null, cls), l = s[lang]; el('h3', d, head); el('p', d, l.slice(0, n).join(', ') + (l.length > n ? ' ' + T('more', { n: l.length - n }) : '')); };
    if (last && t - last.t < 2 * HOUR) list(last, party ? 'now' : '', party ? T('newyear') : T('ago', { t: span(t - last.t) }), party ? 14 : 6);
    if (next) list(next, party ? '' : 'next', T('in', { t: span(bis, 1) }), party ? 6 : 14); if (steps[i + 2] && !party) list(steps[i + 2], '', T('in', { t: span(steps[i + 2].t - t, 1) }), 5);
  }
  const n = bis <= 10 * SEC ? Math.ceil(bis / SEC) : 0; $('#big').hidden = !n; if (n) put($('#big'), String(n));
  const target = steps.find(s => s.t > t && rings(s)); Sound.tick(target ? target.t + '/' + Math.round(shift / SEC) : null, target ? (target.t - t) / SEC : 0);
  const words = Sound.on && last && rings(last) && Sound.cfg.after === 'built' ? Sound.lyrics(since / SEC) : null; $('#sing').hidden = !words; if (words) { put($('#sing b'), words[0]); put($('#sing span'), words[1]); }
  const wantTube = Sound.on && Sound.cfg.after === 'tube' && last && rings(last) && since < 8 * MIN && bis > 40 * SEC ? last.utc + Sound.tubeId() : ''; if (wantTube !== tube && (wantTube === '' || since < 20 * SEC)) { tube = wantTube; $('#tube').replaceChildren(); $('#tube').hidden = !tube; if (tube) { Cams.close(); const f = el('iframe', $('#tube')); f.allow = 'autoplay; encrypted-media; fullscreen'; f.title = 'YouTube'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.src = `https://www.youtube-nocookie.com/embed/${Sound.tubeId()}?autoplay=1&playsinline=1&rel=0`; } }
  if (last && since < 20 * SEC && done !== last.utc + '/' + shift) { done = last.utc + '/' + shift; confetti(20 * SEC - since); }
  document.body.classList.toggle('preview', preview && !params.has('clean')); put($('#b-try'), preview ? T('stop') : T('tryIt')); $('#b-try').hidden = !next && !preview; if (preview || noteUntil < performance.now()) { $('#note').hidden = !preview || params.has('clean'); put($('#note'), T('preview')); }
}
let noteUntil = 0; function note(m) { put($('#note'), m); $('#note').hidden = false; noteUntil = performance.now() + 5000; }

function confetti(ms) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; const c = $('#confetti'), g = c.getContext('2d'), end = performance.now() + ms; c.width = innerWidth; c.height = innerHeight; const u = Math.max(5, innerWidth / 200), col = ['#ffcc00', '#111', '#1f6fb5']; let bits = [], before = 0;
  const f = n => { const dt = Math.min(50, n - (before || n)) / 1000; before = n; if (n < end && bits.length < 260) for (let i = 0; i < 4; i++) bits.push({ x: Math.random() * c.width, y: -20, v: (.12 + Math.random() * .2) * c.height, w: Math.random() * 6, s: u * (.6 + Math.random()), c: col[Math.random() * 3 | 0] }); g.clearRect(0, 0, c.width, c.height); for (const b of bits) { b.y += b.v * dt; b.w += dt * 4; g.fillStyle = b.c; g.fillRect(b.x + Math.sin(b.w) * u * 2, b.y, b.s, b.s * Math.abs(Math.cos(b.w))); } bits = bits.filter(b => b.y < c.height + 20); if (bits.length || n < end) requestAnimationFrame(f); else g.clearRect(0, 0, c.width, c.height); }; requestAnimationFrame(f);
}
let lock = null; async function awake() { try { if ((Sound.on || document.fullscreenElement) && !document.hidden) { if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen'); } else { await lock?.release(); lock = null; } } catch {} }

function controls() {
  Cams.controls();
  $('#b-lang').onclick = () => { lang = lang === 'en' ? 'de' : 'en'; remember('lang', lang); labels(); };
  $('#b-full').hidden = !document.documentElement.requestFullscreen; $('#b-full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); document.addEventListener('fullscreenchange', awake); document.addEventListener('visibilitychange', () => { awake(); draw(); });
  $('#b-try').onclick = () => { if (preview) { shift = 0; preview = false; } else { const s = steps.find(s => s.t > now() && (!Sound.on || rings(s))) || steps.find(s => s.t > now()); shift += s.t - now() - (Sound.on ? Math.min(Sound.lead(), 60) + 3 : 13) * SEC; preview = true; } drawn = ''; draw(); };
  const hits = () => { const l = $('#hits'), h = search($('#q').value); l.replaceChildren(); for (const c of h) { const b = el('button', el('li', l), named(c) + ' '); b.type = 'button'; el('small', b, `${country(c)}, ${clock(now(), zoneOf(c))}`); b.onclick = () => { me = c; remember('city', JSON.stringify(c.slice(0, 5))); $('#d-place').close(); labels(); }; } if (!h.length && $('#q').value.trim()) el('li', l, T('none')); };
  $('#b-place').onclick = () => { $('#q').value = ''; hits(); $('#d-place').showModal(); $('#q').focus(); }; $('#q').oninput = hits; $('#q').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#hits button')?.click(); } };
  const cfg = Sound.cfg, err = k => put($('#d-sound .error'), k ? T(k) : '');
  const fill = () => { $('#s-ring').value = cfg.ring; $('#s-zero').value = cfg.zero; $('#s-tube').value = cfg.tube; $('#s-vol').value = cfg.vol; for (const k of ['before', 'after']) { document.querySelector(`[name=${k}][value=${cfg[k]}]`).checked = true; put($(`#f-${k}`).nextElementSibling, Sound.names[k] || T('noFile')); } for (const s of document.querySelectorAll('.sub')) s.hidden = !s.previousElementSibling.querySelector('input').checked; soundButtons(); };
  $('#b-sound').onclick = async () => { await Sound.ready; err(''); fill(); $('#d-sound').showModal(); };
  const change = (k, v) => { cfg[k] = v; Sound.save(); Sound.stopTest(); Sound.cancel(); err(''); fill(); if (Sound.on && Sound.problem()) { Sound.turn(false); soundButtons(); } };
  $('#s-ring').onchange = e => change('ring', e.target.value); $('#s-zero').onchange = e => change('zero', e.target.value); $('#s-tube').onchange = e => change('tube', e.target.value); $('#s-vol').oninput = e => Sound.volume(+e.target.value);
  for (const r of document.querySelectorAll('#d-sound [type=radio]')) r.onchange = () => change(r.name, r.value);
  for (const k of ['before', 'after']) $(`#f-${k}`).onchange = async e => { const f = e.target.files[0]; if (!f) return; const ok = await Sound.setFile(k, f); fill(); err(ok ? '' : 'badFile'); };
  $('#b-test').onclick = async () => { err(await Sound.tryOut(soundButtons)); soundButtons(); };
  $('#b-on').onclick = async e => { e.preventDefault(); Sound.stopTest(); const p = await Sound.turn(!Sound.on); err(p); soundButtons(); awake(); if (!p) { $('#d-sound').close(); if (Sound.on) note(T('soundReady')); } }; $('#d-sound').addEventListener('close', () => { Sound.stopTest(); soundButtons(); });
}
const get = (f, tries = 3) => fetch(`data/${f}.json`).then(r => { if (!r.ok) throw new Error(f); return r.json(); }).catch(e => tries > 1 ? new Promise(w => setTimeout(w, 1500)).then(() => get(f, tries - 1)) : Promise.reject(e));
addEventListener('DOMContentLoaded', () => Promise.all([get('map'), get('cities')]).then(([m, p]) => { map = m; places = p; steps = m.steps; NEWYEAR = Date.UTC(m.year, 0, 1); me = findMe(); build(); controls(); labels(); setInterval(draw, 100); document.body.dataset.ready = '1'; }).catch(e => { console.error(e); note(T('noData')); noteUntil = Infinity; }));
