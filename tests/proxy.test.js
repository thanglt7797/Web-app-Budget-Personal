/* Kiểm thử hàm proxy api/gas.js với fetch giả lập */
const assert = require('assert');
const handler = require('../api/gas.js');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('ok  ', m); };
function mockRes() { const r = { headers: {}, code: 0, body: '' }; r.setHeader = (k, v) => { r.headers[k] = v; }; r.status = (c) => { r.code = c; return r; }; r.send = (b) => { r.body = b; return r; }; return r; }
const call = async (method, body, url) => { const res = mockRes(); await handler({ method, body, url: url || '/api/gas', headers: { 'x-gas-url': 'https://script.google.com/macros/s/EVIL/exec' } }, res); return { res, j: JSON.parse(res.body) }; };
(async () => {
  const realErr = console.error; console.error = () => {};
  const N = handler.normalize; const A = handler.ALLOWED;
  ok(A.test(N('https://script.google.com/macros/s/AKfy_-1/exec')), 'link chuẩn hợp lệ');
  ok(A.test(N(' https://script.google.com/macros/u/1/s/AKfy/exec?x=1 ')), 'link có /u/1/ và ?query được chuẩn hoá');
  ok(A.test(N('https://script.google.com/a/macros/cty.vn/s/AKfy/exec')), 'link Google Workspace hợp lệ');
  ok(!A.test(N('https://script.google.com/macros/s/AKfy/dev')), 'link /dev bị từ chối');
  ok(!A.test(N('https://docs.google.com/spreadsheets/d/abc/edit')), 'link Google Sheet bị từ chối');
  ok(!A.test(N('https://evil.com/macros/s/x/exec')), 'tên miền lạ bị từ chối');

  delete process.env.GAS_URL;
  let r = await call('POST', '{"action":"ping"}');
  ok(r.j.code === 'NO_GAS_URL' && !r.res.body.includes('EVIL'), 'chưa có GAS_URL → NO_GAS_URL, bỏ qua header x-gas-url');
  process.env.GAS_URL = 'https://docs.google.com/spreadsheets/d/abc/edit';
  r = await call('POST', '{"action":"ping"}'); ok(r.j.code === 'BAD_GAS_URL', 'GAS_URL sai → BAD_GAS_URL');

  process.env.GAS_URL = 'https://script.google.com/macros/u/0/s/REAL123/exec';
  let seen = null;
  global.fetch = async (url, opt) => { seen = { url, opt }; return { status: 200, url, text: async () => '{"ok":true,"version":"1.1.0"}' }; };
  r = await call('POST', '{"action":"ping"}');
  ok(r.j.ok && seen.url === 'https://script.google.com/macros/s/REAL123/exec', 'chuyển tiếp tới GAS_URL đã chuẩn hoá, không dùng header');
  ok(seen.opt.body === '{"action":"ping"}', 'giữ nguyên nội dung yêu cầu');
  r = await call('POST', { action: 'login', email: 'a@b.c' });
  ok(JSON.parse(seen.opt.body).action === 'login', 'body dạng object được chuyển thành JSON');

  global.fetch = async (url) => ({ status: 200, url, text: async () => '<!DOCTYPE html><html>Sign in</html>' });
  r = await call('POST', '{"action":"ping"}'); ok(r.j.code === 'GAS_HTML' && !r.res.body.includes('REAL123'), 'Apps Script trả HTML → GAS_HTML, không lộ link');
  global.fetch = async () => { throw new Error('ECONNRESET'); };
  r = await call('POST', '{"action":"ping"}'); ok(r.j.code === 'PROXY_ERROR' && !r.res.body.includes('REAL123'), 'lỗi mạng → PROXY_ERROR, không lộ link');
  r = await call('GET'); ok(r.j.configured === true && !r.res.body.includes('REAL123'), 'GET chỉ báo đã cấu hình, không trả link');
  global.fetch = async (url) => ({ status: 200, url, text: async () => '{"ok":true,"version":"1.1.0","sheet":"DB"}' });
  r = await call('GET', undefined, '/api/gas?ping=1'); ok(r.j.gas.ok && r.j.gas.sheet === 'DB' && !r.res.body.includes('REAL123'), 'GET ?ping=1 gọi thử Apps Script, không lộ link');
  r = await call('PUT', ''); ok(r.res.code === 405, 'phương thức khác → 405');
  console.error = realErr;
  console.log(`Tất cả ${n} kiểm thử proxy đạt`);
})().catch((e) => { console.error(e); process.exit(1); });
