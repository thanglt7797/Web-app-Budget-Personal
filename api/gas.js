/**
 * Vercel Serverless Function: /api/gas
 * Chuyển tiếp mọi yêu cầu của web app tới Google Apps Script Web App (Google Sheet).
 *
 * Cấu hình DUY NHẤT: Vercel → Project → Settings → Environment Variables
 *   GAS_URL = https://script.google.com/macros/s/XXXXXXXX/exec
 * Link này chỉ nằm trên máy chủ, không bao giờ gửi về trình duyệt.
 */
const ALLOWED = /^https:\/\/script\.google(usercontent)?\.com\/(a\/macros\/[^/]+|macros)\/s\/[A-Za-z0-9_-]+\/exec$/;

// Chuẩn hoá các dạng link hay gặp khi copy: .../macros/u/0/s/..., thừa khoảng trắng, dấu "/" cuối, tham số ?...
function normalize(url) {
  let u = String(url || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '');
  u = u.replace(/\/macros\/u\/\d+\/s\//, '/macros/s/');
  return u;
}

function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') return Promise.resolve(req.body);
    if (Buffer.isBuffer(req.body)) return Promise.resolve(req.body.toString('utf8'));
    return Promise.resolve(JSON.stringify(req.body));
  }
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; });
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

function send(res, obj) { res.status(200).send(JSON.stringify(obj)); }

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const target = normalize(process.env.GAS_URL);

  if (req.method === 'GET') {
    const out = { ok: true, proxy: true, configured: ALLOWED.test(target) };
    // /api/gas?ping=1 : kiểm tra máy chủ gọi được Apps Script (không trả link)
    if (out.configured && /[?&]ping=1/.test(req.url || '')) {
      try {
        const r = await fetch(target, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: '{"action":"ping"}', redirect: 'follow' });
        const t = await r.text();
        let j = null; try { j = JSON.parse(t); } catch (e) { /* không phải JSON */ }
        out.gas = j ? { ok: !!j.ok, version: j.version || '', sheet: j.sheet || '', error: j.ok ? undefined : j.error } : { ok: false, error: 'Apps Script trả về không phải JSON (status ' + r.status + ')', host: (r.url || '').split('/')[2] || '', hint: htmlHint(t) };
      } catch (e) { out.gas = { ok: false, error: 'Lỗi mạng: ' + (e && e.message) }; }
    }
    send(res, out); return;
  }
  if (req.method !== 'POST') { res.status(405).send(JSON.stringify({ ok: false, error: 'Method not allowed' })); return; }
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
  try {
    const body = await readBody(req);
    let action = '';
    try { action = JSON.parse(body).action || ''; } catch (e) { /* bỏ qua */ }
    const r = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body,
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
