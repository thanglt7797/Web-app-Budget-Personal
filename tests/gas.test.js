/* Kiểm thử backend Code.gs với Google Sheet giả lập (chạy: node tests/gas.test.js) */
const fs = require('fs'); const vm = require('vm'); const crypto = require('crypto'); const path = require('path');
function makeSheet(name) {
  const sh = { name, data: [], maxRows: 1000, maxCols: 26, formats: {} };
  const ensure = (r, c) => { while (sh.data.length < r) sh.data.push([]); sh.data.forEach((row) => { while (row.length < c) row.push(''); }); };
  sh.getName = () => name;
  sh.getLastRow = () => { for (let i = sh.data.length - 1; i >= 0; i--) if (sh.data[i].some((v) => v !== '' && v !== null)) return i + 1; return 0; };
  sh.getLastColumn = () => sh.data.reduce((m, r) => { let c = 0; r.forEach((v, i) => { if (v !== '') c = i + 1; }); return Math.max(m, c); }, 0);
  sh.getMaxRows = () => sh.maxRows; sh.getMaxColumns = () => sh.maxCols;
  sh.insertRowsAfter = (_, n) => { sh.maxRows += n; };
  sh.insertColumnsAfter = (_, n) => { sh.maxCols += n; };
  sh.setFrozenRows = () => {};
  sh.getRange = (r, c, nr = 1, nc = 1) => {
    if (r + nr - 1 > sh.maxRows) throw new Error('Range ngoài kích thước sheet');
    const rg = {
      getValues: () => { ensure(r + nr - 1, c + nc - 1); const out = []; for (let i = 0; i < nr; i++) out.push(sh.data[r - 1 + i].slice(c - 1, c - 1 + nc).map((v) => (v === undefined ? '' : v))); return out; },
      setValues: (v) => { if (v.length !== nr || v[0].length !== nc) throw new Error('Sai kích thước setValues ' + v.length + 'x' + v[0].length + ' vs ' + nr + 'x' + nc); ensure(r + nr - 1, c + nc - 1); v.forEach((row, i) => row.forEach((x, j) => { sh.data[r - 1 + i][c - 1 + j] = x; })); return rg; },
      setValue: (x) => { ensure(r, c); sh.data[r - 1][c - 1] = x; return rg; },
      clearContent: () => { ensure(r + nr - 1, c + nc - 1); for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) sh.data[r - 1 + i][c - 1 + j] = ''; return rg; },
      setNumberFormat: () => rg, setFontWeight: () => rg, setBackground: () => rg,
    };
    return rg;
  };
  sh.getDataRange = () => sh.getRange(1, 1, Math.max(1, sh.getLastRow()), Math.max(1, sh.getLastColumn()));
  return sh;
}
const sheets = {};
const ss = { getName: () => 'Test DB', getUrl: () => 'x', getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => (sheets[n] = makeSheet(n)) };
const cache = {}; const triggers = []; const fetched = [];
const TYGIA = `<html><head><title>Tỷ giá USD chợ đen hôm nay 27-11-2026</title></head><body><nav>giá usd chợ đen</nav>
<table><tr><td>Vietcombank</td><td>25,600</td><td>26,010</td></tr></table>
<h2><a href="/">Gi&aacute; đô la chợ đen</a></h2><table><tr><th></th><th>Mua vào</th><th>Bán ra</th></tr>
<tr><td><a href="/">USD ch&#7907; đen</a></td><td>26,460<span class="up">60</span></td><td>26,560<span class="up">70</span></td></tr></table>
<table><tr><td>Vàng SJC</td><td>150,000<span class="down">-1,000</span></td><td>153,000<span>1,000</span></td></tr><tr><td>Vàng nhẫn</td><td>148,000</td><td>151,030</td></tr></table></body></html>`;
function FIXTURES(url, o) {
  if (url.includes('tygiausd.org')) return [200, TYGIA];
  if (url.includes('kbsec') && url.includes('/FPT/')) return [200, JSON.stringify({ symbol: 'FPT', data_day: [{ t: '2026-11-26 00:00', c: '103500' }, { t: '2026-11-27 00:00', c: '104500' }] })];
  if (url.includes('kbsec')) return [500, 'err'];
  if (url.includes('vietcap') && o.payload.includes('VNM')) return [200, JSON.stringify([{ symbol: 'VNM', c: [60.8, 61.2], t: [1764115200, 1764201600] }])];
  if (url.includes('vietcap')) return [403, 'no'];
  if (url.includes('vndirect')) return [200, JSON.stringify({ data: [] })];
  return [404, 'nf'];
}
const ctx = {
  SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss },
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
  CacheService: { getScriptCache: () => ({ get: (k) => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: (k) => { delete cache[k]; } }) },
  LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ s, setMimeType() { return this; } }) },
  Utilities: {
    getUuid: () => crypto.randomUUID(),
    DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
    computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(s, 'utf8').digest()),
    base64Encode: (b) => Buffer.from(b.map((x) => (x + 256) % 256)).toString('base64'),
    formatDate: (d) => d.toISOString().slice(0, 10),
  },
  Session: { getScriptTimeZone: () => 'Asia/Ho_Chi_Minh' },
  ScriptApp: { getProjectTriggers: () => [], deleteTrigger: () => {}, newTrigger: () => { const b = { timeBased: () => b, everyDays: () => b, atHour: () => b, inTimezone: () => b, create: () => (triggers.push(1), b) }; return b; } },
  UrlFetchApp: { fetch: (url, o) => { fetched.push(url); const r = FIXTURES(url, o); return { getResponseCode: () => r[0], getContentText: () => r[1] }; } },
  Logger: { log: () => {} },
  console,
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8'), ctx);
const call = (p) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(p) } }).s);
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };

ctx.setup();
ok(call({ action: 'ping' }).ok, 'ping');
const r1 = call({ action: 'register', email: 'A@x.com', password: 'secret1', name: 'A' });
ok(r1.ok && r1.token, 'đăng ký A');
ok(!call({ action: 'register', email: 'a@x.com', password: 'secret1' }).ok, 'không đăng ký trùng email');
ok(!call({ action: 'login', email: 'a@x.com', password: 'sai' }).ok, 'sai mật khẩu bị từ chối');
const r2 = call({ action: 'login', email: 'a@x.com', password: 'secret1' });
ok(r2.ok, 'đăng nhập A');
const rb = call({ action: 'register', email: 'b@x.com', password: 'secret2' });
const tA = r2.token, tB = rb.token;
ok(!call({ action: 'load' }).ok, 'load không token bị từ chối');
const demo = require('../assets/demo-data.json');
const ops = Object.keys(demo).map((t) => ({ op: 'replace', table: t, rows: demo[t] }));
const rr = call({ action: 'batch', token: tA, ops });
ok(rr.ok, 'nạp dữ liệu mẫu cho A ' + (rr.error || ''));
const la = call({ action: 'load', token: tA });
ok(la.tables.Transactions.length === demo.Transactions.length, 'A đọc lại đủ giao dịch: ' + la.tables.Transactions.length);
ok(call({ action: 'load', token: tB }).tables.Transactions.length === 0, 'B không thấy dữ liệu của A');
call({ action: 'save', token: tB, table: 'Transactions', rows: [{ id: 't1', date: '2026-01-02', account: 'X', direction: 'Cash Out', amount: 5000 }] });
call({ action: 'save', token: tA, table: 'Transactions', rows: [{ id: 't00001', date: '2026-08-24', account: 'Tài khoản A (chi tiêu)', direction: 'Cash Out', amount: 999, item: 'Ăn ngoài', group: 'Ăn uống' }, { id: 'newA', date: '2026-12-01', amount: 1, direction: 'Cash In' }, { id: 'newA', date: '2026-12-02', amount: 2, direction: 'Cash In' }] });
const la2 = call({ action: 'load', token: tA }).tables.Transactions;
ok(la2.find((t) => t.id === 't00001').amount === 999, 'cập nhật giao dịch có sẵn');
ok(la2.filter((t) => t.id === 'newA').length === 1 && la2.find((t) => t.id === 'newA').amount === 2, 'id trùng trong 1 lần lưu chỉ tạo 1 dòng');
ok(typeof la2[0].date === 'string' && la2[0].date.length === 10, 'ngày trả về dạng chuỗi');
call({ action: 'remove', token: tA, table: 'Transactions', ids: ['t00002', 't00003'] });
ok(call({ action: 'load', token: tA }).tables.Transactions.length === demo.Transactions.length - 1, 'xóa 2 giao dịch');
ok(call({ action: 'load', token: tB }).tables.Transactions.length === 1, 'dữ liệu B còn nguyên');
const big = Array.from({ length: 40 }, (_, i) => ({ id: 't' + String(i + 10).padStart(5, '0'), date: '2026-09-01', amount: i, direction: 'Cash Out' }));
call({ action: 'save', token: tA, table: 'Transactions', rows: big });
ok(call({ action: 'load', token: tA }).tables.Transactions.find((t) => t.id === 't00020').amount === 10, 'cập nhật hàng loạt > 30 dòng');
ok(call({ action: 'changePassword', token: tB, oldPassword: 'secret2', newPassword: 'newpass' }).ok, 'đổi mật khẩu B');
ok(call({ action: 'login', email: 'b@x.com', password: 'newpass' }).ok, 'đăng nhập bằng mật khẩu mới');
ok(call({ action: 'logout', token: tA }).ok && !call({ action: 'load', token: tA }).ok, 'đăng xuất vô hiệu token');
ok(!JSON.stringify(sheets.Users.data).includes('secret1'), 'không lưu mật khẩu dạng rõ');
// ---- giá thị trường
ok(triggers.length === 2, 'setup tạo 2 lịch cập nhật giá mỗi ngày');
const tb = call({ action: 'login', email: 'b@x.com', password: 'newpass' }).token;
call({ action: 'save', token: tb, table: 'Instruments', rows: [{ id: 'VNM', code: 'VNM', kind: 'stock', auto_price: 1, asset_class: 'Cổ phiếu & quỹ' }, { id: 'E1VFVN30', code: 'E1VFVN30', kind: 'stock', auto_price: 1 }, { id: 'XYZ', code: 'XYZ', kind: 'stock', auto_price: 0 }] });
const rm = call({ action: 'refreshMarket', token: tb, codes: ['FPT', 'bad code!'] });
ok(rm.ok, 'refreshMarket chạy ' + (rm.error || ''));
const L = {}; (rm.market.latest || []).forEach((r) => { L[r.code] = r; });
ok(L.USD && L.USD.buy === 26460 && L.USD.sell === 26560, 'USD chợ đen 26.460 / 26.560 (bỏ qua bảng ngân hàng & tiêu đề)');
ok(L.SJC && L.SJC.buy === 150000000 && L.SJC.sell === 153000000, 'vàng SJC theo lượng, bỏ qua số thay đổi');
ok(L.GOLD_RING && L.GOLD_RING.sell === 151030000, 'vàng nhẫn');
ok(L.FPT && L.FPT.price === 104500 && L.FPT.date === '2026-11-27' && L.FPT.source === 'KBS', 'FPT từ KBS, lấy phiên mới nhất');
ok(L.VNM && L.VNM.price === 61200 && L.VNM.source === 'Vietcap', 'VNM dự phòng Vietcap, quy đổi nghìn đồng');
ok(!L.E1VFVN30 && rm.result.errors.some((e) => e.startsWith('E1VFVN30')), 'mã lỗi được báo, không ghi giá sai');
ok(!L.XYZ && !fetched.some((u) => u.includes('XYZ')), 'mã tắt tự động không cập nhật');
ok(!fetched.some((u) => u.includes('bad')), 'mã không hợp lệ bị bỏ qua');
const again = call({ action: 'refreshMarket', token: tb, codes: ['FPT'] });
ok(again.throttled, 'gọi lại ngay bị giới hạn tần suất');
ctx.updateMarketPrices({ triggerUid: 1 });
ok(sheets.MarketHistory.getLastRow() - 1 === 5, 'lịch sử: mỗi mã 1 dòng / ngày, chạy lại không nhân đôi (' + (sheets.MarketHistory.getLastRow() - 1) + ')');
const ld = call({ action: 'load', token: tb });
ok(ld.market && ld.market.latest.length === 5 && ld.market.history.length === 5, 'load trả kèm giá thị trường');
ok(!call({ action: 'refreshMarket' }).ok, 'refreshMarket cần đăng nhập');
console.log(fails ? fails + ' lỗi' : 'Tất cả kiểm thử backend đạt');
process.exit(fails ? 1 : 0);
