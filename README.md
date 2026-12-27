# 霧中的臺灣

1958 年臺北，一名代書私下承接沒人敢碰的怪案。玩家讀證物、自己輸入人名、地點與日期來推進，沒有選項可以點。

線上玩：https://lutm6666.github.io/misty-taiwan/ ，或直接用瀏覽器開 `index.html`。純前端，不連網、不用 AI，進度存在瀏覽器裡。

- `engine.js`：輸入判定、進度、提示、劇本檢查
- `index.html`、`style.css`、`ui.js`：書桌畫面；`art.js`：線索印章與放圖；`img/`：人物、物件與街景；`photo.js`：相片放大、翻面、對照
- `sound.js`：播放與混音；`foley.js`、`rain.js`：真實錄音
- `fonts/`：只含遊戲用字的字型，改過文字後重跑 `node tools/fonts.cjs`
- `tools/version.cjs`：替檔案加版本碼，**上傳前一定要重跑**（字型之後才跑），不然玩家會拿到舊檔
- `story/practice.js`：練習案，和正式劇情無關
- `story/chapter1.js`、`chapter2.js`：第一、二章，**含解答**
- `play.cjs`：文字版，盲測用
- `劇本格式.md`：怎麼寫一案
- 測試：`node --test tests/engine.test.cjs`（`story/` 裡的每份劇本都會自動檢查）

## 寫作原則

1. 每題答案都能只靠證物推出來。
2. 短文字、只放證物，不放裝飾用的場景圖；圖裡的線索另有文字版。
3. 人物、商號與組織全部虛構；制度和年代查到出處才寫。

## 字型

[仙人掌明體 Cactus Classical Serif](https://fonts.google.com/specimen/Cactus+Classical+Serif)、[芫荽 Iansui](https://fonts.google.com/specimen/Iansui)，皆以 [SIL Open Font License 1.1](https://openfontlicense.org) 授權，此處為子集。

## 圖片

`img/` 由 AI 生成，人物皆為虛構，不是歷史照片。

## 聲音

雨聲：
- [rain on window loop](https://opengameart.org/content/rain-on-window-loop)，OpenGameArt，CC0
- [Rain on a veranda and thunder](https://commons.wikimedia.org/wiki/File:Rain_on_a_veranda_and_t.ogg)，ezwa／PDSounds，公眾領域

短音效（皆為 CC0，有剪輯）：
- 敲門：[Knock on the door](https://freesound.org/people/HunteR4708/sounds/256513/)，HunteR4708
- 翻紙：[Pages that turn 3](https://bigsoundbank.com/pages-that-turn-3-s2210.html)、[5](https://bigsoundbank.com/pages-that-turn-5-s2212.html)，BigSoundBank
- 寫字：[Fountainpen_Write_1_Texture](https://freesound.org/people/hanasmusic/sounds/841413/)，hanasmusic
- 蓋章：[traditional stamp](https://freesound.org/people/I.fekry/sounds/470710/)，I.fekry
- 殘響：[Spirit-Breath1](https://freesound.org/people/timgormly/sounds/152721/)，timgormly
