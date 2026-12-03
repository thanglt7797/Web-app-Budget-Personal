/* view-settings.js – menu "Thêm" và sheet "Thiết lập" */
(function () {
  const App = window.App; const E = window.Engine;
  const { esc, money, pct, mLabel, uid } = App;

  App.views.more = (m) => {
    const s = App.state.session; const conn = API.getConn();
    const it = (r, ic, t, d) => `<a href="#/${r}">${App.icon(ic)}<b>${t}</b><span>${d}</span></a>`;
    return App.topbar('Thêm') + `<div class="page narrow">
      <div class="menu-grid">${it('cashflow', 'flow', 'Dòng tiền', 'Thực tế và dự báo theo năm')}${it('plan', 'plan', 'Kế hoạch', 'Lương, thuế, BHXH, mục tiêu')}${it('assets', 'wallet', 'Tài sản & nợ', 'Thẻ, tiết kiệm, công nợ, đầu tư')}${it('settings', 'gear', 'Thiết lập', 'Tài khoản, danh mục, giả định')}</div>
      <div class="section"><h2>Dữ liệu</h2><div class="list">
        <div class="li" data-act="txImport"><div class="ico in">${App.icon('upload')}</div><div class="grow"><div class="t">Nhập giao dịch từ Excel</div><div class="d">Tải template, điền giao dịch rồi tải lên để thêm hàng loạt</div></div></div>
      </div></div>
      <div class="section"><h2>Tài khoản đăng nhập</h2><div class="list">
        <div class="li static"><div class="ico">${App.icon('user')}</div><div class="grow"><div class="t">${esc(s.user.name || '')}</div><div class="d">${esc(s.user.email || '')}</div></div></div>
        <div class="li" data-act="changePw"><div class="grow t">Đổi mật khẩu</div></div>
        <div class="li" data-act="theme"><div class="grow"><div class="t">Giao diện</div><div class="d">${{ auto: 'Theo máy', light: 'Sáng', dark: 'Tối' }[App.ui.theme || 'auto']}</div></div></div>
        <div class="li" data-act="logout"><div class="grow t neg">Đăng xuất</div></div>
        <div class="li" data-act="deleteAccount"><div class="grow"><div class="t neg">Xóa tài khoản</div><div class="d">Xóa vĩnh viễn tài khoản và toàn bộ dữ liệu</div></div></div>
      </div></div>
      <div class="hint">Tính toán ${m.transactions.length} giao dịch trong ${App.state.computeMs || 0} ms.</div>
    </div>`;
  };

  App.views.settings = (m) => {
    const S = m.settings; const accs = m.accounts;
    const accList = accs.map((a) => `<div class="li" data-act="accEdit" data-id="${esc(a.id)}"><div class="ico">${esc(String(a.sort || ''))}</div><div class="grow"><div class="t">${esc(a.name)}</div><div class="d">${esc(a.asset_class)}, ${esc(E.ROLES[a.role] || a.role)}${a.credit_limit ? ', hạn mức ' + money(a.credit_limit) : ''}${a.interest_rate ? ', lãi ' + pct(a.interest_rate) : ''}</div></div><div class="amt">${money(a.opening_balance)}<small>Số dư đầu kỳ</small></div></div>`).join('');
    const catGroups = m.groupOrder.map((g) => `<div class="li" data-act="catGroup" data-g="${esc(g)}"><div class="ico ${m.groupDir[g] === 'Cash In' ? 'in' : m.groupDir[g] === 'Both' ? 'tr' : 'out'}">${esc(g.slice(0, 1))}</div><div class="grow"><div class="t">${esc(g)}</div><div class="d">${m.itemsByGroup[g].length} hạng mục, ${m.groupDir[g] === 'Cash In' ? 'tiền vào' : m.groupDir[g] === 'Both' ? 'cả vào và ra (không tính thu chi)' : 'tiền ra'}</div></div></div>`).join('');
    const item = (act, t, d) => `<div class="li" data-act="${act}"><div class="grow"><div class="t">${t}</div><div class="d">${d}</div></div></div>`;
    const pit = S.pit;
    return App.topbar('Thiết lập', 'Tài khoản, danh mục và giả định', { back: true }) + `<div class="page">
      <div class="cols"><div class="section"><h2>1. Tài khoản và ví <small>${accs.length}</small></h2><div class="list">${accList}</div><div class="btns"><button class="btn" data-act="accAdd">Thêm tài khoản</button></div></div>
      <div class="section"><h2>2. Danh mục thu chi <small>${m.categories.length} hạng mục</small></h2><div class="list">${catGroups}</div><div class="btns"><button class="btn" data-act="catAdd">Thêm hạng mục</button></div></div>
</div>
      <div class="cols"><div class="section"><h2>3. Kỳ kế hoạch và giả định</h2><div class="list">
        <div class="li" data-act="openSetup"><div class="ico in">${App.icon('gear')}</div><div class="grow"><div class="t">Thiết lập nhanh từng bước</div><div class="d">Kỳ kế hoạch, số dư tài khoản, lương, tiết kiệm – làm lại bất cứ lúc nào</div></div></div>
        ${item('setGeneral', 'Năm tài chính & dự báo', `Đang xem năm ${App.viewYear()} (T1 – T12); tháng báo cáo ${S.general.reportMonth ? mLabel(S.general.reportMonth) : 'tự động (' + mLabel(m.reportMonth) + ')'}; dự báo theo ${(S.forecast || {}).method === 'avg3' ? 'trung bình ' + ((S.forecast || {}).months || 3) + ' tháng gần nhất' : 'ngân sách'}`)}
        ${item('setPit', 'Thuế thu nhập cá nhân từ tiền lương', `Giảm trừ bản thân ${money(pit.selfDeduction)}, người phụ thuộc ${money(pit.dependentDeduction)}, ${pit.brackets.length} bậc thuế`)}
        ${item('setIns', 'Bảo hiểm bắt buộc – phần mình đóng', `BHXH ${pct(S.ins.bhxh)}, BHYT ${pct(S.ins.bhyt)}, BHTN ${pct(S.ins.bhtn)}`)}
        ${item('setPayroll', 'Kỳ tính lương', `${esc(S.payroll.method)}${S.payroll.method === 'Ngày cố định' ? ' ' + S.payroll.fixedDay : ''}, cho phép về sớm ${S.payroll.earlyDays} ngày làm việc, nhóm "${esc(S.payroll.group)}"`)}
        ${item('setSaving', 'Tỷ lệ để dành theo tổng thu', `Tháng lẻ ${pct(S.saving.oddPct)}, tháng chẵn ${pct(S.saving.evenPct)}, mua vàng ${pct(S.saving.investPct)}`)}
        ${item('setInfl', 'Hệ số trượt giá lương đóng BHXH', `${App.rows('InflationCoef').length} năm`)}
        ${item('setCompat', 'Cách phân bổ khoản đầu tư', S.compat.investAddBack !== false ? 'Đã sửa: tiền mua vàng / cổ phiếu chỉ trừ một lần khỏi tài khoản chính' : 'Giống file Excel gốc (trừ hai lần)')}
      </div></div>
      <div class="section"><h2>4. Dữ liệu</h2><div class="list">
        ${item('backup', 'Sao lưu dữ liệu (JSON)', 'Tải toàn bộ dữ liệu của tài khoản này về máy')}
        ${item('restore', 'Khôi phục từ file sao lưu', 'Thay toàn bộ dữ liệu hiện tại bằng file JSON')}
        <div class="li" data-act="wipe"><div class="grow"><div class="t neg">Xóa toàn bộ dữ liệu</div><div class="d">Giữ tài khoản đăng nhập, xóa mọi bảng và thiết lập lại từ đầu</div></div></div>
      </div></div></div>
    </div>`;
  };

  // ------------------------------------------------------------ đổi tên lan truyền sang các bảng liên quan
  function renameAccount(oldN, newN) {
    if (!oldN || oldN === newN) return [];
    const tx = App.rows('Transactions').filter((t) => t.account === oldN).map((t) => Object.assign({}, t, { account: newN }));
    const ins = App.rows('Instruments').filter((x) => x.account === oldN).map((x) => Object.assign({}, x, { account: newN }));
    const trd = App.rows('Trades').filter((x) => x.cash_account === oldN).map((x) => Object.assign({}, x, { cash_account: newN }));
    const key = E.SPECIAL.acct + oldN;
    const bOld = App.rows('Budget').filter((b) => b.item === key);
    return [{ op: 'save', table: 'Transactions', rows: tx }, { op: 'save', table: 'Instruments', rows: ins }, { op: 'save', table: 'Trades', rows: trd },
      { op: 'remove', table: 'Budget', ids: bOld.map((b) => b.id) }, { op: 'save', table: 'Budget', rows: bOld.map((b) => Object.assign({}, b, { id: E.SPECIAL.acct + newN + '|' + b.month, item: E.SPECIAL.acct + newN })) }];
  }
  function renameItem(oldI, newI, newG) {
    const ops = [];
    const tx = App.rows('Transactions').filter((t) => t.item === oldI).map((t) => Object.assign({}, t, { item: newI, group: newG }));
    ops.push({ op: 'save', table: 'Transactions', rows: tx });
    if (oldI !== newI) {
      ['Budget', 'Forecast'].forEach((tb) => {
        const old = App.rows(tb).filter((b) => b.item === oldI);
        ops.push({ op: 'remove', table: tb, ids: old.map((b) => b.id) }, { op: 'save', table: tb, rows: old.map((b) => Object.assign({}, b, { id: newI + '|' + b.month, item: newI })) });
      });
    }
    return ops;
  }

  const accFields = [
    { k: 'name', label: 'Tên tài khoản', required: true },
    { k: 'asset_class', label: 'Lớp tài sản', type: 'select', options: E.ASSET_CLASSES.filter((c) => c !== 'Phải thu cá nhân') },
    { k: 'role', label: 'Vai trò trong ngân sách', type: 'select', options: Object.entries(E.ROLES) },
    { k: 'valuation', label: 'Định giá', type: 'select', options: ['Số dư', 'Giá thị trường'] },
    { k: 'opening_balance', label: 'Số dư đầu kỳ (đồng)', type: 'money', hint: 'Thẻ tín dụng / ví trả sau: nhập hạn mức còn lại lúc bắt đầu' },
    { k: 'credit_limit', label: 'Hạn mức tín dụng (đồng)', type: 'money', half: true },
    { k: 'interest_rate', label: 'Lãi suất / năm', type: 'pct', half: true },
    { k: 'sort', label: 'Thứ tự hiển thị', type: 'num', half: true },
    { k: 'note', label: 'Ghi chú' },
  ];
  function openAcc(a) {
    App.formSheet({ title: a ? 'Sửa tài khoản' : 'Thêm tài khoản', fields: accFields,
      values: a ? Object.assign({}, a, { opening_balance: +a.opening_balance || 0, credit_limit: +a.credit_limit || '', interest_rate: +a.interest_rate || '', sort: +a.sort || '' }) : { asset_class: E.ASSET_CLASSES[0], role: 'other', valuation: 'Số dư', sort: App.rows('Accounts').length + 1 },
      extra: '<div class="hint">Vai trò quyết định cách phân bổ ngân sách theo tài khoản: chỉ một tài khoản "chi tiêu chính" nhận phần còn lại.</div>',
      onSave: (d) => {
        const name = d.name.trim();
        if (App.rows('Accounts').some((x) => x.name === name && (!a || x.id !== a.id))) { App.toast('Tên tài khoản đã tồn tại', true); return false; }
        const row = Object.assign({}, a || { id: uid('acc'), bank_balance: '' }, d, { name, credit_limit: d.credit_limit || 0, interest_rate: d.interest_rate || 0 });
        const ops = [];
        if (d.role === 'main') App.rows('Accounts').filter((x) => x.role === 'main' && (!a || x.id !== a.id)).forEach((x) => ops.push({ op: 'save', table: 'Accounts', rows: [Object.assign({}, x, { role: 'other' })] }));
        ops.push({ op: 'save', table: 'Accounts', rows: [row] });
        if (a) ops.push(...renameAccount(a.name, name));
        App.commit(ops);
      },
      onDelete: a ? () => {
        const n = App.rows('Transactions').filter((t) => t.account === a.name).length;
        if (n) { App.toast(`Còn ${n} giao dịch dùng tài khoản này, hãy chuyển trước khi xóa`, true); return; }
        App.remove('Accounts', a.id); App.closeSheet();
      } : null });
  }
  function catFields(m) {
    return [
      { k: 'group', label: 'Nhóm', required: true, list: 'grpList' },
      { k: 'item', label: 'Hạng mục', required: true },
      { k: 'class', label: 'Phân loại', type: 'select', options: E.CLASSES.map((c) => [c, c + ' – ' + E.CLASS_LABELS[c]]) },
      { k: 'direction', label: 'Chiều tiền của nhóm', type: 'select', options: [['Cash Out', 'Tiền ra (chi)'], ['Cash In', 'Tiền vào (thu)'], ['Both', 'Cả hai (chuyển nội bộ, không tính thu chi)']] },
      { k: 'budget_rule', label: 'Cách lập ngân sách', type: 'select', options: Object.entries(E.BUDGET_RULES) },
      { k: 'le_rule', label: 'Dự báo tháng hiện tại', type: 'select', options: [['', 'Ngân sách trừ thực tế'], ['receivable_now', 'Thu hết công nợ đang phải thu'], ['card_now', 'Trả hết dư nợ thẻ (ngoài trả góp)'], ['paylater_now', 'Trả hết dư nợ ví trả sau'], ['installments', 'Theo lịch trả góp còn lại']] },
      { k: 'sort', label: 'Thứ tự', type: 'num' },
    ];
  }
  function openCat(c, group) {
    const m = App.state.model;
    App.formSheet({ title: c ? 'Sửa hạng mục' : 'Thêm hạng mục', fields: catFields(m),
      values: c ? Object.assign({}, c, { sort: +c.sort }) : { group: group || '', class: 'Cost', direction: group ? m.groupDir[group] : 'Cash Out', sort: (Math.max(0, ...App.rows('Categories').filter((x) => !group || x.group === group).map((x) => +x.sort || 0)) + 0.5) },
      extra: `<datalist id="grpList">${m.groupOrder.map((g) => `<option value="${esc(g)}">`).join('')}</datalist><div class="hint">Chiều tiền áp dụng cho cả nhóm. Phân loại Income / Cost được tính vào "Thu nhập trừ chi phí".</div>`,
      onSave: (d) => {
        const item = d.item.trim(), grp = d.group.trim();
        if (App.rows('Categories').some((x) => x.item === item && (!c || x.id !== c.id))) { App.toast('Hạng mục đã tồn tại', true); return false; }
        const ops = [{ op: 'save', table: 'Categories', rows: [Object.assign({}, c || { id: uid('cat') }, d, { item, group: grp })] }];
        // đồng bộ chiều tiền cho các hạng mục cùng nhóm
        App.rows('Categories').filter((x) => x.group === grp && x.direction !== d.direction && (!c || x.id !== c.id)).forEach((x) => ops.push({ op: 'save', table: 'Categories', rows: [Object.assign({}, x, { direction: d.direction })] }));
        if (c && (c.item !== item || c.group !== grp)) ops.push(...renameItem(c.item, item, grp));
        App.commit(ops);
        if (group || c) setTimeout(() => App.actions.catGroup({ dataset: { g: grp } }), 260);
      },
      onDelete: c ? () => {
        const n = App.rows('Transactions').filter((t) => t.item === c.item).length;
        if (n) { App.toast(`Còn ${n} giao dịch dùng hạng mục này`, true); return; }
        App.commit([{ op: 'remove', table: 'Categories', ids: [c.id] }, { op: 'remove', table: 'Budget', ids: App.rows('Budget').filter((b) => b.item === c.item).map((b) => b.id) }]); App.closeSheet();
      } : null });
  }

  Object.assign(App.actions, {
    accAdd: () => openAcc(null),
    accEdit: (el) => openAcc(App.rows('Accounts').find((a) => String(a.id) === el.dataset.id)),
    catAdd: () => openCat(null),
    catGroup: (el) => {
      const g = el.dataset.g; const m = App.state.model;
      const cats = App.rows('Categories').filter((c) => c.group === g).sort((a, b) => a.sort - b.sort);
      App.sheet(`<h3>${esc(g)}<button class="icon-btn" data-close>${App.icon('x')}</button></h3><div class="list">${cats.map((c) => `<div class="li" data-cid="${esc(c.id)}"><div class="grow"><div class="t">${esc(c.item)}</div><div class="d">${esc(c.class)}${c.budget_rule ? ', ngân sách tự động' : ''}${c.le_rule ? ', dự báo tự động' : ''}</div></div></div>`).join('')}</div>
        <div class="btns"><button class="btn" data-add>Thêm hạng mục vào nhóm</button></div>`, (sh) => {
        sh.querySelector('[data-close]').onclick = () => App.closeSheet();
        sh.querySelectorAll('[data-cid]').forEach((li) => li.addEventListener('click', () => openCat(App.rows('Categories').find((c) => c.id === li.dataset.cid))));
        sh.querySelector('[data-add]').onclick = () => openCat(null, g);
      });
    },
    setGeneral: () => {
      const g = App.state.model.settings.general; const F = App.state.model.settings.forecast || {};
      const r = App.yearRange(); const years = []; for (let y = r.max; y >= r.min; y--) years.push([String(y), 'Năm ' + y + ' (T1 – T12)']);
      App.formSheet({ title: 'Năm tài chính & dự báo', values: { year: String(App.viewYear()), reportMonth: g.reportMonth, method: F.method || 'budget', months: F.months || 3 },
        fields: [{ k: 'year', label: 'Năm tài chính đang xem', type: 'select', options: years },
          { k: 'reportMonth', label: 'Tháng báo cáo (để trống = tháng của giao dịch mới nhất)', type: 'month' },
          { k: 'method', label: 'Dự báo các tháng tới theo', type: 'select', options: [['budget', 'Ngân sách đã lập'], ['avg3', 'Trung bình thực tế các tháng gần nhất']] },
          { k: 'months', label: 'Số tháng gần nhất để tính trung bình', type: 'num', hint: 'Mặc định 3 tháng, tối đa 12' }],
        extra: '<div class="hint">Mỗi năm tài chính tính từ tháng 1 đến tháng 12. Năm đã qua hiển thị số thực tế; tháng hiện tại và các tháng tới là dự báo.</div>',
        onSave: (d) => {
          App.saveSetting('general', { reportMonth: d.reportMonth });
          App.saveSetting('forecast', { method: d.method === 'avg3' ? 'avg3' : 'budget', months: Math.max(1, Math.min(12, Math.round(d.months || 3))) });
          App.setYear(+d.year);
        } });
    },
    setPit: () => {
      const p = App.state.model.settings.pit;
      const br = p.brackets.map((b, i) => `<div class="grid2"><label class="field"><span>Bậc ${i + 1}: TNTT từ (đ/tháng)</span><input class="input" name="bf${i}" inputmode="decimal" value="${money(b.from)}"></label><label class="field"><span>Thuế suất (%)</span><input class="input" name="br${i}" inputmode="decimal" value="${+(b.rate * 100).toFixed(4)}"></label></div>`).join('');
      App.formSheet({ title: 'Thuế TNCN từ tiền lương', values: p,
        fields: [{ k: 'selfDeduction', label: 'Giảm trừ bản thân (đ/tháng)', type: 'money' }, { k: 'dependentDeduction', label: 'Giảm trừ mỗi người phụ thuộc (đ/tháng)', type: 'money' }, { k: 'flatRate', label: 'Tỷ lệ khấu trừ cố định (việc phụ, thử việc)', type: 'pct' },
          { k: 'flatThreshold', label: 'Mức chi từ đó phải khấu trừ (đồng/lần)', type: 'money' }, { k: 'bonusMonth', label: 'Tháng chi thưởng (1–12)', type: 'num', half: true }, { k: 'refundMonth', label: 'Tháng nhận hoàn thuế (năm sau)', type: 'num', half: true },
          { k: 'refundMethod', label: 'Cách lấy số hoàn thuế năm đầu', type: 'select', options: ['Tính toán', 'Thủ công'] }, { k: 'refundManual', label: 'Hoàn thuế năm đầu – nhập tay', type: 'money' }],
        extra: '<div class="section"><h2>Biểu thuế lũy tiến</h2>' + br + '<div class="hint">Số trừ rút gọn tự tính theo các bậc.</div></div>',
        onSave: (d, form) => {
          const brackets = p.brackets.map((_, i) => ({ from: App.parseMoney(form[`bf${i}`].value), rate: App.parseNum(form[`br${i}`].value) / 100 }));
          if (brackets.some((b) => isNaN(b.from) || isNaN(b.rate))) { App.toast('Biểu thuế không hợp lệ', true); return false; }
          App.saveSetting('pit', Object.assign({}, d, { brackets }));
        } });
    },
    setIns: () => App.formSheet({ title: 'Bảo hiểm bắt buộc', values: App.state.model.settings.ins,
      fields: [{ k: 'bhxh', label: 'BHXH', type: 'pct', half: true }, { k: 'bhyt', label: 'BHYT', type: 'pct', half: true }, { k: 'bhtn', label: 'BHTN', type: 'pct', half: true }, { k: 'employeeRate', label: 'Tỷ lệ NLĐ đóng (tính BHXH một lần)', type: 'pct', half: true },
        { k: 'capSocial', label: 'Lương tối đa đóng BHXH, BHYT (đ/tháng)', type: 'money' }, { k: 'capUnemp', label: 'Lương tối đa đóng BHTN (đ/tháng)', type: 'money' }],
      onSave: (d) => App.saveSetting('ins', d) }),
    setPayroll: () => App.formSheet({ title: 'Kỳ tính lương', values: App.state.model.settings.payroll,
      fields: [{ k: 'method', label: 'Cách xác định ngày chốt', type: 'select', options: ['Ngày làm việc cuối cùng', 'Ngày cố định'] }, { k: 'fixedDay', label: 'Ngày cố định (nếu chọn "Ngày cố định")', type: 'num', half: true }, { k: 'earlyDays', label: 'Cho phép lương về sớm (ngày làm việc)', type: 'num', half: true },
        { k: 'group', label: 'Áp dụng cho nhóm', type: 'select', options: App.state.model.groupOrder }],
      extra: '<div class="hint">Giao dịch thuộc nhóm trên nhận từ ngày chốt trở đi sẽ tính vào tháng sau. Số dư tài khoản vẫn theo ngày thực tế. Không tính ngày lễ.</div>',
      onSave: (d) => App.saveSetting('payroll', d) }),
    setSaving: () => App.formSheet({ title: 'Tỷ lệ để dành theo tổng thu', values: App.state.model.settings.saving,
      fields: [{ k: 'oddPct', label: 'Gửi tiết kiệm – tháng lẻ', type: 'pct' }, { k: 'evenPct', label: 'Gửi tiết kiệm – tháng chẵn', type: 'pct' }, { k: 'investPct', label: 'Mua vàng / đầu tư', type: 'pct' }],
      extra: '<div class="hint">Áp dụng cho hạng mục có cách lập ngân sách "gửi tiết kiệm = % tổng thu" và "đầu tư = % tổng thu", làm tròn đến 100.000 đ.</div>',
      onSave: (d) => App.saveSetting('saving', d) }),
    setCompat: () => {
      const on = App.state.model.settings.compat.investAddBack !== false;
      App.formSheet({ title: 'Cách phân bổ khoản đầu tư', values: { fix: on }, fields: [{ k: 'fix', label: 'Chỉ trừ tiền đầu tư một lần khỏi tài khoản chính', type: 'check' }],
        extra: '<div class="info-box">Trong file Excel gốc, dòng "Tổng thay đổi số dư" chưa cộng lại khoản Đầu tư (vàng, cổ phiếu) như các khoản chuyển nội bộ khác, nên số dư dự báo của tài khoản chính bị trừ khoản này hai lần. Bật để sửa; tắt để ra đúng con số của Excel gốc.</div>',
        onSave: (d) => App.saveSetting('compat', { investAddBack: !!d.fix }) });
    },
    setInfl: () => {
      const rows = App.rows('InflationCoef').slice().sort((a, b) => a.year - b.year);
      App.sheet(`<h3>Hệ số trượt giá BHXH<button class="icon-btn" data-close>${App.icon('x')}</button></h3><form id="inf">${rows.map((r) => `<div class="grid2"><label class="field"><span>Năm</span><input class="input" value="${esc(r.year)}" disabled></label><label class="field"><span>Hệ số</span><input class="input" inputmode="decimal" name="c_${esc(r.id)}" value="${esc(r.coef)}"></label></div>`).join('')}
        <div class="grid2"><label class="field"><span>Thêm năm</span><input class="input" name="_ny" inputmode="numeric"></label><label class="field"><span>Hệ số</span><input class="input" name="_nc" inputmode="decimal"></label></div><div class="btns"><button class="btn pri" type="submit">Lưu</button></div></form>`, (sh) => {
        sh.querySelector('[data-close]').onclick = () => App.closeSheet();
        sh.querySelector('#inf').addEventListener('submit', (e) => {
          e.preventDefault(); const f = e.target;
          const out = rows.map((r) => Object.assign({}, r, { coef: App.parseNum(f.querySelector(`[name="c_${r.id}"]`).value) }));
          if (f._ny.value && f._nc.value) out.push({ id: String(+f._ny.value), year: +f._ny.value, coef: App.parseNum(f._nc.value) });
          App.save('InflationCoef', out); App.closeSheet();
        });
      });
    },
    backup: () => {
      const data = { app: 'my-budget-planning', exported_at: new Date().toISOString(), tables: App.state.tables };
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'sao-luu-ngan-sach-' + E.todayStr() + '.json'; a.click();
    },
    restore: () => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
      inp.onchange = async () => {
        try {
          const d = JSON.parse(await inp.files[0].text()); const t = d.tables || d;
          if (!t.Categories) throw new Error('File không đúng định dạng sao lưu');
          if (!(await App.confirm('Thay toàn bộ dữ liệu hiện tại bằng file này?', 'Khôi phục'))) return;
          App.commit(Object.keys(window.Schema.TABLES).map((k) => ({ op: 'replace', table: k, rows: t[k] || [] })));
          App.toast('Đã khôi phục dữ liệu');
        } catch (e) { App.toast('Không đọc được file: ' + e.message, true); }
      };
      inp.click();
    },
    openSetup: () => App.go('setup'),
    wipe: async () => {
      if (!(await App.confirm('Xóa toàn bộ dữ liệu của tài khoản này? Không thể hoàn tác.', 'Xóa hết'))) return;
      App.commit(Object.keys(window.Schema.TABLES).map((k) => ({ op: 'replace', table: k, rows: [] })));
      App.toast('Đã xóa dữ liệu');
    },
    changePw: () => App.formSheet({ title: 'Đổi mật khẩu', fields: [{ k: 'old', label: 'Mật khẩu hiện tại', type: 'password', ac: 'current-password' }, { k: 'nw', label: 'Mật khẩu mới (tối thiểu 6 ký tự)', type: 'password', ac: 'new-password' }, { k: 'nw2', label: 'Nhập lại mật khẩu mới', type: 'password', ac: 'new-password' }],
      extra: App.userHidden(App.state.session && App.state.session.user && App.state.session.user.email),
      onSave: async (d, form) => {
        if (String(d.nw || '').length < 6) return 'Mật khẩu mới tối thiểu 6 ký tự';
        if (d.nw !== d.nw2) return 'Hai mật khẩu mới chưa khớp';
        try {
          await API.call('changePassword', { oldPassword: d.old, newPassword: d.nw });
          const ok = await App.verifyNewPassword(App.state.session.user.email, d.nw);
          App.toast(ok ? 'Đã đổi mật khẩu và đăng nhập thử thành công' : 'Đã đổi mật khẩu', !ok);
        }
        catch (e) { const eb = form.querySelector('.err-box'); eb.textContent = e.message; eb.classList.remove('hidden'); return false; }
      } }),
    deleteAccount: () => App.formSheet({ title: 'Xóa tài khoản', saveLabel: 'Xóa vĩnh viễn',
      fields: [{ k: 'pw', label: 'Nhập mật khẩu để xác nhận', type: 'password', ac: 'current-password' }],
      extra: '<div class="err-box" style="margin-top:8px">Tài khoản và toàn bộ dữ liệu sẽ bị xóa vĩnh viễn khỏi hệ thống, không thể khôi phục. Nên xuất bản sao lưu trước.</div>',
      onSave: async (d, form) => {
        try { await API.call('deleteAccount', { password: d.pw }); const uidk = 'mbp_cache_' + App.state.session.user.user_id; try { localStorage.removeItem(uidk); localStorage.removeItem(uidk + '_q'); } catch (x) { /* bỏ qua */ } App.state.queue = []; API.setSession(null); App.toast('Đã xóa tài khoản'); App.logout(true); }
        catch (e) { const eb = form.querySelector('.err-box.hidden') || form.querySelector('.err-box'); eb.textContent = e.message; eb.classList.remove('hidden'); return false; }
      } }),
    theme: () => { const order = ['auto', 'light', 'dark']; App.ui.theme = order[(order.indexOf(App.ui.theme || 'auto') + 1) % 3]; App.saveUI(); App.applyTheme(); App.render(); },
  });
  App.applyTheme = () => { const t = App.ui.theme || 'auto'; if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t); };
})();
