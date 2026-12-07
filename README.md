# agent-recap：你的 AI Agent 年度回顧

串流平台、遊戲平台年底都在出年度回顧，那我們每天泡在裡面的 AI Agent 呢？

`agent-recap` 會讀你電腦上 Claude Code、Claude Desktop（Code 分頁與 Cowork）、Codex 留下的紀錄，算出你今年花了多少時間跟 AI 一起工作，做成一支直式的動態回顧：16 個畫面自動播放，每一幕都有動畫，像串流平台的年度回顧一樣可以點左右切換。也可以直接輸出成 1080×1920 的 MP4，拿去發 Reels、Shorts 或限時動態。

- **只讀本機檔案，不連網、不上傳**，報告是存在你電腦裡的一個 HTML 檔
- 換過很多帳號也沒關係，同一台電腦上的帳號會全部合在一起算
- 不用安裝任何 npm 套件，只要 Node.js 22.15 以上（要輸出 MP4 另外需要 Chrome 或 Edge，以及 ffmpeg）

## 會算出什麼

| 頁面 | 內容 |
| --- | --- |
| 一起工作的時間 | 你真的坐在電腦前跟 AI 來回的小時數（多開視窗只算一次），以及 AI 總共替你做事的時數、平均同時開幾個 AI |
| 你都在哪裡用 | Claude Code、Cowork、Codex、claude.ai 聊天各占多少，從 Desktop App、終端機還是編輯器開工 |
| 一整年的起伏 | 每個月的時數，哪個月最拚 |
| 每一天 | 年度熱力圖、最長連續天數、最忙的一天 |
| 你的作息 | 24 小時分佈、最晚的一次、夜間與週末比例 |
| 你說了多少 | 指令數、總字數、最常用的開頭 |
| AI 替你做了什麼 | 工具呼叫次數、Claude 寫了幾行、子代理數量、最常用的工具 |
| 模型與 token | 總 token 數、模型時間軸 |
| 換算 API 價格 | 如果這些用量走 API 計費大約多少錢（訂閱方案實際付的不是這個數字） |
| 工具箱 | 最常用的 Skills、MCP、子代理類型 |
| 專案 | 花最多時間的資料夾、最長一次不中斷 |
| AI 工作人格 | 依你的使用習慣給的稱號 |
| 總整理 | 六個數字一次看完，影片和圖卡都不含專案名稱與帳號 |

播完之後往下滑，還有完整的數據頁（含專案排行、資料來源說明、1080×1350 分享圖卡）。

## 開始使用

```bash
git clone https://github.com/ray6732856/agent-recap.git
cd agent-recap
node bin/agent-recap.mjs
```

跑完會自動打開報告。常用選項：

```bash
node bin/agent-recap.mjs --video           # 另外輸出 1080×1920 的 MP4
node bin/agent-recap.mjs --year all        # 看全部，不限今年
node bin/agent-recap.mjs --anon            # 專案名稱換成代號，方便截圖
node bin/agent-recap.mjs --extra ~/舊電腦備份/.claude --extra ~/舊電腦備份/.codex
node bin/agent-recap.mjs --chat ~/Downloads/data-2026-12-01.zip --chat ~/Downloads/data-another-account.zip
node bin/agent-recap.mjs --json            # 另外輸出一份 JSON
```

| 選項 | 說明 |
| --- | --- |
| `--year 2026` | 要回顧哪一年，預設今年，填 `all` 就是全部 |
| `--chat <zip>` | claude.ai 匯出的 zip，一個帳號一份，可以給很多次 |
| `--extra <資料夾>` | 另一台電腦複製過來的 `.claude` 或 `.codex` 資料夾，可以給很多次 |
| `--anon` | 專案名稱換成代號 |
| `--no-codex` | 不算 Codex |
| `--no-auto-chat` | 不要自動去「下載」資料夾找 claude.ai 匯出檔 |
| `--out <檔案>` | 報告存到哪裡，預設 `./agent-recap-<年>.html` |
| `--video` | 另外輸出 1080×1920、30fps 的 MP4（需要 Chrome／Edge 與 ffmpeg，約 4 分鐘） |
| `--json` | 另外輸出 JSON |
| `--no-open` | 做完不要自動打開 |

## 影片怎麼做的

所有動畫都放在同一條 [GSAP](https://gsap.com) 時間軸上，可以跳到任何一個時間點。`--video` 會在背景開一個無頭 Chrome，一格一格跳到指定時間、截圖，再交給 ffmpeg 合成 MP4，所以影片和網頁上看到的完全一樣，不會掉格。

在報告頁播完時按「錄成影片下載」，Chrome／Edge 會請你選擇分享這個分頁，直接錄下播放器那一塊。這個方式不用裝 ffmpeg，但畫質取決於你的螢幕大小。

## 把 claude.ai 聊天也算進來

網頁版和 App 的聊天紀錄存在雲端，不在你的電腦裡，要先匯出：

1. 到 claude.ai 左下角的設定 → 隱私 → 匯出資料
2. 收到 Email 後下載 zip（每個帳號都要各做一次）
3. 把 zip 放在「下載」資料夾再跑一次，或用 `--chat` 指定

## 讀了哪些檔案

| 來源 | 位置（macOS） | 用途 |
| --- | --- | --- |
| Claude Code 對話紀錄 | `~/.claude/projects/**/*.jsonl`（也會找 `~/.claude-*`、`$CLAUDE_CONFIG_DIR`） | 時間、指令、工具、token、模型、帳號 |
| Claude Code 指令歷史 | `~/.claude/history.jsonl` | 對話紀錄被自動清掉的月份，用它補回你什麼時候在用 |
| Claude Desktop | `~/Library/Application Support/Claude/claude-code-sessions`、`local-agent-mode-sessions` | Code 分頁與 Cowork 的工作階段、帳號 |
| Codex | `~/.codex/state_*.sqlite`、`thread_history_*.sqlite`、`sessions/**/rollout-*.jsonl(.zst)` | 時間、指令、工具、token |
| claude.ai | 你給的匯出 zip | 聊天時間與指令 |

Windows 對應 `%USERPROFILE%\.claude`、`%APPDATA%\Claude`，Linux 對應 `~/.claude`、`~/.config/Claude`。

## 時間怎麼算

- 把你送出指令、AI 回覆、AI 呼叫工具的每個時間點排在一起，**間隔 10 分鐘以內算同一段**，超過就當你離開了，每段最後補 1 分鐘讀回覆的時間
- 「一起工作的時間」是所有工作階段的**聯集**，同時開好幾個視窗重疊的部分只算一次
- 「AI 替你做事的時數」是每個工作階段（含子代理）各自加總，比上面多的部分就是平行在跑的時間
- 腳本自動啟動的工作階段（`claude -p`、SDK、`codex exec`）另外算，不算進你的時間和指令數

## 已知限制

- Claude Code 預設只保留 30 天的完整對話，更早的月份只剩指令歷史，那幾個月的時數會偏低。想留久一點可以在 `~/.claude/settings.json` 設 `"cleanupPeriodDays": 365`
- Codex 的 token 數包含快取讀取，所以看起來會很大，不換算金額
- API 價格依 Anthropic 公開牌價估算，只是讓你感受用量，不是你實際付的錢

## English

`agent-recap` builds a "year in review" for your AI agent usage (Claude Code, Claude Desktop Code tab and Cowork, Codex, and optionally claude.ai chat exports) from files already on your machine. Nothing leaves your computer. Run `node bin/agent-recap.mjs` with Node 22.15+. The report is an auto-playing 9:16 animated story (GSAP), and `--video` renders it frame by frame to a 1080×1920 MP4 using your local Chrome and ffmpeg. The UI is in Traditional Chinese for now.

## 授權

MIT。`report/vendor/gsap.min.js` 是 GSAP，依它自己的 [Standard License](https://gsap.com/standard-license) 免費使用與散布。

這是社群做的開源工具，跟 Anthropic、OpenAI、Google 都沒有任何關係。
