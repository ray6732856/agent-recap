#!/usr/bin/env node
// agent-recap：只讀你電腦上的檔案，算出你這一年跟 AI Agent 相處了多久。
// 不連網、不上傳，結果是一個存在你電腦裡的 HTML 檔。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Collector } from '../src/collector.mjs';
import { scanClaudeCode, scanPromptHistory, scanDesktopMeta } from '../src/sources/claude-code.mjs';
import { scanCodex } from '../src/sources/codex.mjs';
import { scanClaudeAi, findChatExports } from '../src/sources/claude-ai.mjs';
import { aggregate } from '../src/aggregate.mjs';
import { renderReport } from '../src/render.mjs';
import { renderVideo, renderStills } from '../src/video.mjs';
import { buildPaid, PLANS } from '../src/paid.mjs';

const HELP = `
agent-recap：你的 AI Agent 年度回顧

用法
  npx github:ray6732856/agent-recap [選項]

選項
  --year 2026        要回顧哪一年（預設今年），填 all 就是全部
  --chat <zip>       claude.ai 匯出的 zip（可以給很多次，一個帳號一份）
  --extra <資料夾>    另一台電腦複製過來的 .claude 或 .codex 資料夾（可以給很多次）
  --anon             把專案名稱換成代號，方便截圖分享
  --no-codex         不算 Codex
  --out <檔案>        報告存到哪裡（預設 ./agent-recap-<年>.html）
  --video            另外輸出 1080×1920 的 MP4 動態影片（需要 Chrome 與 ffmpeg）
  --music <音檔>      配樂（mp3、m4a、wav），會放進網頁播放器，也會混進影片
  --plan <方案:月數>  你訂閱的方案和付了幾個月，例如 max20:12（可以給很多次）
                     方案：${Object.keys(PLANS).join('、')}
  --paid <金額>       直接填今年付的訂閱費，例如 2400（美元）或 NT$75000（可以給很多次）
  --json             另外輸出一份 JSON
  --no-open          做完不要自動打開
`;

function parseArgs(argv) {
  const a = { plan: [], paid: [], music: null, video: false, stills: null, year: String(new Date().getFullYear()), chat: [], extra: [], anon: false, codex: true, open: true, json: false, out: null, autoChat: true };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = () => argv[++i];
    if (k === '--year') a.year = v();
    else if (k === '--chat') a.chat.push(v());
    else if (k === '--extra') a.extra.push(v());
    else if (k === '--anon') a.anon = true;
    else if (k === '--no-codex') a.codex = false;
    else if (k === '--no-auto-chat') a.autoChat = false;
    else if (k === '--out') a.out = v();
    else if (k === '--json') a.json = true;
    else if (k === '--video') a.video = true;
    else if (k === '--music') a.music = v();
    else if (k === '--plan') a.plan.push(v());
    else if (k === '--paid') a.paid.push(v());
    else if (k === '--stills') { const x = v(); a.stills = x === 'ends' ? 'ends' : x.split(',').map(Number); }
    else if (k === '--no-open') a.open = false;
    else if (k === '-h' || k === '--help') { console.log(HELP); process.exit(0); }
    else { console.error(`看不懂的選項：${k}`); console.log(HELP); process.exit(1); }
  }
  return a;
}

const log = (s) => process.stderr.write(s + '\n');
const progress = (label) => (done, total) => process.stderr.write(`\r  ${label} ${done}/${total}   `);

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const all = args.year === 'all';
  const y = Number(args.year);
  if (!all && !(y > 2000)) { console.error('--year 要填年份或 all'); process.exit(1); }
  const from = all ? 0 : new Date(y, 0, 1).getTime();
  const to = all ? Infinity : new Date(y + 1, 0, 1).getTime();
  let paid = null;
  try { paid = buildPaid(args.plan, args.paid); } catch (e) { console.error(e.message); process.exit(1); }
  const col = new Collector({ from, to });
  const t0 = Date.now();

  log(`\n🔎 agent-recap：正在讀取這台電腦上的紀錄（${all ? '全部' : y + ' 年'}）\n`);
  log('• Claude Code／Cowork 對話紀錄');
  await scanClaudeCode(col, { extra: args.extra, onProgress: progress('檔案') });
  log('');
  log('• Claude Code 指令歷史');
  await scanPromptHistory(col);
  log('• Claude Desktop 工作階段');
  scanDesktopMeta(col);
  if (args.codex) {
    log('• Codex 對話紀錄');
    await scanCodex(col, { extra: args.extra, onProgress: progress('檔案') });
    log('');
  }
  const chats = [...args.chat];
  if (args.autoChat) for (const f of findChatExports()) if (!chats.includes(f)) chats.push(f);
  if (chats.length) {
    log(`• claude.ai 匯出資料（${chats.length} 份）`);
    scanClaudeAi(col, chats);
  }

  const data = aggregate(col, { year: all ? 'all' : y, anonymize: args.anon });
  data.meta.scanSeconds = Math.round((Date.now() - t0) / 1000);
  data.meta.chatImported = chats.length;
  data.paid = paid;

  const out = path.resolve(args.out || `agent-recap-${all ? 'all' : y}.html`);
  if (args.music && !fs.existsSync(args.music)) { console.error(`找不到配樂檔：${args.music}`); process.exit(1); }
  fs.writeFileSync(out, renderReport(data, { music: args.music }));
  if (args.json) fs.writeFileSync(out.replace(/\.html$/, '') + '.json', JSON.stringify(data, null, 2));

  const t = data.totals;
  log(`\n✅ 完成（${data.meta.scanSeconds} 秒）`);
  log(`   你和 AI 一起工作 ${t.wallHours.toLocaleString()} 小時，AI 總共做了 ${t.agentHours.toLocaleString()} 小時的事`);
  log(`   ${t.prompts.toLocaleString()} 個指令，${t.activeDays} 天有用，Claude 用了 ${(t.claudeTokens / 1e9).toFixed(2)}B tokens`);
  if (paid) log(`   實際付的訂閱費 US$${paid.usd.toLocaleString()}，同樣用量照 API 價格要 US$${t.costUSD.toLocaleString()}`);
  log(`\n   報告：${out}\n`);
  if (args.stills) {
    const dir = out.replace(/\.html$/, '') + '-stills';
    await renderStills(out, dir, args.stills);
    log(`   靜態圖：${dir}`);
  }
  if (args.video) {
    const mp4 = out.replace(/\.html$/, '') + '.mp4';
    log('🎬 正在輸出影片（逐格截圖，大約要幾分鐘）');
    const t1 = Date.now();
    await renderVideo(out, mp4, { music: args.music, onProgress: (i, n) => process.stderr.write(`\r   ${Math.round((i / n) * 100)}%   `) });
    log(`\r   影片：${mp4}（${Math.round((Date.now() - t1) / 1000)} 秒）\n`);
    if (args.open) openFile(mp4);
  }
  if (args.open) openFile(out);
}

function openFile(f) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const argv = process.platform === 'win32' ? ['/c', 'start', '', f] : [f];
  try { spawn(cmd, argv, { stdio: 'ignore', detached: true }).unref(); } catch {}
}

main().catch((e) => { console.error(e); process.exit(1); });
