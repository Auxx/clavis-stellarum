// The three mini games in a dialog of the hub. The rules are in ../mini-games/puzzles.js.
const Games = (() => {
  const P = Puzzles, $ = (i) => document.getElementById(i);
  const TRAP = '<svg viewBox="0 0 24 24"><path d="M12 1l3 6 7-2-3 6 4 5-7 1-1 6-5-4-6 3 1-7-5-4 7-2z"/></svg>', FLAG = '<svg viewBox="0 0 24 24"><path d="M5 2h3v20H5zM9 3l12 5-12 6z"/></svg>', STORE = '<svg viewBox="0 0 24 24"><path d="M2 7l10-5 10 5v2H2zM3 11h18v11H3z"/></svg>';
  const PADS = ['M12 2l10 18H2z', 'M4 4h16v16H4z', 'M12 2a10 10 0 1 0 .01 0z', 'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z'];
  const SYSTEMS = [['Radar', 'M34 34a24 24 0 0 0 32 32zM56 36l10-10 8 8-10 10z'], ['Turret', 'M34 46h20v24H34zM46 50h32v10H46zM28 70h32v6H28z'], ['Water pump', 'M50 24c12 16 18 24 18 32a18 18 0 0 1-36 0c0-8 6-16 18-32z']];
  const pips = (n, what) => `<span class="pips" role="img" aria-label="${n} of 3 ${what}">${[0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

  function hack(end) {
    const p = P.makeHack(0), open = p.trap.map(() => false), hit = [...open], flag = [...open];
    let marking = false, over = false;
    P.openNode(p, open, p.start);
    $('board').innerHTML = `<div class="net"><svg viewBox="0 0 500 600" preserveAspectRatio="none"></svg>${p.trap.map((_, i) => `<button data-i="${i}"></button>`).join('')}</div>`;
    $('tools').innerHTML = '<button class="button" id="mark" aria-pressed="false">Mark traps</button>';
    const paint = () => {
      const hits = hit.filter(Boolean).length, at = (i) => `${(i % p.w) * 100 + 50} ${Math.floor(i / p.w) * 100 + 50}`;
      $('info').innerHTML = `<span>Traps hit: ${hits} of 3</span>${pips(hits, 'traps hit')}`;
      let d = '';
      open.forEach((o, i) => { if (o) { if (i % p.w < p.w - 1 && open[i + 1]) d += `M${at(i)}L${at(i + 1)}`; if (open[i + p.w]) d += `M${at(i)}L${at(i + p.w)}`; } });
      document.querySelector('.net>svg').innerHTML = `<path d="${d}"/>`;
      document.querySelectorAll('.net button').forEach((b, i) => {
        const n = P.count(p, i), shown = hit[i] || (over && p.trap[i]), next = P.reachable(p, open, i);
        b.className = shown ? 'trap' : i === p.goal ? 'goal' : open[i] ? 'open' : flag[i] ? 'flag' : next ? 'next' : '';
        b.innerHTML = shown ? TRAP : i === p.goal ? STORE : open[i] ? n || '' : flag[i] ? FLAG : '';
        b.setAttribute('aria-label', `Row ${Math.floor(i / p.w) + 1}, column ${(i % p.w) + 1}: ` + (shown ? 'trap' : i === p.goal ? 'supply store' : open[i] ? `safe, ${n} traps nearby` : (flag[i] ? 'marked as a trap' : 'hidden') + (next ? ', in reach' : '')));
      });
      $('mark')?.setAttribute('aria-pressed', marking); $('mark')?.classList.toggle('primary', marking);
    };
    const finish = (won) => { over = true; paint(); end(won); };
    $('mark').onclick = () => { marking = !marking; paint(); };
    $('board').onclick = (e) => {
      const b = e.target.closest('button'), i = +b?.dataset.i;
      if (!b || over || open[i] || hit[i]) return;
      if (marking) { if (i !== p.goal) flag[i] = !flag[i]; return paint(); }
      if (flag[i] || !P.reachable(p, open, i)) return;
      if (p.trap[i]) { hit[i] = true; if (hit.filter(Boolean).length === 3) return finish(false); } else { P.openNode(p, open, i); if (open[p.goal]) return finish(true); }
      paint();
    };
    paint();
    return { stop() {}, solve: () => { open[p.goal] = true; finish(true); } };
  }

  function tune(end) {
    const p = P.makeTune(0), wait = (ms) => new Promise((r) => setTimeout(r, ms));
    let round = 0, miss = 0, at = 0, phase = 'show', over = false;
    $('board').innerHTML = `<div class="pads">${PADS.map((d, i) => `<button data-i="${i}" aria-label="Implant ${i + 1}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></button>`).join('')}</div>`;
    const pads = [...document.querySelectorAll('.pads button')];
    const paint = () => { $('info').innerHTML = `<span>Round ${Math.min(round + 1, 3)} of 3</span><span>${over ? 'Finished' : phase === 'show' ? 'Watch' : `Your turn: ${at} of ${p.from + round}`}</span>${pips(miss, 'mistakes')}`; for (const b of pads) b.disabled = phase !== 'input'; };
    const flash = (i, kind, ms) => { pads[i].classList.add(kind); setTimeout(() => pads[i].classList.remove(kind), ms); };
    async function play(delay) {
      phase = 'show'; at = 0; paint(); await wait(delay);
      for (const i of p.seq.slice(0, p.from + round)) { if (over) return; flash(i, 'lit', 480); await wait(680); }
      if (!over) { phase = 'input'; paint(); }
    }
    const finish = (won) => { over = true; phase = 'done'; paint(); end(won); };
    $('board').onclick = (e) => {
      const b = e.target.closest('button'), i = +b?.dataset.i;
      if (!b || phase !== 'input') return;
      const good = i === p.seq[at]; flash(i, good ? 'good' : 'bad', good ? 220 : 600);
      if (!good) return ++miss === 3 ? finish(false) : void play(1000);
      if (++at === p.from + round) return ++round === 3 ? finish(true) : void play(900);
      paint();
    };
    play(700);
    return { stop: () => (over = true), solve: () => finish(true) };
  }

  function grid(end) {
    const p = P.makeGrid(0), rot = [...p.rot]; let left = p.time, over = false, hidden = false, last = performance.now();
    $('board').innerHTML = `<div class="pipes">${p.mask.map((m, i) => {
      const s = p.systems.indexOf(i), arms = [0, 1, 2, 3].filter((k) => (m >> k) & 1).map((k) => ['M50 58V-2', 'M42 50H102', 'M50 42V102', 'M58 50H-2'][k]).join('');
      const top = i === p.reactor ? '<circle class="node" cx="50" cy="50" r="36"/><path class="sym" d="M56 22L32 54h16l-6 26 26-34H52z"/>' : s >= 0 ? `<rect class="node" x="16" y="16" width="68" height="68" rx="12"/><path class="sym" d="${SYSTEMS[s][1]}"/>` : '';
      return `<button data-i="${i}" class="${m ? '' : 'none'}" ${!m || p.fixed.includes(i) ? 'disabled' : ''}><svg viewBox="0 0 100 100" aria-hidden="true"><g><path d="${arms}"/></g>${top}</svg></button>`;
    }).join('')}</div><div id="veil" hidden><b>Paused</b><button class="button primary" id="resume">Continue</button></div>`;
    $('info').innerHTML = '<span id="lit"></span><span class="time" role="img" aria-label="Time left"><i></i></span><span id="clock"></span>';
    const tick = () => { document.querySelector('.time i').style.width = `${(left / p.time) * 100}%`; $('clock').textContent = `${Math.ceil(left)} s`; };
    const paint = () => {
      const on = P.powered(p, rot); $('lit').textContent = `${p.systems.filter((i) => on[i]).length} of 3 powered`;
      document.querySelectorAll('.pipes button').forEach((b, i) => {
        b.classList.toggle('on', on[i]); b.querySelector('g').style.transform = `rotate(${rot[i] * 90}deg)`;
        const s = p.systems.indexOf(i), ways = ['up', 'right', 'down', 'left'].filter((_, k) => (P.rotate(p.mask[i], rot[i]) >> k) & 1).join(' and ');
        b.setAttribute('aria-label', i === p.reactor ? 'Reactor' : !p.mask[i] ? 'Empty tile' : `${s >= 0 ? SYSTEMS[s][0] : 'Line'} pointing ${ways}, ${on[i] ? 'powered' : 'no power'}`);
      });
    };
    const stop = () => { over = true; clearInterval(timer); removeEventListener('blur', veil); document.removeEventListener('visibilitychange', veil); };
    const finish = (won) => { stop(); end(won); };
    const veil = () => { if (over) return; hidden = true; $('veil').hidden = false; };
    const timer = setInterval(() => { const now = performance.now(), dt = (now - last) / 1000; last = now; if (hidden) return; left = Math.max(0, left - dt); tick(); if (!left) finish(false); }, 100);
    addEventListener('blur', veil); document.addEventListener('visibilitychange', veil);
    $('board').onclick = (e) => {
      const b = e.target.closest('button'); if (!b || over) return;
      if (b.id === 'resume') { hidden = false; $('veil').hidden = true; return; }
      if (hidden) return; rot[+b.dataset.i]++; paint(); if (P.gridWon(p, rot)) finish(true);
    };
    paint(); tick();
    return { stop, solve: () => finish(true) };
  }
  return { hack, tune, grid };
})();
