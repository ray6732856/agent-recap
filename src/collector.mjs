import { inc, localDay, localMonth, parseTs } from './util.mjs';
import { costUSD, prettyModel } from './pricing.mjs';

// 所有來源都把資料丟進同一個 Collector，最後再一起算
export class Collector {
  constructor({ from, to }) {
    this.from = from;
    this.to = to;
    this.sessions = new Map(); // key -> session
    this.seen = new Set(); // 去重：同一則訊息被複製到多個檔案時只算一次
    this.prompts = { automation: 0, count: 0, chars: 0, byHour: Array(24).fill(0), byWeekday: Array(7).fill(0), byDay: {}, bySource: {}, openers: {}, latest: null, longest: 0 };
    this.models = {}; // pretty -> { tokens, cost, calls, first, last, source }
    this.tokensByMonth = {}; // month -> { source -> tokens }
    this.costByMonth = {};
    this.tools = {}; // tool name -> count
    this.skills = {};
    this.mcp = {};
    this.subagents = {};
    this.linesWritten = 0;
    this.accounts = {}; // kind -> Set(id)
    this.notes = []; // 資料來源說明
    this.sourceStats = {}; // source -> { files, sessions }
  }

  inRange(ms) {
    return Number.isFinite(ms) && ms >= this.from && ms < this.to;
  }

  once(id) {
    if (!id) return true;
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    return true;
  }

  session(key, meta) {
    let s = this.sessions.get(key);
    if (!s) {
      s = { key, times: [], prompts: 0, replies: 0, toolCalls: 0, isSub: false, ...meta };
      this.sessions.set(key, s);
    } else {
      for (const [k, v] of Object.entries(meta)) if (v != null && s[k] == null) s[k] = v;
    }
    return s;
  }

  account(kind, id) {
    if (!id) return;
    (this.accounts[kind] ||= new Set()).add(id);
  }

  event(sess, ms) {
    if (!this.inRange(ms)) return false;
    sess.times.push(ms);
    return true;
  }

  prompt(sess, ms, text) {
    if (!this.inRange(ms)) return;
    sess.prompts++;
    const p = this.prompts;
    // 腳本自動送出的指令不算「你打的」
    if (sess.surface === 'automation') { p.automation = (p.automation || 0) + 1; return; }
    p.count++;
    const len = text ? [...text].length : 0;
    p.chars += len;
    if (len > p.longest) p.longest = len;
    const d = new Date(ms);
    p.byHour[d.getHours()]++;
    p.byWeekday[d.getDay()]++;
    inc(p.byDay, localDay(ms));
    inc(p.bySource, sess.source);
    // 「深夜」定義：00:00–05:00 之間最晚的一次
    const h = d.getHours() + d.getMinutes() / 60;
    if (h < 5 && (!p.latest || h > p.latest.h)) p.latest = { h, ms };
    if (text && !/^\s*</.test(text)) {
      const t = text.replace(/<[^>]{1,80}>[\s\S]*?<\/[^>]{1,80}>/g, '').replace(/\[(Image|Pasted)[^\]]*\]/gi, '').trim();
      if (/^[~\/.]|^[a-z]:\\|^https?:/i.test(t.trimStart())) return; // 開頭是路徑或網址
      const cleaned = t.replace(/^[\s\p{P}\p{S}]+/u, '');
      if (/^\p{Script=Han}/u.test(cleaned)) inc(p.openers, [...cleaned].slice(0, 2).join('').trim());
      else {
        const w = (cleaned.match(/^[a-z]+/i) || [''])[0].toLowerCase();
        if (w.length >= 2 && !['files', 'file', 'image', 'users', 'the'].includes(w)) inc(p.openers, w);
      }
    }
  }

  usage(sess, ms, model, u) {
    if (!this.inRange(ms) || !model || model === '<synthetic>') return;
    const name = prettyModel(model);
    const tokens = (u.input || 0) + (u.output || 0) + (u.cacheRead || 0) + (u.cacheWrite5m || 0) + (u.cacheWrite1h || 0);
    const cost = costUSD(model, u);
    const m = (this.models[name] ||= { tokens: 0, output: 0, cost: 0, calls: 0, first: ms, last: ms, sources: {} });
    m.tokens += tokens;
    m.output += u.output || 0;
    m.cost += cost;
    m.calls++;
    m.first = Math.min(m.first, ms);
    m.last = Math.max(m.last, ms);
    inc(m.sources, sess.source);
    const mon = localMonth(ms);
    inc((this.tokensByMonth[mon] ||= {}), sess.source, tokens);
    inc((this.costByMonth[mon] ||= {}), sess.source, cost);
    sess.cost = (sess.cost || 0) + cost;
    sess.replies++;
  }

  tool(sess, name, input) {
    sess.toolCalls++;
    if (name.startsWith('mcp__')) {
      const server = name.split('__')[1] || name;
      inc(this.mcp, server.replace(/^plugin_[^_]+_/, ''));
      inc(this.tools, 'MCP');
      return;
    }
    inc(this.tools, name);
    if (name === 'Skill' && input?.skill) inc(this.skills, String(input.skill));
    if ((name === 'Agent' || name === 'Task') && input) inc(this.subagents, String(input.subagent_type || 'general-purpose'));
    if (name === 'Write' && typeof input?.content === 'string') this.linesWritten += input.content.split('\n').length;
    if (name === 'Edit' && typeof input?.new_string === 'string') this.linesWritten += input.new_string.split('\n').length;
    if (name === 'MultiEdit' && Array.isArray(input?.edits)) for (const e of input.edits) this.linesWritten += String(e.new_string || '').split('\n').length;
  }

  stat(source, key, n = 1) {
    inc((this.sourceStats[source] ||= {}), key, n);
  }
}

export { parseTs };
