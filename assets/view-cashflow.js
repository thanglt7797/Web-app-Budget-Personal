/* view-cashflow.js – sheet "Dòng tiền" (thực tế và dự báo theo tháng) */
(function () {
  const App = window.App; const E = window.Engine;
  const { esc, unitFmt, sgnCls, mLabel, pct } = App;

  App.views.cashflow = (m) => {
    const cf = m.cashflow; const B = m.budget; const N = cf.cols.length;
    const rc = cf.cols.indexOf(m.reportMonth);
    const open = App.ui.cfOpen || {};
    const allOpen = !!App.ui.cfAll;
    const sumCols = 6;
    const head = `<tr><th>Khoản mục</th>${cf.cols.map((mk, c) => `<th class="${c === rc ? 'cur' : ''}">${mLabel(mk)}<br><span style="font-weight:500;color:var(--ink-3)">${cf.colStatus[c] === 'Tháng này' ? 'Thực tế + dự báo' : cf.colStatus[c]}</span></th>`).join('')}
      <th>Lũy kế<br>thực tế</th><th>Lũy kế<br>ngân sách</th><th>Chênh<br>lệch</th><th>Cả kỳ<br>dự báo</th><th>Cả kỳ<br>ngân sách</th><th>Chênh<br>lệch</th></tr>`;
    const sec = (t) => `<tr class="sec"><td colspan="${N + 1 + sumCols}">${esc(t)}</td></tr>`;
    const cells = (vals, diffColor) => vals.map((v, c) => `<td class="${c === rc ? 'cur ' : ''}${diffColor ? sgnCls(v) : ''}">${v === null || v === undefined ? '' : unitFmt(v)}</td>`).join('');
    const sumCells = (s) => s ? `<td>${unitFmt(s.ytdA)}</td><td>${unitFmt(s.ytdB)}</td><td class="${sgnCls(s.ytdD)}">${unitFmt(s.ytdD)}</td><td>${unitFmt(s.fullF)}</td><td>${unitFmt(s.fullB)}</td><td class="${sgnCls(s.fullD)}">${unitFmt(s.fullD)}</td>` : '<td></td>'.repeat(sumCols);
    const balSum = (vals, budVals) => {
      const ri = m.months.indexOf(m.reportMonth);
      if (!budVals) return '<td></td>'.repeat(sumCols);
      const a = rc >= 0 ? vals[rc] : null, b = ri >= 0 ? budVals[ri] : null, f = vals[N - 1], fb = budVals[budVals.length - 1];
      return `<td>${unitFmt(a)}</td><td>${unitFmt(b)}</td><td class="${sgnCls(a - b)}">${unitFmt(a - b)}</td><td>${unitFmt(f)}</td><td>${unitFmt(fb)}</td><td class="${sgnCls(f - fb)}">${unitFmt(f - fb)}</td>`;
    };
    const row = (label, vals, cls, s, diff, attrs) => `<tr class="${cls || ''}" ${attrs || ''}><td>${label}</td>${cells(vals, diff)}${s || '<td></td>'.repeat(sumCols)}</tr>`;
    const flowSum = (vals, budArr, actArr) => sumCells(cf.summary(vals, budArr, actArr));
    let rows = '';
    // đầu tháng
    rows += sec('Số dư đầu tháng');
    rows += row('Tổng số dư đầu tháng', cf.openTotal, 'total');
    rows += row('Tiền trong tài khoản', cf.openCash, 'group');
    m.accounts.filter((a) => E.CASH_CLASSES.includes(a.asset_class)).forEach((a) => { rows += row(esc(a.name), cf.openBal[a.name], 'item'); });
    rows += row('Hạn mức thẻ còn lại', cf.openCredit, 'group');
    m.accounts.filter((a) => a.asset_class === E.DEBT_CLASS).forEach((a) => { rows += row(esc(a.name), cf.openBal[a.name], 'item'); });
    // thu chi
    const groupRows = (groups) => groups.forEach((g) => {
      const o = allOpen || open[g];
      const items = B.itemsByGroup[g];
      const gb = m.months.map((_, i) => items.reduce((s, it) => s + B.bud[it][i], 0));
      const ga = m.months.map((_, i) => items.reduce((s, it) => s + B.act[it][i], 0));
      rows += row(`${o ? '▾' : '▸'} ${esc(g)}`, cf.group[g], 'group tap', flowSum(cf.group[g], gb, ga), false, `data-act="cfToggle" data-g="${esc(g)}"`);
      if (o) items.forEach((it) => { rows += row(esc(it), cf.item[it], 'item', flowSum(cf.item[it], B.bud[it], B.act[it])); });
    });
    rows += sec('Thu');
    rows += row('Tổng thu', cf.income, 'total', flowSum(cf.income, B.totals.income, B.leTotals.incomeV));
    groupRows(B.incomeGroups);
    rows += sec('Chi');
    rows += row('Tổng chi', cf.expense, 'total', flowSum(cf.expense, B.totals.expense, B.leTotals.expenseV));
    groupRows(B.expenseGroups);
    rows += sec('Kết quả');
    rows += row('Thu – chi (dòng tiền ròng)', cf.net, 'total', flowSum(cf.net, B.totals.net, B.leTotals.netV), true);
    rows += row('Thu – chi theo ngân sách', cf.netBudget, '');
    rows += row('Chênh lệch so với ngân sách (+ là tốt hơn)', cf.netDiff, '', '', true);
    // cuối tháng
    rows += sec('Số dư cuối tháng');
    rows += row('Tổng số dư cuối tháng', cf.closeTotal, 'total', balSum(cf.closeTotal, B.totals.total));
    rows += row('Tiền trong tài khoản', cf.closeCash, 'group', balSum(cf.closeCash, B.totals.cash));
    m.accounts.filter((a) => E.CASH_CLASSES.includes(a.asset_class)).forEach((a) => { rows += row(esc(a.name), cf.closeBal[a.name], 'item'); });
    rows += row('Hạn mức thẻ còn lại', cf.closeCredit, 'group', balSum(cf.closeCredit, B.totals.credit));
    m.accounts.filter((a) => a.asset_class === E.DEBT_CLASS).forEach((a) => { rows += row(esc(a.name), cf.closeBal[a.name], 'item'); });
    rows += row('Tiền trong tài khoản theo ngân sách', cf.budgetCash, '');
    rows += row('Chênh lệch tiền so với ngân sách', cf.cashDiff, '', '', true);
    rows += row('Hạn mức thẻ đã dùng trong tháng', cf.cardUsed, '');
    // tài sản ròng
    rows += sec('Tài sản ròng cuối tháng');
    E.ASSET_CLASSES.forEach((k) => { rows += row(esc(k), cf.nw[k], 'item'); });
    rows += row('Tài sản ròng', cf.netWorth, 'total');
    // kiểm tra
    if (App.ui.cfChecks) {
      rows += sec('Kiểm tra số liệu – các dòng "phải bằng 0" cần đúng bằng 0');
      const ck = (k) => cf.check.map((c) => (c ? c[k] : null));
      rows += row('Tài sản ròng đầu tháng', ck('open'), 'check');
      rows += row('Thu nhập trừ chi phí', ck('effect'), 'check');
      rows += row('Lãi / lỗ do đánh giá lại vàng, cổ phiếu', ck('pl'), 'check');
      rows += row('Thu hồi / chi hộ chưa ghi đối tượng', ck('other'), 'check');
      rows += row('Tài sản ròng cuối tháng (tính lại)', ck('recalc'), 'check');
      rows += row('Chênh lệch – phải bằng 0', ck('diff'), 'total', '', true);
      rows += sec('Tiền chuyển qua lại giữa các tài khoản trong tháng');
      E.TRANSFER_CLASSES.forEach((k) => { rows += row(esc(k), cf.transfers.map((t) => (t ? t.rows[k] : null)), 'check'); });
      rows += row('Tổng tiền chuyển – phải bằng 0', cf.transfers.map((t) => (t ? t.total : null)), 'total', '', true);
      rows += row('Thay đổi số tiền người khác đang nợ mình', cf.receivableChange, 'check');
    }
    // thực tế
    rows += sec('Số thực tế (chỉ lấy từ Nhật ký giao dịch)');
    rows += row('Tổng thu thực tế', cf.actIncome, '');
    rows += row('Tổng chi thực tế', cf.actExpense, '');
    rows += row('Thu – chi thực tế', cf.actNet, 'total', '', true);
    rows += row('Tiền đầu tháng (thực tế)', cf.actOpenCash, '');
    rows += row('Tổng số dư cuối tháng (thực tế)', cf.actTotal, 'total');
    rows += row('Tiền trong tài khoản (thực tế)', cf.actCash, 'group');
    m.accounts.filter((a) => E.CASH_CLASSES.includes(a.asset_class)).forEach((a) => { rows += row(esc(a.name), cf.actualBal[a.name], 'item'); });
    rows += row('Hạn mức thẻ còn lại (thực tế)', cf.actCredit, 'group');
    m.accounts.filter((a) => a.asset_class === E.DEBT_CLASS).forEach((a) => { rows += row(esc(a.name), cf.actualBal[a.name], 'item'); });

    const badChecks = cf.check.filter((c) => c && c.diff !== 0).length + cf.transfers.filter((t) => t && t.total !== 0).length;
    return App.topbar('Dòng tiền', `Năm ${App.viewYear()}: thực tế và dự báo`, { unit: true, back: true, year: true }) + `<div class="page">${App.fcNote(m)}
      <div class="chips"><button class="chip ${allOpen ? 'on' : ''}" data-act="cfAll">${allOpen ? 'Thu gọn nhóm' : 'Mở tất cả hạng mục'}</button>
        <button class="chip ${App.ui.cfChecks ? 'on' : ''}" data-act="cfChecks">Kiểm tra số liệu ${badChecks ? `<span class="ok-badge bad">${badChecks} lệch</span>` : '<span class="ok-badge ok">khớp</span>'}</button></div>
      <div class="hint">Cột tháng gốc ${mLabel(m.base)} chỉ có thực tế. Tháng đã qua = thực tế, tháng này = thực tế + phần còn lại, tháng sau = ngân sách hoặc dự báo nhập tay. Đơn vị: ${App.unitName()}.</div>
      <div class="tbl-wrap" style="margin-top:10px;max-height:72vh"><table class="t"><thead>${head}</thead><tbody>${rows}</tbody></table></div>
    </div>`;
  };
  Object.assign(App.actions, {
    cfToggle: (el) => { App.ui.cfOpen = App.ui.cfOpen || {}; App.ui.cfOpen[el.dataset.g] = !App.ui.cfOpen[el.dataset.g]; App.saveUI(); App.render(); },
    cfAll: () => { App.ui.cfAll = !App.ui.cfAll; App.saveUI(); App.render(); },
    cfChecks: () => { App.ui.cfChecks = !App.ui.cfChecks; App.saveUI(); App.render(); },
  });
})();
