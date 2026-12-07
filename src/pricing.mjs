// Anthropic 官方 API 牌價（美元／每百萬 tokens）。
// 只用來估算「如果這些用量走 API 要付多少」，訂閱方案實際付的錢不是這個數字。
// cacheRead 沒寫的用 input × 0.1，寫入快取 5 分鐘 = input × 1.25，1 小時 = input × 2。
const TABLE = [
  // [比對規則, input, output, cacheRead]
  [/fable-5-2|mythos-5-2/, 8, 40, 0.2],
  [/fable-5-1|mythos-5-1|fable-5|mythos-5|fable|mythos/, 10, 50, 0.5],
  [/opus-5-5/, 4, 20, 0.2],
  [/opus-5/, 5, 25, 0.5],
  [/opus-4-[5-9]/, 5, 25, 0.5],
  [/opus-4|opus-3|opus/, 15, 75, 1.5],
  [/sonnet-5-5/, 2, 10, 0.1],
  [/sonnet-5/, 2, 10, 0.2],
  [/sonnet/, 3, 15, 0.3],
  [/haiku-5-5/, 0.1, 0.5, 0.01],
  [/haiku-4|haiku-3-5/, 1, 5, 0.1],
  [/haiku/, 0.25, 1.25, 0.03],
];

export function priceFor(model) {
  const m = String(model || '').toLowerCase();
  if (!m.includes('claude') && !/opus|sonnet|haiku|fable|mythos/.test(m)) return null;
  for (const [re, inp, out, cr] of TABLE) {
    if (re.test(m)) return { input: inp, output: out, cacheRead: cr ?? inp * 0.1 };
  }
  return null;
}

// u = { input, output, cacheRead, cacheWrite5m, cacheWrite1h }
export function costUSD(model, u) {
  const p = priceFor(model);
  if (!p) return 0;
  return (
    (u.input || 0) * p.input +
    (u.output || 0) * p.output +
    (u.cacheRead || 0) * p.cacheRead +
    (u.cacheWrite5m || 0) * p.input * 1.25 +
    (u.cacheWrite1h || 0) * p.input * 2
  ) / 1e6;
}

// 把 claude-opus-4-7[1m]、claude-sonnet-4-5-20250929 之類整理成好讀的名字
export function prettyModel(model) {
  let m = String(model || '').toLowerCase().replace(/\[.*?\]/g, '').replace(/-\d{8}$/, '');
  const mm = m.match(/(opus|sonnet|haiku|fable|mythos)-(\d+)(?:-(\d+))?/);
  if (mm) {
    const name = mm[1][0].toUpperCase() + mm[1].slice(1);
    return `${name} ${mm[2]}${mm[3] ? '.' + mm[3] : ''}`;
  }
  const old = m.match(/claude-(\d)(?:-(\d))?-(opus|sonnet|haiku)/);
  if (old) return `${old[3][0].toUpperCase() + old[3].slice(1)} ${old[1]}${old[2] ? '.' + old[2] : ''}`;
  return model;
}
