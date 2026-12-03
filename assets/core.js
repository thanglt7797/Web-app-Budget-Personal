/* core.js – trạng thái, đồng bộ dữ liệu, định dạng, router, bottom sheet, form dùng chung */
(function () {
  const E = window.Engine;
  const App = (window.App = {
    state: { session: null, tables: null, model: null, loading: false, syncing: 0, syncErr: '', queue: [] },
    ui: JSON.parse(localStorage.getItem('mbp_ui') || '{}'),
    views: {}, actions: {}, after: [],
  });
  App.ui = Object.assign({ unit: 1e6, budgetMonth: '', budgetView: 'month', cfOpen: {}, planTab: 'salary', assetTab: 'card', txFilter: {}, ovOpen: {} }, App.ui);
  App.saveUI = () => localStorage.setItem('mbp_ui', JSON.stringify(App.ui));

  // ================================================================ định dạng
  const nf0 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => (n === '' || n === null || n === undefined || isNaN(n) ? '' : nf0.format(Math.round(n) === 0 ? 0 : Math.round(n)));
  const compact = (n) => {
    if (n === '' || n === null || n === undefined || isNaN(n)) return '';
    const a = Math.abs(n);
    if (a >= 1e9) return nf2.format(n / 1e9) + ' tỷ';
    if (a >= 1e6) return nf1.format(n / 1e6) + ' tr';
    if (a >= 1e3) return nf0.format(n / 1e3) + 'k';
    return nf0.format(n);
  };
  const unitFmt = (n) => {
    if (n === '' || n === null || n === undefined || isNaN(n)) return '';
    const u = App.ui.unit || 1;
    if (u === 1) return money(n);
    const v = n / u;
    if (Math.abs(v) < 0.05 && u === 1e6) return Math.abs(n) < 0.5 ? '–' : nf2.format(v);
    return u === 1e6 ? nf1.format(v) : nf0.format(v);
  };
  const unitName = () => ({ 1: 'đồng', 1000: 'nghìn đồng', 1000000: 'triệu đồng' }[App.ui.unit] || 'đồng');
  const pct = (x, d = 1) => (x === '' || x === null || x === undefined || isNaN(x) ? '' : (x * 100).toLocaleString('vi-VN', { maximumFractionDigits: d }) + '%');
  const sgnCls = (n) => (n > 0.5 ? 'pos' : n < -0.5 ? 'neg' : '');
  const mLabel = (mk) => (mk ? 'T' + Number(mk.slice(5, 7)) + '/' + mk.slice(0, 4) : '');
  const mShort = (mk) => (mk ? 'T' + Number(mk.slice(5, 7)) : '');
  const dLabel = (d) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '');
  const uid = (p) => (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  // nhập số tiền: chấp nhận 1.500.000 | 1,5tr | 200k*30 | =-55000-103000
  const parseMoney = (s) => {
    if (typeof s === 'number') return s;
    let t = String(s || '').trim();
    if (!t) return 0;
    t = t.replace(/\s/g, '').replace(/(\d)\.(?=\d{3}(\D|$))/g, '$1');
    t = t.replace(/(\d),(\d)/g, '$1.$2');
    return E.evalExpr(t);
  };
  const parseNum = (s) => { if (typeof s === 'number') return s; const t = String(s || '').trim().replace(/\s/g, '').replace(/,/g, '.'); return t ? E.evalExpr(t) : 0; };
  Object.assign(App, { parseNum, esc, money, compact, unitFmt, unitName, pct, sgnCls, mLabel, mShort, dLabel, uid, parseMoney });

  // ================================================================ biểu tượng
  const P = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    flow: '<path d="M3 17l5-5 4 4 8-8M14 8h6v6"/>',
    plan: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
    wallet: '<path d="M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l12-4 2 4M16 13h2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a9.9 9.9 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 21h16"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0M16 4a3.5 3.5 0 0 1 0 7M22 20a7 7 0 0 0-5-6.7"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .9-3 2s1.2 1.7 3 2 3 .9 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>',
  };
  App.icon = (n) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[n] || '') + '</svg>';
  App.logo = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="13" fill="#15233f"/><path d="M11 33h26" stroke="#b5862a" stroke-width="3" stroke-linecap="round"/><path d="M14 28v-6M21 28V15M28 28v-9M35 28V11" stroke="#f2f5f3" stroke-width="4" stroke-linecap="round"/></svg>';

  // ================================================================ toast / sheet
  let toastTimer = null;
  App.toast = (msg, err) => {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.toggle('err', !!err); t.style.display = 'block';
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.style.display = 'none'; }, err ? 4200 : 2200);
  };
  App.sheet = (html, onMount) => {
    App.closeSheet(true);
    const back = document.createElement('div'); back.className = 'sheet-back';
    const sh = document.createElement('div'); sh.className = 'sheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
    sh.innerHTML = '<div class="grab"></div>' + html;
    back.addEventListener('click', () => App.closeSheet());
    document.body.append(back, sh);
    requestAnimationFrame(() => { back.classList.add('show'); sh.classList.add('show'); });
    document.body.style.overflow = 'hidden';
    if (onMount) onMount(sh);
    return sh;
  };
  App.closeSheet = (instant) => {
    const sh = document.querySelector('.sheet'); const back = document.querySelector('.sheet-back');
    if (!sh) return;
    document.body.style.overflow = '';
    if (instant) { sh.remove(); back && back.remove(); return; }
    sh.classList.remove('show'); back && back.classList.remove('show');
    setTimeout(() => { sh.remove(); back && back.remove(); }, 220);
  };
  App.confirm = (msg, okLabel) => new Promise((resolve) => {
    App.sheet(`<h3>${esc(msg)}</h3><div class="btns"><button class="btn" data-c="0">Hủy</button><button class="btn danger" data-c="1">${esc(okLabel || 'Xóa')}</button></div>`, (sh) => {
      sh.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { App.closeSheet(); resolve(b.dataset.c === '1'); }));
    });
  });

  // ================================================================ form dùng chung
  // field: {k,label,type:text|money|pct|num|select|date|month|textarea|check, options:[[v,l]], hint, half}
  App.fieldHtml = (f, val) => {
    const id = 'f_' + f.k;
    const v = val === undefined || val === null ? '' : val;
    let inner = '';
    if (f.type === 'select') {
      inner = `<select class="input" id="${id}" name="${f.k}">${(f.options || []).map((o) => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(ov)}" ${String(ov) === String(v) ? 'selected' : ''}>${esc(ol)}</option>`; }).join('')}</select>`;
    } else if (f.type === 'textarea') {
      inner = `<textarea class="input" id="${id}" name="${f.k}" rows="2">${esc(v)}</textarea>`;
    } else if (f.type === 'check') {
      return `<label class="switch"><span>${esc(f.label)}</span><input type="checkbox" name="${f.k}" ${v ? 'checked' : ''}></label>`;
    } else {
      const t = f.type === 'date' ? 'date' : f.type === 'month' ? 'month' : f.type === 'password' ? 'password' : 'text';
      let shown = v;
      if (f.type === 'money' && v !== '') shown = typeof v === 'number' ? money(v) : v;
      if (f.type === 'pct' && v !== '') shown = typeof v === 'number' ? +(v * 100).toFixed(6) : v;
      const im = f.type === 'money' || f.type === 'pct' || f.type === 'num' ? 'inputmode="decimal"' : '';
      inner = `<input class="input" id="${id}" name="${f.k}" type="${t}" ${im} value="${esc(shown)}" ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''} autocomplete="${f.ac || 'off'}" ${f.list ? `list="${f.list}"` : ''}>`;
      if (t === 'password') inner = App.pwWrap(inner);
    }
    return `<label class="field" ${f.half ? 'data-half' : ''}><span>${esc(f.label)}${f.type === 'pct' ? ' (%)' : ''}</span>${inner}${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ''}</label>`;
  };
  App.readForm = (root, fields) => {
    const o = {};
    fields.forEach((f) => {
      const el = root.querySelector(`[name="${f.k}"]`);
      if (!el) return;
      if (f.type === 'check') { o[f.k] = el.checked; return; }
      const s = el.value;
      if (f.type === 'money') { o[f.k] = s.trim() === '' ? '' : parseMoney(s); }
      else if (f.type === 'num') { o[f.k] = s.trim() === '' ? '' : parseNum(s); }
      else if (f.type === 'pct') { o[f.k] = s.trim() === '' ? '' : parseNum(s) / 100; }
      else o[f.k] = s;
    });
    return o;
  };
  // ô mật khẩu có nút hiện / ẩn (để thấy trình duyệt đã tự điền gì)
  App.pwWrap = (input) => `<div class="pw-wrap">${input}<button type="button" class="pw-eye" data-pw-eye aria-label="Hiện mật khẩu" title="Hiện / ẩn mật khẩu">${App.icon('eye')}</button></div>`;
  // ô tên đăng nhập ẩn để trình quản lý mật khẩu (iPhone, Chrome) lưu mật khẩu mới đúng tài khoản
  App.userHidden = (email) => `<input class="sr-only" type="email" name="username" autocomplete="username" value="${esc(email || '')}" tabindex="-1" aria-hidden="true" readonly>`;
  if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-pw-eye]'); if (!b) return;
    const inp = b.parentNode.querySelector('input'); const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password'; b.innerHTML = App.icon(show ? 'eyeOff' : 'eye'); b.setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
  });
  // Sau khi đổi mật khẩu: đăng nhập thử bằng mật khẩu mới để chắc chắn máy chủ đã lưu, rồi dùng phiên mới
  App.verifyNewPassword = async (email, pw) => {
    try {
      const r = await API.call('login', { email, password: pw });
      if (!r || !r.token) return false;
      try { await API.call('logout'); } catch (e) { /* phiên cũ */ }
      API.setSession(Object.assign(API.session() || {}, { token: r.token, mustChange: false }));
      App.state.session = API.session();
      try { if (window.PasswordCredential && navigator.credentials) await navigator.credentials.store(new window.PasswordCredential({ id: email, password: pw })); } catch (e) { /* trình duyệt không hỗ trợ */ }
      return true;
    } catch (e) { return false; }
  };
  App.formSheet = ({ title, fields, values, onSave, onDelete, extra, saveLabel }) => {
    const v = values || {};
    const html = `<h3>${esc(title)}<button class="icon-btn" data-close aria-label="Đóng">${App.icon('x')}</button></h3>
      <form class="fs">${fields.map((f) => App.fieldHtml(f, v[f.k])).join('')}${extra || ''}
      <div class="err-box hidden"></div>
      <div class="btns">${onDelete ? '<button type="button" class="btn danger" data-del>Xóa</button>' : ''}<button type="submit" class="btn pri">${esc(saveLabel || 'Lưu')}</button></div></form>`;
    App.sheet(html, (sh) => {
      sh.querySelector('[data-close]').addEventListener('click', () => App.closeSheet());
      const form = sh.querySelector('form');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = App.readForm(form, fields);
        const bad = fields.find((f) => (f.type === 'money' || f.type === 'num' || f.type === 'pct') && typeof data[f.k] === 'number' && isNaN(data[f.k]));
        const eb = form.querySelector('.err-box');
        if (bad) { eb.textContent = 'Giá trị "' + bad.label + '" không hợp lệ'; eb.classList.remove('hidden'); return; }
        const req = fields.find((f) => f.required && (data[f.k] === '' || data[f.k] === undefined));
        if (req) { eb.textContent = 'Vui lòng nhập "' + req.label + '"'; eb.classList.remove('hidden'); return; }
        const r = await onSave(data, form);
        if (typeof r === 'string') { eb.textContent = r; eb.classList.remove('hidden'); return; }
        if (r !== false) App.closeSheet();
      });
      sh.querySelectorAll('[data-fill-field]').forEach((b) => b.addEventListener('click', () => { const f = form.elements[b.dataset.fillField]; if (f) f.value = App.money(+b.dataset.fill); }));
      if (onDelete) sh.querySelector('[data-del]').addEventListener('click', async () => { if (await App.confirm('Xóa mục này?')) { onDelete(); } });
    });
  };

  // ================================================================ dữ liệu & đồng bộ
  const T = () => App.state.tables;
  App.rows = (t) => (T() && T()[t]) || [];
  App.setting = (k) => { const r = App.rows('Settings').find((x) => x.id === k); if (!r) return {}; try { return JSON.parse(r.value); } catch (e) { return {}; } };
  App.marketRows = () => {
    const mk = App.state.market || {};
    return (mk.history || []).concat(mk.latest || []).filter((r) => r && r.code && r.date);
  };
  // ---- năm tài chính đang xem (T1–T12). Mặc định: năm hiện tại.
  const thisYear = () => new Date().getFullYear();
  App.viewYear = () => +App.ui.year || thisYear();
  App.yearRange = () => {
    const ys = (T() && T().Transactions || []).map((t) => +String(t.date).slice(0, 4)).filter((y) => y > 1990);
    const g = App.setting('general'); if (g.startMonth) ys.push(+g.startMonth.slice(0, 4));
    return { min: Math.min(thisYear(), ...ys), max: thisYear() + 1 };
  };
  const withYear = (y) => {
    const tables = Object.assign({}, T());
    const g = App.setting('general');
    const from = `${y}-01`, to = `${y}-12`;
    const inY = (mk) => mk && mk >= from && mk <= to;
    const ng = Object.assign({}, g, { startMonth: from, horizon: 12, viewFrom: inY(g.viewFrom) ? g.viewFrom : from, viewTo: inY(g.viewTo) ? g.viewTo : to });
    tables.Settings = (tables.Settings || []).filter((r) => r.id !== 'general').concat([{ id: 'general', value: JSON.stringify(ng) }]);
    tables.Market = App.marketRows();
    return tables;
  };
  App.recompute = () => {
    const t0 = performance.now();
    const y = App.viewYear();
    App.state.model = E.compute(withYear(y));
    // năm đang xem không chứa tháng báo cáo (năm cũ / năm sau): tính thêm năm hiện tại cho số dư, chỉ số hiện tại
    const rm = App.state.model.reportMonth;
    App.state.modelNow = App.state.model.months.includes(rm) ? null : E.compute(withYear(+rm.slice(0, 4)));
    App.state.computeMs = Math.round(performance.now() - t0);
  };
  App.modelForYear = (y) => E.compute(withYear(y));
  App.setYear = (y) => { const r = App.yearRange(); App.ui.year = Math.max(r.min, Math.min(r.max, y)); App.saveUI(); App.recompute(); App.render(); };
  App.nowMonth = () => (App.state.modelNow || App.state.model).reportMonth;
  App.fcNote = (m) => {
    const F = m.budget.forecast || {}; const now = App.nowMonth(); const last = m.months[m.months.length - 1];
    if (last < now) return `<div class="fc-note">Năm ${last.slice(0, 4)} đã qua: toàn bộ là <b>số thực tế</b>.</div>`;
    const how = F.method === 'avg3' ? `trung bình thực tế ${F.months.length} tháng gần nhất (${F.months.slice().reverse().map(mShort).join(', ')})` : 'ngân sách đã lập';
    const warn = F.requested === 'avg3' && F.method !== 'avg3' ? ' (chưa đủ dữ liệu thực tế nên tạm theo ngân sách)' : '';
    return `<div class="fc-note">Các tháng tới dự báo theo <b>${how}</b>${warn}. <button type="button" class="linkbtn" data-act="fcMethod">Đổi</button></div>`;
  };
  App.yearNav = () => {
    const y = App.viewYear(); const r = App.yearRange();
    return `<div class="yearnav" role="group" aria-label="Năm tài chính"><button type="button" data-act="yearPrev" ${y <= r.min ? 'disabled' : ''} aria-label="Năm trước">‹</button><b>${y}</b><button type="button" data-act="yearNext" ${y >= r.max ? 'disabled' : ''} aria-label="Năm sau">›</button></div>`;
  };
  const cacheKey = () => 'mbp_cache_' + (App.state.session ? App.state.session.user.user_id : '');
  const persist = () => {
    try {
      localStorage.setItem(cacheKey(), JSON.stringify({ tables: T(), market: App.state.market || null, at: Date.now() }));
      localStorage.setItem(cacheKey() + '_q', JSON.stringify(App.state.queue));
    } catch (e) { /* bộ nhớ đầy – bỏ qua cache */ }
  };
  function applyLocal(op) {
    const tb = T();
    if (!tb[op.table]) tb[op.table] = [];
    if (op.op === 'save') {
      const pos = {}; tb[op.table].forEach((r, i) => { pos[r.id] = i; });
      op.rows.forEach((r) => { if (pos[r.id] !== undefined) tb[op.table][pos[r.id]] = Object.assign({}, tb[op.table][pos[r.id]], r); else { pos[r.id] = tb[op.table].length; tb[op.table].push(Object.assign({}, r)); } });
    } else if (op.op === 'remove') {
      const s = new Set(op.ids.map(String)); tb[op.table] = tb[op.table].filter((r) => !s.has(String(r.id)));
    } else if (op.op === 'replace') {
      tb[op.table] = op.rows.map((r) => Object.assign({}, r));
    }
  }
  // ghi dữ liệu: cập nhật ngay trên máy, đồng bộ lên Google Sheet ở nền
  App.commit = (ops, opts) => {
    ops = (Array.isArray(ops) ? ops : [ops]).filter((o) => o && ((o.rows && o.rows.length) || (o.ids && o.ids.length) || o.op === 'replace'));
    if (!ops.length) return;
    ops.forEach((op) => {
      if (op.rows) op.rows = op.rows.map((r) => { const o = {}; (window.Schema.TABLES[op.table] || Object.keys(r)).forEach((c) => { o[c] = r[c] === undefined ? '' : r[c]; }); return o; });
      applyLocal(op);
      App.state.queue.push(op);
    });
    App.recompute(); persist();
    if (!opts || opts.render !== false) App.render();
    App.flush();
  };
  App.save = (table, rows, opts) => App.commit({ op: 'save', table, rows: Array.isArray(rows) ? rows : [rows] }, opts);
  App.remove = (table, ids, opts) => App.commit({ op: 'remove', table, ids: Array.isArray(ids) ? ids : [ids] }, opts);
  App.saveSetting = (key, patch) => {
    const cur = App.setting(key);
    App.save('Settings', { id: key, value: JSON.stringify(Object.assign({}, cur, patch)) });
  };
  let flushing = false;
  App.flush = async () => {
    if (flushing) return;
    flushing = true;
    try {
      while (App.state.queue.length) {
        // gộp các thao tác liên tiếp thành 1 lệnh batch (tối đa 20)
        const ops = App.state.queue.slice(0, 20);
        App.state.syncing = 1; App.state.syncErr = ''; App.paintSync();
        await API.batch(App.state.failCount ? ops.slice(0, 1) : ops);
        App.state.queue.splice(0, App.state.failCount ? 1 : ops.length);
        App.state.failCount = 0;
        persist();
      }
      App.state.syncing = 0; App.paintSync();
    } catch (e) {
      App.state.syncing = 0; App.state.syncErr = e.message; App.paintSync();
      if (e.code === 'AUTH') { App.toast('Phiên đăng nhập hết hạn, vui lòng đăng nhập lại', true); App.logout(true); }
      else if (e.code === 'MUST_CHANGE') { API.markMustChange(); App.state.session = API.session(); App.render(); }
      else if (e.code === 'SERVER' && (App.state.failCount = (App.state.failCount || 0) + 1) >= 3) {
        // máy chủ từ chối cùng một thay đổi 3 lần: bỏ thay đổi đó để không chặn các thay đổi sau
        const bad = App.state.queue.shift(); App.state.failCount = 0; persist();
        App.toast('Máy chủ từ chối 1 thay đổi (' + (bad && bad.table) + '): ' + e.message + '. Đã bỏ qua và tải lại dữ liệu.', true);
        App.loadData();
      } else App.toast('Chưa lưu được dữ liệu: ' + e.message + '. Chạm chấm đỏ để thử lại.', true);
    } finally { flushing = false; }
  };
  App.paintSync = () => {
    document.querySelectorAll('.sync').forEach((d) => {
      d.classList.toggle('busy', !!App.state.syncing); d.classList.toggle('err', !App.state.syncing && !!App.state.syncErr);
      d.title = App.state.syncing ? 'Đang lưu…' : App.state.syncErr ? 'Lỗi đồng bộ – chạm để thử lại' : App.state.queue.length ? 'Đang chờ lưu' : 'Đã lưu';
    });
  };

  // ================================================================ tự đăng xuất khi không dùng 45 phút
  App.IDLE_MS = 45 * 60 * 1000;
  const IDLE_KEY = 'mbp_last_active';
  App.touchActive = (force) => {
    const now = Date.now(); App.state.lastActive = now;
    try { if (force || now - (+localStorage.getItem(IDLE_KEY) || 0) > 15000) localStorage.setItem(IDLE_KEY, String(now)); } catch (e) { /* bỏ qua */ }
  };
  const lastActive = () => { let v = 0; try { v = +localStorage.getItem(IDLE_KEY) || 0; } catch (e) { /* bỏ qua */ } return Math.max(v, App.state.lastActive || 0); };
  App.idleExpired = () => { const l = lastActive(); return !!l && Date.now() - l >= App.IDLE_MS; };
  let idleBusy = false;
  App.checkIdle = async () => {
    if (idleBusy || !App.state.session || !App.idleExpired()) return false;
    idleBusy = true;
    try {
      if (!App.state.queue.length) { try { const q = JSON.parse(localStorage.getItem(cacheKey() + '_q') || '[]'); if (Array.isArray(q) && q.length) App.state.queue = q; } catch (e) { /* bỏ qua */ } }
      if (App.state.queue.length) { try { await App.flush(); } catch (e) { /* vẫn giữ thay đổi chờ lưu trên máy */ } }
      await App.logout();
      try { localStorage.removeItem(IDLE_KEY); } catch (e) { /* bỏ qua */ }
      App.state.lastActive = 0;
      App.toast('Bạn đã được đăng xuất sau 45 phút không sử dụng. Vui lòng đăng nhập lại.');
    } finally { idleBusy = false; }
    return true;
  };
  if (typeof window !== 'undefined' && window.addEventListener) {
    ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach((ev) => window.addEventListener(ev, () => { if (App.state.session && !App.idleExpired()) App.touchActive(); }, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') App.checkIdle(); });
    window.addEventListener('focus', () => App.checkIdle());
    window.addEventListener('pageshow', () => App.checkIdle());
    setInterval(() => App.checkIdle(), 30000);
  }

  App.loadData = async () => {
    App.touchActive(true);
    if (App.state.session && App.state.session.mustChange) { App.render(); return; }
    App.state.loading = true; App.render();
    const s = App.state.session;
    // hiển thị ngay dữ liệu lưu tạm (nếu có) rồi tải bản mới
    try {
      const c = JSON.parse(localStorage.getItem(cacheKey()) || 'null');
      const q = JSON.parse(localStorage.getItem(cacheKey() + '_q') || '[]');
      if (c && c.tables) { App.state.tables = c.tables; App.state.market = c.market || null; App.state.queue = q; App.recompute(); App.state.loading = false; App.render(); }
    } catch (e) { /* bỏ qua */ }
    try {
      const r = await API.load();
      const pending = App.state.queue.slice();
      App.state.tables = r.tables;
      App.state.noDeposits = !Object.prototype.hasOwnProperty.call(r.tables, 'Deposits');
      App.state.serverVersion = r.version || (App.state.noDeposits ? '1.3.0' : '1.4.0');
      if (r.market) App.state.market = r.market;
      App.state.loadedAt = Date.now();
      Object.keys(window.Schema.TABLES).forEach((t) => { if (!App.state.tables[t]) App.state.tables[t] = []; });
      pending.forEach(applyLocal);
      if (r.user) { s.user = r.user; API.setSession(Object.assign(API.session() || {}, { user: r.user })); }
      App.recompute(); persist();
      App.state.loading = false; App.render();
      if (pending.length) App.flush();
      App.autoRefreshMarket();
    } catch (e) {
      App.state.loading = false;
      if (e.code === 'AUTH') { App.logout(true); App.toast(e.message, true); return; }
      if (e.code === 'MUST_CHANGE') { API.markMustChange(); App.state.session = API.session(); App.state.tables = null; App.render(); return; }
      if (!App.state.tables) { App.state.loadErr = e.message; }
      else App.toast('Đang dùng dữ liệu lưu tạm trên máy: ' + e.message, true);
      App.render();
    }
  };
  // ---- giá thị trường (USD chợ đen, vàng, cổ phiếu) – lấy từ Google Apps Script
  App.autoCodes = () => App.rows('Instruments').filter((i) => E.isAuto(i.auto_price) && (i.kind || E.guessKind(i)) === 'stock').map((i) => String(i.code).toUpperCase());
  App.refreshMarket = async (manual) => {
    if (API.getConn().mode === 'local') { if (manual) App.toast('Cập nhật giá tự động chỉ chạy khi lưu dữ liệu trên Google Sheet', true); return; }
    if (App.state.marketBusy) return;
    App.state.marketBusy = true; App.render();
    try {
      const r = await API.call('refreshMarket', { codes: App.autoCodes(), force: !!manual });
      if (r.market) App.state.market = r.market;
      App.recompute(); persist();
      if (manual) {
        const errs = (r.result && r.result.errors) || [];
        App.toast(r.throttled ? 'Giá vừa được cập nhật, dùng bản mới nhất' : errs.length ? 'Đã cập nhật, ' + errs.length + ' mã chưa lấy được giá' : 'Đã cập nhật giá mới nhất', errs.length > 0);
      }
    } catch (e) { if (manual) App.toast('Chưa cập nhật được giá: ' + e.message, true); }
    finally { App.state.marketBusy = false; App.render(); }
  };
  App.autoRefreshMarket = () => {
    const mk = App.state.market; const at = mk && mk.updated_at ? Date.parse(mk.updated_at) : 0;
    const need = App.rows('Instruments').some((i) => E.isAuto(i.auto_price));
    const missing = App.autoCodes().some((c) => !(mk && (mk.latest || []).some((r) => r.code === c)));
    if (need && (Date.now() - at > 20 * 3600 * 1000 || missing)) App.refreshMarket(false);
  };
  // quay lại app sau một lúc: tải lại dữ liệu (đồng bộ thay đổi từ thiết bị khác)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && App.state.session && App.state.tables && !App.state.queue.length && Date.now() - (App.state.loadedAt || 0) > 5 * 60 * 1000 && !document.querySelector('.sheet')) App.loadData();
  });

  App.logout = async (silent) => {
    if (!silent) {
      await API.logout();
      // đăng xuất chủ động: xóa dữ liệu lưu tạm trên máy (nếu không còn thay đổi chờ lưu)
      if (!App.state.queue.length) { try { localStorage.removeItem(cacheKey()); localStorage.removeItem(cacheKey() + '_q'); } catch (e) { /* bỏ qua */ } }
    } else API.setSession(null);
    App.state.session = null; App.state.tables = null; App.state.model = null; App.state.queue = []; App.state.market = null;
    location.hash = '';
    if (App.resetAuth) App.resetAuth();
    App.render();
  };

  // ================================================================ khởi tạo dữ liệu
  // Các tài khoản gợi ý cho tài khoản mới: [tên, nhóm tài sản, vai trò]
  App.DEFAULT_ACCOUNTS = [
    ['Tài khoản chi tiêu', 'Tiền & thanh toán', 'main'], ['Tài khoản nhận lương', 'Tiền & thanh toán', 'other'], ['Tiền mặt', 'Tiền & thanh toán', 'other'],
    ['Ví điện tử', 'Tiết kiệm & tích lũy', 'other'], ['Tài khoản tiết kiệm', 'Tiết kiệm & tích lũy', 'savings'], ['Tài khoản vàng', 'Vàng', 'gold'],
    ['Tài khoản chứng khoán', 'Cổ phiếu & quỹ', 'stock'], ['Tài khoản ngoại tệ (USD)', 'Ngoại tệ', 'fx'], ['Ví trả sau', 'Nợ thẻ & trả sau', 'paylater'], ['Thẻ tín dụng', 'Nợ thẻ & trả sau', 'card'],
  ];
  App.accountRow = (a, i) => ({ id: a.id || 'acc' + (i + 1), name: a.name, asset_class: a.asset_class, valuation: E.INVEST_CLASSES.includes(a.asset_class) ? 'Giá thị trường' : 'Số dư',
    opening_balance: +a.opening_balance || 0, note: a.note || '', credit_limit: +a.credit_limit || 0, interest_rate: a.interest_rate !== undefined && a.interest_rate !== '' ? +a.interest_rate : (a.role === 'savings' ? 0.04 : 0),
    sort: i + 1, role: a.role || 'other', bank_balance: '' });
  App.incomeRows = (fromYear, toYear, inc) => {
    const out = []; for (let y = fromYear; y <= toYear; y++) out.push({ id: String(y), year: y, gross_main: +inc.gross_main || 0, ins_pct: inc.ins_pct === '' || inc.ins_pct === undefined ? 1 : +inc.ins_pct,
      gross_side: +inc.gross_side || 0, bonus_main_months: +inc.bonus_main_months || 0, bonus_side_months: +inc.bonus_side_months || 0, dependents: +inc.dependents || 0 });
    return out;
  };
  App.budgetRows = (months, spend) => {
    const out = [];
    Object.keys(spend || {}).forEach((item) => { const v = +spend[item] || 0; months.forEach((mk) => out.push({ id: item + '|' + mk, item, month: mk, amount: v ? -Math.abs(v) : 0 })); });
    return out;
  };
  /** Dữ liệu khởi tạo cho tài khoản mới. opts (tuỳ chọn) đến từ trình thiết lập nhanh. */
  App.seedOps = (startMonth, opts) => {
    opts = opts || {};
    const D = window.DEFAULTS;
    const horizon = Math.min(36, Math.max(6, +opts.horizon || 16));
    const y0 = Number(startMonth.slice(0, 4));
    const cats = D.categories.map((c, i) => ({ id: 'cat' + (i + 1), group: c[0], item: c[1], class: c[2], direction: c[3], sort: i + 1, budget_rule: c[4], le_rule: c[5] }));
    const accIn = opts.accounts || App.DEFAULT_ACCOUNTS.map(([name, asset_class, role]) => ({ name, asset_class, role }));
    const acc = accIn.map((a, i) => App.accountRow(a, i));
    const endYear = Number(E.mkAdd(startMonth, horizon - 1).slice(0, 4));
    const ip = App.incomeRows(y0, Math.max(y0 + 16, endYear), opts.income || {});
    const lt = []; for (let y = endYear + 1; y <= endYear + 15; y++) lt.push({ id: String(y), year: y });
    const infl = D.inflation.map((r) => ({ id: String(r[0]), year: r[0], coef: r[1] }));
    const settings = [
      { id: 'general', value: JSON.stringify({ startMonth, horizon, reportMonth: '', viewFrom: startMonth, viewTo: E.mkAdd(startMonth, horizon - 1), balanceAsOf: '' }) },
      { id: 'longTerm', value: JSON.stringify(Object.assign({}, E.DEFAULT_SETTINGS.longTerm, { target: 0, birthYear: +opts.birthYear || 1995 })) },
    ];
    if (opts.saving) settings.push({ id: 'saving', value: JSON.stringify(Object.assign({}, E.DEFAULT_SETTINGS.saving, opts.saving)) });
    if (opts.payroll) settings.push({ id: 'payroll', value: JSON.stringify(Object.assign({}, E.DEFAULT_SETTINGS.payroll, opts.payroll)) });
    const ins = [];
    const has = (cls) => acc.some((a) => a.asset_class === cls);
    const accOf = (cls) => (acc.find((a) => a.asset_class === cls) || {}).name || '';
    if (opts.trackUsd !== false && has('Ngoại tệ')) ins.push({ id: 'USD', code: 'USD', name: 'Đô la Mỹ (giá chợ đen)', asset_class: 'Ngoại tệ', account: accOf('Ngoại tệ'), unit: 'USD', kind: 'fx', auto_price: 1 });
    if (opts.trackGold !== false && has('Vàng')) ins.push({ id: 'SJC', code: 'SJC', name: 'Vàng miếng SJC', asset_class: 'Vàng', account: accOf('Vàng'), unit: 'chỉ', kind: 'gold', auto_price: 1 });
    const months = []; for (let i = 0; i < horizon; i++) months.push(E.mkAdd(startMonth, i));
    const ops = [
      { op: 'replace', table: 'Categories', rows: cats }, { op: 'replace', table: 'Accounts', rows: acc }, { op: 'replace', table: 'IncomePlan', rows: ip },
      { op: 'replace', table: 'LongTerm', rows: lt }, { op: 'replace', table: 'InflationCoef', rows: infl }, { op: 'replace', table: 'Settings', rows: settings },
      { op: 'replace', table: 'Instruments', rows: ins },
    ];
    const bud = App.budgetRows(months, opts.spend).filter((r) => r.amount);
    if (bud.length) ops.push({ op: 'replace', table: 'Budget', rows: bud });
    return ops;
  };

  // ================================================================ router & render
  App.route = () => (location.hash.replace(/^#\/?/, '') || 'overview').split('?')[0];
  App.go = (r) => { location.hash = '#/' + r; };
  const TABS = [['overview', 'Tổng quan', 'home'], ['tx', 'Giao dịch', 'list'], ['add', '', 'plus'], ['budget', 'Ngân sách', 'target'], ['more', 'Thêm', 'grid']];
  const MORE_ROUTES = ['more', 'cashflow', 'plan', 'assets', 'settings'];
  const SIDE = [['overview', 'Tổng quan', 'home'], ['tx', 'Giao dịch', 'list'], ['budget', 'Ngân sách', 'target'], ['cashflow', 'Dòng tiền', 'flow'],
    ['plan', 'Kế hoạch', 'plan'], ['assets', 'Tài sản & nợ', 'wallet']];
  App.sidenav = (r) => {
    const s = App.state.session || {}; const u = s.user || {};
    const a = ([k, l, ic]) => `<a href="#/${k}" class="${r === k ? 'on' : ''}">${App.icon(ic)}<span>${l}</span></a>`;
    return `<aside class="sidenav" aria-label="Điều hướng"><div class="sb-brand">${App.logo}<b>Kế hoạch<br>tài chính</b></div>
      <button class="btn pri sb-add" data-act="newTx">${App.icon('plus')}Thêm giao dịch</button>
      <nav>${SIDE.map(a).join('')}<div class="sb-label">Cài đặt</div>${a(['settings', 'Thiết lập', 'gear'])}${a(['more', 'Tài khoản & bảo mật', 'user'])}</nav>
      <div class="sb-foot"><div class="who"><b>${esc(u.name || '')}</b><span>${esc(u.email || '')}</span></div><span class="sync" data-act="retrySync" role="button" aria-label="Trạng thái lưu"></span></div></aside>`;
  };
  App.tabbar = (r) => `<div class="tabbar"><nav>${TABS.map(([k, l, ic]) => k === 'add'
    ? `<a href="#" class="add" data-act="newTx" aria-label="Thêm giao dịch">${App.icon(ic)}</a>`
    : `<a href="#/${k}" class="${r === k || (k === 'more' && MORE_ROUTES.includes(r)) ? 'on' : ''}">${App.icon(ic)}<span>${l}</span></a>`).join('')}</nav></div>`;
  App.topbar = (title, sub, opts) => `<header class="topbar${opts && opts.year ? ' yr' : ''}">${opts && opts.back ? `<button class="icon-btn" data-act="back" aria-label="Quay lại">${App.icon('back')}</button>` : ''}
    <h1>${esc(title)}${sub ? `<span class="sub">${sub}</span>` : ''}</h1>${opts && opts.right ? opts.right : ''}
    ${opts && opts.year ? App.yearNav() : ''}${opts && opts.unit ? `<button class="chip" data-act="cycleUnit" title="Đổi đơn vị hiển thị">${esc(unitName())}</button>` : ''}
    <span class="sync" data-act="retrySync" role="button" aria-label="Trạng thái lưu"></span></header>`;

  App.render = () => {
    const root = document.getElementById('app');
    const s = App.state;
    if (!s.session) { root.innerHTML = App.views.auth(); App.bindAuth && App.bindAuth(root); return; }
    if (s.session.mustChange) { root.innerHTML = App.views.mustChange(); App.bindMustChange(root); return; }
    if (s.loading && !s.tables) { root.innerHTML = `<div class="loading"><div><div class="spinner"></div>Đang tải dữ liệu…</div></div>`; return; }
    if (!s.tables) {
      root.innerHTML = `<div class="auth"><div class="err-box">${esc(s.loadErr || 'Không tải được dữ liệu')}</div><div class="btns"><button class="btn pri" data-act="reload">Thử lại</button><button class="btn" data-act="logout">Đăng xuất</button></div></div>`;
      return;
    }
    if (!App.rows('Categories').length || App.route() === 'setup') { root.innerHTML = App.views.setup(); App.bindSetup && App.bindSetup(root); return; }
    const r = App.route();
    const view = App.views[r] || App.views.overview;
    const y = window.scrollY;
    let html;
    const mm = ['assets', 'tx', 'settings', 'more'].includes(r) && s.modelNow ? s.modelNow : s.model;
    try { html = view(mm); } catch (e) { console.error(e); html = App.topbar('Có lỗi') + `<div class="page"><div class="err-box">Lỗi hiển thị: ${esc(e.message)}</div></div>`; }
    root.innerHTML = App.sidenav(r) + '<main class="main">' + html + '</main>' + App.tabbar(r);
    if (App._lastRoute === r) window.scrollTo(0, y); else window.scrollTo(0, 0);
    App._lastRoute = r;
    App.paintSync();
    const fns = App.after.splice(0); fns.forEach((f) => f(root));
  };

  // ================================================================ sự kiện chung
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const fn = App.actions[el.dataset.act];
    if (!fn) return;
    e.preventDefault();
    fn(el, e);
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-chg]');
    if (!el) return;
    const fn = App.actions[el.dataset.chg];
    if (fn) fn(el, e);
  });
  Object.assign(App.actions, {
    back: () => history.back(),
    reload: () => App.loadData(),
    logout: async () => { if (await App.confirm('Đăng xuất khỏi tài khoản này?', 'Đăng xuất')) App.logout(); },
    retrySync: () => { if (App.state.queue.length) App.flush(); else App.toast(App.state.syncErr ? 'Đã hết lỗi' : 'Dữ liệu đã được lưu'); },
    yearPrev: () => App.setYear(App.viewYear() - 1),
    fcMethod: () => {
      const F = App.state.model.settings.forecast || {};
      App.formSheet({ title: 'Cách dự báo các tháng tới', values: { method: F.method || 'budget', months: F.months || 3 },
        fields: [{ k: 'method', label: 'Dự báo theo', type: 'select', options: [['budget', 'Ngân sách đã lập'], ['avg3', 'Trung bình thực tế các tháng gần nhất']] },
          { k: 'months', label: 'Số tháng gần nhất để tính trung bình', type: 'num', hint: 'Mặc định 3' }],
        extra: '<div class="hint">Áp dụng cho phần còn lại của tháng hiện tại và các tháng tương lai. Số dự báo nhập tay từng hạng mục vẫn được ưu tiên.</div>',
        onSave: (d) => App.saveSetting('forecast', { method: d.method === 'avg3' ? 'avg3' : 'budget', months: Math.max(1, Math.min(12, Math.round(d.months || 3))) }) });
    },
    yearNext: () => App.setYear(App.viewYear() + 1),
    cycleUnit: () => { const order = [1e6, 1e3, 1]; App.ui.unit = order[(order.indexOf(App.ui.unit) + 1) % 3]; App.saveUI(); App.render(); },
  });
  window.addEventListener('hashchange', () => { App.closeSheet(true); App.render(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.querySelector('.sheet')) App.closeSheet(); });
  window.addEventListener('online', () => App.flush());
})();
