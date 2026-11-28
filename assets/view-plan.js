/* view-plan.js – sheet "Kế hoạch": lương & thuế TNCN, lộ trình thu nhập, quyết toán năm, BHXH một lần, mục tiêu dài hạn */
(function () {
  const App = window.App; const E = window.Engine;
  const { esc, money, compact, unitFmt, sgnCls, mLabel, pct, dLabel, uid } = App;
  const TABS = [['salary', 'Lương & thuế'], ['road', 'Lộ trình thu nhập'], ['annual', 'Quyết toán năm'], ['bhxh', 'BHXH một lần'], ['long', 'Mục tiêu dài hạn']];

  App.views.plan = (m) => {
    const tab = App.ui.planTab || 'salary';
    const seg = `<div class="chips" style="margin-bottom:12px">${TABS.map(([k, l]) => `<button class="chip ${tab === k ? 'on' : ''}" data-act="planTab" data-v="${k}">${l}</button>`).join('')}</div>`;
    const body = { salary, road, annual, bhxh, long }[tab](m);
    return App.topbar('Kế hoạch', 'Lương, thuế, BHXH, mục tiêu', { unit: tab !== 'bhxh', back: true, year: true }) + `<div class="page">${seg}${body}</div>`;
  };

  const tbl = (head, rows) => `<div class="tbl-wrap"><table class="t"><thead>${head}</thead><tbody>${rows}</tbody></table></div>`;

  function salary(m) {
    const P = m.plan; const ri = m.months.indexOf(m.reportMonth);
    const head = '<tr><th>Chỉ tiêu</th>' + P.monthly.map((x, i) => `<th class="${i === ri ? 'cur' : ''}">${mLabel(x.mk)}</th>`).join('') + '<th>Tổng</th></tr>';
    const line = (label, k, cls, noTotal, editable) => `<tr class="${cls || ''}"><td>${esc(label)}</td>${P.monthly.map((x, i) => `<td class="${i === ri ? 'cur ' : ''}${editable ? 'edit' : ''}" ${editable ? `data-act="planMonth" data-mk="${x.mk}"` : ''}>${typeof x[k] === 'string' ? esc(x[k]) : unitFmt(x[k])}</td>`).join('')}<td>${noTotal ? '' : unitFmt(P.monthly.reduce((s, x) => s + (Number(x[k]) || 0), 0))}</td></tr>`;
    const sec = (t) => `<tr class="sec"><td colspan="${P.monthly.length + 2}">${t}</td></tr>`;
    const rows = sec('Thông tin nhập') + line('Lương gross việc chính (theo lộ trình)', 'road', '', true) + line('Lương gross nhập tay (tháng lẻ, thử việc) ✎', 'manual', '', true, true) + line('Cách khấu trừ thuế ✎', 'method', '', true, true)
      + line('Lương gross việc chính được dùng', 'used', 'group') + line('Thưởng việc chính (gross)', 'bonusMain') + line('Lương gross việc phụ', 'side') + line('Thưởng việc phụ (gross)', 'bonusSide')
      + sec('Bảo hiểm bắt buộc (phần mình đóng)') + line('Lương làm căn cứ đóng bảo hiểm', 'insBase', '', true) + line('BHXH', 'bhxh') + line('BHYT', 'bhyt') + line('BHTN', 'bhtn') + line('Tổng bảo hiểm', 'insTotal', 'group')
      + sec('Thuế TNCN việc chính') + line('Giảm trừ gia cảnh', 'deduction', '', true) + line('Thu nhập tính thuế – chưa gồm thưởng', 'tiNoBonus', '', true) + line('Thu nhập tính thuế – gồm thưởng', 'tiBonus', '', true)
      + line('Thuế bị khấu trừ – lương', 'taxSalary') + line('Thuế bị khấu trừ – gồm thưởng', 'taxWithBonus') + line('Thuế khấu trừ việc phụ', 'taxSide')
      + sec('Thực nhận (tự chuyển sang Ngân sách)') + line('Lương công việc chính', 'netMain') + line('Lương việc phụ (freelance)', 'netSide') + line('Thưởng công việc chính', 'netBonusMain') + line('Thưởng việc phụ', 'netBonusSide') + line('Hoàn thuế TNCN', 'taxRefund') + line('Tổng thực nhận', 'totalNet', 'total');
    return `<div class="hint" style="margin-top:0">Lương theo lộ trình năm (tab Lộ trình thu nhập). Chạm ô có dấu ✎ để nhập lương tháng lẻ hoặc đổi cách khấu trừ (Lũy tiến / Cố định 10%). Thực nhận tự chuyển sang Ngân sách cho các hạng mục đang để "Tự động".</div>` + tbl(head, rows);
  }

  function road(m) {
    const rows = App.rows('IncomePlan').slice().sort((a, b) => a.year - b.year);
    const head = '<tr><th>Chỉ tiêu</th>' + rows.map((r) => `<th class="edit" data-act="roadEdit" data-id="${esc(r.id)}">${esc(r.year)} ✎</th>`).join('') + '</tr>';
    const line = (label, k, f) => `<tr><td>${label}</td>${rows.map((r) => `<td class="edit" data-act="roadEdit" data-id="${esc(r.id)}">${f(r[k])}</td>`).join('')}</tr>`;
    const nf = (v) => (v === '' || v === null || v === undefined ? '' : (+v).toLocaleString('vi-VN', { maximumFractionDigits: 2 }));
    return `<div class="hint" style="margin-top:0">Lộ trình thu nhập theo năm (giống mục 5 sheet Thiết lập). Chạm vào cột năm để sửa.</div>` + tbl(head,
      line('Lương gross việc chính (đ/tháng)', 'gross_main', (v) => unitFmt(+v || 0)) + line('% lương đóng bảo hiểm so với gross', 'ins_pct', (v) => pct(v === '' ? 1 : +v, 0))
      + line('Lương gross việc phụ (đ/tháng)', 'gross_side', (v) => unitFmt(+v || 0)) + line('Thưởng việc chính (số tháng lương)', 'bonus_main_months', nf)
      + line('Thưởng việc phụ (số tháng lương)', 'bonus_side_months', nf) + line('Số người phụ thuộc', 'dependents', nf))
      + `<div class="btns"><button class="btn" data-act="roadAdd">Thêm năm</button></div>`;
  }

  function annual(m) {
    const P = m.plan; const ys = P.years;
    const head = '<tr><th>Chỉ tiêu</th>' + ys.map((y) => `<th>${y}${P.annual[y].inHorizon ? '' : '<br><span style="font-weight:500;color:var(--ink-3)">ước tính</span>'}</th>`).join('') + '</tr>';
    const line = (label, f, cls) => `<tr class="${cls || ''}"><td>${label}</td>${ys.map((y) => `<td>${f(y)}</td>`).join('')}</tr>`;
    const a = (k) => (y) => unitFmt(P.annual[y][k]);
    const v = (k) => (y) => unitFmt(P.avg[y][k]);
    const sec = (t) => `<tr class="sec"><td colspan="${ys.length + 1}">${t}</td></tr>`;
    const tp = m.settings.taxPre;
    return `<div class="card"><div class="row between"><b>Số liệu đầu năm ${P.firstYear} trước khi bảng tháng bắt đầu</b><button class="btn sm" data-act="taxPre">Sửa</button></div>
      <div class="kv" style="margin-top:8px"><div class="k">Thu nhập việc chính (gross)</div><div class="v">${money(tp.incomeMain)}</div><div class="k">Bảo hiểm đã đóng</div><div class="v">${money(tp.insurance)}</div><div class="k">Thuế đã khấu trừ</div><div class="v">${money(tp.taxWithheld)}</div></div></div>
      <div style="margin-top:10px">${tbl(head, sec('Quyết toán năm') + line('Thu nhập việc chính (gồm thưởng)', a('incomeMain')) + line('Thu nhập việc phụ (gồm thưởng)', a('incomeSide')) + line('Bảo hiểm bắt buộc', a('insurance')) + line('Giảm trừ gia cảnh', a('deduction'))
        + line('Thu nhập tính thuế', a('taxable'), 'group') + line('Thuế TNCN phải nộp cả năm', a('taxYear'), 'group') + line('Thuế đã khấu trừ – việc chính', a('withheldMain')) + line('Thuế đã khấu trừ – việc phụ', a('withheldSide'))
        + line('Được hoàn (+) / phải nộp thêm (−)', (y) => `<span class="${sgnCls(P.annual[y].refund)}">${unitFmt(P.annual[y].refund)}</span>`, 'total') + line('Thuế suất hiệu dụng', (y) => pct(P.annual[y].effRate, 2)) + line('Tiền hoàn thuế đưa vào dòng tiền (nhận năm sau)', a('toCash'))
        + sec('Bình quân mỗi tháng (dùng cho Mục tiêu dài hạn)') + line('Bảo hiểm bắt buộc mỗi tháng', v('insM')) + line('Thu nhập tính thuế mỗi tháng – lương', v('tiM')) + line('Thu nhập tính thuế – tháng có thưởng', v('tiMB')) + line('Thuế khấu trừ mỗi tháng – lương', v('taxM')) + line('Thuế khấu trừ – tháng có thưởng', v('taxMB'))
        + line('Lương việc chính (net)', v('netMain')) + line('Lương việc phụ (net)', v('netSide')) + line('Thưởng việc chính (net, /12)', v('netBonusMain')) + line('Thưởng việc phụ (net, /12)', v('netBonusSide')) + line('Hoàn thuế nhận trong năm (/12)', v('refund')) + line('Tổng thực nhận bình quân mỗi tháng', v('total'), 'total'))}</div>
      <div class="hint">Năm tài chính đang xem lấy theo bảng tháng; các năm sau ước tính theo lộ trình. Cách lấy số hoàn thuế năm đầu: ${esc(m.settings.pit.refundMethod)} (đổi trong Thiết lập → Thuế TNCN).</div>`;
  }

  function bhxh(m) {
    const b = m.plan.bhxh;
    const rows = b.rows.map((r) => `<tr class="tap" data-act="bhEdit" data-id="${esc(r.id)}"><td>${dLabel(r.from)} – ${dLabel(r.to)}</td><td>${money(r.gross)}</td><td>${pct(r.ratio, 0)}</td><td>${money(r.salary)}</td><td>${r.months}</td><td>${money(r.paid)}</td><td>${r.coef}</td><td>${money(r.adj)}</td><td>${money(r.adjAmount)}</td><td class="l"><span class="ok-badge ${r.check === 'OK' ? 'ok' : 'bad'}">${r.check}</span></td></tr>`).join('');
    return `<div class="card"><div class="kv"><div class="k">Tổng số tháng đóng</div><div class="v">${b.totalMonths} tháng</div><div class="k">Lương bình quân đã điều chỉnh</div><div class="v">${b.avgAdj.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tr</div>
      <div class="k">Số năm đóng trước 2014 (quy đổi)</div><div class="v">${b.yBefore}</div><div class="k">Số năm đóng từ 2014 (quy đổi)</div><div class="v">${b.yAfter}</div><div class="k">Số tháng lương được nhận</div><div class="v">${b.benefitMonths}</div>
      <div class="sep"></div><div class="k"><b>BHXH một lần dự kiến</b></div><div class="v">${b.lump.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr</div><div class="k">Tình trạng</div><div class="v"><span class="ok-badge ${b.status === 'OK' ? 'ok' : 'bad'}">${b.status}</span></div></div></div>
      <div class="section"><h2>Quá trình đóng BHXH</h2>${tbl('<tr><th>Giai đoạn</th><th>Lương gross</th><th>Tỷ lệ</th><th>Lương đóng</th><th>Số tháng</th><th>NLĐ đóng</th><th>Hệ số</th><th>Lương sau đ/c</th><th>Tiền sau đ/c</th><th class="l">Kiểm tra</th></tr>', rows || '<tr><td colspan="10" class="l muted">Chưa có giai đoạn nào</td></tr>')}
      <div class="hint">Mỗi giai đoạn nằm trong một năm. Để trống lương gross / tỷ lệ thì tự lấy theo Lộ trình thu nhập của năm đó. Hệ số trượt giá chỉnh trong Thiết lập.</div>
      <div class="btns"><button class="btn" data-act="bhAdd">Thêm giai đoạn</button></div></div>`;
  }

  function long(m) {
    const L = m.plan.long; const LT = m.settings.longTerm;
    const labels = LT.bigLabels || ['Khoản lớn 1', 'Khoản lớn 2', 'Khoản lớn 3'];
    const head = '<tr><th>Chỉ tiêu</th>' + L.map((r) => `<th class="edit" data-act="ltEdit" data-id="${esc(r.raw.id)}">${r.year} ✎</th>`).join('') + '</tr>';
    const line = (label, f, cls) => `<tr class="${cls || ''}"><td>${label}</td>${L.map((r) => `<td>${f(r)}</td>`).join('')}</tr>`;
    const u = (f) => (r) => unitFmt(f(r));
    const sec = (t) => `<tr class="sec"><td colspan="${L.length + 1}">${t}</td></tr>`;
    const EXP = [['housing', 'Nhà ở'], ['food', 'Ăn uống'], ['living', 'Sinh hoạt'], ['social', 'Xã hội & quà tặng'], ['health', 'Sức khỏe & bảo hiểm'], ['education', 'Học tập & phát triển'], ['travel', 'Du lịch'], ['family', 'Gia đình'], ['obligations', 'Nghĩa vụ tài chính'], ['advances', 'Tạm ứng & cho vay'], ['taxes', 'Thuế & phí'], ['other', 'Chi khác']];
    const fc = m.cashflow.closeCash[m.cashflow.closeCash.length - 1];
    const mx = Math.max(1, ...L.map((r) => Math.abs(r.endAcc)));
    const bars = L.map((r, i) => { const h = Math.abs(r.endAcc) / mx * 90; return `<rect x="${i * 40 + 8}" y="${r.endAcc >= 0 ? 100 - h : 100}" width="24" height="${Math.max(1, h)}" rx="3" fill="${r.endAcc >= 0 ? 'var(--green)' : 'var(--red)'}"/><text x="${i * 40 + 20}" y="${r.endAcc >= 0 ? 112 : 96 - h}" text-anchor="middle">${String(r.year).slice(2)}</text>`; }).join('');
    return `<div class="card"><div class="row between"><b>Giả định</b><button class="btn sm" data-act="ltAssume">Sửa</button></div>
      <div class="kv" style="margin-top:8px"><div class="k">Lãi suất tiết kiệm / năm</div><div class="v">${pct(LT.rate)}</div><div class="k">Lạm phát chi tiêu / năm</div><div class="v">${pct(LT.inflation)}</div>
      <div class="k">Mục tiêu tích lũy cuối kỳ kế hoạch</div><div class="v">${money(LT.target)}</div><div class="k">Dự báo tiền cuối ${mLabel(m.months[m.months.length - 1])} (Dòng tiền)</div><div class="v ${sgnCls(fc - LT.target)}">${money(fc)}</div><div class="k">Năm sinh</div><div class="v">${LT.birthYear}</div></div></div>
      <div class="card" style="margin-top:10px"><b>Tích lũy cuối năm</b><svg class="chart" viewBox="0 0 ${Math.max(200, L.length * 40 + 16)} 118">${bars}<line x1="0" x2="${L.length * 40 + 16}" y1="100" y2="100" stroke="var(--line)"/></svg></div>
      <div style="margin-top:10px">${tbl(head, line('Tuổi', (r) => r.age) + line('Kinh nghiệm (năm)', (r) => r.experience)
        + line('Tổng thu nhập', u((r) => r.incomeYear), 'group') + line('Tổng chi tiêu', u((r) => -r.expenseYear), 'group') + line('Tiết kiệm trong năm', (r) => `<span class="${sgnCls(r.saving)}">${unitFmt(r.saving)}</span>`, 'total') + line('Tỷ lệ tiết kiệm', (r) => pct(r.rate))
        + line('Tích lũy đầu năm', u((r) => r.startAcc)) + line('Lãi tiết kiệm', u((r) => r.interest)) + line('Khoản thu / chi lớn theo kế hoạch', u((r) => r.big)) + line(esc(labels[0]), u((r) => r.big1), 'item') + line(esc(labels[1]), u((r) => r.big2), 'item') + line(esc(labels[2]), u((r) => r.big3), 'item')
        + line('Tích lũy cuối năm', (r) => `<span class="${sgnCls(r.endAcc)}">${unitFmt(r.endAcc)}</span>`, 'total')
        + sec('Thu nhập theo tháng') + line('Lương công việc chính', u((r) => r.incM.main), 'item') + line('Lương công việc phụ', u((r) => r.incM.side), 'item') + line('Thưởng công việc chính', u((r) => r.incM.bonusMain), 'item') + line('Thưởng công việc phụ', u((r) => r.incM.bonusSide), 'item') + line('Khoản thu hồi / hoàn ứng ✎', u((r) => r.incM.recovery), 'item') + line('Hoàn thuế / (nộp thêm) quyết toán', u((r) => r.incM.refund), 'item') + line('Tổng thu nhập / tháng', u((r) => r.incMonth), 'group')
        + sec('Chi tiêu theo tháng ✎') + EXP.map(([k, l]) => line(l, u((r) => r.expM[k]), 'item')).join('') + line('Tổng chi tiêu / tháng', u((r) => r.expMonth), 'group'))}</div>
      <div class="hint">Thu nhập lấy từ bình quân tháng của Quyết toán năm. Chạm vào cột năm để nhập chi tiêu, khoản thu hồi và các khoản lớn.</div>`;
  }

  // ------------------------------------------------------------ hành động
  Object.assign(App.actions, {
    planTab: (el) => { App.ui.planTab = el.dataset.v; App.saveUI(); App.render(); },
    planMonth: (el) => {
      const mk = el.dataset.mk; const r = App.rows('PlanMonthly').find((x) => String(x.month).slice(0, 7) === mk) || { id: mk, month: mk, gross_manual: '', tax_method: 'Lũy tiến' };
      App.formSheet({
        title: 'Lương ' + mLabel(mk), values: { gross_manual: r.gross_manual === '' ? '' : Number(r.gross_manual), tax_method: r.tax_method || 'Lũy tiến' },
        fields: [{ k: 'gross_manual', label: 'Lương gross nhập tay (để trống = theo lộ trình)', type: 'money', hint: 'Ví dụ tháng lẻ: 60000000*12/22' }, { k: 'tax_method', label: 'Cách khấu trừ thuế', type: 'select', options: [['Lũy tiến', 'Lũy tiến (biểu thuế)'], ['Cố định', 'Cố định 10% (thử việc, chưa ký HĐ)']] }],
        onSave: (d) => App.save('PlanMonthly', { id: mk, month: mk, gross_manual: d.gross_manual, tax_method: d.tax_method }),
      });
    },
    roadEdit: (el) => openRoad(App.rows('IncomePlan').find((r) => String(r.id) === el.dataset.id)),
    roadAdd: () => { const ys = App.rows('IncomePlan').map((r) => +r.year); const y = ys.length ? Math.max(...ys) + 1 : new Date().getFullYear(); openRoad(null, y); },
    taxPre: () => {
      const tp = App.state.model.settings.taxPre;
      App.formSheet({ title: 'Số liệu đầu năm ' + App.state.model.plan.firstYear, values: tp, fields: [{ k: 'incomeMain', label: 'Thu nhập việc chính (gross)', type: 'money' }, { k: 'insurance', label: 'Bảo hiểm đã đóng', type: 'money' }, { k: 'taxWithheld', label: 'Thuế đã khấu trừ', type: 'money' }],
        onSave: (d) => App.saveSetting('taxPre', { incomeMain: d.incomeMain || 0, insurance: d.insurance || 0, taxWithheld: d.taxWithheld || 0 }) });
    },
    bhAdd: () => openBh(null),
    bhEdit: (el) => openBh(App.rows('InsuranceHistory').find((r) => String(r.id) === el.dataset.id)),
    ltEdit: (el) => {
      const r = App.rows('LongTerm').find((x) => String(x.id) === el.dataset.id); if (!r) return;
      const labels = App.state.model.settings.longTerm.bigLabels || [];
      const f = (k, l) => ({ k, label: l, type: 'money', half: true });
      App.formSheet({ title: 'Năm ' + r.year, values: Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k === 'id' || k === 'year' ? v : v === '' ? '' : Number(v)])),
        fields: [f('recovery', 'Khoản thu hồi / hoàn ứng (đ/tháng)'), f('housing', 'Nhà ở (đ/tháng)'), f('food', 'Ăn uống'), f('living', 'Sinh hoạt'), f('social', 'Xã hội & quà tặng'), f('health', 'Sức khỏe & bảo hiểm'), f('education', 'Học tập & phát triển'), f('travel', 'Du lịch'), f('family', 'Gia đình'), f('obligations', 'Nghĩa vụ tài chính'), f('advances', 'Tạm ứng & cho vay'), f('taxes', 'Thuế & phí'), f('other', 'Chi khác'),
          f('big1', (labels[0] || 'Khoản lớn 1') + ' (cả năm, chi ghi âm)'), f('big2', (labels[1] || 'Khoản lớn 2') + ' (cả năm)'), f('big3', (labels[2] || 'Khoản lớn 3') + ' (cả năm)'), { k: 'fwd', label: 'Chép chi tiêu tháng sang các năm sau', type: 'check' }],
        onSave: (d) => {
          const keys = ['recovery', 'housing', 'food', 'living', 'social', 'health', 'education', 'travel', 'family', 'obligations', 'advances', 'taxes', 'other'];
          const rows = [Object.assign({}, r, d)]; delete rows[0].fwd;
          if (d.fwd) App.rows('LongTerm').filter((x) => +x.year > +r.year).forEach((x) => { const o = Object.assign({}, x); keys.forEach((k) => { o[k] = d[k]; }); rows.push(o); });
          App.save('LongTerm', rows);
        } });
    },
    ltAssume: () => {
      const LT = App.state.model.settings.longTerm; const lb = LT.bigLabels || [];
      App.formSheet({ title: 'Giả định dài hạn', values: Object.assign({}, LT, { l1: lb[0], l2: lb[1], l3: lb[2] }),
        fields: [{ k: 'rate', label: 'Lãi suất tiết kiệm / năm', type: 'pct' }, { k: 'inflation', label: 'Lạm phát chi tiêu / năm', type: 'pct' }, { k: 'target', label: 'Mục tiêu tích lũy cuối kỳ kế hoạch (điểm xuất phát)', type: 'money' }, { k: 'birthYear', label: 'Năm sinh', type: 'num' }, { k: 'careerStartAge', label: 'Tuổi bắt đầu đi làm', type: 'num' },
          { k: 'l1', label: 'Tên khoản lớn 1' }, { k: 'l2', label: 'Tên khoản lớn 2' }, { k: 'l3', label: 'Tên khoản lớn 3' }],
        onSave: (d) => App.saveSetting('longTerm', { rate: d.rate || 0, inflation: d.inflation || 0, target: d.target || 0, birthYear: d.birthYear || 0, careerStartAge: d.careerStartAge || 22, bigLabels: [d.l1, d.l2, d.l3] }) });
    },
  });

  function openRoad(r, year) {
    const isNew = !r;
    const v = r ? Object.assign({}, r, { gross_main: +r.gross_main || 0, ins_pct: r.ins_pct === '' ? 1 : +r.ins_pct, gross_side: +r.gross_side || 0, bonus_main_months: +r.bonus_main_months || 0, bonus_side_months: +r.bonus_side_months || 0, dependents: +r.dependents || 0 }) : { year, gross_main: 0, ins_pct: 1, gross_side: 0, bonus_main_months: 0, bonus_side_months: 0, dependents: 0 };
    App.formSheet({ title: isNew ? 'Thêm năm' : 'Lộ trình năm ' + r.year, values: v,
      fields: [{ k: 'year', label: 'Năm', type: 'num', required: true }, { k: 'gross_main', label: 'Lương gross việc chính (đ/tháng)', type: 'money' }, { k: 'ins_pct', label: 'Lương đóng bảo hiểm so với gross', type: 'pct' }, { k: 'gross_side', label: 'Lương gross việc phụ (đ/tháng)', type: 'money' },
        { k: 'bonus_main_months', label: 'Thưởng việc chính (số tháng lương)', type: 'num', hint: 'Ví dụ 4 tháng = 4/12 năm đầu: nhập 4/12' }, { k: 'bonus_side_months', label: 'Thưởng việc phụ (số tháng lương)', type: 'num' }, { k: 'dependents', label: 'Số người phụ thuộc', type: 'num' }, { k: 'fwd', label: 'Áp dụng cho các năm sau', type: 'check' }],
      onSave: (d) => {
        const base = { year: d.year, gross_main: d.gross_main || 0, ins_pct: d.ins_pct === '' ? 1 : d.ins_pct, gross_side: d.gross_side || 0, bonus_main_months: d.bonus_main_months || 0, bonus_side_months: d.bonus_side_months || 0, dependents: d.dependents || 0 };
        const rows = [Object.assign({ id: String(d.year) }, base)];
        if (r && String(r.year) !== String(d.year)) App.remove('IncomePlan', r.id, { render: false });
        if (d.fwd) App.rows('IncomePlan').filter((x) => +x.year > +d.year).forEach((x) => rows.push(Object.assign({}, base, { id: x.id, year: x.year })));
        App.save('IncomePlan', rows);
      },
      onDelete: isNew ? null : () => { App.remove('IncomePlan', r.id); App.closeSheet(); } });
  }
  function openBh(r) {
    const isNew = !r;
    App.formSheet({ title: isNew ? 'Thêm giai đoạn đóng BHXH' : 'Giai đoạn đóng BHXH', values: r ? Object.assign({}, r, { gross: r.gross === '' ? '' : +r.gross, ratio: r.ratio === '' ? '' : +r.ratio }) : {},
      fields: [{ k: 'from_date', label: 'Từ ngày', type: 'date', required: true, half: true }, { k: 'to_date', label: 'Đến ngày (cùng năm)', type: 'date', required: true, half: true }, { k: 'gross', label: 'Lương gross (để trống = theo lộ trình)', type: 'money' }, { k: 'ratio', label: 'Tỷ lệ lương đóng BH (để trống = theo lộ trình)', type: 'pct' }],
      onSave: (d) => App.save('InsuranceHistory', Object.assign({ id: r ? r.id : uid('bh') }, d)),
      onDelete: isNew ? null : () => { App.remove('InsuranceHistory', r.id); App.closeSheet(); } });
  }
})();
