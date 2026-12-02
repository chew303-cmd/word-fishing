/* ============================================================
 * main.js — 主程序：页面导航、存档、关卡、单词本、商店、弹窗
 * 依赖：vocab.js / themes.js / shop.js / game.js
 * ============================================================ */
(function (global) {
  'use strict';

  var SAVE_KEY = 'wordfishing_save_v1';
  var $ = function (id) { return document.getElementById(id); };
  var screens = ['home', 'levels', 'words', 'shop', 'game'];

  var save = loadSave();
  var currentLevel = 1;
  var wordFilter = 0;
  var lastAccuracy = 0.7;
  var toastTimer = null;

  function loadSave() {
    var def = { stars: {}, cleared: {}, words: {}, helpSeen: false };
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return def;
      var d = JSON.parse(raw);
      d.stars = d.stars || {}; d.cleared = d.cleared || {}; d.words = d.words || {};
      return d;
    } catch (e) { return def; }
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

  /* ---------------- 通用 UI ---------------- */
  function showScreen(name) {
    screens.forEach(function (s) {
      var el = $('screen-' + s);
      if (el) el.classList.toggle('active', s === name);
    });
    if (name === 'home') renderHome();
    if (name === 'levels') renderLevels();
    if (name === 'words') renderWords();
    if (name === 'shop') renderShop();
    if (name !== 'game' && global.Game) global.Game.stop();
  }

  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2200);
  }

  function modal(title, bodyHtml, buttons) {
    $('modalTitle').innerHTML = title;
    $('modalBody').innerHTML = bodyHtml;
    var box = $('modalBtns');
    box.innerHTML = '';
    (buttons || [{ label: '知道了', primary: true, onClick: closeModal }]).forEach(function (b) {
      var btn = document.createElement('button');
      btn.className = 'btn ' + (b.primary ? 'btn-primary' : 'btn-ghost');
      btn.textContent = b.label;
      btn.onclick = b.onClick;
      box.appendChild(btn);
    });
    $('modalMask').classList.add('show');
  }
  function closeModal() { $('modalMask').classList.remove('show'); }
  $('modalMask') && $('modalMask').addEventListener('click', function (e) {
    if (e.target === $('modalMask')) closeModal();
  });

  /* ---------------- 首页 ---------------- */
  function totalStars() {
    return Object.keys(save.stars).reduce(function (s, k) { return s + (save.stars[k] || 0); }, 0);
  }
  function clearedCount() { return Object.keys(save.cleared).filter(function (k) { return save.cleared[k]; }).length; }

  function renderHome() {
    $('homeCoins').textContent = global.Shop.getCoins();
    $('homeStars').textContent = totalStars();
    $('homeCleared').textContent = clearedCount() + '/5';
  }

  /* ---------------- 关卡选择 ---------------- */
  function isUnlocked(id) { return id === 1 || !!save.cleared[id - 1]; }

  function renderLevels() {
    $('coinsLevels').textContent = global.Shop.getCoins();
    var tabs = $('chapterTabs');
    tabs.innerHTML = '';
    global.Themes.levels.forEach(function (lv) {
      var t = document.createElement('button');
      t.className = 'chapter-tab' + (lv.id === currentLevel ? ' active' : '') + (isUnlocked(lv.id) ? '' : ' locked');
      t.textContent = (isUnlocked(lv.id) ? '' : '🔒 ') + lv.emoji + ' ' + lv.name;
      t.onclick = function () {
        if (!isUnlocked(lv.id)) { toast('先通关上一关才能解锁'); return; }
        currentLevel = lv.id;
        renderLevels();
      };
      tabs.appendChild(t);
    });

    var lv = global.Themes.get(currentLevel);
    var info = $('chapterInfo');
    info.innerHTML =
      '<div class="chapter-emoji">' + lv.emoji + '</div>' +
      '<div><h3>' + lv.name + '</h3><p>' + lv.subtitle + ' · ' + lv.desc + '</p>' +
      '<p class="chapter-meta">目标 ' + lv.passScore + ' 题 · ' + lv.timeLimit + ' 秒 · 三星线 ' + lv.starThresholds[2] + ' 题</p></div>';

    var grid = $('levelGrid');
    grid.innerHTML = '';
    var stars = save.stars[currentLevel] || 0;
    var card = document.createElement('div');
    card.className = 'level-card big';
    card.innerHTML =
      '<div class="level-badge">' + (save.cleared[currentLevel] ? '已通关' : '挑战中') + '</div>' +
      '<div class="level-stars">' + [1, 2, 3].map(function (n) {
        return '<span class="' + (n <= stars ? 'on' : '') + '">★</span>';
      }).join('') + '</div>' +
      '<h4>' + lv.emoji + ' ' + lv.name + '</h4>' +
      '<p>' + lv.subtitle + '</p>' +
      '<button class="btn btn-primary">' + (save.cleared[currentLevel] ? '再玩一次' : '开始挑战') + '</button>';
    card.querySelector('button').onclick = function () { startGame(currentLevel); };
    grid.appendChild(card);
  }

  function startGame(id) {
    currentLevel = id;
    showScreen('game');
    $('hudLevel').textContent = '第 ' + id + ' 关';
    $('hudLives').innerHTML = '';
    $('promptBar').innerHTML = '';
    $('hintChip').textContent = '';
    global.Game.start(id, lastAccuracy);
  }

  /* ---------------- 单词本 ---------------- */
  function renderWords() {
    var words = Object.keys(save.words);
    $('wordsCount').textContent = words.length;
    var filters = $('wordFilters');
    filters.innerHTML = '';
    [0, 1, 2, 3, 4, 5].forEach(function (lv) {
      var b = document.createElement('button');
      b.className = 'filter-btn' + (wordFilter === lv ? ' active' : '');
      b.textContent = lv === 0 ? '全部' : 'Lv.' + lv;
      b.onclick = function () { wordFilter = lv; renderWords(); };
      filters.appendChild(b);
    });

    var grid = $('wordGrid');
    grid.innerHTML = '';
    var list = words.map(function (w) { return global.Vocab.byWord(w); }).filter(Boolean);
    if (wordFilter) list = list.filter(function (v) { return v.lv === wordFilter; });
    list.sort(function (a, b) {
      return (save.words[b.w] || 0) - (save.words[a.w] || 0);
    });

    if (!list.length) {
      grid.innerHTML = '<p class="empty-tip">还没有钓到单词，去关卡里试试吧 🎣</p>';
      return;
    }
    list.forEach(function (v) {
      var card = document.createElement('div');
      card.className = 'word-card';
      card.innerHTML =
        '<div class="word-card-head"><b>' + v.w + '</b><button class="speak-btn" title="朗读">🔊</button></div>' +
        '<div class="word-zh">' + v.zh + '</div>' +
        '<div class="word-ex">' + v.ex + '</div>' +
        '<div class="word-ex-zh">' + v.exZh + '</div>' +
        '<div class="word-meta">Lv.' + v.lv + ' · ' + new Date(save.words[v.w]).toLocaleDateString() + '</div>';
      card.querySelector('.speak-btn').onclick = function () { global.Game.speak(v.w); };
      grid.appendChild(card);
    });
  }

  /* ---------------- 商店 ---------------- */
  function renderShop() {
    $('coinsShop').textContent = global.Shop.getCoins();
    var grid = $('shopGrid');
    grid.innerHTML = '';
    global.Shop.items.forEach(function (item) {
      var owned = global.Shop.getInventory()[item.id] || 0;
      var card = document.createElement('div');
      card.className = 'shop-card';
      card.innerHTML =
        '<div class="shop-emoji">' + item.emoji + '</div>' +
        '<h4>' + item.name + '</h4>' +
        '<p class="shop-desc">' + item.desc + '</p>' +
        '<div class="shop-owned">背包：' + owned + '</div>' +
        '<button class="btn btn-primary btn-sm">🪙 ' + item.price + ' 购买</button>';
      card.querySelector('button').onclick = function () {
        var r = global.Shop.buy(item.id);
        toast(r.msg);
        if (r.ok) { global.Game.sfxBuy(); renderShop(); }
      };
      grid.appendChild(card);
    });
  }

  /* ---------------- 游戏 HUD 与弹窗 ---------------- */
  function updateHud(h) {
    $('hudCoins').textContent = h.coins;
    $('hudScore').textContent = '⭐ ' + h.score;
    $('hudTime').textContent = '⏱ ' + h.time;
    $('hudLives').innerHTML = Array.apply(null, Array(3)).map(function (_, i) {
      return '<span class="' + (i < h.lives ? '' : 'lost') + '">❤️</span>';
    }).join('');
    renderPropBar();
  }

  function onQuestion(zh, word) {
    $('promptBar').innerHTML =
      '<span class="prompt-label">钓起这个单词</span>' +
      '<span class="prompt-word">' + zh + '</span>' +
      '<button class="prompt-speak" title="听发音">🔊</button>';
    $('promptBar').querySelector('.prompt-speak').onclick = function () { global.Game.speak(word); };
    $('hintChip').textContent = '按住水面蓄力，松手甩竿 · 点 🔊 听发音';
  }

  function renderPropBar() {
    var bar = $('propBar');
    var inv = global.Shop.getInventory();
    bar.innerHTML = global.Shop.items.map(function (it) {
      return '<button class="prop-btn" data-id="' + it.id + '" title="' + it.detail + '">' +
        '<span class="prop-emoji">' + it.emoji + '</span>' +
        '<span class="prop-name">' + it.name + '</span>' +
        '<span class="prop-count">' + (inv[it.id] || 0) + '</span>' +
        '</button>';
    }).join('');
    Array.prototype.forEach.call(bar.querySelectorAll('.prop-btn'), function (btn) {
      btn.onclick = function () {
        var r = global.Game.useProp(btn.getAttribute('data-id'));
        toast(r.msg);
        renderPropBar();
      };
    });
  }

  function onFinish(r) {
    lastAccuracy = r.answered ? r.correct / r.answered : 0;
    if (r.passed) {
      save.cleared[r.levelId] = true;
      save.stars[r.levelId] = Math.max(save.stars[r.levelId] || 0, r.stars);
      persist();
    }
    var starHtml = [1, 2, 3].map(function (n) {
      return '<span class="' + (n <= r.stars ? 'on' : '') + '">★</span>';
    }).join('');
    var body =
      '<div class="result-stars">' + starHtml + '</div>' +
      '<div class="result-grid">' +
      '<div><b>' + r.correct + '</b><small>答对</small></div>' +
      '<div><b>' + r.answered + '</b><small>作答</small></div>' +
      '<div><b>' + r.maxCombo + '</b><small>最高连击</small></div>' +
      '<div><b>' + r.coinsEarned + '</b><small>获得金币</small></div>' +
      '</div>' +
      '<p class="result-tip">' + (r.passed ? '恭喜通关！下一关已解锁 🎉' : (r.timeUp ? '时间到！再接再厉 💪' : '生命耗尽，再来一次吧 💪')) + '</p>';

    var buttons = [];
    if (r.passed && r.levelId < 5) {
      buttons.push({ label: '下一关 →', primary: true, onClick: function () { closeModal(); startGame(r.levelId + 1); } });
    }
    buttons.push({ label: '再玩一次', primary: !r.passed, onClick: function () { closeModal(); startGame(r.levelId); } });
    buttons.push({ label: '返回关卡', primary: false, onClick: function () { closeModal(); showScreen('levels'); } });
    var title = r.passed ? '🎉 通关！' : (r.timeUp ? '⏱ 时间到' : '💔 生命耗尽');
    modal(title, body, buttons);
  }

  /* ---------------- 玩法说明 ---------------- */
  function showHelp() {
    var body =
      '<div class="help-list">' +
      '<p><b>🎯 目标</b>：根据上方中文提示，钓起写有对应英文单词的那条鱼。</p>' +
      '<p><b>🎣 操作</b>：在水面按住鼠标/手指蓄力，松手甩竿。蓄力越久，鱼钩飞得越快。</p>' +
      '<p><b>❤️ 生命</b>：初始 3 条，钓错扣 1 条；钓对得金币，连击还有额外奖励。</p>' +
      '<p><b>🔊 发音</b>：点题目旁的喇叭按钮可听单词读音，钓对时也会自动朗读。</p>' +
      '<p><b>🛒 道具</b>：金币可在商店购买提示、冻结时间、护盾、双倍金币。</p>' +
      '<p><b>🏁 关卡</b>：五个难度等级，逐关解锁；单词从日常词到进阶词。</p>' +
      '</div>';
    modal('玩法说明 · 五種关卡', body, [{ label: '开始吧', primary: true, onClick: function () { closeModal(); save.helpSeen = true; persist(); } }]);
  }

  /* ---------------- 事件绑定 ---------------- */
  function bind() {
    $('btnPlay').onclick = function () { showScreen('levels'); };
    $('btnShopHome').onclick = function () { showScreen('shop'); };
    $('btnWordsHome').onclick = function () { showScreen('words'); };
    $('btnHelp').onclick = showHelp;

    $('btnQuit').onclick = function () { global.Game.stop(); showScreen('levels'); };
    $('btnPause').onclick = function () {
      var s = global.Game.getState();
      if (!s) return;
      if (s.paused) {
        global.Game.resume();
        $('btnPause').textContent = '⏸';
        closeModal();
      } else {
        global.Game.pause();
        $('btnPause').textContent = '▶';
        modal('已暂停', '<p style="text-align:center">休息一下，准备好继续钓鱼 🎣</p>', [
          { label: '继续', primary: true, onClick: function () { global.Game.resume(); $('btnPause').textContent = '⏸'; closeModal(); } },
          { label: '退出关卡', primary: false, onClick: function () { global.Game.stop(); $('btnPause').textContent = '⏸'; closeModal(); showScreen('levels'); } }
        ]);
      }
    };

    Array.prototype.forEach.call(document.querySelectorAll('[data-back]'), function (btn) {
      btn.onclick = function () { showScreen(btn.getAttribute('data-back')); };
    });
  }

  /* ---------------- 启动 ---------------- */
  function init() {
    global.Game.init($('gameCanvas'), {
      onUpdate: updateHud,
      onQuestion: onQuestion,
      onToast: toast,
      onFinish: onFinish,
      onWordCaught: function (word) {
        save.words[word] = Date.now();
        persist();
      }
    });
    bind();
    renderHome();
    showScreen('home');
    if (!save.helpSeen) setTimeout(showHelp, 400);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
