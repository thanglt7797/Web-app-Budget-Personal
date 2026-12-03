/* Kiểm thử trả góp: loại, lãi phẳng / dư nợ giảm dần / niên kim, phí, lãi suất thực tế, lịch theo ngày đến hạn */
const E = require('../assets/engine.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;
// 1) Thẻ tín dụng 0% + phí chuyển đổi 3%: 12tr / 6 tháng
{
  const P = E.instPlan({ kind: 'card', total: 12e6, months: 6, rate: 0, fee_pct: 0.03 });
  ok(near(P.periods[0].pay, 2e6 + 360000) && near(P.periods[1].pay, 2e6) && near(P.totalFee, 360000) && P.totalInterest === 0, 'thẻ 0% + phí 3%: kỳ đầu 2,36tr, các kỳ sau 2tr');
  ok(P.apr > 0.09 && P.apr < 0.12, 'trả góp "0%" phí 3% / 6 tháng ≈ lãi suất thực tế ' + (P.apr * 100).toFixed(1) + '%/năm');
}
// 2) Công ty tài chính lãi phẳng 30%/năm, 10tr / 12 tháng, phí bảo hiểm 500k, phí thu hộ 11k/tháng
{
  const P = E.instPlan({ kind: 'finance', total: 10e6, months: 12, rate: 0.30, method: 'flat', fee_once: 500000, fee_monthly: 11000 });
  ok(near(P.periods[3].interest, 250000) && near(P.periods[3].principal, 10e6 / 12) && near(P.periods[3].fee, 11000), 'lãi phẳng: lãi mỗi kỳ = 10tr × 30% / 12 = 250k');
  ok(near(P.totalInterest, 3e6) && near(P.totalFee, 500000 + 12 * 11000), 'tổng lãi 3tr, tổng phí 632k');
  ok(P.apr > 0.6 && P.apr < 0.75, 'lãi phẳng 30% + phí ≈ lãi suất thực tế ' + (P.apr * 100).toFixed(1) + '%/năm (cao hơn nhiều so với lãi danh nghĩa)');
}
// 3) Ngân hàng, niên kim 12%/năm, 100tr / 12 tháng
{
  const P = E.instPlan({ kind: 'bank', total: 100e6, months: 12, rate: 0.12, method: 'annuity' });
  ok(near(P.periods[0].pay, 8884879, 2) && near(P.periods[11].pay, 8884879, 2), 'niên kim: trả đều 8.884.879/kỳ');
  ok(near(P.periods[11].balance, 0) && near(P.apr, 0.12, 0.0005), 'hết nợ sau 12 kỳ, lãi suất thực tế = 12%');
}
// 4) Ngân hàng, dư nợ giảm dần gốc đều 12%/năm
{
  const P = E.instPlan({ kind: 'bank', total: 120e6, months: 12, rate: 0.12, method: 'reducing' });
  ok(near(P.periods[0].interest, 1.2e6) && near(P.periods[0].principal, 10e6) && near(P.periods[11].interest, 100000), 'gốc đều: lãi kỳ đầu 1,2tr, kỳ cuối 100k');
  ok(near(P.totalInterest, 7.8e6), 'tổng lãi dư nợ giảm dần = 7,8tr');
}
// 5) Tích hợp: khoản cũ giữ nguyên như Excel; loại khác không chiếm hạn mức thẻ; lịch theo ngày đến hạn
{
  const raw = JSON.parse(JSON.stringify(require('./fixtures/excel-sample.json')));
  const today = '2026-12-03';
  const base = E.compute(JSON.parse(JSON.stringify(raw)), { today });
  raw.Installments = (raw.Installments || []).concat([
    { id: 'f1', name: 'Điện thoại', kind: 'finance', provider: 'Home Credit', total: 10e6, months: 10, rate: 0.24, method: 'flat', fee_monthly: 11000, paid_count: 0, first_due: '2026-11-10' },
    { id: 'b1', name: 'Vay mua xe', kind: 'bank', total: 60e6, months: 12, rate: 0.12, method: 'annuity', paid_count: 2, first_due: '2026-10-25' },
  ]);
  const m = E.compute(raw, { today }); const C = m.assets.card, C0 = base.assets.card;
  ok(near(C.instRemaining, C0.instRemaining) && near(C.limitAfterInst, C0.limitAfterInst) && near(C.payable, C0.payable), 'khoản ngoài thẻ không chiếm hạn mức thẻ, không cộng vào tiền phải trả thẻ');
  const f = C.inst.find((x) => x.id === 'f1'), b = C.inst.find((x) => x.id === 'b1');
  ok(f.overdue && f.nextDue === '2026-11-10', 'kỳ 1 đến hạn 10/11 chưa đánh dấu → quá hạn');
  const k = m.months.indexOf(m.reportMonth);
  ok(near(f.schedule[k], f.periods[0].pay + f.periods[1].pay) || near(f.schedule[k], f.periods[0].pay), 'kỳ quá hạn dồn vào tháng báo cáo');
  ok(b.nextDue === '2026-12-25' && !b.overdue && near(b.remainingPrincipal, b.periods[1].balance), 'đã trả 2 kỳ: kỳ tới 25/12, dư nợ gốc đúng');
  const kJ = m.months.indexOf('2027-01'); if (kJ >= 0) ok(near(C.instMonthTotals[kJ] - C0.instMonthTotals[kJ], f.periods[2].pay + b.periods[3].pay), 'ngân sách "Trả góp" T1/2027 cộng thêm kỳ 3 điện thoại + kỳ 4 vay xe');
  ok(near(C.instAll.cost, f.remainingCost + b.remainingCost + C0.inst.reduce((s, x) => s + x.remainingCost, 0)), 'tổng chi phí vay còn lại (lãi + phí)');
  const B = m.budget, B0 = base.budget; const it = m.categories.find((c) => c.le_rule === 'installments').item;
  const kF = B.months.indexOf('2027-01');
  ok(kF < 0 || near(B.le[it][kF] - B0.le[it][kF], -(C.instMonthTotals[kF] - C0.instMonthTotals[kF])), 'dự báo hạng mục "Trả góp" các tháng tới theo lịch mới');
}
console.log(`installments: ${pass} đạt, ${fail} lỗi`);
process.exitCode = fail ? 1 : 0;
