// Menjalankan "1 hari kerja" Kantor Konten Otomatis di browser tanpa layar (headless) di GitHub Actions.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const { PRIVACY = 'private' } = process.env;
// Bersihkan kesalahan salin yang umum: spasi, baris baru, tanda kutip, dan koma di ujung nilai secret
const bersih = v => (v || '').trim().replace(/^["'\s]+|["',\s]+$/g, '');
const YT_CLIENT_ID = bersih(process.env.YT_CLIENT_ID), YT_CLIENT_SECRET = bersih(process.env.YT_CLIENT_SECRET), YT_REFRESH_TOKEN = bersih(process.env.YT_REFRESH_TOKEN);
for (const [k, v] of Object.entries({ YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN })) {
  if (!v) { console.error(`PERBAIKAN: secret ${k} kosong atau namanya salah. Buat di Settings > Secrets and variables > Actions, nama harus persis ${k}.`); process.exit(1); }
}
fs.mkdirSync('hasil', { recursive: true });
const logs = [], jejak = [], T0 = Date.now();
let meta = null;
const note = (...a) => { const s = a.join(' '); logs.push(s); jejak.push({ t: Date.now(), d: 'sys', s: s.slice(0, 300) }); console.log(s); };
// Catatan aktivitas untuk halaman pantauan kantor (data/aktivitas.json). Tidak berisi secret.
function simpanRun(status, extra = {}) {
  fs.mkdirSync('data', { recursive: true });
  const f = 'data/aktivitas.json'; let db = { runs: [] };
  try { db = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { }
  const rec = { id: process.env.GITHUB_RUN_NUMBER || String(T0), mulai: T0, selesai: Date.now(), status, privasi: PRIVACY, pemicu: process.env.GITHUB_EVENT_NAME || 'lokal', karyawan: meta, kejadian: jejak, ...extra };
  db.runs = [rec, ...(db.runs || []).filter(r => r.id !== rec.id)].slice(0, 60);
  db.diperbarui = Date.now();
  fs.writeFileSync(f, JSON.stringify(db));
}
// Peringatan bentuk nilai (nilai asli tidak pernah dicetak)
const cek = (n, v, re, tip) => { if (!re.test(v)) note(`PERINGATAN: ${n} tidak berbentuk seperti yang diharapkan: ${tip}. Panjangnya ${v.length} karakter.`); };
cek('YT_CLIENT_ID', YT_CLIENT_ID, /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/, 'harus berakhiran .apps.googleusercontent.com');
cek('YT_CLIENT_SECRET', YT_CLIENT_SECRET, /^GOCSPX-[A-Za-z0-9_-]+$/, 'harus diawali GOCSPX-');
cek('YT_REFRESH_TOKEN', YT_REFRESH_TOKEN, /^1\/\/[A-Za-z0-9._-]+$/, 'harus diawali 1// tanpa spasi atau tanda kutip');

// 1) Perbarui izin YouTube dari refresh token
const tr = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: YT_CLIENT_ID, client_secret: YT_CLIENT_SECRET, refresh_token: YT_REFRESH_TOKEN, grant_type: 'refresh_token' })
});
const tj = await tr.json();
if (!tj.access_token) {
  note('Gagal memperbarui izin YouTube:', tj.error || '', tj.error_description || '');
  const saran = {
    invalid_client: 'PERBAIKAN: Client ID dan Client secret tidak cocok. Pakai Client ID dari client yang SAMA dengan secret yang AKTIF (bukan yang sudah di-Disable), lalu isi ulang YT_CLIENT_ID dan YT_CLIENT_SECRET.',
    unauthorized_client: 'PERBAIKAN: refresh token dibuat dengan client lain. Ambil token baru di OAuth Playground dengan Use your own OAuth credentials dicentang (isi Client ID dan secret yang sama dengan di GitHub).',
    invalid_grant: 'PERBAIKAN: refresh token kedaluwarsa, dicabut, atau salah salin. Ambil token baru di OAuth Playground (Authorize APIs, lalu Exchange authorization code for tokens), lalu ganti secret YT_REFRESH_TOKEN. Status Testing membuat token mati tiap 7 hari. Pastikan emailmu ada di Audience > Test users.'
  }[tj.error];
  if (saran) note(saran);
  simpanRun('gagal', { galat: 'Izin YouTube gagal diperbarui' + (tj.error ? ' (' + tj.error + ')' : '') });
  fs.writeFileSync('hasil/log.txt', logs.join('\n')); process.exit(1);
}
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
const { FIGUR_A, FIGUR_B } = process.env;
if (FIGUR_A || FIGUR_B) await page.addInitScript(([a, b]) => { localStorage.setItem('stk_fig', JSON.stringify([{ st: 0, sp: 1, v: a || 'pria2' }, { st: 0, sp: 1, v: b || 'wanita1' }])); }, [FIGUR_A, FIGUR_B]);
await page.goto('http://localhost:8000/app.html');
await page.waitForFunction(() => typeof oRunDay === 'function' && !!document.getElementById('oRun'));
await page.waitForTimeout(3000);
meta = await page.evaluate(() => [...document.querySelectorAll('.desk')].map(d => ({ id: d.id.slice(2), ikon: d.querySelector('i').textContent, nama: d.querySelector('b').textContent, peran: d.querySelector('u').textContent })));
await page.evaluate(() => {   // rekam siapa mengerjakan apa dan kapan
  window.__ev = []; const push = (d, s, c) => window.__ev.push({ t: Date.now(), d, s, c });
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => push('log', n.textContent.replace(/^\S+\s+/, ''))))).observe(document.getElementById('oLog'), { childList: true });
  document.querySelectorAll('.desk').forEach(d => new MutationObserver(() => push(d.id.slice(2), d.querySelector('em').textContent, d.className.replace('desk', '').trim())).observe(d, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] }));
});

// Topik berbeda untuk tiap video: baca topik.txt, lalu pilih urutan topik sesuai nomor run GitHub
const berkasTopik = process.env.TOPIK_FILE || 'topik.txt', hanyaFile = process.env.TOPIK_ONLY === '1';
const topik = fs.existsSync(berkasTopik) ? fs.readFileSync(berkasTopik, 'utf8').split('\n').map(x => x.trim()).filter(x => x && !x.startsWith('#')) : [];
const urut = process.env.TOPIK_URUT === '1', mulai = process.env.TOPIK_MULAI || '';
let nomor = Number(process.env.GITHUB_RUN_NUMBER) || Math.floor(Date.now() / 36e5);
if (urut && /^\d{4}-\d{2}-\d{2}$/.test(mulai)) {   // serial berurutan: episode ke-N = hari ke-N sejak tanggal mulai (WIB)
  const w = new Date(Date.now() + 7 * 36e5);
  nomor = Math.round((Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate()) - Date.parse(mulai + 'T00:00:00Z')) / 864e5) + 1;
}
const info = await page.evaluate(([lines, n, only, seri]) => {
  localStorage.setItem('sx_topics', JSON.stringify(lines));
  const T = gTopics().length;
  let a = 20260101; const r = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const p = [...Array(T).keys()]; for (let i = T - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  const base = T - lines.length, all = seri ? [...Array(T).keys()] : p, pool = only && lines.length ? all.filter(i => i >= base) : all;
  const k = (((n - 1) % pool.length) + pool.length) % pool.length;
  localStorage.setItem('sx_bag', JSON.stringify(pool.slice(0, k + 1)));
  return { total: pool.length, nomor: pool[k] };
}, [topik, nomor, hanyaFile, urut]);
note(`Topik tersedia: ${info.total}, urutan ke-${nomor}, memakai topik nomor ${info.nomor}`);
// Anti-kembar: baca riwayat dari data/aktivitas.json dan jangan mengulang kalimat pembuka yang sudah tayang
const norm = x => String(x || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
let riwayat = [];
try { riwayat = (JSON.parse(fs.readFileSync('data/aktivitas.json', 'utf8')).runs || []).filter(r => r.status === 'sukses').map(r => r.baris1 || r.judul || '').filter(Boolean); } catch (e) { }
const dipakai = new Set(riwayat.map(norm));
note(`Riwayat tayang dibaca: ${dipakai.size} judul berbeda, akan dihindari.`);
// Naskah tulisan tangan (opsional): satu naskah utuh per hari kerja, bergilir menurut nomor urutan
const berkasNaskah = process.env.NASKAH_FILE || '';
if (berkasNaskah && fs.existsSync(berkasNaskah)) {
  const blok = fs.readFileSync(berkasNaskah, 'utf8').split(/^---\s*$/m).map(b => b.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).join('\n')).filter(b => b.split('\n').length >= 8);
  if (blok.length) {
    let idx = (((nomor - 1) % blok.length) + blok.length) % blok.length;
    for (let k = 0; k < blok.length; k++) { const j = (idx + k) % blok.length; if (!dipakai.has(norm(blok[j].split('\n')[0]))) { if (j !== idx) note(`Naskah nomor ${idx + 1} sudah tayang, memakai nomor ${j + 1}.`); idx = j; break; } }
    await page.evaluate(t => { window.gGen = () => [t]; }, blok[idx]);
    note(`Naskah tulisan tangan nomor ${idx + 1} dari ${blok.length}`);
  } else note('PERINGATAN: NASKAH_FILE ada tetapi tidak berisi naskah yang valid (minimal delapan baris per naskah). Memakai pembuat naskah otomatis.');
} else if (berkasNaskah) note('PERINGATAN: berkas ' + berkasNaskah + ' tidak ditemukan. Memakai pembuat naskah otomatis.');
await page.evaluate(([pakai]) => {   // naskah otomatis yang kembar dibuat ulang (maksimal enam puluh kali)
  const g0 = window.gGen, nm = x => String(x).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
  window.gGen = n => { for (let i = 0; i < 60; i++) { const r = g0(n); if (!pakai.includes(nm(String(r[0]).split('\n')[0]))) return r; } return g0(n); };
}, [[...dipakai]]);
await page.evaluate(([tok, ttl, priv]) => {
  document.getElementById('oUp').checked = true;
  document.getElementById('oPriv').value = priv;
  oTok = { v: tok, exp: Date.now() + ttl * 1000 };
  audioInit();
}, [tj.access_token, (tj.expires_in || 3600) - 120, PRIVACY]);

// Suara cloud (opsional): ElevenLabs atau OpenAI, dengan suara tetap per figur
const { AI_PROVIDER, AI_KEY, VOICE_A, VOICE_B } = process.env;
if (AI_PROVIDER && AI_KEY) {
  await page.evaluate(async ([prov, key, a, b]) => {
    document.getElementById('aiProv').value = prov; aiProvUI();
    document.getElementById('aiKey').value = key;
    if (prov === 'eleven') await aiLoadVoices();
    const setv = (sel, v) => { if (!sel || !v) return; if (![...sel.options].some(o => o.value === v)) { const o = document.createElement('option'); o.value = v; o.textContent = v; sel.appendChild(o); } sel.value = v; };
    setv(document.getElementById('aiVoice'), a);
    setv(document.getElementById('aiVoiceB'), b);
  }, [AI_PROVIDER, AI_KEY, VOICE_A, VOICE_B]);
  note('Suara cloud dipakai:', AI_PROVIDER);
}
note('Mulai bekerja, privasi:', PRIVACY);
let galatRun = null;
try { await page.evaluate(() => oRunDay()); } catch (e) { galatRun = e.message.split('\n')[0]; note('Kesalahan saat bekerja:', galatRun); }
const judul = await page.evaluate(() => document.getElementById('cHook').value).catch(() => '');
const baris1 = await page.evaluate(() => (document.getElementById('script').value || '').split('\n')[0]).catch(() => '');
note('Judul video:', judul);
jejak.push(...(await page.evaluate(() => window.__ev || []).catch(() => [])));

// 4) Periksa hasil
const desks = await page.evaluate(() => [...document.querySelectorAll('.desk')].map(d => ({ id: d.id, cls: d.className, em: d.querySelector('em').textContent })));
const oLog = await page.evaluate(() => [...document.querySelectorAll('#oLog div')].map(d => d.textContent).reverse().join('\n'));
logs.push('\n' + oLog); console.log('\n' + oLog);
fs.writeFileSync('hasil/log.txt', logs.join('\n'));
await br.close(); srv.close();
const upl = desks.find(d => d.id === 'd_upl');
const gagal = desks.some(d => d.cls.includes('er')) || !upl || !upl.cls.includes('ok');
const link = (jejak.map(e => (e.s || '').match(/https:\/\/youtu\.be\/[\w-]+/)).find(Boolean) || [null])[0];
jejak.sort((a, b) => a.t - b.t);
simpanRun(gagal ? 'gagal' : 'sukses', { judul, baris1, link, galat: galatRun || (gagal ? (desks.find(d => d.cls.includes('er')) || {}).id : null) || null });
if (gagal) { console.error('Ada tahap yang gagal. Lihat log di atas.'); process.exit(1); }
console.log('Selesai. Video sudah diunggah.');
