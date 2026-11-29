/* view-deposits.js – Sổ tiết kiệm ngân hàng: danh sách sổ, lãi dự thu, lịch nhận lãi / gốc,
 * xác nhận đáo hạn (tự ghi giao dịch lãi và chuyển tiền), tái tục, tất toán trước hạn. */
(function () {
  'use strict';
  const App = window.App, E = window.Engine;
  const { esc, money, compact, mLabel, dLabel, uid } = App;
  const TERMS = [1, 2, 3, 6, 9, 12, 13, 18, 24, 36];
  const pctTxt = (r) => (Math.round(r * 10000) / 100).toLocaleString('vi-VN') + '%';
  const nowModel = () => App.state.modelNow || App.state.model;
  const accNames = () => nowModel().accounts.map((a) => a.name);
  const savingsAcc = () => { const m = nowModel(); const a = m.accounts.find((x) => x.role === 'savings'); return a ? a.name : (m.accounts[0] || {}).name || ''; };
  const mainAcc = () => nowModel().budget.mainAcc || accNames()[0] || '';
  const depRow = (id) => App.rows('Deposits').find((d) => d.id === id);
  const interestItem = () => { const c = App.rows('Categories'); return c.find((x) => x.budget_rule === 'interest' && x.direction === 'Cash In') || c.find((x) => x.item === 'Tiền lãi'); };
  const transferItem = () => { const c = App.rows('Categories').filter((x) => x.direction === 'Both'); return c.find((x) => /tiết kiệm/i.test(x.item)) || c.find((x) => /chuyển giữa/i.test(x.item)) || c[0]; };
  const termLabel = (n) => (n % 12 === 0 && n >= 12 ? `${n / 12} năm` : `${n} tháng`);
  const actLabel = (d) => (d.payout === 'monthly' && d.on_maturity === 'renew_all' ? 'Tái tục gốc' : E.MATURITY[d.on_maturity]);

  // ------------------------------------------------------------------ giao dịch phát sinh
  let seq = 0;
  const tx = (id, date, account, dir, cat, amount, content) => ({ id, date, account, direction: dir, group: cat.group, item: cat.item, counterparty: '', content, amount: Math.round(amount), note: 'Sổ tiết kiệm', seq: Date.now() + (seq++) });
  const transferPair = (idp, date, from, to, amount, content) => {
    const t = transferItem(); if (!t) throw new Error('Chưa có hạng mục chuyển tiền nội bộ (nhóm hướng "Both") trong Thiết lập');
    return [tx(idp + 'a', date, from, 'Cash Out', t, amount, content), tx(idp + 'b', date, to, 'Cash In', t, amount, content)];
  };
  // Ghi nhận các sự kiện đến hạn (theo thứ tự ngày): giao dịch lãi, chuyển gốc/lãi, cập nhật sổ
  App.depositProcess = (events) => {
    const ii = interestItem(); if (!ii) { App.toast('Chưa có hạng mục "Tiền lãi" (Thu). Thêm trong Thiết lập → Danh mục.', true); return false; }
    const txs = []; const upd = {};
    events.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).forEach((e) => {
      const d = upd[e.dep] || Object.assign({}, depRow(e.dep)); if (!d.id) return;
      const base = 'dp-' + d.id + '-' + e.date;
      if (e.interest > 0) txs.push(tx(base + '-i', e.date, e.interestTo, 'Cash In', ii, e.interest, `Lãi ${d.name}${e.kind === 'interest' ? ' tháng ' + mLabel(e.date.slice(0, 7)) : ''}`));
      if (e.out > 0) txs.push(...transferPair(base + '-o', e.date, d.account, e.outTo, e.out, `Tất toán ${d.name}`));
      d.paid_until = e.date;
      if (e.kind === 'maturity') {
        if (e.action === 'close') { d.status = 'closed'; d.close_date = e.date; }
        else { d.open_date = e.date; d.principal = e.newPrincipal; }
      }
      upd[e.dep] = d;
    });
    const ops = [];
    if (txs.length) ops.push({ op: 'save', table: 'Transactions', rows: txs });
    const rows = Object.values(upd); if (rows.length) ops.push({ op: 'save', table: 'Deposits', rows });
    if (ops.length) App.commit(ops);
    return { txs: txs.length, deps: rows.length };
  };

  // ------------------------------------------------------------------ GIAO DIỆN
  App.depositTab = () => {
    const m = nowModel(); const D = m.deposits; const today = m.today; const y = +today.slice(0, 4);
    if (App.state.noDeposits) return `<div class="card"><b>Máy chủ chưa hỗ trợ sổ tiết kiệm</b><p class="muted" style="margin:6px 0 0">Tính năng đang được cập nhật trên máy chủ dữ liệu. Vui lòng thử lại sau.</p></div>`;
    const pend = D.pending.map((e) => {
      const d = D.list.find((x) => x.id === e.dep) || {};
      const what = e.kind === 'interest' ? `Lãi tháng về ${esc(e.interestTo)}` : e.action === 'close' ? `Tất toán, ${money(e.out || e.principal + e.interest)} về ${esc(e.outTo)}` : e.action === 'renew_all' ? `Tái tục, gốc mới ${money(e.newPrincipal)}` : `Tái tục gốc, lãi về ${esc(e.interestTo)}`;
      return `<div class="li static"><div class="grow"><div class="t">${esc(d.name || '')}</div><div class="d">${e.kind === 'interest' ? 'Trả lãi' : 'Đáo hạn'} ${dLabel(e.date)}: ${what}</div></div><div class="amt pos">+${money(e.interest)}<small>tiền lãi</small></div></div>`;
    }).join('');
    const pendCard = D.pending.length ? `<div class="card dep-due"><div class="li static"><div class="grow"><div class="t">${D.pending.length} khoản đến hạn cần ghi nhận</div><div class="d">Xác nhận để app ghi giao dịch tiền lãi${D.pending.some((e) => e.out) ? ' và chuyển tiền tất toán' : ''} vào Nhật ký.</div></div>
        <button class="btn sm pri" data-act="depConfirm">Xác nhận</button></div>${pend}</div>` : '';
    const yearInt = Object.keys(D.interestByMonth).filter((k) => +k.slice(0, 4) === y).reduce((s, k) => s + D.interestByMonth[k], 0);
    const avgRate = D.principal ? D.list.reduce((s, d) => s + d.principal * d.rate, 0) / D.principal : 0;
    const kpis = `<div class="kpis" style="margin-top:0">
      <div class="kpi"><div class="k">Tổng tiền gửi</div><div class="v">${compact(D.principal)}</div><div class="s">${D.list.length} sổ đang mở</div></div>
      <div class="kpi"><div class="k">Lãi dự thu đến hôm nay</div><div class="v pos">${compact(D.accrued)}</div><div class="s">Chưa nhận, chưa tính vào số dư</div></div>
      <div class="kpi"><div class="k">Lãi năm ${y} theo lịch</div><div class="v">${compact(yearInt)}</div><div class="s">Lãi suất bình quân ${pctTxt(avgRate)}/năm</div></div></div>`;
    const list = D.list.slice().sort((a, b) => (a.maturity < b.maturity ? -1 : 1)).map((d) => {
      const left = d.daysLeft > 0 ? `còn ${d.daysLeft} ngày` : d.daysLeft === 0 ? 'đáo hạn hôm nay' : `quá hạn ${-d.daysLeft} ngày`;
      return `<div class="bud-item" data-act="depEdit" data-id="${esc(d.id)}"><div class="top"><b>${esc(d.name)}${d.bank ? ` <span class="muted">· ${esc(d.bank)}</span>` : ''}</b><span class="num">${money(d.principal)}</span></div>
        <div class="meter"><i style="width:${Math.round(d.elapsed * 100)}%"></i></div>
        <div class="meta"><span>${termLabel(d.term_months)}, ${pctTxt(d.rate)}/năm, ${E.PAYOUTS[d.payout].toLowerCase()}</span><span>Đáo hạn ${dLabel(d.maturity)} (${left})</span></div>
        <div class="meta"><span>Lãi dự thu <b class="pos">${money(d.accrued)}</b></span><span>Lãi cả kỳ ${money(d.interestTerm)}</span><span>${esc(actLabel(d))}</span></div></div>`;
    }).join('');
    // lịch 12 tháng tới
    const nowMk = today.slice(0, 7); const sched = [];
    for (let k = 0; k < 12; k++) {
      const mk = E.mkAdd(nowMk, k); const evs = D.events.filter((e) => e.mk === mk);
      const it = evs.reduce((s, e) => s + e.interest, 0); const back = evs.reduce((s, e) => s + (e.out || 0), 0);
      if (it || back) sched.push(`<div class="kpi" style="padding:8px 10px"><div class="k">${mLabel(mk)}</div><div class="v" style="font-size:15px">+${compact(it)}</div><div class="s">${back ? 'Tất toán, về ' + compact(back) : 'tiền lãi'}</div></div>`);
    }
    const closed = D.closed.slice().sort((a, b) => (a.close_date < b.close_date ? 1 : -1));
    const closedHtml = closed.length ? `<details class="section dep-closed"><summary>Đã tất toán <small>${closed.length} sổ</small></summary><div class="list" style="margin-top:8px">${closed.map((d) => `<div class="li" data-act="depEdit" data-id="${esc(d.id)}"><div class="grow"><div class="t">${esc(d.name)}</div><div class="d">${termLabel(d.term_months)}, ${pctTxt(d.rate)}/năm, tất toán ${d.close_date ? dLabel(d.close_date) : ''}</div></div><div class="amt">${money(d.principal)}</div></div>`).join('')}</div></details>` : '';
    return `${pendCard}${kpis}
      <div class="section"><h2>Sổ đang gửi</h2><div class="list">${list || '<div class="empty"><b>Chưa có sổ tiết kiệm</b>Thêm sổ để app tính lãi theo kỳ hạn, nhắc ngày đáo hạn và đưa tiền lãi vào ngân sách, dự báo.</div>'}</div>
        <div class="btns"><button class="btn pri" data-act="depAdd">Thêm sổ tiết kiệm</button></div></div>
      ${sched.length ? `<div class="section"><h2>Lịch nhận lãi & gốc 12 tháng tới <small>đã đưa vào hạng mục "Tiền lãi" và dự báo số dư</small></h2><div class="kpis">${sched.join('')}</div></div>` : ''}
      ${closedHtml}
      <div class="hint">Lãi tính theo số ngày thực tế: gốc × lãi suất năm × số ngày / 365. Số dư sổ nằm trong tài khoản bạn chọn ở mục "Thuộc tài khoản" (thường là Tài khoản tiết kiệm); lãi dự thu chỉ được ghi vào số dư khi bạn xác nhận đến hạn.</div>`;
  };

  // ------------------------------------------------------------------ form thêm / sửa
  const fields = (isNew, d) => {
    const accs = accNames();
    const f = [
      { k: 'name', label: 'Tên sổ', required: true, placeholder: 'Ví dụ: ACB 6 tháng' },
      { k: 'bank', label: 'Ngân hàng', half: true, placeholder: 'ACB, VCB…' },
      { k: 'principal', label: 'Số tiền gốc', type: 'money', required: true, half: true },
      { k: 'open_date', label: isNew ? 'Ngày gửi' : 'Ngày bắt đầu kỳ hiện tại', type: 'date', required: true, half: true },
      { k: 'term_months', label: 'Kỳ hạn', type: 'select', half: true, options: TERMS.concat(TERMS.includes(+d.term_months) || !d.term_months ? [] : [+d.term_months]).map((n) => [String(n), termLabel(n)]) },
      { k: 'rate', label: 'Lãi suất / năm', type: 'pct', required: true, half: true },
      { k: 'payout', label: 'Cách nhận lãi', type: 'select', half: true, options: Object.entries(E.PAYOUTS) },
      { k: 'on_maturity', label: 'Khi đáo hạn', type: 'select', options: Object.entries(E.MATURITY) },
      { k: 'account', label: 'Thuộc tài khoản (nơi đang giữ tiền gốc)', type: 'select', half: true, options: accs },
      { k: 'to_account', label: 'Nhận lãi / tiền rút về', type: 'select', half: true, options: accs },
      { k: 'early_rate', label: 'Lãi nếu rút trước hạn / năm', type: 'pct', half: true, hint: 'Thường 0,1% – 0,5%' },
      { k: 'note', label: 'Ghi chú', half: true },
    ];
    if (isNew) f.push({ k: 'fund', label: 'Tiền gửi lấy từ đâu', type: 'select', options: [['existing', 'Đã có trong tài khoản chọn ở trên (không ghi giao dịch)']].concat(accs.map((a) => ['from:' + a, 'Chuyển từ ' + a + ' (ghi giao dịch)'])) });
    return f;
  };
  const check = (v) => {
    if (!(v.principal > 0)) return 'Số tiền gốc phải lớn hơn 0';
    if (!(v.rate > 0 && v.rate < 0.5)) return 'Lãi suất phải trong khoảng 0% – 50%/năm (ví dụ 5,5)';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.open_date || '')) return 'Ngày gửi không hợp lệ';
    if (v.early_rate !== '' && (v.early_rate < 0 || v.early_rate > 0.5)) return 'Lãi rút trước hạn không hợp lệ';
    return '';
  };
  App.depositForm = (id) => {
    const r = id ? depRow(id) : null; const isNew = !r;
    if (r && r.status === 'closed') return closedView(r);
    const d = r ? E.normDeposit(r) : { term_months: 6, payout: 'end', on_maturity: 'renew_all', account: savingsAcc(), to_account: mainAcc(), early_rate: 0.001, open_date: E.todayStr(), fund: 'existing' };
    const vals = Object.assign({}, d, { term_months: String(d.term_months), rate: d.rate || '', principal: d.principal || '' });
    const info = r ? (nowModel().deposits.list.find((x) => x.id === id) || {}) : null;
    const extra = info ? `<div class="kv" style="margin:6px 0 10px"><div class="k">Đáo hạn</div><div class="v">${dLabel(info.maturity)}</div><div class="k">Lãi dự thu đến hôm nay</div><div class="v pos">${money(info.accrued)}</div><div class="k">Lãi cả kỳ</div><div class="v">${money(info.interestTerm)}</div></div>
      <button type="button" class="btn" data-early style="width:100%;margin-bottom:6px">Tất toán / rút trước hạn…</button>` : '<div class="hint">Nếu chọn "Chuyển từ…", app ghi giao dịch chuyển tiền từ tài khoản đó sang tài khoản giữ sổ vào ngày gửi.</div>';
    App.formSheet({ title: isNew ? 'Thêm sổ tiết kiệm' : 'Sổ ' + d.name, fields: fields(isNew, d), values: vals, extra, saveLabel: isNew ? 'Thêm sổ' : 'Lưu',
      onDelete: isNew ? null : () => { App.remove('Deposits', id); App.closeSheet(); App.toast('Đã xóa sổ. Các giao dịch đã ghi vẫn giữ nguyên.'); },
      onSave: (v, form) => {
        v.term_months = +v.term_months; if (v.early_rate === '' || v.early_rate === undefined) v.early_rate = 0.001;
        const err = check(v); if (err) { const eb = form.querySelector('.err-box'); eb.textContent = err; eb.classList.remove('hidden'); return false; }
        const row = Object.assign({}, r || { id: uid('dep'), status: 'open', paid_until: '', close_date: '' }, {
          name: v.name.trim(), bank: (v.bank || '').trim(), principal: Math.round(v.principal), open_date: v.open_date, term_months: v.term_months, rate: v.rate,
          payout: v.payout, on_maturity: v.on_maturity, account: v.account, to_account: v.to_account, early_rate: v.early_rate, note: v.note || '',
        });
        if (r && (r.open_date !== row.open_date)) row.paid_until = '';
        const ops = [{ op: 'save', table: 'Deposits', rows: [row] }];
        if (isNew && String(v.fund).startsWith('from:')) {
          const from = v.fund.slice(5);
          if (from !== row.account) { try { ops.push({ op: 'save', table: 'Transactions', rows: transferPair('dp-' + row.id + '-open', row.open_date, from, row.account, row.principal, `Gửi tiết kiệm ${row.name}`) }); } catch (e) { const eb = form.querySelector('.err-box'); eb.textContent = e.message; eb.classList.remove('hidden'); return false; } }
        }
        App.commit(ops);
        App.toast(isNew ? `Đã thêm sổ ${row.name}` : 'Đã lưu sổ tiết kiệm');
      } });
    const sh = document.querySelector('.sheet'); const b = sh && sh.querySelector('[data-early]'); if (b) b.addEventListener('click', () => App.depositEarly(id));
  };
  function closedView(r) {
    const d = E.normDeposit(r);
    App.sheet(`<h3>${esc(d.name)}<button class="icon-btn" data-close aria-label="Đóng">${App.icon('x')}</button></h3>
      <div class="kv"><div class="k">Ngân hàng</div><div class="v">${esc(d.bank || '—')}</div><div class="k">Tiền gốc</div><div class="v">${money(d.principal)}</div>
      <div class="k">Kỳ hạn</div><div class="v">${termLabel(d.term_months)}, ${pctTxt(d.rate)}/năm</div><div class="k">Tất toán</div><div class="v">${d.close_date ? dLabel(d.close_date) : ''}</div></div>
      <div class="btns"><button class="btn danger" data-del>Xóa sổ khỏi danh sách</button></div>`, (sh) => {
      sh.querySelector('[data-close]').onclick = () => App.closeSheet();
      sh.querySelector('[data-del]').onclick = async () => { if (await App.confirm('Xóa sổ đã tất toán khỏi danh sách? Giao dịch đã ghi vẫn giữ nguyên.')) { App.remove('Deposits', d.id); App.closeSheet(); } };
    });
  }
  // tất toán trước hạn
  App.depositEarly = (id) => {
    const r = depRow(id); if (!r) return; const d = E.normDeposit(r); const today = E.todayStr();
    const calc = (date) => {
      const days = Math.max(0, E.daysBetween(d.open_date, date));
      let it = Math.round(d.principal * d.early_rate * days / 365);
      if (d.payout === 'monthly' && d.paid_until && d.paid_until > d.open_date) {
        const paid = E.depositEvents(Object.assign({}, d, { on_maturity: 'close' }), d.paid_until).filter((e) => e.date <= d.paid_until).reduce((s, e) => s + e.interest, 0);
        it = Math.max(0, it - paid);
      }
      return it;
    };
    App.formSheet({ title: 'Tất toán ' + d.name, saveLabel: 'Tất toán sổ',
      values: { date: today, interest: calc(today), to: d.to_account || mainAcc() },
      fields: [
        { k: 'date', label: 'Ngày rút', type: 'date', required: true, half: true },
        { k: 'interest', label: 'Tiền lãi thực nhận', type: 'money', half: true, hint: `Gợi ý theo lãi không kỳ hạn ${pctTxt(d.early_rate)}/năm. Sửa theo số ngân hàng trả.` },
        { k: 'to', label: 'Tiền gốc + lãi chuyển về', type: 'select', options: accNames() },
      ],
      extra: `<div class="hint">App ghi: tiền lãi vào ${esc(d.account)}, rồi chuyển ${money(d.principal)} + lãi về tài khoản đã chọn. Sổ chuyển sang "Đã tất toán".</div>`,
      onSave: (v) => {
        const ii = interestItem(); if (!ii) { App.toast('Chưa có hạng mục "Tiền lãi"', true); return false; }
        const base = 'dp-' + d.id + '-' + v.date; const txs = [];
        const it = Math.max(0, Math.round(v.interest || 0));
        if (it) txs.push(tx(base + '-i', v.date, d.account, 'Cash In', ii, it, `Lãi rút trước hạn ${d.name}`));
        if (v.to !== d.account) txs.push(...transferPair(base + '-o', v.date, d.account, v.to, d.principal + it, `Tất toán ${d.name}`));
        const ops = [{ op: 'save', table: 'Deposits', rows: [Object.assign({}, r, { status: 'closed', close_date: v.date, paid_until: v.date })] }];
        if (txs.length) ops.unshift({ op: 'save', table: 'Transactions', rows: txs });
        App.commit(ops); App.toast(`Đã tất toán ${d.name}`);
      } });
  };

  Object.assign(App.actions, {
    depAdd: () => App.depositForm(null),
    depEdit: (el) => App.depositForm(el.dataset.id),
    depConfirm: async () => {
      const P = nowModel().deposits.pending; if (!P.length) return;
      const tot = P.reduce((s, e) => s + e.interest, 0);
      if (!(await App.confirm(`Ghi nhận ${P.length} khoản đến hạn: tổng tiền lãi ${money(tot)}${P.some((e) => e.out) ? ', kèm chuyển tiền tất toán' : ''}?`, 'Ghi nhận'))) return;
      const r = App.depositProcess(P); if (r) App.toast(`Đã ghi ${r.txs} giao dịch, cập nhật ${r.deps} sổ`);
    },
    goDeposits: () => { App.ui.assetTab = 'saving'; App.saveUI(); App.go('assets'); },
  });
})();
