/* view-tx.js – sheet "Nhật ký giao dịch" */
(function () {
  const App = window.App; const E = window.Engine;
  const { esc, money, compact, sgnCls, mLabel, dLabel, uid } = App;
  const PAGE = 250;

  function filtered(m) {
    const f = App.ui.txFilter || {};
    const q = (f.q || '').trim().toLowerCase();
    return m.transactions.filter((t) => {
      if (f.month && t.mk !== f.month) return false;
      if (f.account && t.account !== f.account) return false;
      if (f.dir && t.direction !== f.dir) return false;
      if (f.group && t.group !== f.group) return false;
      if (q && !(`${t.item} ${t.content} ${t.counterparty} ${t.note} ${t.group} ${t.account} ${t.amount}`.toLowerCase().includes(q))) return false;
      return true;
    }).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.seq - a.seq));
  }

  App.views.tx = (m) => {
    const f = App.ui.txFilter || {};
    const list = filtered(m);
    const months = Array.from(new Set(m.transactions.map((t) => t.mk))).sort().reverse();
    const sP = list.reduce((s, t) => s + t.signed, 0); const sQ = list.reduce((s, t) => s + t.effect, 0);
    const inc = list.filter((t) => t.direction === 'Cash In').reduce((s, t) => s + t.amount, 0);
    const out = list.filter((t) => t.direction === 'Cash Out').reduce((s, t) => s + t.amount, 0);
    const shown = list.slice(0, App._txLimit || PAGE);
    let html = ''; let day = '';
    const dayTotals = {}; list.forEach((t) => { dayTotals[t.date] = (dayTotals[t.date] || 0) + t.signed; });
    shown.forEach((t) => {
      if (t.date !== day) {
        if (day) html += '</div>';
        day = t.date;
        html += `<div class="day-h"><span>${E.weekdayName(t.date)}, ${dLabel(t.date)}</span><span class="${sgnCls(dayTotals[t.date])}">${money(dayTotals[t.date])}</span></div><div class="list">`;
      }
      const isTr = t.cls === 'Transfer';
      const ic = isTr ? 'tr' : t.direction === 'Cash In' ? 'in' : 'out';
      html += `<div class="li" data-act="editTx" data-id="${esc(t.id)}"><div class="ico ${ic}">${esc((t.group || '?').slice(0, 1))}</div>
        <div class="grow"><div class="t">${esc(t.item || '(chưa chọn hạng mục)')}${String(t.id).startsWith('trd:') ? ' <span class="tag auto">tự động</span>' : ''}</div><div class="d">${esc([t.content, t.account].filter(Boolean).join(' – '))}</div></div>
        <div class="amt ${t.direction === 'Cash In' ? 'pos' : ''}">${t.direction === 'Cash In' ? '+' : '−'}${money(t.amount)}<small>${esc(t.counterparty ? 'với ' + t.counterparty : 'Số dư ' + compact(t.balance))}</small></div></div>`;
    });
    if (day) html += '</div>';
    const accs = m.accounts.map((a) => a.name);
    const chip = (k, v, l) => `<button class="chip ${(f[k] || '') === v ? 'on' : ''}" data-act="txFilt" data-k="${k}" data-v="${esc(v)}">${esc(l)}</button>`;
    return App.topbar('Nhật ký giao dịch', `${m.transactions.length} giao dịch`, { right: `<button class="btn sm imp-btn" data-act="txImport" title="Nhập giao dịch từ Excel">${App.icon('upload')}<span>Nhập từ Excel</span></button><button class="icon-btn" data-act="txExport" aria-label="Xuất CSV" title="Xuất CSV">${App.icon('download')}</button>` }) + `<div class="page narrow">
      <div class="searchbar"><input class="input" type="search" placeholder="Tìm nội dung, hạng mục, người, số tiền…" value="${esc(f.q || '')}" data-chg="txSearch" id="txq"></div>
      <div class="chips" style="margin-top:10px">${chip('month', '', 'Mọi tháng')}${months.map((mk) => chip('month', mk, mLabel(mk))).join('')}</div>
      <div class="chips" style="margin-top:8px">${chip('dir', '', 'Thu & chi')}${chip('dir', 'Cash Out', 'Chi')}${chip('dir', 'Cash In', 'Thu')}
        <select class="chip" data-chg="txAcc" aria-label="Lọc theo tài khoản"><option value="">Mọi tài khoản</option>${accs.map((a) => `<option ${f.account === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>
        <select class="chip" data-chg="txGroup" aria-label="Lọc theo nhóm"><option value="">Mọi nhóm</option>${m.groupOrder.map((g) => `<option ${f.group === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></div>
      <div class="totals-strip"><div><div class="k">Thu</div><div class="v pos">${compact(inc)}</div></div><div><div class="k">Chi</div><div class="v neg">${compact(out)}</div></div><div><div class="k">Dòng tiền (±)</div><div class="v ${sgnCls(sP)}">${compact(sP)}</div></div><div><div class="k">Tính vào thu/chi</div><div class="v ${sgnCls(sQ)}">${compact(sQ)}</div></div></div>
      ${list.length ? html : `<div class="empty"><b>Chưa có giao dịch phù hợp</b>Ghi khoản thu chi đầu tiên bằng nút + ở dưới.<br><button class="btn pri" data-act="newTx">Thêm giao dịch</button></div>`}
      ${list.length > shown.length ? `<div class="btns"><button class="btn block" data-act="txMore">Xem thêm ${Math.min(PAGE, list.length - shown.length)} giao dịch</button></div>` : ''}
    </div>`;
  };

  // ------------------------------------------------------------ form giao dịch
  function openTxForm(tx, copy) {
    const m = App.state.model;
    const isEdit = !!tx && !copy;
    const last = App.ui.lastTx || {};
    const t = Object.assign({ date: E.todayStr(), direction: 'Cash Out', account: last.account || (m.accounts.find((a) => a.role === 'main') || m.accounts[0] || {}).name || '', group: '', item: '', counterparty: '', content: '', amount: '', note: '' }, tx || {});
    if (copy) { t.date = E.todayStr(); }
    let dir = t.direction === 'Cash In' ? 'in' : 'out';
    if (!tx && last[dir]) { t.group = last[dir].group; t.item = last[dir].item; }
    const initDir = dir;
    const cats = m.categories;
    const groupsFor = (d) => m.groupOrder.filter((g) => { const gd = m.groupDir[g]; return d === 'tr' ? gd === 'Both' : gd === 'Both' || gd === (d === 'in' ? 'Cash In' : 'Cash Out'); });
    const itemsFor = (g) => cats.filter((c) => c.group === g).map((c) => c.item);
    const accOpts = (sel) => m.accounts.map((a) => `<option ${a.name === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
    const cps = Array.from(new Set(m.transactions.map((x) => x.counterparty).filter(Boolean))).sort();
    const html = `<h3>${isEdit ? 'Sửa giao dịch' : 'Giao dịch mới'}<button class="icon-btn" data-close aria-label="Đóng">${App.icon('x')}</button></h3>
      <div class="seg dir" id="txDir"><button type="button" data-d="out" class="out">Chi</button><button type="button" data-d="in" class="in">Thu</button>${isEdit ? '' : '<button type="button" data-d="tr" class="tr">Chuyển khoản</button>'}</div>
      <form id="txForm" autocomplete="off">
        <label class="field"><span>Số tiền (đồng)</span><input class="input amount" name="amount" inputmode="decimal" value="${t.amount === '' ? '' : money(t.amount)}" placeholder="0"></label>
        <div class="quick"><button type="button" data-q="000">000</button><button type="button" data-q="+50000">+50k</button><button type="button" data-q="+100000">+100k</button><button type="button" data-q="+500000">+500k</button><button type="button" data-q="c">Xóa</button></div>
        <div class="hint">Gõ được phép tính: 120k*21, 1,5tr, 55000+103000</div>
        <div class="grid2"><label class="field"><span>Ngày</span><input class="input" type="date" name="date" value="${esc(t.date)}"></label>
          <label class="field" id="accBox"><span id="accLbl">Tài khoản</span><select class="input" name="account">${accOpts(t.account)}</select></label></div>
        <label class="field hidden" id="toBox"><span>Đến tài khoản</span><select class="input" name="toAccount">${accOpts('')}</select></label>
        <div class="grid2"><label class="field"><span>Nhóm</span><select class="input" name="group"></select></label>
          <label class="field"><span>Hạng mục</span><select class="input" name="item"></select></label></div>
        <label class="field"><span>Nội dung</span><input class="input" name="content" value="${esc(t.content)}" placeholder="Ví dụ: Ăn trưa với đồng nghiệp"></label>
        <label class="field" id="cpBox"><span>Đối tượng (người mượn / chi hộ)</span><input class="input" name="counterparty" list="cpList" value="${esc(t.counterparty)}" placeholder="Để trống nếu không liên quan công nợ"><datalist id="cpList">${cps.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
        <label class="field"><span>Ghi chú</span><input class="input" name="note" value="${esc(t.note)}"></label>
        <div class="derived" id="txDerived"></div>
        <div class="err-box hidden" id="txErr"></div>
        <div class="btns">${isEdit ? '<button type="button" class="btn danger" data-del>Xóa</button><button type="button" class="btn" data-copy>Nhân bản</button>' : '<button type="button" class="btn" data-more>Lưu & thêm tiếp</button>'}<button type="submit" class="btn pri">Lưu</button></div>
      </form>`;
    App.sheet(html, (sh) => {
      const form = sh.querySelector('#txForm');
      const gSel = form.group, iSel = form.item;
      sh.querySelector('[data-close]').onclick = () => App.closeSheet();
      const fillGroups = (keepG, keepI) => {
        const gs = groupsFor(dir);
        gSel.innerHTML = gs.map((g) => `<option ${g === keepG ? 'selected' : ''}>${esc(g)}</option>`).join('');
        if (!gs.includes(keepG)) gSel.selectedIndex = 0;
        fillItems(keepI);
      };
      const fillItems = (keepI) => {
        const its = itemsFor(gSel.value);
        iSel.innerHTML = its.map((i) => `<option ${i === keepI ? 'selected' : ''}>${esc(i)}</option>`).join('');
        derive();
      };
      const derive = () => {
        const c = m.catByItem[iSel.value];
        const d = form.date.value;
        let period = d ? d.slice(0, 7) : '';
        if (d && gSel.value === m.settings.payroll.group) {
          const tmp = E.compute({ Transactions: [{ id: 'x', date: d, direction: 'Cash In', group: gSel.value, item: iSel.value, amount: 1, account: '' }], Settings: App.rows('Settings'), Categories: App.rows('Categories') });
          period = tmp.transactions[0].pmk;
        }
        sh.querySelector('#txDerived').innerHTML = [c ? 'Phân loại: <b>' + esc(E.CLASS_LABELS[c.class] || c.class) + '</b>' : '', d ? E.weekdayName(d) : '', period && d && period !== d.slice(0, 7) ? 'Tính vào kỳ <b>' + mLabel(period) + '</b>' : ''].filter(Boolean).map((x) => '<span>' + x + '</span>').join('');
      };
      const setDir = (d) => {
        dir = d;
        sh.querySelectorAll('#txDir button').forEach((b) => b.classList.toggle('on', b.dataset.d === d));
        sh.querySelector('#toBox').classList.toggle('hidden', d !== 'tr');
        sh.querySelector('#cpBox').classList.toggle('hidden', d === 'tr');
        sh.querySelector('#accLbl').textContent = d === 'tr' ? 'Từ tài khoản' : 'Tài khoản';
        const lt = (App.ui.lastTx || {})[d];
        fillGroups(d === initDir && t.group ? t.group : lt ? lt.group : '', d === initDir && t.item ? t.item : lt ? lt.item : '');
      };
      sh.querySelectorAll('#txDir button').forEach((b) => b.addEventListener('click', () => setDir(b.dataset.d)));
      gSel.addEventListener('change', () => fillItems(''));
      iSel.addEventListener('change', derive);
      form.date.addEventListener('change', derive);
      sh.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => {
        const a = form.amount; const q = b.dataset.q;
        const cur = App.parseMoney(a.value) || 0;
        if (q === 'c') a.value = ''; else if (q === '000') a.value = money(cur * 1000); else a.value = money(cur + Number(q));
      }));
      form.amount.addEventListener('blur', () => { const v = App.parseMoney(form.amount.value); if (!isNaN(v) && form.amount.value.trim()) form.amount.value = money(v); });
      setDir(dir);
      if (!isEdit) setTimeout(() => form.amount.focus(), 250);

      const collect = () => {
        const amount = App.parseMoney(form.amount.value);
        const err = sh.querySelector('#txErr');
        const fail = (msg) => { err.textContent = msg; err.classList.remove('hidden'); return null; };
        if (!form.amount.value.trim() || isNaN(amount) || amount === 0) return fail('Nhập số tiền khác 0');
        if (!form.date.value) return fail('Chọn ngày giao dịch');
        if (!form.account.value) return fail('Chọn tài khoản');
        if (dir === 'tr' && form.toAccount.value === form.account.value) return fail('Tài khoản đi và đến phải khác nhau');
        err.classList.add('hidden');
        const neg = amount < 0;
        const base = { date: form.date.value, group: gSel.value, item: iSel.value, content: form.content.value.trim(), note: form.note.value.trim() };
        if (dir === 'tr') {
          const seq = Date.now();
          return [
            Object.assign({}, base, { id: uid('t'), account: form.account.value, direction: 'Cash Out', counterparty: '', amount: Math.abs(amount), seq, content: base.content || 'Chuyển sang ' + form.toAccount.value }),
            Object.assign({}, base, { id: uid('t'), account: form.toAccount.value, direction: 'Cash In', counterparty: '', amount: Math.abs(amount), seq: seq + 1, content: base.content || 'Nhận từ ' + form.account.value }),
          ];
        }
        let direction = dir === 'in' ? 'Cash In' : 'Cash Out';
        if (neg) direction = direction === 'Cash In' ? 'Cash Out' : 'Cash In';
        return [Object.assign({}, isEdit ? tx : {}, base, { id: isEdit ? tx.id : uid('t'), account: form.account.value, direction, counterparty: form.counterparty.value.trim(), amount: Math.abs(amount), seq: isEdit ? tx.seq : Date.now() })];
      };
      const doSave = (again) => {
        const rows = collect(); if (!rows) return;
        App.ui.lastTx = Object.assign({}, App.ui.lastTx, { account: rows[0].account }, dir === 'tr' ? {} : { [dir]: { group: rows[0].group, item: rows[0].item } }); App.saveUI();
        App.save('Transactions', rows.map(clean));
        App.toast(isEdit ? 'Đã lưu thay đổi' : rows.length > 1 ? 'Đã ghi chuyển khoản' : 'Đã ghi giao dịch');
        if (again) { openTxForm({ date: rows[0].date, account: rows[0].account, direction: rows[0].direction, group: rows[0].group, item: rows[0].item }, true); } else App.closeSheet();
      };
      form.addEventListener('submit', (e) => { e.preventDefault(); doSave(false); });
      const more = sh.querySelector('[data-more]'); if (more) more.addEventListener('click', () => doSave(true));
      const del = sh.querySelector('[data-del]'); if (del) del.addEventListener('click', async () => { if (await App.confirm('Xóa giao dịch này?')) { App.remove('Transactions', tx.id); App.toast('Đã xóa giao dịch'); } });
      const cp = sh.querySelector('[data-copy]'); if (cp) cp.addEventListener('click', () => openTxForm(Object.assign({}, tx), true));
    });
  }
  const clean = (t) => { const o = {}; window.Schema.TABLES.Transactions.forEach((k) => { o[k] = t[k] === undefined ? '' : t[k]; }); return o; };
  App.openTxForm = openTxForm;

  Object.assign(App.actions, {
    newTx: () => openTxForm(null),
    editTx: (el) => {
      const id = String(el.dataset.id);
      if (id.startsWith('trd:')) {
        const tr = App.rows('Trades').find((x) => 'trd:' + x.id + ':a' === id || 'trd:' + x.id + ':b' === id);
        if (tr) { App.toast('Giao dịch này tự ghi từ lệnh mua bán – sửa ở lệnh'); App.openTrade(tr); return; }
      }
      const t = App.rows('Transactions').find((x) => String(x.id) === id); if (t) openTxForm(Object.assign({}, t, { amount: Number(t.amount) }));
    },
    txFilt: (el) => { App.ui.txFilter = Object.assign({}, App.ui.txFilter, { [el.dataset.k]: el.dataset.v }); App._txLimit = PAGE; App.saveUI(); App.render(); },
    txAcc: (el) => { App.ui.txFilter = Object.assign({}, App.ui.txFilter, { account: el.value }); App.saveUI(); App.render(); },
    txGroup: (el) => { App.ui.txFilter = Object.assign({}, App.ui.txFilter, { group: el.value }); App.saveUI(); App.render(); },
    txSearch: (el) => { App.ui.txFilter = Object.assign({}, App.ui.txFilter, { q: el.value }); App.saveUI(); App.render(); },
    txMore: () => { App._txLimit = (App._txLimit || PAGE) + PAGE; App.render(); },
    txExport: () => {
      const list = filtered(App.state.model);
      const head = ['Ngày', 'Năm', 'Tháng', 'Kỳ tính', 'Thứ', 'Tài khoản', 'Chiều tiền', 'Nhóm', 'Hạng mục', 'Phân loại', 'Đối tượng', 'Nội dung', 'Số tiền', 'Dòng tiền (±)', 'Tính vào thu/chi', 'Số dư tài khoản', 'Ghi chú', 'Loại tài sản'];
      const q = (v) => '"' + String(v === undefined || v === null ? '' : v).replace(/"/g, '""') + '"';
      const rows = list.slice().reverse().map((t) => [t.date, t.date.slice(0, 4), +t.date.slice(5, 7), t.pmk, E.weekdayName(t.date), t.account, t.direction, t.group, t.item, t.cls, t.counterparty, t.content, t.amount, t.signed, t.effect, t.balance, t.note, t.assetClass].map(q).join(','));
      const blob = new Blob(['﻿' + [head.map(q).join(',')].concat(rows).join('\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'nhat-ky-giao-dich.csv'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
  });
  // ô tìm kiếm: lọc khi gõ (không chờ blur)
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'txq') return;
    clearTimeout(App._qT);
    App._qT = setTimeout(() => {
      App.ui.txFilter = Object.assign({}, App.ui.txFilter, { q: e.target.value }); App.saveUI(); App.render();
      const el = document.getElementById('txq'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }, 350);
  });
})();
