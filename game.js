/* Ranger Range – one-button Wild West shooting range. Plain JS + canvas, no libraries, no image files. */
(function () {
  'use strict';

  const LS = 'rangerRange.';
  const $ = (id) => document.getElementById(id);
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const chance = (p) => Math.random() < p;
  const store = {
    get(k) { try { return localStorage.getItem(LS + k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(LS + k, v); } catch (e) { /* ignore */ } },
  };

  // ---------- Settings (tune here) ----------
  const MISS_PENALTY = 1.0;   // seconds added for each baddie that gets away
  const JAM_TIME = 1.0;       // seconds the gun is jammed after shooting at nothing
  const SHOW_AT = 0.6;        // a cutout counts as "out" once it is 60% of the way up
  const LENGTHS = { short: { n: 10, label: 'Short' }, medium: { n: 20, label: 'Medium' }, long: { n: 50, label: 'Long' } };
  const speedName = (s) => (s <= 2 ? 'Greenhorn' : s <= 4 ? 'Deputy' : s <= 6 ? 'Ranger' : s <= 9 ? 'Gunslinger' : 'Legend');
  // How long a cutout stays up: 2.6s at speed 1, down to 0.32s at speed 10 (each step about 20% faster).
  const upTime = (s) => 2.6 * Math.pow(0.32 / 2.6, (s - 1) / 9);
  // Everything that changes with the speed slider. k goes 0 (speed 1) to 1 (speed 10).
  // Every trick can turn up from speed 1; higher speeds bring them more often and lookalikes get sneakier.
  function cfgFor(s) {
    const k = (s - 1) / 9;
    return {
      k, up: upTime(s),
      rise: 0.14 - 0.08 * k,          // seconds to pop up
      gap: 1 - 0.45 * k,              // waiting time between pop-ups (multiplier)
      spinDur: 0.24 - 0.1 * k,
      pFlinch: 0.10 + 0.10 * k,       // fake pop-up
      pInnocent: 0.38,                // a citizen instead of a baddie
      pInnPair: 0.10 + 0.08 * k,      // two citizens at once
      pLook: 0.35 + 0.30 * k,         // citizen dressed like a baddie, holding something that isn't a gun
      pSubtle: 0.25 + 0.65 * k,       // lookalike holds something gun-shaped (bottle, telescope...)
      pPair: 0.07 + 0.08 * k,         // two baddies at once
      pSpinIn: 0.09 + 0.09 * k,       // citizen spins round into a baddie
      pSpinOut: 0.06 + 0.10 * k,      // baddie spins round into a citizen
      pHostage: 0.06 + 0.10 * k,      // baddie hiding behind a citizen, then steps out
    };
  }

  let learnedKey = store.get('key');
  let soundOn = store.get('sound') !== 'off';
  let speed = clamp(parseInt(store.get('speed') || '3', 10) || 3, 1, 10);
  let lives = [1, 3, 5, 0].includes(parseInt(store.get('lives'), 10)) ? parseInt(store.get('lives'), 10) : 3; // 0 = infinite
  let len = LENGTHS[store.get('len')] ? store.get('len') : 'short';
  const bestKey = () => 'best.s' + speed + '.l' + lives + '.' + len;
  const getBest = () => { const v = parseFloat(store.get(bestKey())); return isFinite(v) && v > 0 ? v : null; };
  const livesLabel = (l) => (l === 0 ? 'infinite lives' : l === 1 ? '1 life' : l + ' lives');
  const fmtS = (v) => v.toFixed(3) + 's';

  // ---------- Sheriff Buck ----------
  const SAY = {
    start: [
      'Listen up, recruit. Gun means baddie. No gun, no shootin\'.',
      'Welcome to Dusty Gulch. Everyone here is cardboard, and I love \'em all.',
      'Eyes on the windows, finger on the button, brain... wherever you left it.',
      'Rule one: shoot the baddies. Rule two: don\'t shoot Mrs. Pickett.',
    ],
    fast: ['Now THAT\'S shootin\'!', 'Quicker than a rattlesnake on roller skates!', 'Did you even blink?', 'Lightning in a ten-gallon hat!'],
    good: ['Not bad, recruit.', 'Clean shot.', 'Cardboard confetti, my favourite kind.', 'That\'s a pass. Barely.', 'Keep it up.'],
    slow: ['Slower than molasses in January.', 'He\'d have robbed the bank AND had his lunch.', 'Were you writin\' him a letter first?'],
    jam: ['Jammed! That\'s what you get for shootin\' at fresh air.', 'Nobody there, recruit. Patience.', 'You can\'t shoot a window for lookin\' at you.', 'Click. That\'s the sound of embarrassment.'],
    miss: ['He got away! That\'s a second on your card.', 'Too slow! The bank\'s empty now.', 'You let him walk. Shameful.', 'Wake up, recruit!'],
    hostage: 'Wait for the clear shot! That poor feller was a hostage!',
    item: {
      banana: 'That was a BANANA! You shot a man for holdin\' fruit!',
      bottle: 'It was a bottle of sarsaparilla, recruit!',
      telescope: 'He was only lookin\' at the stars!',
      harmonica: 'You shot the harmonica player. The band\'s ruined.',
      flower: 'He was bringin\' flowers to his sweetheart!',
      lollipop: 'That was a CHILD with a LOLLIPOP!',
      parasol: 'You just shot Mrs. Pickett. She runs the bakery!',
      basket: 'Granny Flynn! She was bringin\' scones!',
      book: 'You shot the preacher. That\'s a lot of prayin\' to do.',
      pickaxe: 'That\'s a pickaxe, not a pistol! Old Jeb\'s been minin\' forty years!',
      sheriff: 'You shot ME?! I\'m cardboard and I\'m STILL offended.',
      none: 'He was WAVIN\' at you! No gun, no shootin\'!',
    },
    ready: 'Back to it. Eyes open.',
  };
  let lastSay = 0;
  function say(text, force) {
    const now = performance.now();
    if (!force && now - lastSay < 1400) return;
    lastSay = now;
    $('sheriff-say').textContent = text;
  }

  // ---------- Screens ----------
  let screen = 'setup';
  function show(name) {
    screen = name;
    ['setup', 'menu', 'play', 'results'].forEach((n) => { $('scr-' + n).hidden = n !== name; });
    $('app').scrollTop = 0;
  }

  // ---------- Always landscape on phones ----------
  // Phone held upright: style.css turns the whole game sideways (class "turned").
  // On Start we also ask for full screen + a real landscape lock. Android Chrome allows that; iPhones ignore it.
  const root = document.documentElement;
  function isPhone() {
    const touch = navigator.maxTouchPoints > 0 && matchMedia('(any-pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
    return touch && Math.min(window.screen.width, window.screen.height) < 600; // tablets are wide enough as they are
  }
  function layout() {
    const phone = isPhone();
    const shortWide = window.innerHeight < 500 && window.innerWidth >= 560; // any short, wide window gets the side-by-side layout
    root.classList.toggle('phone', phone || shortWide);
    root.classList.toggle('turned', phone && window.innerHeight > window.innerWidth);
  }
  layout();
  window.addEventListener('resize', layout); // added before the canvas resize below, so the canvas measures the new layout
  function lockLandscape() {
    const so = window.screen.orientation;
    if (!so || !so.lock) return;
    try { so.lock('landscape').catch(() => {}); } catch (e) { /* not supported */ }
  }
  // Returns true if the screen is about to change, so the game can wait a moment before the first cutout.
  function goLandscape() {
    if (!isPhone() || (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())) return false; // the Android app is locked to landscape already
    if (document.fullscreenElement || !root.requestFullscreen || matchMedia('(display-mode: standalone)').matches) { lockLandscape(); return false; }
    try { root.requestFullscreen({ navigationUI: 'hide' }).then(lockLandscape, () => {}); } catch (e) { return false; }
    return true;
  }

  // ---------- Sound (made with Web Audio, no files) ----------
  let AC = null;
  function ac() {
    if (!soundOn) return null;
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (AC.state === 'suspended') AC.resume();
    return AC;
  }
  let noiseBuf = null;
  function noise(dur, filterType, f1, f2, vol) {
    const a = ac(); if (!a) return;
    if (!noiseBuf) {
      noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = a.currentTime, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = noiseBuf; s.loop = true;
    f.type = filterType; f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(a.destination); s.start(t); s.stop(t + dur + 0.05);
  }
  function tone(f1, f2, dur, type, vol, delay) {
    const a = ac(); if (!a) return;
    const t = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  const sfx = {
    shot: () => { noise(0.12, 'bandpass', 2500, 600, 0.5); tone(160, 50, 0.12, 'sine', 0.4); },
    boom: () => { noise(1.3, 'lowpass', 2600, 50, 0.8); noise(0.35, 'highpass', 4000, 1500, 0.25); tone(80, 22, 1.1, 'sine', 0.7); tone(140, 40, 0.4, 'square', 0.15); },
    clack: () => noise(0.04, 'highpass', 3000, 2000, 0.15),
    ouch: () => { tone(700, 260, 0.35, 'triangle', 0.25); },
    jam: () => { tone(1800, 1700, 0.03, 'square', 0.12); tone(1500, 1400, 0.03, 'square', 0.12, 0.09); },
    click: () => tone(1600, 1500, 0.02, 'square', 0.08),
    miss: () => tone(240, 110, 0.35, 'triangle', 0.18),
    bell: () => { tone(880, 870, 0.6, 'sine', 0.2); tone(1320, 1310, 0.5, 'sine', 0.1, 0.02); },
    chime: () => { tone(660, 650, 0.15, 'triangle', 0.2); tone(880, 870, 0.15, 'triangle', 0.2, 0.12); tone(1175, 1170, 0.3, 'triangle', 0.2, 0.24); },
  };

  // ---------- Key identity (same as the other shutter games) ----------
  const keyId = (e) => e.code || (e.key ? 'key:' + e.key : '');
  const keyName = (id) => (id || '').replace(/^key:/, '');
  function isBound(e) {
    const id = keyId(e);
    return (learnedKey && id === learnedKey) ||
      e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter' ||
      e.key === ' ' || e.key === 'Enter';
  }

  // ---------- Setup (learn the button) ----------
  let listening = false, pendingKey = null, hintTimer = 0;
  function startSetup() {
    show('setup');
    listening = true; pendingKey = null;
    $('setup-msg').hidden = false; $('setup-hint').hidden = true;
    $('setup-captured').hidden = true; $('btn-setup-relearn').hidden = true;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => {
      if (listening) { $('setup-hint').hidden = false; $('btn-setup-relearn').hidden = false; }
    }, 5000);
  }
  function captureKey(e) {
    const id = keyId(e);
    if (!id) return;
    listening = false; clearTimeout(hintTimer);
    pendingKey = id;
    $('setup-code').textContent = keyName(id);
    $('setup-msg').hidden = true; $('setup-hint').hidden = true;
    $('btn-setup-relearn').hidden = true; $('setup-captured').hidden = false;
    sfx.shot();
  }
  $('btn-use').onclick = () => {
    if (pendingKey) { learnedKey = pendingKey; store.set('key', learnedKey); store.set('skipSetup', '1'); }
    showMenu();
  };
  $('btn-relearn').onclick = startSetup;
  $('btn-setup-relearn').onclick = startSetup;
  $('btn-skip').onclick = () => { listening = false; clearTimeout(hintTimer); store.set('skipSetup', '1'); showMenu(); };

  // ---------- Menu ----------
  function paintMenu() {
    $('speed').value = speed;
    $('speed-num').textContent = speed;
    $('speed-name').textContent = speedName(speed);
    $('speed-info').textContent = 'Cutouts stay up for ' + upTime(speed).toFixed(2) + ' seconds' + (speed === 10 ? '. Good luck.' : '');
    document.querySelectorAll('[data-lives]').forEach((b) => b.setAttribute('aria-checked', String(parseInt(b.dataset.lives, 10) === lives)));
    document.querySelectorAll('[data-len]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.len === len)));
    const b = getBest();
    $('menu-best').textContent = b ? fmtS(b) : 'none yet';
  }
  function showMenu() {
    listening = false; clearTimeout(hintTimer);
    paintMenu();
    $('menu-key').textContent = learnedKey
      ? 'Your button: ' + keyName(learnedKey) + '. Space, Enter and tapping also work.'
      : 'No button set. Tap, Space or Enter all work.';
    $('btn-sound').textContent = 'Sound: ' + (soundOn ? 'on' : 'off');
    show('menu');
  }
  $('speed').addEventListener('input', () => { speed = clamp(parseInt($('speed').value, 10) || 1, 1, 10); store.set('speed', speed); paintMenu(); });
  document.querySelectorAll('[data-lives]').forEach((b) => { b.onclick = () => { lives = parseInt(b.dataset.lives, 10); store.set('lives', lives); paintMenu(); }; });
  document.querySelectorAll('[data-len]').forEach((b) => { b.onclick = () => { len = b.dataset.len; store.set('len', len); paintMenu(); }; });
  $('btn-start').onclick = startGame;
  $('btn-menu-relearn').onclick = startSetup;
  $('btn-sound').onclick = () => {
    soundOn = !soundOn;
    store.set('sound', soundOn ? 'on' : 'off');
    $('btn-sound').textContent = 'Sound: ' + (soundOn ? 'on' : 'off');
    sfx.shot();
  };

  // ---------- Cardboard cutout figures ----------
  // Drawn in "units": figure is 100 units tall, feet at (0,0), facing right (negative y is up).
  const CARD = '#d6ae78', CARD_EDGE = '#5a3d20', INK = '#2b1d10';
  const SKINS = ['#f1c9a0', '#e0a97c', '#c98b5e', '#9c6640', '#f5d6b8'];
  const pR = (x, y, w, h, r) => { const p = new Path2D(); if (r && p.roundRect) p.roundRect(x, y, w, h, r); else p.rect(x, y, w, h); return p; };
  const pC = (x, y, r) => { const p = new Path2D(); p.arc(x, y, r, 0, Math.PI * 2); return p; };
  const pE = (x, y, rx, ry, a0, a1) => { const p = new Path2D(); p.ellipse(x, y, rx, ry, 0, a0 || 0, a1 === undefined ? Math.PI * 2 : a1); p.closePath(); return p; };
  const pP = (pts) => { const p = new Path2D(); p.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]); p.closePath(); return p; };
  function pLine(x1, y1, x2, y2, w) { // a thick line as a shape (arms, poles)
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L * w / 2, ny = dx / L * w / 2;
    return pP([x1 + nx, y1 + ny, x2 + nx, y2 + ny, x2 - nx, y2 - ny, x1 - nx, y1 - ny]);
  }
  const pStroke = (pts) => { const p = new Path2D(); p.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]); return p; };

  const BAD_ITEMS = ['pistol', 'pistol', 'pistol', 'rifle'];
  const OBVIOUS = ['banana', 'flower', 'lollipop'];
  const SUBTLE = ['bottle', 'telescope', 'harmonica'];
  const DARK_HATS = ['#1d1a18', '#3a2a1c', '#4a4a50', '#2c2a3a'];
  const SHIRTS = ['#8a3b2b', '#5a6b3a', '#7a6a55', '#3f5a7a', '#9a7a3a', '#6a4a6a'];
  const BANDANAS = ['#b3262a', '#23468a', '#1c1c1c', '#7a2a6a'];

  function baddieLook() {
    return {
      hat: 'cowboy', hatC: pick(DARK_HATS), skin: pick(SKINS), shirt: pick(SHIRTS), pants: pick(['#3b3550', '#4a3a2a', '#2f3a44']),
      vest: chance(0.6) ? '#2a2420' : null, bandana: chance(0.9) ? pick(BANDANAS) : null, brows: 'angry',
      hold: pick(BAD_ITEMS), arm: 'out', stubble: chance(0.4),
    };
  }
  function lookalikeLook(C) {
    const L = baddieLook();
    L.hold = chance(C.pSubtle) ? pick(SUBTLE) : pick(OBVIOUS);
    L.bandana = null; L.brows = 'normal'; L.stubble = false; // good guys always show a smiling face
    return L;
  }
  function citizenLook() {
    const skin = pick(SKINS);
    const r = Math.random();
    if (r < 0.05) return { who: 'sheriff', hat: 'cowboy', hatC: '#c9a46a', skin: '#f1c9a0', shirt: '#7a5a3a', pants: '#3b3550', vest: '#4a3420', star: true, moustache: true, brows: 'normal', hold: 'none', arm: 'down' };
    if (r < 0.22) return { who: 'lady', hat: 'bonnet', hatC: pick(['#e8a0b4', '#a0c4e8', '#c8e0a0']), skin, dress: pick(['#d98aa8', '#8ab4d9', '#b4d98a', '#e0c070']), brows: 'normal', hold: 'parasol', arm: 'up' };
    if (r < 0.38) return { who: 'granny', hat: 'bun', hatC: '#d8d8d8', skin, dress: pick(['#5a4a6a', '#4a5a4a', '#6a4a3a']), shawl: '#b07a9a', glasses: true, brows: 'normal', hold: 'basket', arm: 'down' };
    if (r < 0.54) return { who: 'kid', hat: 'cap', hatC: pick(['#c0392b', '#2e86c1', '#27ae60']), skin, shirt: pick(['#f39c12', '#3498db', '#e74c3c']), pants: '#5a4a3a', brows: 'normal', hold: 'lollipop', arm: 'out', scale: 0.8 };
    if (r < 0.70) return { who: 'miner', hat: 'miner', hatC: '#e8c030', skin, shirt: '#7a5a3a', pants: '#4a4a5a', beard: '#7a5a3a', brows: 'normal', hold: 'pickaxe', arm: 'up' };
    if (r < 0.84) return { who: 'preacher', hat: 'tophat', hatC: '#1d1a18', skin, shirt: '#1d1a18', pants: '#1d1a18', collar: true, brows: 'normal', hold: 'book', arm: 'out' };
    return { who: 'cowboy', hat: 'cowboy', hatC: pick(['#e8dcc0', '#c9a46a', '#a07a4a']), skin, shirt: pick(SHIRTS), pants: '#3b3550', brows: 'normal', hold: 'none', arm: 'up', smile: true };
  }

  // Build the shapes for one figure (done once per cutout).
  function buildFigure(L) {
    const friendly = !BAD_ITEMS.includes(L.hold); // no gun = good guy: never a bandana, always smiling
    if (friendly) { L = Object.assign({}, L, { bandana: null, brows: 'normal', stubble: false }); }
    const parts = []; // {p, c, board(true/false), line(true=stroke only), lw}
    const add = (p, c, board) => parts.push({ p, c, board: board !== false });
    const line = (p, c, lw) => parts.push({ p, c, line: true, lw: lw || 1.3, board: false });
    // body
    if (L.dress) {
      add(pP([-11, -69, 11, -69, 18, 0, -18, 0]), L.dress);
    } else {
      add(pR(-10, -37, 8.5, 37, 2), L.pants); add(pR(1.5, -37, 8.5, 37, 2), L.pants);
      add(pR(-11, -6, 10, 6, 2), '#2a1a10'); add(pR(1, -6, 10, 6, 2), '#2a1a10');
      add(pR(-12, -69, 24, 35, 5), L.shirt);
    }
    if (L.vest) { add(pP([-12, -68, -4, -68, -4, -38, -12, -38]), L.vest); add(pP([12, -68, 4, -68, 4, -38, 12, -38]), L.vest); }
    if (L.shawl) add(pP([-14, -68, 14, -68, 10, -52, 0, -46, -10, -52]), L.shawl);
    if (L.star) add(pP(starPts(-6, -57, 4.5)), '#e8c030');
    if (L.collar) add(pR(-3, -69, 6, 3, 1), '#ffffff');
    // left arm (always down)
    add(pLine(-11, -65, -15, -40, 6), L.dress || L.shirt); add(pC(-15, -39, 3), L.skin);
    // right arm + item
    let hx, hy;
    if (L.arm === 'out') { hx = 27; hy = -60; } else if (L.arm === 'up') { hx = 20; hy = -86; } else { hx = 15; hy = -40; }
    add(pLine(10, -65, hx, hy, 6), L.dress || L.shirt);
    addItem(L.hold, hx, hy, add, line);
    add(pC(hx, hy, 3), L.skin);
    // head
    if (L.hat === 'bonnet') add(pE(0, -81, 13, 13), L.hatC);
    if (L.hat === 'bun') { add(pC(0, -93, 6), L.hatC); add(pE(0, -84, 11, 8), L.hatC); }
    add(pC(0, -79, 10), L.skin);
    // face
    add(pC(-3.6, -81, 1.4), INK, false); add(pC(3.6, -81, 1.4), INK, false);
    if (L.brows === 'angry') { line(pStroke([-6.5, -86, -1.5, -83.5]), INK, 1.5); line(pStroke([6.5, -86, 1.5, -83.5]), INK, 1.5); }
    else { line(pStroke([-6, -85, -2, -85.5]), INK, 1.1); line(pStroke([6, -85, 2, -85.5]), INK, 1.1); }
    if (L.glasses) { line(pC(-3.6, -81, 2.8), INK, 0.8); line(pC(3.6, -81, 2.8), INK, 0.8); }
    if (L.beard) add(pP([-9, -77, 9, -77, 6, -68, 0, -66, -6, -68]), L.beard);
    if (L.moustache) add(pP([-5, -76.5, 5, -76.5, 6, -74, 0, -75, -6, -74]), '#5a3a20', false);
    if (L.bandana) { add(pP([-10.5, -78, 10.5, -78, 0, -67]), L.bandana); add(pR(-10.5, -79, 21, 3, 1), L.bandana); }
    else if (friendly) { // big open smile (drawn over beards and below moustaches)
      const m = new Path2D();
      m.moveTo(-5, -73.5); m.quadraticCurveTo(0, -66.5, 5, -73.5); m.closePath();
      add(m, '#8a2424', false);
      add(pR(-3.6, -73.6, 7.2, 1.6, 0.5), '#ffffff', false);
    } else if (!L.beard) {
      const m = new Path2D();
      if (L.brows === 'angry') { m.moveTo(-3.5, -73.5); m.quadraticCurveTo(0, -75.5, 3.5, -73.5); }
      else { m.moveTo(-3.5, -75); m.quadraticCurveTo(0, -72, 3.5, -75); }
      line(m, INK, 1.2);
      if (L.stubble) add(pE(0, -72, 7, 3.5, 0, Math.PI), 'rgba(60,40,20,0.35)', false);
    }
    // hats
    if (L.hat === 'cowboy') {
      add(pE(0, -88, 17, 3.4), L.hatC);
      add(pP([-9, -88, -8, -100, 0, -97, 8, -100, 9, -88]), L.hatC);
      add(pR(-9, -91, 18, 2.2), 'rgba(0,0,0,0.35)', false);
    } else if (L.hat === 'tophat') {
      add(pE(0, -88, 13, 2.6), L.hatC); add(pR(-8, -109, 16, 21, 1), L.hatC);
    } else if (L.hat === 'cap') {
      add(pE(0, -87, 10.5, 6, Math.PI, Math.PI * 2), L.hatC); add(pE(7, -87, 8, 2), L.hatC);
    } else if (L.hat === 'miner') {
      add(pE(0, -87, 11.5, 8, Math.PI, Math.PI * 2), L.hatC); add(pE(0, -87, 13, 2), L.hatC); add(pC(0, -91, 2.6), '#fffbe0');
    }
    return { L, parts, scale: L.scale || 1 };
  }
  function starPts(cx, cy, r) {
    const pts = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; pts.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    return pts;
  }
  function addItem(item, hx, hy, add, line) {
    switch (item) {
      case 'pistol':
        add(pR(hx - 1, hy - 4, 16, 4, 1), '#34343c');
        add(pR(hx + 1, hy - 5.5, 6, 6, 1.5), '#4a4a54');
        add(pP([hx - 2, hy - 1, hx + 3, hy - 1, hx + 1, hy + 6, hx - 4, hy + 5]), '#6b4423');
        break;
      case 'rifle':
        add(pP([hx - 14, hy - 4, hx + 2, hy - 4, hx + 2, hy + 1, hx - 12, hy + 4]), '#6b4423');
        add(pR(hx, hy - 4, 28, 3, 1), '#34343c');
        break;
      case 'banana': {
        const p = new Path2D();
        p.moveTo(hx, hy - 1); p.quadraticCurveTo(hx + 9, hy - 10, hx + 18, hy - 5);
        p.quadraticCurveTo(hx + 9, hy - 5, hx, hy + 2); p.closePath();
        add(p, '#f2d33b'); break;
      }
      case 'bottle': add(pR(hx, hy - 4.5, 12, 6.5, 2), '#6b3d1e'); add(pR(hx + 11, hy - 3, 6, 3.5, 1), '#6b3d1e'); break;
      case 'telescope': add(pP([hx, hy - 5, hx + 19, hy - 3.5, hx + 19, hy + 0.5, hx, hy + 1.5]), '#b8892e'); add(pR(hx + 8, hy - 4.6, 2, 5.6), '#7a5a1e', false); break;
      case 'harmonica': add(pR(hx, hy - 4.5, 11, 5, 1), '#b9c0c8'); break;
      case 'flower': line(pStroke([hx, hy, hx + 9, hy - 9]), '#3a8a3a', 1.8); add(pC(hx + 10, hy - 10, 4), '#e8384f'); add(pC(hx + 10, hy - 10, 1.6), '#f2d33b', false); break;
      case 'lollipop': add(pR(hx, hy - 1, 10, 1.8), '#ffffff'); add(pC(hx + 13, hy - 0.5, 5), '#ff6fb5'); break;
      case 'parasol': add(pLine(hx, hy, hx, hy - 20, 1.6), '#5a3a20'); add(pE(hx, hy - 20, 19, 10, Math.PI, Math.PI * 2), '#f4a6c0'); break;
      case 'basket': add(pR(hx - 7, hy - 1, 15, 9, 3), '#a0703a'); line(pE(hx, hy - 1, 6, 6, Math.PI, Math.PI * 2), '#7a5020', 1.4); break;
      case 'book': add(pR(hx - 1, hy - 6, 9, 10, 1), '#1d1a18'); break;
      case 'pickaxe':
        add(pLine(hx - 2, hy + 6, hx + 3, hy - 20, 2.4), '#8a5a2a');
        add(pP([hx - 8, hy - 18, hx + 3, hy - 23, hx + 14, hy - 17, hx + 3, hy - 20]), '#8a8a92');
        break;
      default: break;
    }
  }

  // Draw a cutout. x,y = feet (virtual coords), h = height, sx = horizontal squash (for spinning), dir = 1 or -1 facing.
  function drawFigure(x, fig, X, Y, h, sx, dir, holed, noStick) {
    const u = (h * fig.scale) / 100;
    x.save();
    x.translate(X, Y);
    x.scale(u * sx * dir, u);
    x.lineJoin = 'round'; x.lineCap = 'round';
    // wooden stick
    if (!noStick) { x.fillStyle = '#8a5a2a'; x.fillRect(-2.5, -4, 5, 60); }
    // pass 1: dark outline of the whole cardboard shape
    x.strokeStyle = CARD_EDGE; x.lineWidth = 7;
    for (const q of fig.parts) if (q.board) x.stroke(q.p);
    // pass 2: cardboard backing
    x.fillStyle = CARD; x.strokeStyle = CARD; x.lineWidth = 5;
    for (const q of fig.parts) if (q.board) { x.stroke(q.p); x.fill(q.p); }
    // pass 3: printed colours
    x.lineWidth = 0.8; x.strokeStyle = INK;
    for (const q of fig.parts) {
      if (q.line) { x.strokeStyle = q.c; x.lineWidth = q.lw; x.stroke(q.p); x.lineWidth = 0.8; x.strokeStyle = INK; continue; }
      x.fillStyle = q.c; x.fill(q.p);
      if (q.board) x.stroke(q.p);
    }
    if (holed) { // bullet hole for a citizen you shot
      x.fillStyle = '#1a0f08'; x.beginPath(); x.arc(0, -55, 4, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#1a0f08'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(0, -55); x.lineTo(-7, -61); x.moveTo(0, -55); x.lineTo(6, -62); x.moveTo(0, -55); x.lineTo(5, -48); x.stroke();
    }
    x.restore();
  }

  // ---------- The town (virtual 1000 x 620 world, scaled to fit) ----------
  const VW = 1000, VH = 620, BASE = 455;
  const SLOTS = [
    { id: 'salA', kind: 'win', x: 38, y: 208, w: 96, h: 80 },
    { id: 'salB', kind: 'win', x: 156, y: 208, w: 96, h: 80 },
    { id: 'salDoor', kind: 'door', x: 103, y: 345, w: 86, h: 110 },
    { id: 'bankWin', kind: 'win', x: 312, y: 322, w: 84, h: 70 },
    { id: 'bankDoor', kind: 'door', x: 404, y: 345, w: 80, h: 110 },
    { id: 'jailWin', kind: 'win', x: 560, y: 322, w: 90, h: 66, bars: true },
    { id: 'storeA', kind: 'win', x: 742, y: 224, w: 92, h: 74 },
    { id: 'storeB', kind: 'win', x: 872, y: 224, w: 92, h: 74 },
    { id: 'storeDoor', kind: 'door', x: 812, y: 345, w: 86, h: 110 },
    { id: 'barrels', kind: 'front', cx: 175, top: 512, bot: 602 },
    { id: 'trough', kind: 'front', cx: 500, top: 535, bot: 602 },
    { id: 'crates', kind: 'front', cx: 835, top: 545, bot: 602 },
  ];
  SLOTS.forEach((s) => {
    if (s.kind === 'win') { s.cx = s.x + s.w / 2; s.H = s.h * 1.38; s.upY = s.y + s.h + 0.38 * s.H; s.clip = [s.x, s.y, s.w, s.h]; }
    else if (s.kind === 'door') { s.cx = s.x + s.w / 2; s.H = s.h * 0.97; s.upY = s.y + s.h; s.clip = [s.x, s.y, s.w, s.h]; }
    else { s.H = 165; s.upY = s.bot - 12; s.clip = [s.cx - 170, 0, 340, s.bot]; }
  });
  const FRONT = SLOTS.filter((s) => s.kind === 'front');

  function plank(x, X, Y, w, h, c, lineC) {
    x.fillStyle = c; x.fillRect(X, Y, w, h);
    x.strokeStyle = lineC; x.lineWidth = 1.2; x.beginPath();
    for (let yy = Y + 12; yy < Y + h; yy += 12) { x.moveTo(X, yy); x.lineTo(X + w, yy); }
    x.stroke();
  }
  function sign(x, cx, cy, w, h, text, c) {
    x.fillStyle = c || '#3a2414'; x.fillRect(cx - w / 2, cy - h / 2, w, h);
    x.strokeStyle = '#f0d9a8'; x.lineWidth = 2; x.strokeRect(cx - w / 2 + 4, cy - h / 2 + 4, w - 8, h - 8);
    x.fillStyle = '#f0d9a8'; x.font = 'bold ' + Math.round(h * 0.55) + 'px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, cx, cy + 1);
  }
  function drawBack(x) {
    // sky + far land (extra wide/tall so letterbox space is filled too)
    const g = x.createLinearGradient(0, -200, 0, 400);
    g.addColorStop(0, '#e9874f'); g.addColorStop(0.5, '#f7b267'); g.addColorStop(1, '#fde1a9');
    x.fillStyle = g; x.fillRect(-1500, -1500, 4000, 1900);
    x.fillStyle = 'rgba(255,243,196,0.9)'; x.beginPath(); x.arc(860, 120, 50, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#e0a370';
    x.beginPath(); x.moveTo(-1500, 400); x.lineTo(-100, 400); x.lineTo(-40, 330); x.lineTo(120, 330); x.lineTo(170, 380); x.lineTo(560, 380); x.lineTo(600, 320); x.lineTo(780, 320); x.lineTo(830, 400); x.lineTo(2500, 400); x.lineTo(2500, 500); x.lineTo(-1500, 500); x.fill();
    x.fillStyle = '#c9774a';
    x.beginPath(); x.moveTo(-1500, 420); x.lineTo(300, 420); x.lineTo(340, 360); x.lineTo(470, 360); x.lineTo(510, 420); x.lineTo(2500, 420); x.lineTo(2500, 500); x.lineTo(-1500, 500); x.fill();
    // ground + street
    x.fillStyle = '#d9a066'; x.fillRect(-1500, 410, 4000, 60);
    x.fillStyle = '#c98d55'; x.fillRect(-1500, BASE, 4000, 1500);
    x.strokeStyle = 'rgba(120,70,30,0.35)'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(-1500, 505); x.lineTo(2500, 505); x.moveTo(-1500, 575); x.lineTo(2500, 575); x.stroke();
    // boardwalk
    x.fillStyle = '#8a5a32'; x.fillRect(0, BASE - 4, VW, 14);
    // Saloon
    plank(x, 20, 175, 252, BASE - 175, '#b0703e', 'rgba(70,35,15,0.35)');
    plank(x, 20, 135, 252, 45, '#a0643a', 'rgba(70,35,15,0.35)');
    sign(x, 146, 156, 200, 34, 'SALOON');
    x.fillStyle = '#7a4a28'; x.fillRect(14, 300, 264, 10);              // balcony
    x.fillStyle = '#5a3418'; for (let i = 0; i < 12; i++) x.fillRect(20 + i * 22, 310, 4, 30);
    x.fillRect(20, 300, 6, BASE - 300); x.fillRect(266, 300, 6, BASE - 300);
    // Bank
    plank(x, 292, 215, 200, BASE - 215, '#a89a86', 'rgba(60,50,40,0.3)');
    x.fillStyle = '#968670'; x.fillRect(292, 205, 200, 16);
    sign(x, 392, 262, 150, 34, 'BANK', '#2a3a2a');
    // Jail
    plank(x, 512, 248, 188, BASE - 248, '#8a7a6a', 'rgba(40,30,20,0.35)');
    sign(x, 606, 285, 120, 32, 'JAIL', '#2a2a2a');
    x.fillStyle = '#5a4a3a'; x.fillRect(570, 400, 70, BASE - 400);
    // General store
    plank(x, 720, 192, 262, BASE - 192, '#c08a4e', 'rgba(70,35,15,0.35)');
    plank(x, 720, 150, 262, 46, '#b07a42', 'rgba(70,35,15,0.35)');
    sign(x, 851, 172, 230, 32, 'GENERAL STORE');
    x.fillStyle = '#7a4a28'; x.fillRect(712, 318, 278, 10);
    x.fillStyle = '#5a3418'; x.fillRect(718, 328, 6, BASE - 328); x.fillRect(980, 328, 6, BASE - 328);
    // dark openings (behind the cutouts)
    x.fillStyle = '#24160c';
    SLOTS.forEach((s) => { if (s.kind !== 'front') x.fillRect(s.clip[0], s.clip[1], s.clip[2], s.clip[3]); });
  }
  function drawFrames(x) {
    SLOTS.forEach((s) => {
      if (s.kind === 'front') return;
      x.strokeStyle = '#4a2c14'; x.lineWidth = 6; x.strokeRect(s.x - 3, s.y - 3, s.w + 6, s.h + 6);
      if (s.kind === 'win') { x.fillStyle = '#6a4020'; x.fillRect(s.x - 8, s.y + s.h + 2, s.w + 16, 7); }
      if (s.bars) { x.fillStyle = '#2a2a2e'; for (let i = 1; i < 5; i++) x.fillRect(s.x + (s.w * i) / 5 - 2, s.y, 4, s.h); }
      if (s.kind === 'door' && s.id === 'salDoor') { // swinging saloon doors, pushed open
        x.fillStyle = '#7a4a28'; x.fillRect(s.x - 14, s.y + 30, 12, 46); x.fillRect(s.x + s.w + 2, s.y + 30, 12, 46);
      }
    });
  }
  function barrel(x, X, Y, w, h) {
    x.fillStyle = '#8a5428'; x.beginPath(); if (x.roundRect) x.roundRect(X, Y, w, h, 12); else x.rect(X, Y, w, h); x.fill();
    x.strokeStyle = '#4a2c14'; x.lineWidth = 3; x.stroke();
    x.fillStyle = '#3a3a3e'; x.fillRect(X, Y + h * 0.2, w, 5); x.fillRect(X, Y + h * 0.72, w, 5);
    x.strokeStyle = 'rgba(40,20,5,0.4)'; x.lineWidth = 1.5; x.beginPath();
    for (let i = 1; i < 4; i++) { x.moveTo(X + (w * i) / 4, Y + 3); x.lineTo(X + (w * i) / 4, Y + h - 3); }
    x.stroke();
  }
  function crate(x, X, Y, w, h) {
    x.fillStyle = '#b8864a'; x.fillRect(X, Y, w, h);
    x.strokeStyle = '#5a3a1a'; x.lineWidth = 4; x.strokeRect(X + 2, Y + 2, w - 4, h - 4);
    x.lineWidth = 3; x.beginPath(); x.moveTo(X + 4, Y + 4); x.lineTo(X + w - 4, Y + h - 4); x.moveTo(X + w - 4, Y + 4); x.lineTo(X + 4, Y + h - 4); x.stroke();
  }
  function drawCover(x, s) {
    if (s.id === 'barrels') { barrel(x, s.cx - 98, 518, 62, 84); barrel(x, s.cx - 31, s.top, 62, 90); barrel(x, s.cx + 36, 522, 62, 80); }
    else if (s.id === 'trough') {
      x.fillStyle = '#7a4a26'; x.fillRect(s.cx - 95, s.top, 190, s.bot - s.top);
      x.fillStyle = '#5a9ac0'; x.fillRect(s.cx - 88, s.top + 4, 176, 6);
      x.strokeStyle = '#4a2c14'; x.lineWidth = 3; x.strokeRect(s.cx - 95, s.top, 190, s.bot - s.top);
      x.fillStyle = '#4a2c14'; x.fillRect(s.cx - 90, s.bot - 4, 12, 8); x.fillRect(s.cx + 78, s.bot - 4, 12, 8);
    } else if (s.id === 'crates') { crate(x, s.cx - 92, s.top, 92, s.bot - s.top); crate(x, s.cx, s.top, 92, s.bot - s.top); crate(x, s.cx - 40, s.top - 52, 70, 54); }
  }

  // ---------- Canvas ----------
  const cv = $('field'), ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  function resize() {
    const w = cv.clientWidth, h = cv.clientHeight; // not getBoundingClientRect: that swaps width and height when turned
    if (!w || !h) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = w; H = h;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    if (G) draw();
  }
  window.addEventListener('resize', resize);

  // ---------- Game state ----------
  let G = null, raf = 0, resultsAt = 0, lastResult = null;

  function startGame() {
    ac(); // unlock sound on this press
    const turning = goLandscape();
    G = {
      t: 0, lastPerf: performance.now(), paused: false, ending: 0, over: false,
      C: cfgFor(speed), speed, livesOpt: lives, lives: lives || Infinity, len, total: LENGTHS[len].n,
      presented: 0, hits: 0, misses: 0, unplayed: 0, innocents: 0, jams: 0, react: 0, fastest: Infinity,
      targets: [], fx: [], texts: [], next: turning ? 1.7 : 0.7, jam: 0, flash: 0, shake: 0,
      lastSlot: null, lastFlinch: false, banner: { text: 'Get ready!', t: 0, dur: 1.8 },
      hitsSinceSay: 0,
    };
    show('play');
    resize();
    say(pick(SAY.start), true);
    sfx.bell();
    hud();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  function hud() {
    if (!G) return;
    $('hud-left').textContent = 'Baddies ' + (G.hits + G.misses) + '/' + G.total;
    $('hud-lives').textContent = G.livesOpt === 0 ? '♥ ∞' : (G.lives > 0 ? '♥'.repeat(G.lives) : '—');
    const s = liveScore();
    $('hud-avg').textContent = s === null ? '—' : fmtS(s);
  }
  const liveScore = () => (G.hits ? (G.react + MISS_PENALTY * (G.misses + G.unplayed)) / G.hits : null);

  // ----- Spawning -----
  function gap() { let g = rand(0.45, 1.5) * G.C.gap; if (chance(0.12)) g += rand(0.8, 1.8); return g; }
  function freeSlots(n, list) {
    const pool = (list || SLOTS).filter((s) => s !== G.lastSlot);
    const out = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    if (out.length) G.lastSlot = out[out.length - 1];
    return out;
  }
  // One cutout. Times below are seconds after it starts to pop up.
  function makeTarget(slot, look, role, o) {
    const C = G.C;
    o = o || {};
    const tr = {
      slot, figA: buildFigure(look), figB: o.lookB ? buildFigure(o.lookB) : null,
      roleA: role, roleB: o.roleB || null,
      born: G.t, t: 0, rise: 0, max: o.max || 1, riseDur: C.rise,
      dropAt: o.dropAt !== undefined ? o.dropAt : C.rise + C.up,
      spinAt: o.spinAt !== undefined ? o.spinAt : null, spinDur: C.spinDur,
      dir: o.dir || (chance(0.5) ? 1 : -1), slide: o.slide || null, behind: !!o.behind,
      bad: role === 'bad' || o.roleB === 'bad', hit: false, shot: false, missed: false,
    };
    tr.swapAt = tr.spinAt !== null ? tr.born + tr.spinAt + tr.spinDur / 2 : null;
    tr.visFrom = tr.born + SHOW_AT * tr.riseDur;
    tr.visTo = tr.born + tr.dropAt + (1 - SHOW_AT) * tr.riseDur;
    if (tr.slide) tr.visFrom = Math.max(tr.visFrom, tr.born + tr.slide.at + tr.slide.dur * 0.8);
    // when the baddie is first shootable (the reaction clock starts here) and when it has got away
    if (tr.bad) {
      tr.shownAt = tr.roleA === 'bad' ? tr.visFrom : tr.swapAt;
      tr.escapeAt = tr.roleA === 'bad' && tr.swapAt ? tr.swapAt : tr.visTo;
      G.presented++;
    }
    G.targets.push(tr);
    sfx.clack();
    return tr;
  }

  function spawnEvent() {
    const C = G.C, rem = G.total - G.presented;
    if (rem <= 0) return;
    G.next = gap();
    // fake pop-up (never two in a row)
    if (!G.lastFlinch && chance(C.pFlinch)) {
      G.lastFlinch = true;
      const s = freeSlots(1)[0];
      makeTarget(s, chance(0.5) ? baddieLook() : citizenLook(), 'good', { max: 0.3, dropAt: 0.3 * C.rise + 0.12 });
      G.next = rand(0.3, 0.9) * C.gap;
      return;
    }
    G.lastFlinch = false;
    const citizen = () => (chance(C.pLook) ? lookalikeLook(C) : citizenLook());
    if (chance(C.pInnocent)) {
      if (chance(C.pInnPair)) freeSlots(2).forEach((s) => makeTarget(s, citizen(), 'good'));
      else makeTarget(freeSlots(1)[0], citizen(), 'good');
      return;
    }
    // baddie events
    let r = Math.random();
    if (rem >= 2 && (r -= C.pPair) < 0) { freeSlots(2).forEach((s) => makeTarget(s, baddieLook(), 'bad')); return; }
    if ((r -= C.pSpinIn) < 0) {
      const hold = clamp(C.up * rand(0.45, 0.8), 0.3, 1.3), spinAt = C.rise + hold;
      makeTarget(freeSlots(1)[0], citizen(), 'good', { lookB: baddieLook(), roleB: 'bad', spinAt, dropAt: spinAt + C.spinDur + C.up });
      return;
    }
    if ((r -= C.pSpinOut) < 0) {
      const spinAt = C.rise + 0.6 * C.up - C.spinDur / 2;
      makeTarget(freeSlots(1)[0], baddieLook(), 'bad', { lookB: citizen(), roleB: 'good', spinAt, dropAt: spinAt + C.spinDur + 0.4 * C.up + 0.3 });
      return;
    }
    if ((r -= C.pHostage) < 0) {
      const s = freeSlots(1, FRONT)[0], hide = rand(0.5, 1.2) * (1 - 0.4 * C.k), slideDur = 0.18;
      const dropAt = C.rise + hide + slideDur + C.up, dir = chance(0.5) ? 1 : -1;
      makeTarget(s, baddieLook(), 'bad', { behind: true, dropAt, dir, slide: { at: C.rise + hide, dur: slideDur, from: 0.14 * dir, to: 0.62 * dir } });
      makeTarget(s, citizenLook(), 'good', { dropAt, dir: -dir, hostage: true });
      return;
    }
    makeTarget(freeSlots(1)[0], baddieLook(), 'bad');
  }

  // ----- Per-frame update -----
  function slideX(tr) {
    if (!tr.slide) return 0;
    const p = clamp((tr.t - tr.slide.at) / tr.slide.dur, 0, 1), e = p * p * (3 - 2 * p);
    return (tr.slide.from + (tr.slide.to - tr.slide.from) * e) * tr.slot.H;
  }
  function update(dt) {
    if (G.banner) { G.banner.t += dt; if (G.banner.t > G.banner.dur) G.banner = null; }
    if (G.jam > 0) G.jam = Math.max(0, G.jam - dt);
    G.flash = Math.max(0, G.flash - dt * 2.5);
    G.shake = Math.max(0, G.shake - dt * 2.6);
    G.boom = Math.max(0, (G.boom || 0) - dt * 5);

    for (const tr of G.targets) {
      tr.t += dt;
      const rate = 1 / tr.riseDur;
      if (tr.t < tr.dropAt) tr.rise = Math.min(tr.max, tr.rise + rate * dt);
      else tr.rise = Math.max(0, tr.rise - rate * dt * (tr.shot ? 0.35 : 1));
      if (tr.bad && !tr.hit && !tr.missed && G.t >= tr.escapeAt) {
        tr.missed = true; G.misses++;
        const p = targetPos(tr);
        floatText(p.x, p.y, 'MISSED +1s', '#ff5a4d', 34);
        sfx.miss(); say(pick(SAY.miss)); hud();
      }
    }
    G.targets = G.targets.filter((tr) => !tr.hit && !(tr.t >= tr.dropAt && tr.rise <= 0));

    for (const f of G.fx) {
      f.t += dt;
      if (f.vx !== undefined) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.g || 0) * dt; f.rot += (f.vr || 0) * dt; f.vx *= 0.99; }
    }
    G.fx = G.fx.filter((f) => f.t < f.life);
    for (const tx of G.texts) tx.t += dt;
    G.texts = G.texts.filter((tx) => tx.t < tx.dur);

    if (G.ending) {
      G.ending -= dt;
      if (G.ending <= 0) finish();
      return;
    }
    if (G.targets.length === 0) {
      if (G.presented >= G.total) { G.ending = 1.0; return; }
      if (!G.banner) { G.next -= dt; if (G.next <= 0) spawnEvent(); }
    }
  }

  // ----- Effects -----
  function targetPos(tr) {
    const s = tr.slot;
    return { x: (s.cx || 0) + slideX(tr), y: s.upY - s.H * 0.62 * tr.figA.scale };
  }
  function floatText(x, y, text, color, size) { G.texts.push({ x: clamp(x, 150, VW - 150), y: clamp(y, 60, VH - 40), text, color, size, t: 0, dur: 0.9 }); }
  function explode(x, y, scale) {
    const fx = G.fx, conf = ['#ff4d4d', '#ffd23f', '#4dd2ff', '#7dff6a', '#ff7de9', '#ffffff'];
    // big rolling smoke (drawn underneath everything else)
    for (let i = 0; i < 12; i++) fx.push({ kind: 'smoke', x: x + rand(-50, 50) * scale, y: y + rand(-40, 40) * scale, vx: rand(-60, 60), vy: rand(-110, -40), r: rand(30, 60) * scale, t: 0, life: rand(1.2, 1.8) });
    // cartoon starburst
    const spikes = [];
    for (let i = 0; i < 16; i++) spikes.push(i % 2 ? rand(0.45, 0.6) : rand(0.85, 1.15));
    fx.push({ kind: 'burst', x, y, r: 230 * scale, spikes, rot: rand(0, 1), t: 0, life: 0.42 });
    fx.push({ kind: 'flash', x, y, t: 0, life: 0.45, r: 190 * scale });
    fx.push({ kind: 'ring', x, y, t: 0, life: 0.5, r: 340 * scale });
    // fireballs
    for (let i = 0; i < 12; i++) {
      const a = rand(0, Math.PI * 2), v = rand(90, 320) * scale;
      fx.push({ kind: 'fire', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, g: -80, r: rand(22, 48) * scale, t: 0, life: rand(0.45, 0.8) });
    }
    // cardboard shards
    for (let i = 0; i < 40; i++) {
      const a = rand(0, Math.PI * 2), v = rand(250, 950) * scale;
      fx.push({ kind: 'shard', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 220, g: 1100, rot: rand(0, 6), vr: rand(-18, 18), w: rand(10, 28) * scale, h: rand(8, 18) * scale, t: 0, life: rand(0.9, 1.4) });
    }
    // confetti
    for (let i = 0; i < 70; i++) {
      const a = rand(0, Math.PI * 2), v = rand(150, 720) * scale;
      fx.push({ kind: 'conf', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 240, g: 520, rot: rand(0, 6), vr: rand(-20, 20), w: 8 * scale, h: 4.5 * scale, c: pick(conf), t: 0, life: rand(1.0, 1.7) });
    }
    G.boom = 1;      // whole-screen flash
    G.shake = 1.3;   // screen shake
  }

  // ----- The button -----
  function gamePress(perfNow) {
    if (!G || G.paused || G.ending || G.over) return;
    if (G.t < 0.6) return; // ignore the press that started the game
    const pt = G.t + clamp((perfNow - G.lastPerf) / 1000, 0, 0.05); // exact game time of the press
    if (G.jam > 0) { sfx.click(); return; }
    sfx.shot();
    const bads = [], goods = [];
    for (const tr of G.targets) {
      if (tr.hit || tr.shot) continue;
      if (pt < tr.visFrom || pt > tr.visTo || tr.max < SHOW_AT) continue;
      const role = tr.swapAt && pt >= tr.swapAt ? tr.roleB : tr.roleA;
      if (role === 'bad') { if (!tr.missed) bads.push(tr); }
      else goods.push(tr);
    }
    if (bads.length) bads.forEach((tr) => hitBaddie(tr, pt));
    else if (goods.length) shootCitizen(goods[goods.length - 1]);
    else jamGun();
  }
  function hitBaddie(tr, pt) {
    const rt = Math.max(0, pt - tr.shownAt);
    tr.hit = true;
    G.hits++; G.react += rt; G.fastest = Math.min(G.fastest, rt);
    const p = targetPos(tr), sc = tr.slot.H / 120;
    explode(p.x, p.y, sc);
    floatText(p.x, p.y - tr.slot.H * 0.25, fmtS(rt), rt < 0.3 ? '#7dff6a' : rt < 0.5 ? '#ffd23f' : '#ffffff', 44);
    sfx.boom();
    G.hitsSinceSay++;
    if (rt < 0.3) say(pick(SAY.fast));
    else if (rt > 1.0) say(pick(SAY.slow));
    else if (G.hitsSinceSay >= 3) { say(pick(SAY.good)); G.hitsSinceSay = 0; }
    hud();
  }
  function shootCitizen(tr) {
    tr.shot = true;
    tr.dropAt = Math.min(tr.dropAt, tr.t + 0.15);
    G.innocents++;
    if (G.livesOpt !== 0) G.lives--;
    const p = targetPos(tr);
    floatText(p.x, p.y, G.livesOpt !== 0 ? 'CITIZEN! −1 life' : 'CITIZEN!', '#ff5a4d', 36);
    G.flash = 1; sfx.ouch();
    const fig = tr.swapAt && G.t >= tr.swapAt ? tr.figB : tr.figA;
    const hostage = G.targets.some((o) => o !== tr && o.slot === tr.slot && o.slide);
    say(hostage ? SAY.hostage : (fig.L.who === 'sheriff' ? SAY.item.sheriff : (SAY.item[fig.L.hold] || SAY.item.none)), true);
    hud();
    if (G.livesOpt !== 0 && G.lives <= 0) G.ending = 1.4;
  }
  function jamGun() {
    G.jam = JAM_TIME; G.jams++;
    floatText(VW / 2, 120, 'JAMMED!', '#ffd23f', 54);
    sfx.jam(); say(pick(SAY.jam), true);
  }

  // ----- Drawing -----
  function drawTarget(x, tr) {
    const s = tr.slot;
    let sx = 1, fig = tr.figA;
    if (tr.spinAt !== null && tr.t >= tr.spinAt) {
      const p = clamp((tr.t - tr.spinAt) / tr.spinDur, 0, 1);
      sx = Math.max(0.04, Math.abs(Math.cos(Math.PI * p)));
      if (p >= 0.5) fig = tr.figB;
    }
    const e = 1 - Math.pow(1 - tr.rise, 2); // ease out
    const y = s.upY + (1 - e) * s.H * 1.05;
    drawFigure(x, fig, (s.cx || 0) + slideX(tr), y, s.H, sx, tr.dir, tr.shot);
  }
  function drawSlot(x, s) {
    const list = G.targets.filter((tr) => tr.slot === s);
    if (!list.length) return;
    list.sort((a, b) => (b.behind ? 1 : 0) - (a.behind ? 1 : 0));
    x.save();
    x.beginPath(); x.rect(s.clip[0], s.clip[1], s.clip[2], s.clip[3]); x.clip();
    list.forEach((tr) => drawTarget(x, tr));
    x.restore();
  }
  function draw() {
    if (!W) return;
    const s = Math.min(W / VW, H / VH), ox = (W - VW * s) / 2, oy = (H - VH * s) / 2;
    let shx = 0, shy = 0;
    if (G && G.shake > 0) { shx = rand(-14, 14) * G.shake; shy = rand(-14, 14) * G.shake; }
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (ox + shx * s), dpr * (oy + shy * s));
    drawBack(ctx);
    if (G) SLOTS.forEach((sl) => { if (sl.kind !== 'front') drawSlot(ctx, sl); });
    drawFrames(ctx);
    FRONT.forEach((sl) => { if (G) drawSlot(ctx, sl); drawCover(ctx, sl); });
    if (!G) return;
    // effects
    for (const f of G.fx) {
      const k = f.t / f.life;
      if (f.kind === 'flash') {
        const r = f.r * (0.4 + k);
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
        g.addColorStop(0, 'rgba(255,255,220,' + (1 - k) + ')'); g.addColorStop(0.4, 'rgba(255,190,60,' + (0.9 * (1 - k)) + ')'); g.addColorStop(1, 'rgba(255,90,20,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, Math.PI * 2); ctx.fill();
      } else if (f.kind === 'burst') {
        const r = f.r * (0.25 + 0.75 * Math.sqrt(k));
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot + k * 0.4); ctx.globalAlpha = 1 - k * k;
        ctx.beginPath();
        f.spikes.forEach((m, i) => { const a = (i / f.spikes.length) * Math.PI * 2; ctx.lineTo(Math.cos(a) * r * m, Math.sin(a) * r * m); });
        ctx.closePath(); ctx.fillStyle = '#ff7a1a'; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = '#c8321a'; ctx.stroke();
        ctx.scale(0.62, 0.62); ctx.fillStyle = '#ffe14d'; ctx.fill();
        ctx.restore(); ctx.globalAlpha = 1;
      } else if (f.kind === 'ring') {
        ctx.strokeStyle = 'rgba(255,250,230,' + (1 - k) * 0.9 + ')'; ctx.lineWidth = 18 * (1 - k) + 1;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.15 + 0.85 * Math.sqrt(k)), 0, Math.PI * 2); ctx.stroke();
      } else if (f.kind === 'fire') {
        const r = f.r * (0.6 + k * 0.9);
        ctx.fillStyle = k < 0.35 ? 'rgba(255,230,90,' + (1 - k) + ')' : k < 0.7 ? 'rgba(255,120,30,' + (1 - k) + ')' : 'rgba(150,40,20,' + (1 - k) + ')';
        ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, Math.PI * 2); ctx.fill();
      } else if (f.kind === 'smoke') {
        ctx.fillStyle = 'rgba(90,80,70,' + 0.45 * (1 - k) + ')'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 + k), 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.globalAlpha = Math.min(1, (1 - k) * 2);
        if (f.kind === 'shard') { ctx.fillStyle = CARD; ctx.strokeStyle = CARD_EDGE; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-f.w / 2, -f.h / 2); ctx.lineTo(f.w / 2, -f.h / 3); ctx.lineTo(f.w / 3, f.h / 2); ctx.lineTo(-f.w / 2, f.h / 3); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        else { ctx.fillStyle = f.c; ctx.fillRect(-f.w / 2, -f.h / 2, f.w, f.h); }
        ctx.restore();
      }
    }
    // floating texts (reaction times etc.)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const tx of G.texts) {
      const k = tx.t / tx.dur, pop = tx.t < 0.08 ? 1.5 - (tx.t / 0.08) * 0.5 : 1;
      ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      ctx.font = '900 ' + Math.round(tx.size * pop) + 'px system-ui, sans-serif';
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(30,15,5,0.9)'; ctx.lineJoin = 'round';
      const y = tx.y - k * 30;
      ctx.strokeText(tx.text, tx.x, y); ctx.fillStyle = tx.color; ctx.fillText(tx.text, tx.x, y);
      ctx.globalAlpha = 1;
    }
    // jammed gun
    if (G.jam > 0) {
      ctx.fillStyle = 'rgba(60,50,40,' + 0.25 * (G.jam / JAM_TIME) + ')'; ctx.fillRect(-1500, -1500, 4000, 4000);
    }
    // white flash for explosions
    if (G.boom > 0) { ctx.fillStyle = 'rgba(255,245,215,' + 0.45 * G.boom + ')'; ctx.fillRect(-1500, -1500, 4000, 4000); }
    // red flash after shooting a citizen
    if (G.flash > 0) { ctx.fillStyle = 'rgba(255,40,30,' + 0.3 * G.flash + ')'; ctx.fillRect(-1500, -1500, 4000, 4000); }
    // banner
    if (G.banner) {
      const b = G.banner, a = b.t < 0.2 ? b.t / 0.2 : b.t > b.dur - 0.3 ? (b.dur - b.t) / 0.3 : 1;
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.fillStyle = 'rgba(40,22,10,0.75)'; ctx.fillRect(250, 240, 500, 110);
      ctx.font = 'bold 60px Georgia, serif'; ctx.fillStyle = '#ffc23d'; ctx.fillText(b.text, VW / 2, 296);
      ctx.globalAlpha = 1;
    }
  }

  function loop(now) {
    if (!G) return;
    const dt = Math.min(0.05, Math.max(0, (now - G.lastPerf) / 1000));
    G.lastPerf = now;
    if (!G.paused) { G.t += dt; update(dt); }
    if (!G) return; // finish() may have ended the game
    draw();
    raf = requestAnimationFrame(loop);
  }

  // ----- Pause -----
  function pause() {
    if (!G || G.paused || G.ending || screen !== 'play') return;
    G.paused = true;
    // take down whatever is up; unshot baddies come back later, so pausing never helps or hurts
    G.targets.forEach((tr) => { if (tr.bad && !tr.hit && !tr.missed) G.presented--; });
    G.targets = [];
    G.jam = 0;
    G.next = 1.2;
    $('pause').hidden = false;
  }
  function resume() {
    if (!G || !G.paused) return;
    G.paused = false;
    G.lastPerf = performance.now();
    G.banner = { text: 'Ready...', t: 0, dur: 1.0 };
    say(SAY.ready, true);
    $('pause').hidden = true;
  }
  $('btn-pause').onclick = pause;
  $('btn-resume').onclick = resume;
  $('btn-quit').onclick = () => { $('pause').hidden = true; G = null; cancelAnimationFrame(raf); showMenu(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  // ----- Results -----
  function verdict(score) {
    if (score === null) return 'No score. Back to the stables with you.';
    if (score < 0.35) return 'Fastest hands in Dusty Gulch. You can have my hat.';
    if (score < 0.5) return 'You\'ll make a fine ranger, recruit.';
    if (score < 0.8) return 'Decent. Keep practisin\'.';
    if (score < 1.2) return 'My granny shoots faster, and she\'s cardboard.';
    return 'The baddies sent you a thank-you card.';
  }
  function finish() {
    const g = G;
    g.over = true;
    g.unplayed = Math.max(0, g.total - g.hits - g.misses); // out of lives: the rest count as got away
    const score = g.hits ? (g.react + MISS_PENALTY * (g.misses + g.unplayed)) / g.hits : null;
    const best = getBest();
    const isBest = score !== null && (best === null || score < best);
    if (isBest) store.set(bestKey(), String(score));
    lastResult = { score, speed: g.speed, rank: speedName(g.speed), len: LENGTHS[g.len].label, total: g.total, livesOpt: g.livesOpt, hits: g.hits, misses: g.misses + g.unplayed, innocents: g.innocents, fastest: g.fastest };
    const outOfLives = g.livesOpt !== 0 && g.lives <= 0;
    $('res-title').textContent = outOfLives ? 'Out of lives!' : 'Training complete!';
    $('res-score').textContent = score === null ? 'No score' : fmtS(score);
    $('res-setting').textContent = 'Speed ' + g.speed + ' (' + speedName(g.speed) + ') · ' + LENGTHS[g.len].label + ' (' + g.total + ' baddies) · ' + livesLabel(g.livesOpt);
    $('res-verdict').textContent = '🤠 "' + verdict(score) + '"';
    $('res-hits').textContent = g.hits + ' / ' + g.total;
    $('res-miss').textContent = g.misses;
    $('res-unplayed').textContent = g.unplayed;
    $('row-unplayed').hidden = g.unplayed === 0;
    $('res-inn').textContent = g.innocents;
    $('res-jams').textContent = g.jams;
    $('res-fast').textContent = isFinite(g.fastest) ? fmtS(g.fastest) : '—';
    const nb = isBest ? score : best;
    $('res-best').textContent = nb ? fmtS(nb) : '—';
    $('res-newbest').hidden = !isBest;
    $('btn-share').hidden = score === null;
    G = null;
    cancelAnimationFrame(raf);
    resultsAt = performance.now();
    show('results');
    if (isBest) sfx.chime();
  }
  $('btn-again').onclick = startGame;
  $('btn-to-menu').onclick = showMenu;
  $('btn-share').onclick = shareCard;

  // ----- Share card (portrait, for WhatsApp) -----
  function shareCard() {
    const r = lastResult;
    if (!r || r.score === null) return;
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1350;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 1350);
    g.addColorStop(0, '#e9874f'); g.addColorStop(0.45, '#fde1a9'); g.addColorStop(0.45, '#c98d55'); g.addColorStop(1, '#8a5a32');
    x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
    x.fillStyle = 'rgba(255,243,196,0.9)'; x.beginPath(); x.arc(860, 170, 80, 0, Math.PI * 2); x.fill();
    // wanted-poster board
    x.fillStyle = '#f0dcb0'; x.strokeStyle = '#5a3a1a'; x.lineWidth = 10;
    x.beginPath(); if (x.roundRect) x.roundRect(90, 90, 900, 1170, 24); else x.rect(90, 90, 900, 1170); x.fill(); x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = '#3a2414'; x.font = 'bold 96px Georgia, serif'; x.fillText('RANGER RANGE', 540, 210);
    x.font = 'italic 40px Georgia, serif'; x.fillStyle = '#6a4424'; x.fillText('Dusty Gulch Ranger Training', 540, 265);
    // a blasted baddie cutout
    const fig = buildFigure(Object.assign(baddieLook(), { hold: 'pistol', bandana: '#b3262a', hatC: '#1d1a18' }));
    drawFigure(x, fig, 540, 640, 330, 1, 1, false, true);
    x.fillStyle = 'rgba(255,190,60,0.85)';
    x.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, rr = i % 2 ? 26 : 52; x.lineTo(560 + Math.cos(a) * rr, 450 + Math.sin(a) * rr); } x.closePath(); x.fill();
    x.fillStyle = '#3a2414'; x.font = '44px system-ui, sans-serif'; x.fillText('My average draw:', 540, 730);
    x.fillStyle = '#b3262a'; x.font = '900 190px system-ui, sans-serif'; x.fillText(fmtS(r.score), 540, 900);
    x.fillStyle = '#3a2414'; x.font = 'bold 58px Georgia, serif'; x.fillText('Speed ' + r.speed + ' · ' + r.rank, 540, 990);
    x.font = '40px system-ui, sans-serif';
    x.fillText(r.len + ' game (' + r.total + ' baddies) · ' + livesLabel(r.livesOpt), 540, 1055);
    x.fillText(r.hits + ' hit · ' + r.misses + ' got away · ' + r.innocents + (r.innocents === 1 ? ' citizen' : ' citizens') + ' shot', 540, 1110);
    x.fillStyle = '#b3262a'; x.font = 'bold 50px Georgia, serif'; x.fillText('Can you draw faster?', 540, 1185);
    x.fillStyle = '#f0dcb0'; x.font = '36px system-ui, sans-serif'; x.fillText('The Spectrum Tech Engine', 540, 1315);
    const msg = 'My average draw on Ranger Range is ' + fmtS(r.score) + ' at Speed ' + r.speed + ' (' + r.rank + ')! Can you draw faster?';
    c.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], 'ranger-range-score.png', { type: 'image/png' });
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: msg }); return; }
      } catch (e) { if (e && e.name === 'AbortError') return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = file.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  }

  // ---------- One-button input ----------
  function onPress(perfNow) {
    if (G && G.paused) { resume(); return; }
    switch (screen) {
      case 'menu': startGame(); break;
      case 'play': gamePress(perfNow); break;
      case 'results': if (performance.now() - resultsAt > 1500) startGame(); break; // no accidental instant restart
      default: break;
    }
  }
  window.addEventListener('keydown', (e) => {
    const now = performance.now();
    const t = e.target;
    if (t && (t.tagName === 'INPUT' && t.type !== 'range' || t.tagName === 'TEXTAREA')) return; // typing (e.g. the owner code box)
    if (screen === 'setup' && listening) { e.preventDefault(); if (!e.repeat) captureKey(e); return; }
    if (isBound(e)) {
      e.preventDefault();
      if (e.repeat) return; // holding the button = one press
      onPress(now);
      return;
    }
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat && G) {
      e.preventDefault();
      if (G.paused) resume(); else pause();
    }
  });
  window.addEventListener('keyup', (e) => { if (isBound(e) && screen !== 'setup') e.preventDefault(); });
  cv.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    onPress(performance.now());
  });

  // Hooks for testing in the browser console (harmless for players).
  window.RR = {
    state: () => G, cfgFor, upTime,
    // Draw a big line-up of cutouts on the field (for checking faces).
    lineup() {
      if (G) G.paused = true;
      cancelAnimationFrame(raf);
      const x = ctx, C = cfgFor(10);
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.fillStyle = '#fde1a9'; x.fillRect(0, 0, W, H);
      const looks = [baddieLook(), lookalikeLook(C), lookalikeLook(C), citizenLook(), citizenLook(), citizenLook(),
        Object.assign(baddieLook(), { bandana: null }), lookalikeLook(C), citizenLook(), citizenLook()];
      looks.forEach((L, i) => drawFigure(x, buildFigure(L), (W / 5) * ((i % 5) + 0.5), (H / 2) * (Math.floor(i / 5) + 1) - 10, H / 2 - 30, 1, 1, false, true));
    },
    // Freeze the game with a cutout standing in every spot (for checking the drawings).
    demo() {
      if (!G) return;
      G.targets = [];
      const C = G.C;
      SLOTS.forEach((s, i) => {
        const look = i % 3 === 0 ? baddieLook() : i % 3 === 1 ? citizenLook() : lookalikeLook(C);
        const tr = makeTarget(s, look, 'good', { dropAt: 999 });
        tr.rise = 1; tr.t = 1;
      });
      G.presented = 0;
      G.paused = true;
      draw();
    },
  };

  // ---------- Start up ----------
  if (learnedKey || store.get('skipSetup')) showMenu(); else startSetup();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
})();
