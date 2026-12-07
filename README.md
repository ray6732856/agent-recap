# agent-recap：你的 AI Agent 年度回顧

串流平台、遊戲平台年底都在出年度回顧，那我們每天泡在裡面的 AI Agent 呢？

`agent-recap` 會讀你電腦上 Claude Code、Claude Desktop（Code 分頁與 Cowork）、Codex 留下的紀錄，算出你今年跟 AI 一起工作了多久，做成一支直式的動態回顧影片。16 個畫面，每一幕都會動，可以直接發 Reels、Shorts、限時動態。

![agent-recap 預覽](docs/preview.png)

- **只讀你電腦裡的檔案，不連網、不上傳**，程式碼全部公開可以檢查
- 換過很多帳號也沒關係，同一台電腦上的帳號會全部合在一起算
- 不用安裝任何套件

## 三步驟做出你的回顧

**1. 確認電腦有 Node.js 22.15 以上**

在終端機打 `node -v` 看版本。沒有的話到 [nodejs.org](https://nodejs.org) 下載 LTS 版安裝。

**2. 在終端機貼上這一行**

```bash
npx github:ray6732856/agent-recap
```

大約 30 秒到 1 分鐘，會自動打開你的回顧。

**3. 存成影片**

播完按「錄成影片下載」（Chrome、Edge 可以用），選「這個分頁」就會錄下整支回顧。

> 不會開終端機？直接跟你的 Claude Code 說：
> 「幫我執行 `npx github:ray6732856/agent-recap --video`，做完把影片打開給我看」

## 想要更高畫質的影片

```bash
npx github:ray6732856/agent-recap --video
```

會另外輸出一支 1080×1920、30fps 的 MP4，跟網頁上看到的一模一樣，大約要 4 分鐘。需要電腦上有 Chrome（或 Edge、Chromium）跟 ffmpeg：

- macOS：`brew install ffmpeg`
- Windows：`winget install ffmpeg`

想加配樂，準備一個音樂檔：

```bash
npx github:ray6732856/agent-recap --video --music 我的配樂.mp3
```

配樂會放進網頁播放器，也會混進影片。工具會自動讓音樂的收尾對上影片最後一格，音量調到社群平台常用的 -14 LUFS。

## 加上你實際付的訂閱費

影片裡有一幕會把你的用量換算成 API 價格。電腦裡沒有付款紀錄，所以想比較「實際付了多少」要自己填，填了就會多一幕「1 塊錢用出幾塊的 AI」：

```bash
# 用方案和月數算（照官方月費牌價）
npx github:ray6732856/agent-recap --video --plan max20:8 --plan pro:4

# 或直接填總金額，美元或新台幣都可以
npx github:ray6732856/agent-recap --video --paid 1800
npx github:ray6732856/agent-recap --video --paid NT\$58000
```

| 方案代號 | 方案 | 月費 |
| --- | --- | --- |
| `pro` | Claude Pro | US$20 |
| `max5` | Claude Max 5x | US$100 |
| `max20` | Claude Max 20x | US$200 |
| `plus` | ChatGPT Plus | US$20 |
| `chatgpt-pro` | ChatGPT Pro | US$200 |

牌價可能調整，年繳或 App 內購的價格也不一樣，用 `--paid` 填刷卡帳單上的金額最準。API 價格只算 Claude，所以比較的時候只拿 Claude 的訂閱費跟它比，ChatGPT 的方案只會算進總額。

## 會看到什麼

| 畫面 | 內容 |
| --- | --- |
| 一起工作的時間 | 你真的坐在電腦前跟 AI 來回的小時數，換算成幾個工作天 |
| 平行的 AI | AI 總共替你做事的時數，平均同時開幾個 AI |
| 最常待在哪 | Claude Code、Cowork、Codex、claude.ai 聊天各占多少 |
| 一整年的起伏 | 每個月的時數，哪個月最拚 |
| 每一天 | 年度熱力圖、最長連續天數、最忙的一天 |
| 作息 | 24 小時分佈、最晚的一次 |
| 你說了多少 | 指令數、總字數、你最常用的開頭（例如「幫我」） |
| AI 動手幾次 | 工具呼叫次數、Claude 寫了幾行 |
| tokens | Claude 讀寫了多少 tokens |
| 模型時間軸 | 你這一年換過哪些模型 |
| 換算 API 價格 | 如果這些用量走 API 計費大約多少錢 |
| 實際訂閱費 | 有填 `--plan` 或 `--paid` 才會出現：你實際付的錢跟 API 價差幾倍 |
| 最愛的技能 | 最常用的 Skills 頒獎台 |
| 帳號 | 這台電腦上出現過幾個帳號 |
| AI 工作人格 | 依你的使用習慣給的稱號 |
| 總整理 | 六個數字一次看完 |

影片不會出現專案資料夾名稱和帳號 Email。播完往下滑還有完整的數據頁，含專案排行和資料來源說明。

## 常見問題

**安全嗎？會不會把我的對話傳出去？**
不會。程式只讀檔，不會連到任何外部網站，報告是存在你電腦裡的一個 HTML 檔。`--video` 只會在背景開你本機的 Chrome 截圖。

**數字比我想的少？**
Claude Code 預設只保留 30 天的完整對話，更早的月份只剩「你打過的指令」，那幾個月的時數會偏低。想留久一點，可以在 `~/.claude/settings.json` 加上 `"cleanupPeriodDays": 365`，明年就會完整。

**我有好幾台電腦**
把另一台的 `.claude`、`.codex` 資料夾複製過來，用 `--extra` 一起算：

```bash
npx github:ray6732856/agent-recap --extra ~/舊電腦/.claude --extra ~/舊電腦/.codex
```

**我主要用 claude.ai 網頁或 App 聊天**
那些紀錄在雲端，要先匯出：claude.ai 設定 → 隱私 → 匯出資料，收到 Email 後下載 zip（每個帳號各一份）。放進「下載」資料夾再跑一次，或用 `--chat` 指定。

**時間顯示是哪個時區？**
你電腦設定的時區。

**支援 Windows 嗎？**
支援，會讀 `%USERPROFILE%\.claude` 和 `%APPDATA%\Claude`。

## 所有選項

| 選項 | 說明 |
| --- | --- |
| `--year 2026` | 要回顧哪一年，預設今年，填 `all` 就是全部 |
| `--video` | 另外輸出 1080×1920 MP4 |
| `--music <音檔>` | 配樂（mp3、m4a、wav） |
| `--plan <方案:月數>` | 你訂閱的方案和付了幾個月，例如 `max20:12`，可以給很多次 |
| `--paid <金額>` | 今年付的訂閱費，例如 `1800` 或 `NT$58000`，可以給很多次 |
| `--anon` | 數據頁的專案名稱換成代號 |
| `--chat <zip>` | claude.ai 匯出的 zip，可以給很多次 |
| `--extra <資料夾>` | 另一台電腦的 `.claude` 或 `.codex` 資料夾，可以給很多次 |
| `--no-codex` | 不算 Codex |
| `--no-auto-chat` | 不要自動去「下載」資料夾找 claude.ai 匯出檔 |
| `--out <檔案>` | 報告存到哪裡，預設 `./agent-recap-<年>.html` |
| `--json` | 另外輸出 JSON |
| `--no-open` | 做完不要自動打開 |

## 讀了哪些檔案

| 來源 | 位置（macOS） | 用途 |
| --- | --- | --- |
| Claude Code 對話紀錄 | `~/.claude/projects/**/*.jsonl`（也會找 `~/.claude-*`、`$CLAUDE_CONFIG_DIR`） | 時間、指令、工具、token、模型、帳號 |
| Claude Code 指令歷史 | `~/.claude/history.jsonl` | 對話紀錄被自動清掉的月份，用它補回你什麼時候在用 |
| Claude Desktop | `~/Library/Application Support/Claude/` 的 `claude-code-sessions`、`local-agent-mode-sessions` | Code 分頁與 Cowork 的工作階段、帳號 |
| Codex | `~/.codex/state_*.sqlite`、`thread_history_*.sqlite`、`sessions/**/rollout-*.jsonl(.zst)` | 時間、指令、工具、token |
| claude.ai | 你給的匯出 zip | 聊天時間與指令 |

Windows 對應 `%USERPROFILE%\.claude`、`%APPDATA%\Claude`，Linux 對應 `~/.claude`、`~/.config/Claude`。

## 時間怎麼算

- 把你送出指令、AI 回覆、AI 呼叫工具的每個時間點排在一起，**間隔 10 分鐘以內算同一段**，超過就當你離開了，每段最後補 1 分鐘讀回覆的時間
- 「一起工作的時間」是所有工作階段的**聯集**，同時開好幾個視窗重疊的部分只算一次
- 「AI 替你做事的時數」是每個工作階段（含子代理）各自加總，比上面多的部分就是平行在跑的時間
- 腳本自動啟動的工作階段（`claude -p`、SDK、`codex exec`）另外算，不算進你的時間和指令數
- API 價格依 Anthropic 公開牌價估算，只是讓你感受用量，訂閱方案實際付的不是這個數字
- Codex 的 token 數包含快取讀取，所以看起來會很大，不換算金額

## 影片怎麼做的

所有動畫都放在同一條 [GSAP](https://gsap.com) 時間軸上，可以跳到任何一個時間點。`--video` 在背景開一個無頭 Chrome，一格一格跳到指定時間、截圖，再交給 ffmpeg 合成 MP4，所以影片和網頁上看到的完全一樣，不會掉格。

## English

`agent-recap` builds an animated, YouTube-Recap-style "year in review" of your AI agent usage (Claude Code, Claude Desktop Code tab and Cowork, Codex, and optionally claude.ai chat exports) from files already on your machine. Nothing leaves your computer.

```bash
npx github:ray6732856/agent-recap            # opens the animated report
npx github:ray6732856/agent-recap --video    # also renders a 1080×1920 MP4 (needs Chrome + ffmpeg)
```

Requires Node.js 22.15+. The UI is in Traditional Chinese for now.

## 授權

MIT。`report/vendor/gsap.min.js` 是 GSAP，依它自己的 [Standard License](https://gsap.com/standard-license) 免費使用與散布。

這是社群做的開源工具，跟 Anthropic、OpenAI 都沒有任何關係。
