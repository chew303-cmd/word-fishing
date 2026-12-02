/* ============================================================
 * themes.js — 五个难度等级的场景配置 + 本地难度自适应算法
 * 每个等级：名称、主题描述、配色、鱼群参数、题库来源
 * ============================================================ */
(function (global) {
  'use strict';

  var LEVELS = [
    {
      id: 1,
      name: '浅滩初探',
      subtitle: '基础词汇 · 动物与日常',
      desc: '阳光浅滩，鱼群悠闲。从最简单的日常词开始。',
      emoji: '🏖️',
      sky: ['#a8e6ff', '#d9f4ff'],
      sea: ['#4fc3f7', '#0288d1'],
      fishColors: ['#ff7043', '#ffca28', '#66bb6a', '#ab47bc', '#29b6f6'],
      targetCount: 4,
      distractorCount: 3,
      speed: 0.45,
      timeLimit: 90,
      passScore: 5,
      starThresholds: [5, 9, 13],
      vocabLevels: [1]
    },
    {
      id: 2,
      name: '珊瑚花园',
      subtitle: '生活词汇 · 衣食住行',
      desc: '五彩珊瑚间，注意分辨相似单词。',
      emoji: '🪸',
      sky: ['#b2ebf2', '#e0f7fa'],
      sea: ['#26c6da', '#00838f'],
      fishColors: ['#ff8a65', '#ffd54f', '#4dd0e1', '#f06292', '#9575cd'],
      targetCount: 5,
      distractorCount: 4,
      speed: 0.6,
      timeLimit: 90,
      passScore: 6,
      starThresholds: [6, 11, 16],
      vocabLevels: [1, 2]
    },
    {
      id: 3,
      name: '深海秘境',
      subtitle: '学科词汇 · 科学自然',
      desc: ' deeper 越深，鱼越快，词也越难。',
      emoji: '🌊',
      sky: ['#90caf9', '#bbdefb'],
      sea: ['#1976d2', '#0d47a1'],
      fishColors: ['#ef5350', '#ffa726', '#26a69a', '#7e57c2', '#42a5f5'],
      targetCount: 6,
      distractorCount: 5,
      speed: 0.8,
      timeLimit: 90,
      passScore: 7,
      starThresholds: [7, 13, 19],
      vocabLevels: [2, 3]
    },
    {
      id: 4,
      name: '暗流涌动',
      subtitle: '抽象词汇 · 情感品质',
      desc: '暗流让鱼群交错游动，看准了再下竿。',
      emoji: '🌀',
      sky: ['#7e9cbf', '#a9c4e0'],
      sea: ['#37474f', '#1a237e'],
      fishColors: ['#e53935', '#fb8c00', '#8e24aa', '#1e88e5', '#00acc1'],
      targetCount: 7,
      distractorCount: 6,
      speed: 1.05,
      timeLimit: 90,
      passScore: 8,
      starThresholds: [8, 15, 22],
      vocabLevels: [3, 4]
    },
    {
      id: 5,
      name: '深渊宝藏',
      subtitle: '进阶表达 · 高频核心词',
      desc: '最终挑战： fastest 鱼群，最难的词汇。',
      emoji: '👑',
      sky: ['#4a148c', '#7b1fa2'],
      sea: ['#1a0b3d', '#0d0221'],
      fishColors: ['#ff1744', '#ff9100', '#00e676', '#d500f9', '#2979ff'],
      targetCount: 8,
      distractorCount: 7,
      speed: 1.35,
      timeLimit: 90,
      passScore: 10,
      starThresholds: [10, 18, 26],
      vocabLevels: [4, 5]
    }
  ];

  /* 本地难度自适应：根据最近正确率微调鱼速与干扰项数量 */
  function adaptiveParams(levelIndex, accuracy) {
    var base = LEVELS[levelIndex];
    var speedFactor = 1;
    var distractorDelta = 0;
    if (accuracy >= 0.85) {
      speedFactor = 1.2;
      distractorDelta = 1;
    } else if (accuracy >= 0.6) {
      speedFactor = 1.0;
    } else if (accuracy >= 0.4) {
      speedFactor = 0.85;
      distractorDelta = -1;
    } else {
      speedFactor = 0.7;
      distractorDelta = -2;
    }
    return {
      speed: +(base.speed * speedFactor).toFixed(2),
      distractorCount: Math.max(1, base.distractorCount + distractorDelta),
      targetCount: base.targetCount
    };
  }

  global.Themes = {
    levels: LEVELS,
    get: function (id) {
      return LEVELS.find(function (l) { return l.id === id; }) || LEVELS[0];
    },
    adaptiveParams: adaptiveParams,
    calcStars: function (levelIndex, correctCount) {
      var t = LEVELS[levelIndex].starThresholds;
      if (correctCount >= t[2]) return 3;
      if (correctCount >= t[1]) return 2;
      if (correctCount >= t[0]) return 1;
      return 0;
    }
  };
})(window);
