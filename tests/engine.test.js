/* Đối chiếu bộ máy tính toán với các con số của file Excel gốc (chạy: node tests/engine.test.js).
 * Kiểm thử đầy đủ 12.305 ô đã chạy khi phát triển; ở đây giữ các chỉ tiêu chính. */
const E = require('../assets/engine.js');
const demo = require('./fixtures/excel-sample.json');
const raw = JSON.parse(JSON.stringify(demo));
raw.Settings.push({ id: 'compat', value: JSON.stringify({ investAddBack: false }) }); // chế độ giống hệt Excel
const m = E.compute(raw, { today: '2026-11-27' });
const cf = m.cashflow, o = m.overview, B = m.budget, P = m.plan, A = m.assets;
const checks = [
  ['Tổng quan B8 – Tiền hiện có', o.kpi.cashNow, 52459078],
  ['Tổng quan D8 – Thu chi tháng này', o.kpi.netMonth, 16387155],
  ['Tổng quan H8 – Lũy kế so với NS', o.kpi.ytdDiff, 51153019.21212121],
  ['Tổng quan J8 – Hạn mức thẻ còn', o.kpi.cardAvailable, 177102375],
  ['Tổng quan L8 – Người khác nợ mình', o.kpi.receivable, 16815632],
  ['Tổng quan C73 – Tài sản ròng', o.netWorth, 146639598],
  ['Tổng quan F24 – Tiền thật sự còn lại', o.balances.trueRemaining, 28793966],
  ['Dòng tiền F22 – Tổng thu T11', cf.income[3], 83749886],
  ['Dòng tiền F40 – Tổng chi T11', cf.expense[3], -97835112],
  ['Dòng tiền S120 – Tiền cuối T12/2027', cf.closeCash[16], 247182827.3030303],
  ['Dòng tiền Z115 – Thu chi cả kỳ', cf.summary(cf.net, B.totals.net, B.leTotals.netV).fullF, 14130036.303030297],
  ['Ngân sách T11 – Tổng thu cả kỳ', B.totals.income.reduce((a, b) => a + b, 0), 1005146075.7575758],
  ['Ngân sách S132 – Tiền cuối kỳ theo NS', B.totals.cash[15], 303424188.0909091],
  ['Kế hoạch D30 – Lương thực nhận T9', P.monthly[0].netMain, 29454545.454545453],
  ['Kế hoạch D54 – Hoàn thuế 2026', P.annual[2026].refund, 18314263.636363637],
  ['Kế hoạch C82 – BHXH một lần (tr)', P.bhxh.lump, 2272.2845194805195],
  ['Kế hoạch Q138 – Tích lũy 2042', P.long[P.long.length - 1].endAcc, null],
  ['Tài sản C30 – Tổng cần trả kỳ này', A.card.payable, 16227625],
  ['Tài sản F141 – Lãi lỗ T11', A.inv.plMonth[3], 1958700],
];
let fails = 0;
checks.forEach(([l, got, exp]) => {
  if (exp === null) { console.log('info', l, Math.round(got)); return; }
  const okk = Math.abs(got - exp) < 1e-3 * Math.max(1, Math.abs(exp) / 1e6);
  if (!okk) fails++;
  console.log(okk ? 'ok  ' : 'FAIL', l, Math.round(got * 100) / 100, okk ? '' : 'mong đợi ' + exp);
});
const chk = cf.check.filter((c) => c && c.diff !== 0).length + cf.transfers.filter((t) => t && t.total !== 0).length;
if (chk) { fails++; console.log('FAIL dòng kiểm tra phải bằng 0'); } else console.log('ok   các dòng kiểm tra đều bằng 0');
console.log(fails ? fails + ' lỗi' : 'Khớp với file Excel');
process.exit(fails ? 1 : 0);
