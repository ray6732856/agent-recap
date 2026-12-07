import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { walk, eachLine, exists, parseTs } from '../util.mjs';

const HOME = os.homedir();

// Claude Code 的對話紀錄可能在這些地方
export function claudeCodeRoots(extra = []) {
  const roots = [];
  const add = (dir, source) => { if (exists(dir)) roots.push({ dir, source }); };
  // ~/.claude 以及 ~/.claude-xxx（多帳號常見的 CLAUDE_CONFIG_DIR）
  for (const name of safeList(HOME)) {
    if (name === '.claude' || name.startsWith('.claude-')) add(path.join(HOME, name, 'projects'), 'code');
  }
  if (process.env.CLAUDE_CONFIG_DIR) add(path.join(process.env.CLAUDE_CONFIG_DIR, 'projects'), 'code');
  add(path.join(HOME, '.config', 'claude', 'projects'), 'code');
  // Claude Desktop 的 Cowork（每個工作階段裡面有自己的 .claude/projects）
  for (const app of desktopDirs()) add(path.join(app, 'local-agent-mode-sessions'), 'cowork');
  for (const e of extra) {
    const p = path.resolve(e);
    if (exists(path.join(p, 'projects'))) add(path.join(p, 'projects'), 'code');
    else if (exists(path.join(p, '.claude', 'projects'))) add(path.join(p, '.claude', 'projects'), 'code');
    else add(p, 'code');
  }
  // 去掉重複或互相包含的路徑
  const seen = new Set();
  return roots.filter((r) => {
    const real = safeReal(r.dir);
    if (seen.has(real)) return false;
    seen.add(real);
    return true;
  });
}

export function desktopDirs() {
  const list = [];
  if (process.platform === 'darwin') {
    const base = path.join(HOME, 'Library', 'Application Support');
    for (const n of ['Claude', 'Claude-3p']) list.push(path.join(base, n));
  } else if (process.platform === 'win32') {
    const appdata = process.env.APPDATA || path.join(HOME, 'AppData', 'Roaming');
    list.push(path.join(appdata, 'Claude'), path.join(appdata, 'Claude-3p'));
  } else {
    list.push(path.join(HOME, '.config', 'Claude'));
  }
  return list.filter(exists);
}

function safeList(d) { try { return fs.readdirSync(d); } catch { return []; } }
function safeReal(p) { try { return fs.realpathSync(p); } catch { return p; } }

const SURFACE = (entrypoint, source) => {
  if (source === 'cowork') return 'cowork';
  if (!entrypoint) return 'terminal';
  if (entrypoint === 'claude-desktop') return 'desktop';
  if (entrypoint.startsWith('sdk')) return 'automation';
  if (entrypoint === 'cli') return 'terminal';
  if (/vscode|jetbrains|ide/.test(entrypoint)) return 'ide';
  if (/web|remote/.test(entrypoint)) return 'web';
  return 'terminal';
};

function promptText(msg) {
  const c = msg?.content;
  if (typeof c === 'string') return c;
  if (!Array.isArray(c)) return null;
  let text = '';
  for (const b of c) {
    if (b?.type === 'tool_result') return null;
    if (b?.type === 'text') text += b.text || '';
  }
  return text;
}

const NOT_HUMAN = /^\s*(<command-|<local-command|<system-reminder|<task-notification|<side-sessions-event|<ci-monitor-event|\[Request interrupted|Caveat: The messages below)/;

export async function scanClaudeCode(col, { extra = [], onProgress } = {}) {
  const roots = claudeCodeRoots(extra);
  let files = [];
  for (const r of roots) {
    for (const f of walk(r.dir, (p) => p.endsWith('.jsonl'))) {
      // Cowork 的資料夾裡只有 .claude/projects 底下才是對話紀錄
      if (r.source === 'cowork' && !f.includes(`${path.sep}.claude${path.sep}projects${path.sep}`)) continue;
      files.push({ file: f, source: r.source });
    }
  }
  col.notes.push({ source: 'code', roots: roots.map((r) => r.dir), files: files.length });

  let done = 0;
  for (const { file, source } of files) {
    const isSub = file.includes(`${path.sep}subagents${path.sep}`);
    const fileSessionId = path.basename(file, '.jsonl');
    let sess = null;
    let account = null;
    const getSess = (d) => {
      if (sess) return sess;
      const sid = isSub ? `${d.sessionId || 'x'}:${fileSessionId}` : d.sessionId || fileSessionId;
      sess = col.session(`cc:${sid}`, {
        source,
        surface: SURFACE(d.entrypoint, source),
        project: d.cwd || null,
        isSub,
        parent: isSub ? `cc:${d.sessionId}` : null,
        account,
      });
      return sess;
    };

    await eachLine(file, (line) => {
      if (line.includes('"session-owner"')) {
        try {
          const d = JSON.parse(line);
          if (d.type === 'session-owner') {
            account = d.accountUuid || null;
            col.account('claude', d.accountUuid);
            if (sess && !sess.account) sess.account = account;
          }
        } catch {}
        return;
      }
      const isUser = line.includes('"type":"user"');
      const isAsst = !isUser && line.includes('"type":"assistant"');
      if (!isUser && !isAsst) return;
      let d;
      try { d = JSON.parse(line); } catch { return; }
      if (d.type !== 'user' && d.type !== 'assistant') return;
      if (!col.once(d.uuid)) return;
      const ms = parseTs(d.timestamp);
      const s = getSess(d);
      if (!s.project && d.cwd) s.project = d.cwd;
      if (!col.event(s, ms)) return;

      if (d.type === 'user') {
        if (isSub || d.isSidechain || d.isMeta || d.isCompactSummary) return;
        if (d.promptSource === 'system') return;
        const text = promptText(d.message);
        if (text == null || NOT_HUMAN.test(text)) return;
        col.prompt(s, ms, text);
        return;
      }
      // assistant：同一則回覆串流時會拆成好幾行，用 message.id 去重
      const m = d.message || {};
      if (Array.isArray(m.content)) {
        for (const b of m.content) if (b?.type === 'tool_use' && b.name) col.tool(s, b.name, b.input);
      }
      if (m.usage && col.once(`usage:${m.id || d.uuid}:${d.requestId || ''}`)) {
        const u = m.usage;
        const cc = u.cache_creation || {};
        const w1h = cc.ephemeral_1h_input_tokens || 0;
        const w5m = cc.ephemeral_5m_input_tokens ?? Math.max(0, (u.cache_creation_input_tokens || 0) - w1h);
        col.usage(s, ms, m.model, {
          input: u.input_tokens || 0,
          output: u.output_tokens || 0,
          cacheRead: u.cache_read_input_tokens || 0,
          cacheWrite5m: w5m,
          cacheWrite1h: w1h,
        });
      }
    });
    done++;
    if (onProgress && done % 50 === 0) onProgress(done, files.length);
  }
  col.stat('code', 'files', files.length);
}

// ~/.claude/history.jsonl：每一次你按 Enter 的指令（只有指令，沒有回覆）
// 對話紀錄被自動清掉的月份，靠這份補回「你什麼時候在用」
export async function scanPromptHistory(col) {
  const files = [];
  for (const name of safeList(HOME)) {
    if (name === '.claude' || name.startsWith('.claude-')) {
      const f = path.join(HOME, name, 'history.jsonl');
      if (exists(f)) files.push(f);
    }
  }
  let added = 0;
  for (const f of files) {
    await eachLine(f, (line) => {
      let d;
      try { d = JSON.parse(line); } catch { return; }
      const ms = parseTs(d.timestamp);
      if (!col.inRange(ms)) return;
      const key = d.sessionId ? `cc:${d.sessionId}` : `hist:${d.project || '?'}:${new Date(ms).toDateString()}`;
      // 已經有完整紀錄的 session 就不重算
      const existing = col.sessions.get(key);
      if (existing && existing.times.length && !existing.fromHistory) return;
      const s = col.session(key, { source: 'code', surface: 'terminal', project: d.project || null, fromHistory: true });
      s.fromHistory = true;
      const text = typeof d.display === 'string' ? d.display : '';
      if (text.startsWith('/')) return;
      col.event(s, ms);
      col.prompt(s, ms, text);
      added++;
    });
  }
  col.notes.push({ source: 'history', files: files.length, prompts: added });
}

// Claude Desktop 的 Code 分頁會為每個 session 留一份小檔（含帳號、建立時間、模型）
export function scanDesktopMeta(col) {
  let n = 0;
  for (const app of desktopDirs()) {
    for (const sub of ['claude-code-sessions', 'local-agent-mode-sessions']) {
      const dir = path.join(app, sub);
      for (const acct of safeList(dir)) {
        if (!/^[0-9a-f-]{36}$/.test(acct)) continue;
        col.account('claude', acct);
        for (const f of walk(path.join(dir, acct), (p) => /local_[^/\\]+\.json$/.test(p))) {
          let d;
          try { d = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { continue; }
          n++;
          const key = d.cliSessionId ? `cc:${d.cliSessionId}` : null;
          if (key && col.sessions.has(key)) {
            const s = col.sessions.get(key);
            if (!s.account) s.account = acct;
            if (d.title && !s.title) s.title = d.title;
            continue;
          }
          // 沒有對話紀錄（已被清掉）的 session：用建立和最後活動時間補一個點
          const created = parseTs(d.createdAt);
          if (!col.inRange(created)) continue;
          const s = col.session(key || `desk:${d.sessionId}`, {
            source: sub === 'local-agent-mode-sessions' ? 'cowork' : 'code',
            surface: sub === 'local-agent-mode-sessions' ? 'cowork' : 'desktop',
            project: d.originCwd || d.cwd || (d.userSelectedFolders || [])[0] || null,
            account: acct,
            metaOnly: true,
            title: d.title,
          });
          col.event(s, created);
          if (d.initialMessage) col.prompt(s, created, d.initialMessage);
        }
      }
    }
  }
  col.notes.push({ source: 'desktop-meta', files: n });
}
