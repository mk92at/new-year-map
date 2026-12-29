/* Webcams: a short built-in list plus the visitor's own YouTube links, kept in this browser. YouTube is contacted only after a click. */
const CAMS = [      // checked live and embeddable on 29 December 2026; live streams come and go
  { yt: 'wVtzYZkjQS8', utc: 13, en: ['Auckland', 'harbour and bridge'], de: ['Auckland', 'Hafen und Brücke'] },
  { yt: '5uZa3-RMFos', utc: 11, en: ['Sydney', 'opera house and Harbour Bridge'], de: ['Sydney', 'Oper und Hafenbrücke'] },
  { yt: '-JQkNlyGREk', utc: 10.5, en: ['Adelaide', 'hills and sky'], de: ['Adelaide', 'Hügel und Himmel'] },
  { yt: '6pg1lv1JxyA', utc: 10, en: ['Brisbane', 'skyline'], de: ['Brisbane', 'Skyline'] },
  { yt: 'nu6NE55_X7A', utc: 9, en: ['Tokyo', 'Tokyo Tower'], de: ['Tokio', 'Tokyo Tower'] },
  { yt: 'dfVK7ld38Ys', utc: 9, en: ['Tokyo', 'Shibuya crossing'], de: ['Tokio', 'Shibuya-Kreuzung'] },
  { yt: 'tn07-5zWlug', utc: 8, en: ['Hong Kong', 'view from the Peak'], de: ['Hongkong', 'Blick vom Peak'] },
  { yt: 'jGK19cpq4M0', utc: 8, en: ['Singapore', 'business district'], de: ['Singapur', 'Geschäftsviertel'] },
  { yt: '8mltOWUgzW0', utc: 7, en: ['Hanoi', 'city and Vinh Tuy Bridge'], de: ['Hanoi', 'Stadt und Vinh-Tuy-Brücke'] },
  { yt: 'yiuvnpY7ncQ', utc: 7, en: ['Bangkok', 'Chao Phraya river'], de: ['Bangkok', 'Fluss Chao Phraya'] }];
const videoId = u => { u = String(u).trim(); return u.match(/^(?:https?:\/\/)?(?:[\w-]+\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be)\/(?:.*?[?&]v=|live\/|embed\/|shorts\/)?([\w-]{11})(?![\w-])/)?.[1] || ''; };
const Cams = (() => {
  let own = [], open = null;
  try { const v = JSON.parse(recall('cams')); if (Array.isArray(v)) own = v.filter(c => c && /^[\w-]{11}$/.test(c.yt) && typeof c.name === 'string').map(c => ({ yt: c.yt, name: c.name.slice(0, 60) })); } catch {}
  const save = () => remember('cams', own.length ? JSON.stringify(own) : undefined), title = c => c.name ?? c[lang].join(', ');
  function show(c) {
    open = c; const f = $('#cam .film'); f.replaceChildren(); $('#cam').hidden = !c; document.body.classList.toggle('cam', !!c); $('#b-cam').classList.toggle('on', !!c); if (!c) return;
    const i = el('iframe', f); i.allow = 'autoplay; encrypted-media; fullscreen'; i.allowFullscreen = true; i.title = title(c); i.referrerPolicy = 'strict-origin-when-cross-origin'; i.src = `https://www.youtube-nocookie.com/embed/${c.yt}?autoplay=1&mute=1&playsinline=1&rel=0`; labels();
  }
  function row(c, mine) {
    const li = el('li', $('#cams')), b = el('button', li, title(c), 'go'); b.type = 'button'; if (c === open) b.classList.add('on'); if (c.utc != null) { b.append(' '); el('small', b, new Date(now() + c.utc * HOUR).toISOString().slice(11, 16)); } b.onclick = () => { show(c); $('#d-cam').close(); };
    if (mine) { const x = el('button', li, '×', 'del'); x.type = 'button'; x.title = T('remove', { c: c.name }); x.setAttribute('aria-label', x.title); x.onclick = () => { own = own.filter(o => o !== c); save(); if (open === c) show(null); list(); }; }
  }
  function list() { $('#cams').replaceChildren(); own.forEach(c => row(c, true)); CAMS.forEach(c => row(c)); }
  function add() {
    const yt = videoId($('#c-url').value), err = $('#d-cam .error'); if (!yt) return put(err, T('badTube')); put(err, '');
    const name = $('#c-name').value.trim() || T('ownCam', { n: own.length + 1 }); own = [{ yt, name }, ...own.filter(c => c.yt !== yt)].slice(0, 30); save(); $('#c-url').value = $('#c-name').value = ''; list(); $('#cams').firstChild.scrollIntoView({ block: 'nearest' });
  }
  function labels() {
    put($('#b-cam'), T('cam')); put($('#d-cam h2'), T('camTitle')); put($('#d-cam .lead'), T('camLead')); put($('#d-cam .close'), T('close')); put($('#c-add'), T('add')); put($('#c-close'), T('camClose')); if (open) put($('#cam h2'), title(open));
    for (const [q, k] of [['#c-url', 'camUrl'], ['#c-name', 'camName']]) { $(q).placeholder = T(k); $(q).setAttribute('aria-label', T(k)); } if ($('#d-cam').open) list();
  }
  function controls() {
    $('#b-cam').onclick = () => { put($('#d-cam .error'), ''); list(); $('#d-cam').showModal(); }; $('#c-close').onclick = () => show(null); $('#c-add').onclick = add;
    for (const q of ['#c-url', '#c-name']) $(q).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
  }
  return { labels, controls, close: () => open && show(null), get open() { return open; } };
})();
