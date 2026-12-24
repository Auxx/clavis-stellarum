// A mock-up of what the mission HUD still lacks (D-35.10): goals, portraits and past messages.
{
  const $ = (i) => document.getElementById(i), M2 = STORY.missions[1], M3 = STORY.missions[2];
  const line = (m, when) => m.radio.find((r) => r[0] === when);
  const OPEN = '<svg viewBox="0 0 18 18"><path d="M9 1l8 8-8 8-8-8z" fill="#ffd24d" stroke="#14181f" stroke-width="1.5"/></svg>';
  const DONE = '<svg viewBox="0 0 18 18"><path d="M2 9.5l5 5L16 4" fill="none" stroke="#14181f" stroke-width="5.5"/><path d="M2 9.5l5 5L16 4" fill="none" stroke="#8fd694" stroke-width="3"/></svg>';
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const RIG_AT = [560, 330], RIDGE = [900, 250], CAMP = [250, 430];
  // ---- the story of this demo
  const say = (m, when, n = 0) => { const r = m.radio[m.radio.indexOf(line(m, when)) + n]; return { who: r[1], text: r[2] }; };
  const steps = [
    ['The mission starts', () => { goal(M2.goals[0], { at: RIG_AT }); radio(say(M2, 'The mission starts')); }],
    ['The squad reaches the rig: a goal is done', () => { finish(0); goal(M2.goals[1], { at: RIG_AT }); radio(say(M2, 'A unit reaches the rig')); }],
    ['The rig is repaired: a goal with a countdown', () => { finish(1); goal(M2.goals[2], { at: RIG_AT, left: 240 }); radio(say(M2, 'The rig is repaired')); }],
    ['A pack attacks: an alert and a message', () => { note({ kind: 'alert', text: 'The survey rig is under attack', at: RIG_AT, life: 9 }); radio(say(M2, 'The second pack is seen')); }],
    ['A flare is coming: alert, warning, message', () => { note({ kind: 'alert', text: 'A rifle squad is under attack', at: RIG_AT, life: 9 }); note({ kind: 'warning', text: 'Flare in', count: true, life: 20 }); radio(say(M2, 'Halfway through the reading')); }],
    ['The patrol comes: a goal with a count', () => { finish(2); goal(M2.goals[3], { at: RIDGE, count: '2/7' }); radio(say(M2, 'The patrol is seen')); radio(say(M2, 'The patrol is seen', 1)); }],
    ['Mission 3: three goals at once, the most there can be', () => { goals = []; notes = []; log = []; goal(M3.goals[2], { at: CAMP }); goal(M3.goals[3], { at: CAMP, count: '1/2' }); goal(M3.goals[4], { left: 95 }); radio(say(M3, 'The refinery is finished')); }],
  ];
  let goals, notes, log, queue, at_, time, paused, menu, page, ticket;
  function goal(text, o) { goals.push({ text, fresh: 3, ...o }); }
  function finish(i) { const g = goals[i]; if (g.done) return; g.done = true; g.fade = 4; }
  function note(o) { notes.push({ id: ++ticket, born: time, ...o }); }
  // Messages wait for each other, so that they are read in order (AC-STO-002.3).
  function radio(o) { queue.push(o); }
  const RANK = { alert: 0, warning: 1, radio: 2 };
  const talk = (m, t = '') => `<div class="radio${m.who === 'mandato' ? ' foe' : ''}">${portrait(m.who)}<div>${t ? `<time>${t}</time>` : ''}<strong>${STORY.people[m.who].name}</strong>${m.text}</div></div>`;
  const put = (e, html) => { if (e.dataset.was !== html) { e.dataset.was = html; e.innerHTML = html; } };
  function draw() {
    $('bar').innerHTML = [['Sub.', '640'], ['Water', '212 +1.5/s'], ['Fuel', '120 / 95']].map(([a, b]) => `<span><span>${a}</span> ${b}</span>`).join('');
    const shown = goals.filter((g) => !g.done || g.fade > 0);
    // Only what changes is replaced, so that an animation isn't started again.
    const key = shown.map((g) => g.text + !!g.done).join();
    if ($('goals').dataset.key !== key) { $('goals').dataset.key = key; $('goals').innerHTML = shown.map((g) => `<li><button class="outlined ${g.done ? 'done' : g.seen ? '' : 'new'}" data-g="${goals.indexOf(g)}"><i>${g.done ? DONE : OPEN}</i><span>${g.text}</span><b></b></button></li>`).join(''); for (const g of shown) g.seen = true; }
    [...$('goals').children].forEach((e, i) => { const g = shown[i]; e.querySelector('b').textContent = g.done ? '' : g.left ? clock(g.left) : g.count ?? ''; });
    const strip = matchMedia('(max-width:40rem) and (orientation:portrait)').matches; document.documentElement.style.setProperty('--strip', strip ? `${$('goals').offsetHeight}px` : '0px');
    $('game').classList.toggle('menu', menu); $('menu').hidden = !menu; $('right').hidden = !menu;
    const list = [...notes].sort((a, b) => RANK[a.kind] - RANK[b.kind] || b.id - a.id);
    $('game').classList.toggle('stopped', paused); $('notes').hidden = menu || !list.length || (paused && page === 'log'); $('icon').hidden = !menu || !list.length; if (list[0]) $('icon').className = list[0].kind === 'radio' ? '' : list[0].kind;
    put($('notes'), list.map((n) => `<li class="${n.kind === 'radio' ? '' : n.kind}">${n.kind === 'radio' ? talk(n) : n.at ? `<button data-x="${n.at[0]}" data-y="${n.at[1]}"><span>${n.text}</span><u>Show</u></button>` : `<p>${n.count ? `${n.text} ${Math.ceil(n.life)} seconds` : n.text}</p>`}</li>`).join(''));
    $('paused').hidden = !paused; $('pause').textContent = paused ? 'Continue' : 'Pause';
    if (paused) dialog();
    const s = steps[at_]; $('step').disabled = !s || paused; put($('step'), paused ? '<small>The game is paused</small>Press Continue to go on' : s ? `<small>Next event (${at_ + 1} of ${steps.length})</small>${s[0]}` : '<small>That was all</small>Start over to see it again');
    pin();
  }
  function dialog() {
    const d = $('paused'); d.classList.toggle('wide', page === 'log'); const was = d.dataset.was;
    put(d, page === 'log'
      ? `<h2>Messages</h2><ul class="log" tabindex="0">${log.map((m) => `<li>${talk(m, clock(m.time))}</li>`).join('')}</ul><button class="button primary" data-do="back">Back</button>`
      : `<h2>Game paused</h2><ul class="list" aria-label="Goals">${goals.map((g) => `<li class="${g.done ? 'done' : ''}"><i>${g.done ? DONE : OPEN}</i><span>${g.text}</span>${g.done ? '' : `<b>${g.left ? clock(g.left) : g.count ?? ''}</b>`}</li>`).join('')}</ul><div class="choices"><button class="button primary" data-do="go">Continue</button><button class="button" data-do="log"${log.length ? '' : ' disabled'}>Messages (${log.length})</button><div class="row"><button class="button">Restart</button><button class="button">Leave</button></div></div>`);
    if (was !== d.dataset.was && page === 'log') { const l = d.querySelector('.log'); l.scrollTop = l.scrollHeight; }
  }
  // ---- the clock. Reading time stands still while the game is paused or a menu covers the list.
  function tick(dt) {
    if (paused) return;
    time += dt;
    for (const g of goals) { if (g.fade > 0) g.fade -= dt; if (g.left && !g.done) g.left = Math.max(1, g.left - dt); }
    if (!menu) {
      for (const n of notes) n.life -= dt; notes = notes.filter((n) => n.life > 0);
      if (queue.length && !notes.some((n) => n.kind === 'radio' && time - n.born < n.read)) { const m = queue.shift(), read = 4 + m.text.length * 0.06; log.push({ ...m, time: time + 60 }); note({ kind: 'radio', ...m, read, life: read * 1.8 }); }
    }
  }
  function reset() { goals = []; notes = []; log = []; queue = []; at_ = 0; time = 0; paused = false; menu = false; page = ''; ticket = 0; next(); }
  function next() { const s = steps[at_++]; // Whoever steps on has read what was said.
    while (queue.length) log.push({ ...queue.shift(), time: time + 60 }); notes = notes.filter((n) => n.kind !== 'radio'); if (s) s[1](); tick(0.01); draw(); }

  // ---- the ground
  const W = 1200, H = 760; let cam = [...RIG_AT], zoom = 1.5, fly = 0;
  function ground() {
    const cv = $('map'), r = Math.min(2, devicePixelRatio || 1), k = zoom * r; cv.width = W * k; cv.height = H * k; cv.style.width = `${W * zoom}px`; cv.style.height = `${H * zoom}px`;
    c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); let seed = 21; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    R(0, 0, W, H, 0, '#dbae6c');
    for (let i = 0; i < 60; i++) { const x = rnd() * W, y = rnd() * H, a = 45 + rnd() * 60, b = 12 + rnd() * 18; smooth(i % 2 ? '#e2b878' : '#d3a463', Array.from({ length: 11 }, (_, j) => { const g = (j / 11) * TAU, m = 1 + (rnd() - 0.5) * 0.35; return [x + Math.cos(g) * a * m, y + Math.sin(g) * b * m]; })); }
    for (let i = 0; i < 4200; i++) { const p = rnd(); D(rnd() * W, rnd() * H, 0.25 + rnd() * 0.45, p < 0.5 ? 'rgba(130,82,34,.35)' : 'rgba(255,236,196,.55)'); }
    for (const [fx, fy] of [[700, 200], [330, 560], [880, 520]]) { smooth('#a8683c', Array.from({ length: 9 }, (_, j) => [fx + Math.cos((j / 9) * TAU) * (58 + rnd() * 14), fy + Math.sin((j / 9) * TAU) * (38 + rnd() * 10)])); for (let i = 0; i < 14; i++) crystal(fx + (rnd() - 0.5) * 90, fy + (rnd() - 0.5) * 56, 3 + rnd() * 2.4); }
    nest(700, 120); overhang(440, 210); wreck(760, 400); overhang(930, 330); overhang(190, 250); slab(640, 235, 0.4);
    surveyRig(...RIG_AT, 0, 1); squad(500, 370, -0.3, 0); squad(525, 402, -0.2, 0); squad(610, 385, -0.6, 0); scout(600, 285, -0.6, -0.4, BLUE, 0); repairBot(520, 325, 0.2, 1, BLUE, 1);
    for (const [x, y, a] of [[660, 300, 2.8], [672, 318, 2.9], [676, 292, 2.6]]) nipper(x, y, a, x);
    for (const [x, y] of [[880, 230], [905, 262]]) { scout(x, y, 2.8, 2.6, RED, 0); chevrons(x, y - 18); }
    rover(CAMP[0], CAMP[1], 0.3); beacon(CAMP[0] + 30, CAMP[1] - 6, 25);
  }
  const target = () => goals.find((g) => !g.done && g.at);
  function pin() {
    const g = target(), v = $('game'), x0 = Math.min(0, Math.max(v.clientWidth - W * zoom, v.clientWidth / 2 - cam[0] * zoom)), y0 = Math.min(44, Math.max(v.clientHeight - H * zoom, v.clientHeight / 2 - cam[1] * zoom));
    $('map').style.transform = `translate(${x0}px,${y0}px)`; $('pin').hidden = !g; if (!g) return;
    $('pin').style.transform = `translate(${x0 + g.at[0] * zoom}px,${y0 + (g.at[1] - 48) * zoom}px)`;
    if (!$('pin').firstChild) $('pin').innerHTML = '<svg viewBox="0 0 44 44"><path class="ring" d="M22 6l16 16-16 16L6 22z" fill="none" stroke="#ffd24d" stroke-width="2.5"/><path d="M22 10l12 12-12 12-12-12z" fill="#ffd24d" stroke="#14181f" stroke-width="2.5"/></svg>';
  }
  function look(to) { const from = [...cam], t0 = performance.now(), id = ++fly; const go = (t) => { if (id !== fly) return; const u = Math.min(1, (t - t0) / 350), e = u * (2 - u); cam = from.map((v, i) => v + (to[i] - v) * e); pin(); if (u < 1) requestAnimationFrame(go); }; requestAnimationFrame(go); }
  $('map').addEventListener('pointerdown', (e) => { $('map').setPointerCapture(e.pointerId); fly++; const o = [e.clientX, e.clientY, ...cam]; $('map').onpointermove = (m) => { const v = $('game'), hw = v.clientWidth / 2 / zoom, hh = v.clientHeight / 2 / zoom; cam = [Math.min(W - hw, Math.max(hw, o[2] - (m.clientX - o[0]) / zoom)), Math.min(H - hh, Math.max(hh, o[3] - (m.clientY - o[1]) / zoom))]; pin(); }; });
  for (const n of ['pointerup', 'pointercancel']) $('map').addEventListener(n, () => ($('map').onpointermove = null));

  // ---- the buttons
  $('menu').innerHTML = `<h2>Build</h2>${[['Fuel plant', '300 substrate'], ['Refinery', '600 substrate'], ['Water pump', '250 substrate'], ['Barracks', '300 substrate'], ['Gun turret', '350 substrate'], ['Wall', '20 substrate']].map(([a, b]) => `<button class="button">${a}<small>${b}</small></button>`).join('')}`;
  $('step').onclick = next; $('again').onclick = reset;
  $('pause').onclick = () => { paused = !paused; page = ''; draw(); };
  $('camp').onclick = () => { look(CAMP); menu = true; draw(); }; $('clear').onclick = $('icon').onclick = () => { menu = false; draw(); };
  $('goals').onclick = (e) => { const b = e.target.closest('[data-g]'), g = b && goals[b.dataset.g]; if (g?.at) look(g.at); };
  $('notes').onclick = (e) => { const b = e.target.closest('[data-x]'); if (b) look([+b.dataset.x, +b.dataset.y]); };
  $('paused').onclick = (e) => { const d = e.target.closest('[data-do]')?.dataset.do; if (!d) return; if (d === 'go') paused = false; page = d === 'log' ? 'log' : ''; draw(); };
  addEventListener('keydown', (e) => { if (e.code === 'Space' && !e.target.closest('#demo')) { e.preventDefault(); $('pause').click(); } });
  addEventListener('resize', draw);
  ground(); reset(); cam = [560, 330]; pin();
  setInterval(() => { tick(0.25); draw(); }, 250);
}
