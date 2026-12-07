import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { walk, eachLine, exists } from '../util.mjs';

// Codex 的紀錄有兩種存法：
//  1. 新版：~/.codex/state_N.sqlite（thread 清單）＋ thread_history_N.sqlite（每一則訊息、每一次工具呼叫）
//  2. 舊版：~/.codex/sessions/**/rollout-*.jsonl(.zst)
// 兩邊都讀，同一個 thread 只算一次（資料庫優先）。

export function codexHomes(extra = []) {
  const homes = new Set();
  if (process.env.CODEX_HOME) homes.add(process.env.CODEX_HOME);
  homes.add(path.join(os.homedir(), '.codex'));
  for (const e of extra) {
    const p = path.resolve(e);
    if (exists(path.join(p, '.codex'))) homes.add(path.join(p, '.codex'));
    else if (path.basename(p) === '.codex') homes.add(p);
  }
  return [...homes].filter(exists);
}

async function openSqlite() {
  const orig = process.emitWarning;
  process.emitWarning = (w, ...a) => { if (String(w).includes('SQLite')) return; return orig.call(process, w, ...a); };
  try {
    const { DatabaseSync } = await import('node:sqlite');
    return (file) => new DatabaseSync(file, { readOnly: true });
  } catch {
    return null;
  } finally {
    process.emitWarning = orig;
  }
}

function latestDb(home, prefix) {
  let names = [];
  try { names = fs.readdirSync(home); } catch { return null; }
  const m = names.map((n) => n.match(new RegExp(`^${prefix}_(\\d+)\\.sqlite$`))).filter(Boolean).sort((a, b) => Number(b[1]) - Number(a[1]));
  return m.length ? path.join(home, m[0][0]) : null;
}

const NOT_HUMAN = /^\s*(<heartbeat|<environment_context|<user_instructions|<app-context|<turn_aborted|<subagent|# AGENTS\.md|<permissions)/;

const surfaceOf = (originator, source) =>
  /desktop/i.test(originator || '') ? 'desktop'
    : /vscode/i.test(String(source || '')) ? 'ide'
      : /exec/i.test(originator || '') || source === 'exec' ? 'automation'
        : 'terminal';

const ITEM_TOOL = {
  commandExecution: 'shell',
  fileChange: 'edit',
  webSearch: 'web_search',
  imageGeneration: 'image_gen',
  imageView: 'view_image',
  collabAgentToolCall: 'spawn_agent',
  dynamicToolCall: 'dynamic_tool',
  sleep: 'sleep',
};

export async function scanCodex(col, { extra = [], onProgress } = {}) {
  const done = new Set(); // 已經算過的 thread id
  const orphans = new Map(); // 資料庫有 thread 但沒有訊息內容（舊版），等 rollout 檔補
  const open = await openSqlite();
  let dbThreads = 0;

  for (const home of codexHomes(extra)) {
    const stateDb = latestDb(home, 'state');
    const histDb = latestDb(home, 'thread_history');
    if (!open || !stateDb) continue;
    let state, hist;
    try { state = open(stateDb); } catch { continue; }
    const threads = new Map();
    try {
      for (const r of state.prepare('select * from threads').all()) {
        let src = r.source;
        try { src = JSON.parse(r.source); } catch {}
        threads.set(r.id, {
          id: r.id,
          created: r.created_at_ms || r.created_at * 1000,
          updated: r.updated_at_ms || r.updated_at * 1000,
          model: r.model,
          cwd: r.cwd,
          tokens: Number(r.tokens_used || 0),
          isSub: !!(src && typeof src === 'object' && src.subagent),
          surface: surfaceOf(r.originator, typeof src === 'string' ? src : ''),
          account: r.creator_account_id,
          rollout: r.rollout_path,
        });
      }
    } catch { state.close(); continue; }
    state.close();

    const withItems = new Set();
    if (histDb) {
      try {
        hist = open(histDb);
        const stmt = hist.prepare("select thread_id, created_at_ms, item_type, case when item_type in ('userMessage','mcpToolCall') then item_json end as j from thread_items order by thread_id, created_at_ms");
        for (const r of stmt.iterate()) {
          const t = threads.get(r.thread_id);
          if (!t) continue;
          const s = col.session(`codex:${t.id}`, { source: 'codex', surface: t.surface, project: t.cwd, isSub: t.isSub, account: t.account });
          withItems.add(t.id);
          if (!col.event(s, r.created_at_ms)) continue;
          if (r.item_type === 'userMessage') {
            if (t.isSub) continue;
            let text = '';
            try { text = (JSON.parse(r.j).content || []).map((c) => c.text || '').join(''); } catch {}
            if (!NOT_HUMAN.test(text)) col.prompt(s, r.created_at_ms, text);
          } else if (r.item_type === 'mcpToolCall') {
            let server = 'mcp';
            try { const j = JSON.parse(r.j); server = j.server === 'codex_apps' ? String(j.tool || '').split('.')[0] || server : j.server || server; } catch {}
            col.tool(s, `codex:mcp:${server}`);
          } else if (ITEM_TOOL[r.item_type]) {
            col.tool(s, `codex:${ITEM_TOOL[r.item_type]}`);
          }
        }
        hist.close();
      } catch (e) {
        col.notes.push({ source: 'codex', error: `讀不到 ${path.basename(histDb)}：${e.message}` });
      }
    }

    // token 用量：資料庫只有每個 thread 的總數，用最後活動時間記帳
    for (const t of threads.values()) {
      if (!withItems.has(t.id)) { orphans.set(t.id, t); continue; }
      done.add(t.id);
      dbThreads++;
      if (t.tokens > 0) {
        const s = col.sessions.get(`codex:${t.id}`);
        col.usage(s, t.updated || t.created, t.model || 'codex', { input: t.tokens });
      }
    }
  }

  // 舊版 rollout 檔
  const files = [];
  for (const h of codexHomes(extra)) for (const sub of ['sessions', 'archived_sessions']) {
    const dir = path.join(h, sub);
    if (exists(dir)) files.push(...walk(dir, (p) => /rollout-.*\.jsonl(\.zst)?$/.test(p)));
  }
  let n = 0;
  let skipped = 0;
  for (const file of files) {
    const id = (path.basename(file).match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/) || [])[1] || file;
    if (done.has(id)) continue;
    done.add(id);
    const ok = await scanRollout(col, file, id);
    if (!ok) skipped++;
    n++;
    if (onProgress && n % 50 === 0) onProgress(n, files.length);
  }
  // 兩邊都沒有內容的 thread：至少記下開始、結束時間與 token 總數
  let orphanCount = 0;
  for (const t of orphans.values()) {
    if (done.has(t.id)) continue;
    const s = col.session(`codex:${t.id}`, { source: 'codex', surface: t.surface, project: t.cwd, isSub: t.isSub, account: t.account, metaOnly: true });
    if (!col.event(s, t.created)) continue;
    if (t.updated && t.updated - t.created < 3 * 3600 * 1000) col.event(s, t.updated);
    if (t.tokens > 0) col.usage(s, t.updated || t.created, t.model || 'codex', { input: t.tokens });
    orphanCount++;
  }
  col.notes.push({ source: 'codex', dbThreads, rolloutFiles: n, skipped, metaOnly: orphanCount });
}

async function scanRollout(col, file, id) {
  let sess = null;
  let model = null;
  let sawUserEvent = false;
  const pendingUserItems = [];
  const ok = await eachLine(file, (line) => {
    const tsm = line.match(/^\{"timestamp":"([^"]+)"/);
    const ms = tsm ? Date.parse(tsm[1]) : NaN;
    if (line.includes('"type":"session_meta"')) {
      try {
        const p = JSON.parse(line).payload || {};
        const isSub = !!(p.source && typeof p.source === 'object' && p.source.subagent);
        sess = col.session(`codex:${p.id || id}`, { source: 'codex', surface: surfaceOf(p.originator, typeof p.source === 'string' ? p.source : ''), project: p.cwd || null, isSub });
      } catch {}
      return;
    }
    if (!sess) sess = col.session(`codex:${id}`, { source: 'codex', surface: 'terminal' });
    if (line.includes('"type":"turn_context"')) {
      const mm = line.match(/"model":"([^"]+)"/);
      if (mm) model = mm[1];
      return;
    }
    if (line.includes('"type":"world_state"')) return;
    if (!col.event(sess, ms)) return;
    if (line.includes('"type":"event_msg"')) {
      if (line.includes('"type":"user_message"')) {
        try {
          const p = JSON.parse(line).payload;
          sawUserEvent = true;
          if (!sess.isSub && !NOT_HUMAN.test(p.message || '')) col.prompt(sess, ms, p.message || '');
        } catch {}
      } else if (line.includes('"type":"token_count"') && line.includes('"last_token_usage"')) {
        try {
          const u = JSON.parse(line).payload?.info?.last_token_usage;
          if (u) {
            const cached = u.cached_input_tokens || 0;
            col.usage(sess, ms, model || 'codex', { input: Math.max(0, (u.input_tokens || 0) - cached), cacheRead: cached, output: u.output_tokens || 0 });
          }
        } catch {}
      }
      return;
    }
    if (line.includes('"type":"response_item"')) {
      if (line.includes('"type":"function_call"') || line.includes('"type":"custom_tool_call"')) {
        const nm = line.match(/"name":"([^"]+)"/);
        if (nm) col.tool(sess, `codex:${nm[1] === 'exec' || nm[1] === 'exec_command' ? 'shell' : nm[1]}`);
      } else if (line.includes('"role":"user"') && line.includes('"type":"message"')) {
        try {
          const p = JSON.parse(line).payload;
          pendingUserItems.push([ms, (p.content || []).map((c) => c.text || '').join('')]);
        } catch {}
      }
    }
  });
  if (sess && !sawUserEvent && !sess.isSub) {
    for (const [ms, text] of pendingUserItems) if (!NOT_HUMAN.test(text)) col.prompt(sess, ms, text);
  }
  return ok;
}
