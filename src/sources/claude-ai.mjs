import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { exists, parseTs } from '../util.mjs';

// claude.ai（網頁／App 聊天版）的對話不在本機，要從「設定 → 隱私 → 匯出資料」下載 zip。
// 每個帳號各匯出一份，全部丟給 --chat 就會合併計算。

function readZipEntries(buf, wanted) {
  // 找 End of Central Directory
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('不是有效的 zip 檔');
  let count = buf.readUInt16LE(eocd + 10);
  let cdOffset = buf.readUInt32LE(eocd + 16);
  const out = {};
  let p = cdOffset;
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    const base = path.basename(name);
    if (!wanted.includes(base)) continue;
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + lNameLen + lExtraLen;
    const data = buf.subarray(start, start + compSize);
    out[base] = method === 0 ? data : zlib.inflateRawSync(data);
  }
  return out;
}

function loadExport(p) {
  const stat = fs.statSync(p);
  if (stat.isDirectory()) {
    const read = (n) => (exists(path.join(p, n)) ? fs.readFileSync(path.join(p, n)) : null);
    return { conversations: read('conversations.json'), users: read('users.json') };
  }
  if (p.endsWith('.json')) return { conversations: fs.readFileSync(p), users: null };
  const e = readZipEntries(fs.readFileSync(p), ['conversations.json', 'users.json']);
  return { conversations: e['conversations.json'] || null, users: e['users.json'] || null };
}

// 自動在「下載」資料夾找 claude.ai 的匯出檔（檔名像 data-2026-12-01-....zip）
export function findChatExports() {
  const dl = path.join(os.homedir(), 'Downloads');
  let names = [];
  try { names = fs.readdirSync(dl); } catch { return []; }
  const found = [];
  for (const n of names) {
    if (!/^data-.*\.zip$/i.test(n)) continue;
    const f = path.join(dl, n);
    try {
      const buf = fs.readFileSync(f);
      if (buf.includes(Buffer.from('conversations.json'))) found.push(f);
    } catch {}
  }
  return found;
}

export function scanClaudeAi(col, paths) {
  const seenConv = new Set();
  let convCount = 0;
  for (const p of paths) {
    let data;
    try { data = loadExport(p); } catch (e) { col.notes.push({ source: 'chat', file: p, error: String(e.message || e) }); continue; }
    if (!data.conversations) { col.notes.push({ source: 'chat', file: p, error: '找不到 conversations.json' }); continue; }
    let convs;
    try { convs = JSON.parse(data.conversations.toString('utf8')); } catch { continue; }
    let acct = null;
    try { const u = JSON.parse(data.users?.toString('utf8') || '[]'); acct = (Array.isArray(u) ? u[0] : u)?.uuid || null; } catch {}
    for (const c of convs) {
      if (seenConv.has(c.uuid)) continue;
      seenConv.add(c.uuid);
      const account = c.account?.uuid || acct || p;
      col.account('claude', account);
      const s = col.session(`chat:${c.uuid}`, { source: 'chat', surface: 'chat', project: c.project?.name || null, account, title: c.name });
      let any = false;
      for (const m of c.chat_messages || []) {
        const ms = parseTs(m.created_at);
        if (!col.event(s, ms)) continue;
        any = true;
        if (m.sender === 'human') {
          const text = m.text || (m.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
          col.prompt(s, ms, text);
        } else {
          s.replies++;
          for (const b of m.content || []) if (b.type === 'tool_use' && b.name) col.tool(s, `chat:${b.name}`);
        }
      }
      if (any) convCount++;
    }
  }
  col.notes.push({ source: 'chat', files: paths.length, conversations: convCount });
}
