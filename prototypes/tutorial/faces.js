// The portraits of the people in the story, drawn by code. Needs dialogue.js.
const portrait = (() => {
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
  return (id) => `<svg viewBox="-42 -38 84 84" role="img" aria-label="${STORY.people[id].name}">${torso(id)}${head(id)}</svg>`;
})();
