/**
 * My Budget Planning – Backend Google Apps Script
 * ------------------------------------------------------------------
 * Lưu dữ liệu của từng tài khoản (account) người dùng vào Google Sheet.
 *  - Đăng ký / đăng nhập (mật khẩu băm HMAC-SHA256 + salt + khoá bí mật PEPPER, phiên 30 ngày lưu dạng băm)
 *  - Chống chèn công thức (formula injection), giới hạn kích thước, khoá API_KEY giữa Vercel và Apps Script
 *  - Mỗi dòng dữ liệu có cột user_id → mỗi người chỉ đọc/ghi được dữ liệu của mình
 *  - API JSON qua doPost (Content-Type text/plain để tránh CORS preflight)
 *
 * CÁCH DÙNG (xem README.md):
 *  1. Mở file Google Sheet dữ liệu (import từ Budget_Data_Template.xlsx)
 *  2. Tiện ích mở rộng → Apps Script → dán toàn bộ file này → Lưu
 *  3. Chạy hàm setup() một lần (cấp quyền)
 *  4. Triển khai → Tùy chọn triển khai mới → Ứng dụng web
 *     - Thực thi với tư cách: Tôi   - Người có quyền truy cập: Bất kỳ ai
 *  5. Copy URL dạng https://script.google.com/macros/s/.../exec → dán vào biến GAS_URL trên Vercel
 */

var APP_VERSION = '1.5.0';
var SESSION_DAYS = 30;
var HASH_ROUNDS = 300;          // định dạng cũ (v1) – tự nâng cấp lên v2 khi đăng nhập
var HASH2_ROUNDS = 1000;        // v2: HMAC-SHA256 với khoá bí mật PEPPER (Script Properties, không nằm trong Sheet)
// Giới hạn chống phá hoại / làm đầy Sheet
var LIMITS = { body: 3000000, ops: 40, rows: 5000, ids: 5000, cell: 2000, idLen: 80, rowsPerTable: 30000, regPerHour: 10 };
// Quên mật khẩu: mã tạm gửi qua email, dùng làm mật khẩu đăng nhập 1 lần rồi bắt buộc đặt mật khẩu mới
var RESET = { ttlMin: 30, tries: 5, gapSec: 60, perEmailHour: 5, globalHour: 50 };
var APP_NAME = 'Kế hoạch tài chính';

var TABLES = {
  Accounts: ['id', 'name', 'asset_class', 'valuation', 'opening_balance', 'note', 'credit_limit', 'interest_rate', 'sort', 'role', 'bank_balance'],
  Categories: ['id', 'group', 'item', 'class', 'direction', 'sort', 'budget_rule', 'le_rule'],
  Transactions: ['id', 'date', 'account', 'direction', 'group', 'item', 'counterparty', 'content', 'amount', 'note', 'seq'],
  Budget: ['id', 'item', 'month', 'amount'],
  Forecast: ['id', 'item', 'month', 'amount'],
  Settings: ['id', 'value'],
  IncomePlan: ['id', 'year', 'gross_main', 'ins_pct', 'gross_side', 'bonus_main_months', 'bonus_side_months', 'dependents'],
  PlanMonthly: ['id', 'month', 'gross_manual', 'tax_method'],
  InsuranceHistory: ['id', 'from_date', 'to_date', 'gross', 'ratio'],
  InflationCoef: ['id', 'year', 'coef'],
  LongTerm: ['id', 'year', 'recovery', 'housing', 'food', 'living', 'social', 'health', 'education', 'travel', 'family', 'obligations', 'advances', 'taxes', 'other', 'big1', 'big2', 'big3'],
  Installments: ['id', 'name', 'total', 'months', 'paid_count', 'note', 'kind', 'provider', 'account', 'first_due', 'rate', 'method', 'fee_pct', 'fee_once', 'fee_monthly', 'prepay_pct', 'down_payment'],
  Instruments: ['id', 'code', 'name', 'asset_class', 'account', 'unit', 'kind', 'auto_price'],
  Prices: ['id', 'code', 'month', 'price'],
  Trades: ['id', 'date', 'code', 'side', 'qty', 'price', 'fee', 'note', 'cash_account'],
  Deposits: ['id', 'name', 'bank', 'account', 'principal', 'open_date', 'term_months', 'rate', 'payout', 'on_maturity', 'to_account', 'early_rate', 'status', 'paid_until', 'close_date', 'note'],
};
var NUMERIC = ['opening_balance', 'credit_limit', 'interest_rate', 'sort', 'bank_balance', 'amount', 'seq', 'year', 'gross_main', 'ins_pct', 'gross_side',
  'bonus_main_months', 'bonus_side_months', 'dependents', 'gross_manual', 'gross', 'ratio', 'coef', 'recovery', 'housing', 'food', 'living', 'social', 'health',
  'education', 'travel', 'family', 'obligations', 'advances', 'taxes', 'other', 'big1', 'big2', 'big3', 'total', 'months', 'paid_count', 'price', 'qty', 'fee', 'auto_price', 'buy', 'sell', 'principal', 'term_months', 'rate', 'early_rate', 'fee_pct', 'fee_once', 'fee_monthly', 'prepay_pct', 'down_payment'];
var SYS = {
  Users: ['user_id', 'email', 'name', 'pass_hash', 'salt', 'created_at', 'last_login', 'must_change'],
  Sessions: ['token', 'user_id', 'created_at', 'expires_at'],
  MarketPrices: ['code', 'kind', 'date', 'buy', 'sell', 'price', 'source', 'updated_at', 'error'],
  MarketHistory: ['date', 'code', 'kind', 'buy', 'sell', 'price', 'source', 'updated_at'],
};
var TZ = 'Asia/Ho_Chi_Minh';

// ================================================================ ENTRY POINTS
function doGet(e) {
  return json_({ ok: true, app: 'My Budget Planning API', version: APP_VERSION });
}

// ================================================================ BẢO MẬT
function prop_(k) { try { return PropertiesService.getScriptProperties().getProperty(k) || ''; } catch (e) { return ''; } }
function safeEq_(a, b) {
  a = String(a); b = String(b);
  var diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
function hasTable_(t) { return typeof t === 'string' && Object.prototype.hasOwnProperty.call(TABLES, t); }
/** Chữ người dùng nhập → luôn là văn bản thuần trong Sheet.
 *  Chặn "formula injection": chuỗi bắt đầu bằng = + - @ sẽ bị Google Sheet hiểu là công thức
 *  (vd =IMPORTXML(...) để lấy trộm dữ liệu). Thêm dấu ' phía trước để Sheet lưu nguyên văn. */
function safeText_(v, max) {
  var s = String(v === null || v === undefined ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  if (s.length > (max || LIMITS.cell)) s = s.slice(0, max || LIMITS.cell);
  if (/^[=+\-@\t\r\n]/.test(s)) s = "'" + s;
  return s;
}
function sha256_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}
/** Khoá bí mật dùng để băm mật khẩu – tự tạo lần đầu, chỉ nằm trong Script Properties */
function pepper_() {
  var p = prop_('PEPPER');
  if (!p) {
    p = Utilities.getUuid() + Utilities.getUuid();
    PropertiesService.getScriptProperties().setProperty('PEPPER', p);
  }
  return p;
}
function checkLimits_(table, rows) {
  if (!hasTable_(table)) throw new Error('Bảng không tồn tại');
  if (!Array.isArray(rows)) throw new Error('Dữ liệu không hợp lệ');
  if (rows.length > LIMITS.rows) throw new Error('Quá nhiều dòng trong một lần lưu (tối đa ' + LIMITS.rows + ')');
}
function checkId_(id, table) {
  if (id === undefined || id === null || id === '') throw new Error('Thiếu id khi lưu bảng ' + table);
  if (String(id).length > LIMITS.idLen) throw new Error('id quá dài');
}

function doPost(e) {
  var req;
  var body = (e && e.postData && e.postData.contents) || '{}';
  if (body.length > LIMITS.body) return json_({ ok: false, error: 'Dữ liệu gửi lên quá lớn' });
  try {
    req = JSON.parse(body);
  } catch (err) {
    return json_({ ok: false, error: 'Dữ liệu gửi lên không hợp lệ' });
  }
  if (!req || typeof req !== 'object' || Array.isArray(req)) return json_({ ok: false, error: 'Dữ liệu gửi lên không hợp lệ' });
  // Khoá API: nếu đã đặt Script Property API_KEY thì chỉ máy chủ Vercel (biết khoá) mới gọi được
  var key = prop_('API_KEY');
  if (key && !safeEq_(String(req._key || ''), key)) return json_({ ok: false, code: 'FORBIDDEN', error: 'Không có quyền truy cập' });
  try {
    return json_(handle_(req));
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function handle_(req) {
  var a = req.action;
  switch (a) {
    case 'ping': return { ok: true, version: APP_VERSION, sheet: ss_().getName() };
    case 'register': return register_(req);
    case 'login': return login_(req);
    case 'forgotPassword': return forgotPassword_(req);
  }
  var uid = auth_(req.token);
  switch (a) {
    case 'logout': return logout_(req.token);
    case 'setNewPassword': return setNewPassword_(uid, req);
    case 'me': { var me = findUser_('user_id', uid); return { ok: true, user: publicUser_(me), mustChangePassword: mustChange_(uid, me) }; }
  }
  // Đăng nhập bằng mã tạm: chỉ được đặt mật khẩu mới, chưa được đọc/ghi dữ liệu
  if (mustChange_(uid, a === 'load' ? findUser_('user_id', uid) : null)) throw new Error('MUST_CHANGE: Vui lòng đặt mật khẩu mới trước khi tiếp tục');
  switch (a) {
    case 'load': return { ok: true, version: APP_VERSION, tables: loadAll_(uid), user: publicUser_(findUser_('user_id', uid)), market: marketForClient_() };
    case 'market': return { ok: true, market: marketForClient_() };
    case 'refreshMarket': return refreshMarket_(req);
    case 'save': return withLock_(function () { return { ok: true, saved: upsert_(uid, req.table, req.rows || []) }; });
    case 'remove': return withLock_(function () { return { ok: true, removed: remove_(uid, req.table, req.ids || []) }; });
    case 'replace': return withLock_(function () { return { ok: true, saved: replace_(uid, req.table, req.rows || []) }; });
    case 'batch': return withLock_(function () { return { ok: true, results: batch_(uid, req.ops || []) }; });
    case 'changePassword': return changePassword_(uid, req);
    case 'deleteAccount': return deleteAccount_(uid, req);
    case 'deleteAllData': return withLock_(function () { Object.keys(TABLES).forEach(function (t) { replace_(uid, t, []); }); return { ok: true }; });
  }
  throw new Error('Hành động không hỗ trợ');
}

// ================================================================ SETUP
/** Chạy hàm này 1 lần trong trình soạn thảo Apps Script để tạo đủ các sheet & cấp quyền. */
function setup() {
  var ss = ss_();
  Object.keys(SYS).forEach(function (n) { sheet_(n, SYS[n]); });
  Object.keys(TABLES).forEach(function (n) { sheet_(n, ['user_id'].concat(TABLES[n]).concat(['updated_at'])); });
  installTriggers();
  try { var r = updateMarketPrices(); Logger.log('Cập nhật giá lần đầu: ' + JSON.stringify(r)); } catch (e) { Logger.log('Chưa lấy được giá: ' + e); }
  Logger.log('Đã sẵn sàng: ' + ss.getName() + ' – ' + ss.getUrl());
}

/** Tạo lịch tự động cập nhật giá mỗi ngày (khoảng 9h và 16h giờ Việt Nam). setup() đã gọi hàm này. */
function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'updateMarketPrices') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('updateMarketPrices').timeBased().everyDays(1).atHour(9).inTimezone(TZ).create();
  ScriptApp.newTrigger('updateMarketPrices').timeBased().everyDays(1).atHour(16).inTimezone(TZ).create();
}

function ss_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Chưa gắn Google Sheet: mở Apps Script từ chính file Google Sheet hoặc đặt Script Property SHEET_ID');
  return ss;
}

var SHEET_CACHE_ = {};
function sheet_(name, headers) {
  if (SHEET_CACHE_[name]) return SHEET_CACHE_[name];
  var ss = ss_();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#e8f0fe');
    sh.setFrozenRows(1);
    // cột chữ để dạng văn bản thuần (tránh Google Sheet tự đổi ngày/tháng)
    headers.forEach(function (h, i) {
      if (NUMERIC.indexOf(h) < 0) sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@');
    });
  } else {
    // bổ sung cột còn thiếu (khi nâng cấp phiên bản)
    var cur = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
    var missing = headers.filter(function (h) { return cur.indexOf(h) < 0; });
    if (missing.length) {
      var start = cur.filter(String).length + 1;
      if (sh.getMaxColumns() < start + missing.length - 1) sh.insertColumnsAfter(sh.getMaxColumns(), start + missing.length - 1 - sh.getMaxColumns());
      sh.getRange(1, start, 1, missing.length).setValues([missing]).setFontWeight('bold').setBackground('#e8f0fe');
      missing.forEach(function (h, i) { if (NUMERIC.indexOf(h) < 0) sh.getRange(1, start + i, sh.getMaxRows(), 1).setNumberFormat('@'); });
    }
  }
  SHEET_CACHE_[name] = sh;
  return sh;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try { return fn(); } finally { lock.releaseLock(); }
}

// ================================================================ ĐỌC / GHI BẢNG
function tableSheet_(table) {
  if (!hasTable_(table)) throw new Error('Bảng không tồn tại');
  return sheet_(table, ['user_id'].concat(TABLES[table]).concat(['updated_at']));
}

function readSheet_(sh) {
  var lr = sh.getLastRow(), lc = sh.getLastColumn();
  if (lc < 1) return { headers: [], rows: [] };
  var values = sh.getRange(1, 1, Math.max(1, lr), lc).getValues();
  return { headers: values[0].map(String), rows: values.slice(1) };
}

function cellOut_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return v;
}

function cellIn_(h, v) {
  if (v === null || v === undefined) return '';
  if (NUMERIC.indexOf(h) >= 0) {
    if (v === '') return '';
    var n = Number(v);
    return isFinite(n) ? n : '';
  }
  if (typeof v === 'object') return safeText_(JSON.stringify(v), 20000);
  return safeText_(v, h === 'value' ? 20000 : LIMITS.cell);
}

function loadAll_(uid) {
  var out = {};
  Object.keys(TABLES).forEach(function (t) {
    var d = readSheet_(tableSheet_(t));
    var ui = d.headers.indexOf('user_id');
    var cols = TABLES[t];
    var idx = cols.map(function (c) { return d.headers.indexOf(c); });
    out[t] = d.rows.filter(function (r) { return String(r[ui]) === uid; }).map(function (r) {
      var o = {};
      cols.forEach(function (c, i) { o[c] = idx[i] >= 0 ? cellOut_(r[idx[i]]) : ''; });
      return o;
    });
  });
  return out;
}

function toRow_(headers, uid, obj, now) {
  return headers.map(function (h) {
    if (h === 'user_id') return uid;
    if (h === 'updated_at') return now;
    return cellIn_(h, obj[h]);
  });
}

function ensureCapacity_(sh, lastRow, n) {
  var need = lastRow + n - sh.getMaxRows();
  if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need + 50);
}

function upsert_(uid, table, rows) {
  checkLimits_(table, rows);
  if (!rows.length) return 0;
  var sh = tableSheet_(table);
  var d = readSheet_(sh);
  var ui = d.headers.indexOf('user_id'), ii = d.headers.indexOf('id');
  var pos = {};
  d.rows.forEach(function (r, k) { if (String(r[ui]) === uid) pos[String(r[ii])] = k; });
  var now = new Date().toISOString();
  var updates = [], appends = [];
  var mine = Object.keys(pos).length;
  rows.forEach(function (o) {
    if (!o || typeof o !== 'object') throw new Error('Dữ liệu không hợp lệ');
    checkId_(o.id, table);
    var row = toRow_(d.headers, uid, o, now);
    var key = String(o.id);
    var k = pos[key];
    if (k === undefined) {
      if (++mine > LIMITS.rowsPerTable) throw new Error('Bảng ' + table + ' đã đạt giới hạn ' + LIMITS.rowsPerTable + ' dòng');
      pos[key] = 'a' + appends.length; appends.push(row);
    }
    else if (typeof k === 'string') { appends[Number(k.slice(1))] = row; }
    else { d.rows[k] = row; if (updates.indexOf(k) < 0) updates.push(k); }
  });
  if (updates.length) {
    if (updates.length > 30) {
      sh.getRange(2, 1, d.rows.length, d.headers.length).setValues(resafe_(d.rows));
    } else {
      updates.forEach(function (k) { sh.getRange(k + 2, 1, 1, d.headers.length).setValues([d.rows[k]]); });
    }
  }
  if (appends.length) {
    var lr = Math.max(1, sh.getLastRow());
    ensureCapacity_(sh, lr, appends.length);
    sh.getRange(lr + 1, 1, appends.length, d.headers.length).setValues(appends);
  }
  return rows.length;
}

/** Khi ghi lại các dòng đã đọc từ Sheet: giữ chúng ở dạng văn bản thuần (getValues trả chuỗi không còn dấu ') */
function resafe_(rows) {
  return rows.map(function (r) {
    return r.map(function (v) { return typeof v === 'string' && /^[=+\-@\t\r\n]/.test(v) ? "'" + v : v; });
  });
}

function rewrite_(sh, headers, keep) {
  keep = resafe_(keep);
  var lr = sh.getLastRow();
  if (lr > 1) sh.getRange(2, 1, lr - 1, headers.length).clearContent();
  if (keep.length) {
    ensureCapacity_(sh, 1, keep.length);
    sh.getRange(2, 1, keep.length, headers.length).setValues(keep);
  }
}

function remove_(uid, table, ids) {
  if (!hasTable_(table)) throw new Error('Bảng không tồn tại');
  if (!Array.isArray(ids) || ids.length > LIMITS.ids) throw new Error('Danh sách xoá không hợp lệ');
  if (!ids.length) return 0;
  var sh = tableSheet_(table);
  var d = readSheet_(sh);
  var ui = d.headers.indexOf('user_id'), ii = d.headers.indexOf('id');
  var set = {}; ids.forEach(function (x) { set[String(x)] = 1; });
  var keep = d.rows.filter(function (r) { return !(String(r[ui]) === uid && set[String(r[ii])]); });
  var removed = d.rows.length - keep.length;
  if (removed) rewrite_(sh, d.headers, keep);
  return removed;
}

function replace_(uid, table, rows) {
  checkLimits_(table, rows);
  var sh = tableSheet_(table);
  var d = readSheet_(sh);
  var ui = d.headers.indexOf('user_id');
  var now = new Date().toISOString();
  var keep = d.rows.filter(function (r) { return String(r[ui]) !== uid; });
  var seen = {};
  rows.forEach(function (o) {
    if (!o || typeof o !== 'object') throw new Error('Dữ liệu không hợp lệ');
    checkId_(o.id, table);
    if (seen[o.id]) return; seen[o.id] = 1;
    keep.push(toRow_(d.headers, uid, o, now));
  });
  rewrite_(sh, d.headers, keep);
  return rows.length;
}

function batch_(uid, ops) {
  if (!Array.isArray(ops) || ops.length > LIMITS.ops) throw new Error('Quá nhiều thao tác trong một lần (tối đa ' + LIMITS.ops + ')');
  return ops.map(function (op) {
    if (!op || typeof op !== 'object') throw new Error('Thao tác không hợp lệ');
    if (op.op === 'save') return upsert_(uid, op.table, op.rows || []);
    if (op.op === 'remove') return remove_(uid, op.table, op.ids || []);
    if (op.op === 'replace') return replace_(uid, op.table, op.rows || []);
    throw new Error('Thao tác không hỗ trợ');
  });
}

// ================================================================ TÀI KHOẢN NGƯỜI DÙNG
function hash_(password, salt) {
  var h = salt + '|' + password;
  for (var i = 0; i < HASH_ROUNDS; i++) {
    h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + salt, Utilities.Charset.UTF_8));
  }
  return h;
}
/** v2: HMAC-SHA256 lặp với khoá PEPPER bí mật → lộ Sheet cũng không dò được mật khẩu */
function hash2_(password, salt) {
  var key = pepper_();
  var h = salt + '|' + password;
  for (var i = 0; i < HASH2_ROUNDS; i++) {
    h = Utilities.base64Encode(Utilities.computeHmacSha256Signature(h + salt, key, Utilities.Charset.UTF_8));
  }
  return 'v2$' + h;
}
function makeHash_(password, salt) { return hash2_(password, salt); }
function verifyHash_(password, salt, stored) {
  stored = String(stored || '');
  if (stored.indexOf('v2$') === 0) return safeEq_(hash2_(password, salt), stored);
  return safeEq_(hash_(password, salt), stored);
}

function findUser_(field, value) {
  var sh = sheet_('Users', SYS.Users);
  var d = readSheet_(sh);
  var fi = d.headers.indexOf(field);
  for (var k = 0; k < d.rows.length; k++) {
    if (String(d.rows[k][fi]).toLowerCase() === String(value).toLowerCase()) {
      var o = { _row: k + 2 };
      d.headers.forEach(function (h, i) { o[h] = cellOut_(d.rows[k][i]); });
      return o;
    }
  }
  return null;
}

function publicUser_(u) { return u ? { user_id: u.user_id, email: u.email, name: u.name, created_at: u.created_at } : null; }

function validEmail_(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e); }

function register_(req) {
  if (prop_('ALLOW_REGISTER') === 'false') throw new Error('Ứng dụng đang tạm đóng đăng ký tài khoản mới');
  var email = String(req.email || '').trim().toLowerCase();
  var pw = String(req.password || '');
  var name = String(req.name || '').trim().slice(0, 80) || email.split('@')[0];
  if (email.length > 120 || !validEmail_(email) || /^[=+\-@]/.test(email)) throw new Error('Email không hợp lệ');
  if (pw.length < 6) throw new Error('Mật khẩu tối thiểu 6 ký tự');
  if (pw.length > 200) throw new Error('Mật khẩu quá dài');
  var cache = CacheService.getScriptCache();
  var regs = Number(cache.get('reg_count') || 0);
  if (regs >= LIMITS.regPerHour) throw new Error('Có quá nhiều đăng ký mới, vui lòng thử lại sau');
  cache.put('reg_count', String(regs + 1), 3600);
  return withLock_(function () {
    if (findUser_('email', email)) throw new Error('Email này đã được đăng ký');
    var uid = 'u_' + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
    var salt = Utilities.getUuid();
    var now = new Date().toISOString();
    var sh = sheet_('Users', SYS.Users);
    ensureCapacity_(sh, Math.max(1, sh.getLastRow()), 1);
    sh.getRange(Math.max(1, sh.getLastRow()) + 1, 1, 1, SYS.Users.length).setValues([[uid, safeText_(email), safeText_(name), makeHash_(pw, salt), salt, now, now, '']]);
    var token = newSession_(uid);
    return { ok: true, token: token, user: { user_id: uid, email: email, name: safeText_(name).replace(/^'/, ''), created_at: now }, isNew: true };
  });
}

function login_(req) {
  var email = String(req.email || '').trim().toLowerCase();
  var pw = String(req.password || '');
  var cache = CacheService.getScriptCache();
  var failKey = 'fail_' + email;
  var fails = Number(cache.get(failKey) || 0);
  if (fails >= 10) throw new Error('Đăng nhập sai quá nhiều lần, thử lại sau 15 phút');
  var u = pw.length <= 200 ? findUser_('email', email) : null;
  var viaReset = false;
  if (u && !verifyHash_(pw, u.salt, u.pass_hash)) {
    viaReset = checkResetCode_(email, pw);
    if (!viaReset) u = null;
  }
  if (!u) {
    cache.put(failKey, String(fails + 1), 900);
    throw new Error('Email hoặc mật khẩu không đúng');
  }
  cache.remove(failKey);
  if (viaReset) {
    var shu = sheet_('Users', SYS.Users);
    var mi = readSheet_(shu).headers.indexOf('must_change');
    shu.getRange(u._row, mi + 1).setValue('1');
    cache.put('mc_' + u.user_id, '1', 21600);
    revokeSessions_(u.user_id, ''); // ai đang giữ phiên cũ đều bị đăng xuất
    return withLock_(function () { return { ok: true, token: newSession_(u.user_id), user: publicUser_(u), mustChangePassword: true }; });
  }
  var sh = sheet_('Users', SYS.Users);
  sh.getRange(u._row, SYS.Users.indexOf('last_login') + 1).setValue(new Date().toISOString());
  if (String(u.pass_hash).indexOf('v2$') !== 0) { // nâng cấp mật khẩu cũ lên v2
    var ns = Utilities.getUuid();
    sh.getRange(u._row, SYS.Users.indexOf('pass_hash') + 1, 1, 2).setValues([[makeHash_(pw, ns), ns]]);
  }
  return withLock_(function () { return { ok: true, token: newSession_(u.user_id), user: publicUser_(u) }; });
}

// ================================================================ QUÊN MẬT KHẨU
function resetKey_(email) { return 'rst_' + sha256_(String(email).toLowerCase()); }
function tempCode_() {
  var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bỏ ký tự dễ nhầm (0/O, 1/I/L)
  var hex = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  var out = '';
  for (var i = 0; i < 10; i++) out += abc.charAt(parseInt(hex.substr(i * 2, 2), 16) % abc.length);
  return out;
}
function escHtml_(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

/** Gửi mã tạm qua email. Luôn trả cùng một câu trả lời (không tiết lộ email có tồn tại hay không). */
function forgotPassword_(req) {
  var email = String(req.email || '').trim().toLowerCase();
  var generic = { ok: true, sent: true, message: 'Nếu email đã đăng ký, mã tạm đã được gửi. Mã có hiệu lực ' + RESET.ttlMin + ' phút.' };
  if (email.length > 120 || !validEmail_(email)) throw new Error('Email không hợp lệ');
  var cache = CacheService.getScriptCache();
  var ek = sha256_(email);
  if (cache.get('rstgap_' + ek)) throw new Error('Vui lòng đợi 1 phút trước khi gửi lại mã');
  var per = Number(cache.get('rstcnt_' + ek) || 0);
  var glob = Number(cache.get('rst_global') || 0);
  if (per >= RESET.perEmailHour || glob >= RESET.globalHour) throw new Error('Đã gửi quá nhiều mã, vui lòng thử lại sau 1 giờ');
  cache.put('rstgap_' + ek, '1', RESET.gapSec);
  cache.put('rstcnt_' + ek, String(per + 1), 3600);
  cache.put('rst_global', String(glob + 1), 3600);
  var u = findUser_('email', email);
  if (!u) return generic;
  var code = tempCode_();
  var salt = Utilities.getUuid();
  cache.put(resetKey_(email), JSON.stringify({ h: hash2_(code, salt), s: salt, t: 0, exp: Date.now() + RESET.ttlMin * 60000 }), RESET.ttlMin * 60);
  var name = escHtml_(String(u.name || '').replace(/^'/, '') || email);
  MailApp.sendEmail({
    to: email,
    name: APP_NAME,
    subject: APP_NAME + ' – mã đăng nhập tạm thời',
    body: 'Chào ' + (u.name || email) + ',\n\nMã đăng nhập tạm thời của bạn: ' + code + '\n\n' +
      'Dùng mã này thay cho mật khẩu ở màn hình Đăng nhập. Sau khi đăng nhập, ứng dụng sẽ yêu cầu bạn đặt mật khẩu mới.\n' +
      'Mã có hiệu lực ' + RESET.ttlMin + ' phút và chỉ dùng được một lần. Mật khẩu cũ vẫn dùng được cho tới khi bạn đổi.\n\n' +
      'Nếu bạn không yêu cầu, hãy bỏ qua email này.',
    htmlBody: '<div style="font-family:Arial,sans-serif;font-size:15px;color:#15233f;line-height:1.5">' +
      '<p>Chào ' + name + ',</p><p>Mã đăng nhập tạm thời của bạn:</p>' +
      '<p style="font-size:26px;font-weight:bold;letter-spacing:4px;background:#f2f5f3;padding:12px 16px;display:inline-block;border-radius:8px">' + code + '</p>' +
      '<p>Dùng mã này thay cho mật khẩu ở màn hình <b>Đăng nhập</b>. Sau khi đăng nhập, ứng dụng sẽ yêu cầu bạn đặt mật khẩu mới.</p>' +
      '<p style="color:#5b6573;font-size:13px">Mã có hiệu lực ' + RESET.ttlMin + ' phút và chỉ dùng được một lần. Mật khẩu cũ vẫn dùng được cho tới khi bạn đổi. ' +
      'Nếu bạn không yêu cầu, hãy bỏ qua email này.</p></div>',
  });
  return generic;
}

/** Kiểm tra mã tạm (tối đa 5 lần thử, dùng 1 lần) */
function checkResetCode_(email, code) {
  var cache = CacheService.getScriptCache();
  var k = resetKey_(email);
  var raw = cache.get(k);
  if (!raw) return false;
  var r; try { r = JSON.parse(raw); } catch (e) { cache.remove(k); return false; }
  if (!r || Date.now() > r.exp || r.t >= RESET.tries) { cache.remove(k); return false; }
  code = String(code || '').trim().toUpperCase();
  if (code.length === 10 && safeEq_(hash2_(code, r.s), r.h)) { cache.remove(k); return true; }
  r.t += 1;
  if (r.t >= RESET.tries) cache.remove(k); else cache.put(k, JSON.stringify(r), Math.max(1, Math.round((r.exp - Date.now()) / 1000)));
  return false;
}

function mustChange_(uid, user) {
  var cache = CacheService.getScriptCache();
  if (cache.get('mc_' + uid) === '1') return true;
  if (user && String(user.must_change) === '1') { cache.put('mc_' + uid, '1', 21600); return true; }
  return false;
}

/** Đặt mật khẩu mới sau khi đăng nhập bằng mã tạm (không cần mật khẩu cũ) */
function setNewPassword_(uid, req) {
  var u = findUser_('user_id', uid);
  if (!u) throw new Error('AUTH: Phiên đăng nhập hết hạn, vui lòng đăng nhập lại');
  if (!mustChange_(uid, u)) throw new Error('Hãy dùng chức năng Đổi mật khẩu (cần mật khẩu hiện tại)');
  var pw = String(req.newPassword || '');
  if (pw.length < 6) throw new Error('Mật khẩu mới tối thiểu 6 ký tự');
  if (pw.length > 200) throw new Error('Mật khẩu quá dài');
  var salt = Utilities.getUuid();
  var sh = sheet_('Users', SYS.Users);
  var hd = readSheet_(sh).headers;
  sh.getRange(u._row, hd.indexOf('pass_hash') + 1, 1, 2).setValues([[makeHash_(pw, salt), salt]]);
  sh.getRange(u._row, hd.indexOf('must_change') + 1).setValue('');
  CacheService.getScriptCache().remove('mc_' + uid);
  revokeSessions_(uid, req.token);
  return { ok: true };
}

function changePassword_(uid, req) {
  var u = findUser_('user_id', uid);
  if (!u || !verifyHash_(String(req.oldPassword || ''), u.salt, u.pass_hash)) throw new Error('Mật khẩu hiện tại không đúng');
  var pw = String(req.newPassword || '');
  if (pw.length < 6) throw new Error('Mật khẩu mới tối thiểu 6 ký tự');
  if (pw.length > 200) throw new Error('Mật khẩu quá dài');
  var salt = Utilities.getUuid();
  var sh = sheet_('Users', SYS.Users);
  sh.getRange(u._row, SYS.Users.indexOf('pass_hash') + 1, 1, 2).setValues([[makeHash_(pw, salt), salt]]);
  CacheService.getScriptCache().remove(resetKey_(u.email)); // mã tạm (nếu có) hết hiệu lực
  revokeSessions_(uid, req.token); // đăng xuất mọi thiết bị khác
  return { ok: true };
}

/** Xoá phiên của một người dùng (trừ phiên keepToken nếu có) */
function revokeSessions_(uid, keepToken) {
  var keepHash = keepToken ? sha256_(keepToken) : '';
  withLock_(function () {
    var sh = sheet_('Sessions', SYS.Sessions);
    var d = readSheet_(sh);
    var cache = CacheService.getScriptCache();
    var keep = d.rows.filter(function (r) {
      var drop = String(r[1]) === uid && String(r[0]) !== keepHash;
      if (drop) cache.remove('s_' + String(r[0]));
      return !drop;
    });
    if (keep.length !== d.rows.length) rewrite_(sh, d.headers, keep);
  });
}

/** Xoá hẳn tài khoản: cần nhập lại mật khẩu */
function deleteAccount_(uid, req) {
  var u = findUser_('user_id', uid);
  if (!u || !verifyHash_(String(req.password || ''), u.salt, u.pass_hash)) throw new Error('Mật khẩu không đúng');
  withLock_(function () {
    Object.keys(TABLES).forEach(function (t) { replace_(uid, t, []); });
    var sh = sheet_('Users', SYS.Users);
    var d = readSheet_(sh);
    rewrite_(sh, d.headers, d.rows.filter(function (r) { return String(r[0]) !== uid; }));
  });
  revokeSessions_(uid, '');
  return { ok: true };
}

function newSession_(uid) {
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var now = new Date();
  var exp = new Date(now.getTime() + SESSION_DAYS * 86400000);
  var sh = sheet_('Sessions', SYS.Sessions);
  // dọn phiên hết hạn
  var d = readSheet_(sh);
  var keep = d.rows.filter(function (r) { return r[3] && new Date(r[3]) > now; });
  if (keep.length !== d.rows.length) rewrite_(sh, d.headers, keep);
  ensureCapacity_(sh, Math.max(1, sh.getLastRow()), 1);
  var th = sha256_(token); // Sheet chỉ lưu mã băm của phiên → lộ Sheet cũng không chiếm được phiên
  sh.getRange(Math.max(1, sh.getLastRow()) + 1, 1, 1, 4).setValues([[th, uid, now.toISOString(), exp.toISOString()]]);
  CacheService.getScriptCache().put('s_' + th, uid, 21600);
  return token;
}

function auth_(token) {
  if (!token || typeof token !== 'string' || token.length > 100) throw new Error('AUTH: Chưa đăng nhập');
  var th = sha256_(token);
  var cache = CacheService.getScriptCache();
  var uid = cache.get('s_' + th);
  if (uid) return uid;
  var d = readSheet_(sheet_('Sessions', SYS.Sessions));
  for (var k = 0; k < d.rows.length; k++) {
    if (String(d.rows[k][0]) === th) {
      if (new Date(d.rows[k][3]) < new Date()) break;
      uid = String(d.rows[k][1]);
      cache.put('s_' + th, uid, 21600);
      return uid;
    }
  }
  throw new Error('AUTH: Phiên đăng nhập hết hạn, vui lòng đăng nhập lại');
}

function logout_(token) {
  var th = sha256_(token);
  withLock_(function () {
    var sh = sheet_('Sessions', SYS.Sessions);
    var d = readSheet_(sh);
    var keep = d.rows.filter(function (r) { return String(r[0]) !== th; });
    if (keep.length !== d.rows.length) rewrite_(sh, d.headers, keep);
  });
  CacheService.getScriptCache().remove('s_' + th);
  return { ok: true };
}

// ================================================================ GIÁ THỊ TRƯỜNG (USD chợ đen, vàng, cổ phiếu)
var UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
var CODE_RE = /^[A-Z0-9]{2,12}$/;

function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }

function http_(url, opts) {
  var o = { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': UA, 'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8' } };
  opts = opts || {};
  Object.keys(opts).forEach(function (k) { if (k === 'headers') Object.keys(opts.headers).forEach(function (h) { o.headers[h] = opts.headers[h]; }); else o[k] = opts[k]; });
  var res = UrlFetchApp.fetch(url, o);
  var code = res.getResponseCode();
  if (code >= 400) throw new Error('HTTP ' + code + ' ' + url.split('?')[0]);
  return res.getContentText('UTF-8');
}
function httpJson_(url, opts) { return JSON.parse(http_(url, opts)); }

var NAMED_ = { aacute: 'á', agrave: 'à', atilde: 'ã', acirc: 'â', eacute: 'é', egrave: 'è', ecirc: 'ê', iacute: 'í', igrave: 'ì', oacute: 'ó', ograve: 'ò', otilde: 'õ', ocirc: 'ô', uacute: 'ú', ugrave: 'ù', yacute: 'ý',
  Aacute: 'Á', Agrave: 'À', Acirc: 'Â', Eacute: 'É', Ecirc: 'Ê', Iacute: 'Í', Oacute: 'Ó', Ocirc: 'Ô', Uacute: 'Ú', Yacute: 'Ý' };
function decodeEntities_(s) {
  return s.replace(/&([A-Za-z]+);/g, function (m, n) { return NAMED_[n] || m; }).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(Number(n)); })
    .replace(/&#x([0-9a-f]+);/gi, function (m, n) { return String.fromCharCode(parseInt(n, 16)); });
}
/** HTML -> văn bản thuần; mỗi thẻ thay bằng 1 dấu cách để số và phần thay đổi không dính vào nhau */
function htmlText_(html) {
  return decodeEntities_(String(html).replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').normalize('NFC');
}
/** Tìm cặp (mua, bán) đứng ngay sau nhãn. min/max: khoảng hợp lệ sau khi chuẩn hóa. */
function pairAfter_(text, labelRe, min, max, norm, startAt) {
  var re = new RegExp(labelRe.source, 'gi');
  re.lastIndex = startAt || 0;
  var m;
  while ((m = re.exec(text))) {
    var seg = text.substr(m.index + m[0].length, 90);
    if (!/^[\s|:]*\d/.test(seg)) continue; // số phải đứng ngay sau nhãn (bỏ qua tiêu đề, menu)
    var rx = /([+\-−]?)(\d{1,3}(?:[.,]\d{3})+)(?!\d)/g, x, nums = [];
    while ((x = rx.exec(seg)) && nums.length < 6) { if (!x[1]) nums.push(norm(Number(x[2].replace(/[.,]/g, '')))); }
    var buy = null, sell = null;
    for (var i = 0; i < nums.length && sell === null; i++) {
      if (buy === null) { if (nums[i] >= min && nums[i] <= max) buy = nums[i]; continue; }
      if (nums[i] >= buy && nums[i] <= buy * 1.15) sell = nums[i];
    }
    if (buy !== null && sell !== null) return { buy: buy, sell: sell };
  }
  return null;
}
var same_ = function (v) { return v; };
var thousand_ = function (v) { return v < 1000000 ? v * 1000 : v; }; // vàng: nghìn đồng/lượng -> đồng/lượng

/** USD chợ đen + vàng SJC + vàng nhẫn. Nguồn chính tygiausd.org, dự phòng chogia.vn và sjc.com.vn */
function fetchFxGold_() {
  var out = {}, errors = [];
  var gold = function (txt) {
    var sjc = pairAfter_(txt, /Vàng\s*SJC/, 30000000, 2000000000, thousand_, 0);
    if (sjc && !out.SJC) out.SJC = { kind: 'gold', buy: sjc.buy, sell: sjc.sell, source: 'tygiausd.org' };
    var ring = pairAfter_(txt, /Vàng\s*nhẫn/, 30000000, 2000000000, thousand_, 0);
    if (ring && !out.GOLD_RING) out.GOLD_RING = { kind: 'gold_ring', buy: ring.buy, sell: ring.sell, source: 'tygiausd.org' };
  };
  try {
    var t = htmlText_(http_('https://tygiausd.org/ngoaite/USD'));
    var h = t.search(/Giá đô la chợ đen/i);
    var usd = pairAfter_(t, /USD\s*ch[ợơo]\s*đen/, 15000, 60000, same_, h > 0 ? h : 0) || pairAfter_(t, /USD\s*ch[ợơo]\s*đen/, 15000, 60000, same_, 0);
    if (usd) out.USD = { kind: 'fx', buy: usd.buy, sell: usd.sell, source: 'tygiausd.org' };
    gold(t);
  } catch (e) { errors.push('tygiausd.org: ' + e.message); }
  // bảng giá vàng nằm ở trang chủ tygiausd.org (trang USD có thể không có)
  if (!out.SJC || !out.GOLD_RING) {
    try { gold(htmlText_(http_('https://tygiausd.org/'))); } catch (e) { errors.push('tygiausd.org (trang chủ): ' + e.message); }
  }
  if (!out.USD) {
    try {
      var t2 = htmlText_(http_('https://chogia.vn/ngoai-te/usd-cho-den/'));
      var m = t2.match(/(?:Đô la Mỹ|USD)[^.]{0,160}?mua vào là\s*([\d.,]+)\s*và bán ra là\s*([\d.,]+)/i);
      var b = m ? Number(m[1].replace(/[.,]/g, '')) : 0, s2 = m ? Number(m[2].replace(/[.,]/g, '')) : 0;
      if (b >= 15000 && b <= 60000 && s2 >= b && s2 <= b * 1.15) out.USD = { kind: 'fx', buy: b, sell: s2, source: 'chogia.vn' };
      else { var p = pairAfter_(t2, /USD\s*ch[ợơo]\s*đen|Đô la Mỹ/, 15000, 60000, same_, 0); if (p) out.USD = { kind: 'fx', buy: p.buy, sell: p.sell, source: 'chogia.vn' }; }
    } catch (e) { errors.push('chogia.vn: ' + e.message); }
  }
  if (!out.SJC) {
    try {
      var d = Utilities.formatDate(new Date(), TZ, 'dd/MM/yyyy');
      var j = httpJson_('https://sjc.com.vn/GoldPrice/Services/PriceService.ashx', { method: 'post', payload: { method: 'GetSJCGoldPriceByDate', toDate: d },
        headers: { Referer: 'https://sjc.com.vn/bieu-do-gia-vang', Origin: 'https://sjc.com.vn' } });
      var rows = (j && j.data) || [];
      var pick = rows.filter(function (r) { return /Hồ Chí Minh/i.test(r.BranchName || '') && /1L|1 lượng|miếng/i.test(r.TypeName || ''); })[0] || rows[0];
      if (pick && Number(pick.BuyValue) > 0) out.SJC = { kind: 'gold', buy: thousand_(Number(pick.BuyValue)), sell: thousand_(Number(pick.SellValue)), source: 'sjc.com.vn' };
    } catch (e) { errors.push('sjc.com.vn: ' + e.message); }
  }
  if (!out.USD) errors.push('Không lấy được giá USD chợ đen');
  return { prices: out, errors: errors };
}

/** Giá cổ phiếu / ETF: KBS -> Vietcap -> VNDirect. Trả về giá đóng cửa gần nhất (đồng). */
function normStock_(v) { v = Number(v); if (!isFinite(v) || v <= 0) return 0; return Math.round(v < 1000 ? v * 1000 : v); }
function fetchStock_(code) {
  var errs = [];
  var now = new Date(), from = new Date(now.getTime() - 20 * 86400000);
  var f = function (d) { return Utilities.formatDate(d, TZ, 'dd-MM-yyyy'); };
  try {
    var j = httpJson_('https://kbbuddywts.kbsec.com.vn/iis-server/investment/stocks/' + encodeURIComponent(code) + '/data_day?sdate=' + f(from) + '&edate=' + f(now));
    var arr = (j && (j.data_day || j.data)) || [];
    var last = null; arr.forEach(function (r) { if (!last || String(r.t) > String(last.t)) last = r; });
    if (last && normStock_(last.c)) return { price: normStock_(last.c), date: String(last.t).slice(0, 10), source: 'KBS' };
    errs.push('KBS: không có dữ liệu');
  } catch (e) { errs.push('KBS: ' + e.message); }
  try {
    var v = httpJson_('https://trading.vietcap.com.vn/api/chart/OHLCChart/gap-chart', { method: 'post', contentType: 'application/json',
      payload: JSON.stringify({ timeFrame: 'ONE_DAY', symbols: [code], to: Math.floor(now.getTime() / 1000), countBack: 5 }),
      headers: { Referer: 'https://trading.vietcap.com.vn/', Origin: 'https://trading.vietcap.com.vn' } });
    var it = Array.isArray(v) ? v[0] : (v && v.data ? v.data[0] : null);
    if (it && it.c && it.c.length) {
      var k = it.c.length - 1; var ts = it.t ? Number(it.t[k]) : 0;
      return { price: normStock_(it.c[k]), date: ts ? Utilities.formatDate(new Date(ts * (ts < 1e12 ? 1000 : 1)), TZ, 'yyyy-MM-dd') : today_(), source: 'Vietcap' };
    }
    errs.push('Vietcap: không có dữ liệu');
  } catch (e) { errs.push('Vietcap: ' + e.message); }
  try {
    var w = httpJson_('https://finfo-api.vndirect.com.vn/v4/stock_prices?sort=date&q=code:' + encodeURIComponent(code) + '&size=1&page=1');
    var r0 = w && w.data && w.data[0];
    if (r0 && normStock_(r0.close)) return { price: normStock_(r0.close), date: String(r0.date).slice(0, 10), source: 'VNDirect' };
    errs.push('VNDirect: không có dữ liệu');
  } catch (e) { errs.push('VNDirect: ' + e.message); }
  throw new Error(errs.join('; '));
}

/** Mã cổ phiếu cần cập nhật = mọi mã có bật "tự động cập nhật giá" của mọi người dùng */
function collectStockCodes_() {
  var d = readSheet_(tableSheet_('Instruments'));
  var ci = d.headers.indexOf('code'), ki = d.headers.indexOf('kind'), ai = d.headers.indexOf('auto_price'), cl = d.headers.indexOf('asset_class');
  var set = {};
  d.rows.forEach(function (r) {
    var code = String(r[ci] || '').trim().toUpperCase();
    var kind = ki >= 0 ? String(r[ki] || '') : '';
    var auto = ai >= 0 ? String(r[ai]) : '';
    if (!kind) kind = String(r[cl] || '') === 'Cổ phiếu & quỹ' ? 'stock' : '';
    if (kind === 'stock' && (auto === '1' || auto === 'true' || auto === 'TRUE') && CODE_RE.test(code)) set[code] = 1;
  });
  return Object.keys(set);
}

/** Hàm chạy theo lịch mỗi ngày (và khi bấm "Cập nhật giá ngay" trong app) */
function updateMarketPrices(extraCodes) {
  var started = Date.now();
  var rows = [], errors = [];
  var fg = fetchFxGold_();
  errors = errors.concat(fg.errors);
  var today = today_(), now = new Date().toISOString();
  Object.keys(fg.prices).forEach(function (code) { var p = fg.prices[code]; rows.push({ code: code, kind: p.kind, date: today, buy: p.buy, sell: p.sell, price: '', source: p.source }); });
  var codes = collectStockCodes_();
  (Array.isArray(extraCodes) ? extraCodes : []).forEach(function (c) { c = String(c || '').toUpperCase(); if (CODE_RE.test(c) && codes.indexOf(c) < 0) codes.push(c); });
  var prev = latestMap_();
  codes.forEach(function (code) {
    if (Date.now() - started > 240000) { errors.push(code + ': hết thời gian, sẽ cập nhật lần sau'); return; }
    try {
      var q = fetchStock_(code);
      var old = prev[code] && Number(prev[code].price);
      if (old && (q.price / old > 3 || q.price / old < 0.33)) throw new Error('giá ' + q.price + ' lệch bất thường so với ' + old + ' – bỏ qua');
      rows.push({ code: code, kind: 'stock', date: q.date, buy: '', sell: '', price: q.price, source: q.source });
    } catch (e) { errors.push(code + ': ' + e.message); }
  });
  withLock_(function () { writeMarket_(rows, errors, now); });
  return { ok: true, updated: rows.length, codes: rows.map(function (r) { return r.code; }), errors: errors, at: now };
}

function latestMap_() {
  var d = readSheet_(sheet_('MarketPrices', SYS.MarketPrices)); var out = {};
  d.rows.forEach(function (r) { var o = {}; d.headers.forEach(function (h, i) { o[h] = cellOut_(r[i]); }); if (o.code) out[String(o.code)] = o; });
  return out;
}

function writeMarket_(rows, errors, now) {
  // bảng giá mới nhất
  var sh = sheet_('MarketPrices', SYS.MarketPrices); var d = readSheet_(sh);
  var H = d.headers, ci = H.indexOf('code');
  var pos = {}; d.rows.forEach(function (r, k) { pos[String(r[ci])] = k; });
  var errBy = {}; errors.forEach(function (e) { var c = String(e).split(':')[0].trim().toUpperCase(); errBy[c] = e; });
  rows.forEach(function (r) {
    var o = { code: r.code, kind: r.kind, date: r.date, buy: r.buy, sell: r.sell, price: r.price, source: r.source, updated_at: now, error: '' };
    var line = H.map(function (h) { return o[h] === undefined ? '' : o[h]; });
    if (pos[r.code] === undefined) { pos[r.code] = d.rows.length; d.rows.push(line); } else d.rows[pos[r.code]] = line;
  });
  Object.keys(errBy).forEach(function (c) { if (pos[c] !== undefined && !rows.some(function (r) { return r.code === c; })) d.rows[pos[c]][H.indexOf('error')] = String(errBy[c]).slice(0, 300); });
  if (d.rows.length) { ensureCapacity_(sh, 1, d.rows.length); sh.getRange(2, 1, d.rows.length, H.length).setValues(resafe_(d.rows)); }
  // lịch sử theo ngày (mỗi mã 1 dòng / ngày)
  var hs = sheet_('MarketHistory', SYS.MarketHistory); var hd = readSheet_(hs);
  var HH = hd.headers, di = HH.indexOf('date'), hci = HH.indexOf('code');
  var hpos = {}; hd.rows.forEach(function (r, k) { hpos[cellOut_(r[di]) + '|' + r[hci]] = k; });
  var appends = [];
  rows.forEach(function (r) {
    var o = { date: r.date, code: r.code, kind: r.kind, buy: r.buy, sell: r.sell, price: r.price, source: r.source, updated_at: now };
    var line = HH.map(function (h) { return o[h] === undefined ? '' : o[h]; });
    var key = r.date + '|' + r.code;
    if (hpos[key] !== undefined) hs.getRange(hpos[key] + 2, 1, 1, HH.length).setValues(resafe_([line])); else appends.push(line);
  });
  if (appends.length) { var lr = Math.max(1, hs.getLastRow()); ensureCapacity_(hs, lr, appends.length); hs.getRange(lr + 1, 1, appends.length, HH.length).setValues(resafe_(appends)); }
}

/** Dữ liệu giá gửi về app: giá mới nhất + giá cuối mỗi tháng (36 tháng) + 45 ngày gần nhất */
function marketForClient_() {
  var latest = []; var at = '';
  try {
    var lm = latestMap_();
    Object.keys(lm).forEach(function (k) { var o = lm[k]; latest.push(o); if (String(o.updated_at) > at) at = String(o.updated_at); });
  } catch (e) { /* chưa có sheet */ }
  var hist = [];
  try {
    var hd = readSheet_(sheet_('MarketHistory', SYS.MarketHistory));
    var cut = Utilities.formatDate(new Date(Date.now() - 36 * 31 * 86400000), TZ, 'yyyy-MM-dd');
    var recent = Utilities.formatDate(new Date(Date.now() - 45 * 86400000), TZ, 'yyyy-MM-dd');
    var lastOfMonth = {};
    hd.rows.forEach(function (r) {
      var o = {}; hd.headers.forEach(function (h, i) { o[h] = cellOut_(r[i]); });
      o.date = String(o.date).slice(0, 10);
      if (!o.code || o.date < cut) return;
      if (o.date >= recent) hist.push(o);
      var k = o.code + '|' + o.date.slice(0, 7);
      if (!lastOfMonth[k] || lastOfMonth[k].date < o.date) lastOfMonth[k] = o;
    });
    Object.keys(lastOfMonth).forEach(function (k) { if (lastOfMonth[k].date < recent) hist.push(lastOfMonth[k]); });
  } catch (e) { /* chưa có sheet */ }
  return { latest: latest, history: hist, updated_at: at };
}

function refreshMarket_(req) {
  var cache = CacheService.getScriptCache();
  var codes = (Array.isArray(req.codes) ? req.codes : []).slice(0, 60).map(function (c) { return String(c).toUpperCase(); }).filter(function (c) { return CODE_RE.test(c); }).slice(0, 30);
  var key = 'mkt_' + codes.sort().join(',');
  if (cache.get('mkt_busy') || (cache.get(key) && !req.force)) return { ok: true, throttled: true, market: marketForClient_() };
  cache.put('mkt_busy', '1', 120);
  try {
    var r = updateMarketPrices(codes);
    cache.put(key, '1', 300);
    return { ok: true, result: r, market: marketForClient_() };
  } finally { cache.remove('mkt_busy'); }
}

/** Chạy tay trong trình soạn thảo để kiểm tra các nguồn giá (xem Nhật ký thực thi) */
function testMarketSources() {
  Logger.log(JSON.stringify(fetchFxGold_()));
  ['FPT', 'VNM', 'E1VFVN30'].forEach(function (c) { try { Logger.log(c + ' ' + JSON.stringify(fetchStock_(c))); } catch (e) { Logger.log(c + ' lỗi: ' + e.message); } });
}
