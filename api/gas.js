/**
 * Vercel Serverless Function: /api/gas
 * Chuyển tiếp mọi yêu cầu của web app tới Google Apps Script Web App (Google Sheet).
 *
 * Cấu hình: Vercel → Project → Settings → Environment Variables
 *   GAS_URL = https://script.google.com/macros/s/XXXXXXXX/exec
 * (Có thể để trống và dán link trong màn hình "Cấu hình kết nối" của app – app sẽ gửi kèm header x-gas-url.)
 */
const ALLOWED = /^https:\/\/script\.google(usercontent)?\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec(\?.*)?$/;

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

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const headerUrl = String(req.headers['x-gas-url'] || '').trim();
  const envUrl = String(process.env.GAS_URL || '').trim();
  const target = headerUrl && ALLOWED.test(headerUrl) ? headerUrl : envUrl;

  if (req.method === 'GET') {
    res.status(200).send(JSON.stringify({ ok: true, proxy: true, configured: Boolean(envUrl), usingHeader: Boolean(headerUrl && ALLOWED.test(headerUrl)) }));
    return;
  }
  if (req.method !== 'POST') { res.status(405).send(JSON.stringify({ ok: false, error: 'Method not allowed' })); return; }
  if (!target) {
    res.status(200).send(JSON.stringify({ ok: false, code: 'NO_GAS_URL', error: 'Chưa cấu hình đường dẫn Google Apps Script (biến môi trường GAS_URL trên Vercel hoặc trong màn hình Cấu hình kết nối).' }));
    return;
  }
  if (!ALLOWED.test(target)) {
    res.status(200).send(JSON.stringify({ ok: false, code: 'BAD_GAS_URL', error: 'GAS_URL không đúng định dạng https://script.google.com/macros/s/.../exec' }));
    return;
  }
  try {
    const body = await readBody(req);
    const r = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body,
      redirect: 'follow',
    });
    const text = await r.text();
    if (!text.trim().startsWith('{')) {
      res.status(200).send(JSON.stringify({ ok: false, code: 'GAS_HTML', error: 'Apps Script không trả về JSON. Kiểm tra lại: đã triển khai Web App với quyền "Bất kỳ ai" và dùng đúng link /exec.' }));
      return;
    }
    res.status(200).send(text);
  } catch (err) {
    res.status(200).send(JSON.stringify({ ok: false, code: 'PROXY_ERROR', error: 'Không kết nối được Google Apps Script: ' + (err && err.message ? err.message : err) }));
  }
};
