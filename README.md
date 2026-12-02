# 单词钓鱼（Word Fishing）

面向英语学习者的纯前端网页游戏：蓄力甩竿，从鱼群中钓起与中文提示对应的英文单词，赚金币、换道具、闯五关。

- 在线试玩：https://chew303-cmd.github.io/word-fishing/
- 宣传海报：`海报.html`（可浏览器打印为 PDF）、`单词钓鱼-宣传海报.pdf`
- 需求与设计说明：`项目说明.md`

## 本地运行

直接双击 `index.html` 即可游玩；若需通过 HTTP 访问，在项目目录执行：

```bash
python -m http.server 8000
```

然后打开 http://localhost:8000 。

## 目录结构

```
index.html                  页面骨架
css/style.css               海洋卡通风格与响应式布局
js/vocab.js                 150 词词库（释义/例句）
js/themes.js                五关配置与本地难度自适应
js/shop.js                  金币、道具与背包
js/game.js                  Canvas 游戏引擎、命中判定、TTS
js/main.js                  导航、存档、单词本、商店
单词钓鱼-单文件版.html       离线单文件版
海报.html                   宣传海报（二维码指向 Pages 地址）
项目说明.md                 课程交付文档
```

## AI 体现

本地难度自适应算法、AI 预生成词库释义与例句、浏览器语音合成（TTS）实时发音，完全离线可运行。
