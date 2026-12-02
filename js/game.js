/* ============================================================
 * game.js — Canvas 钓鱼游戏核心
 * 关键修复：
 *  bug1 鱼重叠命中判定 → 按 zIndex 从高到低取最上层目标（见 detectFish）
 *  bug2 单词无读音     → speak() 用 speechSynthesis 朗读（见 speak）
 * 另含：蓄力甩竿、本地难度自适应、道具效果、Web Audio 合成音效。
 * ============================================================ */
(function (global) {
  'use strict';

  var canvas = null, ctx = null;
  var W = 0, H = 0, dpr = 1;
  var rafId = null, lastTs = 0, uiTick = 0;
  var S = null;                 // 当前游戏状态
  var cb = {};                  // 回调集合
  var audioCtx = null;
  var charging = false, chargeStart = 0;
  var aim = { x: 0, y: 0 };

  /* ---------------- 工具 ---------------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------------- 音效（Web Audio 合成，无素材） ---------------- */
  function ensureAudio() {
    if (!audioCtx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }

  function tone(freq, dur, type, vol) {
    if (!audioCtx) return;
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(vol || 0.12, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  }

  function sfxCorrect() {
    tone(784, 0.12, 'sine', 0.13);
    setTimeout(function () { tone(1047, 0.18, 'sine', 0.12); }, 110);
    setTimeout(function () { tone(1319, 0.22, 'sine', 0.1); }, 220);
  }
  function sfxWrong() { tone(180, 0.35, 'sawtooth', 0.14); }
  function sfxCast() { tone(420, 0.1, 'triangle', 0.08); }
  function sfxBuy() { tone(660, 0.08, 'square', 0.08); setTimeout(function () { tone(990, 0.12, 'square', 0.07); }, 80); }

  /* ---------------- bug2 修复：TTS 发音 ---------------- */
  function speak(word) {
    if (!global.speechSynthesis) {
      cb.onToast && cb.onToast('当前浏览器不支持语音朗读');
      return false;
    }
    try {
      global.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(word);
      u.lang = 'en-US';
      u.rate = 0.82;
      u.pitch = 1.05;
      u.volume = 1;
      global.speechSynthesis.speak(u);
      return true;
    } catch (e) {
      cb.onToast && cb.onToast('语音朗读失败：' + e.message);
      return false;
    }
  }

  /* ---------------- 画布尺寸 ---------------- */
  function resize() {
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    W = Math.max(320, rect.width);
    H = Math.max(360, rect.height);
    dpr = global.devicePixelRatio || 1;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* ---------------- 鱼群 ---------------- */
  function makeFish(word, isTarget, theme) {
    return {
      word: word,
      isTarget: !!isTarget,
      x: 0, y: 0,
      vx: (Math.random() < 0.5 ? -1 : 1) * rand(0.6, 1.2),
      vy: rand(-0.25, 0.25),
      r: rand(24, 32),
      color: pick(theme.fishColors),
      zIndex: 0,
      phase: rand(0, Math.PI * 2),
      caught: false,
      wiggle: rand(0, Math.PI * 2)
    };
  }

  function spawnQuestion() {
    if (!S) return;
    var lv = S.theme;
    var pool = [];
    lv.vocabLevels.forEach(function (n) {
      pool = pool.concat(global.Vocab.byLevel(n));
    });
    var correct = pick(pool);
    var guard = 0;
    while (S.lastWord && correct.w === S.lastWord && pool.length > 1 && guard++ < 20) {
      correct = pick(pool);
    }
    S.lastWord = correct.w;
    S.current = correct;

    var fishCount = Math.min(9, S.params.targetCount + Math.max(0, S.params.distractorCount - 2));
    var fishes = [];
    fishes.push(makeFish(correct.w, true, lv));
    var used = { correct: true };
    for (var i = 1; i < fishCount; i++) {
      var d = pick(pool);
      var key = d.w;
      if (key === correct.w && pool.length > 1) {
        var alt = pool.filter(function (v) { return v.w !== correct.w; });
        d = pick(alt);
        key = d.w;
      }
      fishes.push(makeFish(d.w, false, lv));
    }
    shuffle(fishes);

    var rows = Math.max(2, Math.ceil(fishCount / 3));
    fishes.forEach(function (f, i) {
      var col = i % 3;
      var row = Math.floor(i / 3);
      f.x = W * (0.18 + col * 0.32) + rand(-20, 20);
      f.y = H * (0.55 + (row / rows) * 0.3) + rand(-12, 12);
      f.zIndex = f.y;
      f.vx = (Math.random() < 0.5 ? -1 : 1) * rand(0.5, 1.1) * S.params.speed;
      f.vy = rand(-0.2, 0.2) * S.params.speed;
    });
    S.fishes = fishes;

    cb.onQuestion && cb.onQuestion(correct.zh, correct.w);
    // 自动朗读中文提示对应的英文单词
    if (S.autoSpeak) speak(correct.w);
  }

  /* ---------------- 命中判定（bug1 修复核心） ----------------
   * 原来：遍历鱼群取第一个碰撞的鱼 → 两条鱼重叠时会钓到"下面那条"。
   * 现在：按 zIndex（=绘制顺序，y 越大越靠前）从高到低遍历，
   *       取第一个碰撞的鱼，即玩家视觉上"最上面、最想钓"的那条。
   */
  function detectFish(x, y) {
    if (!S || !S.fishes) return null;
    var sorted = S.fishes.slice().sort(function (a, b) { return b.zIndex - a.zIndex; });
    for (var i = 0; i < sorted.length; i++) {
      var f = sorted[i];
      if (f.caught) continue;
      if (dist(f.x, f.y, x, y) <= f.r + 14) return f;
    }
    return null;
  }

  /* ---------------- 结算一次钓取 ---------------- */
  function resolveCatch(fish) {
    if (!S || S.finished) return;
    S.answered++;
    if (fish.isTarget) {
      S.correct++;
      S.combo++;
      S.maxCombo = Math.max(S.maxCombo, S.combo);
      var coin = 10 + Math.min(S.combo - 1, 5) * 2;
      if (S.effect.double) coin *= 2;
      S.coinsEarned += coin;
      global.Shop.addCoins(coin);
      S.score += 100 + S.combo * 10;
      sfxCorrect();
      speak(fish.word);
      cb.onWordCaught && cb.onWordCaught(fish.word);
      cb.onToast && cb.onToast('答对！+' + coin + ' 金币  🎯');
    } else {
      S.combo = 0;
      if (S.effect.shield) {
        S.effect.shield = false;
        cb.onToast && cb.onToast('护盾抵挡了一次失误！');
        tone(520, 0.18, 'triangle', 0.12);
      } else {
        S.lives--;
        sfxWrong();
        cb.onToast && cb.onToast('钓错了！剩余生命 ' + S.lives);
      }
    }
    emitUpdate();
    if (S.lives <= 0 || S.timeLeft <= 0) {
      finish();
    } else {
      S.transition = 0.45;
    }
  }

  /* ---------------- 鱼钩 ---------------- */
  function launchHook(x, y, power) {
    if (!S || S.finished || S.hook.state !== 'idle') return;
    sfxCast();
    S.hook.state = 'flying';
    S.hook.x = W / 2;
    S.hook.y = H - 6;
    S.hook.tx = clamp(x, 20, W - 20);
    S.hook.ty = clamp(y, 20, H - 20);
    S.hook.power = power;
    S.hook.caught = null;
  }

  function updateHook(dt) {
    var h = S.hook;
    if (h.state === 'flying') {
      var dx = h.tx - h.x, dy = h.ty - h.y;
      var d = Math.hypot(dx, dy);
      var step = (7 + h.power * 0.16) * dt / 16;
      if (d <= step) {
        h.x = h.tx; h.y = h.ty;
        var f = detectFish(h.x, h.y);
        if (f) { h.caught = f; f.caught = true; }
        h.state = 'retracting';
      } else {
        h.x += dx / d * step;
        h.y += dy / d * step;
        var hit = detectFish(h.x, h.y);
        if (hit) { h.caught = hit; hit.caught = true; h.state = 'retracting'; }
      }
    } else if (h.state === 'retracting') {
      if (h.caught) { h.caught.x = h.x; h.caught.y = h.y; }
      var rx = W / 2 - h.x, ry = (H - 6) - h.y;
      var rd = Math.hypot(rx, ry);
      var rstep = (10 + (100 - h.power) * 0.04) * dt / 16;
      if (rd <= rstep) {
        h.state = 'idle';
        h.x = W / 2; h.y = H - 6;
        if (h.caught) {
          var caught = h.caught;
          h.caught = null;
          resolveCatch(caught);
        }
      } else {
        h.x += rx / rd * rstep;
        h.y += ry / rd * rstep;
      }
    }
  }

  /* ---------------- 绘制 ---------------- */
  function drawBackground() {
    var lv = S.theme;
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, lv.sky[0]);
    g.addColorStop(0.38, lv.sky[1]);
    g.addColorStop(0.38, lv.sea[0]);
    g.addColorStop(1, lv.sea[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 水面波纹
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var x = 0; x <= W; x += 8) {
      var y = H * 0.38 + Math.sin(x / 30 + performance.now() / 600) * 4;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 气泡
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    for (var i = 0; i < 14; i++) {
      var bx = (i * 97 + performance.now() * 0.02 * (i % 3 + 1)) % W;
      var by = H - ((performance.now() * 0.03 * (i % 4 + 1) + i * 63) % (H * 0.6));
      ctx.beginPath();
      ctx.arc(bx, by, 2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFish(f, now) {
    if (f.caught) return;
    var dir = f.vx >= 0 ? 1 : -1;
    var bob = Math.sin(now / 400 + f.phase) * 3;
    var r = f.r;
    var hinted = S.effect.hintUntil > now && f.isTarget;

    ctx.save();
    ctx.translate(f.x, f.y + bob);
    ctx.scale(dir, 1);

    if (hinted) {
      ctx.shadowColor = '#FFD700';
      ctx.shadowBlur = 22;
    }

    // 尾巴
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, 0);
    ctx.lineTo(-r * 1.5, -r * 0.6 + Math.sin(now / 150 + f.wiggle) * 4);
    ctx.lineTo(-r * 1.5, r * 0.6 + Math.sin(now / 150 + f.wiggle) * 4);
    ctx.closePath();
    ctx.fill();

    // 身体
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    // 高光
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.25, -r * 0.25, r * 0.35, r * 0.18, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // 眼睛
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(r * 0.45, -r * 0.12, r * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(r * 0.49, -r * 0.12, r * 0.08, 0, Math.PI * 2); ctx.fill();

    ctx.restore();

    // 单词标签（不随鱼翻转）
    ctx.save();
    ctx.translate(f.x, f.y + bob);
    ctx.font = 'bold ' + Math.max(12, Math.round(r * 0.52)) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var label = f.word.length > 9 ? f.word.slice(0, 8) + '…' : f.word;
    var tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-tw / 2 - 6, -11, tw + 12, 22, 8) : ctx.rect(-tw / 2 - 6, -11, tw + 12, 22);
    ctx.fill();
    ctx.fillStyle = hinted ? '#FFD700' : '#fff';
    ctx.fillText(label, 0, 1);
    ctx.restore();
  }

  function drawHook() {
    var h = S.hook;
    if (h.state === 'idle') return;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2, H - 6);
    ctx.lineTo(h.x, h.y);
    ctx.stroke();
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.arc(h.x, h.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8d6e00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(h.x, h.y, 7, -Math.PI * 0.85, Math.PI * 0.15);
    ctx.stroke();
  }

  function drawCharge() {
    if (!charging) return;
    var power = Math.min(100, (performance.now() - chargeStart) / 12);
    ctx.save();
    ctx.translate(aim.x, aim.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = power > 80 ? '#ff5252' : '#ffd54f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * power / 100);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(Math.round(power) + '%', 0, 1);
    ctx.restore();
  }

  function render(now) {
    drawBackground();
    if (!S) return;
    var sorted = S.fishes.slice().sort(function (a, b) { return a.zIndex - b.zIndex; });
    sorted.forEach(function (f) { drawFish(f, now); });
    drawHook();
    drawCharge();
  }

  /* ---------------- 主循环 ---------------- */
  function loop(ts) {
    if (!S || S.paused || S.finished) { rafId = null; return; }
    var dt = Math.min(50, ts - lastTs || 16);
    lastTs = ts;
    var now = performance.now();

    if (S.transition > 0) {
      S.transition -= dt / 1000;
      if (S.transition <= 0) spawnQuestion();
    }

    if (now >= S.effect.freezeUntil) {
      S.timeLeft -= dt / 1000;
      if (S.timeLeft <= 0) { S.timeLeft = 0; finish(); }
    }

    var speed = S.params.speed;
    S.fishes.forEach(function (f) {
      if (f.caught) return;
      f.x += f.vx * speed * dt / 16;
      f.y += f.vy * speed * dt / 16 + Math.sin(now / 300 + f.phase) * 0.25;
      if (f.x < f.r + 6) { f.x = f.r + 6; f.vx = Math.abs(f.vx); }
      if (f.x > W - f.r - 6) { f.x = W - f.r - 6; f.vx = -Math.abs(f.vx); }
      if (f.y < H * 0.42) { f.y = H * 0.42; f.vy = Math.abs(f.vy); }
      if (f.y > H - f.r - 20) { f.y = H - f.r - 20; f.vy = -Math.abs(f.vy); }
      f.zIndex = f.y;
    });

    updateHook(dt);
    render(now);

    uiTick += dt;
    if (uiTick > 200) { uiTick = 0; emitUpdate(); }

    if (!S.finished) rafId = requestAnimationFrame(loop);
  }

  function emitUpdate() {
    if (!S) return;
    cb.onUpdate && cb.onUpdate({
      lives: S.lives,
      time: Math.ceil(S.timeLeft),
      score: S.score,
      coins: global.Shop.getCoins(),
      coinsEarned: S.coinsEarned,
      combo: S.combo,
      correct: S.correct,
      answered: S.answered,
      level: S.theme.id
    });
  }

  function finish() {
    if (!S || S.finished) return;
    S.finished = true;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    var stars = global.Themes.calcStars(S.levelIndex, S.correct);
    var passed = S.correct >= S.theme.passScore;
    cb.onFinish && cb.onFinish({
      levelId: S.theme.id,
      levelIndex: S.levelIndex,
      stars: stars,
      passed: passed,
      correct: S.correct,
      answered: S.answered,
      score: S.score,
      coinsEarned: S.coinsEarned,
      maxCombo: S.maxCombo,
      timeUp: S.timeLeft <= 0
    });
  }

  /* ---------------- 对外 API ---------------- */
  var Game = {
    init: function (el, callbacks) {
      canvas = el;
      ctx = canvas.getContext('2d');
      cb = callbacks || {};
      resize();

      canvas.addEventListener('pointerdown', function (e) {
        ensureAudio();
        if (!S || S.paused || S.finished || S.hook.state !== 'idle') return;
        var rect = canvas.getBoundingClientRect();
        aim.x = e.clientX - rect.left;
        aim.y = e.clientY - rect.top;
        charging = true;
        chargeStart = performance.now();
        canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
      });
      canvas.addEventListener('pointermove', function (e) {
        if (!charging) return;
        var rect = canvas.getBoundingClientRect();
        aim.x = e.clientX - rect.left;
        aim.y = e.clientY - rect.top;
      });
      canvas.addEventListener('pointerup', function (e) {
        if (!charging) return;
        charging = false;
        var power = Math.min(100, (performance.now() - chargeStart) / 12);
        launchHook(aim.x, aim.y, power);
      });
      canvas.addEventListener('pointercancel', function () { charging = false; });

      global.addEventListener('resize', function () {
        resize();
        if (S && S.finished === false && !rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(loop); }
      });
    },

    start: function (levelId, recentAccuracy) {
      // 游戏页此时才显示，必须重新测量画布，否则坐标系与 DOM 尺寸不一致
      resize();
      var idx = Math.max(0, Math.min(4, levelId - 1));
      var theme = global.Themes.get(levelId);
      var params = global.Themes.adaptiveParams(idx, typeof recentAccuracy === 'number' ? recentAccuracy : 0.7);
      S = {
        levelIndex: idx,
        theme: theme,
        params: params,
        lives: 3,
        timeLeft: theme.timeLimit,
        score: 0,
        coinsEarned: 0,
        correct: 0,
        answered: 0,
        combo: 0,
        maxCombo: 0,
        fishes: [],
        lastWord: null,
        current: null,
        finished: false,
        paused: false,
        transition: 0,
        autoSpeak: true,
        hook: { state: 'idle', x: W / 2, y: H - 6, tx: 0, ty: 0, power: 0, caught: null },
        effect: { hintUntil: 0, freezeUntil: 0, shield: false, double: false }
      };
      spawnQuestion();
      emitUpdate();
      lastTs = performance.now();
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(loop);
    },

    pause: function () { if (S) { S.paused = true; if (rafId) { cancelAnimationFrame(rafId); rafId = null; } } },
    resume: function () { if (S && !S.finished) { S.paused = false; lastTs = performance.now(); if (!rafId) rafId = requestAnimationFrame(loop); } },
    stop: function () { if (S) { S.finished = true; S.paused = true; } if (rafId) { cancelAnimationFrame(rafId); rafId = null; } S = null; },

    speak: speak,
    sfxBuy: sfxBuy,

    useProp: function (id) {
      if (!S || S.finished) return { ok: false, msg: '游戏未进行中' };
      var used = global.Shop.use(id);
      if (!used.ok) return used;
      var now = performance.now();
      switch (id) {
        case 'hint':
          S.effect.hintUntil = now + 3000;
          cb.onToast && cb.onToast('💡 正确答案已高亮 3 秒');
          break;
        case 'freeze':
          S.effect.freezeUntil = now + 10000;
          cb.onToast && cb.onToast('❄️ 时间冻结 10 秒');
          break;
        case 'shield':
          S.effect.shield = true;
          cb.onToast && cb.onToast('🛡️ 护盾已开启');
          break;
        case 'double':
          S.effect.double = true;
          cb.onToast && cb.onToast('💰 本关金币翻倍');
          break;
      }
      return { ok: true };
    },

    toggleAutoSpeak: function (v) {
      if (S) S.autoSpeak = typeof v === 'boolean' ? v : !S.autoSpeak;
      return S ? S.autoSpeak : true;
    },

    getState: function () {
      if (!S) return null;
      return {
        current: S.current,
        timeLeft: S.timeLeft,
        effect: S.effect,
        paused: S.paused,
        finished: S.finished,
        canvas: { width: W, height: H },
        fishes: S.fishes.map(function (f) {
          return { word: f.word, x: Math.round(f.x), y: Math.round(f.y), r: Math.round(f.r), isTarget: f.isTarget, zIndex: Math.round(f.zIndex) };
        })
      };
    }
  };

  global.Game = Game;
})(window);
