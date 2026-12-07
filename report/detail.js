(() => {
const D = DATA;
const T = D.totals;
const SRC = {
  code: { name: 'Claude Code', color: 'var(--code)', hex: '#ff7a59' },
  cowork: { name: 'Cowork', color: 'var(--cowork)', hex: '#f3b53f' },
  codex: { name: 'Codex', color: 'var(--codex)', hex: '#41c9b2' },
  chat: { name: 'claude.ai 聊天', color: 'var(--chat)', hex: '#b9a2ff' },
  automation: { name: '自動化腳本', color: 'var(--automation)', hex: '#857a6f' },
};
const SURF = { desktop: 'Desktop App', terminal: '終端機', ide: '編輯器外掛', automation: '自動化腳本', cowork: 'Cowork', chat: '網頁／App 聊天', web: '網頁版' };
const YEAR = D.meta.year === 'all' ? '全部' : String(D.meta.year);
const isAll = D.meta.year === 'all';

// ---------- 工具 ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => Number(n || 0).toLocaleString('zh-TW', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const cjk = (n) => {
  n = Number(n || 0);
  if (n >= 1e8) return fmt(n / 1e8, n >= 1e10 ? 0 : 1) + ' 億';
  if (n >= 1e4) return fmt(n / 1e4, n >= 1e6 ? 0 : 1) + ' 萬';
  return fmt(n);
};
const cjkParts = (n) => { const s = cjk(n); const m = s.match(/^([\d,.]+)\s*(.*)$/); return m ? [m[1], m[2]] : [s, '']; };
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const md = (d) => { if (!d) return ''; const [y, m, dd] = d.split('-'); return `${Number(m)} 月 ${Number(dd)} 日`; };
const ym = (s) => { const [y, m] = s.split('-'); return isAll ? `${y} 年 ${Number(m)} 月` : `${Number(m)} 月`; };
const hourLabel = (h) => (h < 5 ? `凌晨 ${h} 點` : h < 12 ? `早上 ${h} 點` : h === 12 ? '中午 12 點' : h < 18 ? `下午 ${h - 12} 點` : `晚上 ${h - 12} 點`);
const sources = Object.keys(SRC).filter((k) => (D.bySource[k]?.hours || 0) + (D.bySource[k]?.agentHours || 0) > 0);

const sections = [];
const S = (id, html, cls = '') => sections.push(`<section id="${id}" class="${cls}"><div class="wrap">${html}</div></section>`);
const num = (v, d = 0) => `<span class="count" data-v="${v}" data-d="${d}">0</span>`;

const months = D.months.filter((m) => Object.values(m.hours || {}).some((h) => h > 0.05));
const mTotal = (m) => Object.entries(m.hours || {}).filter(([k]) => k !== 'automation').reduce((a, [, h]) => a + h, 0);
const EMPTY = !T.wallHours && !T.prompts;
if (EMPTY) S('empty', `
  <div class="kicker">找不到紀錄</div>
  <h2>這台電腦上還沒有 Claude Code、Cowork 或 Codex 的使用紀錄</h2>
  <div class="tip">如果你主要用的是另一台電腦，把那台的 <code>.claude</code>、<code>.codex</code> 資料夾複製過來，用 <code>--extra 資料夾</code> 一起算。如果你主要用 claude.ai 網頁或 App 聊天，到「設定 → 隱私 → 匯出資料」下載 zip，再用 <code>--chat 檔案</code> 匯入。</div>
`);
// ---------- 1. 時間 ----------
const workdays = T.wallHours / 8;
if (!EMPTY) {
S('time', `
  <div class="kicker reveal">一起工作的時間</div>
  <h2 class="reveal d1">${isAll ? '到目前為止' : `${YEAR} 年`}，你和 AI 一起工作了</h2>
  <div class="big reveal d2">${num(T.wallHours)}<small>小時</small></div>
  <p class="sub reveal d3">差不多是 <b>${fmt(workdays)} 個工作天</b>。這是你真的坐在電腦前、跟 AI 一來一往的時間，同時開好幾個視窗只算一次。</p>
  <div class="row reveal d4">
    <div class="stat"><div class="n">${num(T.agentHours)}</div><div class="l">AI 總共替你做事的小時數</div></div>
    <div class="stat"><div class="n">${num(T.parallelX, 1)} 倍</div><div class="l">平均同時有幾個 AI 在跑</div></div>
    <div class="stat"><div class="n">${num(T.activeDays)}</div><div class="l">有開 AI 的天數</div></div>
  </div>
`);

// ---------- 2. 在哪裡用 ----------
const srcHours = sources.map((k) => [k, k === 'automation' ? D.bySource[k].agentHours : D.bySource[k].hours]);
const srcTotal = srcHours.reduce((a, [, h]) => a + h, 0);
const topSrc = srcHours.filter(([k]) => k !== 'automation').sort((a, b) => b[1] - a[1])[0];
const surfaces = Object.entries(D.surfaces).filter(([k]) => k !== 'automation').sort((a, b) => b[1] - a[1]);
const surfTotal = surfaces.reduce((a, [, n]) => a + n, 0);
S('where', `
  <div class="kicker reveal">你都在哪裡用</div>
  <h2 class="reveal d1">最常待的地方是 <em>${SRC[topSrc?.[0]]?.name || '—'}</em>，占了 ${pct(topSrc?.[1], srcTotal)}% 的時間</h2>
  <div class="bar-stack reveal d2">${srcHours.map(([k, h]) => `<div data-grow="${h}" style="flex-grow:0;background:${SRC[k].color}" title="${SRC[k].name} ${fmt(h)} 小時"></div>`).join('')}</div>
  <div class="legend reveal d2">${srcHours.map(([k, h]) => `<span><span class="dot" style="background:${SRC[k].color}"></span>${SRC[k].name} ${fmt(h)} 小時</span>`).join('')}</div>
  <div class="cols reveal d3">
    <div><h3>開工的入口（工作階段數）</h3><div class="list">${surfaces.map(([k, n]) => bar(SURF[k] || k, n, surfaces[0][1], 'var(--paper)', fmt(n))).join('')}</div>${D.surfaces.automation ? `<p class="note" style="margin-top:12px">另外還有 ${fmt(D.surfaces.automation)} 個由腳本自動啟動的工作階段，沒有算進你的時間。</p>` : ''}</div>
    <div><h3>各工具的指令數</h3><div class="list">${Object.entries(D.promptsBySource).sort((a, b) => b[1] - a[1]).map(([k, n]) => bar(SRC[k]?.name || k, n, Math.max(...Object.values(D.promptsBySource)), SRC[k]?.color, fmt(n))).join('')}</div></div>
  </div>
  ${(D.bySource.chat?.sessions || 0) === 0 ? `<div class="tip reveal d4">這裡還沒有 claude.ai 網頁／App 的聊天紀錄，因為那些存在雲端、不在你電腦裡。到 claude.ai 的「設定 → 隱私 → 匯出資料」，每個帳號各下載一份 zip，放進「下載」資料夾再跑一次就會自動算進來。</div>` : ''}
`);

function bar(name, v, max, color, label) {
  return `<div class="li"><span class="name" title="${esc(name)}">${esc(name)}</span><span class="track"><span class="fill" data-w="${max ? (v / max) * 100 : 0}" style="background:${color}"></span></span><span class="v">${label}</span></div>`;
}

// ---------- 3. 每個月 ----------
const peakM = months.slice().sort((a, b) => mTotal(b) - mTotal(a))[0];
S('months', `
  <div class="kicker reveal">一整年的起伏</div>
  <h2 class="reveal d1">${peakM ? `<em>${ym(peakM.month)}</em> 是你最拚的一個月，用了 ${fmt(mTotal(peakM))} 小時` : '還沒有足夠的資料'}</h2>
  <div class="reveal d2" style="margin-top:30px">${monthChart(months)}</div>
  <div class="legend reveal d3">${sources.map((k) => `<span><span class="dot" style="background:${SRC[k].color}"></span>${SRC[k].name}</span>`).join('')}</div>
`);

function monthChart(ms) {
  if (!ms.length) return '';
  const W = 960, Hh = 340, pad = 34, bw = Math.min(56, (W - pad) / ms.length - 10);
  const max = Math.max(...ms.map((m) => Object.values(m.hours).reduce((a, b) => a + b, 0)), 1);
  const step = (W - pad) / ms.length;
  let g = '';
  ms.forEach((m, i) => {
    let y = Hh - 30;
    const x = pad + i * step + (step - bw) / 2;
    for (const k of Object.keys(SRC)) {
      const h = m.hours[k] || 0;
      if (!h) continue;
      const bh = (h / max) * (Hh - 60);
      y -= bh;
      g += `<rect class="grow" x="${x}" y="${y}" width="${bw}" height="${bh}" rx="3" fill="${SRC[k].hex}"><title>${SRC[k].name} ${fmt(h, 1)} 小時</title></rect>`;
    }
    const tot = mTotal(m);
    g += `<text x="${x + bw / 2}" y="${y - 8}" text-anchor="middle" font-size="13" fill="#a99d90">${fmt(tot)}</text>`;
    const [yy, mm] = m.month.split('-');
    g += `<text x="${x + bw / 2}" y="${Hh - 8}" text-anchor="middle" font-size="13" fill="#6f655b">${isAll && (i === 0 || mm === '01') ? yy.slice(2) + '/' : ''}${Number(mm)}月</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="每月使用時數">${g}</svg>`;
}

// ---------- 4. 熱力圖 ----------
S('days', `
  <div class="kicker reveal">每一天</div>
  <h2 class="reveal d1">${fmt(T.activeDays)} 天有開 AI，最長連續 <em>${T.streak.len} 天</em>沒停過</h2>
  <p class="sub reveal d2" style="margin-top:12px">連續紀錄是 ${md(T.streak.from)} 到 ${md(T.streak.to)}。最忙的一天是 <b>${md(T.busiestDay?.date)}</b>，那天一共 ${fmt(T.busiestDay?.hours, 1)} 小時。</p>
  <div class="heat reveal d3">${heatmap()}</div>
`);

function heatmap() {
  const days = D.days;
  const keys = Object.keys(days).sort();
  if (!keys.length) return '';
  let start, end;
  if (isAll) { start = new Date(keys[0] + 'T00:00:00'); end = new Date(keys[keys.length - 1] + 'T00:00:00'); }
  else { start = new Date(D.meta.year, 0, 1); end = new Date(D.meta.year, 11, 31); }
  start.setDate(start.getDate() - start.getDay());
  const cell = 15, gap = 3;
  const weeks = Math.ceil((end - start) / 864e5 / 7) + 1;
  const max = Math.max(...Object.values(days));
  const lv = (m) => (!m ? 0 : m < max * 0.08 ? 1 : m < max * 0.25 ? 2 : m < max * 0.5 ? 3 : 4);
  const colors = ['#231d18', '#5a2a1c', '#9a4127', '#e0623f', '#ffb48f'];
  let g = '';
  let lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const dt = new Date(start); dt.setDate(start.getDate() + w * 7 + d);
      if (dt > end) continue;
      const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      const m = days[k] || 0;
      g += `<rect x="${30 + w * (cell + gap)}" y="${22 + d * (cell + gap)}" width="${cell}" height="${cell}" rx="3" fill="${colors[lv(m)]}"><title>${k}：${m ? fmt(m / 60, 1) + ' 小時' : '沒用'}</title></rect>`;
      if (d === 0 && dt.getDate() <= 7 && dt.getMonth() !== lastMonth) {
        lastMonth = dt.getMonth();
        g += `<text x="${30 + w * (cell + gap)}" y="14" font-size="12" fill="#6f655b">${dt.getMonth() + 1}月</text>`;
      }
    }
  }
  ['日', '', '二', '', '四', '', '六'].forEach((t, i) => { if (t) g += `<text x="0" y="${22 + i * (cell + gap) + 12}" font-size="11" fill="#6f655b">${t}</text>`; });
  const W = 30 + weeks * (cell + gap);
  return `<svg viewBox="0 0 ${W} ${22 + 7 * (cell + gap)}" width="${Math.max(W, 600)}" style="max-width:100%;min-width:640px">${g}</svg>`;
}

// ---------- 5. 時鐘 ----------
const night = T.latestNight;
S('clock', `
  <div class="kicker reveal">你的作息</div>
  <h2 class="reveal d1">你最常在 <em>${hourLabel(T.peakHour)}</em> 找 AI</h2>
  <div class="cols" style="align-items:center">
    <div class="reveal d2">${clock(D.byHour)}</div>
    <div class="reveal d3">
      ${night ? `<div class="stat" style="margin-bottom:16px"><div class="n">${night.time}</div><div class="l">最晚的一次，${md(night.date)} 凌晨還在下指令</div></div>` : ''}
      <div class="stat" style="margin-bottom:16px"><div class="n">${pct(T.nightShare * 1000, 1000)}%</div><div class="l">的指令在晚上 10 點到凌晨 5 點之間</div></div>
      <div class="stat"><div class="n">${pct(T.weekendShare * 1000, 1000)}%</div><div class="l">的指令在週末</div></div>
    </div>
  </div>
`);

function clock(hours) {
  const R = 150, r0 = 52, cx = 180, cy = 180;
  const max = Math.max(...hours, 1);
  let g = '';
  for (let h = 0; h < 24; h++) {
    const a0 = ((h / 24) * 360 - 90 + 1.2) * (Math.PI / 180);
    const a1 = (((h + 1) / 24) * 360 - 90 - 1.2) * (Math.PI / 180);
    const rr = r0 + (hours[h] / max) * (R - r0);
    const p = (a, rad) => `${cx + rad * Math.cos(a)},${cy + rad * Math.sin(a)}`;
    const col = h === T.peakHour ? '#ffd9a8' : h >= 22 || h < 5 ? '#b9a2ff' : '#ff7a59';
    g += `<path d="M${p(a0, r0)} L${p(a0, rr)} A${rr},${rr} 0 0 1 ${p(a1, rr)} L${p(a1, r0)} A${r0},${r0} 0 0 0 ${p(a0, r0)}Z" fill="${col}" opacity="${0.35 + 0.65 * (hours[h] / max)}"><title>${h}:00 到 ${h + 1}:00，${fmt(hours[h])} 個指令</title></path>`;
  }
  for (const [h, t] of [[0, '0'], [6, '6'], [12, '12'], [18, '18']]) {
    const a = ((h / 24) * 360 - 90) * (Math.PI / 180);
    g += `<text x="${cx + (R + 16) * Math.cos(a)}" y="${cy + (R + 16) * Math.sin(a) + 4}" text-anchor="middle" font-size="13" fill="#6f655b">${t}</text>`;
  }
  g += `<text x="${cx}" y="${cy + 6}" text-anchor="middle" font-size="16" fill="#a99d90">24 小時</text>`;
  return `<svg viewBox="0 0 360 360" width="100%" style="max-width:380px">${g}</svg>`;
}

// ---------- 6. 你說了多少 ----------
const novels = T.chars / 100000;
S('words', `
  <div class="kicker reveal">你說了多少</div>
  <h2 class="reveal d1">你下了 ${fmt(T.prompts)} 個指令，一共打了</h2>
  <div class="big reveal d2">${num(cjkParts(T.chars)[0], 1)}<small>${cjkParts(T.chars)[1]}字</small></div>
  <p class="sub reveal d3">大約是 <b>${fmt(novels, 1)} 本小說</b>的字數（一本抓 10 萬字）。平均一個指令 ${fmt(T.avgPromptChars)} 字，最長的一次寫了 ${fmt(T.longestPromptChars)} 字。</p>
  ${D.openers.length ? `<div class="reveal d4" style="margin-top:28px"><div class="kicker" style="margin-bottom:0">你最常這樣開頭</div><div class="chips">${D.openers.map(([w, n]) => `<span class="chip">${esc(w.trim())}<i>${fmt(n)}</i></span>`).join('')}</div></div>` : ''}
`);

// ---------- 7. AI 替你做了什麼 ----------
const subCalls = D.subagents.reduce((a, [, n]) => a + n, 0);
S('did', `
  <div class="kicker reveal">AI 替你做了什麼</div>
  <h2 class="reveal d1">你說一句，AI 平均動手 <em>${fmt(T.toolCalls / Math.max(1, T.prompts), 0)} 次</em></h2>
  <div class="row reveal d2">
    <div class="stat"><div class="n">${num(T.toolCalls)}</div><div class="l">次工具呼叫（跑指令、讀檔、改檔、上網）</div></div>
    <div class="stat"><div class="n">${num(T.linesWritten)}</div><div class="l">行程式碼和文字是 Claude 寫的</div></div>
    <div class="stat"><div class="n">${num(T.subSessions)}</div><div class="l">個子代理被派出去分工</div></div>
  </div>
  <div class="cols reveal d3">
    <div><h3>Claude 最常用的工具</h3><div class="list">${D.tools.slice(0, 8).map(([k, n]) => bar(toolName(k), n, D.tools[0][1], 'var(--code)', fmt(n))).join('')}</div></div>
    ${D.codexTools.length ? `<div><h3>Codex 最常用的工具</h3><div class="list">${D.codexTools.slice(0, 8).map(([k, n]) => bar(toolName(k), n, D.codexTools[0][1], 'var(--codex)', fmt(n))).join('')}</div></div>` : ''}
  </div>
`);

function toolName(k) {
  const map = { Bash: '跑指令 Bash', Read: '讀檔 Read', Write: '寫檔 Write', Edit: '改檔 Edit', WebFetch: '讀網頁 WebFetch', WebSearch: '搜尋 WebSearch', Agent: '派子代理 Agent', Task: '派子代理 Task', Skill: '用技能 Skill', MCP: '外部工具 MCP', Grep: '搜尋程式 Grep', Glob: '找檔案 Glob', TodoWrite: '待辦清單', shell: '跑指令 shell', edit: '改檔 edit', web_search: '搜尋 web_search', image_gen: '產圖 image_gen', view_image: '看圖 view_image', spawn_agent: '派子代理 spawn_agent' };
  if (k.startsWith('mcp:')) return `MCP ${k.slice(4)}`;
  return map[k] || k;
}

// ---------- 8. 模型 ----------
const claudeModels = D.models.filter((m) => m.claude);
const otherModels = D.models.filter((m) => !m.claude);
const [tokN, tokU] = cjkParts(T.claudeTokens);
S('models', `
  <div class="kicker reveal">模型與 token</div>
  <h2 class="reveal d1">Claude 今年替你讀寫了</h2>
  <div class="big reveal d2">${num(tokN, tokN.includes('.') ? 1 : 0)}<small>${tokU} tokens</small></div>
  <p class="sub reveal d3">其中 ${pct(claudeModels[0]?.tokens, T.claudeTokens)}% 來自 <b>${esc(claudeModels[0]?.name || '—')}</b>。大部分是重複讀取的快取，這也是 Agent 能長時間記得上下文的原因。${otherModels.length ? `Codex 另外用了 ${cjk(otherModels.reduce((a, m) => a + m.tokens, 0))} tokens。` : ''}</p>
  <div class="reveal d4" style="margin-top:26px"><div class="kicker" style="margin-bottom:6px">你的模型時間軸</div>${timeline(D.models.slice(0, 12))}</div>
`);

function timeline(ms) {
  if (!ms.length) return '';
  const lo = Math.min(...ms.map((m) => m.first)), hi = Math.max(...ms.map((m) => m.last));
  const W = 960, rowH = 30, left = 150;
  const sorted = ms.slice().sort((a, b) => a.first - b.first);
  const maxTok = Math.max(...ms.map((m) => m.tokens));
  let g = '';
  sorted.forEach((m, i) => {
    const x0 = left + ((m.first - lo) / (hi - lo || 1)) * (W - left - 20);
    const x1 = left + ((m.last - lo) / (hi - lo || 1)) * (W - left - 20);
    const y = 10 + i * rowH;
    const col = m.claude ? '#ff7a59' : '#41c9b2';
    g += `<text x="${left - 12}" y="${y + 15}" text-anchor="end" font-size="13" fill="#f5eee4">${esc(m.name)}</text>`;
    g += `<rect x="${x0}" y="${y + 4}" width="${Math.max(6, x1 - x0)}" height="14" rx="7" fill="${col}" opacity="${0.35 + 0.65 * Math.sqrt(m.tokens / maxTok)}"><title>${esc(m.name)}：${cjk(m.tokens)} tokens，${new Date(m.first).toLocaleDateString('zh-TW')} 到 ${new Date(m.last).toLocaleDateString('zh-TW')}</title></rect>`;
  });
  const H = 10 + sorted.length * rowH + 20;
  const d0 = new Date(lo), d1 = new Date(hi);
  g += `<text x="${left}" y="${H - 4}" font-size="12" fill="#6f655b">${d0.getFullYear()}/${d0.getMonth() + 1}</text><text x="${W - 20}" y="${H - 4}" text-anchor="end" font-size="12" fill="#6f655b">${d1.getFullYear()}/${d1.getMonth() + 1}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%">${g}</svg>`;
}

// ---------- 9. 換算成錢 ----------
const ntd = T.costUSD * 32;
S('money', `
  <div class="kicker reveal">如果照 API 價格算</div>
  <h2 class="reveal d1">這些 Claude 用量如果走 API 計費，大約要</h2>
  <div class="big reveal d2">US$${num(T.costUSD)}</div>
  <p class="sub reveal d3">約新台幣 <b>${cjk(ntd)} 元</b>（以 1 美元 32 元粗估）。${D.paid && D.paid.usd > 0
    ? `你今年實際付的訂閱費是 <b>US$${num(D.paid.usd)}</b>（約新台幣 ${cjk(D.paid.usd * 32)} 元），${T.costUSD >= D.paid.compareUSD * 1.5 ? `同樣的用量照 API 價格是它的 <b>${fmt(T.costUSD / D.paid.compareUSD, 1)} 倍</b>` : '跟 API 價格差不多'}。`
    : '訂閱方案實際付的錢不是這個數字，這只是讓你感受一下自己用了多少。想比較的話，用 <code>--plan</code> 或 <code>--paid</code> 填你實際付的訂閱費。'}</p>
  ${D.paid && D.paid.items.length > 1 ? `<div class="list reveal d4" style="margin-top:20px">${D.paid.items.map((p) => bar(p.months ? `${p.name} × ${p.months} 個月` : p.name, p.usd, D.paid.usd, 'var(--codex)', 'US$' + fmt(p.usd))).join('')}</div>` : ''}
  <div class="list reveal d4" style="margin-top:30px">${claudeModels.slice().sort((a, b) => b.cost - a.cost).slice(0, 7).map((m, i, arr) => bar(m.name, m.cost, arr[0].cost || 1, 'var(--hi)', 'US$' + fmt(m.cost))).join('')}</div>
  <p class="note">估算依 Anthropic 公開的 API 牌價：輸入、輸出、讀快取、寫快取分開算。Codex 等其他模型不計入金額。</p>
`);

// ---------- 10. 技能與外掛 ----------
if (D.skills.length || D.mcp.length || D.subagents.length) S('kit', `
  <div class="kicker reveal">你的工具箱</div>
  <h2 class="reveal d1">最愛的技能是 <em>${esc(D.skills[0]?.[0] || D.mcp[0]?.[0] || '—')}</em></h2>
  <div class="cols reveal d2">
    ${D.skills.length ? `<div><h3>技能 Skills</h3><div class="list">${D.skills.slice(0, 8).map(([k, n]) => bar(k, n, D.skills[0][1], 'var(--cowork)', fmt(n))).join('')}</div></div>` : ''}
    ${D.mcp.length ? `<div><h3>外部工具 MCP</h3><div class="list">${D.mcp.slice(0, 8).map(([k, n]) => bar(k, n, D.mcp[0][1], 'var(--codex)', fmt(n))).join('')}</div></div>` : ''}
    ${D.subagents.length ? `<div><h3>子代理類型</h3><div class="list">${D.subagents.slice(0, 6).map(([k, n]) => bar(k, n, D.subagents[0][1], 'var(--chat)', fmt(n))).join('')}</div></div>` : ''}
  </div>
`);

// ---------- 11. 專案 ----------
if (D.projects.length) S('projects', `
  <div class="kicker reveal">花最多時間的地方</div>
  <h2 class="reveal d1">你在 ${fmt(D.projectCount)} 個資料夾裡用過 AI，第一名是 <em>${esc(D.projects[0].name)}</em></h2>
  <div class="list reveal d2" style="margin-top:30px">${D.projects.slice(0, 10).map((p) => bar(p.name, p.hours, D.projects[0].hours, SRC[p.main]?.color || 'var(--code)', fmt(p.hours, 1) + ' 小時')).join('')}</div>
  ${T.longestStretch ? `<p class="sub reveal d3" style="margin-top:26px">最長一次不中斷，是 ${md(T.longestStretch.date)} 用 ${SRC[T.longestStretch.source]?.name || ''} 連續做了 <b>${fmt(T.longestStretch.hours, 1)} 小時</b>${T.longestStretch.project ? `（${esc(T.longestStretch.project)}）` : ''}。</p>` : ''}
  ${D.meta.anonymized ? '' : '<p class="note">要截圖分享又不想露出專案名稱，加上 <code>--anon</code> 重跑就會換成代號。</p>'}
`);

// ---------- 12. 帳號 ----------
const acc = T.accounts.claude || 0;
if (acc > 1) S('accounts', `
  <div class="kicker reveal">帳號</div>
  <h2 class="reveal d1">這台電腦上出現過</h2>
  <div class="big reveal d2">${num(acc)}<small>個 Claude 帳號</small></div>
  <p class="sub reveal d3">換來換去也沒關係，這份回顧把它們全部合在一起算了。帳號只拿來計數，不會顯示 Email。</p>
`);

// ---------- 13. 人格 ----------
S('persona', `
  <div class="kicker reveal">你的 AI 工作人格</div>
  <h2 class="reveal d1">你是 <em>${esc(D.persona[0].title)}</em></h2>
  <div class="badges reveal d2">${D.persona.map((b) => `<div class="badge"><div class="t">${esc(b.title)}</div><div class="d">${esc(b.desc)}</div></div>`).join('')}</div>
`);

// ---------- 14. 分享卡 ----------
S('share', `
  <div class="kicker reveal">分享</div>
  <h2 class="reveal d1">存一張圖，跟大家比比看</h2>
  <div class="share-row reveal d2">
    <canvas id="card" width="1080" height="1350"></canvas>
    <div class="btns">
      <button id="dl">下載圖片</button>
      <button class="ghost" id="cp">複製文字</button>
      <p class="note" style="margin-top:4px">圖卡只有總數，不含專案名稱與帳號。</p>
    </div>
  </div>
`);

}
// ---------- 15. 怎麼算的 ----------
const notes = D.notes || [];
const codeNote = notes.find((n) => n.source === 'code');
S('method', `
  <div class="kicker">怎麼算的</div>
  <h2>資料來源與算法</h2>
  <div class="method">
    <div><b>一起工作的時間</b>：把每一次你送出指令、AI 回覆、AI 呼叫工具的時間點排在一起，間隔 ${D.meta.idleGapMinutes} 分鐘以內的算同一段，超過就當你離開了。同時開好幾個視窗，重疊的時間只算一次。</div>
    <div><b>AI 替你做事的時數</b>：每個工作階段（含子代理）各自的時間加總，所以會比上面多，多出來的就是「平行」的部分。</div>
    <div><b>讀了哪些檔案</b>：Claude Code 的對話紀錄（${fmt(codeNote?.files || 0)} 個檔）、Claude Code 指令歷史、Claude Desktop 的工作階段清單與 Cowork、Codex 的資料庫與對話紀錄${D.meta.chatImported ? `、${D.meta.chatImported} 份 claude.ai 匯出檔` : ''}。</div>
    <div><b>可能少算的部分</b>：Claude Code 預設只保留 30 天的完整對話，更早的只剩指令歷史，所以那幾個月的時數會偏低。另一台電腦的紀錄可以複製過來，用 <code>--extra 資料夾</code> 一起算。claude.ai 網頁和 App 的聊天要先匯出再用 <code>--chat</code> 匯入。</div>
    <div><b>隱私</b>：程式只讀檔、不連網。這份 HTML 只存在你的電腦裡。</div>
    <div style="color:var(--dim)">產生時間 ${new Date(D.meta.generatedAt).toLocaleString('zh-TW')}，時區 ${esc(D.meta.tz)}，掃描花了 ${D.meta.scanSeconds ?? '?'} 秒。agent-recap 是社群做的開源工具，跟 Anthropic、OpenAI 沒有關係。</div>
  </div>
`, 'tall');

$('#app').innerHTML = sections.join('');

// ---------- 互動：進場動畫、數字跳動、長條 ----------
const dots = $('#dots');
const secs = [...document.querySelectorAll('section')];
dots.innerHTML = secs.map((s) => `<a href="#${s.id}" aria-label="${s.id}"></a>`).join('');
const dotEls = [...dots.children];

function countUp(el) {
  if (el.dataset.done) return;
  el.dataset.done = 1;
  const v = parseFloat(String(el.dataset.v).replace(/,/g, '')), d = Number(el.dataset.d || 0);
  const t0 = performance.now(), dur = 1400;
  const step = (t) => {
    const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 4);
    el.textContent = fmt(v * e, d);
    if (p < 1) requestAnimationFrame(step); else el.textContent = fmt(v, d);
  };
  requestAnimationFrame(step);
}
const io = new IntersectionObserver((ents) => {
  for (const e of ents) {
    if (!e.isIntersecting) continue;
    const s = e.target;
    s.classList.add('on');
    s.querySelectorAll('.count').forEach(countUp);
    s.querySelectorAll('.fill').forEach((f) => (f.style.width = f.dataset.w + '%'));
    s.querySelectorAll('[data-grow]').forEach((b) => (b.style.flexGrow = b.dataset.grow));
    dotEls.forEach((d, i) => d.classList.toggle('cur', secs[i] === s));
  }
}, { rootMargin: '-25% 0px -25% 0px', threshold: 0 });
secs.forEach((s) => io.observe(s));

document.addEventListener('keydown', (e) => {
  if (!['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(e.key)) return;
  const cur = dotEls.findIndex((d) => d.classList.contains('cur'));
  const next = e.key === 'ArrowUp' || e.key === 'PageUp' ? cur - 1 : cur + 1;
  if (secs[next]) { e.preventDefault(); secs[next].scrollIntoView({ behavior: 'smooth' }); }
});

// ---------- 分享卡 ----------
function drawCard() {
  const c = $('#card'), x = c.getContext('2d');
  const W = 1080, H = 1350;
  const F = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  const N = '"SF Pro Display","Helvetica Neue",Arial,' + F;
  x.fillStyle = '#15120f'; x.fillRect(0, 0, W, H);
  let gr = x.createRadialGradient(W * 0.9, H * 1.05, 50, W * 0.9, H * 1.05, 900);
  gr.addColorStop(0, '#5a2a18'); gr.addColorStop(1, 'rgba(21,18,15,0)');
  x.fillStyle = gr; x.fillRect(0, 0, W, H);
  gr = x.createRadialGradient(0, 0, 30, 0, 0, 700);
  gr.addColorStop(0, '#1d3a35'); gr.addColorStop(1, 'rgba(21,18,15,0)');
  x.fillStyle = gr; x.fillRect(0, 0, W, H);

  const L = 84;
  x.fillStyle = '#a99d90'; x.font = `600 30px ${F}`;
  x.fillText(`${isAll ? '' : YEAR + ' '}AI AGENT 年度回顧`, L, 130);
  const lg = x.createLinearGradient(L, 0, W - L, 0);
  lg.addColorStop(0, '#ff7a59'); lg.addColorStop(0.5, '#f3b53f'); lg.addColorStop(1, '#41c9b2');
  x.fillStyle = lg; x.font = `900 210px ${N}`;
  const hrs = fmt(T.wallHours);
  x.fillText(hrs, L - 8, 345);
  const hw = x.measureText(hrs).width;
  x.fillStyle = '#a99d90'; x.font = `700 48px ${F}`; x.fillText('小時', L + hw + 8, 345);
  x.fillStyle = '#f5eee4'; x.font = `700 40px ${F}`; x.fillText('和 AI 一起工作的時間', L, 415);

  const stats = [
    [fmt(T.agentHours), 'AI 替我做事的小時'],
    [cjk(T.prompts).replace(' ', ''), '個指令'],
    [cjk(T.claudeTokens).replace(' ', ''), 'Claude tokens'],
    [fmt(T.activeDays), '天有開 AI'],
    [T.streak.len + ' 天', '最長連續'],
    ['US$' + cjk(T.costUSD).replace(' ', ''), '換算 API 價'],
  ];
  stats.forEach(([v, l], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const sx = L + col * 470, sy = 540 + row * 150;
    x.fillStyle = '#f5eee4'; x.font = `800 64px ${N}`; x.fillText(v, sx, sy);
    x.fillStyle = '#a99d90'; x.font = `500 28px ${F}`; x.fillText(l, sx, sy + 44);
  });

  // 每月小長條
  const ms = months.slice(-12);
  if (ms.length) {
    const bx = L, by = 1080, bw = W - L * 2, bh = 110;
    const step = bw / ms.length, max = Math.max(...ms.map((m) => Object.values(m.hours).reduce((a, b) => a + b, 0)), 1);
    ms.forEach((m, i) => {
      let y = by;
      for (const k of Object.keys(SRC)) {
        const h = m.hours[k] || 0; if (!h) continue;
        const hh = (h / max) * bh; y -= hh;
        x.fillStyle = SRC[k].hex; x.fillRect(bx + i * step + 6, y, step - 12, hh);
      }
    });
  }
  x.fillStyle = '#ffd9a8'; x.font = `800 44px ${F}`;
  x.fillText(D.persona[0].title, L, 1180);
  x.fillStyle = '#6f655b'; x.font = `500 26px ${F}`;
  x.fillText('agent-recap ・ 只讀本機紀錄產生', L, 1270);
}
if ($('#card')) drawCard();
if ($('#dl')) $('#dl').onclick = () => {
  const a = document.createElement('a');
  a.download = `agent-recap-${YEAR}.png`;
  a.href = $('#card').toDataURL('image/png');
  a.click();
};
if ($('#cp')) $('#cp').onclick = async () => {
  const txt = `${isAll ? '' : YEAR + ' '}我的 AI Agent 年度回顧\n和 AI 一起工作 ${fmt(T.wallHours)} 小時，AI 替我做事 ${fmt(T.agentHours)} 小時\n下了 ${fmt(T.prompts)} 個指令，${T.activeDays} 天有開 AI，最長連續 ${T.streak.len} 天\nClaude 用了 ${cjk(T.claudeTokens)} tokens，換算 API 價約 US$${fmt(T.costUSD)}${D.paid && D.paid.usd > 0 ? `，實際訂閱費 US$${fmt(D.paid.usd)}` : ''}\n我的 AI 工作人格：${D.persona[0].title}`;
  try { await navigator.clipboard.writeText(txt); toast('已複製'); } catch { prompt('複製這段文字', txt); }
};
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 1600); }
})();
