// Silnik gry: labirynt, ruch z buforem gestu i ścinaniem zakrętów, AI trufli, punkty, efekty, rendering.
// Logika działa ze stałym krokiem (240 Hz) – tempo jest identyczne na ekranach 60/120/144 Hz.
(function () {
  const T = 68, COLS = 15, ROWS = 19, OX = 30, OY = 452;
  const SC = T / 62; // skala postaci względem pierwotnej siatki
  const W = 1080, H = 1920;
  const STEP = 1 / 240;
  const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
  const DIR_ORDER = [DIRS.up, DIRS.left, DIRS.down, DIRS.right];
  const HOUSE = { door: { x: 7, y: 8 }, exit: { x: 7, y: 7 }, slots: [{ x: 7, y: 7 }, { x: 6, y: 9 }, { x: 7, y: 9 }, { x: 8, y: 9 }], row: 9, box: { x0: 5, y0: 8, x1: 9, y1: 10 } };
  const MID_X = 7;
  const PLAYER_START = { x: 7, y: 15 };
  const BONUS_POS = { x: 7, y: 11 };
  const TUNNEL_ROW = 9;
  const MODE_SCHEDULE = [7, 20, 7, 20, 5, 20, 5, Infinity];

  // --- strojenie rozgrywki ---
  const TUNE = {
    cornerWindow: 0.35,   // ile pola przed/po środku skrzyżowania można już skręcić
    bufferTime: 1.6,      // jak długo pamiętamy gest (s)...
    bufferDist: 6,        // ...albo ile pól przejedziemy, zanim go zapomnimy
    hitGhost: 0.5,        // promień kolizji gracz–trufla (w polach, okrągły)
    eatRadius: 0.36,      // zbieranie praliny gdy środek gracza jest tak blisko środka pola
    frightSpeed: 2.8, tunnelSpeed: 2.5, eyesSpeed: 11, leaveSpeed: 2.6, enterSpeed: 7.5,
    playerFrightBonus: 0.3,
    patrolRandom: 0.08,
    readyTime: 2.4,
    extraLives: [10000, 30000]
  };

  const px = (gx) => OX + (gx + 0.5) * T;
  const py = (gy) => OY + (gy + 0.5) * T;
  const same = (a, b) => a && b && a.x === b.x && a.y === b.y;
  const opposite = (a, b) => a && b && a.x === -b.x && a.y === -b.y;
  const rand = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;

  const IMG = {};
  const CACHE = {};
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };

  function loadImages(names, done) {
    let left = names.length;
    names.forEach((n) => {
      const im = new Image();
      im.onload = im.onerror = () => { if (--left === 0) done(); };
      im.src = 'assets/img/' + n + '.webp';
      IMG[n] = im;
    });
  }

  // Obraz przeskalowany raz do docelowej wielkości i trzymany w pamięci (nigdy nie skalujemy dużych plików co klatkę)
  function scaled(name, size, variant) {
    size = Math.round(size);
    const key = name + '@' + size + (variant || '');
    if (CACHE[key]) return CACHE[key];
    const im = IMG[name];
    const iw = im.naturalWidth || 1, ih = im.naturalHeight || 1;
    const s = size / Math.max(iw, ih);
    const c = mk(iw * s, ih * s), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, 0, 0, c.width, c.height);
    if (variant === 'fright' || variant === 'flash') {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = variant === 'fright' ? 'rgba(214,226,255,0.72)' : 'rgba(255,250,240,0.9)';
      g.fillRect(0, 0, c.width, c.height);
    }
    CACHE[key] = c;
    return c;
  }

  // Miękka poświata (gradient zapisany raz jako obrazek)
  function glowSprite(color, radius, inner) {
    radius = Math.round(radius);
    const key = 'glow' + color + radius + (inner || 0);
    if (CACHE[key]) return CACHE[key];
    const c = mk(radius * 2, radius * 2), g = c.getContext('2d');
    const rg = g.createRadialGradient(radius, radius, inner || 0, radius, radius, radius);
    rg.addColorStop(0, color); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, c.width, c.height);
    CACHE[key] = c;
    return c;
  }

  // Złota karbowana papilotka bohatera
  function papilotkaSprite(r) {
    r = Math.round(r * 2) / 2;
    const key = 'papil' + r;
    if (CACHE[key]) return CACHE[key];
    const R = r * 1.22, S = R * 2 + 4, c = mk(S, S), g = c.getContext('2d'), m = S / 2;
    const n = 24;
    g.beginPath();
    for (let i = 0; i <= n * 2; i++) {
      const a = (i / (n * 2)) * TAU, rr = r * (i % 2 ? 1.1 : 1.22);
      i ? g.lineTo(m + Math.cos(a) * rr, m + Math.sin(a) * rr) : g.moveTo(m + Math.cos(a) * rr, m + Math.sin(a) * rr);
    }
    g.closePath();
    const pg = g.createRadialGradient(m - r * 0.3, m - r * 0.3, r * 0.4, m, m, r * 1.25);
    pg.addColorStop(0, '#FFF3CF'); pg.addColorStop(0.6, '#E3C27A'); pg.addColorStop(1, '#8C6A2E');
    g.fillStyle = pg; g.fill();
    CACHE[key] = c;
    return c;
  }

  // Złota strzałka pokazująca zapamiętany skręt (z poświatą wyrenderowaną raz)
  function chevronSprite() {
    if (CACHE.chev) return CACHE.chev;
    const c = mk(48, 48), g = c.getContext('2d');
    g.translate(24, 24);
    g.strokeStyle = '#16256C'; g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round';
    g.shadowColor = 'rgba(255,255,255,0.9)'; g.shadowBlur = 6;
    g.beginPath(); g.moveTo(-6, -11); g.lineTo(6, 0); g.lineTo(-6, 11); g.stroke();
    CACHE.chev = c;
    return c;
  }

  // Złota winieta na czas działania piramidy
  function vignetteSprite() {
    if (CACHE.vig) return CACHE.vig;
    const c = mk(W, H), g = c.getContext('2d');
    const rg = g.createRadialGradient(W / 2, OY + ROWS * T / 2, 420, W / 2, OY + ROWS * T / 2, 1050);
    rg.addColorStop(0, 'rgba(255,215,130,0)'); rg.addColorStop(0.7, 'rgba(255,205,110,0.18)'); rg.addColorStop(1, 'rgba(255,190,90,0.5)');
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
    CACHE.vig = c;
    return c;
  }

  // --- pomocnicze: maski ----------------------------------------------------
  function dilate(mask, r) {
    const c = mk(mask.width, mask.height), g = c.getContext('2d');
    const n = r > 8 ? 28 : 16;
    g.drawImage(mask, 0, 0);
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.drawImage(mask, Math.cos(a) * r, Math.sin(a) * r); }
    return c;
  }
  function tint(mask, color) {
    const c = mk(mask.width, mask.height), g = c.getContext('2d');
    g.drawImage(mask, 0, 0); g.globalCompositeOperation = 'source-in';
    g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  // Płaskie praliny (styl ilustracji): baza + dekoracja, w białej papilotce
  const FLAT = {
    box_hazelnut: { base: '#7A4529', deco: 'nut', c: '#F1DDB5' },
    box_nuts: { base: '#4A2516', deco: 'bits', c: '#E9D2A6' },
    box_raspberry: { base: '#8A4A2A', deco: 'bits', c: '#E2557A' },
    box_chopped: { base: '#8A4A2A', deco: 'bits', c: '#D9B17A' },
    box_pink: { base: '#4A2516', deco: 'swirl', c: '#F49AC1' },
    box_purple: { base: '#4A2516', deco: 'lines', c: '#B98AD8' },
    box_purple2: { base: '#7A4529', deco: 'lines', c: '#B98AD8' },
    box_dark: { base: '#3A1C0E', deco: 'line', c: '#6B3A1E' },
    pyr_caramel: { base: '#B8743E', deco: 'swirl', c: '#5A2D17' },
    pyr_dark: { base: '#4A2516', deco: 'line', c: '#2A140A' },
    pyr_orange: { base: '#8A4A2A', deco: 'loop', c: '#F0A24A' },
    pyr_yelred: { base: '#9A5A30', deco: 'stripes', c: '#F2C230', c2: '#E2384D' },
    pyr_stripes: { base: '#8A4A2A', deco: 'lines', c: '#F3E6CF' }
  };
  function pralineSprite(kind) {
    const key = 'fpral_' + kind;
    if (CACHE[key]) return CACHE[key];
    const f = FLAT[kind] || { base: '#6B3A1E', deco: 'line', c: '#3A1C0E' };
    const S = 52, c = mk(S, S), g = c.getContext('2d'), m = S / 2;
    g.fillStyle = 'rgba(120,80,50,0.25)'; g.beginPath(); g.ellipse(m, m + 6, 19, 7, 0, 0, TAU); g.fill();
    const n = 14; g.beginPath();
    for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * TAU, rr = i % 2 ? 18.5 : 21; i ? g.lineTo(m + Math.cos(a) * rr, m + Math.sin(a) * rr) : g.moveTo(m + Math.cos(a) * rr, m + Math.sin(a) * rr); }
    g.closePath(); g.fillStyle = '#FFFFFF'; g.fill(); g.strokeStyle = '#E3D0BA'; g.lineWidth = 1.5; g.stroke();
    const rg = g.createRadialGradient(m - 4, m - 5, 2, m, m, 15);
    rg.addColorStop(0, shade(f.base, 0.25)); rg.addColorStop(1, f.base);
    g.fillStyle = rg; g.beginPath(); g.arc(m, m, 15, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.arc(m, m, 15, 0, TAU); g.clip();
    g.strokeStyle = f.c; g.fillStyle = f.c; g.lineCap = 'round'; g.lineWidth = 2.6;
    if (f.deco === 'nut') { g.beginPath(); g.ellipse(m, m - 1, 6, 7, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(0,0,0,0.15)'; g.beginPath(); g.ellipse(m + 2, m + 1, 3, 5, 0, 0, TAU); g.fill(); }
    else if (f.deco === 'bits') { [[-6, -5], [3, -7], [7, 1], [-2, 2], [-7, 5], [4, 7]].forEach(([dx, dy]) => g.fillRect(m + dx - 2, m + dy - 2, 4.2, 3.6)); }
    else if (f.deco === 'swirl') { g.beginPath(); for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2.6, rr = 1.5 + i / 24 * 9; i ? g.lineTo(m + Math.cos(a) * rr, m + Math.sin(a) * rr) : g.moveTo(m + Math.cos(a) * rr, m + Math.sin(a) * rr); } g.stroke(); }
    else if (f.deco === 'lines') { for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(m - 16, m + k * 5 - 6); g.quadraticCurveTo(m, m + k * 5 + 4, m + 16, m + k * 5 - 6); g.stroke(); } }
    else if (f.deco === 'loop') { g.beginPath(); g.ellipse(m - 2, m - 2, 6, 9, 0.5, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(m + 2, m + 4); g.lineTo(m + 10, m + 12); g.stroke(); }
    else if (f.deco === 'stripes') { g.beginPath(); g.moveTo(m - 4, m - 16); g.lineTo(m - 4, m + 16); g.moveTo(m + 3, m - 16); g.lineTo(m + 3, m + 16); g.stroke(); g.strokeStyle = f.c2; g.beginPath(); g.moveTo(m - 16, m + 1); g.lineTo(m + 16, m - 3); g.stroke(); }
    else { g.beginPath(); g.moveTo(m, m - 15); g.lineTo(m, m + 15); g.stroke(); }
    g.restore();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(m - 5, m - 7, 5, 2.6, -0.6, 0, TAU); g.fill();
    CACHE[key] = c;
    return c;
  }
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16); let r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
    r = Math.round(r + (255 - r) * k); gg = Math.round(gg + (255 - gg) * k); b = Math.round(b + (255 - b) * k);
    return 'rgb(' + r + ',' + gg + ',' + b + ')';
  }

  // Drobny punkt: brązowe ziarenko kakao
  function pelletSprite(rot) {
    const key = 'fpel' + rot.toFixed(2);
    if (CACHE[key]) return CACHE[key];
    const c = mk(30, 30), g = c.getContext('2d');
    g.translate(15, 15); g.rotate(rot);
    const lg = g.createLinearGradient(-6, -8, 6, 8);
    lg.addColorStop(0, '#A9653A'); lg.addColorStop(1, '#7A3F1D');
    g.fillStyle = lg; g.beginPath(); g.ellipse(0, 0, 7, 10, 0, 0, TAU); g.fill();
    g.strokeStyle = '#C9895A'; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0.5, -7.5); g.quadraticCurveTo(-2.2, 0, 0.5, 7.5); g.stroke();
    CACHE[key] = c;
    return c;
  }

  // Power-up: duży czekoladowy bonbon (jak w rogach makiety)
  function bonbonSprite() {
    if (CACHE.bonbon) return CACHE.bonbon;
    const c = mk(80, 80), g = c.getContext('2d');
    g.translate(40, 44);
    g.fillStyle = 'rgba(120,80,50,0.28)'; g.beginPath(); g.ellipse(0, 22, 28, 8, 0, 0, TAU); g.fill();
    g.beginPath();
    g.moveTo(-30, 18); g.bezierCurveTo(-32, -6, -18, -24, 0, -26); g.bezierCurveTo(18, -24, 32, -6, 30, 18);
    g.quadraticCurveTo(0, 26, -30, 18); g.closePath();
    const lg = g.createLinearGradient(-30, -26, 30, 20);
    lg.addColorStop(0, '#7A3F1D'); lg.addColorStop(0.6, '#4A2213'); lg.addColorStop(1, '#2E1409');
    g.fillStyle = lg; g.fill();
    g.strokeStyle = 'rgba(255,220,190,0.35)'; g.lineWidth = 2.4; g.lineCap = 'round';
    for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(0, -6 + i * 7, 22 - i * 7, 6 - i * 1.5, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); }
    g.fillStyle = '#5A2B15'; g.beginPath(); g.ellipse(0, -24, 7, 5, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.ellipse(-13, -10, 6, 3.4, -0.7, 0, TAU); g.fill();
    CACHE.bonbon = c;
    return c;
  }

  // Gradienty używane co klatkę – tworzone raz (CanvasGradient nie jest związany z kontekstem)
  const GRAD = {};
  const gradCtx = mk(1, 1).getContext('2d');
  function skirtGrad(r, choc) {
    const key = 'sk' + r + choc[0] + choc[1];
    if (GRAD[key]) return GRAD[key];
    const sg = gradCtx.createLinearGradient(-r, 0, r, 0);
    sg.addColorStop(0, choc[1]); sg.addColorStop(0.35, choc[0]); sg.addColorStop(0.7, choc[0]); sg.addColorStop(1, choc[1]);
    return (GRAD[key] = sg);
  }
  function biteShade(r) {
    const key = 'bite' + r;
    if (GRAD[key]) return GRAD[key];
    const ig = gradCtx.createRadialGradient(0, 0, 0, 0, 0, r);
    ig.addColorStop(0, 'rgba(40,15,5,0.45)'); ig.addColorStop(0.5, 'rgba(40,15,5,0)');
    return (GRAD[key] = ig);
  }

  // Stałe pule obiektów efektów – zero alokacji w trakcie gry (brak przycięć od GC)
  function pool(n, make) { const a = []; for (let i = 0; i < n; i++) a.push(make()); return a; }

  // ---------------------------------------------------------------------------
  class Game {
    constructor(canvas, hooks, layers) {
      this.cv = canvas;
      this.ctx = canvas.getContext('2d');
      // warstwy statyczne w DOM (opcjonalne – bez nich wszystko rysujemy na jednym płótnie)
      this.layers = layers || null;
      this.fxClass = '';
      this.hooks = hooks || {};
      this.state = 'idle';
      this.parts = pool(360, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, g: 0, life: 1, t: 0, r: 2, c: '#fff', spark: false }));
      this.partIdx = 0;
      this.pops = pool(24, () => ({ on: false, x: 0, y: 0, text: '', color: '#fff', font: '', size: 40, t: 0, life: 1 }));
      this.popIdx = 0;
      this.puddles = pool(8, () => ({ on: false, x: 0, y: 0, t: 0, c: '#3B1E10' }));
      this.puddleIdx = 0;
      this.t = 0;
      this.acc = 0;
      this.levelIdx = 0;
      this.heroIdx = 0;
      this.score = 0;
      this.lives = 3;
      this.inputDir = null;
      this.inputAt = 0;
      this.inputDist = 0;
      this.inputHeld = false;
      this.shakeT = 0;
    }

    // --- inicjalizacja ------------------------------------------------------
    newGame(heroIdx) {
      this.heroIdx = heroIdx;
      this.hero = HEROES[heroIdx];
      this.score = 0;
      this.lives = 3;
      this.livesGiven = 0;
      this.levelIdx = 0;
      this.loadLevel(0);
    }

    loadLevel(i) {
      this.levelIdx = i;
      this.level = LEVELS[i];
      const rows = MAZES[i];
      this.grid = []; this.dots = []; this.dotKind = [];
      this.powers = [];
      this.dotsLeft = 0; this.dotsEaten = 0;
      for (let y = 0; y < ROWS; y++) {
        this.grid.push([]); this.dots.push([]); this.dotKind.push([]);
        for (let x = 0; x < COLS; x++) {
          const ch = rows[y][x];
          this.grid[y].push(ch === '#' ? 1 : ch === '-' ? 2 : ch === 'G' ? 3 : 0);
          const d = ch === '.' ? 1 : ch === 'o' ? 2 : 0;
          this.dots[y].push(d);
          this.dotKind[y].push(this.level.dots[(x * 7 + y * 13 + ((x * y) % 5)) % this.level.dots.length]);
          if (d) this.dotsLeft++;
          if (d === 2) this.powers.push({ x, y });
        }
      }
      // duże praliny na skrzyżowaniach (co drugie), reszta to ziarenka kakao
      let k = 0;
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        if (this.dots[y][x] !== 1 || (x === PLAYER_START.x && y === PLAYER_START.y)) continue;
        let n = 0;
        for (const d of DIR_ORDER) if (this.walkable(x + d.x, y + d.y)) n++;
        if (n >= 3 && !(x > 0 && this.dots[y][x - 1] === 3) && !(y > 0 && this.dots[y - 1][x] === 3)) { this.dots[y][x] = 3; this.dotKind[y][x] = this.level.dots[k++ % this.level.dots.length]; }
      }
      this.bonusSpawns = [60, 150];
      this.bonus = null;
      this.buildBackground();
      this.buildDotLayer();
      this.resetActors();
    }

    resetActors() {
      this.player = { x: PLAYER_START.x, y: PLAYER_START.y, dir: DIRS.left, face: DIRS.left, moving: false, mouth: 0, mouthDist: 0, dead: 0 };
      this.inputDir = null;
      this.ghosts = ENEMIES.map((e, i) => {
        const s = HOUSE.slots[i];
        return {
          def: e, idx: i, x: s.x, y: s.y, dir: i === 0 ? DIRS.left : DIRS.up,
          state: i === 0 ? 'active' : 'house', fright: false,
          releaseAt: this.level.release[i], bob: Math.random() * 6, patrolIdx: i, patrolT: 0
        };
      });
      this.modeIdx = 0; this.modeT = 0; this.scatter = true;
      this.frightT = 0; this.combo = 0; this.warnT = 0;
      this.levelT = 0;
      this.freezeT = 0;
    }

    // --- warstwy statyczne (rysowane raz na poziom) ------------------------
    // Styl makiety: jasne tło, beżowa podłoga, podwójna granatowa ramka, niebieskie bloczki 3D
    classify() {
      const out = [], house = HOUSE.box;
      for (let y = 0; y < ROWS; y++) {
        out.push([]);
        for (let x = 0; x < COLS; x++) {
          const w = this.grid[y][x] === 1 || this.grid[y][x] === 2;
          const edge = y === 0 || y === ROWS - 1 || x === 0 || x === COLS - 1;
          const side = (x <= 3 || x >= COLS - 4) && y >= HOUSE.row - 3 && y <= HOUSE.row + 3;
          const inHouse = x >= house.x0 && x <= house.x1 && y >= house.y0 && y <= house.y1;
          out[y].push(!w ? (this.grid[y][x] === 3 ? 'house' : 'floor') : inHouse ? 'house' : (edge || side) ? 'out' : 'wall');
        }
      }
      return out;
    }

    buildBackground() {
      const cls = this.classify();
      const isK = (x, y, k) => y >= 0 && y < ROWS && x >= 0 && x < COLS && cls[y][x] === k;
      const inTunnel = (x, y) => y === TUNNEL_ROW && (x < 3 || x > COLS - 4);
      const notOut = (x, y) => y >= 0 && y < ROWS && x >= 0 && x < COLS && cls[y][x] !== 'out' && !inTunnel(x, y);
      // maska podłogi (wszystko poza "zewnętrzem"), z zaokrąglonymi wypukłymi narożnikami
      const floor = mk(W, H), fg = floor.getContext('2d');
      fg.fillStyle = '#fff'; fg.beginPath();
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        if (!notOut(x, y)) continue;
        const x0 = OX + x * T, y0 = OY + y * T, R = 26;
        const open = (xx, yy) => notOut(xx, yy) || inTunnel(xx, yy);
        const L = !open(x - 1, y), Rr = !open(x + 1, y), U = !open(x, y - 1), D = !open(x, y + 1);
        fg.roundRect(x0, y0, T, T, [L && U ? R : 0, Rr && U ? R : 0, Rr && D ? R : 0, L && D ? R : 0]);
      }
      fg.fill();
      // maska bloczków ścian
      const walls = mk(W, H), wg = walls.getContext('2d');
      const inset = 10, rad = 14;
      wg.fillStyle = '#fff'; wg.beginPath();
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        if (!isK(x, y, 'wall')) continue;
        const x0 = OX + x * T, y0 = OY + y * T;
        // ściana dotykająca ramki "wrasta" w nią
        const conn = (dx, dy) => isK(x + dx, y + dy, 'wall') || isK(x + dx, y + dy, 'out');
        const L = conn(-1, 0) ? 0 : inset, Rr = conn(1, 0) ? 0 : inset, U = conn(0, -1) ? 0 : inset, D = conn(0, 1) ? 0 : inset;
        const r = (a, b) => (a && b ? rad : 0);
        wg.roundRect(x0 + L, y0 + U, T - L - Rr, T - U - D, [r(L, U), r(Rr, U), r(Rr, D), r(L, D)]);
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([dx, dy]) => {
          if (conn(dx, 0) && conn(0, dy) && !conn(dx, dy)) wg.rect(dx < 0 ? x0 : x0 + T - inset, dy < 0 ? y0 : y0 + T - inset, inset, inset);
        });
      }
      wg.fill();
      // bloczki nie mogą wychodzić poza podłogę
      wg.globalCompositeOperation = 'destination-in'; wg.drawImage(floor, 0, 0); wg.globalCompositeOperation = 'source-over';

      // korytarze tunelu do krawędzi ekranu (jak na makiecie)
      const ty0 = OY + TUNNEL_ROW * T, xL = OX + 3 * T, xR = OX + (COLS - 3) * T;
      const corr = mk(W, H), cg = corr.getContext('2d');
      cg.fillStyle = '#fff'; cg.fillRect(0, ty0, xL + 30, T); cg.fillRect(xR - 30, ty0, W - xR + 30, T);
      const fc = mk(W, H), fcg = fc.getContext('2d'); fcg.drawImage(floor, 0, 0); fcg.drawImage(corr, 0, 0);
      const clipSides = (cv) => { const g2 = cv.getContext('2d'); g2.clearRect(xL, 0, xR - xL, H); return cv; };

      const c = mk(W, H), g = c.getContext('2d');
      g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H);
      // podwójna granatowa ramka: granat – biel (w korytarzu: jasny brąz) – granat – beż
      g.drawImage(tint(dilate(fc, 22), '#16256C'), 0, 0);
      g.drawImage(tint(dilate(fc, 13), '#FFFFFF'), 0, 0);
      g.drawImage(clipSides(tint(dilate(corr, 13), '#D9AE7E')), 0, 0);
      g.drawImage(tint(dilate(fc, 7), '#16256C'), 0, 0);
      g.drawImage(tint(dilate(floor, 2), '#F7E9DC'), 0, 0);
      g.drawImage(clipSides(tint(dilate(corr, 2), '#FFFFFF')), 0, 0);

      // arkady: granatowy blok, dwie błękitne kolumny (głowica, trzon, baza), biały łuk w jasnobrązowej obwódce
      const gw = Math.round(T * 1.6);
      [0, 1].forEach((side) => {
        g.save();
        if (side) { g.translate(W, 0); g.scale(-1, 1); }
        const x1 = xL - 2, x0 = x1 - gw, top = ty0 - 24, bot = ty0 + T + 24;
        g.fillStyle = '#16256C'; g.beginPath(); g.roundRect(x0, top, gw, bot - top, 4); g.fill();
        g.fillStyle = '#3F7CC4'; g.fillRect(x0 + 4, top + 4, gw - 8, 6);
        [x0 + 20, x1 - 20].forEach((cx) => {
          g.fillStyle = '#3F7CC4';
          g.fillRect(cx - 15, top + 10, 30, 11);
          g.fillRect(cx - 9, top + 21, 18, bot - top - 42);
          g.fillRect(cx - 15, bot - 21, 30, 11);
          g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(cx - 9, top + 21, 5, bot - top - 42);
        });
        const mx = (x0 + x1) / 2, ow = gw - 74, ar = ow / 2, spring = ty0 + T * 0.36, floorY = bot - 10;
        g.fillStyle = '#FFFFFF';
        g.beginPath(); g.moveTo(mx - ar, floorY); g.lineTo(mx - ar, spring); g.arc(mx, spring, ar, Math.PI, 0); g.lineTo(mx + ar, floorY); g.closePath(); g.fill();
        g.fillStyle = '#D9AE7E'; g.fillRect(mx - ar, floorY - 10, ow, 10);
        g.strokeStyle = '#D9AE7E'; g.lineWidth = 6; g.lineCap = 'butt';
        g.beginPath(); g.moveTo(mx - ar - 5, floorY); g.lineTo(mx - ar - 5, spring); g.arc(mx, spring, ar + 5, Math.PI, 0); g.lineTo(mx + ar + 5, floorY); g.stroke();
        g.lineWidth = 5;
        g.beginPath(); g.moveTo(mx - ar - 16, spring); g.lineTo(mx - ar, spring); g.moveTo(mx + ar, spring); g.lineTo(mx + ar + 16, spring); g.stroke();
        // strzałki «
        g.strokeStyle = '#16256C'; g.lineWidth = 7; g.lineCap = 'round'; g.lineJoin = 'round';
        const cy = ty0 + T / 2;
        [16, 34].forEach((ax) => { g.beginPath(); g.moveTo(ax + 14, cy - 15); g.lineTo(ax, cy); g.lineTo(ax + 14, cy + 15); g.stroke(); });
        g.restore();
      });

      // bloczki 3D: cień, obrys, spód, wierzch, połysk
      const off = 7;
      g.drawImage(tint(walls, 'rgba(140,95,60,0.20)'), 0, 12);
      const both = mk(W, H), bg2 = both.getContext('2d'); bg2.drawImage(walls, 0, 0); bg2.drawImage(walls, 0, off);
      g.drawImage(tint(dilate(both, 3.5), '#1B2F6E'), 0, 0);
      g.drawImage(tint(walls, '#2C68A6'), 0, off);
      const top = tint(walls, '#4E93D0');
      g.drawImage(top, 0, 0);
      const hl = mk(W, H), hg = hl.getContext('2d');
      hg.drawImage(walls, 0, 0); hg.globalCompositeOperation = 'destination-out'; hg.drawImage(walls, 4, 5);
      g.drawImage(tint(hl, 'rgba(255,255,255,0.55)'), 0, 0);
      const sheen = mk(W, H), sg = sheen.getContext('2d');
      sg.drawImage(walls, 0, 0); sg.globalCompositeOperation = 'source-in';
      const lg = sg.createLinearGradient(0, OY, 0, OY + ROWS * T);
      lg.addColorStop(0, 'rgba(255,255,255,0.16)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
      sg.fillStyle = lg; sg.fillRect(0, 0, W, H);
      g.drawImage(sheen, 0, 0);

      // domek Pijalni: biały, z granatowym obrysem i drzwiami u góry
      const hb = HOUSE.box;
      const hx = OX + hb.x0 * T + 8, hy = OY + hb.y0 * T + 10, hw = (hb.x1 - hb.x0 + 1) * T - 16, hh = (hb.y1 - hb.y0 + 1) * T - 20;
      g.fillStyle = 'rgba(140,95,60,0.18)'; g.beginPath(); g.roundRect(hx, hy + 10, hw, hh, 30); g.fill();
      g.fillStyle = '#16256C'; g.beginPath(); g.roundRect(hx, hy, hw, hh, 30); g.fill();
      g.fillStyle = '#FFFFFF'; g.beginPath(); g.roundRect(hx + 8, hy + 8, hw - 16, hh - 16, 22); g.fill();
      g.strokeStyle = '#16256C'; g.lineWidth = 2; g.beginPath(); g.roundRect(hx + 16, hy + 16, hw - 32, hh - 32, 16); g.stroke();
      const dx = OX + HOUSE.door.x * T;
      g.fillStyle = '#F7E9DC'; g.fillRect(dx + 4, hy - 2, T - 8, 24);
      g.fillStyle = '#16256C'; g.fillRect(dx - 2, hy, 8, 20); g.fillRect(dx + T - 6, hy, 8, 20);
      g.fillStyle = '#4E93D0'; g.strokeStyle = '#1B2F6E'; g.lineWidth = 2;
      g.beginPath(); g.roundRect(dx + 6, hy + 4, T - 12, 9, 4); g.fill(); g.stroke();
      g.save();
      g.font = '700 30px "Halis GR", sans-serif'; g.fillStyle = '#16256C'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.letterSpacing = '4px';
      g.fillText('PIJALNIA', W / 2 + 2, OY + (hb.y1 + 0.42) * T);
      g.restore();

      this.bg = c;
      this.wallCanvas = tint(walls, '#FFFFFF');
      if (this.layers) {
        const lb = this.layers.bg.getContext('2d'); lb.clearRect(0, 0, W, H); lb.drawImage(c, 0, 0);
        const lgl = this.layers.glow.getContext('2d'); lgl.clearRect(0, 0, W, H); lgl.drawImage(this.wallCanvas, 0, 0);
      } else this.wallFlash = this.wallCanvas;
    }

    // Wszystkie zwykłe punkty na jednej warstwie; zjedzony = wymazanie kawałka warstwy
    buildDotLayer() {
      const c = this.layers ? this.layers.dots : (this.dotLayer || mk(W, H));
      const g = c.getContext('2d');
      g.clearRect(0, 0, W, H);
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const d = this.dots[y][x];
        if (d !== 1 && d !== 3) continue;
        const im = d === 3 ? pralineSprite(this.dotKind[y][x]) : pelletSprite(((x * 3 + y * 5) % 4) * 0.35 - 0.5);
        g.drawImage(im, Math.round(px(x) - im.width / 2), Math.round(py(y) - im.height / 2));
      }
      this.dotLayer = c;
    }

    // --- sterowanie --------------------------------------------------------
    setDir(name, held) {
      const d = DIRS[name]; if (!d) return;
      this.inputDir = d; this.inputAt = this.t; this.inputDist = 0; this.inputHeld = !!held;
    }
    releaseDir() { this.inputHeld = false; }

    walkable(x, y, allowDoor) {
      if (y === TUNNEL_ROW && (x < 0 || x >= COLS)) return true;
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return false;
      const c = this.grid[y][x];
      if (c === 1) return false;
      if (c === 2 || c === 3) return !!allowDoor;
      return true;
    }

    // Ruch po siatce. chooseDir wołane w środku pola. Jeśli postać jest przesunięta w poprzek
    // kierunku ruchu (ścięty zakręt), dosuwamy ją do osi korytarza po skosie.
    advance(e, dist, chooseDir, allowDoor) {
      let guard = 0;
      while (dist > 1e-7 && guard++ < 12) {
        if (e.dir) {
          if (e.dir.x) { const o = Math.round(e.y) - e.y; if (o) e.y += Math.sign(o) * Math.min(Math.abs(o), dist); }
          else { const o = Math.round(e.x) - e.x; if (o) e.x += Math.sign(o) * Math.min(Math.abs(o), dist); }
        }
        const cx = Math.round(e.x), cy = Math.round(e.y);
        if (Math.abs(e.x - cx) < 1e-5 && Math.abs(e.y - cy) < 1e-5) {
          e.x = cx; e.y = cy;
          if (e.x < 0) e.x += COLS; else if (e.x >= COLS) e.x -= COLS;
          const nd = chooseDir(e);
          if (nd) e.dir = nd;
          if (!e.dir || !this.walkable(Math.round(e.x) + e.dir.x, Math.round(e.y) + e.dir.y, allowDoor)) { e.moving = false; return 0; }
        }
        e.moving = true;
        if (e.dir.x) {
          const nx = e.dir.x > 0 ? Math.floor(e.x + 1e-6) + 1 : Math.ceil(e.x - 1e-6) - 1;
          const d = Math.abs(nx - e.x), step = Math.min(dist, d);
          e.x += e.dir.x * step; dist -= step;
          if (step >= d - 1e-7) e.x = nx;
        } else {
          const ny = e.dir.y > 0 ? Math.floor(e.y + 1e-6) + 1 : Math.ceil(e.y - 1e-6) - 1;
          const d = Math.abs(ny - e.y), step = Math.min(dist, d);
          e.y += e.dir.y * step; dist -= step;
          if (step >= d - 1e-7) e.y = ny;
        }
      }
      return dist;
    }

    // --- pętla: stały krok logiki ------------------------------------------
    update(frameDt) {
      this.acc += Math.min(frameDt, 0.25);
      let n = 0;
      while (this.acc >= STEP && n++ < 80) { this.step(STEP); this.acc -= STEP; }
    }

    step(dt) {
      this.t += dt;
      this.updateFx(dt);
      if (this.shakeT > 0) this.shakeT -= dt;
      if (this.state === 'play') this.updatePlay(dt);
      else if (this.state === 'dying') {
        this.player.dead += dt;
        if (this.player.dead > 1.8) {
          this.lives--;
          this.hooks.onLives && this.hooks.onLives(this.lives);
          if (this.lives <= 0) { this.state = 'over'; this.hooks.onGameOver && this.hooks.onGameOver(false); }
          else { this.resetActors(); this.startReady(); }
        }
      } else if (this.state === 'ready') {
        const before = Math.ceil(this.readyT / 0.8);
        this.readyT -= dt;
        const after = Math.ceil(this.readyT / 0.8);
        this.ghosts.forEach((g) => { if (g.state === 'house') g.bob += dt; });
        if (after !== before && after > 0) Sfx.count(after);
        if (this.readyT <= 0) {
          this.state = 'play'; Sfx.go();
          this.popup(W / 2, py(11.5), 'START!', '#16256C', 70, 0.8);
        }
      } else if (this.state === 'clear') {
        this.clearT -= dt;
        if (this.clearT <= 0) {
          if (this.levelIdx + 1 >= LEVELS.length) { this.state = 'over'; this.hooks.onGameOver && this.hooks.onGameOver(true); }
          else { this.state = 'idle'; this.hooks.onLevelDone && this.hooks.onLevelDone(this.levelIdx + 1); }
        }
      }
    }

    startReady() {
      this.state = 'ready';
      this.readyT = TUNE.readyTime;
      Sfx.count(3);
    }

    updatePlay(dt) {
      if (this.freezeT > 0) { this.freezeT -= dt; return; }
      this.levelT += dt;
      const L = this.level, p = this.player;

      // bufor gestu: pamiętamy do najbliższego możliwego skrętu (z limitem czasu i drogi)
      if (this.inputDir && !this.inputHeld && !same(this.inputDir, p.dir) &&
          (this.t - this.inputAt > TUNE.bufferTime || this.inputDist > TUNE.bufferDist)) this.inputDir = null;
      const want = this.inputDir;
      if (want && opposite(want, p.dir)) {
        p.dir = want; p.face = want;
        if (!this.inputHeld) this.inputDir = null;
      } else if (want && !same(want, p.dir)) {
        // ścinanie zakrętów: skręt dozwolony w oknie ±cornerWindow wokół środka skrzyżowania
        const cx = Math.round(p.x), cy = Math.round(p.y);
        const along = Math.abs((p.x - cx) * p.dir.x + (p.y - cy) * p.dir.y);
        if (along <= TUNE.cornerWindow && this.walkable(cx + want.x, cy + want.y)) {
          p.dir = want; p.face = want;
          if (!this.inputHeld) this.inputDir = null;
        }
      }

      const fr = this.frightT > 0;
      const dist = (L.playerSpeed + (fr ? TUNE.playerFrightBonus : 0)) * dt;
      const x0 = p.x, y0 = p.y;
      this.advance(p, dist, (e) => {
        const d = this.inputDir;
        if (d && this.walkable(Math.round(e.x) + d.x, Math.round(e.y) + d.y)) {
          e.face = d;
          if (!this.inputHeld) this.inputDir = null;
          return d;
        }
        return null;
      });
      if (p.moving) p.face = p.dir;
      let md = Math.abs(p.x - x0) + Math.abs(p.y - y0);
      if (md > 3) md = 0; // tunel
      p.mouthDist += md; this.inputDist += md;
      p.mouth = p.moving ? Math.abs(Math.sin(p.mouthDist * Math.PI * 1.15)) : 0.35;

      // zbieranie – sprawdzane w każdym kroku (240 Hz), więc żadna pralina nie zostanie "przeskoczona"
      const tx = Math.round(p.x), ty = Math.round(p.y);
      if (ty >= 0 && ty < ROWS && tx >= 0 && tx < COLS && Math.abs(p.x - tx) < TUNE.eatRadius && Math.abs(p.y - ty) < TUNE.eatRadius) {
        const d = this.dots[ty][tx];
        if (d) { this.eat(tx, ty, d); if (this.state !== 'play') return; }
      }
      if (this.bonus) {
        this.bonus.t -= dt;
        if (this.bonus.t <= 0) this.bonus = null;
        else if (Math.hypot(p.x - BONUS_POS.x, p.y - BONUS_POS.y) < 0.6) {
          this.addScore(this.bonus.pts); Sfx.bonus();
          this.burst(px(BONUS_POS.x), py(BONUS_POS.y), 30, '#FFE7A0');
          this.popup(px(BONUS_POS.x), py(BONUS_POS.y) - 40, '+' + this.bonus.pts, '#FFE7A0', 54);
          this.bonus = null;
        }
      }

      if (this.frightT > 0) {
        this.frightT -= dt;
        // ostatnie 2 s: narastające ostrzeżenie
        if (this.frightT < 2 && this.frightT > 0) {
          this.warnT -= dt;
          if (this.warnT <= 0) { this.warnT = 0.25; Sfx.frightWarn(1 - this.frightT / 2); }
        }
        if (this.frightT <= 0) this.ghosts.forEach((g) => (g.fright = false));
      } else {
        this.modeT += dt;
        if (this.modeT >= MODE_SCHEDULE[this.modeIdx]) {
          this.modeT = 0; this.modeIdx = Math.min(this.modeIdx + 1, MODE_SCHEDULE.length - 1);
          this.scatter = this.modeIdx % 2 === 0;
          this.ghosts.forEach((g) => { if (g.state === 'active') g.dir = { x: -g.dir.x, y: -g.dir.y }; });
        }
      }

      for (const g of this.ghosts) this.updateGhost(g, dt);
      this.checkCollisions();
    }

    eat(tx, ty, d) {
      this.dots[ty][tx] = 0; this.dotsLeft--; this.dotsEaten++;
      if (d === 1 || d === 3) {
        (this.layers ? this.layers.dots : this.dotLayer).getContext('2d').clearRect(px(tx) - T / 2 + 2, py(ty) - T / 2 + 2, T - 4, T - 4);
        if (d === 3) {
          this.addScore(SCORES.praline); Sfx.praline();
          this.crumbs(px(tx), py(ty), 9, this.level.accent);
          this.burst(px(tx), py(ty), 6, '#E8C88A');
        } else {
          this.addScore(SCORES.dot); Sfx.chomp();
          this.crumbs(px(tx), py(ty), 3, this.level.accent);
        }
      } else {
        this.powers = this.powers.filter((q) => q.x !== tx || q.y !== ty);
        this.addScore(SCORES.power); Sfx.power();
        this.startFright();
        this.burst(px(tx), py(ty), 26, '#E8C88A');
        this.popup(px(tx), py(ty) - 30, '+' + SCORES.power, '#16256C');
      }
      if (this.bonusSpawns.length && this.dotsEaten >= this.bonusSpawns[0]) {
        this.bonusSpawns.shift();
        this.bonus = { t: 9.5, img: this.level.bonus.img, pts: this.level.bonus.pts };
      }
      if (this.dotsLeft <= 0) this.levelClear();
    }

    startFright() {
      this.frightT = this.level.fright;
      this.combo = 0; this.warnT = 0;
      this.ghosts.forEach((g) => {
        if (g.state === 'active' || g.state === 'house' || g.state === 'leaving') {
          g.fright = true;
          if (g.state === 'active') g.dir = { x: -g.dir.x, y: -g.dir.y };
        }
      });
    }

    ghostTarget(g) {
      const p = this.player, def = g.def;
      const ptx = Math.round(p.x), pty = Math.round(p.y);
      if (this.scatter && def.ai !== 'patrol') return { x: def.corner[0], y: def.corner[1] };
      switch (def.ai) {
        case 'chase': return { x: ptx, y: pty };
        case 'ambush': return { x: ptx + p.face.x * 4, y: pty + p.face.y * 4 };
        case 'shy': return Math.hypot(g.x - p.x, g.y - p.y) > 6 ? { x: ptx, y: pty } : { x: def.corner[0], y: def.corner[1] };
        case 'patrol': {
          const way = [[1, 1], [13, 1], [13, 17], [1, 17], [7, 13]];
          const w = way[g.patrolIdx % way.length];
          if (Math.hypot(g.x - w[0], g.y - w[1]) < 2.5 || g.patrolT > 9) { g.patrolIdx++; g.patrolT = 0; }
          if (!this.scatter && Math.hypot(g.x - p.x, g.y - p.y) < 5) return { x: ptx, y: pty };
          return { x: w[0], y: w[1] };
        }
      }
      return { x: ptx, y: pty };
    }

    ghostChoose(g, target, random) {
      const cx = Math.round(g.x), cy = Math.round(g.y);
      const opts = DIR_ORDER.filter((d) => !opposite(d, g.dir) && this.walkable(cx + d.x, cy + d.y));
      if (!opts.length) return { x: -g.dir.x, y: -g.dir.y };
      if (random) return opts[Math.floor(Math.random() * opts.length)];
      let best = opts[0], bd = Infinity;
      for (const d of opts) {
        const dd = (cx + d.x - target.x) ** 2 + (cy + d.y - target.y) ** 2;
        if (dd < bd - 1e-9) { bd = dd; best = d; }
      }
      return best;
    }

    updateGhost(g, dt) {
      const L = this.level;
      g.bob += dt;
      if (g.state === 'house') { if (this.levelT >= g.releaseAt) g.state = 'leaving'; return; }
      if (g.state === 'leaving') {
        const sp = TUNE.leaveSpeed * dt;
        if (Math.abs(g.x - MID_X) > 0.01) { g.x += Math.sign(MID_X - g.x) * Math.min(sp, Math.abs(MID_X - g.x)); g.dir = g.x < MID_X ? DIRS.right : DIRS.left; }
        else {
          g.x = MID_X; g.y -= Math.min(sp, g.y - HOUSE.exit.y); g.dir = DIRS.up;
          if (g.y <= HOUSE.exit.y + 1e-3) { g.y = HOUSE.exit.y; g.state = 'active'; g.dir = Math.random() < 0.5 ? DIRS.left : DIRS.right; }
        }
        return;
      }
      if (g.state === 'entering') {
        const sp = TUNE.enterSpeed * dt;
        if (g.y < HOUSE.row - 0.01) { g.y += Math.min(sp, HOUSE.row - g.y); g.dir = DIRS.down; }
        else { g.y = HOUSE.row; g.fright = false; g.state = 'leaving'; }
        return;
      }
      if (g.state === 'eaten') {
        this.advance(g, TUNE.eyesSpeed * dt, (e) => this.ghostChoose(e, HOUSE.exit, false));
        if (Math.abs(g.x - HOUSE.exit.x) < 0.05 && Math.abs(g.y - HOUSE.exit.y) < 0.05) { g.x = HOUSE.exit.x; g.y = HOUSE.exit.y; g.state = 'entering'; }
        return;
      }
      g.patrolT += dt;
      let sp = L.ghostSpeed;
      if (g.fright) sp = TUNE.frightSpeed;
      else if (g.idx === 0 && this.levelIdx >= 2 && this.dotsLeft < 25) sp += 0.4; // Wiśniak przyspiesza pod koniec – od Poznania
      if (Math.round(g.y) === TUNNEL_ROW && (g.x < 2.5 || g.x > 11.5)) sp = Math.min(sp, TUNE.tunnelSpeed);
      this.advance(g, sp * dt, (e) => {
        const random = e.fright || (e.def.ai === 'patrol' && Math.random() < TUNE.patrolRandom);
        return this.ghostChoose(e, this.ghostTarget(e), random);
      });
    }

    // Kolizja okrągła (0,5 pola): grafiki muszą się wyraźnie nachodzić. Krok 240 Hz wyklucza "przenikanie".
    checkCollisions() {
      const p = this.player;
      for (const g of this.ghosts) {
        if (g.state !== 'active') continue;
        let dx = Math.abs(g.x - p.x); dx = Math.min(dx, COLS - dx);
        const dy = Math.abs(g.y - p.y);
        if (dx * dx + dy * dy < TUNE.hitGhost * TUNE.hitGhost) {
          if (g.fright) {
            const pts = SCORES.ghosts[Math.min(this.combo, 3)];
            const mult = 1 << Math.min(this.combo, 3);
            this.combo++;
            this.addScore(pts); Sfx.eatGhost(this.combo);
            g.state = 'eaten'; g.fright = false;
            this.burst(px(g.x), py(g.y), 22, g.def.color);
            this.puddle(px(g.x), py(g.y) + 18, g.def.choc[0]);
            this.popup(px(g.x), py(g.y) - 24, '+' + pts, g.def.color, 50);
            if (mult > 1) this.popup(px(g.x), py(g.y) - 78, '×' + mult, '#16256C', 64, 0.9);
            this.freezeT = 0.5;
          } else {
            this.state = 'dying'; this.player.dead = 0.001; Sfx.death();
            this.shakeT = 0.45;
            this.bonus = null;
            return;
          }
        }
      }
    }

    levelClear() {
      this.state = 'clear'; this.clearT = 2.4;
      Sfx.levelClear();
      for (let i = 0; i < 40; i++) this.burst(rand(100, 980), rand(400, 1600), 1, i % 2 ? '#E8C88A' : '#4E93D0');
    }

    addScore(n) {
      const before = this.score;
      this.score += n;
      const next = TUNE.extraLives[this.livesGiven];
      if (next != null && before < next && this.score >= next) {
        this.livesGiven++; this.lives++; Sfx.extraLife();
        this.popup(W / 2, OY + 300, 'DODATKOWE ŻYCIE!', '#16256C', 56);
        this.hooks.onLives && this.hooks.onLives(this.lives);
      }
      this.hooks.onScore && this.hooks.onScore(this.score);
    }

    // --- efekty (pule) -----------------------------------------------------
    emit(x, y, vx, vy, gr, life, r, c, spark) {
      const q = this.parts[this.partIdx]; this.partIdx = (this.partIdx + 1) % this.parts.length;
      q.on = true; q.x = x; q.y = y; q.vx = vx; q.vy = vy; q.g = gr; q.life = life; q.t = 0; q.r = r; q.c = c; q.spark = spark;
    }
    crumbs(x, y, n, accent) {
      const cols = ['#5A3320', '#8A5A35', '#C9895A'];
      for (let i = 0; i < n; i++) this.emit(x, y, rand(-140, 140), rand(-200, 40), 600, rand(0.35, 0.6), rand(2.5, 5), cols[i % 3], false);
    }
    burst(x, y, n, color) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, s = rand(120, 420);
        this.emit(x, y, Math.cos(a) * s, Math.sin(a) * s, 120, rand(0.5, 1), rand(2, 5), color, true);
      }
    }
    popup(x, y, text, color, size, life) {
      const q = this.pops[this.popIdx]; this.popIdx = (this.popIdx + 1) % this.pops.length;
      q.on = true; q.x = x; q.y = y; q.text = text; q.color = color; q.size = size || 40; q.t = 0; q.life = life || 1.1;
      q.font = '700 ' + q.size + 'px "Halis GR", sans-serif';
    }
    puddle(x, y, c) {
      const q = this.puddles[this.puddleIdx]; this.puddleIdx = (this.puddleIdx + 1) % this.puddles.length;
      q.on = true; q.x = x; q.y = y; q.t = 0; q.c = c;
    }
    updateFx(dt) {
      const damp = Math.pow(0.97, dt * 60); // niezależne od częstotliwości ekranu
      for (const q of this.parts) {
        if (!q.on) continue;
        q.t += dt; if (q.t >= q.life) { q.on = false; continue; }
        q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= damp;
      }
      for (const q of this.pops) if (q.on && (q.t += dt) >= q.life) q.on = false;
      for (const q of this.puddles) if (q.on && (q.t += dt) >= 1.2) q.on = false;
    }

    // --- rendering ---------------------------------------------------------
    render() {
      const g = this.ctx;
      if (!this.bg) return;
      const fr = this.frightT > 0 && (this.state === 'play' || this.freezeT > 0);
      const L = this.layers;
      if (L) {
        // efekty pełnoekranowe robi CSS (karta graficzna), a nie canvas
        const cls = (fr ? 'fright ' : '') + (this.state === 'clear' ? 'flash ' : '') + (this.state === 'dying' ? 'dying' : '');
        if (cls !== this.fxClass) { this.fxClass = cls; L.board.className = cls; }
        if (this.shakeT > 0) {
          const k = this.shakeT / 0.45 * 10;
          L.board.style.transform = 'translate(' + rand(-k, k).toFixed(1) + 'px,' + rand(-k, k).toFixed(1) + 'px)';
          this.shaking = true;
        } else if (this.shaking) { L.board.style.transform = ''; this.shaking = false; }
        g.clearRect(0, 0, W, H);
        g.save();
      } else {
        g.save();
        if (this.shakeT > 0) { const k = this.shakeT / 0.45 * 10; g.translate(rand(-k, k), rand(-k, k)); }
        g.drawImage(this.bg, 0, 0);
        if (this.state === 'clear' && Math.floor(this.clearT * 6) % 2 === 0) g.drawImage(this.wallFlash, 0, 0);
        g.drawImage(this.dotLayer, 0, 0);
      }

      g.save();
      g.beginPath(); g.rect(OX, OY - 10, COLS * T, ROWS * T + 20); g.clip();
      this.drawPowers(g);
      this.drawBonus(g);
      for (const q of this.puddles) {
        if (!q.on) continue;
        const k = q.t / 1.2;
        g.globalAlpha = 0.85 * (1 - k * k);
        g.fillStyle = q.c;
        g.beginPath(); g.ellipse(q.x, q.y, 16 + k * 22, 6 + k * 5, 0, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
      if (this.state !== 'dying' || this.player.dead < 0.5) for (const gh of this.ghosts) this.drawGhost(g, gh);
      this.drawPlayer(g);
      g.restore();

      for (const q of this.parts) {
        if (!q.on) continue;
        const a = 1 - q.t / q.life;
        g.globalAlpha = a; g.fillStyle = q.c;
        g.beginPath();
        if (q.spark) {
          const r = q.r * (0.6 + a);
          g.moveTo(q.x, q.y - r * 2); g.lineTo(q.x + r * 0.6, q.y); g.lineTo(q.x, q.y + r * 2); g.lineTo(q.x - r * 0.6, q.y); g.closePath();
        } else g.arc(q.x, q.y, q.r, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
      g.restore();

      if (fr && !L) {
        g.globalAlpha = 0.65 + 0.25 * Math.sin(this.t * 6);
        g.drawImage(vignetteSprite(), 0, 0);
        g.globalAlpha = 1;
      }
      if (this.state === 'dying' && !L) {
        g.fillStyle = 'rgba(5,8,30,' + Math.min(0.4, this.player.dead * 0.5) + ')';
        g.fillRect(0, OY - 10, W, ROWS * T + 20);
      }

      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 8; g.strokeStyle = 'rgba(255,255,255,0.95)';
      for (const q of this.pops) {
        if (!q.on) continue;
        const k = q.t / q.life;
        g.globalAlpha = k < 0.75 ? 1 : 1 - (k - 0.75) * 4;
        const s = 1 + Math.min(k * 4, 1) * 0.15;
        g.save(); g.translate(q.x, q.y - k * 60); g.scale(s, s);
        g.font = q.font;
        g.strokeText(q.text, 0, 0);
        g.fillStyle = q.color; g.fillText(q.text, 0, 0);
        g.restore();
      }
      g.globalAlpha = 1;

      if (this.state === 'ready') {
        // odliczanie 3-2-1
        const n = Math.max(1, Math.ceil(this.readyT / 0.8));
        const k = 1 - ((this.readyT / 0.8) - (n - 1)); // 0..1 w obrębie cyfry
        g.save(); g.translate(W / 2, py(11.5));
        const sc = 1.5 - Math.min(k * 3, 1) * 0.5;
        g.scale(sc, sc);
        g.globalAlpha = k > 0.8 ? (1 - k) * 5 : 1;
        g.font = '700 120px "Halis GR", sans-serif';
        g.lineWidth = 14; g.strokeStyle = '#FFFFFF'; g.fillStyle = '#16256C';
        g.strokeText(String(n), 0, 0); g.fillText(String(n), 0, 0);
        g.restore();
      }
    }

    drawPowers(g) {
      const t = this.t, im = bonbonSprite();
      for (const q of this.powers) {
        const cx = px(q.x), cy = py(q.y), k = (1 + Math.sin(t * 6 + q.x) * 0.07) * SC;
        g.save(); g.translate(cx, cy); g.scale(k, k); g.rotate(Math.sin(t * 3 + q.y) * 0.06);
        g.drawImage(im, -40, -44);
        g.restore();
      }
    }

    drawBonus(g) {
      if (!this.bonus) return;
      const b = this.bonus;
      if (b.t < 2 && Math.floor(b.t * 8) % 2 === 0) return;
      g.save(); g.translate(px(BONUS_POS.x), py(BONUS_POS.y) + Math.sin(this.t * 4) * 4);
      g.rotate(Math.sin(this.t * 2) * 0.1);
      g.globalAlpha = 0.7; g.drawImage(glowSprite('rgba(232,200,138,0.9)', 52, 4), -52, -52); g.globalAlpha = 1;
      const im = scaled(b.img, 70);
      g.drawImage(im, -im.width / 2, -im.height / 2);
      g.restore();
    }

    drawEyes(g, r, dir, mood) {
      const lx = dir.x, ly = dir.y;
      for (let s = -1; s <= 1; s += 2) {
        const x = s * r * 0.3 + lx * r * 0.06, y = -r * 0.12 + ly * r * 0.05;
        if (mood === 'scared') {
          g.fillStyle = '#16256C';
          g.beginPath(); g.arc(x, y, r * 0.09, 0, TAU); g.fill();
          continue;
        }
        g.fillStyle = '#FFFFFF';
        g.beginPath(); g.ellipse(x, y, r * 0.19, r * 0.24, 0, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(60,30,15,0.35)'; g.lineWidth = 1.5; g.stroke();
        g.fillStyle = '#2A1A10';
        g.beginPath(); g.arc(x + lx * r * 0.08, y + ly * r * 0.09, r * 0.1, 0, TAU); g.fill();
      }
      if (mood === 'scared') {
        g.strokeStyle = '#16256C'; g.lineWidth = r * 0.07; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath();
        for (let i = 0; i <= 6; i++) { const xx = -r * 0.3 + i * r * 0.1, yy = r * 0.24 + (i % 2 ? -r * 0.05 : r * 0.03); i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); }
        g.stroke();
      }
    }

    // Płaski czekoladowy duszek (styl makiety) z polewą w kolorze postaci
    drawGhost(g, gh) {
      const r = 27;
      let cx = px(gh.x), cy = py(gh.y);
      if (gh.state === 'house') cy += Math.sin(gh.bob * 5) * 4;
      g.save();
      g.translate(cx, cy); g.scale(SC, SC);
      if (gh.state === 'eaten' || gh.state === 'entering') { this.drawEyes(g, r, gh.dir, 'angry'); g.restore(); return; }
      const t = this.t * 8 + gh.idx * 1.7;
      let body = gh.def.choc[0], dark = gh.def.choc[1], scared = false;
      if (gh.fright) {
        const flashing = this.frightT < 2 && Math.floor(this.frightT * 5) % 2 === 0;
        body = flashing ? '#FFFFFF' : '#BFD9F2'; dark = flashing ? '#DDE7F3' : '#8FB6DD'; scared = true;
        g.rotate(Math.sin(this.t * 20 + gh.idx) * 0.08);
      }
      // cień na podłodze
      g.fillStyle = 'rgba(120,80,50,0.22)';
      g.beginPath(); g.ellipse(0, r * 1.08, r * 0.95, r * 0.2, 0, 0, TAU); g.fill();
      const body_ = () => {
        g.beginPath();
        g.moveTo(-r, r * 0.95);
        g.lineTo(-r, -r * 0.05);
        g.arc(0, -r * 0.05, r, Math.PI, 0);
        g.lineTo(r, r * 0.95);
        const n = 4;
        for (let i = 0; i < n; i++) {
          const x0 = r - (i / n) * 2 * r, x1 = r - ((i + 1) / n) * 2 * r, wob = Math.sin(t + i * 1.6) * 2.5;
          g.quadraticCurveTo((x0 + x1) / 2, r * 0.62 + wob, x1, r * 0.95);
        }
        g.closePath();
      };
      body_();
      g.fillStyle = body; g.fill();
      if (scared) { g.strokeStyle = '#16256C'; g.lineWidth = 2.5; g.stroke(); }
      // cieniowanie z prawej i połysk z lewej
      g.save(); body_(); g.clip();
      g.fillStyle = dark; g.beginPath(); g.ellipse(r * 0.95, r * 0.2, r * 0.55, r * 1.4, 0, 0, TAU); g.fill();
      if (!scared) {
        // polewa w kolorze postaci (identyfikacja)
        g.strokeStyle = gh.def.color; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath();
        for (let i = 0; i <= 8; i++) { const xx = -r + i * r / 4, yy = -r * 0.62 + (i % 2 ? 5 : -3); i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); }
        g.stroke();
      }
      g.restore();
      g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.ellipse(-r * 0.5, -r * 0.45, r * 0.18, r * 0.3, -0.5, 0, TAU); g.fill();
      this.drawEyes(g, r, gh.dir, scared ? 'scared' : 'angry');
      g.restore();
    }

    drawPlayer(g) {
      const p = this.player, hero = this.hero;
      if (!hero) return;
      const cx = px(p.x), cy = py(p.y);
      const pw = this.frightT > 0;
      const r = pw ? 35.5 : 33;
      g.save(); g.translate(cx, cy); g.scale(SC, SC);

      if (this.state === 'dying') { this.drawHeroDeath(g, hero, r, Math.min(p.dead / 1.4, 1)); g.restore(); return; }

      g.fillStyle = 'rgba(120,80,50,0.25)';
      g.beginPath(); g.ellipse(0, r * 1.05, r * 0.98, r * 0.22, 0, 0, TAU); g.fill();

      if (pw) {
        const gl = glowSprite('rgba(232,200,138,0.95)', r * 1.9, r);
        g.globalAlpha = 0.6 + Math.sin(this.t * 10) * 0.2;
        g.drawImage(gl, -gl.width / 2, -gl.height / 2);
        g.globalAlpha = 1;
        g.save(); g.rotate(this.t * 2.4);
        g.fillStyle = '#E3B25A';
        for (let i = 0; i < 6; i++) {
          g.rotate(Math.PI / 3);
          g.globalAlpha = 0.6 + 0.4 * Math.sin(this.t * 12 + i);
          g.beginPath(); g.moveTo(r * 1.45, 0); g.lineTo(r * 1.6, -3.5); g.lineTo(r * 1.8, 0); g.lineTo(r * 1.6, 3.5); g.fill();
        }
        g.restore();
        g.globalAlpha = 1;
      }
      const dir = p.face || p.dir;
      this.drawHeroBody(g, hero, r, dir, p.mouth, p.moving);
      g.restore();

      const q = this.inputDir;
      if (q && !same(q, p.dir) && this.state === 'play') {
        const ch = chevronSprite();
        g.save(); g.translate(cx + q.x * r * 1.8 * SC, cy + q.y * r * 1.8 * SC); g.rotate(Math.atan2(q.y, q.x));
        g.globalAlpha = 0.6 + 0.4 * Math.sin(this.t * 14);
        g.drawImage(ch, -24, -24);
        g.restore();
      }
    }

    wedgePath(g, r, ang, open, bite) {
      g.beginPath();
      g.moveTo(Math.cos(ang) * r * 0.08, Math.sin(ang) * r * 0.08);
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        const rr = r * (0.08 + (i / steps) * 0.92), wig = (i % 2 ? 0.06 : 0) * bite;
        g.lineTo(Math.cos(ang + open + wig) * rr, Math.sin(ang + open + wig) * rr);
      }
      g.arc(0, 0, r, ang + open, ang - open + TAU);
      for (let i = steps; i >= 0; i--) {
        const rr = r * (0.08 + (i / steps) * 0.92), wig = (i % 2 ? 0.06 : 0) * bite;
        g.lineTo(Math.cos(ang - open - wig) * rr, Math.sin(ang - open - wig) * rr);
      }
      g.closePath();
    }

    scallop(g, r, n, depth, fill, stroke) {
      g.beginPath();
      for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * TAU, rr = r * (i % 2 ? 1 - depth : 1); i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      g.closePath(); g.fillStyle = fill; g.fill();
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = 2; g.stroke(); }
    }

    drawHeroBody(g, hero, r, dir, mouth, moving) {
      const ang = Math.atan2(dir.y, dir.x);
      const open = 0.06 + mouth * 0.7;
      if (hero.type === 'box') {
        // BOMBONIERKA: granatowe wieczko ze złotym rantem i logo; w środku praliny
        g.save(); g.rotate(this.t * 0.25); this.scallop(g, r * 1.2, 22, 0.09, '#E8C88A', '#C9A24E'); g.restore();
        g.fillStyle = '#16256C'; g.beginPath(); g.arc(0, 0, r * 1.02, 0, TAU); g.fill();
        g.save();
        g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r * 0.95, ang - open, ang + open); g.closePath(); g.clip();
        g.fillStyle = '#3A1D0E'; g.fillRect(-r, -r, r * 2, r * 2);
        g.save(); g.rotate(ang);
        [[0.62, 0.32], [0.62, -0.32], [0.3, 0]].forEach(([d, a], i) => {
          const im = pralineSprite(['box_hazelnut', 'pyr_caramel', 'box_raspberry'][i]);
          g.save(); g.translate(Math.cos(a) * r * d, Math.sin(a) * r * d); g.rotate(-ang); g.drawImage(im, -15, -15, 30, 30); g.restore();
        });
        g.restore();
        g.restore();
        g.save();
        this.wedgePath(g, r * 1.02, ang, open, 0); g.clip();
        const lg = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
        lg.addColorStop(0, '#2C3F9C'); lg.addColorStop(1, '#16256C');
        g.fillStyle = lg; g.beginPath(); g.arc(0, 0, r * 1.02, 0, TAU); g.fill();
        g.strokeStyle = '#E8C88A'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, r * 0.84, 0, TAU); g.stroke();
        const lo = scaled('logo_wedel_white', 120), w = r * 1.25, h = w * lo.height / lo.width;
        g.drawImage(lo, -w / 2, -h / 2, w, h);
        g.restore();
        if (open > 0.12) {
          g.strokeStyle = '#E8C88A'; g.lineWidth = 3; g.lineCap = 'round';
          g.beginPath();
          g.moveTo(0, 0); g.lineTo(Math.cos(ang + open) * r, Math.sin(ang + open) * r);
          g.moveTo(0, 0); g.lineTo(Math.cos(ang - open) * r, Math.sin(ang - open) * r);
          g.stroke();
        }
        return;
      }
      if (hero.type === 'cup') {
        // FILIŻANKA: biały spodek z granatowym rantem, błękitna filiżanka, pianka z kakaowym wirem
        const back = ang + Math.PI;
        g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(0, 0, r * 1.18, 0, TAU); g.fill();
        g.strokeStyle = '#16256C'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, r * 1.16, 0, TAU); g.stroke();
        g.strokeStyle = '#E8C88A'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, r * 1.04, 0, TAU); g.stroke();
        g.save(); g.rotate(back);
        g.fillStyle = '#4E93D0'; g.strokeStyle = '#1B2F6E'; g.lineWidth = 2.5;
        g.beginPath(); g.roundRect(r * 0.7, -r * 0.2, r * 0.6, r * 0.4, r * 0.2); g.fill(); g.stroke();
        g.fillStyle = '#FFFFFF'; g.beginPath(); g.roundRect(r * 0.86, -r * 0.08, r * 0.3, r * 0.16, r * 0.08); g.fill();
        g.restore();
        g.fillStyle = '#4E93D0'; g.beginPath(); g.arc(0, 0, r * 0.92, 0, TAU); g.fill();
        g.strokeStyle = '#1B2F6E'; g.lineWidth = 2.5; g.stroke();
        g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(0, 0, r * 0.78, 0, TAU); g.fill();
        g.fillStyle = '#F1DFC0'; g.beginPath(); g.arc(0, 0, r * 0.7, 0, TAU); g.fill();
        g.save(); g.beginPath(); g.arc(0, 0, r * 0.7, 0, TAU); g.clip();
        g.rotate(this.t * (moving ? 3 : 0.6));
        g.strokeStyle = '#8A4A24'; g.lineWidth = 3.4; g.lineCap = 'round';
        g.beginPath();
        for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 3.2, rr = r * 0.05 + i / 40 * r * 0.5; i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        g.stroke();
        g.restore();
        g.save(); g.rotate(ang);
        g.globalAlpha = 0.35 + mouth * 0.6;
        g.strokeStyle = '#6B3A1E'; g.lineWidth = 3 + mouth * 3; g.lineCap = 'round';
        g.beginPath(); g.arc(0, 0, r * (0.48 + mouth * 0.16), -0.7, 0.7); g.stroke();
        g.globalAlpha = 1;
        g.restore();
        g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3; g.lineCap = 'round';
        g.beginPath(); g.arc(0, 0, r * 0.86, -2.6, -1.9); g.stroke();
        g.strokeStyle = 'rgba(78,147,208,0.45)'; g.lineWidth = 3;
        for (let i = 0; i < 2; i++) {
          const ph = (this.t * 0.8 + i * 0.5) % 1, sx = (i ? 8 : -8);
          g.globalAlpha = 0.7 * (1 - ph);
          g.beginPath(); g.moveTo(sx, -r * 0.3 - ph * 26); g.bezierCurveTo(sx + 8, -r * 0.5 - ph * 26, sx - 8, -r * 0.7 - ph * 26, sx, -r * 0.9 - ph * 26); g.stroke();
        }
        g.globalAlpha = 1;
        return;
      }
      // TRUFLA (płaska): karbowana papilotka, czekoladowa kula z wirem, karmel w ugryzieniu
      g.save(); g.rotate(this.t * 0.5); this.scallop(g, r * 1.2, 22, 0.1, '#FFFFFF', '#E3D0BA'); g.restore();
      g.save();
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r * 0.99, ang - open, ang + open); g.closePath(); g.clip();
      g.fillStyle = '#E3A24E'; g.fillRect(-r, -r, r * 2, r * 2);
      g.fillStyle = '#C7812F'; g.beginPath(); g.arc(0, 0, r * 0.45, 0, TAU); g.fill();
      g.restore();
      g.save();
      this.wedgePath(g, r, ang, open, Math.min(1, mouth * 3)); g.clip();
      const tg = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
      tg.addColorStop(0, '#B8743E'); tg.addColorStop(1, '#6E3A1C');
      g.fillStyle = tg; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      g.strokeStyle = '#4A2213'; g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath();
      for (let i = 0; i <= 30; i++) { const a = i / 30 * Math.PI * 2.6 + 1, rr = r * 0.08 + i / 30 * r * 0.6; i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.ellipse(-r * 0.42, -r * 0.45, r * 0.2, r * 0.12, -0.6, 0, TAU); g.fill();
      g.restore();
    }

    drawHeroDeath(g, hero, r, k) {
      if (hero.type === 'box') {
        g.globalAlpha = 1 - k;
        g.fillStyle = '#3A1D0E'; g.beginPath(); g.arc(0, 0, r * (1 - k * 0.5), 0, TAU); g.fill();
        g.globalAlpha = 1 - k * 0.8;
        g.save(); g.translate(0, -k * 40); g.rotate(k * 9); g.scale(1, Math.cos(k * 8));
        g.fillStyle = '#16256C'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
        g.strokeStyle = '#E8C88A'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, r * 0.84, 0, TAU); g.stroke();
        g.restore(); g.globalAlpha = 1;
        if (k < 0.05 && !this._deathFx) { this._deathFx = true; this.burst(px(this.player.x), py(this.player.y), 24, '#E8C88A'); this.crumbs(px(this.player.x), py(this.player.y), 14, '#6B3A1E'); }
        if (k > 0.9) this._deathFx = false;
        return;
      }
      g.fillStyle = '#5A2B15'; g.globalAlpha = 0.85;
      g.beginPath(); g.ellipse(0, r * 0.75, r * (0.8 + k), r * (0.22 + k * 0.12), 0, 0, TAU); g.fill();
      g.globalAlpha = 1 - k * 0.5;
      g.translate(0, r * 0.75 * k);
      g.scale(1 + k * 0.6, Math.max(0.06, 1 - k));
      this.drawHeroBody(g, hero, r, DIRS.right, 0.2, false);
      g.globalAlpha = 1;
    }

    // ikonka bohatera (życia w HUD)
    drawHeroIcon(g, size) {
      const r = size * 0.34;
      g.save(); g.translate(size / 2, size / 2);
      this.drawHeroBody(g, this.hero, r, DIRS.right, 0.45, false);
      g.restore();
    }
  }

  const FRIGHT_CHOC = ['#EFE2CC', '#C9B497'];
  const FLASH_CHOC = ['#FFF8EC', '#E8D8C0'];

  Game.sprites = { praline: pralineSprite, bonbon: bonbonSprite, pellet: pelletSprite };
  Game.loadImages = loadImages;
  Game.scaled = scaled;
  Game.IMG = IMG;
  Game.TUNE = TUNE;
  Game.consts = { T, COLS, ROWS, OX, OY, W, H, STEP };
  window.Game = Game;
})();
