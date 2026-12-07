(() => {
// =====================================================================
// 直式動態故事：所有動畫都放在同一條 GSAP 時間軸上
// 網頁播放和逐格輸出影片（?render）看到的畫面完全一樣
// =====================================================================
const D = DATA;
const T = D.totals;
const PAID = D.paid && D.paid.usd > 0 ? D.paid : null;
const RENDER = new URLSearchParams(location.search).has('render');
if (RENDER) document.body.classList.add('render');
const stage = document.getElementById('stage');
const frame = document.getElementById('frame');
const isAll = D.meta.year === 'all';
const YEAR = isAll ? '全部' : String(D.meta.year);

const C = { code: '#ff7a59', cowork: '#f3b53f', codex: '#41c9b2', chat: '#b9a2ff', automation: '#857a6f', ink: '#15120f', cream: '#f6efe4', hi: '#ffd9a8' };
const SRCNAME = { code: 'Claude Code', cowork: 'Cowork', codex: 'Codex', chat: 'claude.ai 聊天', automation: '自動化腳本' };

const fmt = (n, d = 0) => Number(n || 0).toLocaleString('zh-TW', { maximumFractionDigits: d, minimumFractionDigits: d });
const cjk = (n) => {
  n = Number(n || 0);
  if (n >= 1e8) return [fmt(n / 1e8, n >= 1e10 ? 0 : 1), '億'];
  if (n >= 1e4) return [fmt(n / 1e4, n >= 1e6 ? 0 : 1), '萬'];
  return [fmt(n), ''];
};
const md = (d) => (d ? `${Number(d.slice(5, 7))} 月 ${Number(d.slice(8, 10))} 日` : '');
const hourLabel = (h) => (h < 5 ? `凌晨 ${h} 點` : h < 12 ? `早上 ${h} 點` : h === 12 ? '中午 12 點' : h < 18 ? `下午 ${h - 12} 點` : `晚上 ${h - 12} 點`);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 固定種子的亂數：每次播放、每次輸出影片都一樣
let seed = 20261207;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

function el(tag, cls, html, parent) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  if (parent) parent.appendChild(e);
  return e;
}
// 把一段字拆成一個一個字，才能逐字動
function chars(parent, text, cls = 'h') {
  const e = el('div', cls, null, parent);
  for (const part of String(text).split(/(<em[^>]*>.*?<\/em>)/)) {
    const m = part.match(/^<em(?: style="([^"]*)")?>(.*?)<\/em>$/);
    const holder = m ? el('em', null, null, e) : e;
    if (m && m[1]) holder.setAttribute('style', m[1]);
    for (const ch of m ? m[2] : part) {
      const s = el('span', 'ch', ch === ' ' ? '&nbsp;' : esc(ch), holder);
    }
  }
  return e;
}

const tl = gsap.timeline({ paused: true });
const scenes = [];
let cursor = 0;

const WIPES = {
  up: ['inset(100% 0% 0% 0%)', 'inset(0% 0% 0% 0%)'],
  left: ['inset(0% 0% 0% 100%)', 'inset(0% 0% 0% 0%)'],
  circle: ['circle(0% at 50% 55%)', 'circle(80% at 50% 55%)'],
  diag: ['polygon(0% 0%, 0% 0%, 0% 0%, 0% 0%)', 'polygon(0% 0%, 200% 0%, 0% 200%, 0% 0%)'],
};

function scene(id, dur, bg, build, opt = {}) {
  const root = el('div', 'scene', null, stage);
  root.dataset.id = id;
  const back = el('div', 'scene-bg', null, root);
  back.style.background = bg;
  const fx = el('div', 'scene-fx', null, root);
  const box = el('div', 'scene-box' + (opt.center ? ' center' : ''), null, root);
  box.style.color = opt.color || '#f5eee4';
  const t0 = cursor;
  const [from, to] = WIPES[opt.wipe || 'up'];
  gsap.set(root, { zIndex: scenes.length + 1 });
  gsap.set(back, { clipPath: from });
  tl.set(root, { visibility: 'visible' }, t0);
  tl.to(back, { clipPath: to, duration: t0 === 0 ? 0.01 : 0.7, ease: 'power3.inOut' }, t0);
  build({ box, fx, root, t: t0 + (t0 === 0 ? 0.1 : 0.45), end: t0 + dur });
  if (!opt.last) {
    tl.to(box, { y: -70, autoAlpha: 0, duration: 0.4, ease: 'power2.in' }, t0 + dur - 0.3);
    tl.set(root, { visibility: 'hidden' }, t0 + dur + 0.75);
  }
  scenes.push({ id, t0, dur });
  cursor += dur;
}

// 常用動作
const rise = (targets, t, o = {}) => {
  gsap.set(targets, { y: o.y ?? 90, autoAlpha: 0, rotation: o.rot ?? 0 });
  tl.to(targets, { y: 0, autoAlpha: 1, rotation: 0, duration: o.d ?? 0.7, ease: o.ease ?? 'back.out(1.6)', stagger: o.s ?? 0.03 }, t);
};
const fade = (targets, t, d = 0.6) => {
  gsap.set(targets, { autoAlpha: 0, y: 30 });
  tl.to(targets, { autoAlpha: 1, y: 0, duration: d, ease: 'power2.out' }, t);
};
const counter = (node, value, t, d = 1.6, decimals = 0, ease = 'power3.out') => {
  const o = { v: 0 };
  node.textContent = fmt(0, decimals);
  tl.to(o, { v: value, duration: d, ease, onUpdate: () => { node.textContent = fmt(o.v, decimals); } }, t);
};
const pop = (target, t, s = 1.08) => tl.to(target, { scale: s, duration: 0.14, yoyo: true, repeat: 1, ease: 'power2.out' }, t);
const megaRow = (box, unit, color) => {
  const row = el('div', 'row', null, box);
  const n = el('div', 'mega', '0', row);
  if (color) n.style.color = color;
  const u = el('div', 'unit', esc(unit), row);
  return { row, n, u };
};

// =====================================================================
// 各場景
// =====================================================================
const EMPTY = !T.wallHours && !T.prompts;

// 1. 開場
scene('intro', 4.4, 'radial-gradient(1100px 900px at 85% 100%,#5a2717,transparent 60%),radial-gradient(900px 800px at 0% 0%,#173a34,transparent 60%),#15120f', ({ box, fx, t }) => {
  for (let i = 0; i < 14; i++) {
    const d = el('div', 'dotp', null, fx);
    const sz = 8 + rnd() * 26;
    Object.assign(d.style, { left: rnd() * 1080 + 'px', top: rnd() * 1920 + 'px', width: sz + 'px', height: sz + 'px', background: [C.code, C.cowork, C.codex, C.chat][i % 4], opacity: 0.7 });
    gsap.set(d, { scale: 0 });
    tl.to(d, { scale: 1, duration: 0.6, ease: 'back.out(2)' }, t + 0.2 + rnd() * 0.8);
    tl.to(d, { y: -200 - rnd() * 300, duration: 4.2, ease: 'none' }, t);
  }
  el('div', 'k', 'AGENT RECAP', box);
  const digits = el('div', 'digits', null, box);
  const label = isAll ? 'ALL' : YEAR;
  [...label].forEach((ch, i) => {
    const s = el('span', null, esc(ch), digits);
    s.style.color = [C.code, C.cowork, C.codex, C.chat][i % 4];
  });
  rise(digits.children, t + 0.1, { y: 260, rot: 14, s: 0.09, d: 0.9 });
  const a = el('div', 'h wipe', '你和 AI 的', box);
  const b = el('div', 'h wipe', '這一年', box);
  a.style.fontSize = b.style.fontSize = '120px';
  tl.to(a, { clipPath: 'inset(0 0% 0 0)', duration: 0.6, ease: 'power3.out' }, t + 0.8);
  tl.to(b, { clipPath: 'inset(0 0% 0 0)', duration: 0.6, ease: 'power3.out' }, t + 1.05);
  const s = el('div', 'sub', '只讀你電腦裡的紀錄，沒有上傳任何東西', box);
  s.style.fontSize = '40px';
  fade(s, t + 1.6);
  tl.to(digits.children, { y: -16, duration: 1.2, ease: 'sine.inOut', stagger: { each: 0.12, yoyo: true, repeat: 1 } }, t + 1.3);
});

if (EMPTY) {
  scene('empty', 6, '#2a1d16', ({ box, t }) => {
    rise(chars(box, '這台電腦上還找不到紀錄').children, t);
    const s = el('div', 'sub', '換一台常用的電腦試試，或用 --extra 匯入另一台的 .claude 資料夾', box);
    fade(s, t + 0.8);
  }, { last: true });
} else {

// 2. 一起工作的時間
const workdays = Math.round(T.wallHours / 8);
scene('hours', 5.6, '#ff5a36', ({ box, t }) => {
  const k = el('div', 'k', isAll ? '到目前為止，你和 AI 一起工作了' : `${YEAR} 年，你和 AI 一起工作了`, box);
  fade(k, t);
  const { row, n, u } = megaRow(box, '小時');
  n.style.fontSize = '330px';
  gsap.set(row, { scale: 0.6, autoAlpha: 0, transformOrigin: '0% 100%' });
  tl.to(row, { scale: 1, autoAlpha: 1, duration: 0.6, ease: 'back.out(1.8)' }, t + 0.15);
  counter(n, T.wallHours, t + 0.2, 1.7);
  pop(row, t + 1.9);
  const per = workdays > 100 ? Math.ceil(workdays / 100) : 1;
  const count = Math.min(100, Math.ceil(workdays / per));
  const sq = el('div', 'squares', null, box);
  sq.style.gridTemplateColumns = `repeat(${Math.min(14, count)}, 46px)`;
  for (let i = 0; i < count; i++) el('i', null, null, sq);
  gsap.set(sq.children, { scale: 0, rotation: -40 });
  tl.to(sq.children, { scale: 1, rotation: 0, duration: 0.4, ease: 'back.out(2.2)', stagger: { amount: 1.3, from: 'start' } }, t + 1.7);
  const s = el('div', 'sub', `差不多是 <b>${fmt(workdays)} 個工作天</b>${per > 1 ? `（一格 ${per} 天）` : ''}`, box);
  s.style.color = '#1a0f0a';
  fade(s, t + 2.6);
}, { wipe: 'circle', color: '#1a0f0a' });

// 3. 平行
scene('parallel', 5.2, '#1d2b78', ({ box, t }) => {
  rise(chars(box, '但同一時間，替你做事的 AI 不只一個').children, t, { s: 0.02 });
  box.lastChild.style.fontSize = '70px';
  const lanes = el('div', 'lanes', null, box);
  const K = Math.max(3, Math.min(6, Math.round(T.parallelX * 2) + 1));
  const cols = [C.code, C.codex, C.cowork, C.chat, '#7fa2ff', C.code];
  for (let i = 0; i < K; i++) {
    const lane = el('div', 'lane', null, lanes);
    let x = rnd() * 8;
    while (x < 92) {
      const w = 8 + rnd() * 26;
      const b = el('b', null, null, lane);
      Object.assign(b.style, { left: x + '%', width: Math.min(w, 100 - x) + '%', background: cols[i] });
      gsap.set(b, { scaleX: 0 });
      tl.to(b, { scaleX: 1, duration: 0.5, ease: 'power2.out' }, t + 0.5 + (x / 100) * 2.2 + i * 0.05);
      x += w + 3 + rnd() * 8;
    }
  }
  fade(lanes, t + 0.4, 0.4);
  const lbl = el('div', 'k', 'AI 總共替你做了', box);
  fade(lbl, t + 1.2);
  const { row, n } = megaRow(box, '小時', C.hi);
  fade(row, t + 1.3);
  counter(n, T.agentHours, t + 1.3, 1.6);
  const s = el('div', 'sub', `平均有 <b style="color:${C.hi}">${fmt(T.parallelX, 1)} 個</b> AI 同時在跑`, box);
  fade(s, t + 2.6);
}, { wipe: 'left' });

// 4. 在哪裡用
const srcs = ['code', 'cowork', 'codex', 'chat'].map((k) => [k, D.bySource[k]?.hours || 0]).filter(([, h]) => h > 0);
const srcTotal = srcs.reduce((a, [, h]) => a + h, 0) || 1;
const topSrc = srcs.slice().sort((a, b) => b[1] - a[1])[0] || ['code', 0];
scene('where', 5.4, C.cream, ({ box, t }) => {
  fade(el('div', 'k', '你最常待在', box), t);
  const name = chars(box, SRCNAME[topSrc[0]], 'h');
  name.style.fontSize = SRCNAME[topSrc[0]].length > 8 ? '128px' : '150px';
  name.style.whiteSpace = 'nowrap';
  name.style.color = C[topSrc[0]] === C.cowork ? '#c98a12' : C[topSrc[0]];
  rise(name.children, t + 0.2, { y: 140, s: 0.05 });
  const { row, n, u } = megaRow(box, '的時間');
  n.style.fontSize = '220px';
  u.style.fontSize = '64px';
  fade(row, t + 0.8);
  const pctV = Math.round((topSrc[1] / srcTotal) * 100);
  const o = { v: 0 };
  n.textContent = '0%';
  tl.to(o, { v: pctV, duration: 1.2, ease: 'power3.out', onUpdate: () => { n.textContent = Math.round(o.v) + '%'; } }, t + 0.8);
  const stack = el('div', 'stack', null, box);
  const lg = el('div', 'legend2', null, box);
  srcs.forEach(([k, h], i) => {
    const seg = el('div', null, null, stack);
    seg.style.flex = `${h} 0 0`;
    seg.style.background = C[k];
    gsap.set(seg, { scaleX: 0 });
    tl.to(seg, { scaleX: 1, duration: 0.6, ease: 'power3.out' }, t + 1.6 + i * 0.25);
    const li = el('div', null, `<i style="background:${C[k]}"></i>${SRCNAME[k]}<span>${fmt(h)} 小時</span>`, lg);
    li.style.color = '#1a1612';
    fade(li, t + 1.7 + i * 0.25, 0.4);
  });
}, { wipe: 'circle', color: '#1a1612' });

// 5. 每個月
const months = D.months.filter((m) => Object.entries(m.hours || {}).some(([k, h]) => k !== 'automation' && h > 0.05));
const mTot = (m) => Object.entries(m.hours || {}).filter(([k]) => k !== 'automation').reduce((a, [, h]) => a + h, 0);
const peakM = months.slice().sort((a, b) => mTot(b) - mTot(a))[0];
if (months.length >= 2) scene('months', 5.8, '#0f3b35', ({ box, t }) => {
  fade(el('div', 'k', '一整年的起伏', box), t);
  const pm = peakM.month;
  const h = chars(box, `<em style="color:${C.hi}">${Number(pm.slice(5))} 月</em>是你最拚的一個月`, 'h');
  rise(h.querySelectorAll('.ch'), t + 0.1, { s: 0.025 });
  const ms = months.slice(-12);
  const max = Math.max(...ms.map(mTot), 1);
  const bars = el('div', 'bars', null, box);
  let peakCol = null;
  ms.forEach((m, i) => {
    const col = el('div', 'col', null, bars);
    const bar = el('div', 'bar', null, col);
    bar.style.height = (mTot(m) / max) * 100 + '%';
    for (const k of ['code', 'cowork', 'codex', 'chat']) {
      const v = m.hours[k] || 0;
      if (!v) continue;
      const seg = el('div', null, null, bar);
      seg.style.height = (v / mTot(m)) * 100 + '%';
      seg.style.background = C[k];
    }
    el('div', 'lbl', `${Number(m.month.slice(5))}月`, col);
    gsap.set(bar, { scaleY: 0 });
    tl.to(bar, { scaleY: 1, duration: 0.7, ease: 'back.out(1.3)' }, t + 0.7 + i * 0.09);
    if (m.month === pm) peakCol = col;
  });
  if (peakCol) {
    const tag = el('div', 'peak-tag', `${fmt(mTot(peakM))} 小時`, peakCol);
    tag.style.bottom = `calc(${(mTot(peakM) / max) * 100}% + 70px)`;
    tag.style.color = C.hi;
    gsap.set(tag, { y: -120, autoAlpha: 0 });
    tl.to(tag, { y: 0, autoAlpha: 1, duration: 0.6, ease: 'bounce.out' }, t + 2.1);
    const pb = peakCol.querySelector('.bar');
    tl.to(pb, { boxShadow: `0 0 60px ${C.hi}`, duration: 0.3, yoyo: true, repeat: 3 }, t + 2.3);
  }
}, { wipe: 'up' });

// 6. 每一天
scene('days', 5.8, '#2b1650', ({ box, t }) => {
  fade(el('div', 'k', '最長連續', box), t);
  const { row, n } = megaRow(box, '天沒停過', C.hi);
  fade(row, t + 0.05);
  counter(n, T.streak.len, t + 0.1, 1.4);
  const days = D.days;
  const keys = Object.keys(days).sort();
  let start, end;
  if (isAll) { start = new Date(keys[0] + 'T00:00:00'); end = new Date(keys[keys.length - 1] + 'T00:00:00'); }
  else { start = new Date(D.meta.year, 0, 1); end = new Date(D.meta.year, 11, 31); }
  start.setDate(start.getDate() - start.getDay());
  let weeks = Math.ceil((end - start) / 864e5 / 7) + 1;
  const cut = Math.max(0, weeks - 53);
  start.setDate(start.getDate() + cut * 7);
  weeks -= cut;
  const grid = el('div', 'heat2', null, box);
  grid.style.gridTemplateColumns = `repeat(${weeks}, 13px)`;
  const max = Math.max(...Object.values(days), 1);
  const lv = ['rgba(255,255,255,.07)', '#5c2d5e', '#a3456a', '#ee6a5a', '#ffb48f'];
  const streakCells = [];
  const key = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  for (let d = 0; d < 7; d++) {
    for (let w = 0; w < weeks; w++) {
      const dt = new Date(start);
      dt.setDate(start.getDate() + w * 7 + d);
      const k = key(dt);
      const m = days[k] || 0;
      const c = el('i', null, null, grid);
      const L = !m ? 0 : m < max * 0.08 ? 1 : m < max * 0.25 ? 2 : m < max * 0.5 ? 3 : 4;
      c.style.background = dt > end ? 'transparent' : lv[L];
      if (T.streak.from && k >= T.streak.from && k <= T.streak.to) streakCells.push([k, c]);
    }
  }
  gsap.set(grid.children, { scale: 0 });
  tl.to(grid.children, { scale: 1, duration: 0.35, ease: 'back.out(2)', stagger: { grid: [7, weeks], from: [3, 0], amount: 1.2 } }, t + 0.5);
  streakCells.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (streakCells.length) tl.to(streakCells.map((x) => x[1]), { backgroundColor: '#fff3c4', boxShadow: '0 0 14px #ffe08a', duration: 0.2, stagger: 1.1 / streakCells.length }, t + 1.9);
  const s = el('div', 'sub', `一共 <b>${fmt(T.activeDays)} 天</b>有開 AI<br>最忙的是 ${md(T.busiestDay?.date)}，那天 <b>${fmt(T.busiestDay?.hours, 1)} 小時</b>`, box);
  fade(s, t + 2.4);
}, { wipe: 'circle' });

// 7. 作息
scene('clock', 5.8, '#0b0d1f', ({ box, t }) => {
  fade(el('div', 'k', '你的作息', box), t);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 640 640');
  svg.style.width = '640px';
  svg.style.height = '640px';
  svg.style.alignSelf = 'center';
  box.appendChild(svg);
  const cx = 320, cy = 320, r0 = 92, R = 300;
  const hours = D.byHour;
  const max = Math.max(...hours, 1);
  const wedges = [];
  for (let h = 0; h < 24; h++) {
    const a0 = ((h / 24) * 360 - 90 + 1.4) * (Math.PI / 180);
    const a1 = (((h + 1) / 24) * 360 - 90 - 1.4) * (Math.PI / 180);
    const rr = r0 + (hours[h] / max) * (R - r0);
    const p = (a, rad) => `${cx + rad * Math.cos(a)},${cy + rad * Math.sin(a)}`;
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', `M${p(a0, r0)} L${p(a0, rr)} A${rr},${rr} 0 0 1 ${p(a1, rr)} L${p(a1, r0)} A${r0},${r0} 0 0 0 ${p(a0, r0)}Z`);
    path.setAttribute('fill', h === T.peakHour ? C.hi : h >= 22 || h < 5 ? C.chat : C.code);
    path.setAttribute('opacity', String(0.35 + 0.65 * (hours[h] / max)));
    svg.appendChild(path);
    wedges.push(path);
  }
  for (const [h, lab] of [[0, '0'], [6, '6'], [12, '12'], [18, '18']]) {
    const a = ((h / 24) * 360 - 90) * (Math.PI / 180);
    const tx = document.createElementNS(NS, 'text');
    tx.setAttribute('x', cx + (r0 - 30) * Math.cos(a));
    tx.setAttribute('y', cy + (r0 - 30) * Math.sin(a) + 9);
    tx.setAttribute('text-anchor', 'middle');
    tx.setAttribute('font-size', '26');
    tx.setAttribute('font-weight', '700');
    tx.setAttribute('fill', 'rgba(255,255,255,.45)');
    tx.textContent = lab;
    svg.appendChild(tx);
  }
  const hand = document.createElementNS(NS, 'line');
  hand.setAttribute('x1', cx); hand.setAttribute('y1', cy); hand.setAttribute('x2', cx); hand.setAttribute('y2', cy - R - 10);
  hand.setAttribute('stroke', '#fff'); hand.setAttribute('stroke-width', '8'); hand.setAttribute('stroke-linecap', 'round');
  svg.appendChild(hand);
  gsap.set(wedges, { scale: 0, svgOrigin: `${cx} ${cy}` });
  tl.to(wedges, { scale: 1, duration: 0.5, ease: 'back.out(1.7)', stagger: 0.035 }, t + 0.2);
  gsap.set(hand, { rotation: 0, svgOrigin: `${cx} ${cy}`, autoAlpha: 0 });
  tl.to(hand, { autoAlpha: 1, duration: 0.2 }, t + 0.9);
  tl.to(hand, { rotation: 360 + (T.peakHour + 0.5) * 15, duration: 1.4, ease: 'power3.inOut' }, t + 0.9);
  const h = chars(box, `你最常在<em style="color:${C.hi}">${hourLabel(T.peakHour)}</em>找 AI`, 'h');
  h.style.fontSize = '76px';
  rise(h.querySelectorAll('.ch'), t + 2.1, { s: 0.025 });
  const night = T.latestNight;
  if (night) {
    const s = el('div', 'sub', `🌙 最晚一次是 ${md(night.date)} 凌晨 <b style="color:${C.chat}">${night.time}</b>`, box);
    fade(s, t + 3);
  }
}, { wipe: 'up' });

// 8. 說了多少
const [charN, charU] = cjk(T.chars);
scene('words', 5.8, '#ffcf3f', ({ box, fx, t }) => {
  fade(el('div', 'k', `你下了 ${fmt(T.prompts)} 個指令，一共打了`, box), t);
  const { row, n, u } = megaRow(box, `${charU}字`);
  n.style.color = '#1a1612';
  fade(row, t + 0.05);
  counter(n, parseFloat(charN.replace(/,/g, '')), t + 0.1, 1.5, charN.includes('.') ? 1 : 0);
  const cloud = el('div', 'chipcloud', null, box);
  const slots = [[0, -10], [-260, -175], [230, -180], [-290, 170], [260, 160], [-60, 200], [-330, 0]];
  D.openers.slice(0, 7).forEach(([w, c], i) => {
    const chip = el('div', 'chip2', `${esc(w)}<small>×${fmt(c)}</small>`, cloud);
    if (i === 0) { chip.style.background = '#e5452b'; chip.style.color = '#fff'; chip.style.fontSize = '72px'; }
    const [x, y] = slots[i];
    gsap.set(chip, { xPercent: -50, yPercent: -50, x: 0, y: 0, scale: 0, rotation: rnd() * 60 - 30 });
    tl.to(chip, { x, y, scale: 1, rotation: rnd() * 12 - 6, duration: 0.8, ease: 'back.out(1.8)' }, t + 1.4 + i * 0.1);
  });
  const novels = T.chars / 100000;
  const s = el('div', 'sub', `差不多是 <b>${fmt(novels, novels < 10 ? 1 : 0)} 本小說</b>的字數${D.openers[0] ? `，最常的開頭是「${esc(D.openers[0][0])}」` : ''}`, box);
  s.style.color = '#1a1612';
  fade(s, t + 2.5);
}, { wipe: 'left', color: '#1a1612' });

// 9. AI 動手
const perPrompt = Math.round(T.toolCalls / Math.max(1, T.prompts));
scene('tools', 5.4, '#0b1712', ({ box, t, end }) => {
  const h = chars(box, `你說一句，AI 平均動手<em style="color:#8fffcf">${fmt(perPrompt)} 次</em>`, 'h');
  h.style.fontSize = '76px';
  rise(h.querySelectorAll('.ch'), t, { s: 0.02 });
  const term = el('div', 'terminal', null, box);
  el('div', 'bar3', '<i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i>', term);
  const feed = el('div', 'feed', null, term);
  const pool = [];
  const tools = [...D.tools, ...D.codexTools.map(([k, v]) => [k, v])].filter(([k]) => k !== 'MCP');
  const tot = tools.reduce((a, [, v]) => a + v, 0) || 1;
  for (const [k, v] of tools) for (let i = 0; i < Math.max(1, Math.round((v / tot) * 40)); i++) pool.push(k);
  const verbs = { Bash: 'npm run build', Read: 'src/app.tsx', Write: 'README.md', Edit: 'styles.css', WebFetch: 'docs page', WebSearch: 'latest news', Agent: 'general-purpose', Skill: 'frontend-design', shell: 'git status', edit: 'index.html', web_search: 'pricing', image_gen: 'hero.png', view_image: 'screenshot.png', spawn_agent: 'worker' };
  const lines = [];
  for (let i = 0; i < 48; i++) {
    const k = pool[Math.floor(rnd() * pool.length)] || 'Bash';
    lines.push(`<div><span>▸</span>${esc(k)}  ${esc(verbs[k] || '')}</div>`);
  }
  feed.innerHTML = lines.join('');
  fade(term, t + 0.3, 0.4);
  tl.to(feed, { y: -(48 * 58 - 520), duration: end - t - 0.6, ease: 'power1.in' }, t + 0.4);
  const { row, n, u } = megaRow(box, '次', '#8fffcf');
  n.style.fontSize = '210px';
  u.style.fontSize = '70px';
  const lab = el('div', 'k', 'AI 一共呼叫了這麼多次工具', box);
  lab.style.marginTop = '-20px';
  fade(lab, t + 1);
  fade(row, t + 0.9);
  counter(n, T.toolCalls, t + 0.9, 2.2, 0, 'power2.out');
  if (T.linesWritten) {
    const s = el('div', 'sub', `Claude 還幫你寫了 <b>${fmt(T.linesWritten)} 行</b>程式和文字`, box);
    fade(s, t + 2.6);
  }
}, { wipe: 'up' });

// 10. token
const claudeModels = D.models.filter((m) => m.claude);
const [tokN, tokU] = cjk(T.claudeTokens);
if (T.claudeTokens) scene('tokens', 5.4, 'radial-gradient(1200px 1200px at 50% 45%,#ff8a5c,#d2361d 55%,#5a1309)', ({ box, fx, t }) => {
  for (let i = 0; i < 80; i++) {
    const d = el('div', 'dotp', null, fx);
    const a = rnd() * Math.PI * 2, r = 700 + rnd() * 500;
    const sz = 6 + rnd() * 14;
    Object.assign(d.style, { left: 540 + Math.cos(a) * r + 'px', top: 900 + Math.sin(a) * r + 'px', width: sz + 'px', height: sz + 'px', background: rnd() > 0.5 ? '#fff' : '#ffd9a8' });
    gsap.set(d, { autoAlpha: 0 });
    const st = t + rnd() * 2.6;
    tl.to(d, { autoAlpha: 1, duration: 0.1 }, st);
    tl.to(d, { x: -Math.cos(a) * r, y: -Math.sin(a) * r, scale: 0.2, duration: 0.9 + rnd() * 0.5, ease: 'power2.in' }, st);
    tl.to(d, { autoAlpha: 0, duration: 0.15 }, st + 1.1);
  }
  fade(el('div', 'k', `Claude ${isAll ? '' : '今年'}替你讀寫了`, box), t);
  const { row, n, u } = megaRow(box, tokU);
  n.style.fontSize = '340px';
  const tk = el('div', 'h', 'tokens', box);
  tk.style.fontSize = '96px';
  tk.style.marginTop = '-30px';
  fade(tk, t + 0.9);
  gsap.set(row, { scale: 0.15, autoAlpha: 0, transformOrigin: '30% 60%' });
  tl.to(row, { scale: 1, autoAlpha: 1, duration: 1.1, ease: 'expo.out' }, t + 0.3);
  counter(n, parseFloat(tokN.replace(/,/g, '')), t + 0.3, 1.6, tokN.includes('.') ? 1 : 0);
  if (claudeModels[0]) {
    const share = Math.round((claudeModels[0].tokens / T.claudeTokens) * 100);
    const s = el('div', 'sub', `其中 <b>${share}%</b> 來自 <b>${esc(claudeModels[0].name)}</b>`, box);
    fade(s, t + 2.1);
  }
  const s2 = el('div', 'sub', '大部分是重複讀取的快取，Agent 才記得住前面做過什麼', box);
  s2.style.fontSize = '40px';
  s2.style.opacity = '.75';
  fade(s2, t + 2.6);
}, { wipe: 'circle' });

// 11. 模型時間軸
const tlModels = D.models.slice(0, 8).sort((a, b) => a.first - b.first);
if (tlModels.length >= 2) scene('models', 5.8, '#15120f', ({ box, t }) => {
  fade(el('div', 'k', '你的模型時間軸', box), t);
  const top = D.models[0];
  const h = chars(box, `最常用的是<em style="color:${C.code}">${esc(top.name)}</em>`, 'h');
  h.style.fontSize = '76px';
  rise(h.querySelectorAll('.ch'), t + 0.1, { s: 0.025 });
  const lo = Math.min(...tlModels.map((m) => m.first)), hi = Math.max(...tlModels.map((m) => m.last));
  const span = hi - lo || 1;
  const wrap = el('div', null, null, box);
  wrap.style.position = 'relative';
  const SWEEP = 2.6, st = t + 0.8;
  const maxTok = Math.max(...tlModels.map((m) => m.tokens));
  tlModels.forEach((m) => {
    const r = el('div', 'tl-row', null, wrap);
    const nm = el('div', 'nm', esc(m.name), r);
    const tr = el('div', 'tr', null, r);
    const b = el('b', null, null, tr);
    const x0 = ((m.first - lo) / span) * 100, x1 = ((m.last - lo) / span) * 100;
    Object.assign(b.style, { left: x0 + '%', width: Math.max(2, x1 - x0) + '%', background: m.claude ? C.code : C.codex, opacity: String(0.45 + 0.55 * Math.sqrt(m.tokens / maxTok)) });
    gsap.set(b, { scaleX: 0 });
    gsap.set(nm, { autoAlpha: 0.15 });
    const bs = st + (x0 / 100) * SWEEP;
    tl.to(nm, { autoAlpha: 1, duration: 0.25 }, bs);
    tl.to(b, { scaleX: 1, duration: Math.max(0.15, ((x1 - x0) / 100) * SWEEP), ease: 'none' }, bs);
  });
  const ph = el('div', 'playhead', null, wrap);
  ph.style.left = 'calc(270px)';
  gsap.set(ph, { autoAlpha: 0 });
  tl.to(ph, { autoAlpha: 1, duration: 0.2 }, st - 0.1);
  tl.to(ph, { left: '100%', duration: SWEEP, ease: 'none' }, st);
  tl.to(ph, { autoAlpha: 0, duration: 0.3 }, st + SWEEP);
  const ax = el('div', 'tl-axis', `<div></div><div><span>${new Date(lo).getFullYear()}/${new Date(lo).getMonth() + 1}</span><span>${new Date(hi).getFullYear()}/${new Date(hi).getMonth() + 1}</span></div>`, box);
  fade(ax, st);
}, { wipe: 'left' });

// 12. 換算成錢
if (T.costUSD > 0) scene('money', 5.6, '#e6eed2', ({ box, t }) => {
  fade(el('div', 'k', '如果照 API 價格計費', box), t);
  const rw = el('div', 'rwrap', null, box);
  const rc = el('div', 'receipt', null, rw);
  el('div', 'ttl', 'RECEIPT', rc);
  const rows = claudeModels.slice().sort((a, b) => b.cost - a.cost).slice(0, 5);
  const rowEls = rows.map((m) => el('div', 'r', `<span>${esc(m.name)}</span><span>US$${fmt(m.cost)}</span>`, rc));
  const rest = claudeModels.slice().sort((a, b) => b.cost - a.cost).slice(5).reduce((a, m) => a + m.cost, 0);
  if (rest > 1) rowEls.push(el('div', 'r', `<span>其他</span><span>US$${fmt(rest)}</span>`, rc));
  const tot = el('div', 'r tot', `<span>合計</span><span>US$${fmt(T.costUSD)}</span>`, rc);
  gsap.set(rc, { clipPath: 'inset(0% 0% 100% 0%)', y: -60 });
  tl.to(rc, { clipPath: 'inset(0% 0% 0% 0%)', y: 0, duration: 1.4, ease: 'steps(14)' }, t + 0.2);
  gsap.set([...rowEls, tot], { autoAlpha: 0, x: -40 });
  tl.to([...rowEls, tot], { autoAlpha: 1, x: 0, duration: 0.3, ease: 'power2.out', stagger: 0.16 }, t + 0.35);
  const stamp = el('div', 'stamp', `US$${fmt(T.costUSD)}`, rw);
  gsap.set(stamp, { scale: 2.6, autoAlpha: 0, rotation: -30 });
  tl.to(stamp, { scale: 1, autoAlpha: 1, rotation: -12, duration: 0.45, ease: 'power4.in' }, t + 2);
  tl.to(rc, { x: 10, duration: 0.05, yoyo: true, repeat: 5 }, t + 2.45);
  const s = el('div', 'sub', `約新台幣 <b>${cjk(T.costUSD * 32).join(' ')} 元</b>。${PAID ? '那你實際付了多少？' : '訂閱方案實際付的不是這個數字'}`, box);
  s.style.color = '#1a1612';
  s.style.fontSize = '42px';
  fade(s, t + 2.9);
}, { wipe: 'up', color: '#1a1612' });

// 12b. 實際付的訂閱費（使用者用 --plan／--paid 填）
if (PAID && T.costUSD > 0) scene('paid', 6, 'radial-gradient(1000px 900px at 50% 30%,#2b3a1c,#121510 70%)', ({ box, t }) => {
  fade(el('div', 'k', '但你今年實際付的訂閱費', box), t);
  const row = el('div', 'row', null, box);
  const cur = el('div', 'unit', 'US$', row);
  cur.style.marginRight = '18px';
  const n = el('div', 'mega', '0', row);
  n.style.color = '#d8f27a';
  fade(cur, t + 0.2, 0.4);
  counter(n, PAID.usd, t + 0.2, 1.3);
  const ntd = el('div', 'sub', `約新台幣 <b>${cjk(PAID.usd * 32).join(' ')} 元</b>`, box);
  ntd.style.fontSize = '42px';
  fade(ntd, t + 1.1);

  const cmp = el('div', 'vs', null, box);
  const mk = (label, v, w, col) => {
    const r = el('div', 'vs-row', null, cmp);
    el('div', 'l', esc(label), r);
    const tr = el('div', 'tr', null, r);
    const b = el('b', null, null, tr);
    b.style.width = w + '%';
    b.style.background = col;
    el('div', 'v', `US$${fmt(v)}`, r);
    gsap.set(b, { scaleX: 0 });
    return { r, b };
  };
  const api = mk('照 API 價格', T.costUSD, 100, '#e6eed2');
  const pw = Math.max(1.5, Math.min(100, (PAID.compareUSD / T.costUSD) * 100));
  const sub = mk(PAID.compareUSD < PAID.usd ? 'Claude 訂閱' : '實際訂閱', PAID.compareUSD, pw, '#d8f27a');
  fade([api.r, sub.r], t + 1.6, 0.4);
  tl.to(api.b, { scaleX: 1, duration: 0.9, ease: 'power3.out' }, t + 1.8);
  tl.to(sub.b, { scaleX: 1, duration: 0.5, ease: 'power3.out' }, t + 2.3);

  const ratio = T.costUSD / PAID.compareUSD;
  const msg = ratio >= 1.5
    ? `等於 1 塊錢<br>用出 <span style="color:#d8f27a">${fmt(ratio, ratio < 10 ? 1 : 0)} 塊</span>的 AI`
    : ratio >= 1 ? '訂閱費和 API 價差不多，剛好回本' : '訂閱費比 API 價還高，額度還有空間';
  const m = el('div', 'h', msg, box);
  m.style.fontSize = '84px';
  m.style.lineHeight = '1.25';
  m.style.marginTop = '70px';
  rise(m, t + 3.1, { y: 60 });
  if (ratio >= 1.5) pop(m, t + 3.9, 1.06);
}, { wipe: 'circle', color: '#f3f6e8' });

// 13. 工具箱冠軍
const champs = (D.skills.length >= 3 ? D.skills : D.mcp.length >= 3 ? D.mcp : D.tools).slice(0, 3);
const champKind = D.skills.length >= 3 ? '技能 Skill' : D.mcp.length >= 3 ? '外部工具 MCP' : '工具';
if (champs.length === 3) scene('kit', 5.6, '#3d1f6e', ({ box, t }) => {
  fade(el('div', 'k', `你最愛的${champKind}`, box), t);
  const pd = el('div', 'podium', null, box);
  const order = [[1, 2, 560, '#b9a2ff'], [0, 1, 760, C.hi], [2, 3, 420, C.code]];
  for (const [idx, rank, hgt, col] of order) {
    const p = el('div', 'p', null, pd);
    const nm = el('div', 'nm', esc(champs[idx][0]), p);
    const ct = el('div', 'ct', `${fmt(champs[idx][1])} 次`, p);
    const blk = el('div', 'blk', String(rank), p);
    blk.style.height = hgt + 'px';
    blk.style.background = col;
    blk.style.color = '#1a1230';
    gsap.set(blk, { scaleY: 0 });
    const st = t + 0.3 + (3 - rank) * 0.35;
    tl.to(blk, { scaleY: 1, duration: 0.7, ease: 'back.out(1.4)' }, st);
    gsap.set([nm, ct], { y: -80, autoAlpha: 0 });
    tl.to([nm, ct], { y: 0, autoAlpha: 1, duration: 0.5, ease: 'bounce.out', stagger: 0.08 }, st + 0.55);
  }
  if (D.skills.length >= 3 && D.mcp[0]) {
    const s = el('div', 'sub', `最常用的外部工具是 <b>${esc(D.mcp[0][0])}</b>`, box);
    s.style.fontSize = '42px';
    fade(s, t + 2.6);
  }
}, { wipe: 'circle' });

// 14. 帳號
const acc = T.accounts.claude || 0;
if (acc > 1) scene('accounts', 4.6, '#ff5a36', ({ box, t }) => {
  const h = chars(box, `這台電腦上出現過<em style="color:#fff">${acc} 個</em>Claude 帳號`, 'h');
  h.style.color = '#1a0f0a';
  rise(h.querySelectorAll('.ch'), t, { s: 0.02 });
  const av = el('div', 'avatars', null, box);
  const cols = [C.hi, C.codex, C.chat, C.cowork, '#fff', '#7fa2ff', '#ffb48f'];
  const items = [];
  for (let i = 0; i < Math.min(acc, 7); i++) {
    const a = el('i', null, String.fromCharCode(65 + i), av);
    a.style.background = cols[i % cols.length];
    const ang = (i / Math.min(acc, 7)) * Math.PI * 2 - Math.PI / 2;
    gsap.set(a, { x: Math.cos(ang) * 300, y: Math.sin(ang) * 220, scale: 0 });
    tl.to(a, { scale: 1, duration: 0.45, ease: 'back.out(2)' }, t + 0.4 + i * 0.12);
    items.push(a);
  }
  tl.to(items, { x: 0, y: 0, duration: 0.7, ease: 'power3.in', stagger: 0.04 }, t + 1.9);
  const one = el('i', null, '1', av);
  one.style.background = '#1a0f0a';
  one.style.color = '#ff5a36';
  gsap.set(one, { scale: 0 });
  tl.to(one, { scale: 1.6, duration: 0.5, ease: 'back.out(2.4)' }, t + 2.65);
  const s = el('div', 'sub', '換來換去也沒關係，全部合成一份回顧', box);
  s.style.color = '#1a0f0a';
  fade(s, t + 2.9);
}, { wipe: 'left', color: '#1a0f0a' });

// 15. 人格
scene('persona', 5.6, 'radial-gradient(1000px 900px at 50% 40%,#3a2a1c,#120f0c 70%)', ({ box, t }) => {
  fade(el('div', 'k', '你的 AI 工作人格是', box), t);
  const wrap = el('div', 'card3d', null, box);
  const card = el('div', 'pcard', null, wrap);
  const p = D.persona[0];
  el('div', 'glyph', esc([...p.title][0]), card);
  el('div', 't', esc(p.title), card);
  el('div', 'd', esc(p.desc), card);
  const q = el('div', 'qcard', '?', card);
  gsap.set(card, { rotationY: 0, transformPerspective: 2000 });
  gsap.set(wrap, { scale: 0.7, autoAlpha: 0 });
  tl.to(wrap, { scale: 1, autoAlpha: 1, duration: 0.5, ease: 'back.out(1.6)' }, t + 0.1);
  tl.to(card, { rotationY: 180, duration: 0.45, ease: 'power2.in' }, t + 1.0);
  tl.set(q, { autoAlpha: 0 }, t + 1.23);
  tl.set(card, { rotationY: -180 }, t + 1.45);
  tl.to(card, { rotationY: 0, duration: 0.7, ease: 'back.out(1.5)' }, t + 1.45);
  const others = D.persona.slice(1, 4);
  if (others.length) {
    const pills = el('div', 'pills', null, box);
    others.forEach((b) => el('div', 'pill', esc(b.title), pills));
    gsap.set(pills.children, { y: 60, autoAlpha: 0 });
    tl.to(pills.children, { y: 0, autoAlpha: 1, duration: 0.5, ease: 'back.out(2)', stagger: 0.12 }, t + 2.4);
  }
}, { wipe: 'up', center: true });

// 16. 結尾總整理
scene('outro', 6, 'radial-gradient(1100px 900px at 100% 100%,#5a2717,transparent 60%),radial-gradient(900px 800px at 0% 0%,#173a34,transparent 60%),#15120f', ({ box, t }) => {
  fade(el('div', 'k', `${isAll ? '' : YEAR + ' '}AI AGENT 年度回顧`, box), t);
  const h = chars(box, `和 AI 一起工作 <em style="color:${C.code}">${fmt(T.wallHours)}</em> 小時`, 'h');
  h.style.fontSize = '80px';
  rise(h.querySelectorAll('.ch'), t + 0.1, { s: 0.018 });
  const tiles = el('div', 'tiles', null, box);
  const [pn, pu] = cjk(T.prompts);
  const data = [
    [fmt(T.agentHours), 'AI 替我做事的小時', C.hi],
    [pn + pu, '個指令', C.cowork],
    [tokN + tokU, 'Claude tokens', C.code],
    [fmt(T.activeDays) + ' 天', '有開 AI', C.codex],
    [T.streak.len + ' 天', '最長連續', C.chat],
    ['US$' + cjk(T.costUSD).join(''), '換算 API 價', '#fff'],
  ];
  data.forEach(([v, l, col], i) => {
    const tile = el('div', 'tile', `<div class="v" style="color:${col}">${esc(v)}</div><div class="l">${esc(l)}</div>`, tiles);
    const dir = i % 2 ? 1 : -1;
    gsap.set(tile, { x: dir * 700, rotation: dir * 18, autoAlpha: 0 });
    tl.to(tile, { x: 0, rotation: 0, autoAlpha: 1, duration: 0.7, ease: 'back.out(1.3)' }, t + 0.7 + i * 0.13);
  });
  const per = el('div', 'h', `我是<span style="color:${C.hi}">${esc(D.persona[0].title)}</span>`, box);
  per.style.fontSize = '64px';
  fade(per, t + 1.8);
  const f = el('div', 'foot', 'agent-recap ・ 只讀本機紀錄產生', box);
  fade(f, t + 2.2);
}, { wipe: 'circle', last: true });
}

// =====================================================================
// 背景光暈（綁在時間軸上，逐格輸出也會一樣）
// =====================================================================
const amb = el('div', null, null, stage);
amb.id = 'ambient';
const blobs = [0, 1, 2].map(() => el('i', null, null, amb));
el('div', null, null, stage).id = 'grain';
const total = cursor;
const moveBlobs = (time) => {
  blobs.forEach((b, i) => {
    const x = 540 + Math.sin(time * (0.23 + i * 0.07) + i * 2) * 520 - 450;
    const y = 960 + Math.cos(time * (0.19 + i * 0.05) + i) * 820 - 450;
    b.style.transform = `translate(${x}px,${y}px) scale(${1 + 0.25 * Math.sin(time * 0.4 + i)})`;
  });
};
tl.to({}, { duration: total, ease: 'none', onUpdate() { moveBlobs(tl.time()); } }, 0);
moveBlobs(0);

// =====================================================================
// 播放器
// =====================================================================
function fit() {
  const s = RENDER ? 1 : Math.min(frame.clientWidth / 1080, frame.clientHeight / 1920);
  stage.style.transform = `scale(${s})`;
  stage.style.left = RENDER ? '0px' : (frame.clientWidth - 1080 * s) / 2 + 'px';
  stage.style.top = RENDER ? '0px' : (frame.clientHeight - 1920 * s) / 2 + 'px';
}
fit();
addEventListener('resize', fit);

window.__duration = total;
window.__scenes = scenes.map((s) => ({ ...s }));
window.__seek = (t) => { tl.time(t, false); };
window.__ready = (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => true);
if (RENDER) { tl.time(0); return; }

const segs = document.getElementById('segs');
segs.innerHTML = scenes.map(() => '<div><b></b></div>').join('');
const bars = [...segs.querySelectorAll('b')];
const endbox = document.getElementById('endbox');
const playBtn = document.getElementById('pp');
const cur = () => { const tt = tl.time(); let i = scenes.findIndex((s) => tt < s.t0 + s.dur); return i < 0 ? scenes.length - 1 : i; };
const ui = () => {
  const tt = tl.time();
  scenes.forEach((s, i) => { bars[i].style.width = Math.max(0, Math.min(1, (tt - s.t0) / s.dur)) * 100 + '%'; });
  endbox.classList.toggle('show', tt >= total - 0.05);
  playBtn.textContent = tl.paused() || tt >= total ? '▶' : '❚❚';
};
// 配樂：瀏覽器不允許有聲自動播放，第一次點畫面才開聲音
const bgm = MUSIC ? new Audio(MUSIC) : null;
const sndBtn = document.getElementById('snd');
const sndHint = document.getElementById('sndhint');
let soundOn = false;
const syncAudio = () => {
  if (!bgm) return;
  const playing = soundOn && !tl.paused() && tl.time() < total;
  if (!playing) { if (!bgm.paused) bgm.pause(); return; }
  if (Math.abs(bgm.currentTime - tl.time()) > 0.25) bgm.currentTime = Math.min(tl.time(), bgm.duration || tl.time());
  if (bgm.paused) bgm.play().catch(() => {});
};
const setSound = (on) => {
  soundOn = on;
  if (sndBtn) sndBtn.textContent = on ? '🔊' : '🔇';
  if (sndHint) sndHint.hidden = true;
  syncAudio();
};
if (bgm) {
  sndBtn.hidden = false;
  sndHint.hidden = false;
  sndBtn.onclick = (e) => { e.stopPropagation(); setSound(!soundOn); };
  frame.addEventListener('pointerdown', () => { if (!soundOn && sndHint && !sndHint.hidden) setSound(true); }, { once: true });
}
const uiAndSound = () => { ui(); syncAudio(); };
tl.eventCallback('onUpdate', uiAndSound);
tl.eventCallback('onComplete', uiAndSound);
const go = (i) => { i = Math.max(0, Math.min(scenes.length - 1, i)); tl.time(scenes[i].t0 + (i ? 0.05 : 0)); tl.play(); uiAndSound(); };
document.getElementById('tapL').onclick = () => { const i = cur(); go(tl.time() - scenes[i].t0 > 1.2 ? i : i - 1); };
document.getElementById('tapR').onclick = () => { const i = cur(); if (i === scenes.length - 1) tl.time(total); else go(i + 1); ui(); };
segs.onclick = (e) => { const d = e.target.closest('#segs > div'); if (d) go([...segs.children].indexOf(d)); };
playBtn.onclick = (e) => { e.stopPropagation(); if (tl.time() >= total) tl.restart(); else tl.paused(!tl.paused()); uiAndSound(); };
document.getElementById('replay').onclick = () => { tl.restart(); uiAndSound(); };
document.getElementById('more').onclick = () => document.getElementById('app').scrollIntoView({ behavior: 'smooth' });
document.getElementById('below').onclick = () => document.getElementById('app').scrollIntoView({ behavior: 'smooth' });
// 按住暫停（像限時動態）
let holdTimer = null, held = false;
frame.addEventListener('pointerdown', () => { held = false; holdTimer = setTimeout(() => { held = true; tl.pause(); uiAndSound(); }, 280); });
frame.addEventListener('pointerup', () => { clearTimeout(holdTimer); if (held) { tl.play(); uiAndSound(); } });
frame.addEventListener('click', (e) => { if (held) { e.stopPropagation(); held = false; } }, true);
document.addEventListener('keydown', (e) => {
  if (document.getElementById('player').getBoundingClientRect().bottom < 100) return;
  if (e.key === ' ') { e.preventDefault(); playBtn.click(); }
  if (e.key === 'ArrowRight') document.getElementById('tapR').click();
  if (e.key === 'ArrowLeft') document.getElementById('tapL').click();
});
// 捲到下面的完整數據時暫停
new IntersectionObserver(([e]) => { if (!e.isIntersecting) tl.pause(); uiAndSound(); }, { threshold: 0.3 }).observe(document.getElementById('player'));

// 在瀏覽器裡錄成影片（Chrome／Edge：分享這個分頁，只錄播放器那一塊）
document.getElementById('rec').onclick = async () => {
  const hint = '這個瀏覽器不能直接錄影。可以在終端機加上 --video 產生 1080×1920 的 MP4。';
  if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder) return alert(hint);
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30, displaySurface: 'browser' }, audio: !!bgm, preferCurrentTab: true, selfBrowserSurface: 'include' });
  } catch { return; }
  const [track] = stream.getVideoTracks();
  try { if (window.CropTarget && track.cropTo) await track.cropTo(await CropTarget.fromElement(frame)); } catch {}
  const mime = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 10e6 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = () => {
    stream.getTracks().forEach((x) => x.stop());
    document.body.classList.remove('recording');
    document.getElementById('rec-dot').style.display = 'none';
    const blob = new Blob(chunks, { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `agent-recap-${isAll ? 'all' : D.meta.year}.${mime.includes('mp4') ? 'mp4' : 'webm'}`;
    a.click();
  };
  document.body.classList.add('recording');
  document.getElementById('rec-dot').style.display = 'block';
  frame.scrollIntoView();
  tl.pause(0);
  await new Promise((r) => setTimeout(r, 700));
  if (bgm) setSound(true);
  rec.start(200);
  tl.play(0);
  syncAudio();
  const stopAt = () => { if (tl.time() >= total) setTimeout(() => rec.state !== 'inactive' && rec.stop(), 1500); else requestAnimationFrame(stopAt); };
  requestAnimationFrame(stopAt);
};

ui();
setTimeout(() => tl.play(), 500);
})();
