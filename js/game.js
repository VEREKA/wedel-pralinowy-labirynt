// Silnik gry: labirynt, ruch z buforem wejścia, AI trufli, punkty, efekty, rendering na canvasie.
(function () {
  const T = 56, COLS = 19, ROWS = 25, OX = 8, OY = 292;
  const W = 1080, H = 1920;
  const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
  const DIR_ORDER = [DIRS.up, DIRS.left, DIRS.down, DIRS.right];
  const HOUSE = { door: { x: 9, y: 9 }, exit: { x: 9, y: 8 }, slots: [{ x: 9, y: 8 }, { x: 8, y: 10 }, { x: 9, y: 10 }, { x: 10, y: 10 }] };
  const PLAYER_START = { x: 9, y: 16 };
  const BONUS_POS = { x: 9, y: 12 };
  const TUNNEL_ROW = 10;
  const MODE_SCHEDULE = [7, 20, 7, 20, 5, 20, 5, Infinity];

  const px = (gx) => OX + (gx + 0.5) * T;
  const py = (gy) => OY + (gy + 0.5) * T;
  const same = (a, b) => a && b && a.x === b.x && a.y === b.y;
  const opposite = (a, b) => a && b && a.x === -b.x && a.y === -b.y;
  const rand = (a, b) => a + Math.random() * (b - a);

  const IMG = {};
  const CACHE = {};

  function loadImages(names, done) {
    let left = names.length;
    names.forEach((n) => {
      const im = new Image();
      im.onload = im.onerror = () => { if (--left === 0) done(); };
      im.src = 'assets/img/' + n + '.png';
      IMG[n] = im;
    });
  }

  // Wyrenderuj obraz do zadanej wielkości (ostrzej i szybciej niż skalowanie co klatkę)
  function scaled(name, size, variant) {
    const key = name + '@' + size + (variant || '');
    if (CACHE[key]) return CACHE[key];
    const im = IMG[name];
    const c = document.createElement('canvas');
    const iw = im.naturalWidth || 1, ih = im.naturalHeight || 1;
    const s = size / Math.max(iw, ih);
    c.width = Math.ceil(iw * s); c.height = Math.ceil(ih * s);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, 0, 0, c.width, c.height);
    if (variant === 'fright' || variant === 'flash') {
      // "zastygła" trufla: kremowy szron nałożony tylko na kształt praliny
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = variant === 'fright' ? 'rgba(214,226,255,0.72)' : 'rgba(255,250,240,0.9)';
      g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-over';
    }
    CACHE[key] = c;
    return c;
  }

  // Pralina-punkt z kremową poświatą, żeby była czytelna na granacie
  function dotSprite(kind) {
    const key = 'dotfx_' + kind;
    if (CACHE[key]) return CACHE[key];
    const c = document.createElement('canvas'); c.width = c.height = 50;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(25, 25, 4, 25, 25, 25);
    rg.addColorStop(0, 'rgba(255,240,205,0.55)'); rg.addColorStop(0.55, 'rgba(255,230,180,0.18)'); rg.addColorStop(1, 'rgba(255,230,180,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 50, 50);
    const im = scaled('dot_' + kind, 34);
    g.drawImage(im, 25 - im.width / 2, 25 - im.height / 2);
    CACHE[key] = c;
    return c;
  }

  // ---------------------------------------------------------------------------
  class Game {
    constructor(canvas, hooks) {
      this.cv = canvas;
      this.ctx = canvas.getContext('2d');
      this.hooks = hooks || {};
      this.state = 'idle';
      this.particles = [];
      this.popups = [];
      this.t = 0;
      this.levelIdx = 0;
      this.heroIdx = 0;
      this.score = 0;
      this.lives = 3;
      this.inputDir = null;
      this.inputAt = 0;
      this.inputHeld = false;
    }

    // --- inicjalizacja ------------------------------------------------------
    newGame(heroIdx) {
      this.heroIdx = heroIdx;
      this.hero = HEROES[heroIdx];
      this.score = 0;
      this.lives = 3;
      this.extraGiven = false;
      this.levelIdx = 0;
      this.loadLevel(0);
    }

    loadLevel(i) {
      this.levelIdx = i;
      this.level = LEVELS[i];
      const rows = MAZES[i];
      this.grid = []; this.dots = []; this.dotKind = [];
      this.dotsLeft = 0; this.dotsEaten = 0;
      for (let y = 0; y < ROWS; y++) {
        this.grid.push([]); this.dots.push([]); this.dotKind.push([]);
        for (let x = 0; x < COLS; x++) {
          const ch = rows[y][x];
          const cell = ch === '#' ? 1 : ch === '-' ? 2 : ch === 'G' ? 3 : 0;
          this.grid[y].push(cell);
          const d = ch === '.' ? 1 : ch === 'o' ? 2 : 0;
          this.dots[y].push(d);
          // każda pozycja dostaje "swoją" pralinę z grupy miasta (stałe, ale wymieszane)
          const k = this.level.dots[(x * 7 + y * 13 + ((x * y) % 5)) % this.level.dots.length];
          this.dotKind[y].push(k);
          if (d) this.dotsLeft++;
        }
      }
      this.bonusSpawns = [60, 150];
      this.bonus = null;
      this.buildBackground();
      this.resetActors();
    }

    resetActors() {
      this.player = {
        x: PLAYER_START.x, y: PLAYER_START.y, dir: DIRS.left, face: DIRS.left, moving: false,
        mouth: 0, mouthDist: 0, squash: 0, dead: 0
      };
      this.inputDir = null;
      this.ghosts = ENEMIES.map((e, i) => {
        const s = HOUSE.slots[i];
        return {
          def: e, idx: i, x: s.x, y: s.y, dir: i === 0 ? DIRS.left : DIRS.up,
          state: i === 0 ? 'active' : 'house', fright: false, eatenFlash: 0,
          releaseAt: this.level.release[i], bob: Math.random() * 6, patrolIdx: i, patrolT: 0
        };
      });
      this.modeIdx = 0; this.modeT = 0; this.scatter = true;
      this.frightT = 0; this.combo = 0;
      this.levelT = 0;
      this.freezeT = 0;
    }

    // --- tło + ściany wyrenderowane raz na poziom ---------------------------
    buildBackground() {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      // granatowe tło z delikatnym wzorem jak na bombonierce
      const grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, '#1A2B78'); grd.addColorStop(0.5, '#16256C'); grd.addColorStop(1, '#0E1A50');
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      g.save();
      g.strokeStyle = 'rgba(227,194,122,0.05)'; g.lineWidth = 2;
      for (let i = -H; i < W + H; i += 90) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.stroke();
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i - H, H); g.stroke();
      }
      g.restore();
      // nazwa miasta jako znak wodny w tle labiryntu
      g.save();
      g.font = '210px "October Storm", cursive';
      g.fillStyle = 'rgba(255,255,255,0.045)';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.translate(W / 2, OY + ROWS * T / 2); g.rotate(-0.25);
      g.fillText(this.level.city, 0, 0);
      g.restore();

      this.wallCanvas = this.renderWalls(this.level.accent, this.level.accent2);
      this.wallFlash = this.renderWalls('#FFFFFF', '#CCCCCC');
      g.drawImage(this.wallCanvas, 0, 0);
      this.bg = c;
    }

    renderWalls(accent, accent2) {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      const wall = (x, y) => y >= 0 && y < ROWS && x >= 0 && x < COLS && this.grid[y][x] === 1;
      const shapes = (inset, rad) => {
        g.beginPath();
        for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
          if (!wall(x, y)) continue;
          const x0 = OX + x * T, y0 = OY + y * T;
          const l = wall(x - 1, y) ? 0 : inset, r = wall(x + 1, y) ? 0 : inset;
          const t = wall(x, y - 1) ? 0 : inset, b = wall(x, y + 1) ? 0 : inset;
          g.roundRect(x0 + l, y0 + t, T - l - r, T - t - b, rad);
        }
      };
      // fill wall cells as union: draw each cell rect (clipped to tile) - złote "rurki" jak na mapie Pijalni
      g.save();
      g.shadowColor = accent; g.shadowBlur = 22;
      g.fillStyle = accent;
      shapes(13, 4); g.fill();
      g.restore();
      // druga warstwa – złoty gradient
      const lg = g.createLinearGradient(0, OY, W, OY + ROWS * T);
      lg.addColorStop(0, accent); lg.addColorStop(0.5, '#FFF3CF'); lg.addColorStop(1, accent);
      g.fillStyle = lg; shapes(13, 4); g.fill();
      // środek ciemny – czekoladowo-granatowy
      g.fillStyle = '#121C55';
      shapes(19, 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.05)';
      shapes(21, 2); g.fill();
      // drzwi domku trufli
      g.fillStyle = accent2;
      const d = HOUSE.door;
      g.fillRect(OX + d.x * T + 4, OY + d.y * T + T / 2 - 4, T - 8, 8);
      g.fillStyle = accent;
      g.fillRect(OX + d.x * T + 4, OY + d.y * T + T / 2 - 1.5, T - 8, 3);
      // napis PIJALNIA na murku pod domkiem
      g.save();
      g.font = '700 22px "Halis GR", sans-serif';
      g.fillStyle = accent; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.letterSpacing = '6px';
      g.fillText('PIJALNIA', W / 2, OY + 11.5 * T);
      g.restore();
      return c;
    }

    // --- sterowanie --------------------------------------------------------
    setDir(name, held) {
      const d = DIRS[name]; if (!d) return;
      this.inputDir = d; this.inputAt = this.t; this.inputHeld = !!held;
    }
    releaseDir() { this.inputHeld = false; }

    walkable(x, y, ghost, allowDoor) {
      if (y === TUNNEL_ROW && (x < 0 || x >= COLS)) return true;
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return false;
      const c = this.grid[y][x];
      if (c === 1) return false;
      if (c === 2 || c === 3) return !!allowDoor;
      return true;
    }

    // Ruch po siatce. chooseDir wywoływane w środku każdego pola.
    advance(e, dist, chooseDir, allowDoor) {
      let guard = 0;
      while (dist > 1e-6 && guard++ < 12) {
        const cx = Math.round(e.x), cy = Math.round(e.y);
        if (Math.abs(e.x - cx) < 1e-4 && Math.abs(e.y - cy) < 1e-4) {
          e.x = cx; e.y = cy;
          if (e.x < 0) e.x += COLS; else if (e.x >= COLS) e.x -= COLS;
          const nd = chooseDir(e);
          if (nd) e.dir = nd;
          if (!e.dir || !this.walkable(Math.round(e.x) + e.dir.x, Math.round(e.y) + e.dir.y, true, allowDoor)) { e.moving = false; return 0; }
        }
        e.moving = true;
        let d;
        if (e.dir.x) {
          const nx = e.dir.x > 0 ? Math.floor(e.x + 1e-6) + 1 : Math.ceil(e.x - 1e-6) - 1;
          d = Math.abs(nx - e.x);
          const step = Math.min(dist, d); e.x += e.dir.x * step; dist -= step;
          if (step >= d - 1e-6) e.x = nx;
        } else {
          const ny = e.dir.y > 0 ? Math.floor(e.y + 1e-6) + 1 : Math.ceil(e.y - 1e-6) - 1;
          d = Math.abs(ny - e.y);
          const step = Math.min(dist, d); e.y += e.dir.y * step; dist -= step;
          if (step >= d - 1e-6) e.y = ny;
        }
      }
      return dist;
    }

    // --- aktualizacja -------------------------------------------------------
    update(dt) {
      dt = Math.min(dt, 1 / 20);
      this.t += dt;
      this.updateFx(dt);
      if (this.state === 'play') this.updatePlay(dt);
      else if (this.state === 'dying') {
        this.player.dead += dt;
        if (this.player.dead > 1.8) {
          this.lives--;
          this.hooks.onLives && this.hooks.onLives(this.lives);
          if (this.lives <= 0) { this.state = 'over'; this.hooks.onGameOver && this.hooks.onGameOver(false); }
          else { this.resetActors(); this.state = 'ready'; this.readyT = 1.8; }
        }
      } else if (this.state === 'ready') {
        this.readyT -= dt;
        this.ghosts.forEach((g) => { if (g.state === 'house') g.bob += dt; });
        if (this.readyT <= 0) this.state = 'play';
      } else if (this.state === 'clear') {
        this.clearT -= dt;
        if (this.clearT <= 0) {
          if (this.levelIdx + 1 >= LEVELS.length) { this.state = 'over'; this.hooks.onGameOver && this.hooks.onGameOver(true); }
          else { this.state = 'idle'; this.hooks.onLevelDone && this.hooks.onLevelDone(this.levelIdx + 1); }
        }
      }
    }

    updatePlay(dt) {
      if (this.freezeT > 0) { this.freezeT -= dt; return; }
      this.levelT += dt;
      const L = this.level, p = this.player;

      // bufor wejścia: zapamiętany kierunek wygasa po 0,7 s (chyba że przycisk trzymany)
      if (this.inputDir && !this.inputHeld && this.t - this.inputAt > 0.7 && !same(this.inputDir, p.dir)) this.inputDir = null;
      const want = this.inputDir;
      // natychmiastowe zawrócenie
      if (want && opposite(want, p.dir)) { p.dir = want; p.face = want; }
      // "ścinanie zakrętów": gracz minął środek pola o ułamek – cofamy go i skręcamy
      if (want && !same(want, p.dir) && !opposite(want, p.dir)) {
        const cx = Math.round(p.x), cy = Math.round(p.y);
        const off = Math.abs(p.x - cx) + Math.abs(p.y - cy);
        const past = (p.x - cx) * p.dir.x + (p.y - cy) * p.dir.y; // >0 gdy już za środkiem
        if (off > 0 && off < 0.28 && past > 0 && this.walkable(cx + want.x, cy + want.y)) {
          p.x = cx; p.y = cy; p.dir = want; p.face = want;
          this.inputDir = this.inputHeld ? want : null;
        }
      }

      const fr = this.frightT > 0;
      const pSpeed = (L.playerSpeed + (fr ? 0.4 : 0)) * dt;
      const moved0 = { x: p.x, y: p.y };
      this.advance(p, pSpeed, (e) => {
        if (this.inputDir && this.walkable(Math.round(e.x) + this.inputDir.x, Math.round(e.y) + this.inputDir.y)) {
          const d = this.inputDir; e.face = d;
          if (!this.inputHeld) this.inputDir = null;
          return d;
        }
        return null;
      });
      if (p.moving) p.face = p.dir;
      const md = Math.abs(p.x - moved0.x) + Math.abs(p.y - moved0.y);
      p.mouthDist += md > 3 ? 0 : md;
      p.mouth = p.moving ? Math.abs(Math.sin(p.mouthDist * Math.PI * 1.15)) : 0.35;

      // zjadanie pralin
      const tx = Math.round(p.x), ty = Math.round(p.y);
      if (ty >= 0 && ty < ROWS && tx >= 0 && tx < COLS && Math.abs(p.x - tx) < 0.3 && Math.abs(p.y - ty) < 0.3) {
        const d = this.dots[ty][tx];
        if (d) {
          this.dots[ty][tx] = 0; this.dotsLeft--; this.dotsEaten++;
          if (d === 1) {
            this.addScore(SCORES.dot); Sfx.chomp();
            this.crumbs(px(tx), py(ty), 5, ['#5A3320', '#8A5A35', this.level.accent]);
          } else {
            this.addScore(SCORES.power); Sfx.power();
            this.startFright();
            this.burst(px(tx), py(ty), 26, this.level.accent);
            this.popup(px(tx), py(ty) - 30, '+' + SCORES.power, '#FFF3CF');
          }
          if (this.bonusSpawns.length && this.dotsEaten >= this.bonusSpawns[0]) {
            this.bonusSpawns.shift();
            this.bonus = { t: 9.5, img: L.bonus.img, pts: L.bonus.pts };
          }
          if (this.dotsLeft <= 0) { this.levelClear(); return; }
        }
      }
      // bonus
      if (this.bonus) {
        this.bonus.t -= dt;
        if (this.bonus.t <= 0) this.bonus = null;
        else if (Math.abs(p.x - BONUS_POS.x) < 0.6 && Math.abs(p.y - BONUS_POS.y) < 0.6) {
          this.addScore(this.bonus.pts); Sfx.bonus();
          this.burst(px(BONUS_POS.x), py(BONUS_POS.y), 30, '#FFE7A0');
          this.popup(px(BONUS_POS.x), py(BONUS_POS.y) - 40, '+' + this.bonus.pts, '#FFE7A0', 54);
          this.bonus = null;
        }
      }

      // tryb rozproszenie / pościg
      if (this.frightT > 0) {
        this.frightT -= dt;
        if (Math.floor(this.frightT * 3) !== Math.floor((this.frightT + dt) * 3)) Sfx.frightTick();
        if (this.frightT <= 0) { this.ghosts.forEach((g) => (g.fright = false)); }
      } else {
        this.modeT += dt;
        if (this.modeT >= MODE_SCHEDULE[this.modeIdx]) {
          this.modeT = 0; this.modeIdx = Math.min(this.modeIdx + 1, MODE_SCHEDULE.length - 1);
          this.scatter = this.modeIdx % 2 === 0;
          this.ghosts.forEach((g) => { if (g.state === 'active') g.dir = { x: -g.dir.x, y: -g.dir.y }; });
        }
      }

      this.ghosts.forEach((g) => this.updateGhost(g, dt));
      this.checkCollisions();
    }

    startFright() {
      this.frightT = this.level.fright;
      this.combo = 0;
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
        case 'shy': {
          const d = Math.hypot(g.x - p.x, g.y - p.y);
          return d > 6 ? { x: ptx, y: pty } : { x: def.corner[0], y: def.corner[1] };
        }
        case 'patrol': {
          // patroluje kolejne "ulice" labiryntu, a co jakiś czas zagląda w okolice gracza
          const way = [[3, 4], [15, 4], [15, 20], [3, 20], [9, 14]];
          const w = way[g.patrolIdx % way.length];
          if (Math.hypot(g.x - w[0], g.y - w[1]) < 2.5 || g.patrolT > 7) { g.patrolIdx++; g.patrolT = 0; }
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
      opts.forEach((d) => {
        const dd = (cx + d.x - target.x) ** 2 + (cy + d.y - target.y) ** 2;
        if (dd < bd - 1e-9) { bd = dd; best = d; }
      });
      return best;
    }

    updateGhost(g, dt) {
      const L = this.level;
      g.bob += dt;
      if (g.eatenFlash > 0) g.eatenFlash -= dt;
      if (g.state === 'house') {
        if (this.levelT >= g.releaseAt) { g.state = 'leaving'; }
        return;
      }
      if (g.state === 'leaving' || g.state === 'entering') {
        const sp = (g.state === 'entering' ? 9 : 3.2) * dt;
        const tgt = g.state === 'leaving' ? HOUSE.exit : HOUSE.slots[Math.max(1, g.idx)] ;
        // najpierw do środka w poziomie, potem w pionie (przez drzwi)
        const midX = 9;
        if (g.state === 'leaving') {
          if (Math.abs(g.x - midX) > 0.01) { g.x += Math.sign(midX - g.x) * Math.min(sp, Math.abs(midX - g.x)); g.dir = g.x < midX ? DIRS.right : DIRS.left; }
          else { g.x = midX; g.y -= Math.min(sp, g.y - tgt.y); g.dir = DIRS.up; if (g.y <= tgt.y + 1e-3) { g.y = tgt.y; g.state = 'active'; g.dir = Math.random() < 0.5 ? DIRS.left : DIRS.right; } }
        } else {
          if (g.y < 10 - 0.01) { g.y += Math.min(sp, 10 - g.y); g.dir = DIRS.down; }
          else { g.y = 10; g.fright = false; g.state = 'leaving'; }
        }
        return;
      }
      if (g.state === 'eaten') {
        const left = this.advance(g, 13 * dt, (e) => this.ghostChoose(e, HOUSE.exit, false));
        if (Math.abs(g.x - HOUSE.exit.x) < 0.05 && Math.abs(g.y - HOUSE.exit.y) < 0.05) { g.x = 9; g.y = 8; g.state = 'entering'; }
        return;
      }
      // active
      g.patrolT += dt;
      let sp = L.ghostSpeed;
      if (g.fright) sp = 3.4;
      else if (g.idx === 0 && this.dotsLeft < 25) sp += 0.5; // Wiśniak przyspiesza pod koniec
      if (Math.round(g.y) === TUNNEL_ROW && (g.x < 4 || g.x > 14)) sp = Math.min(sp, 3.0);
      const random = g.fright || (g.def.ai === 'patrol' && Math.random() < 0.25);
      this.advance(g, sp * dt, (e) => this.ghostChoose(e, this.ghostTarget(e), random));
    }

    checkCollisions() {
      const p = this.player;
      for (const g of this.ghosts) {
        if (g.state !== 'active') continue;
        let dx = Math.abs(g.x - p.x); dx = Math.min(dx, COLS - dx);
        if (dx + Math.abs(g.y - p.y) < 0.62) {
          if (g.fright) {
            const pts = SCORES.ghosts[Math.min(this.combo, 3)]; this.combo++;
            this.addScore(pts); Sfx.eatGhost();
            g.state = 'eaten'; g.fright = false;
            this.burst(px(g.x), py(g.y), 22, g.def.color);
            this.popup(px(g.x), py(g.y) - 20, '+' + pts, g.def.color, 50);
            this.freezeT = 0.45;
          } else {
            this.state = 'dying'; this.player.dead = 0.001; Sfx.death();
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
      if (!this.extraGiven && before < SCORES.extraLifeAt && this.score >= SCORES.extraLifeAt) {
        this.extraGiven = true; this.lives++; Sfx.extraLife();
        this.popup(W / 2, OY + 300, 'DODATKOWE ŻYCIE!', '#FFF3CF', 56);
        this.hooks.onLives && this.hooks.onLives(this.lives);
      }
      this.hooks.onScore && this.hooks.onScore(this.score);
    }

    // --- efekty ------------------------------------------------------------
    crumbs(x, y, n, colors) {
      for (let i = 0; i < n; i++) this.particles.push({ x, y, vx: rand(-140, 140), vy: rand(-200, 40), g: 600, life: rand(0.35, 0.6), t: 0, r: rand(2.5, 5), c: colors[i % colors.length], kind: 'crumb' });
    }
    burst(x, y, n, color) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = rand(120, 420);
        this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 120, life: rand(0.5, 1), t: 0, r: rand(2, 5), c: color, kind: 'spark' });
      }
    }
    popup(x, y, text, color, size) { this.popups.push({ x, y, text, color, size: size || 40, t: 0, life: 1.1 }); }
    updateFx(dt) {
      this.particles = this.particles.filter((q) => {
        q.t += dt; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.97;
        return q.t < q.life;
      });
      this.popups = this.popups.filter((q) => (q.t += dt) < q.life);
    }

    // --- rendering ---------------------------------------------------------
    render() {
      const g = this.ctx;
      g.clearRect(0, 0, W, H);
      if (!this.bg) return;
      g.drawImage(this.bg, 0, 0);
      if (this.state === 'clear' && Math.floor(this.clearT * 6) % 2 === 0) g.drawImage(this.wallFlash, 0, 0);

      g.save();
      g.beginPath(); g.rect(OX, OY - 10, COLS * T, ROWS * T + 20); g.clip();
      this.drawDots(g);
      this.drawBonus(g);
      if (this.state !== 'dying' || this.player.dead < 0.5) this.ghosts.forEach((gh) => this.drawGhost(g, gh));
      this.drawPlayer(g);
      g.restore();

      // cząsteczki + punkty
      this.particles.forEach((q) => {
        const a = 1 - q.t / q.life;
        g.globalAlpha = a;
        g.fillStyle = q.c;
        g.beginPath();
        if (q.kind === 'spark') {
          const r = q.r * (0.6 + a);
          g.moveTo(q.x, q.y - r * 2); g.lineTo(q.x + r * 0.6, q.y); g.lineTo(q.x, q.y + r * 2); g.lineTo(q.x - r * 0.6, q.y); g.closePath();
        } else g.arc(q.x, q.y, q.r, 0, Math.PI * 2);
        g.fill();
      });
      g.globalAlpha = 1;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      this.popups.forEach((q) => {
        const k = q.t / q.life;
        g.globalAlpha = k < 0.75 ? 1 : 1 - (k - 0.75) * 4;
        g.font = '700 ' + Math.round(q.size * (1 + Math.min(k * 4, 1) * 0.15)) + 'px "Halis GR", sans-serif';
        g.lineWidth = 7; g.strokeStyle = 'rgba(14,26,80,0.9)';
        g.strokeText(q.text, q.x, q.y - k * 60);
        g.fillStyle = q.color; g.fillText(q.text, q.x, q.y - k * 60);
      });
      g.globalAlpha = 1;

      if (this.state === 'ready') {
        g.font = '700 64px "Halis GR", sans-serif';
        g.fillStyle = '#FFF3CF'; g.strokeStyle = '#0E1A50'; g.lineWidth = 10;
        const pulse = 1 + Math.sin(this.t * 8) * 0.04;
        g.save(); g.translate(W / 2, py(12)); g.scale(pulse, pulse);
        g.strokeText('GOTOWI?', 0, 0); g.fillText('GOTOWI?', 0, 0); g.restore();
      }
    }

    drawDots(g) {
      const s = 30, t = this.t;
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const d = this.dots[y][x];
        if (!d) continue;
        const cx = px(x), cy = py(y);
        if (d === 1) {
          const im = dotSprite(this.dotKind[y][x]);
          g.drawImage(im, cx - im.width / 2, cy - im.height / 2);
        } else {
          const k = 1 + Math.sin(t * 6 + x) * 0.08;
          g.save();
          g.translate(cx, cy);
          g.globalAlpha = 0.45 + Math.sin(t * 6) * 0.2;
          const rg = g.createRadialGradient(0, 0, 4, 0, 0, 44);
          rg.addColorStop(0, this.level.accent); rg.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = rg; g.beginPath(); g.arc(0, 0, 44, 0, Math.PI * 2); g.fill();
          g.globalAlpha = 1;
          g.scale(k, k); g.rotate(Math.sin(t * 3 + y) * 0.08);
          const im = scaled('powerup', 66);
          g.drawImage(im, -im.width / 2, -im.height / 2 - 4);
          g.restore();
        }
      }
    }

    drawBonus(g) {
      if (!this.bonus) return;
      const b = this.bonus, cx = px(BONUS_POS.x), cy = py(BONUS_POS.y);
      if (b.t < 2 && Math.floor(b.t * 8) % 2 === 0) return;
      g.save(); g.translate(cx, cy + Math.sin(this.t * 4) * 4);
      g.rotate(Math.sin(this.t * 2) * 0.1);
      g.globalAlpha = 0.6;
      const rg = g.createRadialGradient(0, 0, 4, 0, 0, 50);
      rg.addColorStop(0, '#FFE7A0'); rg.addColorStop(1, 'rgba(255,231,160,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, 50, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
      const im = scaled(b.img, 66);
      g.drawImage(im, -im.width / 2, -im.height / 2);
      g.restore();
    }

    drawEyes(g, r, dir, mood, look) {
      // mood: 'hero' | 'angry' | 'scared'
      const lx = (look || dir).x, ly = (look || dir).y;
      const ex = r * 0.3, ey = -r * 0.18, er = r * 0.24;
      [-1, 1].forEach((s) => {
        const x = s * ex + lx * r * 0.1, y = ey + ly * r * 0.08;
        g.fillStyle = mood === 'scared' ? '#FFFFFF' : '#FFFDF6';
        g.beginPath(); g.ellipse(x, y, er * 0.85, er, 0, 0, Math.PI * 2); g.fill();
        g.lineWidth = 2; g.strokeStyle = 'rgba(40,20,10,0.6)'; g.stroke();
        const pr = mood === 'scared' ? er * 0.3 : er * 0.5;
        g.fillStyle = mood === 'scared' ? '#2B3A8C' : '#16256C';
        g.beginPath(); g.arc(x + lx * er * 0.4, y + ly * er * 0.4, pr, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#FFF';
        g.beginPath(); g.arc(x + lx * er * 0.4 - pr * 0.35, y + ly * er * 0.4 - pr * 0.4, pr * 0.35, 0, Math.PI * 2); g.fill();
        if (mood === 'angry') {
          g.strokeStyle = '#2A140A'; g.lineWidth = r * 0.1; g.lineCap = 'round';
          g.beginPath(); g.moveTo(x - s * er * 1.0, y - er * 1.35); g.lineTo(x + s * er * 0.7, y - er * 0.8); g.stroke();
        }
      });
      if (mood === 'scared') {
        g.strokeStyle = '#2B3A8C'; g.lineWidth = r * 0.08; g.lineCap = 'round';
        g.beginPath();
        for (let i = 0; i <= 6; i++) { const xx = -r * 0.36 + i * r * 0.12, yy = r * 0.36 + (i % 2 ? -r * 0.06 : r * 0.04); i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); }
        g.stroke();
      }
    }

    drawGhost(g, gh) {
      let cx = px(gh.x), cy = py(gh.y);
      const r = 30;
      if (gh.state === 'house') cy += Math.sin(gh.bob * 5) * 6;
      g.save();
      g.translate(cx, cy);
      if (gh.state === 'eaten' || gh.state === 'entering') {
        this.drawEyes(g, r, gh.dir, 'angry');
        g.restore(); return;
      }
      const wob = Math.sin(this.t * 10 + gh.idx) * 0.06;
      // cień
      g.fillStyle = 'rgba(5,10,40,0.45)';
      g.beginPath(); g.ellipse(0, r * 0.95, r * 0.85, r * 0.25, 0, 0, Math.PI * 2); g.fill();
      let variant = '';
      if (gh.fright) {
        const flashing = this.frightT < 2 && Math.floor(this.frightT * 5) % 2 === 0;
        variant = flashing ? 'flash' : 'fright';
        g.rotate(Math.sin(this.t * 22 + gh.idx) * 0.12);
      } else {
        // kolorowa poświata = kolor polewy
        g.globalAlpha = 0.55;
        const rg = g.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 1.45);
        rg.addColorStop(0, gh.def.color); rg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(0, 0, r * 1.45, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1;
        g.rotate(wob);
      }
      const sq = 1 + Math.sin(this.t * 12 + gh.idx * 2) * 0.03;
      g.scale(1 / sq, sq);
      const im = scaled(gh.def.img, r * 2, variant);
      g.drawImage(im, -r, -r, r * 2, r * 2);
      this.drawEyes(g, r, gh.dir, gh.fright ? 'scared' : 'angry');
      g.restore();
    }

    drawPlayer(g) {
      const p = this.player, hero = this.hero;
      if (!hero) return;
      const cx = px(p.x), cy = py(p.y);
      const r = 31 * (this.frightT > 0 ? 1.08 : 1);
      g.save(); g.translate(cx, cy);

      if (this.state === 'dying') {
        // pralina się roztapia
        const k = Math.min(p.dead / 1.4, 1);
        g.fillStyle = hero.fillingDark;
        g.globalAlpha = 0.9;
        g.beginPath(); g.ellipse(0, r * 0.7, r * (0.9 + k * 0.9), r * (0.25 + k * 0.1), 0, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1 - k * 0.6;
        g.translate(0, r * 0.7 * k);
        g.scale(1 + k * 0.7, Math.max(0.08, 1 - k));
        const im = scaled(hero.img, r * 2);
        g.drawImage(im, -r, -r, r * 2, r * 2);
        g.restore(); return;
      }

      // cień
      g.fillStyle = 'rgba(5,10,40,0.45)';
      g.beginPath(); g.ellipse(0, r * 0.98, r * 0.9, r * 0.25, 0, 0, Math.PI * 2); g.fill();

      // power mode: złota aureola i iskierki
      if (this.frightT > 0) {
        g.save(); g.rotate(this.t * 2);
        for (let i = 0; i < 8; i++) {
          g.rotate(Math.PI / 4);
          g.fillStyle = 'rgba(255,231,160,' + (0.5 + 0.4 * Math.sin(this.t * 10 + i)) + ')';
          g.beginPath(); g.moveTo(r * 1.35, 0); g.lineTo(r * 1.5, -4); g.lineTo(r * 1.7, 0); g.lineTo(r * 1.5, 4); g.fill();
        }
        g.restore();
      }

      // papilotka (złota, karbowana) – to odróżnia gracza od trufli
      g.save();
      g.rotate(this.t * 0.6);
      const n = 22;
      g.beginPath();
      for (let i = 0; i <= n * 2; i++) {
        const a = (i / (n * 2)) * Math.PI * 2;
        const rr = r * (i % 2 ? 1.12 : 1.24);
        i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      g.closePath();
      const pg = g.createRadialGradient(0, 0, r * 0.9, 0, 0, r * 1.25);
      pg.addColorStop(0, '#8C6A2E'); pg.addColorStop(0.5, '#E3C27A'); pg.addColorStop(1, '#FFF0C2');
      g.fillStyle = pg; g.fill();
      g.restore();

      // ciało z "ugryzieniem" w kierunku ruchu
      const dir = p.face || p.dir;
      const ang = Math.atan2(dir.y, dir.x);
      const open = 0.08 + p.mouth * 0.62; // pół-kąt w radianach
      const stretch = p.moving ? 1 + Math.sin(p.mouthDist * Math.PI * 2.3) * 0.025 : 1;
      g.save();
      g.scale(dir.x ? stretch : 1 / stretch, dir.y ? stretch : 1 / stretch);
      // wnętrze (nadzienie) widoczne w ugryzieniu
      g.save();
      g.rotate(ang);
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r * 0.98, -open - 0.05, open + 0.05); g.closePath();
      const fg = g.createRadialGradient(0, 0, 2, 0, 0, r);
      fg.addColorStop(0, hero.fillingDark); fg.addColorStop(0.7, hero.filling); fg.addColorStop(1, '#3B1E10');
      g.fillStyle = fg; g.fill();
      g.restore();
      // zdjęcie praliny przycięte do koła bez klina ust; krawędź ugryzienia lekko ząbkowana
      g.save();
      g.beginPath();
      g.moveTo(Math.cos(ang) * r * 0.12, Math.sin(ang) * r * 0.12);
      const steps = 7;
      for (let i = 0; i <= steps; i++) {
        const t2 = i / steps, rr = r * (0.12 + t2 * 0.9), wig = (i % 2 ? 0.07 : 0);
        g.lineTo(Math.cos(ang + open + wig) * rr, Math.sin(ang + open + wig) * rr);
      }
      g.arc(0, 0, r, ang + open, ang - open + Math.PI * 2);
      for (let i = steps; i >= 0; i--) {
        const t2 = i / steps, rr = r * (0.12 + t2 * 0.9), wig = (i % 2 ? 0.07 : 0);
        g.lineTo(Math.cos(ang - open - wig) * rr, Math.sin(ang - open - wig) * rr);
      }
      g.closePath();
      g.clip();
      const im = scaled(hero.img, r * 2);
      g.drawImage(im, -r, -r, r * 2, r * 2);
      g.restore();
      g.restore();

      // oczy – patrzą w stronę ruchu; przy ruchu w górę schodzą niżej
      g.save();
      if (dir.y < 0) g.translate(0, r * 0.45);
      else if (dir.x) g.translate(-dir.x * r * 0.12, -r * 0.08);
      this.drawEyes(g, r * 0.9, dir, 'hero');
      // rumieńce
      g.fillStyle = 'rgba(240,120,120,0.35)';
      g.beginPath(); g.ellipse(-r * 0.42, r * 0.12, r * 0.12, r * 0.07, 0, 0, Math.PI * 2); g.ellipse(r * 0.42, r * 0.12, r * 0.12, r * 0.07, 0, 0, Math.PI * 2); g.fill();
      g.restore();
      g.restore();
    }
  }

  Game.loadImages = loadImages;
  Game.scaled = scaled;
  Game.IMG = IMG;
  Game.consts = { T, COLS, ROWS, OX, OY, W, H };
  window.Game = Game;
})();
