/* view-setup.js – Thiết lập nhanh từng bước cho tài khoản mới (và làm lại bất cứ lúc nào từ Thiết lập) */
(function () {
  const App = window.App; const E = window.Engine;
  const { esc, money, parseMoney, parseNum, mLabel } = App;

  const STEPS = [
    { key: 'period', title: 'Kỳ kế hoạch', lead: 'Chọn tháng bắt đầu và độ dài kế hoạch. Mọi báo cáo, ngân sách và dự báo đều theo kỳ này.' },
    { key: 'accounts', title: 'Tài khoản và số dư', lead: 'Chọn những nơi bạn đang giữ tiền và nhập số dư hiện tại. Bỏ chọn những gì bạn không dùng.' },
    { key: 'income', title: 'Thu nhập', lead: 'Dùng để tự tính ngân sách lương, thuế thu nhập cá nhân và bảo hiểm. Để trống nếu chưa muốn nhập.' },
    { key: 'spend', title: 'Chi tiêu mỗi tháng', lead: 'Ước tính các khoản chi chính. Đây là ngân sách khởi đầu, bạn chỉnh từng tháng sau trong Ngân sách.' },
    { key: 'saving', title: 'Tiết kiệm và đầu tư', lead: 'Phần trăm tổng thu dành cho tiết kiệm và đầu tư mỗi tháng.' },
    { key: 'done', title: 'Sẵn sàng', lead: 'Kiểm tra lại các thông tin chính. Bạn có thể đổi tất cả trong Thiết lập bất cứ lúc nào.' },
  ];
  const SPEND = ['Tiền thuê nhà', 'Điện, nước, internet', 'Đi chợ, siêu thị', 'Ăn trưa đi làm', 'Xăng xe, Grab, đi lại', 'Điện thoại, 4G', 'Giải trí', 'Gửi tiền ba mẹ'];
  const ACC_HINT = { main: 'Chi tiêu hằng ngày', savings: 'Lãi suất 4%/năm, sửa sau', gold: 'Theo dõi giá vàng SJC', stock: 'Theo dõi giá cổ phiếu', fx: 'Theo dõi giá USD chợ đen', card: 'Nợ thẻ, hạn mức', paylater: 'Nợ ví trả sau' };
  const DEBT = 'Nợ thẻ & trả sau';
  const isDebt = (a) => a.asset_class === DEBT;
  const curMonth = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };

  // ------------------------------------------------------------ trạng thái trình thiết lập
  function build() {
    const fresh = !App.rows('Categories').length;
    const W = { step: 0, fresh, spend: {} };
    if (fresh) {
      W.start = curMonth(); W.horizon = 16; W.birthYear = '';
      W.accounts = App.DEFAULT_ACCOUNTS.map(([name, asset_class, role]) => ({ name, asset_class, role, on: true, opening: '', limit: '' }));
      W.income = { gross_main: '', gross_side: '', ins_pct: 1, bonus_main_months: '', bonus_side_months: '', dependents: '', method: 'Ngày làm việc cuối cùng', fixedDay: 25 };
      W.saving = Object.assign({}, E.DEFAULT_SETTINGS.saving);
      SPEND.forEach((k) => { W.spend[k] = ''; });
      return W;
    }
    const m = App.state.model; const S = m.settings;
    W.start = S.general.startMonth || m.months[0]; W.horizon = m.months.length; W.birthYear = S.longTerm.birthYear || '';
    W.accounts = App.rows('Accounts').slice().sort((a, b) => (+a.sort || 0) - (+b.sort || 0))
      .map((a) => { const lim = +a.credit_limit || 0; const op = +a.opening_balance || 0;
        return { id: a.id, name: a.name, asset_class: a.asset_class, role: a.role, on: true, keep: true, opening: a.asset_class === DEBT ? Math.max(0, lim - op) : op, limit: lim || '' }; });
    const y = Number((m.reportMonth || W.start).slice(0, 4));
    const ip = App.rows('IncomePlan').find((r) => +r.year === y) || {};
    W.income = { gross_main: +ip.gross_main || '', gross_side: +ip.gross_side || '', ins_pct: ip.ins_pct === '' || ip.ins_pct === undefined ? 1 : +ip.ins_pct,
      bonus_main_months: +ip.bonus_main_months || '', bonus_side_months: +ip.bonus_side_months || '', dependents: +ip.dependents || '', method: S.payroll.method, fixedDay: S.payroll.fixedDay };
    W.saving = { oddPct: S.saving.oddPct, evenPct: S.saving.evenPct, investPct: S.saving.investPct };
    const mk = m.reportMonth || W.start;
    SPEND.forEach((k) => { const b = App.rows('Budget').find((r) => r.item === k && String(r.month).slice(0, 7) === mk); W.spend[k] = b && +b.amount ? Math.abs(+b.amount) : ''; });
    return W;
  }
  const W = () => (App.state.wizard = App.state.wizard || build());

  // ------------------------------------------------------------ giao diện
  const moneyIn = (name, v, ph) => `<input class="input" name="${name}" inputmode="numeric" autocomplete="off" placeholder="${ph || '0'}" value="${v === '' || v === undefined ? '' : esc(money(v))}" data-money>`;
  const field = (label, inner, hint) => `<label class="field"><span>${label}</span>${inner}${hint ? `<div class="hint">${hint}</div>` : ''}</label>`;

  function body(w) {
    const k = STEPS[w.step].key;
    if (k === 'period') {
      const opts = [12, 16, 24, 36];
      return `<div class="wz-card">
        ${field('Tháng bắt đầu kế hoạch', `<input class="input" type="month" name="start" value="${esc(w.start)}" required>`)}
        <div class="field"><span>Độ dài kế hoạch</span><div class="choice">${opts.map((n) => `<label><input type="radio" name="horizon" value="${n}" ${+w.horizon === n ? 'checked' : ''}>${n} tháng</label>`).join('')}</div></div>
        ${field('Năm sinh (dùng cho kế hoạch dài hạn, có thể bỏ trống)', `<input class="input" name="birthYear" inputmode="numeric" placeholder="Ví dụ 1995" value="${esc(w.birthYear)}">`)}
      </div>`;
    }
    if (k === 'accounts') {
      const row = (a, i) => `<div class="wz-acc ${a.on ? '' : 'off'}" data-i="${i}">
        ${a.keep ? '<span></span>' : `<input type="checkbox" name="on_${i}" ${a.on ? 'checked' : ''} aria-label="Dùng ${esc(a.name)}" data-wz-toggle>`}
        <div class="n">${a.custom ? `<input class="input" name="name_${i}" value="${esc(a.name)}" placeholder="Tên tài khoản" style="text-align:left">` : `<b>${esc(a.name)}</b>`}<span>${esc(a.asset_class)}${ACC_HINT[a.role] ? ' · ' + ACC_HINT[a.role] : ''}</span></div>
        <div>${isDebt(a) ? `${moneyIn('limit_' + i, a.limit, 'Hạn mức')}<div style="margin-top:6px">${moneyIn('open_' + i, a.opening, 'Dư nợ hiện tại')}</div>` : moneyIn('open_' + i, a.opening, 'Số dư')}</div>
      </div>`;
      const custClasses = E.ASSET_CLASSES.filter((c) => c !== 'Phải thu cá nhân');
      return `<div class="wz-card">${w.accounts.map(row).join('')}</div>
        <div class="wz-card"><h4>Thêm tài khoản khác</h4><div class="grid2">
          ${field('Tên', '<input class="input" name="newName" placeholder="Ví dụ: Techcombank">')}
          ${field('Loại', `<select class="input" name="newClass">${custClasses.map((c) => `<option>${esc(c)}</option>`).join('')}</select>`)}</div>
          <div class="btns" style="margin-top:10px"><button type="button" class="btn" data-wz="addAcc">Thêm vào danh sách</button></div></div>
        <div class="hint">Số dư là số tiền tại đầu tháng bắt đầu kế hoạch (${esc(mLabel(w.start))}). Với thẻ tín dụng và ví trả sau, nhập hạn mức và dư nợ đang có.</div>`;
    }
    if (k === 'income') {
      const i = w.income;
      return `<div class="wz-card"><div class="grid2">
        ${field('Lương gross việc chính (đ/tháng)', moneyIn('gross_main', i.gross_main))}
        ${field('Thu nhập việc phụ (đ/tháng)', moneyIn('gross_side', i.gross_side))}
        ${field('Thưởng việc chính (số tháng lương/năm)', `<input class="input" name="bonus_main_months" inputmode="decimal" value="${esc(i.bonus_main_months)}" placeholder="0">`)}
        ${field('Thưởng việc phụ (số tháng/năm)', `<input class="input" name="bonus_side_months" inputmode="decimal" value="${esc(i.bonus_side_months)}" placeholder="0">`)}
        ${field('Người phụ thuộc (giảm trừ thuế)', `<input class="input" name="dependents" inputmode="numeric" value="${esc(i.dependents)}" placeholder="0">`)}
        ${field('Lương đóng bảo hiểm so với gross (%)', `<input class="input" name="ins_pct" inputmode="decimal" value="${esc(+(i.ins_pct * 100).toFixed(4))}">`, '100% nếu đóng trên toàn bộ lương')}
      </div>
      <div class="field"><span>Ngày nhận lương</span><div class="choice">
        <label><input type="radio" name="method" value="Ngày làm việc cuối cùng" ${i.method !== 'Ngày cố định' ? 'checked' : ''}>Ngày làm việc cuối tháng</label>
        <label><input type="radio" name="method" value="Ngày cố định" ${i.method === 'Ngày cố định' ? 'checked' : ''}>Ngày cố định</label></div></div>
      ${field('Ngày cố định trong tháng', `<input class="input" name="fixedDay" inputmode="numeric" value="${esc(i.fixedDay)}">`, 'Chỉ dùng khi chọn "Ngày cố định"')}
      </div>${w.fresh ? '' : `<div class="hint">Áp dụng cho năm ${esc(String((App.state.model.reportMonth || w.start).slice(0, 4)))} trở đi. Chỉnh riêng từng năm trong Kế hoạch.</div>`}`;
    }
    if (k === 'spend') {
      return `<div class="wz-card"><div class="grid2">${SPEND.map((it, j) => field(esc(it), moneyIn('sp_' + j, w.spend[it]))).join('')}</div></div>
        <div class="hint">Để trống khoản nào không có. ${w.fresh ? 'Áp dụng cho mọi tháng của kỳ kế hoạch.' : 'Áp dụng từ tháng hiện tại trở đi, các tháng đã qua giữ nguyên.'}</div>`;
    }
    if (k === 'saving') {
      const s = w.saving;
      const pctIn = (n, v) => `<input class="input" name="${n}" inputmode="decimal" value="${esc(+(v * 100).toFixed(4))}">`;
      return `<div class="wz-card"><div class="grid3">
        ${field('Tiết kiệm tháng lẻ (%)', pctIn('oddPct', s.oddPct))}${field('Tiết kiệm tháng chẵn (%)', pctIn('evenPct', s.evenPct))}${field('Đầu tư (%)', pctIn('investPct', s.investPct))}</div>
        <div class="hint">Ví dụ tổng thu 30 triệu, tiết kiệm 20% thì ngân sách gửi tiết kiệm là 6 triệu.</div></div>`;
    }
    // done
    const on = w.accounts.filter((a) => a.on);
    const total = on.filter((a) => !isDebt(a)).reduce((t, a) => t + (+a.opening || 0), 0);
    const debt = on.filter(isDebt).reduce((t, a) => t + (+a.opening || 0), 0);
    const spend = SPEND.reduce((t, it) => t + (+w.spend[it] || 0), 0);
    const pct = (v) => +(v * 100).toFixed(2) + '%';
    return `<div class="wz-card" style="padding-top:12px"><div class="wz-sum">
      <div class="k">Kỳ kế hoạch</div><div class="v">${esc(mLabel(w.start))} – ${esc(mLabel(E.mkAdd(w.start, +w.horizon - 1)))}</div>
      <div class="k">Tài khoản</div><div class="v">${on.length}</div>
      <div class="k">Tổng số dư đầu kỳ</div><div class="v">${money(total)} đ</div>
      ${debt ? `<div class="k">Dư nợ thẻ, ví trả sau</div><div class="v neg">${money(debt)} đ</div>` : ''}
      <div class="k">Lương gross việc chính</div><div class="v">${money(+w.income.gross_main || 0)} đ</div>
      <div class="k">Chi tiêu dự kiến mỗi tháng</div><div class="v">${money(spend)} đ</div>
      <div class="k">Tiết kiệm / đầu tư</div><div class="v">${pct(w.saving.evenPct)} / ${pct(w.saving.investPct)}</div>
    </div></div>
    <div class="hint">Danh mục thu chi chuẩn (76 hạng mục), biểu thuế TNCN, bảo hiểm bắt buộc và hệ số trượt giá được tạo sẵn${w.fresh ? '' : ' (giữ nguyên dữ liệu hiện có)'}.</div>`;
  }

  App.views.setup = () => {
    const w = W(); const st = STEPS[w.step]; const last = w.step === STEPS.length - 1;
    const name = (App.state.session && App.state.session.user && App.state.session.user.name) || '';
    return `<div class="wizard">
      <div class="brand">${App.logo}<div><b>${w.fresh ? 'Chào ' + esc(name) : 'Thiết lập nhanh'}</b><span>Bước ${w.step + 1} / ${STEPS.length}: ${esc(st.title)}</span></div></div>
      <div class="wz-steps" aria-hidden="true">${STEPS.map((_, i) => `<i class="${i < w.step ? 'done' : i === w.step ? 'on' : ''}"></i>`).join('')}</div>
      <h2>${esc(st.title)}</h2><p class="lead">${esc(st.lead)}</p>
      <form id="wzForm" novalidate>${body(w)}<div class="err-box hidden" id="wzErr"></div>
      <div class="wz-nav">${w.step ? '<button type="button" class="btn" data-wz="prev">Quay lại</button>' : ''}<button type="submit" class="btn pri" id="wzNext">${last ? (w.fresh ? 'Bắt đầu sử dụng' : 'Lưu thiết lập') : 'Tiếp tục'}</button></div></form>
      <button type="button" class="wz-skip" data-wz="skip">${w.fresh ? 'Bỏ qua, dùng thiết lập mặc định và chỉnh sau' : 'Thoát, không lưu thay đổi'}</button>
      ${w.fresh ? '<button type="button" class="wz-skip" data-act="logout" style="margin-top:6px">Đăng xuất</button>' : ''}
    </div>`;
  };

  // ------------------------------------------------------------ đọc dữ liệu trên màn hình
  function collect(root, w) {
    const f = root.querySelector('#wzForm'); const g = (n) => f.elements[n]; const v = (n) => (g(n) ? String(g(n).value).trim() : '');
    const k = STEPS[w.step].key;
    const mny = (n) => (v(n) === '' ? '' : parseMoney(v(n)));
    if (k === 'period') {
      if (!/^\d{4}-\d{2}$/.test(v('start'))) return 'Vui lòng chọn tháng bắt đầu';
      w.start = v('start');
      const h = f.querySelector('input[name=horizon]:checked'); w.horizon = h ? +h.value : 16;
      const by = v('birthYear'); if (by && !(+by >= 1930 && +by <= new Date().getFullYear())) return 'Năm sinh chưa hợp lệ';
      w.birthYear = by;
    }
    if (k === 'accounts') {
      w.accounts.forEach((a, i) => {
        if (g('on_' + i)) a.on = g('on_' + i).checked;
        if (g('name_' + i)) a.name = v('name_' + i);
        a.opening = mny('open_' + i);
        if (g('limit_' + i)) a.limit = mny('limit_' + i);
      });
      const on = w.accounts.filter((a) => a.on);
      if (!on.length) return 'Chọn ít nhất một tài khoản';
      if (on.some((a) => !a.name)) return 'Tài khoản chưa có tên';
      const names = on.map((a) => a.name.toLowerCase()); if (new Set(names).size !== names.length) return 'Có hai tài khoản trùng tên';
      if (on.some((a) => isNaN(+a.opening) || isNaN(+a.limit))) return 'Số dư chưa đúng định dạng';
      if (on.some((a) => isDebt(a) && +a.opening > +a.limit)) return 'Dư nợ không được lớn hơn hạn mức';
    }
    if (k === 'income') {
      const i = w.income;
      i.gross_main = mny('gross_main'); i.gross_side = mny('gross_side');
      i.bonus_main_months = v('bonus_main_months') === '' ? '' : parseNum(v('bonus_main_months'));
      i.bonus_side_months = v('bonus_side_months') === '' ? '' : parseNum(v('bonus_side_months'));
      i.dependents = v('dependents') === '' ? '' : parseNum(v('dependents'));
      i.ins_pct = v('ins_pct') === '' ? 1 : parseNum(v('ins_pct')) / 100;
      const m = f.querySelector('input[name=method]:checked'); i.method = m ? m.value : 'Ngày làm việc cuối cùng';
      i.fixedDay = v('fixedDay') === '' ? 25 : parseNum(v('fixedDay'));
      if ([i.gross_main, i.gross_side, i.bonus_main_months, i.bonus_side_months, i.dependents, i.ins_pct].some((x) => x !== '' && (isNaN(+x) || +x < 0))) return 'Có số chưa hợp lệ';
      if (!(i.fixedDay >= 1 && i.fixedDay <= 31)) return 'Ngày nhận lương phải từ 1 đến 31';
    }
    if (k === 'spend') {
      for (let j = 0; j < SPEND.length; j++) { const x = mny('sp_' + j); if (x !== '' && (isNaN(+x) || +x < 0)) return 'Số tiền chưa hợp lệ'; w.spend[SPEND[j]] = x; }
    }
    if (k === 'saving') {
      const s = {}; for (const n of ['oddPct', 'evenPct', 'investPct']) { const x = v(n) === '' ? 0 : parseNum(v(n)) / 100; if (isNaN(x) || x < 0 || x > 1) return 'Phần trăm phải từ 0 đến 100'; s[n] = x; }
      w.saving = s;
    }
    return '';
  }

  // ------------------------------------------------------------ lưu
  function finish(w) {
    const on = w.accounts.filter((a) => a.on);
    // thẻ / ví trả sau: số dư đầu kỳ = hạn mức còn dùng được (hạn mức − dư nợ), giống file Excel
    const accs = on.map((a) => ({ id: a.id, name: a.name, asset_class: a.asset_class, role: a.role,
      opening_balance: isDebt(a) ? (+a.limit || 0) - (+a.opening || 0) : (+a.opening || 0), credit_limit: isDebt(a) ? +a.limit || 0 : 0 }));
    const payroll = { method: w.income.method, fixedDay: w.income.fixedDay };
    if (w.fresh) {
      // tài khoản mới: không trùng id
      const used = new Set(); accs.forEach((a, i) => { let id = 'acc' + (i + 1); while (used.has(id)) id += 'x'; used.add(id); a.id = id; });
      App.commit(App.seedOps(w.start, { horizon: w.horizon, birthYear: w.birthYear, accounts: accs, income: w.income, saving: w.saving, payroll, spend: w.spend }));
      return;
    }
    // làm lại thiết lập: chỉ cập nhật phần liên quan, giữ nguyên giao dịch
    const S = App.state.model.settings;
    App.saveSetting('general', { startMonth: w.start, horizon: +w.horizon, viewFrom: w.start, viewTo: E.mkAdd(w.start, +w.horizon - 1) });
    App.saveSetting('saving', w.saving);
    App.saveSetting('payroll', payroll);
    if (w.birthYear) App.saveSetting('longTerm', { birthYear: +w.birthYear });
    const cur = App.rows('Accounts');
    const rows = accs.map((a, i) => {
      const old = cur.find((x) => String(x.id) === String(a.id));
      return old ? Object.assign({}, old, { opening_balance: a.opening_balance, credit_limit: isDebt(old) ? a.credit_limit : old.credit_limit })
        : App.accountRow(Object.assign({}, a, { id: App.uid() }), cur.length + i);
    });
    App.save('Accounts', rows);
    const y0 = Number((App.state.model.reportMonth || w.start).slice(0, 4));
    const maxY = Math.max(y0, ...App.rows('IncomePlan').map((r) => +r.year || 0));
    App.save('IncomePlan', App.incomeRows(y0, maxY, w.income));
    const from = App.state.model.reportMonth || w.start;
    const months = []; for (let i = 0; i < +w.horizon; i++) { const mk = E.mkAdd(w.start, i); if (mk >= from) months.push(mk); }
    const bud = App.budgetRows(months, w.spend).filter((r) => r.amount || App.rows('Budget').some((b) => b.id === r.id));
    if (bud.length) App.save('Budget', bud);
    void S;
  }

  App.bindSetup = (root) => {
    const w = W();
    const form = root.querySelector('#wzForm');
    // định dạng số tiền khi rời ô
    form.querySelectorAll('[data-money]').forEach((el) => el.addEventListener('blur', () => { const s = el.value.trim(); if (s) { const n = parseMoney(s); if (!isNaN(n)) el.value = money(n); } }));
    form.querySelectorAll('[data-wz-toggle]').forEach((el) => el.addEventListener('change', () => el.closest('.wz-acc').classList.toggle('off', !el.checked)));
    const err = (m) => { const e = root.querySelector('#wzErr'); e.textContent = m; e.classList.toggle('hidden', !m); };
    const go = (d) => { const m = collect(root, w); if (m && d > 0) return err(m); w.step = Math.max(0, Math.min(STEPS.length - 1, w.step + d)); App.render(); window.scrollTo(0, 0); };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (w.step < STEPS.length - 1) return go(1);
      finish(w); App.state.wizard = null;
      App.toast(w.fresh ? 'Đã tạo dữ liệu khởi đầu' : 'Đã lưu thiết lập');
      location.hash = w.fresh ? '#/overview' : '#/settings'; App.render();
    });
    root.querySelectorAll('[data-wz]').forEach((b) => b.addEventListener('click', async () => {
      const a = b.dataset.wz;
      if (a === 'prev') go(-1);
      if (a === 'addAcc') {
        collect(root, w);
        const nm = String(form.elements.newName.value || '').trim(); const cls = form.elements.newClass.value;
        if (!nm) return err('Nhập tên tài khoản cần thêm');
        if (w.accounts.some((x) => x.on && x.name.toLowerCase() === nm.toLowerCase())) return err('Tên tài khoản đã có');
        const role = cls === DEBT ? 'card' : 'other';
        w.accounts.push({ name: nm, asset_class: cls, role, on: true, opening: '', limit: '', custom: true });
        App.render();
      }
      if (a === 'skip') {
        if (w.fresh) {
          if (!(await App.confirm('Dùng thiết lập mặc định (bắt đầu từ tháng này, 16 tháng, 10 tài khoản mẫu số dư 0)? Bạn có thể chạy lại thiết lập nhanh trong Thiết lập.', 'Dùng mặc định'))) return;
          App.commit(App.seedOps(curMonth()));
          App.toast('Đã tạo dữ liệu khởi đầu');
          App.state.wizard = null; location.hash = '#/overview'; App.render();
        } else { App.state.wizard = null; location.hash = '#/settings'; App.render(); }
      }
    }));
  };
})();
