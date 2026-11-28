/* view-budget.js – sheet "Ngân sách" (A. Ngân sách, B. Dự báo LE, phân bổ theo tài khoản) */
(function () {
  const App = window.App; const E = window.Engine;
  const { esc, money, compact, unitFmt, sgnCls, mLabel, mShort } = App;

  const curMonth = (m) => (m.months.includes(App.ui.budgetMonth) ? App.ui.budgetMonth : m.months.includes(m.reportMonth) ? m.reportMonth : m.months[0]);

  App.views.budget = (m) => {
    const B = m.budget; const view = App.ui.budgetView || 'month';
    const seg = `<div class="seg" style="margin-bottom:12px">${[['month', 'Theo tháng'], ['grid', 'Bảng cả năm'], ['acct', 'Theo tài khoản']].map(([k, l]) => `<button class="${view === k ? 'on' : ''}" data-act="budView" data-v="${k}">${l}</button>`).join('')}</div>`;
    let body = '';
    if (view === 'grid') body = gridView(m);
    else if (view === 'acct') body = acctView(m);
    else body = monthView(m);
    const y = App.viewYear();
    const nowY = +App.nowMonth().slice(0, 4);
    const hasBud = App.rows('Budget').some((b) => String(b.month).slice(0, 4) === String(y) && +b.amount);
    const btn = y > nowY ? `<button class="btn sm ${hasBud ? '' : 'pri'}" data-act="planYear">${hasBud ? 'Lập lại' : 'Lập'} ngân sách năm ${y}</button>`
      : y === nowY ? `<button class="btn sm" data-act="adjustYear">Điều chỉnh ${mShort(App.nowMonth())}–T12</button>` : '';
    const itemBtn = y >= nowY ? `<button class="btn sm" data-act="budItems">Nhập theo hạng mục</button>` : '';
    body = `<div class="plan-bar"><div class="grow">${App.fcNote(m)}</div><div class="row" style="gap:8px;flex-wrap:wrap">${itemBtn}${btn}</div></div>` + body;
    App.scrollRibbon();
    return App.topbar('Ngân sách & dự báo', `Năm tài chính ${App.viewYear()}: ${mLabel(m.months[0])} – ${mLabel(m.months[m.months.length - 1])}`, { unit: view !== 'month', year: true }) + `<div class="page">${seg}${body}</div>`;
  };

  function monthView(m) {
    const B = m.budget; const mk = curMonth(m); const i = m.months.indexOf(mk); const st = m.status[i];
    const g = (kind, grp) => B.group(kind, grp, i);
    const totals = (list) => ({ b: list.reduce((s, x) => s + g('bud', x), 0), a: list.reduce((s, x) => s + g('act', x), 0), w: list.reduce((s, x) => s + g('le', x), 0), t: list.reduce((s, x) => s + g('tot', x), 0) });
    const inc = totals(B.incomeGroups), exp = totals(B.expenseGroups);
    const meter = (b, a, w) => {
      const base = Math.max(Math.abs(b), Math.abs(a + w), 1);
      const pa = Math.min(100, Math.abs(a) / base * 100); const pw = Math.min(100 - pa, Math.abs(w) / base * 100);
      const over = Math.abs(a) > Math.abs(b) + 0.5 && b !== 0;
      return `<div class="meter"><i class="${over && b < 0 ? 'over' : ''}" style="width:${pa}%"></i><u style="left:${pa}%;width:${pw}%"></u></div>`;
    };
    const itemRow = (it) => {
      const b = B.bud[it][i], a = B.act[it][i], w = B.le[it][i], t = B.tot[it][i];
      const rule = B.rules[it]; const ovr = B.override(it, mk); const ler = B.leRules[it];
      const tags = [rule ? '<span class="tag auto">NS tự động</span>' : '', ovr !== null && i >= m.months.indexOf(m.reportMonth) ? '<span class="tag">Dự báo nhập tay</span>' : ler ? '<span class="tag auto">Dự báo tự động</span>' : ''].join(' ');
      if (!b && !a && !w) return '';
      return `<div class="bud-item" data-act="budEdit" data-it="${esc(it)}" data-mk="${mk}"><div class="top"><b>${esc(it)}</b><span class="num">${money(t)}</span></div>
        ${meter(b, a, w)}<div class="meta"><span>NS ${compact(b)}</span><span>Thực tế ${compact(a)}</span>${st !== 'Thực tế' ? `<span>Còn dự kiến ${compact(w)}</span>` : ''}<span class="${sgnCls(t - b)}">Chênh ${compact(t - b)}</span></div>${tags.trim() ? `<div class="meta" style="justify-content:flex-start">${tags}</div>` : ''}</div>`;
    };
    const showAll = App.ui.budShowAll;
    const groupBlock = (grp) => {
      const items = B.itemsByGroup[grp];
      const rows = items.map((it) => (showAll ? itemRowAll(it) : itemRow(it))).join('');
      const b = g('bud', grp), t = g('tot', grp);
      return `<div class="list" style="margin-top:10px"><div class="bud-item grp"><div class="top"><b>${esc(grp)}</b><span class="num">${money(t)}</span></div><div class="meta"><span>Ngân sách ${money(b)}</span><span class="${sgnCls(t - b)}">Chênh ${money(t - b)}</span></div></div>${rows || '<div class="bud-item" style="cursor:default"><span class="muted" style="font-size:13px">Chưa có số liệu tháng này</span></div>'}</div>`;
    };
    const itemRowAll = (it) => itemRow(it) || `<div class="bud-item" data-act="budEdit" data-it="${esc(it)}" data-mk="${mk}"><div class="top"><b class="muted">${esc(it)}</b><span class="muted">0</span></div></div>`;
    const kpi = (l, o) => `<div class="kpi"><div class="k">${l}</div><div class="v ${sgnCls(o.t)}">${compact(o.t)}</div><div class="s">NS ${compact(o.b)}, thực tế ${compact(o.a)}</div></div>`;
    const net = { b: inc.b + exp.b, a: inc.a + exp.a, w: inc.w + exp.w, t: inc.t + exp.t };
    return App.ribbon(m.months, m.status, mk, 'budMonth') + `
      <div class="kpis" style="margin-top:6px">${kpi('Tổng thu', inc)}${kpi('Tổng chi', exp)}<div class="kpi wide"><div class="k">Thu – chi ${st === 'Thực tế' ? '(thực tế)' : st === 'Tháng này' ? '(thực tế + dự báo)' : '(dự báo)'}</div><div class="v ${sgnCls(net.t)}">${money(net.t)}</div><div class="s">Ngân sách ${money(net.b)}, chênh <span class="${sgnCls(net.t - net.b)}">${money(net.t - net.b)}</span></div></div></div>
      <div class="row between" style="margin-top:14px"><b style="font-size:15px">Chi tiết ${mLabel(mk)}</b><label class="switch" style="padding:0;gap:8px;font-size:13px;color:var(--ink-2)">Hiện cả mục 0<input type="checkbox" data-chg="budAll" ${showAll ? 'checked' : ''}></label></div>
      <div class="hint">Thanh xanh: đã chi/thu thực tế. Phần gạch: còn dự kiến trong tháng. Chạm hạng mục để sửa ngân sách hoặc dự báo.</div>
      <div class="cols"><div class="section" style="margin-top:10px"><h2>Thu</h2>${B.incomeGroups.map(groupBlock).join('')}</div>
      <div class="section" style="margin-top:10px"><h2>Chi</h2>${B.expenseGroups.map(groupBlock).join('')}</div></div>`;
  }

  function gridView(m) {
    const B = m.budget; const mode = App.ui.budGridMode || 'bud';
    const arr = mode === 'bud' ? B.bud : mode === 'le' ? B.tot : B.act;
    const ri = m.months.indexOf(m.reportMonth);
    const head = '<tr><th>Hạng mục</th>' + m.months.map((mk, i) => `<th class="${i === ri ? 'cur' : ''}">${mLabel(mk)}</th>`).join('') + '<th>Tổng kỳ</th></tr>';
    const line = (label, vals, cls, it) => `<tr class="${cls}"><td ${it && !B.rules[it] ? `class="edit" data-act="budYear" data-it="${esc(it)}"` : ''}>${esc(label)}</td>${vals.map((v, i) => `<td class="${i === ri ? 'cur ' : ''}${it && mode !== 'act' && m.months[i] >= App.nowMonth() ? 'edit' : ''}" ${it && mode !== 'act' && m.months[i] >= App.nowMonth() ? `data-act="budEdit" data-it="${esc(it)}" data-mk="${m.months[i]}"` : ''}>${unitFmt(v)}</td>`).join('')}<td>${unitFmt(vals.reduce((a, b) => a + b, 0))}</td></tr>`;
    const gvals = (grp) => m.months.map((_, i) => B.itemsByGroup[grp].reduce((s, it) => s + arr[it][i], 0));
    const tvals = (groups) => m.months.map((_, i) => groups.reduce((s, grp) => s + B.itemsByGroup[grp].reduce((x, it) => x + arr[it][i], 0), 0));
    let rows = '';
    const block = (groups, label) => {
      rows += line(label, tvals(groups), 'total');
      groups.forEach((grp) => { rows += line(grp, gvals(grp), 'group'); B.itemsByGroup[grp].forEach((it) => { rows += line(it, arr[it], 'item', it); }); });
    };
    block(B.incomeGroups, 'Tổng thu'); block(B.expenseGroups, 'Tổng chi');
    const inc = tvals(B.incomeGroups), exp = tvals(B.expenseGroups);
    rows += line('Thu – chi (dòng tiền ròng)', inc.map((v, i) => v + exp[i]), 'total');
    return `<div class="chips" style="margin-bottom:10px">${[['bud', 'A. Ngân sách'], ['le', 'B. Dự báo (thực tế + LE)'], ['act', 'Thực tế']].map(([k, l]) => `<button class="chip ${mode === k ? 'on' : ''}" data-act="budGrid" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="tbl-wrap"><table class="t"><thead>${head}</thead><tbody>${rows}</tbody></table></div>
      <div class="hint">Đơn vị: ${App.unitName()}. Chạm vào ô để sửa một tháng, chạm tên hạng mục để nhập cả năm. Cột tô màu là tháng báo cáo.</div>`;
  }

  function acctView(m) {
    const B = m.budget; const ri = m.months.indexOf(m.reportMonth);
    const head = '<tr><th>Tài khoản</th>' + m.months.map((mk, i) => `<th class="${i === ri ? 'cur' : ''}">${mLabel(mk)}</th>`).join('') + '<th>Tổng kỳ</th></tr>';
    const auto = { main: 'Phần còn lại', savings: 'Tự động', gold: 'Tự động', paylater: 'Tự động', card: 'Tự động' };
    const firstRole = {}; m.accounts.forEach((a) => { if (!firstRole[a.role]) firstRole[a.role] = a.name; });
    const line = (label, vals, cls, editKey, total) => `<tr class="${cls || ''}"><td>${esc(label)}</td>${vals.map((v, i) => `<td class="${i === ri ? 'cur ' : ''}${editKey ? 'edit' : ''}" ${editKey ? `data-act="budSpecial" data-key="${esc(editKey)}" data-mk="${m.months[i]}"` : ''}>${unitFmt(v)}</td>`).join('')}<td>${total === false ? '' : unitFmt(vals.reduce((a, b) => a + b, 0))}</td></tr>`;
    let rows = `<tr class="sec"><td colspan="${m.months.length + 2}">Thay đổi số dư trong tháng theo ngân sách</td></tr>`;
    rows += line('Tổng thay đổi (thu – chi, cộng lại tiết kiệm & trả nợ)', B.totals.transfers, 'total');
    m.accounts.forEach((a) => {
      const isAuto = a === m.accounts.find((x) => x.name === B.mainAcc) || (firstRole[a.role] === a.name && auto[a.role]);
      rows += line(a.name + (isAuto ? '' : ' ✎'), B.alloc[a.name], '', isAuto ? '' : E.SPECIAL.acct + a.name);
    });
    rows += line('Mua mới bằng thẻ tín dụng (số dương)', m.months.map((mk) => B.manual(E.SPECIAL.cardNew, mk)), '', E.SPECIAL.cardNew);
    rows += line('Rút tiết kiệm về tài khoản chính (số dương)', m.months.map((mk) => B.manual(E.SPECIAL.withdraw, mk)), '', E.SPECIAL.withdraw);
    rows += `<tr class="sec"><td colspan="${m.months.length + 2}">Số dư cuối tháng theo ngân sách</td></tr>`;
    m.accounts.forEach((a) => { rows += line(a.name, B.budBal[a.name], '', '', false); });
    rows += line('Tiền trong tài khoản', B.totals.cash, 'total', '', false);
    rows += line('Đầu tư – vàng, cổ phiếu (giá vốn)', B.totals.invest, '', '', false);
    rows += line('Hạn mức thẻ còn lại', B.totals.credit, '', '', false);
    rows += line('Dư nợ thẻ & ví trả sau', B.totals.debt, '', '', false);
    rows += line('Tiền thật sự còn lại (đã trừ dư nợ)', B.totals.trueCash, 'total', '', false);
    rows += `<tr class="sec"><td colspan="${m.months.length + 2}">Số dư cuối tháng dự báo (thực tế + LE)</td></tr>`;
    m.accounts.forEach((a) => { rows += line(a.name, B.leBal[a.name], '', '', false); });
    return `<div class="tbl-wrap"><table class="t"><thead>${head}</thead><tbody>${rows}</tbody></table></div>
      <div class="hint">Tài khoản chi tiêu chính nhận phần còn lại. Tài khoản tiết kiệm, vàng, ví trả sau, thẻ tín dụng được phân bổ tự động theo các hạng mục gửi tiết kiệm, đầu tư, trả nợ. Dòng có dấu ✎ nhập tay.</div>`;
  }

  // ------------------------------------------------------------ sửa ngân sách 1 hạng mục
  function editItem(it, mk) {
    const m = App.state.model; const B = m.budget; const i = m.months.indexOf(mk);
    const cat = App.rows('Categories').find((c) => c.item === it);
    const rule = B.rules[it] || '';
    const ri = m.months.indexOf(m.reportMonth);
    const canLE = i >= ri;
    const ovr = B.override(it, mk);
    const txs = m.transactions.filter((t) => t.item === it && t.pmk === mk).sort((a, b) => (a.date < b.date ? 1 : -1));
    const manualVal = B.manual(it, mk);
    App.sheet(`<h3>${esc(it)}<button class="icon-btn" data-close>${App.icon('x')}</button></h3>
      <div class="hint" style="margin-top:0">${esc(cat ? cat.group : '')}, ${mLabel(mk)} (${m.status[i]})</div>
      <form id="beForm">
        <label class="field"><span>Cách lập ngân sách</span><select class="input" name="rule">${Object.entries(E.BUDGET_RULES).map(([k, l]) => `<option value="${k}" ${k === rule ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <div id="manBox" class="${rule ? 'hidden' : ''}">
          <label class="field"><span>Ngân sách ${mLabel(mk)} (đồng, chi ghi số âm)</span><input class="input" name="amount" inputmode="decimal" value="${manualVal ? money(manualVal) : ''}" placeholder="Ví dụ: -200000*30"></label>
          <label class="switch"><span>Áp dụng cho các tháng sau đến hết kỳ</span><input type="checkbox" name="fwd"></label>
          <button type="button" class="linkbtn" style="margin-top:8px" data-year-it>Nhập ngân sách cả năm cho hạng mục này</button>
        </div>
        ${rule ? `<div class="info-box">Ngân sách tháng này tính tự động: <b>${money(B.bud[it][i])}</b></div>` : ''}
        ${canLE ? `<label class="field"><span>Dự báo phần còn lại tháng này (LE, để trống = tự động)</span><input class="input" name="le" inputmode="decimal" value="${ovr === null ? '' : money(ovr)}" placeholder="Tự động: ${money(B.le[it][i])}"></label>
          <div class="hint">Tự động = ${B.leRules[it] ? 'theo quy tắc hạng mục' : 'ngân sách trừ phần thực tế đã phát sinh'}. Tổng dự báo = thực tế + LE.</div>` : ''}
        <div class="card" style="margin-top:12px"><div class="kv"><div class="k">Ngân sách</div><div class="v">${money(B.bud[it][i])}</div><div class="k">Thực tế</div><div class="v">${money(B.act[it][i])}</div><div class="k">Còn dự kiến (LE)</div><div class="v">${money(B.le[it][i])}</div><div class="k"><b>Tổng dự báo</b></div><div class="v">${money(B.tot[it][i])}</div></div></div>
        <div class="err-box hidden"></div>
        <div class="btns"><button type="submit" class="btn pri">Lưu</button></div>
      </form>
      ${txs.length ? `<div class="section"><h2>Giao dịch trong kỳ <small>${txs.length}</small></h2><div class="list">${txs.slice(0, 30).map((t) => `<div class="li" data-act="editTx" data-id="${esc(t.id)}"><div class="grow"><div class="t">${esc(t.content || t.item)}</div><div class="d">${App.dLabel(t.date)} – ${esc(t.account)}</div></div><div class="amt ${sgnCls(t.signed)}">${money(t.signed)}</div></div>`).join('')}</div></div>` : ''}`, (sh) => {
      sh.querySelector('[data-close]').onclick = () => App.closeSheet();
      const form = sh.querySelector('#beForm');
      form.rule.addEventListener('change', () => sh.querySelector('#manBox').classList.toggle('hidden', !!form.rule.value));
      sh.querySelector('[data-year-it]').addEventListener('click', () => App.yearItemEditor(it));
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const ops = [];
        const eb = sh.querySelector('.err-box');
        if (cat && (cat.budget_rule || '') !== form.rule.value) ops.push({ op: 'save', table: 'Categories', rows: [Object.assign({}, cat, { budget_rule: form.rule.value })] });
        if (!form.rule.value) {
          const v = form.amount.value.trim() === '' ? 0 : App.parseMoney(form.amount.value);
          if (isNaN(v)) { eb.textContent = 'Số ngân sách không hợp lệ'; eb.classList.remove('hidden'); return; }
          const months = form.fwd.checked ? m.months.slice(i) : [mk];
          const saves = [], dels = [];
          months.forEach((mm) => { const id = it + '|' + mm; if (v) saves.push({ id, item: it, month: mm, amount: v }); else if (App.rows('Budget').some((r) => r.id === id)) dels.push(id); });
          if (saves.length) ops.push({ op: 'save', table: 'Budget', rows: saves });
          if (dels.length) ops.push({ op: 'remove', table: 'Budget', ids: dels });
        }
        if (canLE) {
          const id = it + '|' + mk; const s = form.le.value.trim();
          if (s === '') { if (App.rows('Forecast').some((r) => r.id === id)) ops.push({ op: 'remove', table: 'Forecast', ids: [id] }); }
          else { const v = App.parseMoney(s); if (isNaN(v)) { eb.textContent = 'Số dự báo không hợp lệ'; eb.classList.remove('hidden'); return; } ops.push({ op: 'save', table: 'Forecast', rows: [{ id, item: it, month: mk, amount: v }] }); }
        }
        App.commit(ops); App.closeSheet(); App.toast('Đã lưu ngân sách');
      });
    });
  }

  // ------------------------------------------------------------ nhập ngân sách cả năm cho từng hạng mục
  const manualItems = () => App.state.model.categories.filter((c) => (c.direction === 'Cash In' || c.direction === 'Cash Out') && !c.budget_rule);
  App.yearItemPicker = () => {
    const m = App.state.model; const B = m.budget; const y = App.viewYear();
    const cats = manualItems();
    const groups = []; cats.forEach((c) => { let g = groups.find((x) => x.name === c.group && x.dir === c.direction); if (!g) groups.push(g = { name: c.group, dir: c.direction, items: [] }); g.items.push(c.item); });
    const sum = (it) => (B.bud[it] || []).reduce((a, b) => a + b, 0);
    const blk = (dir, label) => `<div class="section" data-sec><h2>${label}</h2>${groups.filter((g) => g.dir === dir).map((g) => `<div class="list" data-grp style="margin-top:8px"><div class="bud-item grp" style="cursor:default"><b>${esc(g.name)}</b></div>${g.items.map((it) => `<div class="li" data-pick="${esc(it)}" data-q="${esc((it + ' ' + g.name).toLowerCase())}"><div class="grow"><div class="t">${esc(it)}</div></div><div class="amt ${sgnCls(sum(it))}">${sum(it) ? money(sum(it)) : '<span class="muted">Chưa có</span>'}</div></div>`).join('')}</div>`).join('')}</div>`;
    App.sheet(`<h3>Ngân sách năm ${y} theo hạng mục<button class="icon-btn" data-close aria-label="Đóng">${App.icon('x')}</button></h3>
      <input class="input" type="search" placeholder="Tìm hạng mục" data-q-in autocomplete="off">
      <div class="hint">Chọn hạng mục để nhập số 12 tháng. Số bên phải là tổng ngân sách cả năm. Các hạng mục tính tự động (lương, tiết kiệm, đầu tư theo %) không có ở đây.</div>
      ${blk('Cash In', 'Thu')}${blk('Cash Out', 'Chi')}`, (sh) => {
      sh.querySelector('[data-close]').onclick = () => App.closeSheet();
      sh.querySelectorAll('[data-pick]').forEach((el) => el.addEventListener('click', () => App.yearItemEditor(el.dataset.pick)));
      sh.querySelector('[data-q-in]').addEventListener('input', (e) => {
        const q = e.target.value.trim().toLowerCase();
        sh.querySelectorAll('[data-pick]').forEach((el) => { el.style.display = !q || el.dataset.q.includes(q) ? '' : 'none'; });
        const any = (box) => Array.from(box.querySelectorAll('[data-pick]')).some((el) => el.style.display !== 'none');
        sh.querySelectorAll('[data-grp]').forEach((g) => { g.style.display = any(g) ? '' : 'none'; });
        sh.querySelectorAll('[data-sec]').forEach((x) => { x.style.display = any(x) ? '' : 'none'; });
      });
    });
  };
  App.yearItemEditor = (it) => {
    const m = App.state.model; const B = m.budget; const y = App.viewYear(); const now = App.nowMonth();
    const cat = App.rows('Categories').find((c) => c.item === it) || {};
    const out = cat.direction === 'Cash Out';
    const bud = {}; App.rows('Budget').forEach((b) => { if (b.item === it) bud[b.month] = +b.amount || 0; });
    const rows = m.months.map((mk, i) => {
      const past = mk < now;
      const v = bud[mk] || 0;
      return `<div class="yr-row ${past ? 'past' : ''}"><span class="mo">${mLabel(mk)}</span>
        ${past ? `<span class="ro">${v ? money(Math.abs(v)) : '–'}<small>Thực tế ${money(Math.abs(B.act[it] ? B.act[it][i] : 0))}</small></span><span></span>`
        : `<input class="input" name="m_${mk}" data-mk="${mk}" inputmode="decimal" autocomplete="off" value="${v ? money(Math.abs(v)) : ''}" placeholder="0">
           <button type="button" class="btn sm" data-copy="${mk}" title="Chép số tháng này cho các tháng sau">Sao chép ↓</button>`}</div>`;
    }).join('');
    const editable = m.months.filter((mk) => mk >= now);
    App.sheet(`<h3>${esc(it)}<button class="icon-btn" data-close aria-label="Đóng">${App.icon('x')}</button></h3>
      <div class="hint" style="margin-top:0">${esc(cat.group || '')}, ngân sách năm ${y}. Nhập số dương, app tự ghi ${out ? 'là khoản chi' : 'là khoản thu'}. Bấm <b>Sao chép ↓</b> để chép số của tháng đó cho các tháng sau, hoặc nhập tay từng tháng.</div>
      <form class="yr-form">${rows}
        <div class="yr-total"><span>Cả năm</span><b data-total></b></div>
        ${editable.length < 12 && editable.length ? `<div class="hint">Tháng đã qua giữ nguyên ngân sách, báo cáo dùng số thực tế.</div>` : ''}
        <div class="err-box hidden"></div>
        <div class="btns">${editable.length ? '<button type="button" class="btn" data-clear>Xóa các tháng</button><button type="submit" class="btn pri">Lưu ngân sách</button>' : ''}</div>
      </form>`, (sh) => {
      sh.querySelector('[data-close]').onclick = () => App.closeSheet();
      const form = sh.querySelector('form'); const ins = Array.from(form.querySelectorAll('input[data-mk]'));
      const val = (el) => { const s = el.value.trim(); if (!s) return 0; const n = App.parseMoney(s); return isNaN(n) ? NaN : Math.abs(n); };
      const total = () => {
        let t = 0; m.months.forEach((mk) => { if (mk < now) t += Math.abs(bud[mk] || 0); });
        ins.forEach((el) => { const n = val(el); if (!isNaN(n)) t += n; });
        sh.querySelector('[data-total]').textContent = money(out ? -t : t);
      };
      ins.forEach((el) => { el.addEventListener('input', total); el.addEventListener('blur', () => { const n = val(el); if (!isNaN(n) && el.value.trim()) el.value = money(n); total(); }); });
      sh.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => {
        const src = ins.find((el) => el.dataset.mk === b.dataset.copy); const n = val(src);
        if (isNaN(n)) { src.focus(); return; }
        ins.forEach((el) => { if (el.dataset.mk > b.dataset.copy) el.value = n ? money(n) : ''; });
        if (src.value.trim()) src.value = money(n);
        total(); App.toast(`Đã chép ${money(n)} cho các tháng sau ${mLabel(b.dataset.copy)}`);
      }));
      const clr = sh.querySelector('[data-clear]'); if (clr) clr.addEventListener('click', () => { ins.forEach((el) => { el.value = ''; }); total(); });
      total();
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const eb = form.querySelector('.err-box');
        const bad = ins.find((el) => isNaN(val(el)));
        if (bad) { eb.textContent = `Số của ${mLabel(bad.dataset.mk)} không hợp lệ`; eb.classList.remove('hidden'); bad.focus(); return; }
        const saves = [], dels = [];
        ins.forEach((el) => {
          const mk = el.dataset.mk; const n = val(el); const id = it + '|' + mk; const amt = out ? -n : n;
          if (n) { if (amt !== (bud[mk] || 0)) saves.push({ id, item: it, month: mk, amount: amt }); }
          else if (App.rows('Budget').some((r) => r.id === id)) dels.push(id);
        });
        const ops = [];
        if (saves.length) ops.push({ op: 'save', table: 'Budget', rows: saves });
        if (dels.length) ops.push({ op: 'remove', table: 'Budget', ids: dels });
        if (ops.length) App.commit(ops);
        App.closeSheet(); App.toast(ops.length ? `Đã lưu ngân sách ${it} năm ${y}` : 'Không có thay đổi');
      });
    });
  };

  // ------------------------------------------------------------ lập ngân sách cho cả năm tài chính
  // Nguồn số: prevLE = ước thực hiện năm trước (thực tế + dự báo), prevBudget, prevActual, curBudget, avg3
  App.planYearRows = (y, src, pct, mode, fromMk) => {
    const m = App.state.model;
    const items = m.categories.filter((c) => (c.direction === 'Cash In' || c.direction === 'Cash Out') && !c.budget_rule).map((c) => c.item);
    const months = []; for (let k = 1; k <= 12; k++) { const mk = y + '-' + String(k).padStart(2, '0'); if (!fromMk || mk >= fromMk) months.push(mk); }
    const idx = (mk) => Number(mk.slice(5, 7)) - 1;
    const bud = {}; App.rows('Budget').forEach((b) => { bud[b.id] = +b.amount || 0; });
    const val = {};
    if (src === 'prevBudget') items.forEach((it) => { val[it] = months.map((mk) => bud[it + '|' + (y - 1) + mk.slice(4)] || 0); });
    else if (src === 'curBudget') items.forEach((it) => { val[it] = months.map((mk) => bud[it + '|' + mk] || 0); });
    else if (src === 'prevActual' || src === 'prevLE') {
      const pb = App.modelForYear(y - 1).budget; const T = src === 'prevLE' ? pb.tot : pb.act;
      // tháng năm trước chưa bắt đầu ghi chép: lấy bình quân các tháng đã có số
      const first = m.transactions.reduce((x, t) => (!x || t.pmk < x ? t.pmk : x), '');
      const has = (i) => first && (y - 1) + '-' + String(i + 1).padStart(2, '0') >= first;
      items.forEach((it) => {
        const row = T[it] || []; const ok = row.map((_, i) => i).filter(has);
        const avg = ok.length ? ok.reduce((a, i) => a + (row[i] || 0), 0) / ok.length : 0;
        val[it] = months.map((mk) => (has(idx(mk)) ? row[idx(mk)] || 0 : avg));
      });
    } else {
      const N = Math.max(1, Math.min(12, +(m.settings.forecast || {}).months || 3));
      const rm = App.nowMonth(); const avgM = []; for (let k = 1; k <= N; k++) avgM.push(E.mkAdd(rm, -k));
      const sums = {}; m.transactions.forEach((t) => { if (avgM.includes(t.pmk) && t.item) sums[t.item] = (sums[t.item] || 0) + t.signed; });
      items.forEach((it) => { const v = (sums[it] || 0) / N; val[it] = months.map(() => v); });
    }
    const rows = [];
    items.forEach((it) => months.forEach((mk, i) => {
      const id = it + '|' + mk; const v = Math.round((val[it][i] || 0) * (1 + (pct || 0)) / 1000) * 1000;
      if (mode === 'empty' && bud[id]) return;
      if (!v) return; // không có số nguồn: giữ nguyên ngân sách đang có
      rows.push({ id, item: it, month: mk, amount: v });
    }));
    return rows;
  };
  const pctField = { k: 'pct', label: 'Tăng / giảm so với số gốc', type: 'pct', hint: 'Ví dụ 5 = tăng 5% (lạm phát); -10 = cắt giảm 10%' };
  const autoHint = 'Lương, thưởng, lãi, tiết kiệm và đầu tư theo % vẫn tự tính từ Kế hoạch và Thiết lập.';
  // Lập ngân sách: cho năm kế tiếp
  App.actions.planYear = () => {
    const y = App.viewYear(); const nowY = +App.nowMonth().slice(0, 4);
    if (y <= nowY) return App.actions.adjustYear();
    App.formSheet({ title: 'Lập ngân sách năm ' + y, saveLabel: 'Lập ngân sách',
      values: { src: 'prevLE', pct: 0, mode: 'empty', income: true },
      fields: [
        { k: 'src', label: 'Lấy số từ', type: 'select', options: [['prevLE', `Ước thực hiện năm ${y - 1}`], ['prevBudget', 'Ngân sách cùng tháng năm ' + (y - 1)], ['avg3', 'Trung bình thực tế các tháng gần nhất']] },
        pctField,
        { k: 'mode', label: 'Tháng đã có ngân sách', type: 'select', options: [['empty', 'Giữ nguyên, chỉ điền tháng còn trống'], ['all', 'Ghi đè toàn bộ năm ' + y]] },
        { k: 'income', label: 'Chép lộ trình lương sang năm ' + y + ' nếu chưa có', type: 'check' },
      ],
      extra: `<div class="hint">Lập cho cả 12 tháng năm ${y}. Ước thực hiện năm ${y - 1} = thực tế các tháng đã qua + dự báo các tháng còn lại. ${autoHint}</div>`,
      onSave: (d) => {
        const rows = App.planYearRows(y, d.src, d.pct || 0, d.mode).filter((r) => r.amount || d.mode === 'all');
        if (d.income && !App.rows('IncomePlan').some((r) => +r.year === y)) {
          const prev = App.rows('IncomePlan').filter((r) => +r.year < y).sort((a, b) => b.year - a.year)[0];
          if (prev) App.save('IncomePlan', Object.assign({}, prev, { id: String(y), year: y }), { render: false });
        }
        if (!rows.length) { App.toast('Không có số liệu nguồn để lập ngân sách', true); return false; }
        App.save('Budget', rows);
        App.toast(`Đã lập ngân sách năm ${y}: ${new Set(rows.map((r) => r.item)).size} hạng mục`);
      } });
  };
  // Điều chỉnh: năm hiện tại, chỉ các tháng chưa qua; tháng đã qua giữ số thực tế
  App.actions.adjustYear = () => {
    const now = App.nowMonth(); const y = +now.slice(0, 4);
    if (App.viewYear() !== y) App.setYear(y);
    const past = now.slice(5, 7) === '01' ? '' : `T1–${mShort(E.mkAdd(now, -1))}`;
    App.formSheet({ title: `Điều chỉnh ngân sách ${mShort(now)}–T12/${y}`, saveLabel: 'Điều chỉnh',
      values: { src: 'avg3', pct: 0 },
      fields: [
        { k: 'src', label: 'Lấy số từ', type: 'select', options: [['avg3', 'Trung bình thực tế các tháng gần nhất'], ['curBudget', 'Ngân sách đang có của từng tháng'], ['prevActual', 'Thực tế cùng tháng năm ' + (y - 1)]] },
        pctField,
      ],
      extra: `<div class="hint">Chỉ thay ngân sách từ ${mShort(now)} đến T12 (tháng này và các tháng chưa tới).${past ? ` Các tháng đã qua (${past}) giữ nguyên, báo cáo dùng số thực tế.` : ''} ${autoHint}</div>`,
      onSave: (d) => {
        const rows = App.planYearRows(y, d.src, d.pct || 0, 'all', now);
        if (!rows.length) { App.toast('Không có số liệu nguồn để điều chỉnh', true); return false; }
        App.save('Budget', rows);
        App.toast(`Đã điều chỉnh ${mShort(now)}–T12/${y}: ${new Set(rows.map((r) => r.item)).size} hạng mục`);
      } });
  };

  Object.assign(App.actions, {
    budItems: () => App.yearItemPicker(),
    budYear: (el) => App.yearItemEditor(el.dataset.it),
    budView: (el) => { App.ui.budgetView = el.dataset.v; App.saveUI(); App.render(); },
    budMonth: (el) => { App.ui.budgetMonth = el.dataset.mk; App.saveUI(); App.render(); },
    budGrid: (el) => { App.ui.budGridMode = el.dataset.v; App.saveUI(); App.render(); },
    budAll: (el) => { App.ui.budShowAll = el.checked; App.saveUI(); App.render(); },
    budEdit: (el) => {
      if (el.dataset.mk < App.nowMonth()) { App.toast('Tháng đã qua: dùng số thực tế, không chỉnh ngân sách'); return; }
      editItem(el.dataset.it, el.dataset.mk);
    },
    budSpecial: (el) => {
      const key = el.dataset.key, mk = el.dataset.mk; const m = App.state.model;
      const label = key === E.SPECIAL.cardNew ? 'Mua mới bằng thẻ tín dụng' : key === E.SPECIAL.withdraw ? 'Rút tiết kiệm về tài khoản chính' : 'Thay đổi số dư: ' + key.slice(E.SPECIAL.acct.length);
      App.formSheet({
        title: label, values: { amount: m.budget.manual(key, mk) || '' },
        fields: [{ k: 'amount', label: 'Số tiền ' + mLabel(mk), type: 'money' }, { k: 'fwd', label: 'Áp dụng cho các tháng sau', type: 'check' }],
        onSave: (d) => {
          const months = d.fwd ? m.months.slice(m.months.indexOf(mk)) : [mk];
          const v = d.amount === '' ? 0 : d.amount;
          const saves = months.filter(() => v).map((mm) => ({ id: key + '|' + mm, item: key, month: mm, amount: v }));
          const dels = v ? [] : months.map((mm) => key + '|' + mm).filter((id) => App.rows('Budget').some((r) => r.id === id));
          App.commit([{ op: 'save', table: 'Budget', rows: saves }, { op: 'remove', table: 'Budget', ids: dels }]);
        },
      });
    },
  });
})();
