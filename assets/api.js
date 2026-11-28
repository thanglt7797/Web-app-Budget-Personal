/* api.js – lớp kết nối dữ liệu.
 *  - RemoteBackend: gọi /api/gas (Vercel) → Google Apps Script → Google Sheet. Nếu không có /api (chạy tĩnh) sẽ gọi thẳng link Apps Script.
 *  - LocalBackend: chế độ dùng thử, lưu ngay trên trình duyệt (localStorage).
 */
(function () {
  const CFG = Object.assign({ API_URL: '/api/gas' }, window.APP_CONFIG || {});
  const CONN_KEY = 'mbp_conn';
  const SESSION_KEY = 'mbp_session';

  // Link Google Apps Script KHÔNG nằm ở trình duyệt: chỉ cấu hình trong biến môi trường GAS_URL trên Vercel.
  // Chế độ dùng thử (lưu trên trình duyệt) chỉ dành cho phát triển: localStorage 'mbp_dev_local' = '1'.
  const DEV_LOCAL_KEY = 'mbp_dev_local';
  try { localStorage.removeItem(CONN_KEY); } catch (e) { /* bỏ qua */ }
  function getConn() {
    let dev = false; try { dev = localStorage.getItem(DEV_LOCAL_KEY) === '1'; } catch (e) { /* bỏ qua */ }
    return { mode: dev ? 'local' : 'remote' };
  }
  function setConn() { /* không còn cấu hình phía người dùng */ }

  class ApiError extends Error {
    constructor(msg, code) { super(msg); this.code = code; }
  }

  // ------------------------------------------------------------ Remote
  const MSG = {
    NO_GAS_URL: 'Máy chủ chưa được kết nối Google Sheet. Vui lòng thử lại sau.',
    BAD_GAS_URL: 'Máy chủ cấu hình chưa đúng. Vui lòng thử lại sau.',
    GAS_HTML: 'Máy chủ dữ liệu chưa sẵn sàng. Vui lòng thử lại sau.',
    PROXY_ERROR: 'Không kết nối được máy chủ dữ liệu. Vui lòng thử lại.',
  };
  const Remote = {
    name: 'remote',
    async call(payload) {
      let res = null;
      try {
        const r = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
        const ct = r.headers.get('content-type') || '';
        if (ct.includes('json')) res = await r.json();
      } catch (e) { /* mất mạng */ }
      if (!res) throw new ApiError('Không kết nối được máy chủ. Kiểm tra mạng và thử lại.', 'NETWORK');
      if (!res.ok) {
        if (MSG[res.code]) throw new ApiError(MSG[res.code], 'NO_SERVER');
        const msg = String(res.error || 'Lỗi không xác định');
        const pre = (msg.match(/^(AUTH|MUST_CHANGE):\s*/) || [])[1];
        throw new ApiError(msg.replace(/^(AUTH|MUST_CHANGE):\s*/, ''), pre || res.code || 'SERVER');
      }
      return res;
    },
  };

  // ------------------------------------------------------------ Local (dùng thử)
  const LDB = 'mbp_local_db';
  const ldb = () => { try { return JSON.parse(localStorage.getItem(LDB) || '') || { users: [], sessions: {}, data: {} }; } catch (e) { return { users: [], sessions: {}, data: {} }; } };
  const lsave = (d) => {
    try { localStorage.setItem(LDB, JSON.stringify(d)); } catch (e) { throw new ApiError('Bộ nhớ trình duyệt đã đầy.', 'QUOTA'); }
  };
  async function sha(s) {
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h);
  }
  const rid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
  const Local = {
    name: 'local',
    async call(p) {
      const d = ldb();
      const pub = (u) => ({ user_id: u.user_id, email: u.email, name: u.name, created_at: u.created_at });
      if (p.action === 'ping') return { ok: true, local: true };
      if (p.action === 'forgotPassword') throw new ApiError('Quên mật khẩu cần kết nối Google Sheet');
      if (p.action === 'register') {
        const email = String(p.email || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError('Email không hợp lệ');
        if (String(p.password || '').length < 6) throw new ApiError('Mật khẩu tối thiểu 6 ký tự');
        if (d.users.find((u) => u.email === email)) throw new ApiError('Email này đã được đăng ký');
        const salt = rid();
        const u = { user_id: 'u_' + rid().slice(0, 12), email, name: p.name || email.split('@')[0], salt, pass_hash: await sha(salt + p.password), created_at: new Date().toISOString() };
        d.users.push(u); const token = rid() + rid(); d.sessions[token] = u.user_id; d.data[u.user_id] = {}; lsave(d);
        return { ok: true, token, user: pub(u), isNew: true };
      }
      if (p.action === 'login') {
        const email = String(p.email || '').trim().toLowerCase();
        const u = d.users.find((x) => x.email === email);
        if (!u || (await sha(u.salt + p.password)) !== u.pass_hash) throw new ApiError('Email hoặc mật khẩu không đúng');
        const token = rid() + rid(); d.sessions[token] = u.user_id; lsave(d);
        return { ok: true, token, user: pub(u) };
      }
      const uid = d.sessions[p.token];
      if (!uid) throw new ApiError('Phiên đăng nhập hết hạn, vui lòng đăng nhập lại', 'AUTH');
      const me = d.users.find((u) => u.user_id === uid);
      const store = d.data[uid] = d.data[uid] || {};
      const tbl = (t) => { if (!window.Schema.TABLES[t]) throw new ApiError('Bảng không tồn tại: ' + t); return (store[t] = store[t] || []); };
      const upsert = (t, rows) => { const arr = tbl(t); const pos = {}; arr.forEach((r, i) => { pos[r.id] = i; }); rows.forEach((r) => { const o = {}; window.Schema.TABLES[t].forEach((c) => { o[c] = r[c] === undefined ? '' : r[c]; }); if (pos[r.id] !== undefined) arr[pos[r.id]] = o; else { pos[r.id] = arr.length; arr.push(o); } }); return rows.length; };
      const remove = (t, ids) => { const s = new Set(ids.map(String)); const arr = tbl(t); const keep = arr.filter((r) => !s.has(String(r.id))); store[t] = keep; return arr.length - keep.length; };
      const replace = (t, rows) => { tbl(t); store[t] = []; return upsert(t, rows); };
      let out;
      switch (p.action) {
        case 'logout': delete d.sessions[p.token]; out = { ok: true }; break;
        case 'me': out = { ok: true, user: pub(me) }; break;
        case 'load': { const tables = {}; Object.keys(window.Schema.TABLES).forEach((t) => { tables[t] = (store[t] || []).map((r) => Object.assign({}, r)); }); out = { ok: true, tables, user: pub(me) }; break; }
        case 'save': out = { ok: true, saved: upsert(p.table, p.rows || []) }; break;
        case 'remove': out = { ok: true, removed: remove(p.table, p.ids || []) }; break;
        case 'replace': out = { ok: true, saved: replace(p.table, p.rows || []) }; break;
        case 'batch': out = { ok: true, results: (p.ops || []).map((op) => (op.op === 'save' ? upsert(op.table, op.rows || []) : op.op === 'remove' ? remove(op.table, op.ids || []) : replace(op.table, op.rows || []))) }; break;
        case 'changePassword':
          if ((await sha(me.salt + p.oldPassword)) !== me.pass_hash) throw new ApiError('Mật khẩu hiện tại không đúng');
          if (String(p.newPassword || '').length < 6) throw new ApiError('Mật khẩu mới tối thiểu 6 ký tự');
          me.salt = rid(); me.pass_hash = await sha(me.salt + p.newPassword); out = { ok: true }; break;
        case 'deleteAllData': d.data[uid] = {}; out = { ok: true }; break;
        case 'setNewPassword': throw new ApiError('Không hỗ trợ ở chế độ phát triển');
        case 'deleteAccount':
          if ((await sha(me.salt + p.password)) !== me.pass_hash) throw new ApiError('Mật khẩu không đúng');
          d.users = d.users.filter((u) => u.user_id !== uid); delete d.data[uid];
          Object.keys(d.sessions).forEach((k) => { if (d.sessions[k] === uid) delete d.sessions[k]; }); out = { ok: true }; break;
        default: throw new ApiError('Hành động không hỗ trợ: ' + p.action);
      }
      lsave(d);
      return out;
    },
  };

  // ------------------------------------------------------------ API công khai
  const API = {
    CFG, ApiError, getConn, setConn,
    backend() { return getConn().mode === 'local' ? Local : Remote; },
    session() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; } },
    setSession(s) { if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY); },
    async call(action, params) {
      const s = API.session();
      const payload = Object.assign({ action, token: s ? s.token : '' }, params || {});
      return API.backend().call(payload);
    },
    async register(email, password, name) { const r = await API.call('register', { email, password, name }); API.setSession({ token: r.token, user: r.user, mode: getConn().mode }); return r; },
    async login(email, password) { const r = await API.call('login', { email, password }); API.setSession({ token: r.token, user: r.user, mode: getConn().mode, mustChange: !!r.mustChangePassword }); return r; },
    forgotPassword(email) { return API.call('forgotPassword', { email }); },
    async setNewPassword(newPassword) { const r = await API.call('setNewPassword', { newPassword }); API.setSession(Object.assign(API.session() || {}, { mustChange: false })); return r; },
    markMustChange() { API.setSession(Object.assign(API.session() || {}, { mustChange: true })); },
    async logout() { try { await API.call('logout'); } catch (e) { /* bỏ qua */ } API.setSession(null); },
    load() { return API.call('load'); },
    save(table, rows) { return API.call('save', { table, rows }); },
    remove(table, ids) { return API.call('remove', { table, ids }); },
    replace(table, rows) { return API.call('replace', { table, rows }); },
    batch(ops) { return API.call('batch', { ops }); },
    async ping() { return API.backend().call({ action: 'ping' }); },
  };
  window.API = API;
})();
