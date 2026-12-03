/*
 * engine.js – Bộ máy tính toán thay thế toàn bộ công thức của file Excel
 * "My Budget Planning": Nhật ký giao dịch, Kế hoạch (lương – thuế – BHXH – mục tiêu dài hạn),
 * Ngân sách & dự báo LE, Dòng tiền, Tài sản & nợ, Tổng quan.
 * Chạy được cả trên trình duyệt (window.Engine) và Node (module.exports).
 */
(function (root) {
  'use strict';

  // ------------------------------------------------------------------ hằng số
  const ASSET_CLASSES = [
    'Tiền & thanh toán',
    'Tiết kiệm & tích lũy',
    'Vàng',
    'Ngoại tệ',
    'Cổ phiếu & quỹ',
    'Phải thu cá nhân',
    'Nợ thẻ & trả sau',
  ];
  const CASH_CLASSES = ['Tiền & thanh toán', 'Tiết kiệm & tích lũy'];
  const INVEST_CLASSES = ['Vàng', 'Ngoại tệ', 'Cổ phiếu & quỹ'];
  const KINDS = { stock: 'Cổ phiếu / ETF / chứng quyền', fund: 'Chứng chỉ quỹ mở (nhập giá tay)', fx: 'Ngoại tệ – USD chợ đen', gold: 'Vàng miếng SJC', gold_ring: 'Vàng nhẫn', other: 'Khác (nhập giá tay)' };
  const AUTO_KINDS = ['stock', 'fx', 'gold', 'gold_ring'];
  const DEBT_CLASS = 'Nợ thẻ & trả sau';
  const RECEIVABLE_CLASS = 'Phải thu cá nhân';
  const TRANSFER_CLASSES = ['Tiền & thanh toán', 'Tiết kiệm & tích lũy', 'Vàng', 'Ngoại tệ', 'Cổ phiếu & quỹ', 'Nợ thẻ & trả sau'];
  const CLASSES = ['Income', 'Cost', 'None Cost', 'Transfer', 'Payment on behalf of', 'Collect payment on behalf of'];
  const CLASS_LABELS = {
    'Income': 'Thu nhập',
    'Cost': 'Chi phí',
    'None Cost': 'Không phải chi phí',
    'Transfer': 'Chuyển nội bộ',
    'Payment on behalf of': 'Chi hộ / cho mượn',
    'Collect payment on behalf of': 'Thu hộ / thu lại',
  };
  const ROLES = {
    main: 'Tài khoản chi tiêu chính',
    savings: 'Tài khoản tiết kiệm',
    gold: 'Tài khoản vàng',
    stock: 'Tài khoản chứng khoán',
    paylater: 'Ví trả sau',
    fx: 'Tài khoản ngoại tệ (USD)',
    card: 'Thẻ tín dụng',
    other: 'Khác',
  };
  const BUDGET_RULES = {
    '': 'Nhập tay',
    salary_main: 'Tự động: lương việc chính (Kế hoạch)',
    salary_side: 'Tự động: lương việc phụ (Kế hoạch)',
    bonus_main: 'Tự động: thưởng việc chính (Kế hoạch)',
    bonus_side: 'Tự động: thưởng việc phụ (Kế hoạch)',
    tax_refund: 'Tự động: hoàn thuế TNCN (Kế hoạch)',
    interest: 'Tự động: lãi = số dư tiết kiệm × lãi suất / 12',
    save_pct: 'Tự động: gửi tiết kiệm = % tổng thu',
    invest_pct: 'Tự động: đầu tư = % tổng thu',
  };
  const SPECIAL = { cardNew: '__card_new__', withdraw: '__withdraw__', acct: '__acct__:' };

  const DEFAULT_SETTINGS = {
    general: { startMonth: '', horizon: 16, reportMonth: '', viewFrom: '', viewTo: '', balanceAsOf: '' },
    pit: {
      selfDeduction: 15500000, dependentDeduction: 6200000, flatRate: 0.1, flatThreshold: 2000000,
      refundMonth: 3, refundMethod: 'Tính toán', refundManual: 0, bonusMonth: 2,
      brackets: [
        { from: 0, rate: 0.05 }, { from: 10000000, rate: 0.1 }, { from: 30000000, rate: 0.2 },
        { from: 60000000, rate: 0.3 }, { from: 100000000, rate: 0.35 },
      ],
    },
    ins: { bhxh: 0.08, bhyt: 0.015, bhtn: 0.01, capSocial: 50600000, capUnemp: 106200000, employeeRate: 0.08 },
    payroll: { method: 'Ngày làm việc cuối cùng', fixedDay: 25, earlyDays: 2, group: 'Lương' },
    saving: { oddPct: 0.17, evenPct: 0.2, investPct: 0.03 },
    taxPre: { incomeMain: 0, insurance: 0, taxWithheld: 0 },
    longTerm: { rate: 0.05, inflation: 0.05, target: 0, birthYear: 1997, careerStartAge: 22, bigLabels: ['Đám cưới', 'Sinh con/Nuôi con', 'Rút BHXH một lần'] },
    card: { totalLimit: 0 },
    compat: { investAddBack: true },
    // Dự báo các tháng tới: 'budget' = theo ngân sách; 'avg3' = trung bình thực tế N tháng gần nhất
    forecast: { method: 'budget', months: 3 },
  };

  // ------------------------------------------------------------------ tiện ích
  const num = (v) => {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    const n = Number(String(v).replace(/,/g, ''));
    return isFinite(n) ? n : 0;
  };
  const isBlank = (v) => v === null || v === undefined || v === '';
  const sum = (arr) => arr.reduce((a, b) => a + num(b), 0);
  const round = (v, d = 0) => {
    const f = Math.pow(10, d);
    return Math.sign(v) * Math.round(Math.abs(v) * f + 1e-9) / f;
  };
  const roundTo = (v, digits) => { // ROUND(v, -5) => digits = -5
    const f = Math.pow(10, -digits);
    return Math.sign(v) * Math.round(Math.abs(v) / f + 1e-9) * f;
  };
  function deepMerge(base, over) {
    const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
    if (!over || typeof over !== 'object') return out;
    for (const k of Object.keys(over)) {
      const v = over[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && base && typeof base[k] === 'object' && !Array.isArray(base[k])) out[k] = deepMerge(base[k], v);
      else if (v !== undefined) out[k] = v;
    }
    return out;
  }

  // ---- ngày tháng: chuỗi 'YYYY-MM-DD', tháng 'YYYY-MM'
  const pad = (n) => (n < 10 ? '0' : '') + n;
  function normDate(v) {
    if (!v) return '';
    if (v instanceof Date) return v.getFullYear() + '-' + pad(v.getMonth() + 1) + '-' + pad(v.getDate());
    const s = String(v).trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return m[1] + '-' + pad(+m[2]) + '-' + pad(+m[3]);
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) return m[3] + '-' + pad(+m[2]) + '-' + pad(+m[1]);
    return s.slice(0, 10);
  }
  const mkOf = (d) => normDate(d).slice(0, 7);
  const mkIdx = (mk) => { const [y, m] = mk.split('-').map(Number); return y * 12 + m - 1; };
  const mkFromIdx = (i) => Math.floor(i / 12) + '-' + pad((i % 12) + 1);
  const mkAdd = (mk, n) => mkFromIdx(mkIdx(mk) + n);
  const mkYear = (mk) => Number(mk.slice(0, 4));
  const mkMonth = (mk) => Number(mk.slice(5, 7));
  const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dUTC = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const fmtUTC = (t) => { const d = new Date(t); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
  const eomStr = (mk) => mk + '-' + pad(daysInMonth(mkYear(mk), mkMonth(mk)));
  function workdayBack(startStr, n) {
    let t = dUTC(startStr);
    while (n > 0) {
      t -= 86400000;
      const wd = new Date(t).getUTCDay();
      if (wd !== 0 && wd !== 6) n--;
    }
    return fmtUTC(t);
  }
  function todayStr() { return normDate(new Date()); }

  // ================================================================ SỔ TIẾT KIỆM
  // Lãi = gốc × lãi suất năm × số ngày thực tế / 365 (cách tính phổ biến của ngân hàng Việt Nam).
  const addMonthsDate = (s, n) => {
    const [y, m, d] = s.split('-').map(Number); const idx = y * 12 + (m - 1) + n;
    const ny = Math.floor(idx / 12), nm = (idx % 12) + 1; return ny + '-' + pad(nm) + '-' + pad(Math.min(d, daysInMonth(ny, nm)));
  };
  const daysBetween = (a, b) => Math.round((dUTC(b) - dUTC(a)) / 86400000);
  const PAYOUTS = { end: 'Lãi cuối kỳ', monthly: 'Lãi hằng tháng' };
  const MATURITY = { renew_all: 'Tái tục gốc + lãi', renew_principal: 'Tái tục gốc, rút lãi', close: 'Tất toán, rút cả gốc và lãi' };
  function normDeposit(r) {
    const d = Object.assign({}, r);
    d.principal = num(r.principal); d.term_months = Math.round(num(r.term_months)); d.rate = num(r.rate); d.early_rate = isBlank(r.early_rate) ? 0.001 : num(r.early_rate);
    d.open_date = r.open_date ? normDate(r.open_date) : ''; d.paid_until = r.paid_until ? normDate(r.paid_until) : '';
    d.close_date = r.close_date ? normDate(r.close_date) : '';
    d.payout = r.payout === 'monthly' ? 'monthly' : 'end';
    d.on_maturity = MATURITY[r.on_maturity] ? r.on_maturity : 'renew_all';
    d.status = r.status === 'closed' ? 'closed' : 'open';
    d.account = String(r.account || ''); d.to_account = String(r.to_account || '');
    return d;
  }
  const depValid = (d) => d.status === 'open' && d.principal > 0 && d.term_months > 0 && /^\d{4}-\d{2}-\d{2}$/.test(d.open_date);
  // Sự kiện tiền lãi / đáo hạn của một sổ từ kỳ hiện tại đến `until` (dự phóng cả các kỳ tái tục)
  function depositEvents(d, until, maxN) {
    const ev = []; if (!depValid(d)) return ev;
    let P = d.principal, start = d.open_date; const dest = d.to_account || d.account; let guard = 0;
    while (start <= until && guard++ < (maxN || 400)) {
      const end = addMonthsDate(start, d.term_months);
      if (d.payout === 'monthly') {
        let prev = start;
        for (let k = 1; k <= d.term_months; k++) {
          const dt = addMonthsDate(start, k); if (dt > until) return ev;
          const interest = Math.round(P * d.rate * daysBetween(prev, dt) / 365);
          const last = k === d.term_months; const close = last && d.on_maturity === 'close';
          ev.push({ dep: d.id, date: dt, mk: dt.slice(0, 7), kind: last ? 'maturity' : 'interest', interest, principal: P, newPrincipal: close ? 0 : P,
            interestTo: dest, out: close && dest !== d.account ? P : 0, outTo: dest, action: last ? d.on_maturity : '', periodStart: start });
          prev = dt;
        }
        if (d.on_maturity === 'close') return ev;
      } else {
        if (end > until) return ev;
        const interest = Math.round(P * d.rate * daysBetween(start, end) / 365);
        const a = d.on_maturity;
        const interestTo = a === 'renew_principal' ? dest : d.account;
        const newP = a === 'renew_all' ? P + interest : a === 'renew_principal' ? P : 0;
        ev.push({ dep: d.id, date: end, mk: end.slice(0, 7), kind: 'maturity', interest, principal: P, newPrincipal: newP, interestTo,
          out: a === 'close' && dest !== d.account ? P + interest : 0, outTo: dest, action: a, periodStart: start });
        if (a === 'close') return ev;
        P = newP;
      }
      start = end;
    }
    return ev;
  }
  // ================================================================ TRẢ GÓP
  const INST_KINDS = { card: 'Thẻ tín dụng', finance: 'Công ty tài chính / ví điện tử', bank: 'Ngân hàng' };
  const INST_METHODS = { flat: 'Lãi phẳng (tính trên gốc ban đầu)', reducing: 'Dư nợ giảm dần, gốc trả đều', annuity: 'Dư nợ giảm dần, trả đều mỗi kỳ' };
  const INST_EXTRA = ['kind', 'rate', 'method', 'fee_pct', 'fee_once', 'fee_monthly', 'first_due'];
  const isLegacyInst = (r) => !r.kind && !num(r.rate) && !num(r.fee_pct) && !num(r.fee_once) && !num(r.fee_monthly) && !r.first_due;
  // Lịch trả từng kỳ: gốc, lãi, phí; tổng chi phí vay và lãi suất thực tế (IRR quy năm)
  function instPlan(r) {
    const P0 = num(r.total), n = Math.max(1, Math.round(num(r.months) || 1)), rate = num(r.rate), i = rate / 12;
    const method = INST_METHODS[r.method] ? r.method : 'flat';
    const kind = INST_KINDS[r.kind] ? r.kind : 'card';
    const feeOnce = num(r.fee_once) + P0 * num(r.fee_pct), feeM = num(r.fee_monthly);
    const ann = i > 0 ? P0 * i / (1 - Math.pow(1 + i, -n)) : P0 / n;
    const periods = []; let out = P0;
    for (let p = 0; p < n; p++) {
      let interest, principal;
      if (method === 'flat') { interest = P0 * i; principal = P0 / n; }
      else if (method === 'reducing') { interest = out * i; principal = P0 / n; }
      else { interest = out * i; principal = p === n - 1 ? out : ann - interest; }
      if (p === n - 1) principal = out;
      const fee = feeM + (p === 0 ? feeOnce : 0);
      out -= principal;
      periods.push({ p: p + 1, principal, interest, fee, pay: principal + interest + fee, balance: Math.max(0, out) });
    }
    const totalInterest = sum(periods.map((x) => x.interest)), totalFee = sum(periods.map((x) => x.fee));
    // IRR theo tháng: P0 = Σ pay_k / (1+x)^k
    let apr = 0;
    if (P0 > 0 && totalInterest + totalFee > 0.5) {
      const f = (x) => periods.reduce((s, q, k) => s + q.pay / Math.pow(1 + x, k + 1), 0) - P0;
      let lo = 0, hi = 1; for (let k = 0; k < 100; k++) { const mid = (lo + hi) / 2; if (f(mid) > 0) lo = mid; else hi = mid; }
      apr = (lo + hi) / 2 * 12;
    }
    return { kind, method, rate, months: n, total: P0, periods, totalInterest, totalFee, totalCost: totalInterest + totalFee, totalPay: P0 + totalInterest + totalFee,
      apr, first_due: r.first_due ? normDate(r.first_due) : '', prepayPct: num(r.prepay_pct), downPayment: num(r.down_payment) };
  }

  // Tổng hợp các sổ: lãi dự thu, đáo hạn, sự kiện đến hạn chưa ghi nhận, dòng tiền theo tháng
  function depositPlan(rows, today, until) {
    const list = (rows || []).map(normDeposit);
    const open = list.filter(depValid);
    const events = []; const pending = [];
    const info = open.map((d) => {
      const evs = depositEvents(d, until > today ? until : today);
      evs.forEach((e) => { events.push(e); if (e.date <= today && (!d.paid_until || e.date > d.paid_until)) pending.push(e); });
      const maturity = addMonthsDate(d.open_date, d.term_months);
      const from = d.payout === 'monthly' ? (evs.filter((e) => e.date <= today && e.periodStart === d.open_date).map((e) => e.date).pop() || d.open_date) : d.open_date;
      const accrued = today > from ? Math.round(d.principal * d.rate * daysBetween(from, today < maturity ? today : maturity) / 365) : 0;
      const atMaturity = Math.round(d.principal * d.rate * daysBetween(d.open_date, maturity) / 365);
      return Object.assign({}, d, { maturity, accrued, interestTerm: atMaturity, daysLeft: daysBetween(today, maturity), elapsed: Math.max(0, Math.min(1, daysBetween(d.open_date, today) / Math.max(1, daysBetween(d.open_date, maturity)))) });
    });
    const interestByMonth = {}; events.forEach((e) => { interestByMonth[e.mk] = (interestByMonth[e.mk] || 0) + e.interest; });
    const principalByAcc = {}; open.forEach((d) => { principalByAcc[d.account] = (principalByAcc[d.account] || 0) + d.principal; });
    return {
      list: info, closed: list.filter((d) => d.status === 'closed'), events, pending: pending.sort((a, b) => (a.date < b.date ? -1 : 1)),
      interestByMonth, principalByAcc,
      principal: open.reduce((s, d) => s + d.principal, 0), accrued: info.reduce((s, d) => s + d.accrued, 0),
    };
  }
  function weekdayName(s) {
    const names = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
    return names[new Date(dUTC(s)).getUTCDay()];
  }

  // ---- biểu thuế lũy tiến (VLOOKUP gần đúng + số trừ rút gọn)
  function buildBrackets(br) {
    const arr = (br || []).map((b) => ({ from: num(b.from), rate: num(b.rate) })).sort((a, b) => a.from - b.from);
    let quick = 0;
    arr.forEach((b, i) => { if (i > 0) quick = quick + b.from * (b.rate - arr[i - 1].rate); b.quick = i === 0 ? 0 : quick; });
    return arr;
  }
  function progressiveTax(income, brackets) {
    if (!brackets.length) return 0;
    let b = null;
    for (const x of brackets) if (income >= x.from) b = x;
    if (!b) return 0; // giống #N/A trong Excel -> 0
    return income * b.rate - b.quick;
  }

  // ---- biểu thức số an toàn: "200000*30", "-55000-103000"
  function evalExpr(input) {
    if (typeof input === 'number') return input;
    let s = String(input || '').replace(/\s+/g, '').replace(/,/g, '');
    if (s.startsWith('=')) s = s.slice(1);
    if (!s) return 0;
    s = s.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)').replace(/(\d+(?:\.\d+)?)(k|tr|ty|tỷ)/gi, (m, n, u) => {
      const k = u.toLowerCase(); return '(' + n + '*' + (k === 'k' ? 1e3 : k === 'tr' ? 1e6 : 1e9) + ')';
    });
    if (!/^[0-9+\-*/().]+$/.test(s)) return NaN;
    let i = 0;
    const peek = () => s[i];
    function parseExpr() { let v = parseTerm(); while (peek() === '+' || peek() === '-') { const op = s[i++]; const r = parseTerm(); v = op === '+' ? v + r : v - r; } return v; }
    function parseTerm() { let v = parseFactor(); while (peek() === '*' || peek() === '/') { const op = s[i++]; const r = parseFactor(); v = op === '*' ? v * r : v / r; } return v; }
    function parseFactor() {
      if (peek() === '+') { i++; return parseFactor(); }
      if (peek() === '-') { i++; return -parseFactor(); }
      if (peek() === '(') { i++; const v = parseExpr(); if (peek() !== ')') throw new Error('paren'); i++; return v; }
      const m = s.slice(i).match(/^\d+(\.\d+)?/);
      if (!m) throw new Error('num');
      i += m[0].length; return parseFloat(m[0]);
    }
    try { const v = parseExpr(); if (i !== s.length) return NaN; return v; } catch (e) { return NaN; }
  }

  // ---- loại tài sản đầu tư & mã báo giá
  function guessKind(r) {
    const c = String(r.code || '').toUpperCase(); const cls = r.asset_class || '';
    if (cls === 'Ngoại tệ' || c === 'USD') return 'fx';
    if (cls === 'Vàng') return /NHAN|NHẪN|RING/i.test(c + ' ' + (r.name || '')) ? 'gold_ring' : 'gold';
    if (cls === 'Cổ phiếu & quỹ') return 'stock';
    return 'other';
  }
  function quoteCode(code, kind) {
    if (kind === 'fx') return String(code || 'USD').toUpperCase().slice(0, 3) || 'USD';
    if (kind === 'gold') return 'SJC';
    if (kind === 'gold_ring') return 'GOLD_RING';
    return String(code || '').toUpperCase().trim();
  }
  function unitFactor(kind, unit) {
    if (kind !== 'gold' && kind !== 'gold_ring') return 1;
    const u = String(unit || '').toLowerCase();
    if (/chỉ|chi\b/.test(u)) return 0.1; // giá thị trường tính theo lượng
    if (/phân/.test(u)) return 0.01;
    if (/gram|gam|\bg\b|gr/.test(u)) return 1 / 37.5;
    return 1;
  }
  const isAuto = (v) => v === true || v === 1 || v === '1' || String(v).toLowerCase() === 'true';

  // ================================================================== COMPUTE
  function compute(raw, opts) {
    opts = opts || {};
    const S = loadSettings(raw.Settings || []);
    const today = opts.today || todayStr();
    const accounts = (raw.Accounts || []).map((a) => Object.assign({}, a, {
      opening_balance: num(a.opening_balance), credit_limit: num(a.credit_limit), interest_rate: num(a.interest_rate), sort: num(a.sort),
      role: a.role || 'other', asset_class: a.asset_class || ASSET_CLASSES[0],
    })).sort((a, b) => a.sort - b.sort);
    const accByName = {};
    accounts.forEach((a) => { accByName[a.name] = a; });
    const cats = (raw.Categories || []).map((c) => Object.assign({}, c, { sort: num(c.sort) })).sort((a, b) => a.sort - b.sort);
    const catByItem = {};
    cats.forEach((c) => { if (!catByItem[c.item]) catByItem[c.item] = c; });

    // ---- nhóm thu / chi theo thứ tự
    const groupOrder = []; const groupDir = {}; const itemsByGroup = {};
    cats.forEach((c) => {
      if (!itemsByGroup[c.group]) { itemsByGroup[c.group] = []; groupOrder.push(c.group); groupDir[c.group] = c.direction; }
      itemsByGroup[c.group].push(c.item);
    });
    const incomeGroups = groupOrder.filter((g) => groupDir[g] === 'Cash In');
    const expenseGroups = groupOrder.filter((g) => groupDir[g] === 'Cash Out');
    const gridItems = [].concat(...incomeGroups.map((g) => itemsByGroup[g]), ...expenseGroups.map((g) => itemsByGroup[g]));

    // ---- giao dịch đã làm giàu
    const P = S.payroll;
    const txs = (raw.Transactions || []).filter((t) => t && t.date).map((t, i) => {
      const date = normDate(t.date);
      const amount = num(t.amount);
      const signed = t.direction === 'Cash In' ? amount : -amount;
      const cat = catByItem[t.item];
      const cls = t.item ? (cat ? cat.class : '(chưa khai báo)') : '';
      const effect = cls === 'Cost' || cls === 'Income' ? signed : 0;
      const acc = accByName[t.account];
      const assetClass = t.account ? (acc ? acc.asset_class : '(chưa khai báo)') : '';
      const mk = date.slice(0, 7);
      let pmk = mk;
      if (t.group && t.group === P.group) {
        const y = mkYear(mk), m = mkMonth(mk);
        const next = mkAdd(mk, 1) + '-01';
        const cutoff = P.method === 'Ngày cố định'
          ? mk + '-' + pad(Math.min(num(P.fixedDay) || 1, daysInMonth(y, m)))
          : workdayBack(next, 1 + num(P.earlyDays));
        if (date >= cutoff) pmk = mkAdd(mk, 1);
      }
      return Object.assign({}, t, { date, amount, signed, cls, effect, assetClass, mk, pmk, seq: num(t.seq) || i, _i: i });
    });
    const ordered = txs.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.seq - b.seq));
    const runBal = {};
    ordered.forEach((t) => {
      const acc = accByName[t.account];
      if (runBal[t.account] === undefined) runBal[t.account] = acc ? acc.opening_balance : 0;
      runBal[t.account] += t.signed;
      t.balance = t.account ? runBal[t.account] : '';
    });
    const maxDate = txs.reduce((m, t) => (t.date > m ? t.date : m), '');

    // ---- trục thời gian
    let start = S.general.startMonth || (maxDate ? maxDate.slice(0, 7) : today.slice(0, 7));
    const H = Math.max(1, Math.min(36, num(S.general.horizon) || 16));
    const months = []; for (let i = 0; i < H; i++) months.push(mkAdd(start, i));
    const base = mkAdd(start, -1);
    // tháng báo cáo = tháng của giao dịch mới nhất (không vượt quá tháng hiện tại nếu có giao dịch ghi trước cho tương lai)
    let autoReport = maxDate ? maxDate.slice(0, 7) : today.slice(0, 7);
    if (autoReport > today.slice(0, 7)) autoReport = today.slice(0, 7);
    const reportMonth = S.general.reportMonth || autoReport;
    const RI = mkIdx(reportMonth);
    const status = months.map((mk) => (mkIdx(mk) < RI ? 'Thực tế' : mkIdx(mk) === RI ? 'Tháng này' : 'Dự báo'));
    const lastYear = mkYear(months[months.length - 1]);

    // ---- chỉ mục tổng hợp
    const byItemPeriod = {}; // item -> pmk -> sum
    const byGroupPeriod = {};
    const byAcctMonth = {}; // account -> mk -> sum (theo ngày thực tế)
    const salaryByMonth = {}; const salaryByPeriod = {};
    txs.forEach((t) => {
      if (t.item) { (byItemPeriod[t.item] = byItemPeriod[t.item] || {})[t.pmk] = (byItemPeriod[t.item][t.pmk] || 0) + t.signed; }
      if (t.group) { (byGroupPeriod[t.group] = byGroupPeriod[t.group] || {})[t.pmk] = (byGroupPeriod[t.group][t.pmk] || 0) + t.signed; }
      if (t.account) { (byAcctMonth[t.account] = byAcctMonth[t.account] || {})[t.mk] = (byAcctMonth[t.account][t.mk] || 0) + t.signed; }
      if (t.group === P.group) {
        salaryByMonth[t.mk] = (salaryByMonth[t.mk] || 0) + t.signed;
        salaryByPeriod[t.pmk] = (salaryByPeriod[t.pmk] || 0) + t.signed;
      }
    });
    const itemActual = (item, mk) => (byItemPeriod[item] && byItemPeriod[item][mk]) || 0;
    const acctMonth = (acc, mk) => (byAcctMonth[acc] && byAcctMonth[acc][mk]) || 0;
    const acctBefore = (acc, dateStr) => { let s = 0; txs.forEach((t) => { if (t.account === acc && t.date < dateStr) s += t.signed; }); return s; };
    const acctUpTo = (acc, dateStr) => { let s = 0; txs.forEach((t) => { if (t.account === acc && t.date <= dateStr) s += t.signed; }); return s; };

    // ================================================================ KẾ HOẠCH
    const plan = computePlan(raw, S, months, lastYear);

    // ================================================================ NGÂN SÁCH
    const budIn = {}; // item -> mk -> amount
    (raw.Budget || []).forEach((b) => {
      if (!b || !b.item) return;
      const mk = String(b.month || '').slice(0, 7);
      (budIn[b.item] = budIn[b.item] || {})[mk] = num(b.amount);
    });
    const manualBud = (item, mk) => (budIn[item] && budIn[item][mk]) || 0;
    const fcIn = {}; // dự báo LE nhập tay (ghi đè phần "còn lại" của tháng hiện tại / tương lai)
    (raw.Forecast || []).forEach((b) => {
      if (!b || !b.item || isBlank(b.amount)) return;
      (fcIn[b.item] = fcIn[b.item] || {})[String(b.month || '').slice(0, 7)] = num(b.amount);
    });
    const fcOverride = (item, mk) => (fcIn[item] && fcIn[item][mk] !== undefined ? fcIn[item][mk] : null);
    const ruleOf = {}; cats.forEach((c) => { if (c.budget_rule) ruleOf[c.item] = c.budget_rule; });
    const roleAccs = (role) => accounts.filter((a) => a.role === role);
    const deposits = depositPlan(raw.Deposits, today, eomStr(months[months.length - 1]));
    const hasDeps = deposits.list.length > 0;
    const isPaid = (e) => { const d = deposits.list.find((x) => x.id === e.dep); return d && d.paid_until && e.date <= d.paid_until; };
    const mainAcc = roleAccs('main')[0] || accounts.find((a) => CASH_CLASSES.includes(a.asset_class)) || accounts[0];
    const ruleItem = (rule) => cats.filter((c) => c.budget_rule === rule).map((c) => c.item);
    const itemsWithRule = (rules) => cats.filter((c) => rules.includes(c.budget_rule)).map((c) => c.item);
    // khoản chuyển giữa các tài khoản của chính mình (trừ ra khi phân bổ theo tài khoản)
    const cardPayItems = cats.filter((c) => c.item === 'Trả thẻ tín dụng' || c.budget_rule === 'card_pay').map((c) => c.item);
    const paylaterItems = cats.filter((c) => c.item === 'Trả ví trả sau').map((c) => c.item);
    const instItems = cats.filter((c) => c.item === 'Trả góp').map((c) => c.item);
    const saveItems = ruleItem('save_pct').concat(cats.filter((c) => c.item === 'Gửi tiết kiệm' && c.budget_rule !== 'save_pct').map((c) => c.item));
    const investItems = ruleItem('invest_pct').concat(cats.filter((c) => c.item === 'Đầu tư (vàng, cổ phiếu)' && c.budget_rule !== 'invest_pct').map((c) => c.item));

    const bud = {}; gridItems.forEach((it) => { bud[it] = new Array(H).fill(0); });
    const act = {}; const le = {}; const tot = {};
    gridItems.forEach((it) => { act[it] = new Array(H).fill(0); le[it] = new Array(H).fill(0); tot[it] = new Array(H).fill(0); });
    const sumItems = (obj, items, i) => items.reduce((a, it) => a + ((obj[it] && obj[it][i]) || 0), 0);
    const incomeItems = [].concat(...incomeGroups.map((g) => itemsByGroup[g]));
    const expenseItems = [].concat(...expenseGroups.map((g) => itemsByGroup[g]));

    // tài khoản – phân bổ ngân sách / LE / số dư
    const allocAccs = accounts; // tất cả tài khoản khai báo
    const budAlloc = {}; const leV = {}; const leW = {}; const leX = {};
    const budBal = {}; const leBal = {};
    allocAccs.forEach((a) => {
      budAlloc[a.name] = new Array(H).fill(0); leV[a.name] = new Array(H).fill(0); leW[a.name] = new Array(H).fill(0); leX[a.name] = new Array(H).fill(0);
      budBal[a.name] = new Array(H).fill(0); leBal[a.name] = new Array(H).fill(0);
    });
    const startDate = months[0] + '-01';
    const openingAt = {}; // số dư đầu tháng đầu tiên theo thực tế
    allocAccs.forEach((a) => { openingAt[a.name] = a.opening_balance + acctBefore(a.name, startDate); });
    // điều chỉnh kỳ lương cho ngân sách đầu kỳ (tài khoản chính)
    let salaryAdjStart = 0;
    txs.forEach((t) => {
      if (t.group !== P.group) return;
      if (t.date < startDate && t.pmk >= months[0]) salaryAdjStart -= t.signed;
      if (t.date >= startDate && t.pmk < months[0]) salaryAdjStart += t.signed;
    });
    // số dư thực tế cuối tháng gốc (base) – dùng cho lãi tháng đầu
    const actualEnd = (accName, mk) => { const a = accByName[accName]; return (a ? a.opening_balance : 0) + acctUpTo(accName, eomStr(mk)); };

    const assets = computeAssets(raw, S, { accounts, accByName, txs, months, base, reportMonth, start, today });
    const leRuleOf = {}; cats.forEach((c) => { if (c.le_rule) leRuleOf[c.item] = c.le_rule; });
    const leRule = (it, i, mi) => {
      switch (leRuleOf[it]) {
        case 'receivable_now': return mi === RI ? assets.recTotal : null;
        case 'card_now': return mi === RI ? -assets.card.spent : null;
        case 'paylater_now': return mi === RI ? -assets.card.paylaterOutstanding : null;
        case 'installments': return mi >= RI ? -assets.card.instMonthTotals[i] : null;
        default: return null;
      }
    };
    const budTotals = { income: [], expense: [], net: [], transfers: [], cash: [], invest: [], credit: [], total: [], debt: [], trueCash: [] };
    const leTotals = { incomeV: [], incomeW: [], incomeX: [], expenseV: [], expenseW: [], expenseX: [], netV: [], netW: [], netX: [] };
    const fixInvest = S.compat.investAddBack !== false;
    // ---- dự báo theo trung bình thực tế các tháng gần nhất (trước tháng báo cáo)
    const fcMethod = S.forecast && S.forecast.method === 'avg3' ? 'avg3' : 'budget';
    const fcN = Math.max(1, Math.min(12, num(S.forecast && S.forecast.months) || 3));
    const firstTxMk = txs.reduce((m, t) => (!m || t.pmk < m ? t.pmk : m), '');
    const avgMonths = []; for (let k = 1; k <= fcN; k++) { const mk = mkFromIdx(RI - k); if (firstTxMk && mk >= firstTxMk) avgMonths.push(mk); }
    const useAvg = fcMethod === 'avg3' && avgMonths.length > 0;
    const avgOf = {};
    if (useAvg) gridItems.forEach((it) => { avgOf[it] = avgMonths.reduce((a, mk) => a + itemActual(it, mk), 0) / avgMonths.length; });

    for (let i = 0; i < H; i++) {
      const mk = months[i];
      const mi = mkIdx(mk);
      // 1) ngân sách từng hạng mục (theo thứ tự: thu trước vì % tiết kiệm dựa trên tổng thu)
      const ruleVal = (it) => {
        const r = ruleOf[it];
        switch (r) {
          case 'salary_main': return plan.monthly[i].netMain;
          case 'salary_side': return plan.monthly[i].netSide;
          case 'bonus_main': return plan.monthly[i].netBonusMain;
          case 'bonus_side': return plan.monthly[i].netBonusSide;
          case 'tax_refund': return plan.monthly[i].taxRefund;
          case 'interest': {
            let s = 0;
            roleAccs('savings').forEach((a) => {
              const bal = i === 0 ? actualEnd(a.name, base) : leBal[a.name][i - 1];
              s += (hasDeps ? Math.max(0, bal - (deposits.principalByAcc[a.name] || 0)) : bal) * a.interest_rate / 12;
            });
            return s + (deposits.interestByMonth[mk] || 0);
          }
          default: return null;
        }
      };
      incomeItems.forEach((it) => { const v = ruleVal(it); bud[it][i] = v === null ? manualBud(it, mk) : v; });
      const incomeBud = sumItems(bud, incomeItems, i);
      expenseItems.forEach((it) => {
        const r = ruleOf[it];
        if (r === 'save_pct') bud[it][i] = -roundTo(incomeBud * (mkMonth(mk) % 2 === 1 ? num(S.saving.oddPct) : num(S.saving.evenPct)), -5);
        else if (r === 'invest_pct') bud[it][i] = -roundTo(incomeBud * num(S.saving.investPct), -5);
        else { const v = ruleVal(it); bud[it][i] = v === null ? manualBud(it, mk) : v; }
      });
      // 2) LE (thực tế + phần còn lại)
      gridItems.forEach((it) => {
        const B = bud[it][i];
        const V = mi > RI ? 0 : itemActual(it, mk);
        let ovr = mi >= RI ? fcOverride(it, mk) : null;
        if (ovr === null) ovr = leRule(it, i, mi);
        const F = useAvg ? avgOf[it] : B; // giá trị dùng để dự báo phần còn lại
        const W = ovr !== null ? ovr : mi < RI ? 0 : mi > RI ? F : (F > 0 ? Math.max(0, F - V) : F < 0 ? Math.min(0, F - V) : 0);
        act[it][i] = V; le[it][i] = W; tot[it][i] = V + W;
      });
      const inc = (o) => sumItems(o, incomeItems, i); const exp = (o) => sumItems(o, expenseItems, i);
      budTotals.income[i] = inc(bud); budTotals.expense[i] = exp(bud); budTotals.net[i] = budTotals.income[i] + budTotals.expense[i];
      leTotals.incomeV[i] = inc(act); leTotals.incomeW[i] = inc(le); leTotals.incomeX[i] = inc(tot);
      leTotals.expenseV[i] = exp(act); leTotals.expenseW[i] = exp(le); leTotals.expenseX[i] = exp(tot);
      leTotals.netV[i] = leTotals.incomeV[i] + leTotals.expenseV[i]; leTotals.netW[i] = leTotals.incomeW[i] + leTotals.expenseW[i]; leTotals.netX[i] = leTotals.netV[i] + leTotals.netW[i];

      // 3) phân bổ theo tài khoản
      const pick = (o, items) => sumItems(o, items, i);
      const transfersOf = (o) => pick(o, cardPayItems) + pick(o, paylaterItems) + pick(o, instItems) + pick(o, saveItems) + (fixInvest ? pick(o, investItems) : 0);
      const cardNew = manualBud(SPECIAL.cardNew, mk);
      const withdraw = manualBud(SPECIAL.withdraw, mk);
      const allocRule = (a, o, isLE, isFuture) => {
        switch (a.role) {
          case 'savings': return -pick(o, saveItems) - (isLE ? (isFuture ? withdraw : 0) : withdraw);
          case 'gold': return -pick(o, investItems);
          case 'paylater': return -pick(o, paylaterItems);
          case 'card': return -(pick(o, cardPayItems) + pick(o, instItems)) - (isLE ? (isFuture ? cardNew : 0) : cardNew);
          default: return null;
        }
      };
      // dòng tiền sổ tiết kiệm vào/ra từng tài khoản (tài khoản chính nhận phần còn lại nên không cộng)
      const depFlow = (onlyUnpaid) => {
        const f = {}; if (!hasDeps) return f;
        deposits.events.forEach((e) => {
          if (e.mk !== mk || (onlyUnpaid && isPaid(e))) return;
          const d = deposits.list.find((x) => x.id === e.dep);
          f[e.interestTo] = (f[e.interestTo] || 0) + e.interest;
          if (e.out) { f[d.account] = (f[d.account] || 0) - e.out; f[e.outTo] = (f[e.outTo] || 0) + e.out; }
        });
        return f;
      };
      const dfB = depFlow(false); const dfL = mi >= RI ? depFlow(true) : {};
      // chỉ tài khoản đầu tiên của mỗi vai trò nhận phân bổ tự động (giống Excel)
      const firstOfRole = {}; allocAccs.forEach((a) => { if (!firstOfRole[a.role]) firstOfRole[a.role] = a.name; });
      // budget
      const budTotalChange = budTotals.net[i] - transfersOf(bud);
      let others = 0;
      allocAccs.forEach((a) => {
        if (a === mainAcc) return;
        let v = firstOfRole[a.role] === a.name ? allocRule(a, bud, false, false) : null;
        if (v === null) v = manualBud(SPECIAL.acct + a.name, mk);
        v += dfB[a.name] || 0;
        budAlloc[a.name][i] = v; others += v;
      });
      if (mainAcc) budAlloc[mainAcc.name][i] = budTotalChange - others;
      // LE: V thực tế theo tài khoản
      allocAccs.forEach((a) => {
        let V = mi > RI ? 0 : acctMonth(a.name, mk);
        if (a === mainAcc && mi <= RI) V += (salaryByPeriod[mk] || 0) - (salaryByMonth[mk] || 0);
        leV[a.name][i] = V;
      });
      const leWTotal = leTotals.netW[i] - transfersOf(le);
      let othersW = 0;
      allocAccs.forEach((a) => {
        if (a === mainAcc) return;
        let W = null;
        if (firstOfRole[a.role] === a.name) W = allocRule(a, le, true, mi > RI);
        if (W === null) {
          const B = budAlloc[a.name][i]; const V = leV[a.name][i];
          W = mi < RI ? 0 : mi > RI ? B : (B > 0 ? Math.max(0, B - V) : B < 0 ? Math.min(0, B - V) : 0);
        }
        W += dfL[a.name] || 0;
        leW[a.name][i] = W; othersW += W;
      });
      if (mainAcc) leW[mainAcc.name][i] = leWTotal - othersW;
      allocAccs.forEach((a) => {
        leX[a.name][i] = leV[a.name][i] + leW[a.name][i];
        const prevB = i === 0 ? openingAt[a.name] + (a === mainAcc ? salaryAdjStart : 0) : budBal[a.name][i - 1];
        budBal[a.name][i] = prevB + budAlloc[a.name][i];
        const prevL = i === 0 ? openingAt[a.name] : leBal[a.name][i - 1];
        leBal[a.name][i] = prevL + leX[a.name][i];
      });
      // tổng số dư ngân sách
      const clsSum = (balObj, classes) => allocAccs.filter((a) => classes.includes(a.asset_class)).reduce((s, a) => s + balObj[a.name][i], 0);
      budTotals.cash[i] = clsSum(budBal, CASH_CLASSES);
      budTotals.invest[i] = clsSum(budBal, INVEST_CLASSES);
      budTotals.credit[i] = clsSum(budBal, [DEBT_CLASS]);
      budTotals.total[i] = budTotals.cash[i] + budTotals.credit[i];
      budTotals.transfers[i] = budTotalChange;
    }
    const creditLimitSum = accounts.filter((a) => a.asset_class === DEBT_CLASS).reduce((s, a) => s + a.credit_limit, 0);
    for (let i = 0; i < H; i++) {
      budTotals.debt[i] = budTotals.credit[i] - creditLimitSum;
      budTotals.trueCash[i] = budTotals.cash[i] + budTotals.invest[i] + budTotals.debt[i];
    }
    const grp = (obj, g, i) => itemsByGroup[g].reduce((s, it) => s + ((obj[it] && obj[it][i]) || 0), 0);

    const budget = {
      months, status, base, reportMonth, items: gridItems, incomeGroups, expenseGroups, itemsByGroup,
      bud, act, le, tot, totals: budTotals, leTotals, rules: ruleOf,
      alloc: budAlloc, leV, leW, leX, budBal, leBal, mainAcc: mainAcc ? mainAcc.name : '',
      group: (kind, g, i) => grp(kind === 'bud' ? bud : kind === 'act' ? act : kind === 'le' ? le : tot, g, i),
      manual: manualBud, override: fcOverride, leRules: leRuleOf, special: SPECIAL,
      forecast: { method: useAvg ? 'avg3' : 'budget', requested: fcMethod, months: avgMonths, avg: avgOf },
    };


    // ================================================================ DÒNG TIỀN
    const flowAccs = accounts.filter((a) => CASH_CLASSES.includes(a.asset_class) || a.asset_class === DEBT_CLASS);
    const cols = [base].concat(months); // cột 0 = tháng gốc (chỉ thực tế)
    const N = cols.length;
    const cf = { cols, colStatus: ['Thực tế'].concat(status), accounts: flowAccs.map((a) => a.name) };
    const itemVal = (it, c) => (c === 0 ? itemActual(it, base) : tot[it][c - 1]);
    cf.item = {}; gridItems.forEach((it) => { cf.item[it] = cols.map((_, c) => itemVal(it, c)); });
    cf.group = {}; groupOrder.forEach((g) => { if (itemsByGroup[g]) cf.group[g] = cols.map((_, c) => itemsByGroup[g].reduce((s, it) => s + (cf.item[it] ? cf.item[it][c] : 0), 0)); });
    cf.income = cols.map((_, c) => incomeGroups.reduce((s, g) => s + cf.group[g][c], 0));
    cf.expense = cols.map((_, c) => expenseGroups.reduce((s, g) => s + cf.group[g][c], 0));
    cf.net = cols.map((_, c) => cf.income[c] + cf.expense[c]);
    cf.netBudget = cols.map((_, c) => (c === 0 ? cf.net[0] : budTotals.net[c - 1]));
    cf.netDiff = cols.map((_, c) => cf.net[c] - cf.netBudget[c]);
    // số dư thực tế theo ngày thực tế
    cf.actualBal = {};
    flowAccs.concat(accounts.filter((a) => !flowAccs.includes(a))).forEach((a) => {
      const arr = []; let run = a.opening_balance;
      cols.forEach((mk) => { run += acctMonth(a.name, mk); arr.push(run); });
      cf.actualBal[a.name] = arr;
    });
    cf.closeBal = {}; cf.openBal = {};
    flowAccs.forEach((a) => {
      cf.closeBal[a.name] = cols.map((_, c) => (c === 0 ? cf.actualBal[a.name][0] : leBal[a.name][c - 1]));
      cf.openBal[a.name] = cols.map((_, c) => (c === 0 ? a.opening_balance : round(cf.closeBal[a.name][c - 1], 0)));
    });
    const sumAcc = (obj, filter, c) => flowAccs.filter(filter).reduce((s, a) => s + obj[a.name][c], 0);
    const isCash = (a) => CASH_CLASSES.includes(a.asset_class); const isDebt = (a) => a.asset_class === DEBT_CLASS;
    cf.openCash = cols.map((_, c) => sumAcc(cf.openBal, isCash, c));
    cf.openCredit = cols.map((_, c) => (c === 0 ? sumAcc(cf.openBal, isDebt, c) : round(sumAcc(cf.openBal, isDebt, c), 0)));
    cf.openTotal = cols.map((_, c) => cf.openCash[c] + cf.openCredit[c]);
    cf.closeCash = cols.map((_, c) => sumAcc(cf.closeBal, isCash, c));
    cf.closeCredit = cols.map((_, c) => sumAcc(cf.closeBal, isDebt, c));
    cf.closeTotal = cols.map((_, c) => cf.closeCash[c] + cf.closeCredit[c]);
    cf.budgetCash = cols.map((_, c) => (c === 0 ? null : budTotals.cash[c - 1]));
    cf.cashDiff = cols.map((_, c) => (c === 0 ? null : cf.closeCash[c] - budTotals.cash[c - 1]));
    cf.cardUsed = cols.map((mk) => flowAccs.filter(isDebt).reduce((s, a) => s + acctMonth(a.name, mk), 0));
    // tài sản ròng
    const allAccActual = (cls, c) => accounts.filter((a) => a.asset_class === cls).reduce((s, a) => s + cf.actualBal[a.name][c], 0);
    cf.nw = {};
    CASH_CLASSES.forEach((k) => { cf.nw[k] = cols.map((_, c) => allAccActual(k, c)); });
    INVEST_CLASSES.forEach((k) => { cf.nw[k] = cols.map((_, c) => assets.inv.classValue[k][c]); });
    cf.nw[RECEIVABLE_CLASS] = cols.map((mk, c) => {
      const lim = c === 0 ? startDate : null; let s = 0;
      txs.forEach((t) => { if (t.counterparty && (c === 0 ? t.date < lim : t.date <= eomStr(mk))) s -= t.signed; });
      return s;
    });
    cf.nw[DEBT_CLASS] = cols.map((_, c) => allAccActual(DEBT_CLASS, c) - creditLimitSum);
    cf.netWorth = cols.map((_, c) => ASSET_CLASSES.reduce((s, k) => s + cf.nw[k][c], 0));
    // kiểm tra
    const effByMonth = {}; const otherByMonth = {}; const trByClass = {};
    txs.forEach((t) => {
      effByMonth[t.mk] = (effByMonth[t.mk] || 0) + t.effect;
      if (!t.counterparty && ['Collect payment on behalf of', 'Payment on behalf of', 'None Cost'].includes(t.cls)) otherByMonth[t.mk] = (otherByMonth[t.mk] || 0) + t.signed;
      if (t.cls === 'Transfer') { const k = t.assetClass + '|' + t.mk; trByClass[k] = (trByClass[k] || 0) + t.signed; }
    });
    cf.check = cols.map((mk, c) => {
      if (c === 0) return null;
      const open = cf.netWorth[c - 1]; const e = effByMonth[mk] || 0; const pl = assets.inv.plMonth[c]; const o = otherByMonth[mk] || 0;
      const recalc = open + e + pl + o;
      return { open, effect: e, pl, other: o, recalc, diff: round(cf.netWorth[c] - recalc, 0) };
    });
    cf.transfers = cols.map((mk, c) => {
      if (c === 0) return null;
      const rows = {}; let t = 0;
      TRANSFER_CLASSES.forEach((k) => { rows[k] = trByClass[k + '|' + mk] || 0; t += rows[k]; });
      return { rows, total: round(t, 0) };
    });
    cf.receivableChange = cols.map((_, c) => (c === 0 ? null : cf.nw[RECEIVABLE_CLASS][c] - cf.nw[RECEIVABLE_CLASS][c - 1]));
    // khối thực tế
    cf.actIncome = cols.map((_, c) => (c === 0 ? cf.income[0] : leTotals.incomeV[c - 1]));
    cf.actExpense = cols.map((_, c) => (c === 0 ? cf.expense[0] : leTotals.expenseV[c - 1]));
    cf.actNet = cols.map((_, c) => cf.actIncome[c] + cf.actExpense[c]);
    cf.actCash = cols.map((_, c) => flowAccs.filter(isCash).reduce((s, a) => s + cf.actualBal[a.name][c], 0));
    cf.actCredit = cols.map((_, c) => flowAccs.filter(isDebt).reduce((s, a) => s + cf.actualBal[a.name][c], 0));
    cf.actOpenCash = cols.map((_, c) => (c === 0 ? cf.openCash[0] : cf.actCash[c - 1]));
    cf.actTotal = cols.map((_, c) => cf.actCash[c] + cf.actCredit[c]);
    // tóm tắt lũy kế & cả kỳ
    const rIdx = months.indexOf(reportMonth);
    const upTo = (arr, last) => arr.slice(0, last + 1).reduce((a, b) => a + b, 0);
    cf.summary = function (series, budgetSeries, actualSeries) {
      // series: cột 0..N (gồm cột gốc); budgetSeries & actualSeries: 0..H-1
      const lastR = rIdx < 0 ? (RI < mkIdx(months[0]) ? -1 : H - 1) : rIdx;
      const ytdA = series[0] + (actualSeries ? upTo(actualSeries, lastR) : 0);
      const ytdB = series[0] + (budgetSeries ? upTo(budgetSeries, lastR) : 0);
      const fullF = series[0] + upTo(series.slice(1), H - 1);
      const fullB = series[0] + (budgetSeries ? upTo(budgetSeries, H - 1) : 0);
      return { ytdA, ytdB, ytdD: ytdA - ytdB, ytdP: ytdB ? (ytdA - ytdB) / Math.abs(ytdB) : null, fullF, fullB, fullD: fullF - fullB, fullP: fullB ? (fullF - fullB) / Math.abs(fullB) : null };
    };

    // ================================================================ TỔNG QUAN
    const ov = computeOverview({ S, months, base, reportMonth, RI, cf, budget, assets, accounts, txs, itemsByGroup, incomeGroups, expenseGroups, creditLimitSum, maxDate, groupOrder });

    return {
      settings: S, today, accounts, accByName, categories: cats, catByItem, groupOrder, groupDir, itemsByGroup, incomeGroups, expenseGroups,
      transactions: txs, maxDate, months, base, reportMonth, status, plan, budget, cashflow: cf, assets, overview: ov, creditLimitSum, deposits,
    };
  }

  function loadSettings(rows) {
    const o = {};
    rows.forEach((r) => {
      if (!r || !r.id) return;
      let v = r.value;
      if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { /* giữ nguyên */ } }
      o[r.id] = v;
    });
    return deepMerge(DEFAULT_SETTINGS, o);
  }

  // ================================================================== KẾ HOẠCH
  function computePlan(raw, S, months, lastYear) {
    const pit = S.pit; const ins = S.ins;
    const brackets = buildBrackets(pit.brackets);
    const flat = num(pit.flatRate); const thr = num(pit.flatThreshold);
    const ipRows = (raw.IncomePlan || []).map((r) => ({
      year: num(r.year), grossMain: num(r.gross_main), insPct: isBlank(r.ins_pct) ? 1 : num(r.ins_pct), grossSide: num(r.gross_side),
      bonusMain: num(r.bonus_main_months), bonusSide: num(r.bonus_side_months), dependents: num(r.dependents),
    })).filter((r) => r.year).sort((a, b) => a.year - b.year);
    const ipBy = {}; ipRows.forEach((r) => { ipBy[r.year] = r; });
    const ip = (y) => ipBy[y] || { year: y, grossMain: 0, insPct: 1, grossSide: 0, bonusMain: 0, bonusSide: 0, dependents: 0 };
    const pmBy = {}; (raw.PlanMonthly || []).forEach((r) => { if (r && r.month) pmBy[String(r.month).slice(0, 7)] = r; });
    const bonusMonth = num(pit.bonusMonth); const refundMonth = num(pit.refundMonth);
    const selfD = num(pit.selfDeduction), depD = num(pit.dependentDeduction);
    const sideTax = (v) => (v >= thr ? v * flat : 0);

    const monthly = months.map((mk) => {
      const y = mkYear(mk); const p = ip(y); const pm = pmBy[mk] || {};
      const method = pm.tax_method || 'Lũy tiến';
      const road = p.grossMain;
      const manual = isBlank(pm.gross_manual) ? null : evalExpr(pm.gross_manual);
      const used = manual !== null && !isNaN(manual) ? manual : road;
      const bonusMain = mkMonth(mk) === bonusMonth ? road * p.bonusMain : 0;
      const side = p.grossSide;
      const bonusSide = mkMonth(mk) === bonusMonth ? side * p.bonusSide : 0;
      const insBase = method === 'Cố định' ? 0 : road * p.insPct;
      const bhxh = Math.min(insBase, num(ins.capSocial)) * num(ins.bhxh);
      const bhyt = Math.min(insBase, num(ins.capSocial)) * num(ins.bhyt);
      const bhtn = Math.min(insBase, num(ins.capUnemp)) * num(ins.bhtn);
      const insTotal = bhxh + bhyt + bhtn;
      const deduction = selfD + p.dependents * depD;
      const tiNoBonus = Math.max(0, used - insTotal - deduction);
      const tiBonus = Math.max(0, used + bonusMain - insTotal - deduction);
      const taxSalary = method === 'Cố định' ? used * flat : progressiveTax(tiNoBonus, brackets);
      const taxWithBonus = method === 'Cố định' ? (used + bonusMain) * flat : progressiveTax(tiBonus, brackets);
      const taxSide = sideTax(side) + sideTax(bonusSide);
      const netMain = used - insTotal - taxSalary;
      const netSide = side - sideTax(side);
      const netBonusMain = bonusMain - (taxWithBonus - taxSalary);
      const netBonusSide = bonusSide - sideTax(bonusSide);
      return { mk, year: y, road, manual: manual !== null && !isNaN(manual) ? manual : '', method, used, bonusMain, side, bonusSide, insBase, bhxh, bhyt, bhtn, insTotal, deduction, tiNoBonus, tiBonus, taxSalary, taxWithBonus, taxSide, netMain, netSide, netBonusMain, netBonusSide, taxRefund: 0, totalNet: 0 };
    });

    // quyết toán theo năm
    const years = ipRows.map((r) => r.year);
    const firstYear = years.length ? years[0] : mkYear(months[0]);
    const annual = {};
    const avg = {};
    years.forEach((y) => {
      const p = ip(y);
      const ms = monthly.filter((m) => m.year === y);
      const inHorizon = y <= lastYear;
      const pre = y === firstYear ? S.taxPre : { incomeMain: 0, insurance: 0, taxWithheld: 0 };
      // bình quân tháng
      const insM = Math.min(p.grossMain * p.insPct, num(ins.capSocial)) * (num(ins.bhxh) + num(ins.bhyt)) + Math.min(p.grossMain * p.insPct, num(ins.capUnemp)) * num(ins.bhtn);
      const dedY = 12 * (selfD + p.dependents * depD);
      const tiM = Math.max(0, p.grossMain - insM - dedY / 12);
      const tiMB = Math.max(0, p.grossMain * (1 + p.bonusMain) - insM - dedY / 12);
      const taxM = progressiveTax(tiM, brackets);
      const taxMB = progressiveTax(tiMB, brackets);
      avg[y] = {
        insM, tiM, tiMB, taxM, taxMB,
        netMain: p.grossMain - insM - taxM,
        netSide: p.grossSide * (1 - (p.grossSide >= thr ? flat : 0)),
        netBonusMain: (p.grossMain * p.bonusMain - (taxMB - taxM)) / 12,
        netBonusSide: p.grossSide * p.bonusSide * (1 - (p.grossSide >= thr ? flat : 0)) / 12,
        refund: 0, total: 0,
      };
      const incomeMain = inHorizon ? sum(ms.map((m) => m.used + m.bonusMain)) + num(pre.incomeMain) : p.grossMain * (12 + p.bonusMain);
      const incomeSide = inHorizon ? sum(ms.map((m) => m.side + m.bonusSide)) : p.grossSide * (12 + p.bonusSide);
      const insur = inHorizon ? sum(ms.map((m) => m.insTotal)) + num(pre.insurance) : 12 * insM;
      const taxable = Math.max(0, incomeMain + incomeSide - insur - dedY);
      const taxYear = 12 * progressiveTax(taxable / 12, brackets);
      const withheldMain = inHorizon ? sum(ms.map((m) => m.taxWithBonus)) + num(pre.taxWithheld) : 12 * taxM + (taxMB - taxM);
      const withheldSide = inHorizon ? sum(ms.map((m) => m.taxSide)) : incomeSide * (p.grossSide >= thr ? flat : 0);
      const refund = withheldMain + withheldSide - taxYear;
      const effRate = incomeMain + incomeSide ? taxYear / (incomeMain + incomeSide) : 0;
      const toCash = y === firstYear && pit.refundMethod === 'Thủ công' ? num(pit.refundManual) : refund;
      annual[y] = { year: y, inHorizon, incomeMain, incomeSide, insurance: insur, deduction: dedY, taxable, taxYear, withheldMain, withheldSide, refund, effRate, toCash };
    });
    years.forEach((y) => {
      const a = avg[y];
      a.refund = annual[y - 1] ? annual[y - 1].toCash / 12 : 0;
      a.total = a.netMain + a.netSide + a.netBonusMain + a.netBonusSide + a.refund;
    });
    monthly.forEach((m) => {
      m.taxRefund = mkMonth(m.mk) === refundMonth && annual[m.year - 1] ? annual[m.year - 1].toCash : 0;
      m.totalNet = m.netMain + m.netSide + m.netBonusMain + m.netBonusSide + m.taxRefund;
    });

    // BHXH một lần
    const coefBy = {}; (raw.InflationCoef || []).forEach((r) => { coefBy[num(r.year)] = num(r.coef); });
    const bhRows = (raw.InsuranceHistory || []).filter((r) => r && (r.from_date || r.to_date)).map((r) => {
      const from = normDate(r.from_date), to = normDate(r.to_date);
      const y = from ? Number(from.slice(0, 4)) : '';
      const gross = isBlank(r.gross) ? ip(y).grossMain : num(r.gross);
      const ratio = isBlank(r.ratio) ? ip(y).insPct : num(r.ratio);
      const salary = Math.min(gross * ratio, num(ins.capSocial));
      const monthsN = from && to ? (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1 : 0;
      const pct = num(ins.employeeRate) || 0.08;
      const paid = salary * monthsN * pct;
      const coef = coefBy[y] || 0;
      const adj = salary * coef;
      const adjAmount = adj * monthsN;
      const check = (!from || !to || salary <= 0 || from.slice(0, 4) !== to.slice(0, 4) || to < from || coef === 0) ? 'Check' : 'OK';
      return Object.assign({}, r, { from, to, year: y, gross, ratio, salary, months: monthsN, pct, paid, coef, adj, adjAmount, check });
    });
    const totalMonths = sum(bhRows.map((r) => r.months));
    const avgAdj = totalMonths ? sum(bhRows.map((r) => r.adjAmount)) / totalMonths / 1e6 : 0;
    const conv = (m) => Math.floor(m / 12) + (m % 12 === 0 ? 0 : m % 12 <= 6 ? 0.5 : 1);
    const mBefore = sum(bhRows.filter((r) => r.year < 2014).map((r) => r.months));
    const mAfter = sum(bhRows.filter((r) => r.year >= 2014).map((r) => r.months));
    const yBefore = conv(mBefore), yAfter = conv(mAfter);
    const benefitMonths = yBefore * 1.5 + yAfter * 2;
    const lump = totalMonths === 0 ? 0 : totalMonths < 12 ? Math.min(sum(bhRows.map((r) => r.paid)), avgAdj * 2) : avgAdj * benefitMonths;
    const bhxh = { rows: bhRows, totalMonths, avgAdj, yBefore, yAfter, benefitMonths, lump, status: totalMonths === 0 ? 'Chưa có dữ liệu' : bhRows.some((r) => r.check === 'Check') ? 'Check' : 'OK' };

    // Mục tiêu dài hạn
    const LT = S.longTerm;
    const ltRows = (raw.LongTerm || []).map((r) => Object.assign({}, r, { year: num(r.year) })).filter((r) => r.year).sort((a, b) => a.year - b.year);
    const expKeys = ['housing', 'food', 'living', 'social', 'health', 'education', 'travel', 'family', 'obligations', 'advances', 'taxes', 'other'];
    let acc = num(LT.target);
    const long = ltRows.map((r, idx) => {
      const a = avg[r.year] || { netMain: 0, netSide: 0, netBonusMain: 0, netBonusSide: 0, refund: 0 };
      const incM = { main: a.netMain, side: a.netSide, bonusMain: a.netBonusMain, bonusSide: a.netBonusSide, recovery: num(r.recovery), refund: a.refund };
      const incMonth = sum(Object.values(incM));
      const expM = {}; expKeys.forEach((k) => { expM[k] = num(r[k]); });
      const expMonth = sum(Object.values(expM));
      const incomeYear = incMonth * 12; const expenseYear = expMonth * 12;
      const saving = incomeYear - expenseYear;
      const startAcc = acc;
      const interest = startAcc * num(LT.rate);
      const big = num(r.big1) + num(r.big2) + num(r.big3);
      const endAcc = startAcc + interest + saving + big;
      acc = endAcc;
      const age = r.year - num(LT.birthYear);
      return { year: r.year, age, experience: age - num(LT.careerStartAge) + 0, incM, incMonth, expM, expMonth, incomeYear, expenseYear, saving, rate: incomeYear ? saving / incomeYear : 0, startAcc, interest, big, big1: num(r.big1), big2: num(r.big2), big3: num(r.big3), endAcc, raw: r };
    });
    // Excel: kinh nghiệm năm đầu = tuổi - 22, các năm sau +1 (tương đương)
    return { monthly, annual, avg, years, firstYear, bhxh, long, brackets, expKeys };
  }

  // ================================================================== TÀI SẢN & NỢ
  function computeAssets(raw, S, ctx) {
    const { accounts, accByName, txs, months, base, reportMonth, start, today } = ctx;
    const cols = [base].concat(months);
    // A. Thẻ tín dụng
    const cards = accounts.filter((a) => a.role === 'card');
    const cardNames = cards.map((a) => a.name);
    const totalLimit = cards.reduce((s, a) => s + a.credit_limit, 0) || num(S.card.totalLimit);
    const RI = mkIdx(reportMonth);
    const inst = (raw.Installments || []).filter((r) => r && r.name).map((r) => {
      if (isLegacyInst(r)) {
        // khoản cũ (giống Excel): trả đều gốc, không lãi, không phí, lịch tính từ tháng báo cáo
        const total = num(r.total), n = Math.max(1, num(r.months) || 1), monthly = total / n;
        const paidCount = Math.max(0, Math.min(n, num(r.paid_count)));
        const paid = Math.min(total, paidCount * monthly);
        const remaining = total - paid;
        const schedule = months.map((mk) => {
          const k = mkIdx(mk) - RI; if (k < 0) return 0;
          const left = remaining - k * monthly;
          return left >= monthly - 0.5 ? monthly : left > 0.5 ? left : 0;
        });
        const thisMonth = remaining > 0.5 ? Math.min(monthly, remaining) : 0;
        const P = instPlan(r);
        return Object.assign({}, r, P, { kind: 'card', total, months: n, monthly, paidCount, paid, remaining, remainingPrincipal: remaining, remainingCost: 0, schedule, thisMonth, periodsLeft: n - paidCount, nextDue: '', overdue: false });
      }
      const P = instPlan(r); const n = P.months; const paidCount = Math.max(0, Math.min(n, Math.floor(num(r.paid_count))));
      const left = P.periods.slice(paidCount);
      const remaining = sum(left.map((x) => x.pay));
      const remainingPrincipal = sum(left.map((x) => x.principal));
      const remainingCost = sum(left.map((x) => x.interest + x.fee));
      // kỳ chưa trả rơi vào tháng của ngày đến hạn (nếu có ngày trả kỳ đầu), quá hạn dồn vào tháng báo cáo
      const byMonth = {};
      left.forEach((x, j) => {
        const p = paidCount + j;
        let mk = P.first_due ? addMonthsDate(P.first_due, p).slice(0, 7) : mkFromIdx(RI + j);
        if (mk < reportMonth) mk = reportMonth;
        byMonth[mk] = (byMonth[mk] || 0) + x.pay;
      });
      const schedule = months.map((mk) => byMonth[mk] || 0);
      const nextDue = P.first_due && paidCount < n ? addMonthsDate(P.first_due, paidCount) : '';
      return Object.assign({}, r, P, { paidCount, paid: sum(P.periods.slice(0, paidCount).map((x) => x.pay)), remaining, remainingPrincipal, remainingCost, schedule,
        thisMonth: byMonth[reportMonth] || 0, periodsLeft: n - paidCount, nextDue, overdue: !!nextDue && nextDue < today, monthly: left.length ? left[0].pay : 0 });
    });
    const cardInst = inst.filter((r) => r.kind === 'card');
    const instRemaining = sum(cardInst.map((r) => r.remainingPrincipal));
    const limitAfterInst = totalLimit - instRemaining;
    const available = cards.reduce((s, a) => { let b = a.opening_balance; txs.forEach((t) => { if (t.account === a.name) b += t.signed; }); return s + b; }, 0);
    const spent = limitAfterInst - available;
    const instThisMonth = sum(cardInst.map((r) => r.thisMonth));
    const paylater = accounts.filter((a) => a.role === 'paylater').reduce((s, a) => { let b = a.opening_balance; txs.forEach((t) => { if (t.account === a.name) b += t.signed; }); return s + (a.credit_limit - b); }, 0);
    const card = { paylaterOutstanding: paylater, cards: cardNames, totalLimit, inst, instRemaining, limitAfterInst, available, availablePct: totalLimit ? available / totalLimit : 0, spent, instThisMonth, payable: spent + instThisMonth, instMonthTotals: months.map((_, i) => sum(inst.map((r) => r.schedule[i]))),
      instAll: { remaining: sum(inst.map((r) => r.remaining)), principal: sum(inst.map((r) => r.remainingPrincipal)), cost: sum(inst.map((r) => r.remainingCost)), thisMonth: sum(inst.map((r) => r.thisMonth)), overdue: inst.filter((r) => r.overdue).length } };

    // B. Công nợ cá nhân
    const cpOrder = []; const cp = {};
    txs.slice().sort((a, b) => a._i - b._i).forEach((t) => {
      if (!t.counterparty) return;
      if (!cp[t.counterparty]) { cp[t.counterparty] = { name: t.counterparty, out: 0, in: 0, last: '', txs: [] }; cpOrder.push(t.counterparty); }
      const o = cp[t.counterparty];
      if (t.direction === 'Cash Out') o.out += t.amount; else if (t.direction === 'Cash In') o.in += t.amount;
      if (t.date > o.last) o.last = t.date;
      o.txs.push(t);
    });
    const receivables = cpOrder.map((n) => {
      const o = cp[n]; const bal = o.out - o.in;
      const days = bal !== 0 && o.last ? Math.round((dUTC(today) - dUTC(o.last)) / 86400000) : '';
      let run = 0;
      const detail = o.txs.map((t) => { const outV = t.direction === 'Cash Out' ? t.amount : 0; const inV = t.direction === 'Cash In' ? t.amount : 0; run += outV - inV; return { id: t.id, date: t.date, content: t.content, account: t.account, out: outV, in: inV, running: run, item: t.item }; });
      return { name: n, out: o.out, in: o.in, balance: bal, last: o.last, days, status: bal === 0 ? 'Đã tất toán' : bal > 0 ? 'Đang phải thu' : 'Đang phải trả', detail };
    });
    const recTotal = sum(receivables.map((r) => r.balance));
    const openCount = receivables.filter((r) => r.balance !== 0).length;
    const biggest = receivables.reduce((m, r) => (r.balance > (m ? m.balance : 0) ? r : m), null);

    // C. Đầu tư (vàng, ngoại tệ, cổ phiếu & quỹ) – giá nhập tay + giá thị trường tự động
    const instr = (raw.Instruments || []).filter((r) => r && r.code).map((r) => {
      const kind = r.kind || guessKind(r);
      return Object.assign({}, r, { kind, auto: isAuto(r.auto_price), quote: quoteCode(r.code, kind), factor: unitFactor(kind, r.unit) });
    });
    const priceBy = {}; (raw.Prices || []).forEach((p) => { if (!p || !p.code || isBlank(p.price)) return; (priceBy[p.code] = priceBy[p.code] || {})[String(p.month)] = num(p.price); });
    // giá thị trường: lấy bản ghi mới nhất trong từng tháng
    const mkt = {}; // quote -> sorted rows
    (raw.Market || []).forEach((r) => {
      if (!r || !r.code || !r.date) return;
      const row = { date: normDate(r.date), buy: num(r.buy), sell: num(r.sell), price: num(r.price), source: r.source || '', updated_at: r.updated_at || '' };
      (mkt[String(r.code).toUpperCase()] = mkt[String(r.code).toUpperCase()] || []).push(row);
    });
    Object.keys(mkt).forEach((k) => mkt[k].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)));
    const valOf = (ins, r) => { if (!r) return null; const v = ins.kind === 'stock' ? (r.price || r.buy) : (r.buy || r.price); return v ? v * ins.factor : null; };
    const marketIn = (ins, fromDate, toDate) => { const rows = mkt[ins.quote] || []; let hit = null; rows.forEach((r) => { if (r.date >= fromDate && r.date <= toDate) hit = r; }); return hit; };
    const marketLatest = (ins) => { const rows = mkt[ins.quote] || []; return rows.length ? rows[rows.length - 1] : null; };
    const trades = (raw.Trades || []).filter((t) => t && t.code && t.date).map((t) => Object.assign({}, t, { date: normDate(t.date), qty: num(t.qty), price: num(t.price), fee: num(t.fee), signedQty: t.side === 'Bán' ? -num(t.qty) : num(t.qty), value: num(t.qty) * num(t.price) }))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const startDate = months[0] + '-01';
    const colKeys = ['open'].concat(months);
    const holdings = {}; const prices = {}; const priceSrc = {}; const values = {}; const usedPrice = {};
    instr.forEach((ins) => {
      holdings[ins.code] = cols.map((mk, c) => sum(trades.filter((t) => t.code === ins.code && (c === 0 ? t.date < startDate : t.date <= eomStr(mk))).map((t) => t.signedQty)));
      const man = priceBy[ins.code] || {};
      prices[ins.code] = []; priceSrc[ins.code] = []; usedPrice[ins.code] = [];
      let carry = 0;
      colKeys.forEach((k, c) => {
        // giá nhập tay luôn được ưu tiên; mã bật tự động lấy giá thị trường cuối tháng cho tháng chưa nhập
        let p = man[k] !== undefined ? man[k] : null; let src = p !== null ? 'manual' : '';
        if (p === null && ins.auto) {
          const r = c > 0 ? marketIn(ins, k + '-01', eomStr(k) < today ? eomStr(k) : today) : marketIn(ins, '0000-00-00', fmtUTC(dUTC(startDate) - 86400000));
          const v = valOf(ins, r);
          if (v) { p = v; src = 'auto'; }
        }
        prices[ins.code].push(p === null ? '' : p); priceSrc[ins.code].push(src);
        if (p !== null && !isNaN(p)) carry = p;
        usedPrice[ins.code].push(carry);
      });
      values[ins.code] = usedPrice[ins.code].map((p, c) => holdings[ins.code][c] * p);
    });
    const classValue = {}; const classCost = {}; const plCum = {}; const plM = {};
    INVEST_CLASSES.forEach((cls) => {
      classValue[cls] = cols.map((_, c) => sum(instr.filter((i) => i.asset_class === cls).map((i) => values[i.code][c])));
      const openCls = accounts.filter((a) => a.asset_class === cls).reduce((s, a) => s + a.opening_balance, 0);
      classCost[cls] = cols.map((mk, c) => openCls + sum(txs.filter((t) => t.assetClass === cls && (c === 0 ? t.date < startDate : t.date <= eomStr(mk))).map((t) => t.signed)));
      plCum[cls] = cols.map((_, c) => classValue[cls][c] - classCost[cls][c]);
      plM[cls] = cols.map((_, c) => (c === 0 ? 0 : plCum[cls][c] - plCum[cls][c - 1]));
    });
    const plMonth = cols.map((_, c) => (c === 0 ? 0 : INVEST_CLASSES.reduce((s, k) => s + plM[k][c], 0)));
    const ri = months.indexOf(reportMonth);
    const valueAtReport = ri >= 0 ? INVEST_CLASSES.reduce((s, k) => s + classValue[k][ri + 1], 0) : 0;
    // từng mã: giá vốn bình quân, lãi lỗ đã thực hiện / chưa thực hiện, giá trị hiện tại
    const stats = {};
    instr.forEach((ins) => {
      let qty = 0, cost = 0, realized = 0, bought = 0, sold = 0;
      trades.filter((t) => t.code === ins.code && t.date <= today).forEach((t) => {
        if (t.side === 'Bán') {
          const avg = qty > 0 ? cost / qty : 0; const q = Math.min(t.qty, Math.max(qty, 0));
          realized += t.qty * t.price - t.fee - avg * q; cost -= avg * q; qty -= t.qty; sold += t.qty * t.price - t.fee;
        } else { qty += t.qty; cost += t.qty * t.price + t.fee; bought += t.qty * t.price + t.fee; }
      });
      const live = ins.auto ? marketLatest(ins) : null;
      const liveVal = valOf(ins, live);
      let curPrice = liveVal || 0; let priceDate = live ? live.date : '';
      if (!curPrice) { const arr = usedPrice[ins.code]; const k = ri >= 0 ? ri + 1 : arr.length - 1; curPrice = arr[Math.max(0, Math.min(k, arr.length - 1))] || 0; priceDate = ''; }
      const value = qty * curPrice;
      stats[ins.code] = { qty, cost, avgCost: qty > 0 ? cost / qty : 0, realized, unrealized: value - cost, value, curPrice, priceDate, live, bought, sold, pct: cost > 0 ? (value - cost) / cost : null };
    });
    const marketLatestAll = {}; Object.keys(mkt).forEach((k) => { marketLatestAll[k] = mkt[k][mkt[k].length - 1]; });
    const autoPriceAt = (code, k) => { const ins = instr.find((x) => x.code === code); if (!ins) return null; return valOf(ins, k === 'open' ? marketIn(ins, '0000-00-00', fmtUTC(dUTC(startDate) - 86400000)) : marketIn(ins, k + '-01', eomStr(k) < today ? eomStr(k) : today)); };
    const inv = { autoPriceAt, instruments: instr, trades, holdings, prices, priceSrc, usedPrice, values, classValue, classCost, plCum, plM, plMonth, colKeys, valueAtReport, stats, market: marketLatestAll, marketHistory: mkt, classes: INVEST_CLASSES };
    return { card, receivables, recTotal, openCount, biggest, inv };
  }

  // ================================================================== TỔNG QUAN
  function computeOverview(c) {
    const { S, months, reportMonth, cf, budget, assets, accounts, txs, itemsByGroup, incomeGroups, expenseGroups, creditLimitSum, maxDate } = c;
    const col = (mk) => cf.cols.indexOf(mk);
    const rc = col(reportMonth);
    const at = (arr, k) => (k >= 0 && k < arr.length ? arr[k] : 0);
    const kpi = {
      cashNow: at(cf.actCash, rc),
      cashChange: at(cf.actCash, rc) - at(cf.actOpenCash, rc),
      netMonth: at(cf.actNet, rc),
      incomeMonth: at(cf.actIncome, rc), expenseMonth: at(cf.actExpense, rc),
      saveRate: at(cf.actIncome, rc) ? at(cf.actNet, rc) / at(cf.actIncome, rc) : 0,
      cardAvailable: assets.card.available, cardPct: assets.card.availablePct, cardPayable: assets.card.payable,
      receivable: assets.recTotal,
    };
    const ytd = cf.summary(cf.net, budget.totals.net, budget.leTotals.netV);
    kpi.ytdDiff = ytd.ytdD; kpi.ytdActual = ytd.ytdA; kpi.ytdBudget = ytd.ytdB;

    // số dư theo tài khoản đến ngày
    const asOf = S.general.balanceAsOf || '';
    const lim = asOf || '9999-12-31';
    const balRow = (a) => {
      let mv = 0; let last = '';
      txs.forEach((t) => { if (t.account === a.name && t.date <= lim) { mv += t.signed; if (t.date > last) last = t.date; } });
      const cur = a.opening_balance + mv;
      const bank = isBlank(a.bank_balance) ? '' : num(a.bank_balance);
      const diff = bank === '' ? '' : bank - cur;
      return { name: a.name, cls: a.asset_class, type: a.asset_class === DEBT_CLASS ? 'Hạn mức còn' : String(a.asset_class).split(' &')[0], opening: a.opening_balance, movement: mv, current: cur, last, bank, diff, state: bank === '' ? 'Chưa đối chiếu' : Math.abs(diff) < 1 ? 'Khớp' : 'Lệch', limit: a.credit_limit };
    };
    const cashRows = accounts.filter((a) => CASH_CLASSES.includes(a.asset_class)).map(balRow);
    const debtRows = accounts.filter((a) => a.asset_class === DEBT_CLASS).map(balRow);
    const cashTotal = { opening: sum(cashRows.map((r) => r.opening)), movement: sum(cashRows.map((r) => r.movement)), current: sum(cashRows.map((r) => r.current)), diff: cashRows.some((r) => r.bank !== '') ? sum(cashRows.map((r) => (r.diff === '' ? 0 : r.diff))) : '' };
    const debtOutstanding = sum(debtRows.map((r) => r.current)) - sum(debtRows.map((r) => r.limit));
    const balances = { asOf, dataTo: maxDate, cashRows, debtRows, cashTotal, debtOutstanding, trueRemaining: cashTotal.current + debtOutstanding };

    // 1. bảng tháng
    const H = months.length;
    const monthTable = months.map((mk, i) => ({
      mk, status: cf.colStatus[i + 1], income: cf.income[i + 1], expense: cf.expense[i + 1], net: cf.net[i + 1], netBudget: budget.totals.net[i],
      netDiff: cf.net[i + 1] - budget.totals.net[i], cash: cf.closeCash[i + 1], cashBudget: budget.totals.cash[i], cashDiff: cf.closeCash[i + 1] - budget.totals.cash[i],
    }));
    const mtTotal = { income: sum(monthTable.map((r) => r.income)), expense: sum(monthTable.map((r) => r.expense)), net: sum(monthTable.map((r) => r.net)), netBudget: sum(monthTable.map((r) => r.netBudget)), netDiff: sum(monthTable.map((r) => r.netDiff)), cash: monthTable[H - 1].cash, cashBudget: monthTable[H - 1].cashBudget, cashDiff: monthTable[H - 1].cashDiff };

    // 4. chi tiết theo hạng mục giữa 2 tháng
    let from = S.general.viewFrom || months[0]; let to = S.general.viewTo || months[H - 1];
    if (months.indexOf(from) < 0) from = months[0];
    if (months.indexOf(to) < 0) to = months[H - 1];
    if (mkIdx(to) < mkIdx(from)) to = from;
    const h76 = mkIdx(reportMonth) < mkIdx(to) ? reportMonth : to;
    const fi = months.indexOf(from), ti = months.indexOf(to);
    let hi = months.indexOf(h76); if (hi < 0) hi = mkIdx(h76) < mkIdx(months[0]) ? -1 : H - 1;
    const sumRange = (arr, a, b) => { let s = 0; for (let i = a; i <= b; i++) s += arr[i] || 0; return s; };
    const actualRange = (key, isGroup) => {
      let s = 0;
      txs.forEach((t) => { if ((isGroup ? t.group : t.item) === key && mkIdx(t.pmk) >= mkIdx(from) && mkIdx(t.pmk) <= mkIdx(h76)) s += t.signed; });
      return s;
    };
    const evalTxt = (d) => (Math.abs(d) < 1000 ? 'Đúng kế hoạch' : d > 0 ? 'Tốt hơn' : 'Kém hơn');
    const mkRow = (label, type, A, B, F, G) => ({ label, type, ytdA: A, ytdB: B, ytdD: A - B, fullF: F, fullB: G, fullD: F - G, pct: G === 0 ? '' : (F - G) / Math.abs(G), eval: evalTxt(F - G) });
    const detail = [];
    const groupRows = (groups) => groups.map((g) => {
      const itemsArr = itemsByGroup[g];
      const bArr = (i) => itemsArr.reduce((s, it) => s + budget.bud[it][i], 0);
      const fArr = (i) => itemsArr.reduce((s, it) => s + budget.tot[it][i], 0);
      let B = 0, F = 0, G = 0; for (let i = fi; i <= hi; i++) B += bArr(i); for (let i = fi; i <= ti; i++) { F += fArr(i); G += bArr(i); }
      const gr = mkRow(g, 'group', actualRange(g, true), B, F, G);
      gr.children = itemsArr.map((it) => mkRow(it, 'item', actualRange(it, false), sumRange(budget.bud[it], fi, hi), sumRange(budget.tot[it], fi, ti), sumRange(budget.bud[it], fi, ti)));
      return gr;
    });
    const incRows = groupRows(incomeGroups); const expRows = groupRows(expenseGroups);
    const totalRow = (label, rows, budArr) => mkRow(label, 'total', sum(rows.map((r) => r.ytdA)), sumRange(budArr, fi, hi), sum(rows.map((r) => r.fullF)), sumRange(budArr, fi, ti));
    const incT = totalRow('Tổng thu', incRows, budget.totals.income);
    const expT = totalRow('Tổng chi', expRows, budget.totals.expense);
    detail.push(incT, ...incRows, expT, ...expRows);
    const netRow = mkRow('Thu – chi (dòng tiền ròng)', 'total', incT.ytdA + expT.ytdA, sumRange(budget.totals.net, fi, hi), sumRange(cf.net.slice(1), fi, ti), sumRange(budget.totals.net, fi, ti));
    const hc = col(h76), tc = col(to);
    const cashRow = mkRow('Tiền cuối kỳ', 'total', at(cf.actCash, hc), hi >= 0 ? budget.totals.cash[hi] : 0, at(cf.closeCash, tc), budget.totals.cash[ti]);
    const debtRow = mkRow('Nợ thẻ & ví trả sau', 'total', -(creditLimitSum - at(cf.actCredit, hc)), hi >= 0 ? -(creditLimitSum - budget.totals.credit[hi]) : 0, -(creditLimitSum - at(cf.closeCredit, tc)), -(creditLimitSum - budget.totals.credit[ti]));
    const trueRow = mkRow('Tiền thật sự còn lại (đã trừ nợ thẻ)', 'total', cashRow.ytdA + debtRow.ytdA, cashRow.ytdB + debtRow.ytdB, cashRow.fullF + debtRow.fullF, cashRow.fullB + debtRow.fullB);
    const tail = [netRow, cashRow, debtRow, trueRow];

    // 2. cầu nối tiền đầu kỳ -> cuối kỳ
    const saveItems = budget.items.filter((it) => budget.rules[it] === 'save_pct' || it === 'Gửi tiết kiệm');
    const saveF = saveItems.reduce((s, it) => s + sumRange(budget.tot[it], fi, ti), 0);
    const openCashFrom = at(cf.openCash, col(from));
    const bridge = { open: openCashFrom, net: netRow.fullF, savings: -saveF, closing: cashRow.fullF, debt: debtRow.fullF, trueCash: cashRow.fullF + debtRow.fullF };
    bridge.card = bridge.closing - bridge.open - bridge.net - bridge.savings;

    // 3. tài sản ròng hiện tại theo lớp
    const nw = {}; ASSET_CLASSES.forEach((k) => { nw[k] = at(cf.nw[k], rc); });
    const netWorth = at(cf.netWorth, rc);
    const cashByAcc = cf.accounts.map((n) => ({ name: n, value: at(cf.actualBal[n], rc), cls: (accounts.find((a) => a.name === n) || {}).asset_class }));

    return { kpi, balances, monthTable, mtTotal, from, to, h76, detail, tail, bridge, nw, netWorth, cashByAcc };
  }

  const Engine = {
    compute, instPlan, INST_KINDS, INST_METHODS, depositPlan, depositEvents, normDeposit, addMonthsDate, daysBetween, PAYOUTS, MATURITY, evalExpr, normDate, mkOf, mkAdd, mkIdx, mkYear, mkMonth, eomStr, weekdayName, todayStr, progressiveTax, buildBrackets,
    ASSET_CLASSES, CASH_CLASSES, INVEST_CLASSES, TRANSFER_CLASSES, KINDS, AUTO_KINDS, guessKind, quoteCode, unitFactor, isAuto, DEBT_CLASS, CLASSES, CLASS_LABELS, ROLES, BUDGET_RULES, SPECIAL, DEFAULT_SETTINGS, loadSettings, num, round,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  else root.Engine = Engine;
})(typeof self !== 'undefined' ? self : this);
