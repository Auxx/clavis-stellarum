// What a visit to the hub offers in 0.4.0: research, build mode, a mini game and the next mission
// (REQ-HUB-005 to 009). The state is kept only while the page is open.
{
  const $ = (i) => document.getElementById(i), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const svg = (d, c = '') => `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const I = {
    tick: 'm5 12 5 5 9-10', arrow: 'M5 12h14m-6-6 6 6-6 6', cross: 'M6 6l12 12M18 6 6 18', none: 'M6 12h12',
    lab: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9', build: 'M4 21V9l8-5 8 5v12M4 21h16M9 21v-7h6v7', game: 'M4 4h6v6H4zM14 14h6v6h-6zM10 7h7v7M7 10v7h7',
    sun: 'M12 8a4 4 0 1 0 .01 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M5 19l1.500-1.500M17.500 6.500 19 5', wall: 'M3 6h18v12H3zM3 12h18M9 6v6M15 6v6M12 12v6M6 12v6M18 12v6', heart: 'M3 12h4l2-6 4 12 3-8 1 2h4', aim: 'M12 5a7 7 0 1 0 .01 0M12 2v6M12 16v6M2 12h6M16 12h6',
    turret: 'M4 20h12M6 20v-6h8v6M10 14V9h10M10 9H7v5', fuel: 'M13 2 5 14h6l-1 8 9-13h-7z', crate: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9', drop: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z', paw: 'M12 12c-3 0-5 3-5 5s2 3 5 3 5-1 5-3-2-5-5-5zM6 10v.01M10 6v.01M14 6v.01M18 10v.01', flag: 'M6 21V4h12l-3 4 3 4H6',
  };
  const RESEARCH = {
    flare: { name: 'Flare protection', icon: 'sun', what: 'Damage that a flare does to units in the open', from: '2 a second', to: '1' },
    wall: { name: 'Stronger walls', icon: 'wall', what: 'Health of every wall', from: '300', to: '450' },
    tough: { name: 'Tougher infantry', icon: 'heart', what: 'Health of all infantry', from: '100%', to: '120%', needs: 'clinic' },
    sharp: { name: 'Sharper infantry', icon: 'aim', what: 'Damage that infantry does', from: '100%', to: '115%', needs: 'clinic' },
    turret: { name: 'Stronger turrets', icon: 'turret', what: 'Damage a gun turret does each second', from: '25', to: '30', needs: 'workshop' },
    plant: { name: 'More productive plants', icon: 'fuel', what: 'Fuel from each fuel plant', from: '100', to: '120', needs: 'workshop' },
    load: { name: 'Larger loads', icon: 'crate', what: 'Substrate a harvester carries', from: '100', to: '130', needs: 'market' },
    pump: { name: 'Faster pumps', icon: 'drop', what: 'Water from each pump, per second', from: '1', to: '1.25', needs: 'market' },
  };
  const BUILD = {
    clinic: { name: 'Clinic', gives: ['Research for infantry', 'Mini game: Implant tuning'] },
    workshop: { name: 'Workshop', gives: ['Research for turrets and fuel plants', 'Mini game: Grid rerouting'] },
    market: { name: 'Market', gives: ['Research for harvesters and pumps', 'More goods on the square'] },
  };
  const GAMES = {
    hack: { name: 'Supply hack', icon: 'crate', boost: 'Harvesters gather 25% faster', how: 'Open a path from the bottom to the yellow supply store. A number counts the traps that touch a node, diagonals included. The third trap raises the alarm.' },
    tune: { name: 'Implant tuning', icon: 'heart', boost: 'All units do 10% more damage', needs: 'clinic', how: 'Watch the implants light up, then press them in the same order. The signal grows for three rounds. The third mistake burns out the implant.' },
    grid: { name: 'Grid rerouting', icon: 'fuel', boost: 'Buildings go up 25% faster', needs: 'workshop', how: 'Turn the tiles so that power flows from the reactor to all three systems. A flare hits in 60 seconds.' },
  };
  const MISSIONS = {
    foundation: { name: 'Foundation' },
    hot: { name: 'The hot edge', what: 'Take a second camp past El Mandato along the hot side, and hold both.', tags: [['sun', 'Many flares'], ['flag', 'An outpost on the way']], harder: 'El Mandato has fortified the shelters.' },
    dark: { name: 'The dark edge', what: 'Put pumps on a large ice deposit, then destroy the outpost beyond it.', tags: [['paw', 'Much wildlife'], ['flag', 'An outpost in the east']], harder: 'El Mandato has taken the ice.' },
    tower: { name: 'Collateral', what: 'Hijack a broadcast tower with a repair bot, and hold it.', tags: [['flag', 'Strong guards'], ['sun', 'Some flares']] },
  };
  const DEBTS = { 2: 411230, 3: 428655, 4: 451940 };
  const PEOPLE = { airlock: ['Anselm Dietz', 'Airlock 4'], stores: ['Tobiah Penrose', 'Stores'], dispatch: ['Ilse Brandt', 'Dispatch'], survey: ['Dr Amélie Roux', 'Survey'] };

  // ---- the state of the campaign
  let S;
  const fresh = () => ({ visit: 2, known: [], built: [], turned: null, ...newVisit() });
  const newVisit = () => ({ research: null, building: null, played: null, won: false });
  const canBuild = () => S.visit >= 3, canPlay = () => S.visit >= 3;
  const options = () => Object.keys(RESEARCH).filter((k) => !S.known.includes(k) && (!RESEARCH[k].needs || S.built.includes(RESEARCH[k].needs)));
  const games = () => Object.keys(GAMES).filter((k) => !GAMES[k].needs || S.built.includes(GAMES[k].needs));
  const offers = () => (S.visit === 2 ? ['foundation'] : S.visit === 3 ? ['hot', 'dark'] : ['tower', S.turned]);
  function win(mission) {
    if (S.research) S.known.push(S.research);
    if (S.building) S.built.push(S.building);
    if (S.visit === 3) S.turned = mission === 'hot' ? 'dark' : 'hot';
    S = { ...S, visit: S.visit + 1, ...newVisit() };
  }

  // ---- the city, in layers as in the game
  const pan = $('pan'); let fit, brushes = [], seconds = 25;
  function drawCity() {
    const h = pan.clientHeight, w = pan.clientWidth; if (!h || !w) return;
    const width = Math.max(w, Math.round((City.CITY_MIN_WIDTH / City.CITY_HEIGHT) * h)), before = fit ? (pan.scrollLeft + w / 2) / fit.width : 0.5;
    $('scene').style.width = `${width}px`; fit = { ...City.fitCity(width, h), width };
    $('hub').classList.toggle('low', h < 520); $('hub').classList.toggle('fits', width <= w); pan.classList.toggle('wide', width > w);
    const ratio = Math.min(devicePixelRatio, Math.sqrt((3840 * 2160) / (width * h)));
    $('city').replaceChildren(); brushes = [];
    for (const layer of City.CITY_LAYERS) {
      const a = layer.area, clamp = (v, m) => Math.max(0, Math.min(v, m)), l = clamp(fit.x + a.left * fit.scale, width), t = clamp(fit.y + a.top * fit.scale, h), r = clamp(fit.x + a.right * fit.scale, width), b = clamp(fit.y + a.bottom * fit.scale, h);
      if (r - l < 1 || b - t < 1) continue;
      const c = document.createElement('canvas'); c.width = Math.ceil((r - l) * ratio); c.height = Math.ceil((b - t) * ratio); c.style.cssText = `left:${l}px;top:${t}px;width:${r - l}px;height:${b - t}px`; $('city').append(c);
      const g = c.getContext('2d'), brush = new City.CityBrush(g), seen = { left: (l - fit.x) / fit.scale, right: (r - fit.x) / fit.scale, top: 0, bottom: 900 };
      const draw = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(fit.scale * ratio, 0, 0, fit.scale * ratio, (fit.x - l) * ratio, (fit.y - t) * ratio); layer.draw(brush, { debt: DEBTS[S.visit] ?? DEBTS[4], seconds }, seen); };
      draw(); if (layer.moves) brushes.push(draw);
    }
    marks(); pan.scrollLeft = before * width - w / 2; slide();
  }
  let last = 0; const turn = (t) => { requestAnimationFrame(turn); if (calm.matches || t - last < 30) return; seconds += Math.min(t - last, 100) / 1000; last = t; for (const d of brushes) d(); }; requestAnimationFrame(turn);
  const slide = () => { $('less').disabled = pan.scrollLeft < 8; $('more').disabled = pan.scrollLeft > pan.scrollWidth - pan.clientWidth - 8; };
  const spot = (m) => { const q = City.project(...m); return [fit.x + q.x * fit.scale, fit.y + q.y * fit.scale]; };
  const mark = (id, m, small, big, c = '') => { const [x, y] = spot(m); return `<div class="mark ${c}" style="left:${x}px;top:${y}px"><button data-mark="${id}"><i class="l"></i><i class="p"></i><small>${small}</small><b>${big}</b></button></div>`; };
  function marks() {
    const site = (k) => { const s = Buildings.SITES[k], g = Object.entries(GAMES).find(([, v]) => v.needs === k); return S.building === k ? mark(`site-${k}`, s.marker, 'Under construction', BUILD[k].name, 'busy') : mark(`own-${k}`, s.marker, g ? g[1].name : 'New', BUILD[k].name, 'own'); };
    $('marks').innerHTML = City.CITY_PLACES.map((p) => mark(`talk-${p.id}`, p.marker, ...PEOPLE[p.id], p.id === 'airlock' ? 'aside' : '')).join('') + Object.keys(BUILD).filter((k) => S.building === k || S.built.includes(k)).map(site).join('');
  }
  const lookAt = (k) => { const [x] = spot(Buildings.SITES[k].marker); pan.scrollTo({ left: x - pan.clientWidth / 2, behavior: calm.matches ? 'auto' : 'smooth' }); };

  function sync() { for (const k of Object.keys(BUILD)) { const s = S.built.includes(k) ? 'done' : S.building === k ? 'building' : undefined; if (s) Buildings.state[k] = s; else delete Buildings.state[k]; } }
  function draw(city = true) {
    if (city) { sync(); drawCity(); }
    const over = S.visit > 4;
    $('visits').innerHTML = [2, 3, 4].map((v) => `<button data-v="${v}" aria-label="After mission ${v}" aria-pressed="${v === S.visit}">${v}</button>`).join('');
    $('debt').textContent = (DEBTS[S.visit] ?? DEBTS[4]).toLocaleString('en-GB');
    $('has').textContent = S.known.length ? `Researched: ${S.known.map((k) => RESEARCH[k].name.toLowerCase()).join(', ')}` : '';
    const chip = (id, icon, name, state, set) => `<button class="button ${set ? 'set' : ''}" data-open="${id}">${svg(set ? I.tick : I[icon])}<span><b>${name}</b><small>${state}</small></span>${set ? '' : '<span class="sign" aria-hidden="true">!</span>'}</button>`;
    $('todo').innerHTML = over ? '' : [
      chip('research', 'lab', 'Research', S.research ? RESEARCH[S.research].name : 'Choose one', S.research),
      canBuild() ? chip('build', 'build', 'Build', S.building ? BUILD[S.building].name : 'Choose one', S.building) : '',
      canPlay() ? chip('game', 'game', 'Mini game', S.played ? (S.won ? 'Boost won' : 'No boost') : 'One attempt', S.played) : '',
    ].join('');
    $('next').textContent = over ? 'Start over' : S.visit === 2 ? 'Next mission: Foundation' : 'Choose a mission';
  }

  // ---- dialogs
  let from, onClose, picked;
  function dialog({ title, lead, body, foot, w = 760, closed }) {
    if ($('cover').hidden) from = document.activeElement?.dataset?.open ?? document.activeElement?.id;
    onClose = closed; $('toast').classList.remove('on'); $('dialog').className = ''; $('dialog').style.setProperty('--w', `${w}px`);
    $('dialog').innerHTML = `<header><h2 id="title">${title}</h2>${lead ? `<p>${lead}</p>` : ''}</header><div class="body">${body}</div><footer>${foot}</footer>`;
    $('cover').hidden = false; $('hub').inert = $('proto').inert = true; $('dialog').focus();
  }
  function close() { onClose?.(); onClose = null; $('cover').hidden = true; $('hub').inert = $('proto').inert = false; (document.querySelector(`[data-open="${from}"]`) ?? $(from) ?? $('next'))?.focus({ preventScroll: true }); }
  const tick = svg(I.tick, 'tick'), btn = (act, text, main = '') => `<button class="button ${main}" data-act="${act}">${text}</button>`;
  const refresh = (id) => { for (const c of document.querySelectorAll('.card')) c.setAttribute('aria-pressed', c.dataset.pick === picked); if (id) $('confirm').disabled = !picked; };
  const confirm = (act, text) => `<button class="button primary" id="confirm" data-act="${act}" ${picked ? '' : 'disabled'}>${text}</button>`;

  function research() {
    picked = S.research;
    const card = (k) => { const r = RESEARCH[k]; return `<button class="card" data-pick="${k}" aria-pressed="${k === picked}">${svg(I[r.icon], 'ico')}<b>${r.name}</b><p><em>${r.what}</em></p><span class="gain"><s>${r.from}</s>${svg(I.arrow)}<strong>${r.to}</strong></span>${tick}</button>`; };
    const groups = [...new Set(options().map((k) => RESEARCH[k].needs))];
    const body = groups.map((n) => `${groups.length > 1 || n ? `<h3>${n ? BUILD[n].name : 'General'}</h3>` : ''}<div class="cards row">${options().filter((k) => RESEARCH[k].needs === n).map(card).join('')}</div>`).join('');
    dialog({ title: 'Research', lead: 'Choose one. It works from the next mission on, for the rest of the campaign.', body, foot: `<p>You can change it until you win the next mission.</p>${btn('close', 'Cancel')}${confirm('research', 'Research it')}` });
  }
  function build() {
    picked = S.building;
    const free = Object.keys(BUILD).filter((k) => !S.built.includes(k));
    dialog({ title: 'Build', lead: 'Choose one building. It is ready once you have won the next mission.', w: 860,
      body: `<div class="cards">${free.map((k) => `<button class="card pic" data-pick="${k}" aria-pressed="${k === picked}"><canvas data-b="${k}"></canvas><b>${BUILD[k].name}</b><ul class="plain">${BUILD[k].gives.map((g) => `<li>${svg(I.tick)}<span>${g}</span></li>`).join('')}</ul>${tick}</button>`).join('')}</div>`,
      foot: `<p>You can change it until you win the next mission.</p>${btn('close', 'Cancel')}${confirm('build', 'Build it')}` });
    for (const c of document.querySelectorAll('canvas[data-b]')) picture(c);
  }
  /** The building where it will stand, without what is in front of it. */
  function picture(c) {
    const k = c.dataset.b, s = Buildings.SITES[k], W = (c.width = c.clientWidth * devicePixelRatio), H = (c.height = c.clientHeight * devicePixelRatio), g = c.getContext('2d'), b = new City.CityBrush(g);
    const low = City.project(s.x + s.w / 2, 0, s.z), high = City.project(s.x + s.w / 2, s.h + (k === 'market' ? 5 : 3), s.z + s.d / 2), z = Math.min(H / ((low.y - high.y) * 1.35), W / (s.w * low.scale * 1.5));
    g.setTransform(z, 0, 0, z, W / 2 - low.x * z, H * 0.5 - ((low.y + high.y) / 2) * z);
    const sky = g.createLinearGradient(0, high.y - 60, 0, low.y); sky.addColorStop(0, '#7d3f45'); sky.addColorStop(1, '#a3543f'); g.fillStyle = sky; g.fillRect(-3000, -3000, 9000, 9000);
    b.fill(City.topOf(-200, s.z - 60, 200, s.z + s.d + 6, 0), '#7f4a48'); b.seed(200); Buildings.draw[k](b, s);
  }

  // The belt, with the land that each side holds. Red is in the middle, and the ring round it closes.
  function map(k) {
    const won = S.visit === 4 ? (S.turned === 'hot' ? 'dark' : 'hot') : null, own = '#3a86d6', path = { hot: 'M52 82C84 34 140 34 214 48', dark: 'M52 100C84 150 140 146 214 132', tower: 'M62 90H112' }[k], end = { hot: [214, 48], dark: [214, 132], tower: [118, 90] }[k];
    const held = (x, y, r = 13) => `<circle cx="${x}" cy="${y}" r="${r + 7}" fill="${own}" opacity=".3" stroke="none"/><path d="M${x - r * 0.7} ${y + r * 0.5}v-${r * 0.8}l${r * 0.7}-${r * 0.6} ${r * 0.7} ${r * 0.6}v${r * 0.8}z" fill="${own}" stroke="#14181f"/>`;
    return `<svg class="map" viewBox="0 30 320 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="g${k}" x2="0" y2="1"><stop stop-color="#e07b3c"/><stop offset=".3" stop-color="#b8735a"/><stop offset=".68" stop-color="#6f4a5c"/><stop offset="1" stop-color="#26304f"/></linearGradient></defs><path d="M0 0h320v180H0z" fill="url(#g${k})" stroke="none"/><g stroke="none" fill="#14181f" opacity=".14"><path d="M0 40q80-20 160 0t160-6v14q-80 14-160 0T0 52zM0 134q80 18 160 0t160 6v12q-80-16-160 0T0 146z"/></g><path d="M118 62l44-18 50 12 14 34-16 34-48 12-42-16-10-30z" fill="#a33a34" opacity=".85" stroke="#14181f"/><g fill="#33191c" stroke="none"><path d="M158 76h26v24h-26zM150 86h8v14h-8zM184 82h9v18h-9z"/></g><circle cx="118" cy="90" r="5" fill="#e9e9e9" stroke="#14181f"/>${held(40, 91)}${won ? held(...(won === 'hot' ? [214, 48] : [214, 132]), 9) : ''}<path d="${path}" stroke="#ffd24d" stroke-width="4" stroke-dasharray="1 9"/><circle cx="${end[0]}" cy="${end[1]}" r="10" stroke="#ffd24d" stroke-width="4"/></svg>`;
  }
  function missions() {
    picked = null;
    if (S.visit === 2) { picked = 'foundation'; return ready(); }
    dialog({ title: 'Choose the next mission', lead: S.visit === 3 ? 'Two ways round El Mandato. The one you turn down comes back once, harder.' : 'One of these is the mission you turned down.', w: 860,
      body: `<div class="cards">${offers().map((k) => { const m = MISSIONS[k], hard = S.turned === k; return `<button class="card pic" data-pick="${k}" aria-pressed="false">${map(k)}<b>${m.name}</b><p>${m.what}</p><div class="tags">${m.tags.map(([i, t]) => `<span>${svg(I[i])}${t}</span>`).join('')}</div>${hard ? `<p style="color:var(--goal)">Harder now: ${m.harder}</p>` : ''}${tick}</button>`; }).join('')}</div>`,
      foot: `${btn('close', 'Back')}${confirm('ready', 'Hear the briefing')}` });
  }
  // Only research and the building are asked about (AC-HUB-005.3).
  const left = () => [!S.research && options().length ? 'research' : '', canBuild() && !S.building ? 'a building' : ''].filter(Boolean);
  function ready() {
    const gone = left();
    if (gone.length) return dialog({ title: 'Start without everything?', w: 520, body: `<p>You haven't chosen ${gone.join(' or ')} in this visit. After you win the mission, the chance is gone.</p>`, foot: `${btn('close', 'Back to the city')}${btn('brief', 'Go on', 'primary')}` });
    brief();
  }
  function brief() {
    const has = [...S.known, S.research].filter(Boolean).map((k) => [RESEARCH[k].name, `${RESEARCH[k].what}: ${RESEARCH[k].from} → ${RESEARCH[k].to}`]);
    if (S.won) has.push([`Boost from ${GAMES[S.played].name}`, `${GAMES[S.played].boost}, in this mission only`]);
    dialog({ title: MISSIONS[picked].name, w: 560, lead: 'Here the briefing and the mission would follow. In the prototype, choose how it ends.',
      body: `<h3>What you take with you</h3><ul class="plain">${has.length ? has.map(([a, b]) => `<li>${svg(I.tick)}<span><b>${a}</b><br>${b}</span></li>`).join('') : `<li class="no">${svg(I.none)}<span>Nothing yet</span></li>`}</ul>`,
      foot: `${btn('lose', 'Mission lost')}${btn('win', 'Mission won', 'primary')}` });
  }

  function gameList() {
    if (S.played) return dialog({ title: GAMES[S.played].name, w: 480, body: `<p>${S.won ? `Boost won: ${GAMES[S.played].boost.toLowerCase()} in the next mission.` : 'No boost this time.'} You can play again after the next mission.</p>`, foot: btn('close', 'Close', 'primary') });
    if (games().length === 1) return intro('hack');
    picked = null;
    dialog({ title: 'Mini game', lead: 'You can play one of these before the next mission.', w: 640, body: `<div class="cards row">${games().map((k) => `<button class="card" data-pick="${k}" aria-pressed="false">${svg(I[GAMES[k].icon], 'ico')}<b>${GAMES[k].name}</b><p><em>${GAMES[k].boost}</em></p>${tick}</button>`).join('')}</div>`, foot: `${btn('close', 'Cancel')}${confirm('intro', 'Continue')}` });
  }
  function intro(k) { picked = k; const g = GAMES[k]; dialog({ title: g.name, w: 520, body: `<p>${g.how}</p><h3>If you win</h3><ul class="plain"><li>${svg(I.tick)}<span>${g.boost} in the next mission</span></li></ul><p style="margin-top:12px;color:var(--soft)">You have one attempt. Losing costs nothing.</p>`, foot: `${btn('close', 'Not now')}${btn('play', 'Start', 'primary')}` }); }
  let running;
  function play(k) {
    S.played = k; S.won = false; draw(false); from = 'game';
    dialog({ title: GAMES[k].name, w: 460, body: '<div id="info"></div><div id="board"></div><div id="result" role="status"></div>', foot: `<span id="tools" style="margin-right:auto"></span>${btn('giveup', 'Give up')}`, closed: () => { running?.stop(); running = null; } });
    $('dialog').className = 'playing';
    running = Games[k]((won) => {
      S.won = won; draw(false);
      $('result').innerHTML = `<div class="end ${won ? 'won' : ''}">${svg(won ? I.tick : I.cross)}<span><b>${won ? 'Boost won' : { hack: 'Alarm raised', tune: 'Implant burnt out', grid: 'The flare hit first' }[k]}</b>${won ? `${GAMES[k].boost} in the next mission.` : 'No boost this time. Nothing else is lost.'}</span></div>`;
      document.querySelector('#dialog footer').innerHTML = btn('close', 'Back to the city', 'primary'); $('result').scrollIntoView({ block: 'nearest' }); document.querySelector('#dialog footer .button').focus({ preventScroll: true });
    });
    window.solve = () => running.solve(); // for trying the end without playing
  }

  let hush; const toast = (t) => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(hush); hush = setTimeout(() => $('toast').classList.remove('on'), 3200); };
  const ACT = {
    close, intro: () => intro(picked), play: () => play(picked), ready, brief,
    research() { S.research = picked; close(); draw(false); },
    build() { S.building = picked; close(); draw(); lookAt(picked); },
    giveup() { if (document.querySelector('#dialog footer .sure')) return close(); document.querySelector('#dialog footer').innerHTML = `<p>Give up? This was your one attempt.</p><button class="button" data-act="stay">Go on playing</button>${btn('giveup', 'Give up', 'primary sure')}`; },
    stay() { document.querySelector('#dialog footer').innerHTML = btn('giveup', 'Give up'); },
    lose() { close(); draw(false); toast('Nothing is lost. You can change your choices and try again, or take the other mission.'); },
    win() { const was = S.building; win(picked); close(); draw(); if (was) lookAt(was); toast(S.visit > 4 ? 'This is where 0.4.0 ends. The story goes on in a later version.' : was ? `The ${BUILD[was].name.toLowerCase()} is ready.` : 'Mission won. A new visit begins.'); },
  };
  $('dialog').addEventListener('click', (e) => { const c = e.target.closest('[data-pick]'), a = e.target.closest('[data-act]'); if (c) { picked = c.dataset.pick; refresh(true); } else if (a) ACT[a.dataset.act](); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('cover').hidden) { if (running && !document.querySelector('.end')) ACT.giveup(); else close(); } });
  $('todo').onclick = (e) => { const b = e.target.closest('[data-open]'); if (b) ({ research, build, game: gameList })[b.dataset.open](); };
  $('next').onclick = () => { if (S.visit > 4) { S = fresh(); draw(); } else missions(); };
  $('marks').onclick = (e) => {
    const m = e.target.closest('[data-mark]')?.dataset.mark; if (!m) return; const [kind, k] = m.split('-');
    if (kind === 'talk') return toast('Conversations work as they do now, so the prototype leaves them out.');
    if (kind === 'site') return build();
    const g = Object.keys(GAMES).find((x) => GAMES[x].needs === k);
    if (S.visit > 4) return; if (!g) return research(); S.played ? gameList() : intro(g);
  };
  // Goes to a visit with some choices made on the way there.
  $('visits').onclick = (e) => { const v = +e.target.closest('[data-v]')?.dataset.v; if (!v) return; S = fresh(); if (v > 2) { S.research = 'flare'; win('foundation'); } if (v > 3) { S.research = 'wall'; S.building = 'clinic'; win('hot'); } draw(); $('visits').querySelector(`[data-v="${v}"]`).focus(); };
  const look = (d) => pan.scrollBy({ left: d * pan.clientWidth * 0.7, behavior: calm.matches ? 'auto' : 'smooth' }); $('less').onclick = () => look(-1); $('more').onclick = () => look(1);
  pan.addEventListener('scroll', slide, { passive: true });
  let grab = null; pan.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && !e.target.closest('button')) grab = e.clientX + pan.scrollLeft; }); addEventListener('pointermove', (e) => { if (grab !== null) pan.scrollLeft = grab - e.clientX; }); addEventListener('pointerup', () => (grab = null));
  let wait; new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(drawCity, 100); }).observe(pan);
  S = fresh(); draw(); Promise.allSettled(['500 20px Saira', '700 20px Saira'].map((f) => document.fonts.load(f))).then(drawCity);
}
