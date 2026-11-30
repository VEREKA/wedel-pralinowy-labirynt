// Ekrany, HUD, sterowanie, ranking z klawiaturą ekranową, tryb kiosku.
(function () {
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('overlay');
  const $ = (id) => document.getElementById(id);
  const IDLE_LIMIT = 45; // s bez dotyku -> powrót do ekranu startowego
  const BOARD_KEY = 'wedel_labirynt_ranking_v1';
  const MAX_NAME = 12;

  // ---------- skalowanie sceny 1080x1920 do ekranu ----------
  let scale = 1;
  function fit() {
    scale = Math.min(window.innerWidth / 1080, window.innerHeight / 1920);
    stage.style.transform = 'translate(-50%,-50%) scale(' + scale + ')';
    stage.style.transformOrigin = '50% 50%';
    stage.style.left = '50%'; stage.style.top = '50%';
    stage.style.marginLeft = '0'; stage.style.marginTop = '0';
  }
  window.addEventListener('resize', fit);
  fit();

  // ---------- ranking ----------
  function loadBoard() {
    try { return JSON.parse(localStorage.getItem(BOARD_KEY)) || []; } catch (e) { return []; }
  }
  function saveBoard(b) { try { localStorage.setItem(BOARD_KEY, JSON.stringify(b)); } catch (e) {} }
  function qualifies(score) {
    if (score <= 0) return false;
    const b = loadBoard();
    return b.length < 10 || score > b[b.length - 1].score;
  }
  function addEntry(name, score, levelReached) {
    const b = loadBoard();
    const e = { name, score, city: LEVELS[Math.min(levelReached, LEVELS.length - 1)].city, t: Date.now() };
    b.push(e);
    b.sort((a, c) => c.score - a.score || a.t - c.t);
    const top = b.slice(0, 10);
    saveBoard(top);
    return top.indexOf(e);
  }
  const best = () => { const b = loadBoard(); return b.length ? b[0].score : 0; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => n.toLocaleString('pl-PL');

  // ---------- gra ----------
  const game = new Game($('game'), {
    onScore: (s) => { $('score').textContent = fmt(s); if (s > best()) $('best').textContent = fmt(s); },
    onLives: (n) => renderLives(n),
    onLevelDone: (next) => { game.loadLevel(next); updateLevelHud(); showIntro(next); },
    onGameOver: (win) => setTimeout(() => showEnd(win), 700)
  }, { board: $('board'), bg: $('bgLayer'), glow: $('glowLayer'), dots: $('dotLayer') });

  function renderLives(n) {
    // ikonki żyć rysowane tym samym kodem co bohater w grze
    const box = $('lives'); box.innerHTML = '';
    for (let i = 0; i < Math.max(0, n); i++) {
      const c = document.createElement('canvas'); c.width = c.height = 116; c.className = 'life';
      game.drawHeroIcon(c.getContext('2d'), 116);
      box.appendChild(c);
    }
  }
  function updateLevelHud() {
    const L = LEVELS[game.levelIdx];
    stage.style.setProperty('--accent', L.accent);
    $('levelLabel').innerHTML = '<span class="city">' + L.city + '</span><span class="lvl">Poziom ' + (game.levelIdx + 1) + ' / ' + LEVELS.length + '</span>';
    $('levelDots').innerHTML = L.dots.slice(0, 4).map((d) => flat('praline', d, 104)).join('');
    paintFlat($('levelDots'));
  }
  function resetHud() {
    $('score').textContent = '0';
    $('best').textContent = fmt(best());
  }

  // nagłówek marki (granatowy pasek z zakładką i logo) – na każdym ekranie
  const HDR = '<svg class="hdr" viewBox="0 0 1080 262" width="1080" height="262" aria-hidden="true"><rect width="1080" height="140" fill="#16256C"/><rect x="0" y="45.6" width="1080" height="400" rx="64" fill="#FFFFFF"/><path d="M275.0 0.0 L275.0 48.5 L275.0 49.8 L275.0 51.1 L275.0 52.5 L275.0 53.8 L274.9 55.1 L274.9 56.5 L274.9 57.8 L274.9 59.1 L274.9 60.4 L274.9 61.8 L274.9 63.1 L275.0 64.4 L275.0 65.8 L275.0 67.1 L275.0 68.4 L275.0 69.7 L275.0 71.1 L275.0 72.4 L275.0 73.7 L275.0 75.1 L275.0 76.4 L275.0 77.7 L275.0 79.0 L275.0 80.4 L275.0 81.7 L275.0 83.0 L275.0 84.4 L275.0 85.7 L275.0 87.0 L275.0 88.3 L275.0 89.7 L275.0 91.0 L275.0 92.3 L275.0 93.7 L275.0 95.0 L275.0 96.3 L275.0 97.6 L275.0 99.0 L274.9 100.3 L274.9 101.6 L274.9 103.0 L274.9 104.3 L274.9 105.6 L274.9 106.9 L275.1 108.3 L275.5 109.6 L275.8 110.9 L275.9 112.3 L276.0 113.6 L276.2 114.9 L276.2 116.2 L276.3 117.6 L276.5 118.9 L277.0 120.2 L277.3 121.5 L277.5 122.9 L277.8 124.2 L278.4 125.5 L278.7 126.9 L279.1 128.2 L279.6 129.5 L280.0 130.8 L280.4 132.2 L281.0 133.5 L281.4 134.8 L281.8 136.2 L282.4 137.5 L283.1 138.8 L283.8 140.1 L284.4 141.5 L285.1 142.8 L285.8 144.1 L286.7 145.5 L287.6 146.8 L288.4 148.1 L289.4 149.4 L290.3 150.8 L291.1 152.1 L292.2 153.4 L293.4 154.8 L294.6 156.1 L295.9 157.4 L297.2 158.7 L298.5 160.1 L299.8 161.4 L301.2 162.7 L302.6 164.1 L304.0 165.4 L305.6 166.7 L307.4 168.0 L309.1 169.4 L310.9 170.7 L313.2 172.0 L315.4 173.4 L317.5 174.7 L320.2 176.0 L323.3 177.3 L326.6 178.7 L330.6 180.0 L335.5 181.3 L342.2 182.7 L349.3 184.0 L353.0 185.3 L354.0 186.6 L354.5 188.0 L354.9 189.3 L355.5 190.6 L356.2 192.0 L356.8 193.3 L357.5 194.6 L358.4 195.9 L359.4 197.3 L360.1 198.6 L361.1 199.9 L362.0 201.3 L362.8 202.6 L363.8 203.9 L365.1 205.2 L366.4 206.6 L367.6 207.9 L368.9 209.2 L370.3 210.6 L371.7 211.9 L373.1 213.2 L374.7 214.5 L376.5 215.9 L378.2 217.2 L380.0 218.5 L382.2 219.9 L384.4 221.2 L386.5 222.5 L389.2 223.8 L392.3 225.2 L395.3 226.5 L398.8 227.8 L403.7 229.2 L408.3 230.5 L414.3 231.8 L667.2 231.8 L673.2 230.5 L677.8 229.2 L682.9 227.8 L686.9 226.5 L689.9 225.2 L692.5 223.8 L695.1 222.5 L697.5 221.2 L699.5 219.9 L701.5 218.5 L703.5 217.2 L705.3 215.9 L707.0 214.5 L708.5 213.2 L710.1 211.9 L711.9 210.6 L713.2 209.2 L714.4 207.9 L715.7 206.6 L716.7 205.2 L717.8 203.9 L719.0 202.6 L720.2 201.3 L721.2 199.9 L722.0 198.6 L722.9 197.3 L723.9 195.9 L724.6 194.6 L725.2 193.3 L725.9 192.0 L726.6 190.6 L727.2 189.3 L727.8 188.0 L728.5 186.6 L729.5 185.3 L733.0 184.0 L739.8 182.7 L746.8 181.3 L752.0 180.0 L755.9 178.7 L758.9 177.3 L761.6 176.0 L764.2 174.7 L766.8 173.4 L769.1 172.0 L771.1 170.7 L773.1 169.4 L774.8 168.0 L776.2 166.7 L777.9 165.4 L779.7 164.1 L781.3 162.7 L782.6 161.4 L783.9 160.1 L785.2 158.7 L786.5 157.4 L787.8 156.1 L788.9 154.8 L789.8 153.4 L790.8 152.1 L791.9 150.8 L792.9 149.4 L793.6 148.1 L794.6 146.8 L795.5 145.5 L796.2 144.1 L796.9 142.8 L797.6 141.5 L798.2 140.1 L798.9 138.8 L799.6 137.5 L800.2 136.2 L800.8 134.8 L801.3 133.5 L801.7 132.2 L802.2 130.8 L802.6 129.5 L802.9 128.2 L803.5 126.9 L803.8 125.5 L804.0 124.2 L804.4 122.9 L804.9 121.5 L805.2 120.2 L805.3 118.9 L805.5 117.6 L805.8 116.2 L806.2 114.9 L806.4 113.6 L806.4 112.3 L806.5 110.9 L806.5 109.6 L806.6 108.3 L806.6 106.9 L806.6 105.6 L806.6 104.3 L806.6 103.0 L806.6 101.6 L806.6 100.3 L806.6 99.0 L806.6 97.6 L806.6 96.3 L806.6 95.0 L806.6 93.7 L806.6 92.3 L806.6 91.0 L806.6 89.7 L806.6 88.3 L806.6 87.0 L806.6 85.7 L806.6 84.4 L806.6 83.0 L806.6 81.7 L806.6 80.4 L806.6 79.0 L806.6 77.7 L806.6 76.4 L806.6 75.1 L806.6 73.7 L806.6 72.4 L806.6 71.1 L806.6 69.7 L806.6 68.4 L806.6 67.1 L806.6 65.8 L806.6 64.4 L806.6 63.1 L806.6 61.8 L806.6 60.4 L806.6 59.1 L806.6 57.8 L806.6 56.5 L806.6 55.1 L806.6 53.8 L806.6 52.5 L806.6 51.1 L806.6 49.8 L806.6 48.5 L806.6 0.0 Z" fill="#16256C"/></svg>';
  const BRAND = (id) => '<div class="brand">' + HDR + '<div class="tab"' + (id ? ' id="' + id + '"' : '') + '>' +
    '<img class="hud-logo" src="assets/img/logo_wedel_white.webp" alt="E.Wedel"><span class="pc">PIJALNIE CZEKOLADY</span></div></div>';
  const flat = (kind, arg, size) => '<canvas class="fl" data-fl="' + kind + '" data-arg="' + (arg || '') + '" width="' + size + '" height="' + size + '"></canvas>';
  function paintFlat(root) {
    (root || document).querySelectorAll('canvas.fl').forEach((c) => {
      const g = c.getContext('2d'), k = c.dataset.fl;
      const im = k === 'praline' ? Game.sprites.praline(c.dataset.arg) : k === 'bonbon' ? Game.sprites.bonbon() : Game.sprites.pellet(-0.5);
      const s = Math.min(c.width / im.width, c.height / im.height);
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(im, (c.width - im.width * s) / 2, (c.height - im.height * s) / 2, im.width * s, im.height * s);
    });
  }

  // ---------- nakładki ----------
  let selHero = 0;
  let screen = 'none';
  let screenTimer = null;
  function show(html, name) {
    clearTimeout(screenTimer);
    overlay.innerHTML = html;
    overlay.classList.add('show');
    paintFlat(overlay);
    screen = name;
  }
  function hide() { clearTimeout(screenTimer); overlay.classList.remove('show'); overlay.innerHTML = ''; screen = 'none'; }

  function showStart() {
    game.state = 'idle';
    resetHud();
    const heroes = HEROES.map((h, i) =>
      '<button class="hero-card' + (i === selHero ? ' sel' : '') + '" data-hero="' + i + '"><span class="chk"><svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9"/></svg></span>' +
      '<canvas class="pv" data-pv="hero" data-i="' + i + '" width="240" height="240"></canvas>' +
      '<div class="nm">' + h.name + '</div><div class="ds">' + h.desc + '</div></button>').join('');
    const enemies = ENEMIES.map((e, i) =>
      '<div class="foe"><div class="foe-pic"><canvas class="pv" data-pv="ghost" data-i="' + i + '" width="150" height="150"></canvas></div><b>' + e.name + '</b><span>' + e.desc + '</span></div>').join('');
    const pts = [
      [flat('pellet', '', 84), '10', 'ziarenko kakao'],
      [flat('praline', 'box_hazelnut', 84), '30', 'pralina'],
      [flat('bonbon', '', 84), '50', 'bonbon'],
      ['<canvas class="pv" data-pv="fright" data-i="0" width="110" height="110"></canvas>', '200–1600', 'złapana trufla'],
      ['<img src="assets/img/bonus_krem.webp" alt="">', '500+', 'bonus w centrum']
    ].map(([ic, v, d]) => '<div class="pt"><div class="pt-ic">' + ic + '</div><span class="pt-v">' + v + '</span><span class="pt-d">' + d + '</span></div>').join('');
    show(
      '<div class="screen start">' + BRAND('seal') +
      '<div class="title-script">Pralinowy</div><div class="title-caps">LABIRYNT</div>' +
      '<p class="subtitle">Zjedz wszystkie praliny w 5 miastach i dotrzyj do Pijalni Czekolady E.Wedel!</p>' +
      '<div class="h2 pick">Wybierz bohatera</div>' +
      '<div class="heroes">' + heroes + '</div>' +
      '<section class="sec sec-points"><div class="sec-head">1 • Zbieraj</div><div class="pts">' + pts + '</div></section>' +
      '<section class="sec sec-foes"><div class="sec-head">2 • Uważaj na łakome trufle</div><div class="foes">' + enemies + '</div></section>' +
      '<button class="btn play" id="play">Graj <svg viewBox="0 0 24 24"><path d="M7 4l14 8-14 8z"/></svg></button>' +
      '<button class="btn ghost rank" id="toBoard">Ranking</button>' +
      '</div>', 'start');
    overlay.querySelectorAll('[data-hero]').forEach((b) => b.addEventListener('click', () => {
      Sfx.init(); Sfx.click(); selHero = +b.dataset.hero;
      overlay.querySelectorAll('[data-hero]').forEach((x) => x.classList.toggle('sel', x === b));
    }));
    $('play').addEventListener('click', () => { Sfx.init(); Sfx.click(); startGame(selHero); });
    $('toBoard').addEventListener('click', () => { Sfx.init(); Sfx.click(); showBoard(-1, true); });
    // ukryty reset rankingu: przytrzymaj pieczęć 170 lat przez 5 s
    let lp = null;
    const seal = $('seal');
    seal.addEventListener('pointerdown', () => { lp = setTimeout(confirmReset, 5000); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => seal.addEventListener(ev, () => clearTimeout(lp)));
  }

  function confirmReset() {
    const d = document.createElement('div');
    d.className = 'confirm';
    d.innerHTML = '<div class="box"><p>Wyczyścić ranking?</p><p style="font-size:30px;opacity:.8">Tej operacji nie da się cofnąć.</p><div class="btns"><button class="btn" id="cYes">Tak</button><button class="btn ghost" id="cNo" style="margin-top:44px">Nie</button></div></div>';
    stage.appendChild(d);
    d.querySelector('#cYes').onclick = () => { saveBoard([]); d.remove(); resetHud(); };
    d.querySelector('#cNo').onclick = () => d.remove();
  }

  function startGame(heroIdx) {
    game.newGame(heroIdx);
    resetHud();
    renderLives(game.lives);
    updateLevelHud();
    swipes = 0; hint.classList.remove('hidden', 'fade');
    showIntro(0);
  }

  function showIntro(i) {
    const L = LEVELS[i];
    game.state = 'idle';
    const prs = L.dots.map((d, k) => '<div class="pr" style="animation-delay:' + (0.25 + k * 0.12) + 's"><img class="wp" src="assets/img/whole_' + d + '.webp" alt=""></div>').join('');
    show(
      '<div class="screen glass">' + BRAND() +
      '<div class="city-icon"><svg viewBox="0 0 200 200">' + CITY_ICONS[L.icon] + '</svg></div>' +
      '<div class="lvl-tag pill">Poziom ' + (i + 1) + ' z ' + LEVELS.length + '</div>' +
      '<div class="city-name">' + L.city + '</div>' +
      '<div class="group-name">' + L.group + '</div>' +
      '<div class="motif">' + L.motif + '</div>' +
      '<div class="group">' + prs + '</div>' +
      '<div class="tap" style="margin-top:70px">Dotknij, aby zacząć</div>' +
      '</div>', 'intro');
    const go = () => { if (screen !== 'intro') return; hide(); game.startReady(); };
    Sfx.fanfare();
    overlay.querySelector('.screen').addEventListener('click', go);
    screenTimer = setTimeout(go, 3000);
  }

  function showEnd(win) {
    const score = game.score;
    if (win) Sfx.win(); else Sfx.gameOver();
    const reached = win ? LEVELS.length - 1 : game.levelIdx;
    const head = win
      ? '<div class="big-title">Brawo!</div>'
      : '<div class="big-title">Koniec gry</div>';
    if (qualifies(score)) {
      let name = '';
      const rows = [
        'QWERTYUIOP'.split(''),
        'ASDFGHJKL'.split(''),
        'ZXCVBNM'.split(''),
        'ĄĆĘŁŃÓŚŹŻ'.split('')
      ];
      const kb = '<div class="kbd">' + rows.map((r, i) => '<div class="r' + (i === 3 ? ' pl' : '') + '">' + r.map((c) => '<button data-k="' + c + '">' + c + '</button>').join('') + '</div>').join('') +
        '<div class="r"><button class="wide" data-k="del" style="flex:0 0 230px">⌫ Usuń</button><button class="wide" data-k=" ">Spacja</button><button class="wide ok" data-k="ok" style="flex:0 0 300px">Zapisz</button></div></div>';
      show('<div class="screen">' + BRAND() + head +
        '<div class="result-label">Twój wynik</div><div class="result">' + fmt(score) + '</div>' +
        '<p class="note" style="margin-top:6px">Jesteś w pierwszej dziesiątce! Wpisz swój nick:</p>' +
        '<div class="name-field" id="nameField"></div>' +
        '<button class="btn ghost" id="skip" style="margin-top:22px">Pomiń</button>' +
        kb + '</div>', 'name');
      const field = $('nameField');
      const draw = () => { field.innerHTML = name ? esc(name) + '<span class="caret"></span>' : '<span class="ph">np. Ola z Krakowa</span>'; };
      draw();
      const submit = () => {
        const n = name.trim();
        if (!n) { field.animate([{ transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, { transform: 'none' }], { duration: 200 }); return; }
        Sfx.click();
        const pos = addEntry(n, score, reached);
        showBoard(pos);
      };
      overlay.querySelectorAll('.kbd button').forEach((b) => b.addEventListener('click', () => {
        const k = b.dataset.k;
        Sfx.key();
        if (k === 'del') name = name.slice(0, -1);
        else if (k === 'ok') return submit();
        else if (name.length < MAX_NAME && !(k === ' ' && (!name || name.endsWith(' ')))) name += k;
        draw();
      }));
      $('skip').addEventListener('click', () => { Sfx.click(); showBoard(-1); });
      // fizyczna klawiatura też działa (np. przy testach)
      showEnd.keyHandler = (e) => {
        if (screen !== 'name') return;
        if (e.key === 'Enter') submit();
        else if (e.key === 'Backspace') { name = name.slice(0, -1); draw(); }
        else if (e.key.length === 1 && name.length < MAX_NAME && /[\p{L}\p{N} ]/u.test(e.key)) { name += e.key.toUpperCase(); draw(); }
      };
      // auto-zapis przy porzuceniu ekranu
      showEnd.autoSave = () => { if (name.trim()) addEntry(name.trim(), score, reached); };
    } else {
      show('<div class="screen">' + BRAND() + head +
        '<div class="result-label">Twój wynik</div><div class="result">' + fmt(score) + '</div>' +
        boardHtml(-1, 5) +
        '<button class="btn" id="again">Zagraj ponownie</button>' +
        '</div>', 'end');
      $('again').addEventListener('click', () => { Sfx.click(); showStart(); });
    }
  }

  function boardHtml(hl, max) {
    const b = loadBoard().slice(0, max || 10);
    if (!b.length) return '<div class="board"><div class="empty">Ranking jest pusty – zagraj jako pierwszy!</div></div>';
    return '<div class="board">' + b.map((e, i) =>
      '<div class="row' + (i === hl ? ' me' : '') + '"><span class="pos">' + (i + 1) + '.</span><span>' + esc(e.name) +
      '<small style="font-size:24px;opacity:.6;margin-left:14px">' + esc(e.city || '') + '</small></span><span class="sc">' + fmt(e.score) + '</span></div>').join('') + '</div>';
  }

  function showBoard(hl, fromStart) {
    show('<div class="screen">' + BRAND() +
      '<div class="title-script" style="font-size:120px;margin-top:30px">Ranking</div>' +
      '<div class="h2">Najlepsi łasuchowie</div>' +
      boardHtml(hl) +
      '<button class="btn" id="again">' + (fromStart ? 'Wróć' : 'Zagraj ponownie') + '</button>' +
      '</div>', 'board');
    $('again').addEventListener('click', () => { Sfx.click(); showStart(); });
    resetHud();
  }

  // ---------- sterowanie ----------
  let lastInput = performance.now();
  const touch = () => { lastInput = performance.now(); };
  ['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, touch, true));
  window.addEventListener('contextmenu', (e) => e.preventDefault());

  const KEYMAP = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
  window.addEventListener('keydown', (e) => {
    if (screen === 'name') { showEnd.keyHandler && showEnd.keyHandler(e); e.preventDefault(); return; }
    const d = KEYMAP[e.key];
    if (d) { game.setDir(d, true); e.preventDefault(); }
    else if (e.key === 'm' || e.key === 'M') toggleMute();
    else if ((e.key === 'Enter' || e.key === ' ') && screen === 'start') { Sfx.init(); startGame(selHero); }
    else if ((e.key === 'Enter' || e.key === ' ') && screen === 'intro') overlay.querySelector('.screen').click();
  });
  window.addEventListener('keyup', (e) => { if (KEYMAP[e.key]) game.releaseDir(); });

  // Sterowanie gestami: przesunięcie palca w danym kierunku = skręt w tę stronę.
  // Działa na całym ekranie, bez odrywania palca można wykonywać kolejne gesty.
  let sw = null, swipes = 0;
  const hint = $('hint');
  function gestureDir(dx, dy) { return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); }
  window.addEventListener('pointerdown', (e) => {
    if (screen !== 'none' || e.target.closest('button')) return;
    Sfx.init();
    sw = { x: e.clientX, y: e.clientY, id: e.pointerId, used: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!sw || e.pointerId !== sw.id) return;
    const dx = (e.clientX - sw.x) / scale, dy = (e.clientY - sw.y) / scale;
    if (Math.hypot(dx, dy) < 26) return;
    game.setDir(gestureDir(dx, dy), false);
    sw = { x: e.clientX, y: e.clientY, id: sw.id, used: true };
    if (++swipes === 4) hint.classList.add('fade');
  });
  ['pointerup', 'pointercancel'].forEach((ev) => window.addEventListener(ev, (e) => {
    if (sw && e.pointerId === sw.id && !sw.used) {
      // krótki "pstryk" bez wyraźnego ruchu – kierunek względem pozycji praliny
      const r = $('game').getBoundingClientRect();
      const p = game.player; const C = Game.consts;
      const hx = r.left + (C.OX + (p.x + 0.5) * C.T) * scale, hy = r.top + (C.OY + (p.y + 0.5) * C.T) * scale;
      const dx = e.clientX - hx, dy = e.clientY - hy;
      if (Math.hypot(dx, dy) > 40 * scale && game.state === 'play') game.setDir(gestureDir(dx, dy), false);
    }
    sw = null;
  }));

  // wyciszenie
  const ICON_ON = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
  const muteBtn = $('mute');
  const drawMute = () => { muteBtn.innerHTML = Sfx.muted ? ICON_OFF : ICON_ON; };
  function toggleMute() { Sfx.init(); Sfx.toggleMute(); drawMute(); }
  muteBtn.addEventListener('click', toggleMute);
  drawMute();

  // ---------- tryb kiosku: powrót do startu po bezczynności ----------
  setInterval(() => {
    const idle = (performance.now() - lastInput) / 1000;
    if (idle < IDLE_LIMIT) return;
    if (screen === 'name') { showEnd.autoSave && showEnd.autoSave(); showStart(); lastInput = performance.now(); }
    else if (screen === 'end' || screen === 'board' || screen === 'intro') { showStart(); lastInput = performance.now(); }
    else if (screen === 'none' && idle > 90 && (game.state === 'play' || game.state === 'ready')) {
      // porzucona gra – kończymy ją i wracamy na start
      game.state = 'idle'; showStart(); lastInput = performance.now();
    }
  }, 1000);

  document.addEventListener('visibilitychange', () => { if (document.hidden) last = 0; });

  // ---------- żywe podglądy postaci na ekranie startowym ----------
  function drawPreviews() {
    const C = Game.consts, X0 = C.OX + C.T / 2, Y0 = C.OY + C.T / 2;
    const saved = { hero: game.hero, player: game.player, state: game.state, frightT: game.frightT, inputDir: game.inputDir };
    overlay.querySelectorAll('canvas.pv').forEach((cv) => {
      const g = cv.getContext('2d'), i = +cv.dataset.i, kind = cv.dataset.pv;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      const k = kind === 'hero' ? 2.2 : kind === 'ghost' ? 1.7 : 1.3;
      g.setTransform(k, 0, 0, k, cv.width / 2 - k * X0, cv.height / 2 - k * Y0 + (kind === 'hero' ? 0 : 6 * k));
      game.state = 'preview'; game.inputDir = null;
      if (kind === 'hero') {
        game.hero = HEROES[i]; game.frightT = 0;
        game.player = { x: 0, y: 0, dir: { x: 1, y: 0 }, face: { x: 1, y: 0 }, moving: true, mouth: Math.abs(Math.sin(game.t * 5 + i)), dead: 0 };
        game.drawPlayer(g);
      } else {
        game.frightT = kind === 'fright' ? 5 : 0;
        game.drawGhost(g, { def: ENEMIES[i], idx: i, x: 0, y: 0, dir: { x: 0, y: 1 }, state: 'active', fright: kind === 'fright', bob: 0 });
      }
    });
    Object.assign(game, saved);
  }

  // ---------- pętla gry ----------
  let last = 0;
  const OPAQUE = { start: 1, board: 1, end: 1, name: 1 };
  function frame(ts) {
    const dt = last ? (ts - last) / 1000 : 0;
    last = ts;
    game.update(dt);
    // gdy planszę zasłania nieprzezroczysty ekran, nie rysujemy jej (oszczędność GPU)
    if (!OPAQUE[screen]) game.render();
    if (screen === 'start') drawPreviews();
    requestAnimationFrame(frame);
  }

  // ---------- start: wczytaj grafiki i fonty ----------
  const wholes = [...new Set([].concat(...LEVELS.map((l) => l.dots)))].map((k) => 'whole_' + k);
  const imgs = ['filling_karmel', 'hero_karmel', 'box_inside', 'powerup', 'bonus_krem', 'seal_170', 'logo_wedel_white']
    .concat(ENEMIES.map((e) => e.img), wholes);
  const fonts = document.fonts ? Promise.all([
    document.fonts.load('700 40px "Halis GR"'), document.fonts.load('400 40px "Halis GR"'),
    document.fonts.load('500 40px "Halis GR"'), document.fonts.load('80px "October Storm"')
  ]).catch(() => {}) : Promise.resolve();
  Game.loadImages(imgs, () => {
    fonts.then(() => {
      game.loadLevel(0);
      showStart();
      requestAnimationFrame(frame);
    });
  });

  window.__game = game; // do testów
})();
