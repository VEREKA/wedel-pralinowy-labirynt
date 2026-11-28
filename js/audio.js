// Dźwięki generowane w Web Audio API (bez plików, działa offline).
window.Sfx = (function () {
  let ctx = null, master = null;
  let muted = false;
  try { muted = localStorage.getItem('wedel_mute') === '1'; } catch (e) {}

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
  }

  function tone(freq, dur, opts) {
    if (!ctx || muted) return;
    opts = opts || {};
    const t0 = ctx.currentTime + (opts.delay || 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = opts.type || 'triangle';
    o.frequency.setValueAtTime(freq, t0);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
    if (opts.vib) {
      const l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.value = opts.vib; lg.gain.value = opts.vibDepth || 12;
      l.connect(lg); lg.connect(o.frequency); l.start(t0); l.stop(t0 + dur + 0.05);
    }
    const v = opts.vol == null ? 0.3 : opts.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + Math.min(0.015, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  // nuty: C5=523.25
  const N = (n) => 440 * Math.pow(2, (n - 69) / 12);
  let chompFlip = false;

  const api = {
    init,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      try { localStorage.setItem('wedel_mute', muted ? '1' : '0'); } catch (e) {}
      if (master) master.gain.value = muted ? 0 : 0.55;
      return muted;
    },
    chomp() {
      chompFlip = !chompFlip;
      tone(chompFlip ? 620 : 470, 0.06, { type: 'triangle', vol: 0.16, to: chompFlip ? 520 : 400 });
    },
    power() {
      [60, 64, 67, 72, 76].forEach((n, i) => tone(N(n), 0.12, { delay: i * 0.055, type: 'square', vol: 0.09 }));
      tone(N(84), 0.35, { delay: 0.28, type: 'triangle', vol: 0.15 });
    },
    frightTick() { tone(180, 0.09, { type: 'sine', vol: 0.06, to: 140 }); },
    eatGhost() {
      tone(220, 0.32, { type: 'square', vol: 0.1, to: 1400 });
      tone(880, 0.18, { delay: 0.2, type: 'triangle', vol: 0.14, to: 1760 });
    },
    bonus() {
      [79, 84, 88, 91].forEach((n, i) => tone(N(n), 0.16, { delay: i * 0.07, type: 'triangle', vol: 0.16 }));
    },
    extraLife() {
      [72, 76, 79, 84, 79, 84].forEach((n, i) => tone(N(n), 0.14, { delay: i * 0.09, type: 'sine', vol: 0.2 }));
    },
    death() {
      tone(700, 1.1, { type: 'triangle', vol: 0.2, to: 90, vib: 9, vibDepth: 30 });
      tone(350, 1.1, { delay: 0.05, type: 'sine', vol: 0.12, to: 60 });
      tone(N(48), 0.3, { delay: 1.15, type: 'square', vol: 0.08 });
    },
    fanfare() {
      // krótka, "pijalniana" melodia na start poziomu
      const mel = [[67, .14], [72, .14], [76, .14], [79, .28], [76, .14], [79, .42]];
      let t = 0;
      mel.forEach(([n, d]) => { tone(N(n), d * 0.95, { delay: t, type: 'square', vol: 0.08 }); tone(N(n - 12), d * 0.95, { delay: t, type: 'triangle', vol: 0.14 }); t += d; });
      [48, 55, 52, 55].forEach((n, i) => tone(N(n), 0.2, { delay: i * 0.29, type: 'triangle', vol: 0.12 }));
    },
    levelClear() {
      [72, 76, 79, 84, 88, 91, 96].forEach((n, i) => tone(N(n), 0.18, { delay: i * 0.08, type: 'triangle', vol: 0.15 }));
      tone(N(84), 0.6, { delay: 0.6, type: 'sine', vol: 0.18 });
    },
    win() {
      const mel = [72, 76, 79, 84, 79, 84, 88, 91, 96];
      mel.forEach((n, i) => { tone(N(n), 0.22, { delay: i * 0.13, type: 'square', vol: 0.07 }); tone(N(n - 12), 0.22, { delay: i * 0.13, type: 'triangle', vol: 0.14 }); });
    },
    gameOver() {
      [67, 64, 60, 55].forEach((n, i) => tone(N(n), 0.32, { delay: i * 0.28, type: 'triangle', vol: 0.18, vib: i === 3 ? 6 : 0 }));
    },
    click() { tone(900, 0.04, { type: 'square', vol: 0.06 }); },
    key() { tone(1200, 0.03, { type: 'triangle', vol: 0.08 }); }
  };
  return api;
})();
