// Silnik gry: labirynt, ruch z buforem gestu i ścinaniem zakrętów, AI trufli, punkty, efekty, rendering.
// Logika działa ze stałym krokiem (240 Hz) – tempo jest identyczne na ekranach 60/120/144 Hz.
(function () {
  const T = 62, COLS = 17, ROWS = 25, OX = 13, OY = 262;
  const W = 1080, H = 1920;
  const STEP = 1 / 240;
  const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
  const DIR_ORDER = [DIRS.up, DIRS.left, DIRS.down, DIRS.right];
  const HOUSE = { door: { x: 8, y: 9 }, exit: { x: 8, y: 8 }, slots: [{ x: 8, y: 8 }, { x: 7, y: 10 }, { x: 8, y: 10 }, { x: 9, y: 10 }] };
  const MID_X = 8;
  const PLAYER_START = { x: 8, y: 16 };
  const BONUS_POS = { x: 8, y: 12 };
  const TUNNEL_ROW = 10;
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
    g.strokeStyle = '#FFF0C2'; g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round';
    g.shadowColor = '#E3C27A'; g.shadowBlur = 10;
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

  // Duża pralina-punkt: całe zdjęcie praliny w złotej papilotce (jak przegródka w bombonierce)
  function pralineSprite(kind) {
    const key = 'pral_' + kind;
    if (CACHE[key]) return CACHE[key];
    const S = 56, c = mk(S, S), g = c.getContext('2d'), m = S / 2;
    g.fillStyle = 'rgba(0,0,0,0.38)';
    g.beginPath(); g.ellipse(m, m + 6, 21, 7, 0, 0, TAU); g.fill();
    const n = 16; g.beginPath();
    for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * TAU, rr = i % 2 ? 22 : 24.5; i ? g.lineTo(m + Math.cos(a) * rr, m + Math.sin(a) * rr) : g.moveTo(m + Math.cos(a) * rr, m + Math.sin(a) * rr); }
    g.closePath();
    const pg = g.createRadialGradient(m - 7, m - 8, 3, m, m, 25);
    pg.addColorStop(0, '#FFF3CF'); pg.addColorStop(0.55, '#E3C27A'); pg.addColorStop(1, '#9A7432');
    g.fillStyle = pg; g.fill();
    g.fillStyle = '#3A2112'; g.beginPath(); g.arc(m, m, 19.5, 0, TAU); g.fill();
    const im = scaled('whole_' + kind, 38);
    g.drawImage(im, m - 19, m - 19, 38, 38);
    // połysk
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath(); g.ellipse(m - 7, m - 9, 7, 4, -0.6, 0, TAU); g.fill();
    CACHE[key] = c;
    return c;
  }

  // Drobny punkt: złote ziarenko kakao
  function pelletSprite(rot) {
    const key = 'pel' + rot;
    if (CACHE[key]) return CACHE[key];
    const c = mk(24, 24), g = c.getContext('2d');
    g.translate(12, 12); g.rotate(rot);
    g.shadowColor = 'rgba(255,215,130,0.7)'; g.shadowBlur = 6;
    const lg = g.createLinearGradient(-6, -4, 6, 4);
    lg.addColorStop(0, '#FFF0C2'); lg.addColorStop(0.5, '#E3C27A'); lg.addColorStop(1, '#A47A2E');
    g.fillStyle = lg;
    g.beginPath(); g.ellipse(0, 0, 6.5, 4.6, 0, 0, TAU); g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(110,70,20,0.75)'; g.lineWidth = 1.3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-4.5, 0.4); g.quadraticCurveTo(0, -1.4, 4.5, 0.4); g.stroke();
    CACHE[key] = c;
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

    // --- warstwy statyczne (rysowane raz) ----------------------------------
    buildBackground() {
      const c = mk(W, H), g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, '#15246A'); grd.addColorStop(0.5, '#101C58'); grd.addColorStop(1, '#0A1442');
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(227,194,122,0.05)'; g.lineWidth = 2;
      for (let i = -H; i < W + H; i += 90) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.stroke();
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i - H, H); g.stroke();
      }
      g.save();
      g.font = '210px "October Storm", cursive';
      g.fillStyle = 'rgba(255,255,255,0.045)';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.translate(W / 2, OY + ROWS * T / 2); g.rotate(-0.25);
      g.fillText(this.level.city, 0, 0);
      g.restore();
      this.wallCanvas = this.renderWalls(this.level.accent, this.level.accent2);
      if (!this.layers) this.wallFlash = this.renderWalls('#FFFFFF', '#CCCCCC');
      g.drawImage(this.wallCanvas, 0, 0);
      this.bg = c;
      if (this.layers) {
        const lb = this.layers.bg.getContext('2d'); lb.clearRect(0, 0, W, H); lb.drawImage(c, 0, 0);
        const lg = this.layers.glow.getContext('2d'); lg.clearRect(0, 0, W, H); lg.drawImage(this.wallCanvas, 0, 0);
      }
    }

    // Wszystkie zwykłe praliny na jednej warstwie; zjedzona = wymazanie kawałka warstwy
    buildDotLayer() {
      const c = this.layers ? this.layers.dots : (this.dotLayer || mk(W, H));
      const g = c.getContext('2d');
      g.clearRect(0, 0, W, H);
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const d = this.dots[y][x];
        if (d !== 1 && d !== 3) continue;
        const im = d === 3 ? pralineSprite(this.dotKind[y][x]) : pelletSprite(((x * 3 + y * 5) % 4) * 0.8);
        g.drawImage(im, Math.round(px(x) - im.width / 2), Math.round(py(y) - im.height / 2));
      }
      this.dotLayer = c;
    }

    renderWalls(accent, accent2) {
      const c = mk(W, H), g = c.getContext('2d');
      const wall = (x, y) => y >= 0 && y < ROWS && x >= 0 && x < COLS && this.grid[y][x] === 1;
      const shapes = (inset, rad) => {
        g.beginPath();
        for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
          if (!wall(x, y)) continue;
          const x0 = OX + x * T, y0 = OY + y * T;
          const L = wall(x - 1, y) ? 0 : inset, R = wall(x + 1, y) ? 0 : inset;
          const U = wall(x, y - 1) ? 0 : inset, D = wall(x, y + 1) ? 0 : inset;
          const r = (a, b) => (a && b ? rad : 0);
          g.roundRect(x0 + L, y0 + U, T - L - R, T - U - D, [r(L, U), r(R, U), r(R, D), r(L, D)]);
          [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([dx, dy]) => {
            if (wall(x + dx, y) && wall(x, y + dy) && !wall(x + dx, y + dy)) {
              g.rect(dx < 0 ? x0 : x0 + T - inset, dy < 0 ? y0 : y0 + T - inset, inset, inset);
            }
          });
        }
      };
      g.save();
      g.shadowColor = accent; g.shadowBlur = 26;
      const lg = g.createLinearGradient(0, OY, W, OY + ROWS * T);
      lg.addColorStop(0, accent); lg.addColorStop(0.45, '#FFF3CF'); lg.addColorStop(0.55, accent); lg.addColorStop(1, accent2);
      g.fillStyle = lg; shapes(6, 14); g.fill();
      g.restore();
      const ig = g.createLinearGradient(0, OY, 0, OY + ROWS * T);
      ig.addColorStop(0, '#2A3FA0'); ig.addColorStop(1, '#1A2A7E');
      g.fillStyle = ig; shapes(11, 10); g.fill();
      g.save(); shapes(11, 10); g.clip();
      g.strokeStyle = 'rgba(227,194,122,0.13)'; g.lineWidth = 1.5;
      for (let i = -H; i < W + H; i += 22) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.stroke();
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i - H, H); g.stroke();
      }
      const sh = g.createLinearGradient(0, OY, 0, OY + ROWS * T);
      sh.addColorStop(0, 'rgba(255,255,255,0.10)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sh; g.fillRect(0, 0, W, H);
      g.restore();
      const d = HOUSE.door;
      g.fillStyle = accent;
      g.beginPath(); g.roundRect(OX + d.x * T + 6, OY + d.y * T + T / 2 - 4, T - 12, 8, 4); g.fill();
      g.save();
      g.font = '700 21px "Halis GR", sans-serif';
      g.fillStyle = accent; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.letterSpacing = '7px';
      g.fillText('PIJALNIA', W / 2 + 3, OY + 11.5 * T + 1);
      g.restore();
      return c;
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
          this.popup(W / 2, py(12), 'START!', '#FFF3CF', 70, 0.8);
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
        (this.layers ? this.layers.dots : this.dotLayer).getContext('2d').clearRect(px(tx) - 29, py(ty) - 29, 58, 58);
        if (d === 3) {
          this.addScore(SCORES.praline); Sfx.praline();
          this.crumbs(px(tx), py(ty), 9, this.level.accent);
          this.burst(px(tx), py(ty), 6, '#FFF0C2');
        } else {
          this.addScore(SCORES.dot); Sfx.chomp();
          this.crumbs(px(tx), py(ty), 3, this.level.accent);
        }
      } else {
        this.powers = this.powers.filter((q) => q.x !== tx || q.y !== ty);
        this.addScore(SCORES.power); Sfx.power();
        this.startFright();
        this.burst(px(tx), py(ty), 26, this.level.accent);
        this.popup(px(tx), py(ty) - 30, '+' + SCORES.power, '#FFF3CF');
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
          const way = [[2, 3], [14, 3], [14, 21], [2, 21], [8, 14]];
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
        if (g.y < 10 - 0.01) { g.y += Math.min(sp, 10 - g.y); g.dir = DIRS.down; }
        else { g.y = 10; g.fright = false; g.state = 'leaving'; }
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
      if (Math.round(g.y) === TUNNEL_ROW && (g.x < 3 || g.x > 13)) sp = Math.min(sp, TUNE.tunnelSpeed);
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
            if (mult > 1) this.popup(px(g.x), py(g.y) - 78, '×' + mult, '#FFF3CF', 64, 0.9);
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
      for (let i = 0; i < 40; i++) this.burst(rand(100, 980), rand(400, 1600), 1, i % 2 ? this.level.accent : '#FFF3CF');
    }

    addScore(n) {
      const before = this.score;
      this.score += n;
      const next = TUNE.extraLives[this.livesGiven];
      if (next != null && before < next && this.score >= next) {
        this.livesGiven++; this.lives++; Sfx.extraLife();
        this.popup(W / 2, OY + 300, 'DODATKOWE ŻYCIE!', '#FFF3CF', 56);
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
      const cols = ['#5A3320', '#8A5A35', accent];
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
      g.lineWidth = 7; g.strokeStyle = 'rgba(14,26,80,0.9)';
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
        g.save(); g.translate(W / 2, py(12.75));
        const sc = 1.5 - Math.min(k * 3, 1) * 0.5;
        g.scale(sc, sc);
        g.globalAlpha = k > 0.8 ? (1 - k) * 5 : 1;
        g.font = '700 120px "Halis GR", sans-serif';
        g.lineWidth = 14; g.strokeStyle = '#0E1A50'; g.fillStyle = '#FFF3CF';
        g.strokeText(String(n), 0, 0); g.fillText(String(n), 0, 0);
        g.restore();
      }
    }

    drawPowers(g) {
      const t = this.t, glow = glowSprite(this.level.accent, 44, 4), im = scaled('powerup', 80);
      for (const q of this.powers) {
        const cx = px(q.x), cy = py(q.y), k = 1 + Math.sin(t * 6 + q.x) * 0.08;
        g.globalAlpha = 0.45 + Math.sin(t * 6) * 0.2;
        g.drawImage(glow, cx - 44, cy - 44);
        g.globalAlpha = 1;
        g.save(); g.translate(cx, cy); g.scale(k, k); g.rotate(Math.sin(t * 3 + q.y) * 0.08);
        g.drawImage(im, -im.width / 2, -im.height / 2 - 4);
        g.restore();
      }
    }

    drawBonus(g) {
      if (!this.bonus) return;
      const b = this.bonus;
      if (b.t < 2 && Math.floor(b.t * 8) % 2 === 0) return;
      g.save(); g.translate(px(BONUS_POS.x), py(BONUS_POS.y) + Math.sin(this.t * 4) * 4);
      g.rotate(Math.sin(this.t * 2) * 0.1);
      g.globalAlpha = 0.6; g.drawImage(glowSprite('#FFE7A0', 50, 4), -50, -50); g.globalAlpha = 1;
      const im = scaled(b.img, 66);
      g.drawImage(im, -im.width / 2, -im.height / 2);
      g.restore();
    }

    drawEyes(g, r, dir, mood) {
      const lx = dir.x, ly = dir.y;
      const ex = r * 0.3, ey = r * 0.02;
      for (let s = -1; s <= 1; s += 2) {
        const x = s * ex + lx * r * 0.08, y = ey + ly * r * 0.06;
        if (mood === 'scared') {
          g.fillStyle = '#4A2516';
          g.beginPath(); g.arc(x, y, r * 0.09, 0, TAU); g.fill();
          continue;
        }
        g.save(); g.translate(x, y); g.rotate(s * 0.22);
        g.fillStyle = '#FFFCF4';
        g.beginPath(); g.ellipse(0, 0, r * 0.2, r * 0.25, 0, 0, TAU); g.fill();
        g.restore();
        g.fillStyle = '#0E1A50';
        g.beginPath(); g.arc(x + lx * r * 0.08, y + ly * r * 0.09, r * 0.11, 0, TAU); g.fill();
        g.fillStyle = '#FFFFFF';
        g.beginPath(); g.arc(x + lx * r * 0.08 - r * 0.04, y + ly * r * 0.09 - r * 0.05, r * 0.035, 0, TAU); g.fill();
        g.strokeStyle = '#1A0B05'; g.lineWidth = r * 0.085; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x - s * r * 0.17, y - r * 0.19); g.lineTo(x + s * r * 0.2, y - r * 0.37); g.stroke();
      }
      if (mood === 'scared') {
        g.strokeStyle = '#4A2516'; g.lineWidth = r * 0.07; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath();
        for (let i = 0; i <= 6; i++) { const xx = -r * 0.3 + i * r * 0.1, yy = r * 0.28 + (i % 2 ? -r * 0.05 : r * 0.03); i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); }
        g.stroke();
      }
    }

    // Roztapiająca się trufla: góra = zdjęcie całej trufli, dół spływa czekoladą
    drawGhost(g, gh) {
      const r = 30;
      let cx = px(gh.x), cy = py(gh.y);
      if (gh.state === 'house') cy += Math.sin(gh.bob * 5) * 5;
      g.save();
      g.translate(cx, cy - 9);
      if (gh.state === 'eaten' || gh.state === 'entering') {
        this.drawEyes(g, r, gh.dir, 'angry');
        g.restore(); return;
      }
      const t = this.t * 7 + gh.idx * 1.7;
      let variant = '', choc = gh.def.choc;
      if (gh.fright) {
        const flashing = this.frightT < 2 && Math.floor(this.frightT * 5) % 2 === 0;
        variant = flashing ? 'flash' : 'fright';
        choc = flashing ? FLASH_CHOC : FRIGHT_CHOC;
      } else {
        g.globalAlpha = 0.5;
        const gl = glowSprite(gh.def.color, r * 1.55, r * 0.5);
        g.drawImage(gl, -gl.width / 2, 4 - gl.height / 2);
        g.globalAlpha = 1;
      }
      g.fillStyle = 'rgba(5,10,40,0.45)';
      g.beginPath(); g.ellipse(0, r * 1.55, r * 0.9, r * 0.18, 0, 0, TAU); g.fill();
      const bottom = r * 1.42;
      g.beginPath();
      g.moveTo(-r, 0);
      g.lineTo(-r, bottom * 0.78);
      for (let i = 0; i < 4; i++) {
        const x0 = -r + (i / 4) * 2 * r, x1 = -r + ((i + 1) / 4) * 2 * r;
        const drop = bottom + Math.sin(t + i * 1.9) * 4 + (i % 2 ? 3 : -2);
        g.quadraticCurveTo((x0 + x1) / 2, drop + 8, x1, bottom * 0.8 + Math.cos(t + i) * 2);
      }
      g.lineTo(r, 0); g.closePath();
      g.fillStyle = skirtGrad(r, choc); g.fill();
      g.strokeStyle = 'rgba(255,240,220,0.18)'; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-r * 0.72, r * 0.6); g.quadraticCurveTo(-r * 0.78, r * 0.95, -r * 0.6, r * 1.2); g.stroke();
      if (!gh.fright) {
        const dp = (this.t * 0.9 + gh.idx * 0.37) % 1;
        g.fillStyle = choc[0]; g.globalAlpha = 1 - dp;
        g.beginPath(); g.ellipse((gh.idx % 2 ? 0.35 : -0.3) * r, bottom + 2 + dp * 14, 3.2, 4 + dp * 2, 0, 0, TAU); g.fill();
        g.globalAlpha = 1;
      }
      const sq = 1 + Math.sin(t * 1.4) * 0.025;
      g.save(); g.translate(0, -r * 0.1); g.scale(1 / sq, sq);
      g.drawImage(scaled(gh.def.img, r * 2, variant), -r * 0.96, -r * 0.96, r * 1.92, r * 1.92);
      g.restore();
      g.translate(0, -r * 0.06);
      this.drawEyes(g, r, gh.dir, gh.fright ? 'scared' : 'angry');
      g.restore();
    }

    drawPlayer(g) {
      const p = this.player, hero = this.hero;
      if (!hero) return;
      const cx = px(p.x), cy = py(p.y);
      const pw = this.frightT > 0;
      const r = pw ? 35.5 : 33;
      g.save(); g.translate(cx, cy);

      if (this.state === 'dying') { this.drawHeroDeath(g, hero, r, Math.min(p.dead / 1.4, 1)); g.restore(); return; }

      g.fillStyle = 'rgba(5,10,40,0.5)';
      g.beginPath(); g.ellipse(0, r * 1.05, r * 0.98, r * 0.24, 0, 0, TAU); g.fill();

      if (pw) {
        const gl = glowSprite(hero.glow, r * 1.9, r);
        g.globalAlpha = 0.55 + Math.sin(this.t * 10) * 0.15;
        g.drawImage(gl, -gl.width / 2, -gl.height / 2);
        g.globalAlpha = 1;
        g.save(); g.rotate(this.t * 2.4);
        g.fillStyle = '#FFF0C8';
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
        g.save(); g.translate(cx + q.x * r * 1.8, cy + q.y * r * 1.8); g.rotate(Math.atan2(q.y, q.x));
        g.globalAlpha = 0.55 + 0.45 * Math.sin(this.t * 14);
        g.drawImage(ch, -24, -24);
        g.restore();
      }
    }

    // Klin "ust" w kierunku ruchu, z lekko ząbkowanymi brzegami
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

    drawHeroBody(g, hero, r, dir, mouth, moving) {
      const ang = Math.atan2(dir.y, dir.x);
      const open = 0.06 + mouth * 0.7;
      if (hero.type === 'box') {
        // BOMBONIERKA: wieczko = pieczęć 170 lat, w otwartym klinie widać praliny w papilotkach
        g.save(); g.rotate(this.t * 0.25);
        const pap = papilotkaSprite(r * 0.98);
        g.globalAlpha = 0.9; g.drawImage(pap, -pap.width / 2, -pap.height / 2); g.globalAlpha = 1;
        g.restore();
        // ścianka pudełka
        g.fillStyle = '#0E1A50';
        g.beginPath(); g.arc(0, 0, r * 1.02, 0, TAU); g.fill();
        // wnętrze
        g.save();
        g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r * 0.96, ang - open, ang + open); g.closePath(); g.clip();
        const ins = scaled('box_inside', r * 2);
        g.save(); g.rotate(ang + Math.PI / 2); g.drawImage(ins, -r, -r, r * 2, r * 2); g.restore();
        g.fillStyle = biteShade(r); g.fillRect(-r, -r, r * 2, r * 2);
        g.restore();
        // wieczko (pieczęć) – logo zawsze prosto, czytelne
        g.save();
        this.wedgePath(g, r * 1.02, ang, open, 0); g.clip();
        const lid = scaled('seal_170', r * 2.12);
        g.drawImage(lid, -r * 1.06, -r * 1.06, r * 2.12, r * 2.12);
        g.restore();
        // grubość wieczka – złota krawędź na cięciu
        if (open > 0.12) {
          g.strokeStyle = '#F6DC97'; g.lineWidth = 2.5; g.lineCap = 'round';
          g.beginPath();
          g.moveTo(0, 0); g.lineTo(Math.cos(ang + open) * r, Math.sin(ang + open) * r);
          g.moveTo(0, 0); g.lineTo(Math.cos(ang - open) * r, Math.sin(ang - open) * r);
          g.stroke();
        }
        return;
      }
      if (hero.type === 'cup') {
        // FILIŻANKA z Pijalni, widziana z góry: spodek, porcelana, ucho z tyłu, czekolada z wirem
        const back = ang + Math.PI;
        // spodek
        g.fillStyle = '#F6F1E8';
        g.beginPath(); g.arc(0, 0, r * 1.2, 0, TAU); g.fill();
        g.strokeStyle = '#E3C27A'; g.lineWidth = 2.5;
        g.beginPath(); g.arc(0, 0, r * 1.12, 0, TAU); g.stroke();
        g.strokeStyle = '#16256C'; g.lineWidth = 3;
        g.beginPath(); g.arc(0, 0, r * 1.04, 0, TAU); g.stroke();
        // ucho
        g.save(); g.rotate(back);
        g.fillStyle = '#FFFFFF'; g.strokeStyle = '#C9A24E'; g.lineWidth = 2;
        g.beginPath(); g.roundRect(r * 0.72, -r * 0.2, r * 0.58, r * 0.4, r * 0.2); g.fill(); g.stroke();
        g.fillStyle = '#F6F1E8';
        g.beginPath(); g.roundRect(r * 0.86, -r * 0.08, r * 0.3, r * 0.16, r * 0.08); g.fill();
        g.restore();
        // filiżanka
        g.fillStyle = '#FFFFFF';
        g.beginPath(); g.arc(0, 0, r * 0.9, 0, TAU); g.fill();
        g.strokeStyle = '#E3C27A'; g.lineWidth = 3;
        g.beginPath(); g.arc(0, 0, r * 0.88, 0, TAU); g.stroke();
        // czekolada
        const cg = biteShade(r); // ciemna środkowa poświata
        g.fillStyle = '#4A2414';
        g.beginPath(); g.arc(0, 0, r * 0.74, 0, TAU); g.fill();
        g.save();
        g.beginPath(); g.arc(0, 0, r * 0.74, 0, TAU); g.clip();
        g.fillStyle = '#6B3A1E';
        g.beginPath(); g.arc(-r * 0.1, -r * 0.12, r * 0.6, 0, TAU); g.fill();
        // wir kremowy – obraca się podczas jazdy
        g.rotate(this.t * (moving ? 3 : 0.6));
        g.strokeStyle = 'rgba(243,226,196,0.85)'; g.lineWidth = 3; g.lineCap = 'round';
        g.beginPath();
        for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 3.2, rr = r * 0.06 + i / 40 * r * 0.5; i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        g.stroke();
        g.restore();
        // "siorbnięcie" – fala czekolady od strony ruchu
        g.save(); g.rotate(ang);
        g.globalAlpha = 0.35 + mouth * 0.55;
        g.strokeStyle = '#F3E2C4'; g.lineWidth = 3 + mouth * 3; g.lineCap = 'round';
        g.beginPath(); g.arc(0, 0, r * (0.5 + mouth * 0.18), -0.7, 0.7); g.stroke();
        g.globalAlpha = 1;
        g.restore();
        // połysk porcelany
        g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; g.lineCap = 'round';
        g.beginPath(); g.arc(0, 0, r * 0.81, -2.6, -1.9); g.stroke();
        // para
        g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 3;
        for (let i = 0; i < 2; i++) {
          const ph = (this.t * 0.8 + i * 0.5) % 1, sx = (i ? 8 : -8);
          g.globalAlpha = 0.5 * (1 - ph);
          g.beginPath(); g.moveTo(sx, -r * 0.3 - ph * 26); g.bezierCurveTo(sx + 8, -r * 0.5 - ph * 26, sx - 8, -r * 0.7 - ph * 26, sx, -r * 0.9 - ph * 26); g.stroke();
        }
        g.globalAlpha = 1;
        return;
      }
      // TRUFLA w złotej papilotce, w ugryzieniu prawdziwe nadzienie
      const pap = papilotkaSprite(r);
      g.save(); g.rotate(this.t * 0.5); g.drawImage(pap, -pap.width / 2, -pap.height / 2); g.restore();
      g.save();
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r * 0.99, ang - open, ang + open); g.closePath(); g.clip();
      g.save(); g.rotate(ang); g.drawImage(scaled(hero.fill, r * 2), -r, -r, r * 2, r * 2); g.restore();
      g.fillStyle = biteShade(r); g.fillRect(-r, -r, r * 2, r * 2);
      g.restore();
      g.save();
      this.wedgePath(g, r, ang, open, Math.min(1, mouth * 3)); g.clip();
      g.drawImage(scaled(hero.img, r * 2), -r, -r, r * 2, r * 2);
      g.restore();
    }

    drawHeroDeath(g, hero, r, k) {
      if (hero.type === 'box') {
        // wieczko odskakuje i kręci się, praliny się rozsypują
        g.fillStyle = '#0E1A50'; g.globalAlpha = 1 - k;
        g.beginPath(); g.arc(0, 0, r * (1 - k * 0.5), 0, TAU); g.fill();
        g.globalAlpha = 1 - k * 0.8;
        g.save(); g.translate(0, -k * 40); g.rotate(k * 9); g.scale(1, Math.cos(k * 8));
        g.drawImage(scaled('seal_170', r * 2.12), -r * 1.06, -r * 1.06, r * 2.12, r * 2.12);
        g.restore(); g.globalAlpha = 1;
        if (k < 0.05 && !this._deathFx) { this._deathFx = true; this.burst(px(this.player.x), py(this.player.y), 24, '#E3C27A'); this.crumbs(px(this.player.x), py(this.player.y), 14, '#6B3A1E'); }
        if (k > 0.9) this._deathFx = false;
        return;
      }
      // filiżanka i trufla: rozlewa się / roztapia w kałużę czekolady
      g.fillStyle = '#3B1E10'; g.globalAlpha = 0.9;
      g.beginPath(); g.ellipse(0, r * 0.75, r * (0.8 + k), r * (0.22 + k * 0.12), 0, 0, TAU); g.fill();
      g.globalAlpha = 1 - k * 0.5;
      g.translate(0, r * 0.75 * k);
      g.scale(1 + k * 0.6, Math.max(0.06, 1 - k));
      this.drawHeroBody(g, hero, r, DIRS.right, 0.2, false);
      g.globalAlpha = 1;
    }

    // ikonka bohatera (życia w HUD)
    drawHeroIcon(g, size) {
      const r = size * 0.36;
      g.save(); g.translate(size / 2, size / 2);
      this.drawHeroBody(g, this.hero, r, DIRS.right, 0.45, false);
      g.restore();
    }
  }

  const FRIGHT_CHOC = ['#EFE2CC', '#C9B497'];
  const FLASH_CHOC = ['#FFF8EC', '#E8D8C0'];

  Game.loadImages = loadImages;
  Game.scaled = scaled;
  Game.IMG = IMG;
  Game.TUNE = TUNE;
  Game.consts = { T, COLS, ROWS, OX, OY, W, H, STEP };
  window.Game = Game;
})();
