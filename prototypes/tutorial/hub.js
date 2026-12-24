// The hub screen, its people and the story panels below it.
{
  const $ = (i) => document.getElementById(i);
  const money = (n) => n.toLocaleString('en-GB');
  const skin = { brandt: ['#f1cfb4', '#d9a98a'], penrose: ['#8d5b3e', '#6d432c'], dietz: ['#dba783', '#b97f5c'], roux: ['#c58c66', '#a06b49'] };

  // Heads are drawn round (0,0), about 40 wide. The player's face is never shown.
  function head(id) {
    if (id === 'you' || id === 'mandato') {
      const [l, m, d] = id === 'you' ? ['#7db8f0', '#3a86d6', '#245c9c'] : ['#ff9c86', '#e2513f', '#a02f27'];
      return `<path fill="${d}" d="M-23 4C-25-16-13-27 0-27S25-16 23 4c-1 13-9 20-23 20S-22 17-23 4z"/><path fill="${m}" d="M-23 2C-24-16-13-27 0-27 10-27 18-21 21-10 10-19-10-14-14 6c-2 9 0 14 3 17C-19 20-22 13-23 2z"/>
      <path fill="#1f1a22" d="M-15-5c6-6 27-6 33 0 1 12-3 18-16 18S-16 8-15-5z"/><path fill="${id === 'you' ? '#f2a154' : '#ffb39f'}" opacity=".75" d="M-11-4c5-3 11-4 17-3L-4 9c-5-2-7-6-7-13z"/><path fill="${l}" d="M-14-19c6-6 14-7 21-5-8 0-14 3-19 9z"/>${id === 'mandato' ? '<path fill="#f0b93a" d="M0-27l3 5 6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1z"/>' : ''}`;
    }
    const [s, k] = skin[id];
    const face = `<path fill="${k}" d="M-7 14h14v14H-7z"/><path fill="${s}" d="M-16-6c0-13 7-19 16-19s16 6 16 19c0 14-7 25-16 25S-16 8-16-6z"/><path fill="${k}" d="M16-6c0 14-7 25-16 25 7-5 10-13 10-24 0-8-1-14-4-18 7 3 10 9 10 17z" opacity=".75"/>`;
    const eyes = (y = -3, c = '#2a1c1a') => `<ellipse cx="-6.5" cy="${y}" rx="2" ry="2.3" fill="${c}"/><ellipse cx="6.5" cy="${y}" rx="2" ry="2.3" fill="${c}"/>`;
    const brow = (a, b, c) => `<path d="M-10.5 ${a}l7 ${b}M10.5 ${a}l-7 ${b}" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`;
    const nose = `<path d="M0-2l-2.4 6.5h3" fill="none" stroke="${k}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
    const mouth = (d) => `<path d="${d}" fill="none" stroke="#6b2f2a" stroke-width="2" stroke-linecap="round"/>`;
    if (id === 'brandt') return `<path fill="#8f8a94" d="M-21 14C-25-14-17-30 0-30s25 16 21 44l-7 1V-8h-28v23z"/>${face}<path fill="#b9b4bd" d="M-19-3c-1-17 6-26 19-26 12 0 20 8 19 26-3-8-6-12-9-14-8 5-18 6-24 5-2 2-4 5-5 9z"/>${eyes()}${brow(-9, .6, '#6f6a74')}${nose}${mouth('M-5 11h10')}<path d="M-19-2C-20-24-10-32 0-32S20-24 19-2" fill="none" stroke="#33292d" stroke-width="3"/><rect x="-23" y="-6" width="7" height="13" rx="3" fill="#33292d"/><path d="M-19 7c1 7 6 9 12 9" fill="none" stroke="#33292d" stroke-width="2"/><circle cx="-6" cy="16" r="2.4" fill="#7db8f0"/>`;
    if (id === 'penrose') return `${face}<path fill="#5a4a42" d="M-16-8l2 9-3-2zM16-8l-2 9 3-2z"/><path fill="#245c9c" d="M-19-11c0-13 9-18 19-18s19 5 19 18z"/><path fill="#3a86d6" d="M-19-11c0-13 9-18 19-18 4 0 8 1 11 3C-2-26-9-20-10-11z"/><path fill="#1c4675" d="M-21-12h34c6 0 11 2 13 5-10-2-36-1-47 0z"/>${eyes(-2)}<g fill="rgba(191,224,238,.25)" stroke="#f0d9a0" stroke-width="1.8"><circle cx="-7" cy="-2" r="6"/><circle cx="7" cy="-2" r="6"/><path d="M-1-2h2" /></g>${nose}<path fill="#e4ddd6" d="M0 6c4-2 10 0 12 5-5-1-8 1-12 0-4 1-7-1-12 0 2-5 8-7 12-5z"/>${mouth('M-4 13c3 2 5 2 8 0')}`;
    if (id === 'dietz') return `${face}<path fill="#8a6a55" opacity=".55" d="M-16-7c0-12 7-18 16-18s16 6 16 18c-3-6-6-9-16-9s-13 3-16 9z"/><path fill="#8a6a55" opacity=".4" d="M-13 6c3 4 7 3 13 3s10 1 13-3c-2 8-7 13-13 13S-11 14-13 6z"/>${eyes()}${brow(-9, 1.6, '#5d4334')}${nose}<path d="M4-14l7 12" stroke="#f0c9ae" stroke-width="1.8" stroke-linecap="round"/>${mouth('M-5 12c3-1 7-1 10 1')}`;
    return `<g fill="#2c1c22">${[[-17, -12, 10], [-10, -22, 10], [2, -26, 11], [13, -20, 10], [18, -9, 9], [-20, 1, 8], [20, 3, 8], [-18, 12, 7], [18, 13, 7]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>${face}<path fill="#2c1c22" d="M-16-8c1-11 7-17 16-17s15 6 16 17c-6-7-10-8-16-8s-10 1-16 8z"/><path d="M-18-13h36" stroke="#4a3138" stroke-width="4"/><g fill="#f2a154" stroke="#4a3138" stroke-width="2"><rect x="-15" y="-20" width="13" height="9" rx="4"/><rect x="2" y="-20" width="13" height="9" rx="4"/></g><path d="M-12-18l4 0M5-18l4 0" stroke="#fff0d0" stroke-width="1.6"/>${eyes(-1)}${brow(-6.4, -.6, '#2c1c22')}${nose}${mouth('M-5 11c3 2 7 2 10-1')}`;
  }
  // The upper body, below a head at (0,0).
  const coat = {
    you: ['#3a86d6', '#245c9c', '<path fill="#e9e4d8" d="M-13 27h26v7h-26z"/><path fill="#ffdf87" d="M12 44h12v5H12z"/>'],
    mandato: ['#e2513f', '#a02f27', '<path fill="#403a32" d="M-13 27h26v7h-26z"/><path stroke="#f0b93a" stroke-width="3" d="M-30 40l12 6M30 40l-12 6"/>'],
    brandt: ['#2f4a6e', '#22364f', '<path fill="#e9e4d8" d="M-9 25L0 42l9-17 5 3L0 54-14 28z"/><path fill="#7db8f0" d="M16 44h12v4H16z"/>'],
    penrose: ['#c98a45', '#a26b30', '<path fill="#3a86d6" d="M-15 32h30v40h-30z"/><path stroke="#245c9c" stroke-width="4" d="M-12 24v12M12 24v12"/><path stroke="#ffdf87" stroke-width="2.4" d="M4 42v10M9 42v10"/>'],
    dietz: ['#3a86d6', '#245c9c', '<ellipse cy="27" rx="17" ry="6" fill="#e9e4d8"/><ellipse cy="25.6" rx="12" ry="4" fill="#403a32"/><path fill="#7d7568" d="M-33 38h10v7h-10zM23 38h10v7H23z"/>'],
    roux: ['#e9dcc6', '#c8b69b', '<path fill="#c9561f" d="M-15 21c10 7 20 7 30 0l3 8c-12 9-24 9-36 0z"/><path fill="#a8441a" d="M5 32l9 0 3 24-9 1z"/>'],
  };
  const torso = (id) => { const [m, d, x] = coat[id]; return `<path fill="${m}" d="M-39 66c0-26 7-36 28-41h22c21 5 28 15 28 41z"/><path fill="${d}" d="M39 66c0-26-7-36-28-41H6c14 8 17 20 17 41z"/>${x}`; };
  const face = (id) => `<svg viewBox="-42 -38 84 84" role="img" aria-label="${STORY.people[id].name}">${torso(id)}${head(id)}</svg>`;
  const figure = (id, x, y, sit) => {
    const [m, d] = coat[id], p = STORY.people[id], surname = p.name.split(' ').at(-1), w = surname.length * 9 + 24;
    const legs = sit ? '<path fill="#33292d" d="M-20 88h26c12 0 18 5 18 14v34H9v-28h-29z"/><path fill="#46393c" d="M-20 88h22c10 0 14 6 14 14v34H4v-26h-24z"/>' : '<path fill="#33292d" d="M-19 100h17l-1 54h-14zM2 100h17l-3 54H3z"/>';
    return `<g class="who" data-who="${id}" tabindex="0" role="button" aria-label="Talk to ${p.name}" transform="translate(${x} ${y}) scale(.98)"><ellipse cx="6" cy="${sit ? 138 : 156}" rx="42" ry="8" fill="#1d0e12" opacity=".45"/>${legs}<path fill="${m}" d="M-24 60h48l2 ${sit ? 36 : 50}h-52z"/><path fill="${d}" d="M10 60h14l2 ${sit ? 36 : 50}H12z"/><g>${torso(id)}</g><path fill="${m}" d="M-39 64h14l1 34c0 5-12 5-13 0z"/><path fill="${d}" d="M25 64h14l-2 34c-1 5-13 5-13 0z"/><path d="M-25 66v30M25 66v30" stroke="#1d0e12" stroke-width="1.6" opacity=".35"/><circle cx="-31" cy="104" r="6" fill="${skin[id][0]}"/><circle cx="31" cy="104" r="6" fill="${skin[id][1]}"/>${head(id)}
    <g class="tag" transform="translate(0 -56)"><rect x="${-w / 2}" y="-15" width="${w}" height="26" rx="6"/><text y="4">${surname}</text><circle class="dot" cx="${w / 2}" cy="-13" r="7"/></g><rect class="halo" x="-52" y="-76" width="104" height="240" rx="12"/></g>`;
  };

  // ---- the city
  const win = (x, y, n, m, w = 9, h = 7, gx = 16, gy = 15) => { let s = ''; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) s += `<rect x="${x + i * gx}" y="${y + j * gy}" width="${w}" height="${h}" fill="${(i * 7 + j * 5 + x) % 4 ? '#ffd98a' : '#7a4038'}"/>`; return s; };
  // A building with its sun shield, which faces the star on the left.
  const block = (x, y, w, sign, col, body = '') => `<path fill="#1d0e12" opacity=".35" d="M${x + w} ${y + 40}l46 24v396H${x + w}z"/><rect x="${x}" y="${y}" width="${w}" height="${470 - y}" fill="#5b3a40"/><rect x="${x + w * .62}" y="${y}" width="${w * .38}" height="${470 - y}" fill="#482c33"/><rect x="${x - 6}" y="${y - 10}" width="${w + 12}" height="14" rx="3" fill="#8a5a50"/><path fill="#d98a4e" d="M${x - 34} ${y + 6}l20-24 10 0v${442 - y}l-30 16z"/><path fill="#8d4a37" d="M${x - 14} ${y - 18}h10v${442 - y}l-10 5z"/>${body}<rect x="${x + 18}" y="${y + 18}" width="${w - 36}" height="38" rx="5" fill="#1d0e12"/><rect x="${x + 21}" y="${y + 21}" width="${w - 42}" height="32" rx="4" fill="none" stroke="${col}" stroke-width="2.4"/><text x="${x + w / 2}" y="${y + 45}" text-anchor="middle" fill="${col}" style="font:700 22px Saira,sans-serif">${sign}</text>`;
  function city(debt) {
    const rows = [['7738', '388,120'], ['7739', '502,665'], ['7740', 'Closed'], ['7741', money(debt)], ['7742', '397,010'], ['7743', 'Closed']];
    return `<svg viewBox="0 0 1200 600" preserveAspectRatio="xMidYMax slice" aria-label="The central city of Hartmann-Valois in permanent sunset">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#43203a"/><stop offset=".5" stop-color="#a8433a"/><stop offset=".8" stop-color="#f09a52"/></linearGradient><linearGradient id="star" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe0a0"/><stop offset="1" stop-color="#ff8a4c"/></linearGradient><linearGradient id="st" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a9604a"/><stop offset="1" stop-color="#5d3438"/></linearGradient></defs>
<rect width="1200" height="600" fill="url(#sky)"/><circle cx="112" cy="250" r="150" fill="#ffb46a" opacity=".25"/><circle cx="112" cy="250" r="104" fill="url(#star)"/>
<path fill="#d9764a" opacity=".7" d="M0 312l90-34 120 22 130-46 150 40 170-52 150 44 160-36 230 40v200H0z"/><path fill="#8d3f3c" d="M0 366l140-40 90 20 110-30 200 34 210-36 180 30 270-26v180H0z"/>
<g fill="#6b2f37"><path d="M330 356V190h22v166zM366 356V226h16v130zM395 356v-96a26 26 0 0 1 52 0v96zM1010 350V170h20v180zM1044 350V206h14v144z"/><path d="M340 240h70v7h-70zM1020 260h80v7h-80z"/><rect x="620" y="250" width="70" height="130"/><rect x="700" y="216" width="46" height="170"/><rect x="930" y="250" width="70" height="120"/></g>
<g class="stack"><path fill="#ffd257" d="M334 188c-6-18 4-22 6-38 10 14 18 24 9 38z"/><path fill="#fff0c0" d="M338 188c-3-9 2-12 3-19 5 7 8 12 5 19z"/></g>${win(628, 260, 4, 6)}${win(706, 226, 2, 9)}${win(938, 260, 4, 5)}
<g transform="translate(424 146)"><path fill="#3b2027" d="M20 88h8v90h-8zM186 88h8v90h-8z"/><rect width="216" height="92" rx="4" fill="#245c9c"/><rect x="4" y="4" width="208" height="84" rx="3" fill="#3a86d6"/><circle cx="180" cy="46" r="23" fill="#7db8f0"/><path d="M168 46c6-9 12 9 24 0M168 55c6-9 12 9 24 0M168 37c6-9 12 9 24 0" stroke="#fff" stroke-width="3" fill="none"/><text x="14" y="38" fill="#fff" style="font:700 21px Saira,sans-serif">Breathe easy.</text><text x="14" y="66" fill="#d6eef8" style="font:500 17px Saira,sans-serif">Pay monthly.</text></g>
${block(182, 262, 176, 'Airlock 4', '#ffd257', `<path fill="#2b1519" d="M214 470V368a56 56 0 0 1 112 0v102z"/><path fill="#8f877a" d="M224 470V370a46 46 0 0 1 92 0v100z"/><path fill="#6b6458" d="M268 324h4v146h-4z"/><circle cx="270" cy="396" r="15" fill="#e9e4d8"/><path stroke="#403a32" stroke-width="4" d="M270 383v26M257 396h26"/>`)}
${block(436, 286, 196, 'Stores', '#ff9c5a', `<rect x="456" y="362" width="156" height="92" fill="#2b1519"/><rect x="456" y="362" width="156" height="92" fill="#ffd98a" opacity=".28"/>${[0, 1, 2].map((i) => `<g transform="translate(${470 + i * 50} 368)"><rect width="26" height="36" rx="8" fill="#3a86d6"/><circle cx="13" cy="8" r="8" fill="#1f1a22"/></g>`).join('')}`)}
${block(716, 210, 214, 'Dispatch', '#7db8f0', `<g><rect x="738" y="278" width="170" height="150" rx="4" fill="#140a0d"/><text x="750" y="300" fill="#dcb99d" style="font:700 15px Saira,sans-serif">Account</text><text x="896" y="300" text-anchor="end" fill="#dcb99d" style="font:700 15px Saira,sans-serif">Owed</text>${rows.map(([a, b], i) => `${a === '7741' ? `<rect x="742" y="${306 + i * 20}" width="162" height="20" fill="#ffd257"/>` : ''}<g fill="${a === '7741' ? '#33241a' : b === 'Closed' ? '#ff7a5c' : '#ffd98a'}" style="font:700 15px Saira,sans-serif"><text x="750" y="${321 + i * 20}">${a}</text><text x="896" y="${321 + i * 20}" text-anchor="end">${b}</text></g>`).join('')}</g>`)}
${block(1002, 268, 170, 'Survey', '#c9b1f5', `<rect x="1022" y="346" width="130" height="86" rx="4" fill="#8fb3c4"/><path fill="#5f4058" d="M1034 432c4-34 20-52 44-52s46 14 50 52z"/><path fill="#c9561f" d="M1066 380l8-22 8 22zM1084 382l5-14 7 16z"/><path fill="#fff" opacity=".3" d="M1022 346h38l-30 86h-8z"/>`)}
<path fill="none" stroke="#2b1519" stroke-width="3" d="M356 270q40 50 82 24M630 296q46 40 88-52M928 230q36 60 76 44M0 150q190 90 440-20"/>
<path fill="url(#st)" d="M0 462h1200v138H0z"/><path fill="#7a4440" d="M0 462h1200v9H0z"/><g fill="#ffd98a" opacity=".16"><path d="M214 471h112l40 129H150zM456 471h156l40 129H420zM738 471h170l40 129H700zM1022 471h130l40 129H990z"/></g><path stroke="#7d4640" stroke-width="2" d="M0 530h1200M130 471L60 600M400 471l-10 129M680 471l20 129M960 471l60 129"/>
<path fill="#33292d" d="M172 536h118v9H172zM182 545h9v34h-9zM270 545h9v34h-9z"/><path fill="#46393c" d="M172 530h118v8H172z"/>
${figure('dietz', 226, 440, 1)}${figure('penrose', 534, 424)}${figure('brandt', 952, 424)}${figure('roux', 1104, 424)}</svg>`;
  }

  // ---- talking
  let visit = 0, lines = [], at_ = 0, who = '', opener;
  const heard = [new Set(), new Set(), new Set()];
  const available = () => (STORY.visits[visit].brandt ? 'brandt' : '');
  function drawHub() {
    const v = STORY.visits[visit], next = STORY.missions[visit + 1];
    $('pan').innerHTML = city(v.debt); $('debt').textContent = money(v.debt);
    $('folk').innerHTML = ['dietz', 'penrose', 'roux', 'brandt'].map((p) => `<button data-who="${p}">${face(p)}<span>${STORY.people[p].name.split(' ').at(-1)}</span></button>`).join('');
    $('brief').innerHTML = next ? `<small>Next mission</small>${next.title}` : `<small>No mission yet</small>Ask Dispatch`;
    marks();
    $('visits').innerHTML = STORY.visits.map((x, i) => `<button aria-pressed="${i === visit}" data-v="${i}">After mission ${i + 1}</button>`).join('');
  }
  const marks = () => { for (const e of document.querySelectorAll('#hub [data-who]')) { const h = heard[visit].has(e.dataset.who); e.classList.toggle('done', h); e.classList.toggle('new', !h); } };
  const linesOf = (p) => (p === 'brandt' ? STORY.visits[visit].brandt ?? STORY.missions[visit + 1].briefing : STORY.visits[visit].talks[p]);
  function show() {
    const [p, t] = lines[at_], q = STORY.people[p], last = at_ === lines.length - 1;
    $('face').innerHTML = face(p); $('speaker').innerHTML = `${q.name}<span>${q.role}</span>`; $('say').textContent = t;
    $('count').textContent = `${at_ + 1} of ${lines.length}`; $('next').textContent = !last ? 'Next' : who === 'brandt' && !available() ? 'Start mission' : 'Done';
  }
  function talk(p, from) { who = p; lines = linesOf(p); at_ = 0; opener = from; $('talk').hidden = false; show(); $('next').focus({ preventScroll: true }); }
  function close(done) { if (done) heard[visit].add(who); $('talk').hidden = true; marks(); $('folk').querySelector(`[data-who=${who}]`).focus({ preventScroll: true }); }
  $('hub').addEventListener('click', (e) => { const p = e.target.closest('[data-who]'); if (p && $('talk').hidden) talk(p.dataset.who, p); });
  $('hub').addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('talk').hidden) close(false); if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.who')) { e.preventDefault(); talk(e.target.dataset.who); } });
  $('brief').onclick = () => talk('brandt'); $('leave').onclick = () => close(false);
  $('next').onclick = () => { if (at_ < lines.length - 1) { at_++; show(); } else close(true); };
  $('visits').onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; visit = +b.dataset.v; $('talk').hidden = true; drawHub(); $('visits').children[visit].focus(); };
  drawHub();
  $('pan').scrollLeft = 60;

  // ---- statements. The amounts are an example of one way each mission can go.
  const bills = [
    ['Arrival fee', [['Balance brought from Earth', 96400], ['Passage to Proxima b, one way', 310000], ['Arrival fee', 950], ['Suit hire', 4200], ['Air, 8 minutes', 560], ['Company shade, 2 flares', 300], ['Lease of survey recorder', 530]], -1500],
    ['First instalment', [['Balance', 411440], ['Interest', 4937], ['Air, 11 minutes', 770], ['Company shade, 1 flare', 150], ['Transport of 2 rocket squads', 1200], ['Wear of survey rig', 428]], -5000],
    ['Foundation', [['Balance', 413925], ['Interest', 4967], ['Lease of camp centre', 18000], ['Air, 16 minutes', 1120], ['Company shade, 1 flare', 150], ['Rounding', 3]], -7000],
  ];
  function bill(n) {
    const [title, rows, pay] = bills[n], sum = rows.reduce((a, r) => a + r[1], pay);
    if (sum !== STORY.visits[n].debt) console.error('The statement does not add up', title, sum);
    $('bill').innerHTML = `<h3>Statement of account</h3><p>Account 7741. Mission: ${title}, completed.</p><dl>${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${money(b)}</dd></div>`).join('')}<div class="pay"><dt>Your pay</dt><dd>−${money(-pay)}</dd></div><div class="sum"><dt>You owe</dt><dd>${money(sum)}</dd></div></dl><p style="margin-top:12px">Thank you for choosing Hartmann-Valois.</p>`;
    $('bills').innerHTML = bills.map((b, i) => `<button aria-pressed="${i === n}" data-n="${i}">${b[0]}</button>`).join('');
  }
  $('bills').onclick = (e) => { const b = e.target.closest('[data-n]'); if (b) { bill(+b.dataset.n); $('bills').children[+b.dataset.n].focus(); } }; bill(0);

  // ---- the radio script
  function script(n) {
    const m = STORY.missions[n];
    $('missions').innerHTML = STORY.missions.map((x, i) => `<button aria-pressed="${i === n}" data-n="${i}">${i + 1}. ${x.title}</button>`).join('');
    $('goals').innerHTML = m.goals.map((g) => `<li>${g}</li>`).join('');
    $('script').innerHTML = [...m.briefing.map(([p, t]) => ['Briefing', p, t]), ...m.radio].map(([w, p, t]) => `<li>${face(p)}<div><small>${w}</small><b>${STORY.people[p].name}:</b> ${t}</div></li>`).join('');
  }
  $('missions').onclick = (e) => { const b = e.target.closest('[data-n]'); if (b) { script(+b.dataset.n); $('missions').children[+b.dataset.n].focus(); } }; script(0);
}
