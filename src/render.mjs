import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const R = (name) => fs.readFileSync(fileURLToPath(new URL(`../report/${name}`, import.meta.url)), 'utf8');

// 把資料、GSAP、故事動畫、完整數據頁組成一個獨立的 HTML 檔（不需要網路）
const MIME = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg' };

export function renderReport(data, { music } = {}) {
  // 避免資料裡的 </script> 截斷頁面
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  const parts = {
    '/*__DETAIL_CSS__*/': R('detail.css'),
    '/*__STORY_CSS__*/': R('story.css'),
    '/*__GSAP__*/': R('vendor/gsap.min.js'),
    '/*__STORY__*/': R('story.js'),
    '/*__DETAIL__*/': R('detail.js'),
    '/*__DATA__*/null': json,
    '/*__MUSIC__*/null': music ? JSON.stringify(`data:${MIME[music.split('.').pop().toLowerCase()] || 'audio/mpeg'};base64,${fs.readFileSync(music).toString('base64')}`) : 'null',
  };
  let html = R('template.html');
  for (const [k, v] of Object.entries(parts)) html = html.replace(k, () => v);
  return html;
}
