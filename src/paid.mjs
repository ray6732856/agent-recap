// 實際付的訂閱費。本機紀錄裡沒有付款資料，所以由使用者自己填：
//   --plan max20:12      Claude Max 20x 付了 12 個月（用官方月費牌價換算）
//   --paid 2400          直接填總金額（美元）
//   --paid NT$75000      新台幣也可以，用 1 美元 = 32 元換算
// 兩種可以混用，也可以給很多次，全部加總。

export const USD_TWD = 32;

// 官方月費牌價（美元，月繳）。價格可能會變，填 --paid 最準。
export const PLANS = {
  pro: { usd: 20, provider: 'claude', name: 'Claude Pro' },
  max5: { usd: 100, provider: 'claude', name: 'Claude Max 5x' },
  max20: { usd: 200, provider: 'claude', name: 'Claude Max 20x' },
  plus: { usd: 20, provider: 'openai', name: 'ChatGPT Plus' },
  'chatgpt-pro': { usd: 200, provider: 'openai', name: 'ChatGPT Pro' },
};

export function parsePlan(s) {
  const m = String(s).trim().toLowerCase().match(/^([a-z0-9-]+):(\d+(?:\.\d+)?)$/);
  if (!m) throw new Error(`--plan 的格式是「方案:月數」，例如 max20:12，收到：${s}`);
  const p = PLANS[m[1]];
  if (!p) throw new Error(`不認得的方案：${m[1]}（可以用 ${Object.keys(PLANS).join('、')}，其他方案請用 --paid 填金額）`);
  const months = Number(m[2]);
  return { name: p.name, provider: p.provider, months, usd: p.usd * months };
}

export function parsePaid(s) {
  const raw = String(s).trim();
  const twd = /^(nt\$|ntd|twd)/i.test(raw) || /(元|ntd|twd)$/i.test(raw);
  const n = Number(raw.replace(/^(us\$|nt\$|ntd|twd|usd|\$)/i, '').replace(/(元|ntd|twd|usd)$/i, '').replace(/,/g, ''));
  if (!(n > 0)) throw new Error(`--paid 要填金額，例如 2400 或 NT$75000，收到：${s}`);
  return { name: '訂閱費', provider: 'other', usd: twd ? n / USD_TWD : n };
}

export function buildPaid(plans = [], paids = []) {
  const items = [...plans.map(parsePlan), ...paids.map(parsePaid)];
  if (!items.length) return null;
  const usd = items.reduce((a, x) => a + x.usd, 0);
  const claudeUSD = items.filter((x) => x.provider === 'claude').reduce((a, x) => a + x.usd, 0);
  const otherUSD = items.filter((x) => x.provider === 'other').reduce((a, x) => a + x.usd, 0);
  // 跟 Claude 的 API 價比的時候，只拿 Claude 的訂閱費比；分不出來的（--paid）就整筆算進去
  const compareUSD = claudeUSD + otherUSD || usd;
  return { usd: Math.round(usd), compareUSD: Math.round(compareUSD), items: items.map((x) => ({ ...x, usd: Math.round(x.usd) })) };
}
