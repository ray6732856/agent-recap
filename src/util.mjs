import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import zlib from 'node:zlib';

export const IDLE_GAP_MS = 10 * 60 * 1000; // 兩個事件間隔超過 10 分鐘就當作中斷
export const TAIL_MS = 60 * 1000; // 每段活動最後補 1 分鐘（讀回覆的時間）

export function exists(p) {
  try { fs.accessSync(p); return true; } catch { return false; }
}

export function walk(dir, filter, out = [], depth = 0) {
  if (depth > 12) return out;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, filter, out, depth + 1);
    else if (e.isFile() && filter(p)) out.push(p);
  }
  return out;
}

// 逐行讀檔，支援 .zst（Node 22.15+ 內建 zstd）
export async function eachLine(file, fn) {
  let stream = fs.createReadStream(file);
  if (file.endsWith('.zst')) {
    if (typeof zlib.createZstdDecompress !== 'function') return false;
    stream = stream.pipe(zlib.createZstdDecompress());
  }
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  try {
    for await (const line of rl) {
      if (line) fn(line);
    }
  } catch {
    return false;
  }
  return true;
}

// 把一串時間戳切成「活動區段」
export function toSegments(times, gap = IDLE_GAP_MS, tail = TAIL_MS) {
  if (!times.length) return [];
  const t = Float64Array.from(times).sort();
  const segs = [];
  let s = t[0], e = t[0];
  for (let i = 1; i < t.length; i++) {
    if (t[i] - e > gap) { segs.push([s, e + tail]); s = t[i]; }
    e = t[i];
  }
  segs.push([s, e + tail]);
  return segs;
}

export function segDuration(segs) {
  let d = 0;
  for (const [s, e] of segs) d += e - s;
  return d;
}

// 多個 session 的區段取聯集（平行開好幾個視窗只算一次牆上時間）
export function unionSegments(segs) {
  if (!segs.length) return [];
  const a = segs.slice().sort((x, y) => x[0] - y[0]);
  const out = [a[0].slice()];
  for (let i = 1; i < a.length; i++) {
    const last = out[out.length - 1];
    if (a[i][0] <= last[1]) last[1] = Math.max(last[1], a[i][1]);
    else out.push(a[i].slice());
  }
  return out;
}

export function localDay(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function localMonth(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// 把區段的時長分攤到每一天（跨午夜會切開）
export function addSegmentsToDays(segs, dayMap) {
  for (const [s, e] of segs) {
    let cur = s;
    while (cur < e) {
      const d = new Date(cur);
      const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
      const end = Math.min(e, next);
      const k = localDay(cur);
      dayMap[k] = (dayMap[k] || 0) + (end - cur);
      cur = end;
    }
  }
}

export function inc(obj, key, n = 1) {
  obj[key] = (obj[key] || 0) + n;
}

export function topN(obj, n = 10) {
  return Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);
}

export function parseTs(v) {
  if (v == null) return NaN;
  if (typeof v === 'number') return v < 1e12 ? v * 1000 : v;
  if (/^\d+$/.test(v)) { const n = Number(v); return n < 1e12 ? n * 1000 : n; }
  return Date.parse(v);
}
