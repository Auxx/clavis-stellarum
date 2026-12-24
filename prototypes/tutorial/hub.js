// The hub screen, its people and the story panels below it.
{
  const $ = (i) => document.getElementById(i);
  const money = (n) => n.toLocaleString('en-GB');
  const face = portrait;

  // ---- the city, with a marker for every place where somebody can be talked to
  // Dark things close to the viewer, which slide past faster than the city.
  const frame = {
    left: '<svg viewBox="0 0 300 900"><path fill="#180b14" d="M0 0h74l-8 250 26 8v26l-28 6-8 330 30 10v24L56 664l-6 236H0z"/><path fill="#2c1722" d="M74 0l-8 250 26 8v5l-34-9L62 0zM64 290l-8 330 30 10v5l-38-10 6-335z"/><g fill="none" stroke="#180b14"><path stroke-width="13" d="M22 640q90 20 110 90t-10 170"/><path stroke-width="5" d="M70 40q110 90 230 70M66 120q80 120 234 40"/></g><path fill="#180b14" d="M0 812h232v14H0zM0 868h260v32H0zM40 820h9v50h-9zM104 820h9v50h-9zM168 820h9v50h-9zM224 820h9v50h-9z"/><path fill="#7a4038" d="M0 810h232v4H0z"/></svg>',
    right: '<svg viewBox="0 0 300 900"><path fill="#180b14" d="M300 0h-62l10 210-40 12v22l42 8 8 300-52 14v26l56 8 6 300h32z"/><path fill="#a3583f" d="M238 0l10 210-40 12v5l46-11L245 0zM250 252l8 300-52 14v5l58-14-8-305z"/><g fill="none" stroke="#180b14"><path stroke-width="5" d="M240 60Q140 150 0 96M246 130Q150 220 0 150"/><path stroke-width="10" d="M262 590q-60 40-64 120t20 190"/></g><path fill="#180b14" d="M96 826h204v14H96zM70 874h230v26H70zM108 832h9v46h-9zM170 832h9v46h-9zM232 832h9v46h-9z"/><path fill="#c9764a" d="M96 824h204v4H96z"/></svg>',
  };
  const MIN = 1480; // how much of the 900 high picture is always there to look at
  let k = 1, wide = 0;
  function city() {
    const pan = $('pan'), h = pan.clientHeight, w = pan.clientWidth, before = wide ? (pan.scrollLeft + w / 2) / wide : 0.5;
    $('hub').classList.toggle('low', h < 420); k = h / City.H; wide = Math.max(w, Math.round(MIN * k));
    $('view').style.width = `${wide}px`; City.draw($('city'), wide, h, STORY.visits[visit].debt);
    for (const s of ['left', 'right']) { $(s).innerHTML = frame[s]; $(s).style.width = `${300 * k}px`; }
    $('spots').innerHTML = ['dietz', 'penrose', 'brandt', 'roux'].map((p) => { const [x, y] = City.at(p), { name: who, place: name } = STORY.people[p]; return `<button class="spot" data-who="${p}" style="left:${wide / 2 + x * k}px;top:${y * k}px" aria-label="${name}: talk to ${who}"><i></i><span><small>${who}</small><b>${name}</b></span></button>`; }).join('');
    pan.scrollLeft = before * wide - w / 2; slide(); marks();
  }
  function slide() {
    const pan = $('pan'), rest = wide - pan.clientWidth, x = pan.scrollLeft;
    $('left').style.transform = `translateX(${-x * 0.5}px)`; $('right').style.transform = `translateX(${(rest - x) * 0.5}px)`;
    $('hub').classList.toggle('fits', rest < 9); edges();
  }
  // Two arrows say that there is more to see, and whether somebody there has news.
  function edges() {
    const pan = $('pan'), a = pan.scrollLeft, b = a + pan.clientWidth, seen = { less: a < 8, more: b > wide - 8 }, all = [...document.querySelectorAll('.spot')];
    for (const id of ['less', 'more']) { $(id).disabled = seen[id]; $(id).classList.toggle('new', all.some((e) => e.classList.contains('new') && (id === 'less' ? e.offsetLeft < a : e.offsetLeft > b))); }
  }

  // ---- talking
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let visit = 0, lines = [], at_ = 0, who = '', opener;
  const heard = [new Set(), new Set(), new Set()];
  const available = () => (STORY.visits[visit].brandt ? 'brandt' : '');
  function drawHub() {
    const v = STORY.visits[visit], next = STORY.missions[visit + 1];
    city(); $('debt').textContent = money(v.debt);
$('brief').innerHTML = next ? `<small>Next mission</small>${next.title}` : `<small>No mission yet</small>Ask Dispatch`;
    marks();
    $('visits').innerHTML = STORY.visits.map((x, i) => `<button aria-pressed="${i === visit}" data-v="${i}">After mission ${i + 1}</button>`).join('');
  }
  const marks = () => { for (const e of document.querySelectorAll('#hub [data-who]')) { const h = heard[visit].has(e.dataset.who); e.classList.toggle('done', h); e.classList.toggle('new', !h); } edges(); };
  const linesOf = (p) => (p === 'brandt' ? STORY.visits[visit].brandt ?? STORY.missions[visit + 1].briefing : STORY.visits[visit].talks[p]);
  function show() {
    const [p, t] = lines[at_], q = STORY.people[p], last = at_ === lines.length - 1;
    $('face').innerHTML = face(p); $('speaker').innerHTML = `${q.name}<span>${q.role}</span>`; $('say').textContent = t;
    $('count').textContent = `${at_ + 1} of ${lines.length}`; $('next').textContent = !last ? 'Next' : who === 'brandt' && !available() ? 'Start mission' : 'Done';
  }
  function talk(p, from) { who = p; lines = linesOf(p); at_ = 0; opener = from; $('talk').hidden = false; $('pan').scrollTo({ left: document.querySelector(`.spot[data-who=${p}]`).offsetLeft - $('pan').clientWidth / 2, behavior: calm.matches ? 'auto' : 'smooth' }); show(); $('next').focus({ preventScroll: true }); }
  function close(done) { if (done) heard[visit].add(who); $('talk').hidden = true; marks(); document.querySelector(`.spot[data-who=${who}]`).focus({ preventScroll: true }); }
  $('hub').addEventListener('click', (e) => { const p = e.target.closest('[data-who]'); if (p && $('talk').hidden) talk(p.dataset.who, p); });
  $('hub').addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('talk').hidden) close(false); });
  $('brief').onclick = () => talk('brandt'); $('leave').onclick = () => close(false);
  $('next').onclick = () => { if (at_ < lines.length - 1) { at_++; show(); } else close(true); };
  $('visits').onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; visit = +b.dataset.v; $('talk').hidden = true; drawHub(); $('visits').children[visit].focus(); };
  drawHub();
  $('pan').addEventListener('scroll', slide, { passive: true });
  const look = (d) => $('pan').scrollBy({ left: d * $('pan').clientWidth * 0.7, behavior: calm.matches ? 'auto' : 'smooth' });
  $('less').onclick = () => look(-1); $('more').onclick = () => look(1);
  // With a mouse the picture can be dragged. Touch scrolls it by itself.
  let grab = null;
  $('pan').addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && !e.target.closest('.spot')) grab = e.clientX + $('pan').scrollLeft; });
  addEventListener('pointermove', (e) => { if (grab !== null) $('pan').scrollLeft = grab - e.clientX; }); addEventListener('pointerup', () => (grab = null));
  let size = '', shown = true, last = 0;
  new ResizeObserver(() => { const s = `${$('pan').clientWidth}x${$('pan').clientHeight}`; if (size && s !== size) city(); size = s; }).observe($('pan'));
  new IntersectionObserver(([e]) => (shown = e.isIntersecting)).observe($('pan'));
  document.fonts.load('700 20px Saira').then(city, () => {});
  const turn = (t) => { if (shown && !calm.matches && t - last > 32) { last = t; City.paint(t / 1000); } requestAnimationFrame(turn); }; requestAnimationFrame(turn);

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
