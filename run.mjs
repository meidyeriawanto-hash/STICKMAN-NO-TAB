// Menjalankan "1 hari kerja" Kantor Konten Otomatis di browser tanpa layar (headless) di GitHub Actions.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const { YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN, PRIVACY = 'private' } = process.env;
for (const [k, v] of Object.entries({ YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN })) {
  if (!v) { console.error(`Secret ${k} kosong. Isi di Settings > Secrets and variables > Actions.`); process.exit(1); }
}
fs.mkdirSync('hasil', { recursive: true });
const logs = [];
const note = (...a) => { const s = a.join(' '); logs.push(s); console.log(s); };

// 1) Perbarui izin YouTube dari refresh token
const tr = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: YT_CLIENT_ID, client_secret: YT_CLIENT_SECRET, refresh_token: YT_REFRESH_TOKEN, grant_type: 'refresh_token' })
});
const tj = await tr.json();
if (!tj.access_token) { note('Gagal memperbarui izin YouTube:', tj.error || '', tj.error_description || ''); fs.writeFileSync('hasil/log.txt', logs.join('\n')); process.exit(1); }
note('Izin YouTube diperbarui.');

// 2) Server statis kecil supaya aplikasi dibuka lewat http://localhost (bukan file://)
const root = process.cwd();
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.css': 'text/css' };
const srv = http.createServer((q, s) => {
  const rel = decodeURIComponent(q.url.split('?')[0]);
  const p = path.join(root, rel === '/' ? '/app.html' : rel);
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(s);
}).listen(8000);

// 3) Buka aplikasi dan jalankan satu hari kerja
const br = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await (await br.newContext({ viewport: { width: 1280, height: 1000 } })).newPage();
page.on('pageerror', e => note('PAGEERROR', e.message));
await page.goto('http://localhost:8000/app.html');
await page.waitForFunction(() => typeof oRunDay === 'function' && !!document.getElementById('oRun'));
await page.waitForTimeout(3000);
await page.evaluate(([tok, ttl, priv]) => {
  document.getElementById('oUp').checked = true;
  document.getElementById('oPriv').value = priv;
  oTok = { v: tok, exp: Date.now() + ttl * 1000 };
  audioInit();
}, [tj.access_token, (tj.expires_in || 3600) - 120, PRIVACY]);
note('Mulai bekerja, privasi:', PRIVACY);
await page.evaluate(() => oRunDay());

// 4) Periksa hasil
const desks = await page.evaluate(() => [...document.querySelectorAll('.desk')].map(d => ({ id: d.id, cls: d.className, em: d.querySelector('em').textContent })));
const oLog = await page.evaluate(() => [...document.querySelectorAll('#oLog div')].map(d => d.textContent).reverse().join('\n'));
note('\n' + oLog);
fs.writeFileSync('hasil/log.txt', logs.join('\n'));
await br.close(); srv.close();
const upl = desks.find(d => d.id === 'd_upl');
const gagal = desks.some(d => d.cls.includes('er')) || !upl || !upl.cls.includes('ok');
if (gagal) { console.error('Ada tahap yang gagal. Lihat log di atas.'); process.exit(1); }
console.log('Selesai. Video sudah diunggah.');
