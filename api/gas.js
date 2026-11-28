/**
 * Vercel Serverless Function: /api/gas
 * Chuyển tiếp mọi yêu cầu của web app tới Google Apps Script Web App (Google Sheet).
 *
 * Cấu hình DUY NHẤT: Vercel → Project → Settings → Environment Variables
 *   GAS_URL = https://script.google.com/macros/s/XXXXXXXX/exec
 * Link này chỉ nằm trên máy chủ, không bao giờ gửi về trình duyệt.
 *   GAS_KEY = khoá bí mật (khớp Script Property API_KEY trong Apps Script) – chặn ai đó gọi thẳng Apps Script
 *   ALLOWED_ORIGINS = (tuỳ chọn) danh sách tên miền được gọi API, cách nhau dấu phẩy
 *
 * Lớp bảo vệ: chỉ nhận POST JSON ≤ 3 MB, chỉ các hành động của app, kiểm tra Origin,
 * giới hạn tần suất theo IP, tự gắn khoá GAS_KEY (bỏ mọi _key do trình duyệt gửi).
 */
const ALLOWED = /^https:\/\/script\.google(usercontent)?\.com\/(a\/macros\/[^/]+|macros)\/s\/[A-Za-z0-9_-]+\/exec$/;

// Chuẩn hoá các dạng link hay gặp khi copy: .../macros/u/0/s/..., thừa khoảng trắng, dấu "/" cuối, tham số ?...
function normalize(url) {
  let u = String(url || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '');
  u = u.replace(/\/macros\/u\/\d+\/s\//, '/macros/s/');
  return u;
}

const ACTIONS = new Set(['ping', 'register', 'login', 'logout', 'me', 'load', 'market', 'refreshMarket', 'save', 'remove', 'replace', 'batch', 'changePassword', 'deleteAllData', 'deleteAccount', 'forgotPassword', 'setNewPassword']);
const MAX_BODY = 3 * 1024 * 1024;
const DEFAULT_ORIGINS = ['https://fingolden.online', 'https://www.fingolden.online'];

function originAllowed(origin, host) {
  if (!origin) return true; // không phải trình duyệt (hoặc cùng nguồn kiểu cũ)
  let o; try { o = new URL(origin); } catch (e) { return false; }
  const list = String(process.env.ALLOWED_ORIGINS || '').split(',').map((x) => x.trim()).filter(Boolean).concat(DEFAULT_ORIGINS);
  if (list.includes(o.origin)) return true;
  if (host && o.host === host) return true; // cùng tên miền với chính trang (vd *.vercel.app của project)
  if (o.hostname === 'localhost' || o.hostname === '127.0.0.1') return process.env.VERCEL_ENV !== 'production';
  return false;
}

// Giới hạn tần suất (theo IP, trong bộ nhớ của từng máy chủ – lớp bảo vệ bổ sung)
const HITS = new Map();
function rateLimited(ip, action) {
  const now = Date.now(); const win = 10 * 60 * 1000;
  const auth = ['login', 'register', 'changePassword', 'deleteAccount', 'forgotPassword', 'setNewPassword'].includes(action);
  const key = ip + '|' + (auth ? 'auth' : 'all'); const max = auth ? 20 : 600;
  const arr = (HITS.get(key) || []).filter((t) => now - t < win);
  arr.push(now); HITS.set(key, arr);
  if (HITS.size > 5000) { for (const [k, v] of HITS) if (!v.length || now - v[v.length - 1] > win) HITS.delete(k); }
  return arr.length > max;
}
function clientIp(req) {
  const h = req.headers || {};
  return String(h['cf-connecting-ip'] || h['x-real-ip'] || String(h['x-forwarded-for'] || '').split(',')[0] || 'unknown').trim();
}

function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') return Promise.resolve(req.body);
    if (Buffer.isBuffer(req.body)) return Promise.resolve(req.body.toString('utf8'));
    return Promise.resolve(JSON.stringify(req.body));
  }
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > MAX_BODY) { reject(new Error('too large')); } });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

// Tóm tắt trang HTML lỗi của Google (tiêu đề + đoạn chữ đầu), bỏ mọi đường link
function htmlHint(html) {
  const title = (String(html).match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || '';
  const text = String(html).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
  return (title + ' | ' + text).slice(0, 300);
}

function send(res, obj, status) { res.status(status || 200).send(JSON.stringify(obj)); }
function withKey(obj) { const o = Object.assign({}, obj); delete o._key; if (process.env.GAS_KEY) o._key = process.env.GAS_KEY; return o; }

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const target = normalize(process.env.GAS_URL);

  if (req.method === 'GET') {
    const out = { ok: true, proxy: true, configured: ALLOWED.test(target) };
    // /api/gas?ping=1 : kiểm tra máy chủ gọi được Apps Script (không trả link)
    if (out.configured && /[?&]ping=1/.test(req.url || '')) {
      try {
        const r = await fetch(target, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(withKey({ action: 'ping' })), redirect: 'follow' });
        const t = await r.text();
        let j = null; try { j = JSON.parse(t); } catch (e) { /* không phải JSON */ }
        out.gas = j ? { ok: !!j.ok, version: j.version || '', sheet: j.sheet || '', error: j.ok ? undefined : j.error } : { ok: false, error: 'Apps Script trả về không phải JSON (status ' + r.status + ')', host: (r.url || '').split('/')[2] || '', hint: htmlHint(t) };
      } catch (e) { out.gas = { ok: false, error: 'Lỗi mạng: ' + (e && e.message) }; }
    }
    send(res, out); return;
  }
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); send(res, { ok: false, error: 'Method not allowed' }, 405); return; }
  const h = req.headers || {};
  if (!originAllowed(h.origin, h.host)) { send(res, { ok: false, code: 'FORBIDDEN', error: 'Nguồn gọi không được phép.' }, 403); return; }
  if (!target) {
    console.error('[gas] Thiếu biến môi trường GAS_URL');
    send(res, { ok: false, code: 'NO_GAS_URL', error: 'Máy chủ chưa được kết nối Google Sheet.' });
    return;
  }
  if (!ALLOWED.test(target)) {
    console.error('[gas] GAS_URL sai định dạng (cần https://script.google.com/macros/s/<id>/exec)');
    send(res, { ok: false, code: 'BAD_GAS_URL', error: 'Máy chủ cấu hình chưa đúng.' });
    return;
  }
  let payload; let action = '';
  try {
    const body = await readBody(req);
    if (body.length > MAX_BODY) throw new Error('too large');
    payload = JSON.parse(body);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('bad');
    action = String(payload.action || '');
  } catch (e) {
    const big = e && e.message === 'too large';
    send(res, { ok: false, code: big ? 'TOO_LARGE' : 'BAD_REQUEST', error: big ? 'Dữ liệu gửi lên quá lớn.' : 'Yêu cầu không hợp lệ.' }, big ? 413 : 400);
    return;
  }
  if (!ACTIONS.has(action)) { send(res, { ok: false, code: 'BAD_REQUEST', error: 'Hành động không hỗ trợ.' }, 400); return; }
  if (rateLimited(clientIp(req), action)) { res.setHeader('Retry-After', '600'); send(res, { ok: false, code: 'RATE_LIMIT', error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.' }, 429); return; }
  try {
    const r = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(withKey(payload)),
      redirect: 'follow',
    });
    const text = await r.text();
    if (!text.trim().startsWith('{')) {
      console.error('[gas] Apps Script trả về không phải JSON', { action, status: r.status, host: (r.url || '').split('/')[2], hint: htmlHint(text) });
      send(res, { ok: false, code: 'GAS_HTML', error: 'Máy chủ dữ liệu chưa sẵn sàng.' });
      return;
    }
    res.status(200).send(text);
  } catch (err) {
    console.error('[gas] Lỗi gọi Apps Script', err && err.message ? err.message : err);
    send(res, { ok: false, code: 'PROXY_ERROR', error: 'Không kết nối được máy chủ dữ liệu.' });
  }
}

module.exports = handler;
module.exports.normalize = normalize;
module.exports.ALLOWED = ALLOWED;
module.exports._reset = () => HITS.clear();
