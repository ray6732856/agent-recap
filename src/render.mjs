import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const TEMPLATE = fileURLToPath(new URL('../report/template.html', import.meta.url));

export function renderReport(data) {
  const html = fs.readFileSync(TEMPLATE, 'utf8');
  // 避免資料裡的 </script> 截斷頁面
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return html.replace('/*__DATA__*/null', json);
}
