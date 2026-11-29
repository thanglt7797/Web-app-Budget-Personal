/* Kiểm thử sổ tiết kiệm: lịch lãi theo kỳ hạn, tái tục, tất toán, lãi dự thu, đưa vào ngân sách & số dư dự báo */
const E = require('../assets/engine.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;
const today = '2026-11-29';
const SAV = 'Tài khoản tiết kiệm', A = 'Tài khoản A (chi tiêu)';

// 1) Lãi cuối kỳ, tái tục gốc + lãi: 100tr, 6 tháng, 5,5%
{
  const d = { id: 'a', name: 'ACB 6T', account: SAV, principal: 100e6, open_date: '2026-06-15', term_months: 6, rate: 0.055, payout: 'end', on_maturity: 'renew_all' };
  const ev = E.depositEvents(E.normDeposit(d), '2027-12-31');
  const i1 = Math.round(100e6 * 0.055 * 183 / 365); // 15/06 → 15/12 = 183 ngày
  ok(ev.length === 3 && ev[0].date === '2026-12-15' && ev[0].interest === i1, 'lãi cuối kỳ đúng số ngày thực tế (183 ngày): ' + ev[0].interest);
  ok(ev[0].newPrincipal === 100e6 + i1 && ev[1].principal === 100e6 + i1 && ev[1].date === '2027-06-15', 'tái tục gốc + lãi: kỳ sau tính trên gốc mới');
  ok(ev[0].interestTo === SAV && ev[0].out === 0, 'lãi nhập gốc, nằm lại tài khoản tiết kiệm');
  const p = E.depositPlan([d], today, '2026-12-31');
  ok(p.list[0].accrued === Math.round(100e6 * 0.055 * 167 / 365), 'lãi dự thu đến 29/11 (167 ngày): ' + p.list[0].accrued);
  ok(p.list[0].daysLeft === 16 && p.pending.length === 0, 'còn 16 ngày, chưa có khoản đến hạn');
}
// 2) Lãi hằng tháng, tất toán về tài khoản A
{
  const d = { id: 'b', name: 'VCB', account: SAV, to_account: A, principal: 50e6, open_date: '2026-09-30', term_months: 3, rate: 0.048, payout: 'monthly', on_maturity: 'close' };
  const ev = E.depositEvents(E.normDeposit(d), '2027-12-31');
  ok(ev.length === 3 && ev.map((e) => e.date).join() === '2026-10-30,2026-11-30,2026-12-30', 'lãi hằng tháng: 3 kỳ theo ngày gửi (30/10, 30/11, 30/12)');
  ok(ev[1].interest === Math.round(50e6 * 0.048 * 31 / 365) && ev[0].interestTo === A, 'lãi tháng theo số ngày, trả về tài khoản nhận');
  ok(ev[2].kind === 'maturity' && ev[2].out === 50e6 && ev[2].outTo === A, 'đáo hạn: gốc chuyển về tài khoản A');
  const p = E.depositPlan([d], today, '2026-12-31');
  ok(p.pending.length === 1 && p.pending[0].date === '2026-10-30', 'khoản lãi 30/10 đến hạn chưa ghi nhận');
  const p2 = E.depositPlan([Object.assign({}, d, { paid_until: '2026-10-30' })], today, '2026-12-31');
  ok(p2.pending.length === 0, 'đã ghi nhận thì không nhắc lại');
}
// 3) Lãi cuối kỳ, tái tục gốc rút lãi; ngày 31 sang tháng ngắn
{
  const d = { id: 'c', name: 'TCB', account: SAV, to_account: A, principal: 30e6, open_date: '2026-08-31', term_months: 6, rate: 0.05, payout: 'end', on_maturity: 'renew_principal' };
  const ev = E.depositEvents(E.normDeposit(d), '2027-12-31');
  ok(ev[0].date === '2027-02-28' && ev[0].interestTo === A && ev[0].newPrincipal === 30e6, 'ngày 31/08 + 6 tháng = 28/02; lãi về tài khoản A, gốc giữ nguyên');
}
// 4) Sổ đã tất toán / dữ liệu thiếu không tạo sự kiện
{
  const p = E.depositPlan([{ id: 'x', principal: 1e6, open_date: '2026-01-01', term_months: 1, rate: 0.05, status: 'closed' }, { id: 'y', principal: 0, open_date: '2026-01-01', term_months: 1, rate: 0.05 }], today, '2027-12-31');
  ok(p.list.length === 0 && p.events.length === 0 && p.closed.length === 1, 'bỏ qua sổ đã tất toán và sổ thiếu số liệu');
}
// 5) Tích hợp: hạng mục "Tiền lãi" và số dư dự báo
{
  const raw = JSON.parse(JSON.stringify(require('./fixtures/excel-sample.json')));
  const base = E.compute(JSON.parse(JSON.stringify(raw)), { today });
  raw.Deposits = [
    { id: 'a', name: 'ACB 6T', account: SAV, principal: 30e6, open_date: '2026-06-15', term_months: 6, rate: 0.055, payout: 'end', on_maturity: 'renew_all' },
    { id: 'b', name: 'VCB', account: SAV, to_account: A, principal: 10e6, open_date: '2026-09-30', term_months: 3, rate: 0.048, payout: 'monthly', on_maturity: 'close' },
  ];
  const m = E.compute(raw, { today }); const B = m.budget; const B0 = base.budget;
  const k = B.months.indexOf('2026-12'); const it = 'Tiền lãi';
  const evDec = m.deposits.events.filter((e) => e.mk === '2026-12');
  const decInt = evDec.reduce((s, e) => s + e.interest, 0);
  const leftover = Math.max(0, B.leBal[SAV][k - 1] - 40e6) * 0.04 / 12;
  ok(near(B.bud[it][k], decInt + leftover), 'ngân sách "Tiền lãi" T12 = lãi theo lịch sổ + phần không kỳ hạn');
  const kJ = B.months.indexOf('2027-01');
  ok(kJ < 0 || near(B.bud[it][kJ], Math.max(0, B.leBal[SAV][kJ - 1] - 40e6) * 0.04 / 12), 'tháng không có kỳ trả lãi: chỉ còn phần không kỳ hạn');
  const dSave = -((B.le['Gửi tiết kiệm'] || [])[k] - (B0.le['Gửi tiết kiệm'] || [])[k] || 0); // % tiết kiệm tăng theo thu nhập (có lãi)
  const dSav = B.leW[SAV][k] - B0.leW[SAV][k] - dSave;
  const exp = evDec.filter((e) => e.interestTo === SAV).reduce((s, e) => s + e.interest, 0) - evDec.reduce((s, e) => s + (e.out || 0), 0);
  ok(near(dSav, exp), 'dự báo số dư tài khoản tiết kiệm T12: + lãi nhập gốc − tiền tất toán chuyển đi (' + Math.round(dSav) + ')');
  const dA = B.leW[A][k] - B0.leW[A][k];
  ok(near(dA, evDec.filter((e) => e.interestTo === A).reduce((s, e) => s + e.interest, 0) + 10e6) || B.mainAcc === A, 'tài khoản nhận: + lãi tháng + gốc tất toán');
  ok(near(B.totals.trueCash.length, B0.totals.trueCash.length), 'không làm thay đổi cấu trúc báo cáo');
  // không có sổ → kết quả y hệt trước
  const m2 = E.compute(Object.assign(JSON.parse(JSON.stringify(require('./fixtures/excel-sample.json'))), { Deposits: [] }), { today });
  ok(JSON.stringify(m2.budget.bud[it]) === JSON.stringify(B0.bud[it]) && JSON.stringify(m2.budget.leBal) === JSON.stringify(B0.budget ? B0.budget.leBal : B0.leBal), 'không có sổ: ngân sách và số dư không đổi');
}
console.log(`deposits: ${pass} đạt, ${fail} lỗi`);
process.exitCode = fail ? 1 : 0;
