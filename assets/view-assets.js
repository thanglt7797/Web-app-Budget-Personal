/* view-assets.js – sheet "Tài sản & nợ": thẻ tín dụng & trả góp, công nợ cá nhân, đầu tư vàng / cổ phiếu */
(function () {
  const App = window.App; const E = window.Engine;
  const { esc, money, compact, unitFmt, sgnCls, mLabel, pct, dLabel, uid } = App;
  const TABS = [['card', 'Thẻ & trả góp'], ['saving', 'Tiết kiệm'], ['debt', 'Công nợ'], ['invest', 'Đầu tư']];

  App.views.assets = (m) => {
    const tab = App.ui.assetTab || 'card';
    const seg = `<div class="seg" style="margin-bottom:12px">${TABS.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="assetTab" data-v="${k}">${l}</button>`).join('')}</div>`;
    const body = tab === 'debt' ? debt(m) : tab === 'invest' ? invest(m) : tab === 'saving' ? App.depositTab(m) : card(m);
    return App.topbar('Tài sản & nợ', `Tháng báo cáo ${mLabel(m.reportMonth)}`, { back: true, unit: tab === 'invest' }) + `<div class="page">${seg}${body}</div>`;
  };

  function card(m) {
    const C = m.assets.card;
    const inst = C.inst.map((r) => `<div class="bud-item" data-act="instEdit" data-id="${esc(r.id)}"><div class="top"><b>${esc(r.name)}</b><span class="num">${money(r.remaining)}</span></div>
      <div class="meter"><i style="width:${Math.min(100, r.paid / (r.total || 1) * 100)}%"></i></div>
      <div class="meta"><span>Đã trả ${r.paidCount}/${r.months} kỳ</span><span>Mỗi kỳ ${money(r.monthly)}</span><span>Tổng ${money(r.total)}</span>
      ${r.remaining > 0.5 ? `<button class="btn sm" data-act="instPay" data-id="${esc(r.id)}" style="min-height:28px;padding:3px 10px">+1 kỳ đã trả</button>` : '<span class="ok-badge ok">Đã trả xong</span>'}</div></div>`).join('');
    const ri = m.months.indexOf(m.reportMonth);
    const sched = C.instMonthTotals.map((v, i) => (i >= ri && v ? `<div class="kpi" style="padding:8px 10px"><div class="k">${mLabel(m.months[i])}</div><div class="v" style="font-size:15px">${compact(v)}</div></div>` : '')).join('');
    return `<div class="cols"><div class="section" style="margin-top:0"><h2>Thẻ tín dụng</h2><div class="card"><div class="kv">
        <div class="k">Tổng hạn mức thẻ</div><div class="v">${money(C.totalLimit)}</div>
        <div class="k">Đang trả góp (còn lại)</div><div class="v">${money(C.instRemaining)}</div>
        <div class="k">Hạn mức còn lại sau khi trừ trả góp</div><div class="v">${money(C.limitAfterInst)}</div>
        <div class="k">Hạn mức còn dùng được</div><div class="v">${money(C.available)} <span class="muted">(${pct(C.availablePct, 0)})</span></div>
        <div class="sep"></div>
        <div class="k">Đã tiêu (ngoài trả góp)</div><div class="v">${money(C.spent)}</div>
        <div class="k">Trả góp tháng này</div><div class="v">${money(C.instThisMonth)}</div>
        <div class="k"><b>Tổng cần trả kỳ này</b></div><div class="v">${money(C.payable)}</div>
        ${C.paylaterOutstanding ? `<div class="k">Dư nợ ví trả sau</div><div class="v">${money(C.paylaterOutstanding)}</div>` : ''}
      </div><div class="hint">Hạn mức lấy từ tài khoản có vai trò "Thẻ tín dụng" trong Thiết lập. Số dư thẻ = hạn mức còn lại theo Nhật ký giao dịch.</div></div></div>
      <div class="section" style="margin-top:0"><h2>Các khoản trả góp</h2><div class="list">${inst || '<div class="empty"><b>Chưa có khoản trả góp</b></div>'}</div>
        <div class="btns"><button class="btn" data-act="instAdd">Thêm khoản trả góp</button></div></div></div>
      ${sched ? `<div class="section"><h2>Lịch trả góp dự kiến <small>đưa vào dự báo hạng mục "Trả góp"</small></h2><div class="kpis">${sched}</div></div>` : ''}`;
  }

  function debt(m) {
    const A = m.assets; const f = App.ui.debtFilter || 'open';
    const list = A.receivables.filter((r) => (f === 'open' ? r.balance !== 0 : f === 'closed' ? r.balance === 0 : true)).sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
    return `<div class="kpis" style="margin-top:0"><div class="kpi"><div class="k">Còn phải thu</div><div class="v">${compact(A.recTotal)}</div><div class="s">Đã trừ phần mình nợ</div></div>
      <div class="kpi"><div class="k">Đối tượng đang mở</div><div class="v">${A.openCount}</div><div class="s">${A.biggest ? 'Lớn nhất: ' + esc(A.biggest.name) + ' ' + compact(A.biggest.balance) : ''}</div></div></div>
      <div class="chips" style="margin-top:12px">${[['open', 'Chưa tất toán'], ['closed', 'Đã tất toán'], ['all', 'Tất cả']].map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="debtFilt" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="list" style="margin-top:10px">${list.map((r) => `<div class="li" data-act="cpDetail" data-cp="${esc(r.name)}"><div class="ico ${r.balance > 0 ? 'out' : r.balance < 0 ? 'in' : ''}">${esc(r.name.slice(0, 1))}</div><div class="grow"><div class="t">${esc(r.name)}</div><div class="d">Đã chi hộ / cho mượn ${money(r.out)}, đã thu lại ${money(r.in)}</div></div>
        <div class="amt ${sgnCls(r.balance)}">${money(r.balance)}<small>${esc(r.status)}${r.days !== '' ? ', ' + r.days + ' ngày' : ''}</small></div></div>`).join('') || '<div class="empty"><b>Không có đối tượng</b>Ghi tên người ở ô "Đối tượng" khi chi hộ hoặc cho mượn.</div>'}</div>
      <div class="hint">Số dương là tiền mình cần thu về, số âm là mình đang nợ người khác. "Số ngày" tính từ giao dịch cuối cùng.</div>`;
  }

  function marketCard(m) {
    const I = m.assets.inv; const mk = App.state.market || {}; const local = API.getConn().mode === 'local';
    const ord = (k) => ({ fx: 1, gold: 2, gold_ring: 3, stock: 4 }[k] || 9);
    const latest = (mk.latest || []).slice().sort((a, b) => (a.kind === b.kind ? (a.code < b.code ? -1 : 1) : ord(a.kind) - ord(b.kind)));
    const label = (r) => (r.kind === 'fx' ? 'USD chợ đen' : r.kind === 'gold' ? 'Vàng miếng SJC (lượng)' : r.kind === 'gold_ring' ? 'Vàng nhẫn (lượng)' : r.code);
    const rows = latest.map((r) => `<div class="li static"><div class="grow"><div class="t">${esc(label(r))}</div><div class="d">${r.date ? dLabel(String(r.date).slice(0, 10)) : ''}${r.source ? ', ' + esc(r.source) : ''}${r.error ? ' <span class="ok-badge bad">lỗi lần gần nhất</span>' : ''}</div></div>
      <div class="amt">${r.kind === 'stock' ? money(r.price) : `${money(r.buy)}<small>Mua vào / bán ra ${money(r.sell)}</small>`}</div></div>`).join('');
    const at = mk.updated_at ? new Date(mk.updated_at) : null;
    return `<div class="card flat"><div class="li static"><div class="grow"><div class="t">Giá thị trường hôm nay</div><div class="d">${local ? 'Chỉ cập nhật tự động khi lưu trên Google Sheet' : at ? 'Cập nhật lúc ' + at.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) + ', tự động mỗi ngày 9h và 16h' : 'Chưa có dữ liệu giá'}</div></div>
      <button class="btn sm" data-act="mktRefresh" ${App.state.marketBusy || local ? 'disabled' : ''}>${App.state.marketBusy ? 'Đang cập nhật…' : 'Cập nhật ngay'}</button></div>${rows || ''}</div>
      <div class="hint">USD và vàng được định giá theo giá mua vào (số tiền nhận được nếu bán ngay); cổ phiếu theo giá đóng cửa gần nhất.</div>`;
  }

  function invest(m) {
    const I = m.assets.inv; const cols = m.cashflow.cols; const ri = cols.indexOf(m.reportMonth);
    const cls = I.classes;
    const head = '<tr><th>Chỉ tiêu</th>' + cols.map((mk, c) => `<th class="${c === ri ? 'cur' : ''}">${c === 0 ? 'Đầu kỳ' : mLabel(mk)}</th>`).join('') + '</tr>';
    const line = (label, vals, cl) => `<tr class="${cl || ''}"><td>${esc(label)}</td>${vals.map((v, c) => `<td class="${c === ri ? 'cur ' : ''}">${unitFmt(v)}</td>`).join('')}</tr>`;
    const sec = (t) => `<tr class="sec"><td colspan="${cols.length + 1}">${t}</td></tr>`;
    let rows = sec('Giá trị theo giá thị trường cuối tháng');
    I.instruments.forEach((x) => { rows += line(x.code, I.values[x.code], 'item'); });
    cls.forEach((c) => { rows += line(c, I.classValue[c], 'group'); });
    rows += sec('Tiền vốn đã bỏ ra (lũy kế theo Nhật ký)'); cls.forEach((c) => { rows += line(c, I.classCost[c]); });
    rows += sec('Lãi / lỗ (giá trị trừ vốn)'); cls.forEach((c) => { rows += line(c + ' – lũy kế', I.plCum[c]); });
    cls.forEach((c) => { rows += line(c + ' – trong tháng', I.plM[c], 'item'); });
    rows += line('Tổng lãi / lỗ trong tháng', I.plMonth, 'total');
    const ph = '<tr><th>Mã</th>' + I.colKeys.map((k, c) => `<th class="${c === ri ? 'cur' : ''}">${k === 'open' ? 'Đầu kỳ' : mLabel(k)}</th>`).join('') + '</tr>';
    const pr = I.instruments.map((x) => `<tr><td>${esc(x.code)}${x.auto ? ' <span class="tag auto">tự động</span>' : ''}</td>${I.prices[x.code].map((p, c) => `<td class="edit ${c === ri ? 'cur' : ''}" data-act="priceEdit" data-code="${esc(x.code)}" data-k="${I.colKeys[c]}" ${I.priceSrc[x.code][c] === 'auto' ? 'style="color:var(--brass)"' : ''}>${p === '' ? '<span class="muted">–</span>' : money(p)}</td>`).join('')}</tr>`).join('');
    const qh = '<tr><th>Mã</th>' + cols.map((mk, c) => `<th class="${c === ri ? 'cur' : ''}">${c === 0 ? 'Đầu kỳ' : mLabel(mk)}</th>`).join('') + '</tr>';
    const qr = I.instruments.map((x) => `<tr><td>${esc(x.code)}</td>${I.holdings[x.code].map((q, c) => `<td class="${c === ri ? 'cur' : ''}">${q.toLocaleString('vi-VN')}</td>`).join('')}</tr>`).join('');
    const S = I.stats; const codes = I.instruments.map((x) => x.code);
    const totV = codes.reduce((s, c) => s + S[c].value, 0), totC = codes.reduce((s, c) => s + S[c].cost, 0), totR = codes.reduce((s, c) => s + S[c].realized, 0);
    const insList = I.instruments.map((x) => {
      const st = S[x.code];
      return `<div class="li" data-act="insEdit" data-id="${esc(x.id)}"><div class="ico ${x.kind === 'fx' ? 'in' : 'tr'}">${esc(x.code.slice(0, 3))}</div>
        <div class="grow"><div class="t">${esc(x.code)} – ${esc(x.name || '')}</div><div class="d">${st.qty.toLocaleString('vi-VN')} ${esc(x.unit || '')}, giá vốn BQ ${money(st.avgCost)}, giá ${x.auto && st.priceDate ? 'thị trường' : 'gần nhất'} ${money(st.curPrice)}</div></div>
        <div class="amt">${money(st.value)}<small class="${sgnCls(st.unrealized)}">${st.qty ? (st.unrealized >= 0 ? '+' : '') + compact(st.unrealized) + (st.pct !== null ? ' (' + pct(st.pct) + ')' : '') : 'Chưa nắm giữ'}</small></div></div>`;
    }).join('');
    const trList = I.trades.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).map((t) => {
      const ins = I.instruments.find((x) => x.code === t.code) || {};
      return `<div class="li" data-act="tradeEdit" data-id="${esc(t.id)}"><div class="ico ${t.side === 'Bán' ? 'in' : 'out'}">${t.side === 'Bán' ? 'B' : 'M'}</div><div class="grow"><div class="t">${esc(t.side)} ${t.qty.toLocaleString('vi-VN')} ${esc(ins.unit && ins.unit !== t.code ? ins.unit + ' ' : '')}${esc(t.code)}</div><div class="d">${dLabel(t.date)}, giá ${money(t.price)}${t.fee ? ', phí ' + money(t.fee) : ''}${t.cash_account ? ', tiền: ' + esc(t.cash_account) : ''}</div></div><div class="amt">${money(t.value)}${t.cash_account ? '<small><span class="tag auto">đã ghi tiền</span></small>' : ''}</div></div>`;
    }).join('');
    return marketCard(m) + `
      <div class="kpis"><div class="kpi"><div class="k">Giá trị hiện tại</div><div class="v">${compact(totV)}</div><div class="s">Theo giá mới nhất</div></div>
        <div class="kpi"><div class="k">Lãi / lỗ chưa bán</div><div class="v ${sgnCls(totV - totC)}">${(totV - totC >= 0 ? '+' : '') + compact(totV - totC)}</div><div class="s">Vốn đang nắm giữ ${compact(totC)}</div></div>
        <div class="kpi wide"><div class="k">Lãi / lỗ đã chốt khi bán</div><div class="v ${sgnCls(totR)}">${(totR >= 0 ? '+' : '') + money(totR)}</div><div class="s">Tính theo giá vốn bình quân, đã trừ phí</div></div></div>
      <div class="btns"><button class="btn green" data-act="tradeAdd" data-side="Mua">Mua</button><button class="btn" data-act="tradeAdd" data-side="Bán">Bán</button></div>
      <div class="cols"><div class="section"><h2>Danh mục đang theo dõi</h2><div class="list">${insList || '<div class="empty"><b>Chưa có mã nào</b>Thêm USD, vàng hoặc mã cổ phiếu để theo dõi.</div>'}</div><div class="btns"><button class="btn" data-act="insAdd">Thêm mã</button></div></div>
      <div class="section"><h2>Sổ mua bán</h2><div class="list">${trList || '<div class="empty"><b>Chưa có lệnh mua bán</b></div>'}</div></div></div>
      <div class="section"><h2>Giá cuối tháng <small>màu vàng: giá tự động</small></h2>${I.instruments.length ? `<div class="tbl-wrap"><table class="t"><thead>${ph}</thead><tbody>${pr}</tbody></table></div>` : ''}
        <div class="hint">Mã bật tự động lấy giá cuối mỗi tháng từ dữ liệu cập nhật hằng ngày. Giá nhập tay luôn được ưu tiên; xóa giá nhập tay để quay về giá tự động. Tháng chưa có giá dùng giá gần nhất trước đó.</div></div>
      <div class="section"><h2>Số lượng đang giữ cuối tháng</h2>${I.instruments.length ? `<div class="tbl-wrap"><table class="t"><thead>${qh}</thead><tbody>${qr}</tbody></table></div>` : ''}</div>
      <div class="section"><h2>Giá trị, vốn và lãi lỗ theo lớp tài sản</h2><div class="tbl-wrap"><table class="t"><thead>${head}</thead><tbody>${rows}</tbody></table></div>
        <div class="hint">Tiền vốn = số dư đầu kỳ + tiền chuyển vào / ra tài khoản vàng, ngoại tệ, chứng khoán trong Nhật ký (lệnh có chọn "tài khoản tiền" sẽ tự ghi).</div></div>`;
  }

  // ------------------------------------------------------------ hành động
  const instFields = [{ k: 'name', label: 'Khoản trả góp', required: true }, { k: 'total', label: 'Tổng giá trị', type: 'money', required: true }, { k: 'months', label: 'Kỳ hạn (tháng)', type: 'num', required: true, half: true }, { k: 'paid_count', label: 'Số kỳ đã trả', type: 'num', half: true }, { k: 'note', label: 'Ghi chú' }];
  const openInst = (r) => App.formSheet({ title: r ? 'Sửa khoản trả góp' : 'Thêm khoản trả góp', fields: instFields, values: r ? Object.assign({}, r, { total: +r.total, months: +r.months, paid_count: +r.paid_count || 0 }) : { paid_count: 0 },
    onSave: (d) => App.save('Installments', Object.assign({ id: r ? r.id : uid('in') }, d, { paid_count: d.paid_count || 0 })), onDelete: r ? () => { App.remove('Installments', r.id); App.closeSheet(); } : null });

  // ---- mã đầu tư
  const KIND_DEF = { fx: { cls: 'Ngoại tệ', unit: 'USD', code: 'USD', name: 'Đô la Mỹ (giá chợ đen)' }, gold: { cls: 'Vàng', unit: 'chỉ', code: 'SJC', name: 'Vàng miếng SJC' }, gold_ring: { cls: 'Vàng', unit: 'chỉ', code: 'NHAN', name: 'Vàng nhẫn' }, stock: { cls: 'Cổ phiếu & quỹ', unit: 'cp' }, fund: { cls: 'Cổ phiếu & quỹ', unit: 'ccq' }, other: { cls: 'Cổ phiếu & quỹ', unit: '' } };
  const accOf = (cls) => App.state.model.accounts.filter((a) => a.asset_class === cls).map((a) => a.name);
  function openIns(r) {
    const m = App.state.model;
    const v = r ? Object.assign({}, r, { kind: r.kind || E.guessKind(r), auto_price: E.isAuto(r.auto_price) }) : { kind: 'stock', asset_class: 'Cổ phiếu & quỹ', unit: 'cp', auto_price: true };
    const invAccs = m.accounts.filter((a) => E.INVEST_CLASSES.includes(a.asset_class)).map((a) => a.name);
    App.formSheet({ title: r ? 'Sửa mã đầu tư' : 'Thêm mã đầu tư', values: v,
      fields: [{ k: 'kind', label: 'Loại', type: 'select', options: Object.entries(E.KINDS) }, { k: 'code', label: 'Mã (ví dụ FPT, USD, SJC)', required: true, half: true }, { k: 'unit', label: 'Đơn vị', half: true, hint: 'Vàng: chỉ hoặc lượng' }, { k: 'name', label: 'Tên' },
        { k: 'asset_class', label: 'Lớp tài sản', type: 'select', options: E.INVEST_CLASSES }, { k: 'account', label: 'Tài khoản theo dõi', type: 'select', options: invAccs.length ? invAccs : [''] }, { k: 'auto_price', label: 'Tự động cập nhật giá mỗi ngày', type: 'check' }],
      extra: invAccs.length ? '' : '<div class="info-box">Chưa có tài khoản thuộc lớp Vàng / Ngoại tệ / Cổ phiếu & quỹ. Tạo trong Thiết lập → Tài khoản.</div>',
      onSave: (d) => {
        const code = String(d.code).trim().toUpperCase();
        if (!/^[A-Z0-9_]{2,16}$/.test(code)) { App.toast('Mã chỉ gồm chữ không dấu và số, 2–16 ký tự', true); return false; }
        if (!r && App.rows('Instruments').some((x) => x.code === code)) { App.toast('Mã này đã có', true); return false; }
        if (r && r.code !== code) { App.toast('Không đổi được mã; hãy xóa và tạo mã mới', true); return false; }
        const auto = d.auto_price && E.AUTO_KINDS.includes(d.kind) ? 1 : 0;
        App.save('Instruments', Object.assign({}, r || {}, d, { id: code, code, auto_price: auto }));
        if (auto && d.kind === 'stock') setTimeout(() => App.refreshMarket(false), 300);
      },
      onDelete: r ? () => {
        if (App.rows('Trades').some((t) => t.code === r.code)) { App.toast('Còn lệnh mua bán của mã này, hãy xóa lệnh trước', true); return; }
        App.commit([{ op: 'remove', table: 'Instruments', ids: [r.id] }, { op: 'remove', table: 'Prices', ids: App.rows('Prices').filter((p) => p.code === r.code).map((p) => p.id) }]); App.closeSheet();
      } : null });
    // đổi loại -> gợi ý lớp tài sản, đơn vị, mã, tài khoản
    const sh = document.querySelector('.sheet'); if (!sh) return;
    const f = sh.querySelector('form');
    f.kind.addEventListener('change', () => {
      const k = KIND_DEF[f.kind.value] || {};
      if (k.cls) { f.asset_class.value = k.cls; const a = accOf(k.cls)[0]; if (a) f.account.value = a; }
      if (k.unit !== undefined && !r) f.unit.value = k.unit;
      if (k.code && !r) { f.code.value = k.code; if (!f.name.value) f.name.value = k.name; }
      f.auto_price.checked = E.AUTO_KINDS.includes(f.kind.value);
    });
  }

  // ---- lệnh mua / bán: tự ghi giao dịch tiền tương ứng vào Nhật ký
  const linkIds = (id) => ['trd:' + id + ':a', 'trd:' + id + ':b'];
  function linkedTx(t, ins) {
    const cats = App.state.model.categories;
    const c = cats.find((x) => x.item === 'Mua / bán tài sản') || cats.find((x) => x.class === 'Transfer') || {};
    const gross = Number(t.qty) * Number(t.price); const fee = Number(t.fee) || 0;
    const amount = Math.round(t.side === 'Bán' ? gross - fee : gross + fee);
    const [ida, idb] = linkIds(t.id); const seq = Date.now();
    const txt = `${t.side} ${Number(t.qty).toLocaleString('vi-VN')} ${ins.unit && ins.unit !== t.code ? ins.unit : ''} ${t.code} giá ${money(t.price)}`.replace(/\s+/g, ' ');
    const base = { date: t.date, group: c.group || 'Chuyển tiền nội bộ', item: c.item || 'Mua / bán tài sản', counterparty: '', amount, note: 'Tự động từ lệnh mua bán' };
    const from = t.side === 'Bán' ? ins.account : t.cash_account; const to = t.side === 'Bán' ? t.cash_account : ins.account;
    return [Object.assign({}, base, { id: ida, account: from, direction: 'Cash Out', content: txt, seq }), Object.assign({}, base, { id: idb, account: to, direction: 'Cash In', content: txt, seq: seq + 1 })];
  }
  function openTrade(r, side) {
    const m = App.state.model; const I = m.assets.inv;
    const cashAccs = m.accounts.filter((a) => E.CASH_CLASSES.includes(a.asset_class)).map((a) => a.name);
    const last = App.ui.lastTrade || {};
    const v = r ? Object.assign({}, r, { qty: +r.qty, price: +r.price, fee: +r.fee || '' }) : { date: E.todayStr(), side: side || 'Mua', code: last.code || (I.instruments[0] || {}).code, cash_account: last.cash_account !== undefined ? last.cash_account : (m.accounts.find((a) => a.role === 'main') || {}).name || '' };
    App.formSheet({ title: r ? 'Sửa lệnh mua / bán' : (v.side === 'Bán' ? 'Bán' : 'Mua') + ' tài sản', values: v,
      fields: [{ k: 'side', label: 'Mua / Bán', type: 'select', options: ['Mua', 'Bán'], half: true }, { k: 'code', label: 'Mã', type: 'select', options: I.instruments.map((x) => [x.code, x.code + ' – ' + (x.name || '')]), half: true },
        { k: 'date', label: 'Ngày', type: 'date', required: true }, { k: 'qty', label: 'Số lượng', type: 'num', required: true, half: true }, { k: 'price', label: 'Giá (đồng / đơn vị)', type: 'money', required: true, half: true }, { k: 'fee', label: 'Phí, thuế (đồng)', type: 'money' },
        { k: 'cash_account', label: 'Tài khoản tiền (tự ghi vào Nhật ký)', type: 'select', options: [['', 'Không ghi tiền (đã ghi tay)']].concat(cashAccs) }, { k: 'note', label: 'Ghi chú' }],
      extra: '<div class="derived" id="trInfo"></div>',
      onSave: (d, form) => {
        const ins = I.instruments.find((x) => x.code === d.code);
        if (!ins) { App.toast('Chọn mã', true); return false; }
        if (!(d.qty > 0) || !(d.price > 0)) { App.toast('Số lượng và giá phải lớn hơn 0', true); return false; }
        if (d.side === 'Bán') {
          const held = I.trades.filter((t) => t.code === d.code && t.date <= d.date && (!r || t.id !== r.id)).reduce((s, t) => s + t.signedQty, 0);
          if (d.qty > held + 1e-9) { App.toast(`Không đủ số lượng để bán (đang giữ ${held.toLocaleString('vi-VN')} ${ins.unit || ''})`, true); return false; }
        }
        if (d.cash_account && !App.rows('Accounts').some((a) => a.name === ins.account)) { App.toast('Mã ' + d.code + ' chưa gắn tài khoản theo dõi hợp lệ', true); return false; }
        const t = Object.assign({ id: r ? r.id : uid('tr') }, d, { fee: d.fee || 0 });
        const ops = [{ op: 'save', table: 'Trades', rows: [t] }];
        const ids = linkIds(t.id);
        if (t.cash_account) ops.push({ op: 'save', table: 'Transactions', rows: linkedTx(t, ins) });
        else if (App.rows('Transactions').some((x) => ids.includes(x.id))) ops.push({ op: 'remove', table: 'Transactions', ids });
        App.ui.lastTrade = { code: t.code, cash_account: t.cash_account }; App.saveUI();
        App.commit(ops);
        App.toast(t.cash_account ? 'Đã ghi lệnh và giao dịch tiền' : 'Đã ghi lệnh');
      },
      onDelete: r ? () => { App.commit([{ op: 'remove', table: 'Trades', ids: [r.id] }, { op: 'remove', table: 'Transactions', ids: linkIds(r.id) }]); App.closeSheet(); App.toast('Đã xóa lệnh'); } : null });
    const sh = document.querySelector('.sheet'); if (!sh) return;
    const f = sh.querySelector('form');
    const suggest = () => {
      const ins = I.instruments.find((x) => x.code === f.code.value) || {}; const st = I.stats[f.code.value] || {};
      const live = st.live; let p = 0;
      if (live) p = ins.kind === 'stock' ? live.price : (f.side.value === 'Bán' ? live.buy : live.sell) * (ins.factor || 1);
      if (!p) p = st.curPrice || 0;
      return { ins, st, p };
    };
    const info = () => {
      const { ins, st, p } = suggest();
      const qty = App.parseNum(f.qty.value) || 0, price = App.parseMoney(f.price.value) || 0, fee = App.parseMoney(f.fee.value) || 0;
      const total = f.side.value === 'Bán' ? qty * price - fee : qty * price + fee;
      sh.querySelector('#trInfo').innerHTML = [`Đang giữ ${Number(st.qty || 0).toLocaleString('vi-VN')} ${esc(ins.unit || '')}`, p ? `Giá thị trường ${f.side.value === 'Bán' ? 'mua vào' : 'bán ra'}: <b>${money(p)}</b>` : '', qty && price ? `${f.side.value === 'Bán' ? 'Tiền nhận về' : 'Tổng tiền trả'}: <b>${money(total)}</b>` : ''].filter(Boolean).map((x) => '<span>' + x + '</span>').join('');
    };
    const fill = () => { const { p } = suggest(); if (p && !r) f.price.value = money(Math.round(p)); info(); };
    f.code.addEventListener('change', fill); f.side.addEventListener('change', fill);
    ['qty', 'price', 'fee'].forEach((k) => f[k].addEventListener('input', info));
    if (!r) fill(); else info();
  }
  App.openTrade = openTrade;

  Object.assign(App.actions, {
    assetTab: (el) => { App.ui.assetTab = el.dataset.v; App.saveUI(); App.render(); },
    debtFilt: (el) => { App.ui.debtFilter = el.dataset.v; App.saveUI(); App.render(); },
    instAdd: () => openInst(null),
    instEdit: (el, e) => { if (e.target.closest('[data-act="instPay"]')) return; openInst(App.rows('Installments').find((r) => String(r.id) === el.dataset.id)); },
    instPay: (el, e) => { e.stopPropagation(); const r = App.rows('Installments').find((x) => String(x.id) === el.dataset.id); if (!r) return; App.save('Installments', Object.assign({}, r, { paid_count: Math.min(+r.months, (+r.paid_count || 0) + 1) })); App.toast('Đã ghi nhận trả thêm 1 kỳ'); },
    insAdd: () => openIns(null),
    insEdit: (el) => openIns(App.rows('Instruments').find((r) => String(r.id) === el.dataset.id)),
    tradeAdd: (el) => { if (!App.rows('Instruments').length) { App.toast('Thêm mã đầu tư trước', true); return; } openTrade(null, el && el.dataset ? el.dataset.side : 'Mua'); },
    tradeEdit: (el) => openTrade(App.rows('Trades').find((r) => String(r.id) === el.dataset.id)),
    mktRefresh: () => App.refreshMarket(true),
    priceEdit: (el) => {
      const code = el.dataset.code, k = el.dataset.k; const id = code + '|' + k;
      const r = App.rows('Prices').find((p) => p.id === id);
      const auto = App.state.model.assets.inv.autoPriceAt(code, k);
      App.formSheet({ title: `Giá ${code} ${k === 'open' ? 'đầu kỳ' : mLabel(k)}`, fields: [{ k: 'price', label: 'Giá nhập tay (đồng / đơn vị)', type: 'money', hint: auto ? 'Giá tự động của tháng này: ' + money(auto) + '. Để trống để dùng giá tự động.' : 'Để trống = dùng giá tháng gần nhất trước đó.' }], values: { price: r ? +r.price : '' },
        onSave: (d) => { if (d.price === '') { if (r) App.remove('Prices', id); } else App.save('Prices', { id, code, month: k, price: d.price }); } });
    },
    cpDetail: (el) => {
      const r = App.state.model.assets.receivables.find((x) => x.name === el.dataset.cp); if (!r) return;
      App.sheet(`<h3>${esc(r.name)}<button class="icon-btn" data-close>${App.icon('x')}</button></h3>
        <div class="kpis" style="margin-top:6px"><div class="kpi"><div class="k">Còn phải thu</div><div class="v ${sgnCls(r.balance)}">${money(r.balance)}</div><div class="s">${esc(r.status)}</div></div><div class="kpi"><div class="k">Giao dịch cuối</div><div class="v" style="font-size:16px">${dLabel(r.last)}</div><div class="s">${r.days !== '' ? r.days + ' ngày trước' : ''}</div></div></div>
        <div class="btns"><button class="btn green" data-collect>Ghi khoản thu lại</button><button class="btn" data-lend>Ghi chi hộ / cho mượn</button></div>
        <div class="section"><h2>Chi tiết giao dịch</h2><div class="tbl-wrap"><table class="t"><thead><tr><th>Nội dung</th><th>Ngày</th><th class="l">Tài khoản</th><th>Chi ra</th><th>Thu về</th><th>Lũy kế còn phải thu</th></tr></thead><tbody>
        ${r.detail.map((d) => `<tr class="tap" data-act="editTx" data-id="${esc(d.id)}"><td>${esc(d.content || d.item)}</td><td>${dLabel(d.date)}</td><td class="l">${esc(d.account)}</td><td>${d.out ? money(d.out) : ''}</td><td>${d.in ? money(d.in) : ''}</td><td>${money(d.running)}</td></tr>`).join('')}</tbody></table></div></div>`, (sh) => {
        sh.querySelector('[data-close]').onclick = () => App.closeSheet();
        const cats = App.state.model.categories;
        const pick = (cls, pref) => cats.find((c) => c.item === pref) || cats.find((c) => c.class === cls) || {};
        sh.querySelector('[data-collect]').onclick = () => { const c = pick('Collect payment on behalf of', 'Thu lại tiền chi chung'); App.openTxForm({ direction: 'Cash In', group: c.group, item: c.item, counterparty: r.name, amount: r.balance > 0 ? r.balance : '' }, true); };
        sh.querySelector('[data-lend]').onclick = () => { const c = pick('Payment on behalf of', 'Trả trước tiền chi chung'); App.openTxForm({ direction: 'Cash Out', group: c.group, item: c.item, counterparty: r.name }, true); };
      });
    },
  });
})();
