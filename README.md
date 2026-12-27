# 霧中的臺灣

1958 年臺北，一名代書私下承接沒人敢碰的怪案。玩家讀證物、自己輸入人名、地點與日期來推進，沒有選項可以點。

線上玩：https://lutm6666.github.io/misty-taiwan/ ，或直接用瀏覽器開 `index.html`。純前端，不連網、不用 AI，進度存在瀏覽器裡。

- `engine.js`：輸入判定、進度、提示、劇本檢查
- `index.html`、`style.css`、`ui.js`：書桌畫面；`art.js`：頭像與物件；`sound.js`：合成音效
- `fonts/`：只含遊戲用字的字型，改過文字後重跑 `node tools/fonts.cjs`
- `story/practice.js`：練習案，和正式劇情無關
- `story/chapter1.js`：第一章，**含解答**
- `play.cjs`：文字版，盲測用
- `劇本格式.md`：怎麼寫一案
- 測試：`node --test tests/engine.test.cjs`（`story/` 裡的每份劇本都會自動檢查）

## 寫作原則

1. 每題答案都能只靠證物推出來。
2. 短文字、只放證物，不放裝飾用的場景圖。
3. 人物、商號與組織全部虛構；制度和年代查到出處才寫。

## 字型

[仙人掌明體 Cactus Classical Serif](https://fonts.google.com/specimen/Cactus+Classical+Serif)、[芫荽 Iansui](https://fonts.google.com/specimen/Iansui)，皆以 [SIL Open Font License 1.1](https://openfontlicense.org) 授權，此處為子集。
