/* ============================================================
 * shop.js — 道具商店系统
 * 道具：提示高亮 / 时间冻结 / 护盾 / 双倍金币
 * 金币与背包存于 localStorage。
 * ============================================================ */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'wordfishing_shop_v1';

  var ITEMS = [
    {
      id: 'hint',
      name: '提示高亮',
      emoji: '💡',
      price: 30,
      desc: '高亮显示正确答案的鱼 3 秒',
      detail: '使用后，当前题目中正确的那条鱼会发出金色光晕，持续 3 秒。'
    },
    {
      id: 'freeze',
      name: '时间冻结',
      emoji: '❄️',
      price: 50,
      desc: '冻结倒计时 10 秒',
      detail: '使用后，本关倒计时暂停 10 秒，给你更多思考时间。'
    },
    {
      id: 'shield',
      name: '护盾',
      emoji: '🛡️',
      price: 70,
      desc: '抵挡一次钓错的伤害',
      detail: '钓错时自动消耗护盾，不扣生命。持续到本关结束。'
    },
    {
      id: 'double',
      name: '双倍金币',
      emoji: '💰',
      price: 90,
      desc: '本关金币收益翻倍',
      detail: '使用后，本关答对获得的金币翻倍。'
    }
  ];

  var defaults = {
    coins: 0,
    inventory: { hint: 0, freeze: 0, shield: 0, double: 0 }
  };

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return JSON.parse(JSON.stringify(defaults));
      var data = JSON.parse(raw);
      data.coins = typeof data.coins === 'number' ? data.coins : 0;
      data.inventory = data.inventory || {};
      ITEMS.forEach(function (it) {
        if (typeof data.inventory[it.id] !== 'number') data.inventory[it.id] = 0;
      });
      return data;
    } catch (e) {
      return JSON.parse(JSON.stringify(defaults));
    }
  }

  function save(data) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (e) {}
  }

  var state = load();

  var Shop = {
    items: ITEMS,
    getCoins: function () { return state.coins; },
    addCoins: function (n) { state.coins += n; save(state); },
    setCoins: function (n) { state.coins = n; save(state); },
    getInventory: function () { return state.inventory; },
    getItem: function (id) {
      return ITEMS.find(function (it) { return it.id === id; });
    },
    buy: function (id) {
      var item = this.getItem(id);
      if (!item) return { ok: false, msg: '道具不存在' };
      if (state.coins < item.price) return { ok: false, msg: '金币不足' };
      state.coins -= item.price;
      state.inventory[id] = (state.inventory[id] || 0) + 1;
      save(state);
      return { ok: true, msg: '购买成功：' + item.name };
    },
    use: function (id) {
      if (!state.inventory[id] || state.inventory[id] <= 0) return { ok: false, msg: '背包里没有这个道具' };
      state.inventory[id]--;
      save(state);
      return { ok: true, msg: '使用了 ' + this.getItem(id).name };
    },
    has: function (id) { return (state.inventory[id] || 0) > 0; },
    // 调试 / 重置
    reset: function () { state = JSON.parse(JSON.stringify(defaults)); save(state); }
  };

  global.Shop = Shop;
})(window);
