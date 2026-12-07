// 把報告的動態故事逐格輸出成 MP4（1080×1920）
// 只用本機的 Chrome／Edge／Chromium（DevTools 協定）＋ ffmpeg，不需要安裝 npm 套件
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

function which(cmd) {
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.split(/\r?\n/)[0].trim() : null;
}

export function findBrowser() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const c = [];
  if (process.platform === 'darwin') {
    c.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      '/Applications/Arc.app/Contents/MacOS/Arc',
    );
  } else if (process.platform === 'win32') {
    for (const base of [process.env['PROGRAMFILES'], process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean)) {
      c.push(path.join(base, 'Google/Chrome/Application/chrome.exe'), path.join(base, 'Microsoft/Edge/Application/msedge.exe'), path.join(base, 'Chromium/Application/chrome.exe'));
    }
  } else {
    for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']) { const p = which(n); if (p) c.push(p); }
  }
  return c.find((p) => fs.existsSync(p)) || null;
}

export function findFfmpeg() {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) return process.env.FFMPEG_PATH;
  return which('ffmpeg') || ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg'].find((p) => fs.existsSync(p)) || null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch(browserPath, w, h) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-recap-'));
  const proc = spawn(browserPath, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--allow-file-access-from-files',
    `--user-data-dir=${dir}`, '--remote-debugging-port=0', `--window-size=${w},${h}`, '--force-device-scale-factor=1', 'about:blank',
  ], { stdio: 'ignore' });
  const portFile = path.join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 150 && !fs.existsSync(portFile); i++) await sleep(100);
  if (!fs.existsSync(portFile)) { proc.kill(); throw new Error('瀏覽器沒有啟動成功'); }
  await sleep(50);
  const [port, wsPath] = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
  const ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('連不上瀏覽器')); });
  let id = 0;
  const pending = new Map();
  const waiters = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method) {
      for (const w of waiters.slice()) if (w.method === msg.method) { waiters.splice(waiters.indexOf(w), 1); w.res(msg.params); }
    }
  };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const mid = ++id;
    pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const waitFor = (method) => new Promise((res) => waiters.push({ method, res }));
  const close = () => { try { ws.close(); } catch {} proc.kill(); setTimeout(() => fs.rmSync(dir, { recursive: true, force: true }), 500); };
  return { send, waitFor, close };
}

async function openPage(htmlPath, w, h) {
  const browserPath = findBrowser();
  if (!browserPath) throw new Error('找不到 Chrome、Edge 或 Chromium。可以用 CHROME_PATH 指定瀏覽器位置。');
  const b = await launch(browserPath, w, h);
  const { targetId } = await b.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await b.send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => b.send(m, p, sessionId);
  await s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await s('Page.enable');
  const loaded = b.waitFor('Page.loadEventFired');
  await s('Page.navigate', { url: pathToFileURL(path.resolve(htmlPath)).href + '?render' });
  await loaded;
  const ev = async (expression, awaitPromise = false) => (await s('Runtime.evaluate', { expression, awaitPromise, returnByValue: true })).result.value;
  for (let i = 0; i < 100 && !(await ev('typeof window.__seek === "function"')); i++) await sleep(100);
  await ev('window.__ready', true);
  const duration = await ev('window.__duration');
  const shot = async (t, format = 'jpeg') => {
    await ev(`window.__seek(${t}); 0`);
    await ev('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))', true);
    const { data } = await s('Page.captureScreenshot', { format, quality: format === 'jpeg' ? 92 : undefined, fromSurface: true, captureBeyondViewport: false });
    return Buffer.from(data, 'base64');
  };
  return { duration, shot, ev, close: b.close };
}

export async function renderStills(htmlPath, outDir, times) {
  fs.mkdirSync(outDir, { recursive: true });
  const p = await openPage(htmlPath, 1080, 1920);
  try {
    if (times === 'ends') times = (await p.ev('window.__scenes')).map((sc) => +(sc.t0 + sc.dur - 0.45).toFixed(2));
    for (const t of times) fs.writeFileSync(path.join(outDir, `t${String(t).padStart(5, '0')}.png`), await p.shot(t, 'png'));
  } finally { p.close(); }
}

// 量配樂真正結束的位置（尾端的靜音不算）
function musicEnd(ffmpeg, file) {
  const r = spawnSync(ffmpeg, ['-hide_banner', '-i', file, '-af', 'silencedetect=noise=-45dB:d=0.5', '-f', 'null', '-'], { encoding: 'utf8' });
  const dur = Number((r.stderr.match(/Duration: (\d+):(\d+):([\d.]+)/) || []).slice(1).reduce((a, x, i) => a + Number(x) * [3600, 60, 1][i], 0));
  const starts = [...r.stderr.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...r.stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const last = starts[starts.length - 1];
  // 最後一段靜音一路延續到檔案結尾，就把它扣掉
  if (last != null && (ends.length < starts.length || Math.abs(ends[ends.length - 1] - dur) < 0.1)) return { dur, end: last };
  return { dur, end: dur };
}

// 把配樂混進影片：尾奏對齊片尾（±8% 內用 atempo 微調、不變調）、淡入淡出、響度 -14 LUFS
export function addMusic(videoPath, musicPath, outPath, videoDur) {
  const ffmpeg = findFfmpeg();
  const { end } = musicEnd(ffmpeg, musicPath);
  let tempo = end / videoDur;
  if (tempo < 0.92 || tempo > 1.08) tempo = 1; // 差太多就不拉，直接截斷加淡出
  const fadeOut = Math.min(3, videoDur / 10);
  const af = `${tempo !== 1 ? `atempo=${tempo.toFixed(4)},` : ''}atrim=0:${videoDur.toFixed(2)},afade=t=in:d=0.15,afade=t=out:st=${(videoDur - fadeOut).toFixed(2)}:d=${fadeOut},loudnorm=I=-14:TP=-1.5:LRA=11,alimiter=limit=0.84:level=false,aresample=48000`;
  const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', videoPath, '-i', musicPath, '-filter_complex', `[1:a]${af}[a]`, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', outPath], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('混音失敗：' + r.stderr);
  return { tempo };
}

export async function renderVideo(htmlPath, outPath, { fps = 30, onProgress, music } = {}) {
  const ffmpeg = findFfmpeg();
  if (!ffmpeg) throw new Error('找不到 ffmpeg。macOS 可以用 brew install ffmpeg 安裝，Windows 可以用 winget install ffmpeg。');
  const p = await openPage(htmlPath, 1080, 1920);
  const silent = music ? outPath.replace(/\.mp4$/, '') + '.silent.mp4' : outPath;
  const ff = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart', silent], { stdio: ['pipe', 'ignore', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg 結束代碼 ${code}`)))));
  try {
    const total = Math.ceil((p.duration + 1.5) * fps); // 結尾多停 1.5 秒
    for (let i = 0; i < total; i++) {
      const buf = await p.shot(Math.min(p.duration, i / fps));
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      if (onProgress && i % fps === 0) onProgress(i, total);
    }
  } finally {
    ff.stdin.end();
    p.close();
  }
  await done;
  let tempo = null;
  if (music) {
    const total = Math.ceil((p.duration + 1.5) * fps) / fps;
    ({ tempo } = addMusic(silent, music, outPath, total));
    fs.unlinkSync(silent);
  }
  return { duration: p.duration, tempo };
}
