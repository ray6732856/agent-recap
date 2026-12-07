import path from 'node:path';
import { toSegments, segDuration, unionSegments, addSegmentsToDays, localDay, topN } from './util.mjs';

const H = 3600 * 1000;
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

function projectName(cwd, source) {
  if (!cwd) return source === 'chat' ? '一般聊天' : '未知';
  const s = String(cwd).replace(/\\/g, '/');
  if (/^\/sessions\//.test(s) || (source === 'cowork' && /\/outputs?$/.test(s))) return 'Cowork 工作區';
  if (/\/(private\/)?tmp\/|\/scratchpad/.test(s)) return '暫存區';
  const wt = s.match(/worktrees\/([^/]+)/);
  if (wt && /superpowers|\.claude/.test(s)) return wt[1];
  const parts = s.split('/').filter(Boolean);
  const cut = parts.indexOf('worktrees');
  if (cut > 0) return parts[cut - 1].replace(/^\./, '');
  const last = parts[parts.length - 1] || s;
  // 家目錄本身
  if (parts.length <= 2 && /^(Users|home)$/i.test(parts[0])) return '家目錄';
  return last;
}

function streaks(dayKeys) {
  const days = dayKeys.slice().sort();
  let best = { len: 0, from: null, to: null };
  let curLen = 0, curFrom = null, prev = null;
  for (const d of days) {
    const t = new Date(d + 'T00:00:00').getTime();
    if (prev != null && Math.round((t - prev) / 86400000) === 1) curLen++;
    else { curLen = 1; curFrom = d; }
    if (curLen > best.len) best = { len: curLen, from: curFrom, to: d };
    prev = t;
  }
  return best;
}

export function aggregate(col, { year, anonymize = false }) {
  const sessions = [...col.sessions.values()].filter((s) => s.times.length);
  const sources = ['code', 'cowork', 'codex', 'chat'];
  const per = {};
  for (const src of [...sources, 'automation']) per[src] = { segs: [], agentMs: 0, sessions: 0, subSessions: 0, prompts: 0, toolCalls: 0 };

  const projects = {};
  const surfaces = {};
  let longest = null;
  const allHumanSegs = [];
  let agentMs = 0;

  for (const s of sessions) {
    const segs = toSegments(s.times);
    const dur = segDuration(segs);
    const bucket = s.surface === 'automation' ? 'automation' : s.source;
    const p = per[bucket] || (per[bucket] = { segs: [], agentMs: 0, sessions: 0, subSessions: 0, prompts: 0, toolCalls: 0 });
    p.agentMs += dur;
    p.toolCalls += s.toolCalls;
    p.prompts += s.prompts;
    agentMs += dur;
    if (s.isSub) { p.subSessions++; continue; }
    p.sessions++;
    p.segs.push(...segs);
    surfaces[s.surface || 'terminal'] = (surfaces[s.surface || 'terminal'] || 0) + 1;
    if (bucket !== 'automation') allHumanSegs.push(...segs);
    const name = projectName(s.project, s.source);
    const pr = (projects[name] ||= { ms: 0, sessions: 0, sources: {} });
    pr.ms += dur;
    pr.sessions++;
    pr.sources[s.source] = (pr.sources[s.source] || 0) + dur;
    // 最長的一段不中斷工作
    for (const [a, b] of segs) {
      if (!longest || b - a > longest.ms) longest = { ms: b - a, start: a, project: name, source: s.source };
    }
  }

  const union = unionSegments(allHumanSegs);
  const wallMs = segDuration(union);
  const dayMs = {};
  addSegmentsToDays(union, dayMs);

  // 每月每個來源的時數
  const months = {};
  for (const [src, p] of Object.entries(per)) {
    const u = unionSegments(p.segs);
    p.wallMs = segDuration(u);
    const dm = {};
    addSegmentsToDays(u, dm);
    for (const [d, ms] of Object.entries(dm)) {
      const m = d.slice(0, 7);
      (months[m] ||= { hours: {}, tokens: {}, cost: {} }).hours[src] = round(((months[m].hours[src] || 0) * H + ms) / H, 2);
    }
  }
  for (const [m, t] of Object.entries(col.tokensByMonth)) (months[m] ||= { hours: {}, tokens: {}, cost: {} }).tokens = t;
  for (const [m, c] of Object.entries(col.costByMonth)) (months[m] ||= { hours: {}, tokens: {}, cost: {} }).cost = c;

  const activeDays = Object.keys(dayMs).filter((d) => dayMs[d] > 0);
  const busiest = Object.entries(dayMs).sort((a, b) => b[1] - a[1])[0];

  const models = Object.entries(col.models)
    .map(([name, m]) => ({ name, tokens: m.tokens, output: m.output, cost: round(m.cost, 2), calls: m.calls, first: m.first, last: m.last, sources: m.sources, claude: /Opus|Sonnet|Haiku|Fable|Mythos/.test(name) }))
    .sort((a, b) => b.tokens - a.tokens);
  const claudeModels = models.filter((m) => m.claude);
  const tokens = models.reduce((a, m) => a + m.tokens, 0);
  const claudeTokens = claudeModels.reduce((a, m) => a + m.tokens, 0);
  const cost = claudeModels.reduce((a, m) => a + m.cost, 0);

  const claudeTools = {};
  const codexTools = {};
  for (const [k, v] of Object.entries(col.tools)) {
    if (k.startsWith('codex:')) codexTools[k.slice(6)] = v;
    else if (!k.startsWith('chat:')) claudeTools[k] = v;
  }

  // 匿名化：專案名稱換成代號
  let projList = Object.entries(projects).map(([name, p]) => ({ name, hours: round(p.ms / H), sessions: p.sessions, main: Object.entries(p.sources).sort((a, b) => b[1] - a[1])[0]?.[0] })).sort((a, b) => b.hours - a.hours);
  if (anonymize) projList = projList.map((p, i) => ({ ...p, name: `專案 ${String.fromCharCode(65 + (i % 26))}${i >= 26 ? Math.floor(i / 26) : ''}` }));

  const pr = col.prompts;
  const nightPrompts = [22, 23, 0, 1, 2, 3, 4].reduce((a, h) => a + pr.byHour[h], 0);
  const weekendPrompts = pr.byWeekday[0] + pr.byWeekday[6];
  const peakHour = pr.byHour.indexOf(Math.max(...pr.byHour));

  const totals = {
    wallHours: round(wallMs / H),
    agentHours: round(agentMs / H),
    parallelX: wallMs ? round(agentMs / wallMs, 1) : 0,
    automationHours: round((per.automation?.agentMs || 0) / H),
    sessions: sessions.filter((s) => !s.isSub).length,
    subSessions: sessions.filter((s) => s.isSub).length,
    prompts: pr.count,
    chars: pr.chars,
    avgPromptChars: pr.count ? Math.round(pr.chars / pr.count) : 0,
    longestPromptChars: pr.longest,
    toolCalls: Object.values(per).reduce((a, p) => a + p.toolCalls, 0),
    tokens,
    claudeTokens,
    costUSD: round(cost, 0),
    linesWritten: col.linesWritten,
    activeDays: activeDays.length,
    streak: streaks(activeDays),
    busiestDay: busiest ? { date: busiest[0], hours: round(busiest[1] / H) } : null,
    longestStretch: longest ? { hours: round(longest.ms / H), date: localDay(longest.start), project: anonymize ? null : longest.project, source: longest.source } : null,
    latestNight: pr.latest ? { date: localDay(pr.latest.ms), time: new Date(pr.latest.ms).toTimeString().slice(0, 5) } : null,
    nightShare: pr.count ? round(nightPrompts / pr.count, 3) : 0,
    weekendShare: pr.count ? round(weekendPrompts / pr.count, 3) : 0,
    peakHour,
    accounts: Object.fromEntries(Object.entries(col.accounts).map(([k, v]) => [k, v.size])),
    firstDay: activeDays.sort()[0] || null,
  };

  const bySource = {};
  for (const [src, p] of Object.entries(per)) {
    bySource[src] = { hours: round((p.wallMs || 0) / H), agentHours: round(p.agentMs / H), sessions: p.sessions, subSessions: p.subSessions, prompts: p.prompts, toolCalls: p.toolCalls };
  }
  for (const m of models) for (const [src, n] of Object.entries(m.sources)) {
    if (bySource[src]) bySource[src].calls = (bySource[src].calls || 0) + n;
  }

  return {
    meta: {
      year,
      generatedAt: new Date().toISOString(),
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      platform: process.platform,
      anonymized: anonymize,
      idleGapMinutes: 10,
    },
    totals,
    bySource,
    surfaces,
    months: Object.entries(months).sort().map(([month, v]) => ({ month, ...v })),
    days: Object.fromEntries(Object.entries(dayMs).map(([d, ms]) => [d, Math.round(ms / 60000)])),
    byHour: pr.byHour,
    byWeekday: pr.byWeekday,
    promptsBySource: pr.bySource,
    models: models.map(({ sources, ...m }) => m),
    tools: topN(claudeTools, 12),
    skills: topN(col.skills, 10),
    mcp: topN(col.mcp, 10),
    subagents: topN(col.subagents, 8),
    codexTools: topN(codexTools, 8),
    projects: projList.slice(0, 12),
    projectCount: projList.length,
    openers: topN(pr.openers, 8),
    persona: persona(totals, col),
    notes: col.notes,
  };
}

function persona(t, col) {
  const badges = [];
  const subCalls = Object.values(col.subagents).reduce((a, b) => a + b, 0);
  if (t.parallelX >= 2.5) badges.push({ id: 'hydra', title: '分身指揮官', desc: `同一時間平均有 ${t.parallelX} 個 AI 在幫你做事` });
  if (t.nightShare >= 0.3) badges.push({ id: 'night', title: '夜行工程師', desc: `${Math.round(t.nightShare * 100)}% 的指令在晚上 10 點後送出` });
  if (t.avgPromptChars && t.avgPromptChars <= 40 && t.toolCalls / Math.max(1, t.prompts) >= 10) badges.push({ id: 'boss', title: '一句話老闆', desc: `平均一句 ${t.avgPromptChars} 字，AI 就做 ${Math.round(t.toolCalls / t.prompts)} 個動作` });
  if (t.avgPromptChars >= 250) badges.push({ id: 'spec', title: '規格書作家', desc: `平均每個指令 ${t.avgPromptChars} 字，交代得清清楚楚` });
  if (subCalls >= 200) badges.push({ id: 'manager', title: 'AI 小組長', desc: `派出 ${subCalls.toLocaleString()} 次子代理去分工` });
  if (t.weekendShare >= 0.3) badges.push({ id: 'weekend', title: '週末不打烊', desc: `${Math.round(t.weekendShare * 100)}% 的工作在週末` });
  if (t.streak.len >= 30) badges.push({ id: 'streak', title: '連續打卡王', desc: `連續 ${t.streak.len} 天都有開 AI` });
  if ((t.accounts.claude || 0) >= 3) badges.push({ id: 'multi', title: '多帳號玩家', desc: `這台電腦上出現過 ${t.accounts.claude} 個 Claude 帳號` });
  if (!badges.length) badges.push({ id: 'steady', title: '穩定合作夥伴', desc: '節奏穩定，跟 AI 合作得剛剛好' });
  return badges;
}
