/* view-overview.js – sheet "Tổng quan" */
(function () {
  const App = window.App; const E = window.Engine;
  const { esc, money, compact, unitFmt, pct, sgnCls, mLabel, mShort, dLabel } = App;

  // ---- dải tháng dùng chung
  App.ribbon = (months, status, selected, act) => `<div class="ribbon" role="listbox">${months.map((mk, i) => {
    const st = status[i] === 'Thực tế' ? 'st-a' : status[i] === 'Tháng này' ? 'st-c' : 'st-f';
    return `<button class="${st} ${mk === selected ? 'on' : ''}" data-act="${act}" data-mk="${mk}" role="option" aria-selected="${mk === selected}"><div class="m">${mShort(mk)}</div><div class="y">${mk.slice(0, 4)}</div><i class="bar"></i></button>`;
  }).join('')}</div><div class="legend"><span><i class="a"></i>Thực tế</span><span><i class="c"></i>Tháng này (thực tế + dự báo)</span><span><i class="f"></i>Dự báo</span></div>`;
  App.after.push(() => { const on = document.querySelector('.ribbon button.on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' }); });
  const scrollRibbon = () => App.after.push(() => { document.querySelectorAll('.ribbon button.on').forEach((b) => b.scrollIntoView({ inline: 'center', block: 'nearest' })); });
  App.scrollRibbon = scrollRibbon;

  // ---- biểu đồ: cột thu–chi dự báo vs ngân sách, đường tiền cuối tháng
  App.monthChart = (rows) => {
    const W = 680, H = 210, padL = 8, padR = 8, top = 16, bot = 26;
    const n = rows.length; const bw = (W - padL - padR) / n;
    const vals = rows.flatMap((r) => [r.net, r.netBudget]);
    const mx = Math.max(1, ...vals.map(Math.abs));
    const cashMax = Math.max(1, ...rows.map((r) => Math.max(r.cash, r.cashBudget)));
    const cashMin = Math.min(0, ...rows.map((r) => Math.min(r.cash, r.cashBudget)));
    const mid = top + (H - top - bot) / 2; const half = (H - top - bot) / 2 - 4;
    const y = (v) => mid - (v / mx) * half;
    const cy = (v) => top + (1 - (v - cashMin) / (cashMax - cashMin || 1)) * (H - top - bot);
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Thu – chi dự báo so với ngân sách theo tháng"><line x1="${padL}" x2="${W - padR}" y1="${mid}" y2="${mid}" stroke="var(--line)"/>`;
    rows.forEach((r, i) => {
      const x = padL + i * bw;
      const st = r.status;
      const fill = r.net >= 0 ? 'var(--green)' : 'var(--red)';
      const y1 = Math.min(y(r.net), mid), h1 = Math.abs(y(r.net) - mid);
      s += `<rect x="${x + bw * 0.18}" y="${Math.min(y(r.netBudget), mid)}" width="${bw * 0.64}" height="${Math.max(1, Math.abs(y(r.netBudget) - mid))}" fill="none" stroke="var(--ink-3)" stroke-dasharray="3 2" rx="2"/>`;
      s += `<rect x="${x + bw * 0.28}" y="${y1}" width="${bw * 0.44}" height="${Math.max(1, h1)}" fill="${fill}" opacity="${st === 'Dự báo' ? 0.45 : 0.9}" rx="2"/>`;
      s += `<text x="${x + bw / 2}" y="${H - 9}" text-anchor="middle">${mShort(r.mk)}<tspan class="yr">/${r.mk.slice(2, 4)}</tspan></text>`;
    });
    const path = (k) => rows.map((r, i) => `${i ? 'L' : 'M'}${(padL + i * bw + bw / 2).toFixed(1)},${cy(r[k]).toFixed(1)}`).join('');
    s += `<path d="${path('cashBudget')}" fill="none" stroke="var(--ink-3)" stroke-width="1.5" stroke-dasharray="4 3"/>`;
    s += `<path d="${path('cash')}" fill="none" stroke="var(--brass)" stroke-width="2.4"/>`;
    s += '</svg>';
    return s + `<div class="legend"><span><i style="background:var(--green)"></i>Thu – chi (dự báo)</span><span><i style="border:1px dashed var(--ink-3);height:6px"></i>Thu – chi ngân sách</span><span><i style="background:var(--brass)"></i>Tiền cuối tháng</span><span><i style="background:repeating-linear-gradient(90deg,var(--ink-3) 0 3px,transparent 3px 5px)"></i>Tiền theo ngân sách</span></div>`;
  };

  App.views.overview = (m) => {
    const o = m.overview;
    // chỉ số hiện tại (tiền, số dư, tài sản) luôn theo tháng báo cáo; bảng tháng, biểu đồ, chi tiết theo năm đang xem
    const N = App.state.modelNow || m; const k = N.overview.kpi; const A = N.assets; const NO = N.overview;
    const sub = `Báo cáo ${mLabel(m.reportMonth)}${m.maxDate ? ', dữ liệu đến ' + dLabel(m.maxDate).slice(0, 5) : ''}`;
    const evalBadge = (t) => `<span class="ok-badge ${t === 'Tốt hơn' ? 'ok' : t === 'Kém hơn' ? 'bad' : 'mid'}">${t}</span>`;
    // 1. bảng tháng
    const mt = o.monthTable;
    const mtHead = '<tr><th>Tháng</th>' + mt.map((r) => `<th class="${r.mk === m.reportMonth ? 'cur' : ''}">${mLabel(r.mk)}</th>`).join('') + '<th>Cả kỳ</th></tr>';
    const mtRow = (label, key, cls, isBal) => `<tr class="${cls || ''}"><td>${label}</td>${mt.map((r) => `<td class="${r.mk === m.reportMonth ? 'cur ' : ''}${key.includes('Diff') ? sgnCls(r[key]) : ''}">${unitFmt(r[key])}</td>`).join('')}<td class="${key.includes('Diff') ? sgnCls(o.mtTotal[key]) : ''}">${unitFmt(o.mtTotal[key])}</td></tr>`;
    const statusRow = '<tr class="check"><td>Tình trạng</td>' + mt.map((r) => `<td class="${r.mk === m.reportMonth ? 'cur' : ''}">${r.status}</td>`).join('') + '<td></td></tr>';
    // 4. chi tiết hạng mục
    const open = App.ui.ovOpen || {};
    const dRow = (r) => {
      const isG = r.type === 'group';
      return `<tr class="${r.type} ${isG ? 'tap' : ''}" ${isG ? `data-act="ovToggle" data-g="${esc(r.label)}"` : ''}><td>${isG ? (open[r.label] ? '▾ ' : '▸ ') : ''}${esc(r.label)}</td><td>${unitFmt(r.ytdA)}</td><td>${unitFmt(r.ytdB)}</td><td class="${sgnCls(r.ytdD)}">${unitFmt(r.ytdD)}</td><td>${unitFmt(r.fullF)}</td><td>${unitFmt(r.fullB)}</td><td class="${sgnCls(r.fullD)}">${unitFmt(r.fullD)}</td><td>${r.pct === '' ? '' : pct(r.pct)}</td><td class="l">${evalBadge(r.eval)}</td></tr>`;
    };
    let dBody = '';
    o.detail.forEach((r) => { dBody += dRow(r); if (r.type === 'group' && open[r.label]) r.children.forEach((c) => { dBody += dRow(c); }); });
    o.tail.forEach((r) => { dBody += dRow(r); });
    const monthOpts = m.months.map((mk) => [mk, mLabel(mk)]);
    const sel = (id, val) => `<select class="input" data-chg="ovRange" data-k="${id}" style="min-height:38px;padding:6px 30px 6px 10px;font-size:14px">${monthOpts.map(([v, l]) => `<option value="${v}" ${v === val ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    // số dư
    const B = NO.balances;
    const balLi = (r) => `<div class="li" data-act="reconcile" data-acc="${esc(r.name)}"><div class="grow"><div class="t">${esc(r.name)}</div><div class="d">${esc(r.type)}${r.last ? ', GD gần nhất ' + dLabel(r.last) : ''}</div></div>
      <div class="amt">${money(r.current)}<small><span class="ok-badge ${r.state === 'Khớp' ? 'ok' : r.state === 'Lệch' ? 'bad' : 'mid'}">${r.state}${r.state === 'Lệch' ? ' ' + money(r.diff) : ''}</span></small></div></div>`;
    const nwRows = E.ASSET_CLASSES.map((c) => `<div class="k">${esc(c === 'Phải thu cá nhân' ? 'Phải thu cá nhân (người khác nợ mình)' : c)}</div><div class="v ${NO.nw[c] < 0 ? 'neg' : ''}">${money(NO.nw[c])}</div>`).join('');
    const recOpen = A.receivables.filter((r) => r.balance !== 0);
    const br = o.bridge;
    const usd = A.inv.market.USD;

    const DP = (App.state.modelNow || m).deposits; const due = DP ? DP.pending : [];
    const dueCard = due.length ? `<div class="card dep-due" data-act="goDeposits" role="button" style="margin-bottom:12px"><div class="li static"><div class="grow"><div class="t">Sổ tiết kiệm đến hạn</div><div class="d">${due.length} khoản lãi / đáo hạn chưa ghi nhận, tổng lãi ${money(due.reduce((s, e) => s + e.interest, 0))}</div></div><span class="btn sm pri">Xem</span></div></div>` : '';
    return App.topbar('Tổng quan', esc(sub), { unit: true, year: true }) + `<div class="page">${dueCard}
      <div class="dash-top"><div class="hero"><div class="label">Tiền hiện có</div>
        <div class="big">${money(k.cashNow)}<span class="cur">đ</span></div>
        <div class="delta ${sgnCls(k.cashChange)}">So với đầu tháng: ${k.cashChange >= 0 ? '+' : ''}${compact(k.cashChange)}</div></div>
      <div class="kpis">
        <div class="kpi"><div class="k">Thu – chi tháng này</div><div class="v ${sgnCls(k.netMonth)}">${compact(k.netMonth)}</div><div class="s">Thu ${compact(k.incomeMonth)}, chi ${compact(-k.expenseMonth)}</div></div>
        <div class="kpi"><div class="k">Tỷ lệ để dành</div><div class="v">${pct(k.saveRate, 0)}</div><div class="s">Phần thu nhập giữ lại được</div></div>
        <div class="kpi"><div class="k">Lũy kế so với ngân sách</div><div class="v ${sgnCls(k.ytdDiff)}">${k.ytdDiff >= 0 ? '+' : ''}${compact(k.ytdDiff)}</div><div class="s">Thực tế ${compact(k.ytdActual)}, NS ${compact(k.ytdBudget)}</div></div>
        <div class="kpi tap" data-act="goAssets" data-tab="card"><div class="k">Hạn mức thẻ còn dùng</div><div class="v">${compact(k.cardAvailable)}</div><div class="s">${pct(k.cardPct, 0)} hạn mức, kỳ này cần trả ${compact(k.cardPayable)}</div></div>
        <div class="kpi tap" data-act="goAssets" data-tab="debt"><div class="k">Người khác còn nợ mình</div><div class="v">${compact(k.receivable)}</div><div class="s">${A.openCount} người chưa tất toán</div></div>
        <div class="kpi"><div class="k">Tài sản ròng</div><div class="v ${sgnCls(NO.netWorth)}">${compact(NO.netWorth)}</div><div class="s">Tiền, tiết kiệm, đầu tư, công nợ, trừ nợ thẻ</div></div>
      </div></div>

      <section class="section"><h2>Dòng tiền từng tháng <small>năm ${App.viewYear()}, dự báo so với ngân sách</small></h2>
        ${App.fcNote(m)}
        <div class="card">${App.monthChart(mt)}</div>
        <div class="tbl-wrap" style="margin-top:10px"><table class="t"><thead>${mtHead}</thead><tbody>${statusRow}
          ${mtRow('Tổng thu', 'income')}${mtRow('Tổng chi', 'expense')}${mtRow('Thu – chi (dự báo)', 'net', 'total')}${mtRow('Thu – chi (ngân sách)', 'netBudget')}${mtRow('Chênh lệch thu – chi', 'netDiff')}
          ${mtRow('Tiền cuối tháng (dự báo)', 'cash', 'total')}${mtRow('Tiền cuối tháng (ngân sách)', 'cashBudget')}${mtRow('Chênh lệch tiền cuối tháng', 'cashDiff')}</tbody></table></div>
        <div class="hint">Đơn vị: ${App.unitName()}. Chạm nút đơn vị trên cùng để đổi.</div>
      </section>

      <div class="cols"><section class="section"><h2>Số dư theo tài khoản</h2>
        <div class="row" style="margin-bottom:8px"><label class="grow" style="font-size:13px;color:var(--ink-2)">Xem số dư đến ngày <input class="input" type="date" data-chg="ovAsOf" value="${esc(B.asOf)}" style="min-height:38px;padding:6px 10px;font-size:14px;margin-top:4px"></label>
          ${B.asOf ? '<button class="btn sm" data-act="ovAsOfClear" style="align-self:flex-end">Mới nhất</button>' : ''}</div>
        <div class="list">${B.cashRows.map(balLi).join('')}
          <div class="li static" style="background:var(--surface-2)"><div class="grow"><div class="t">Tổng tiền hiện có</div>${B.cashTotal.diff !== '' ? `<div class="d">Chênh với app ngân hàng: ${money(B.cashTotal.diff)}</div>` : ''}</div><div class="amt">${money(B.cashTotal.current)}</div></div>
          ${B.debtRows.map(balLi).join('')}
          <div class="li static"><div class="grow"><div class="t">Dư nợ thẻ & ví trả sau</div></div><div class="amt neg">${money(B.debtOutstanding)}</div></div>
          <div class="li static" style="background:var(--surface-2)"><div class="grow"><div class="t">Tiền thật sự còn lại</div><div class="d">Đã trừ dư nợ thẻ</div></div><div class="amt">${money(B.trueRemaining)}</div></div>
        </div>
        <div class="hint">Chạm vào tài khoản để nhập số dư theo app ngân hàng và đối chiếu.</div>
      </section>

      <section class="section"><h2>Tiền cuối kỳ: vì sao chênh <small>${mLabel(o.from)} – ${mLabel(o.to)}</small></h2>
        <div class="list bridge">
          <div class="li static"><div class="grow"><div class="t">Tiền đầu kỳ</div></div><div class="amt">${money(br.open)}</div></div>
          <div class="li static"><div class="grow"><div class="t">Cộng: thu – chi trong kỳ</div></div><div class="amt ${sgnCls(br.net)}">${money(br.net)}</div></div>
          <div class="li static"><div class="grow"><div class="t">Cộng: tiền gửi tiết kiệm</div><div class="d">Vẫn nằm trong tài khoản tiết kiệm</div></div><div class="amt ${sgnCls(br.savings)}">${money(br.savings)}</div></div>
          <div class="li static"><div class="grow"><div class="t">Cộng: phần liên quan đến thẻ tín dụng</div><div class="d">Chi bằng thẻ chưa trừ vào tiền, trả nợ thẻ</div></div><div class="amt ${sgnCls(br.card)}">${money(br.card)}</div></div>
          <div class="li static sum"><div class="grow"><div class="t">Tiền cuối kỳ</div></div><div class="amt">${money(br.closing)}</div></div>
          <div class="li static"><div class="grow"><div class="t">Trừ: nợ thẻ & ví trả sau cuối kỳ</div></div><div class="amt ${sgnCls(br.debt)}">${money(br.debt)}</div></div>
          <div class="li static sum"><div class="grow"><div class="t">Tiền thật sự còn lại</div></div><div class="amt">${money(br.trueCash)}</div></div>
        </div>
      </section></div>

      <section class="section"><h2>Tài sản, thẻ tín dụng và công nợ</h2>
        <div class="card"><div class="kv">${nwRows}<div class="sep"></div><div class="k"><b>Tài sản ròng</b></div><div class="v">${money(NO.netWorth)}</div></div></div>
        ${usd ? `<div class="card flat"><div class="li" data-act="goAssets" data-tab="invest"><div class="ico in">$</div><div class="grow"><div class="t">USD chợ đen</div><div class="d">${dLabel(String(usd.date).slice(0, 10))}${usd.source ? ', ' + esc(usd.source) : ''}</div></div><div class="amt">${money(usd.buy)}<small>Mua vào / bán ra ${money(usd.sell)}</small></div></div></div>` : ''}
        <div class="card"><div class="row between"><b>Thẻ tín dụng</b><button class="btn sm" data-act="goAssets" data-tab="card">Chi tiết</button></div>
          <div class="kv" style="margin-top:8px"><div class="k">Tổng hạn mức</div><div class="v">${money(A.card.totalLimit)}</div><div class="k">Đang trả góp</div><div class="v">${money(A.card.instRemaining)}</div>
          <div class="k">Đã tiêu (ngoài trả góp)</div><div class="v">${money(A.card.spent)}</div><div class="k">Hạn mức còn dùng được</div><div class="v">${money(A.card.available)}</div>
          <div class="k">Trả góp kỳ này</div><div class="v">${money(A.card.instThisMonth)}</div><div class="k"><b>Tổng cần trả kỳ này</b></div><div class="v">${money(A.card.payable)}</div></div></div>
        <div class="card flat"><div class="li static"><div class="grow"><div class="t">Ai đang nợ mình</div><div class="d">${recOpen.length} đối tượng còn số dư</div></div><button class="btn sm" data-act="goAssets" data-tab="debt">Xem hết</button></div>
          ${recOpen.slice(0, 8).map((r) => `<div class="li" data-act="cpDetail" data-cp="${esc(r.name)}"><div class="grow"><div class="t">${esc(r.name)}</div><div class="d">Đã đưa ${money(r.out)}, đã trả lại ${money(r.in)}</div></div><div class="amt ${sgnCls(r.balance)}">${money(r.balance)}</div></div>`).join('')}
          <div class="li static" style="background:var(--surface-2)"><div class="grow t">Tổng còn phải thu</div><div class="amt">${money(A.recTotal)}</div></div></div>
      </section>

      <section class="section"><h2>Chi tiết thu chi theo hạng mục</h2>
        <div class="grid2"><label style="font-size:13px;color:var(--ink-2)">Từ tháng ${sel('viewFrom', o.from)}</label><label style="font-size:13px;color:var(--ink-2)">Đến tháng ${sel('viewTo', o.to)}</label></div>
        <div class="hint">Số thực tế tính đến ${mLabel(o.h76)}. Chạm vào nhóm để xem từng hạng mục.</div>
        <div class="tbl-wrap" style="margin-top:8px"><table class="t"><thead><tr><th>Hạng mục</th><th>Thực tế</th><th>Ngân sách</th><th>Chênh lệch</th><th>Dự báo cả kỳ</th><th>NS cả kỳ</th><th>Chênh lệch</th><th>% chênh</th><th class="l">Đánh giá</th></tr></thead><tbody>${dBody}</tbody></table></div>
      </section>
    </div>`;
  };

  Object.assign(App.actions, {
    goAssets: (el) => { App.ui.assetTab = el.dataset.tab; App.saveUI(); App.go('assets'); },
    ovToggle: (el) => { const g = el.dataset.g; App.ui.ovOpen = App.ui.ovOpen || {}; App.ui.ovOpen[g] = !App.ui.ovOpen[g]; App.saveUI(); App.render(); },
    ovRange: (el) => { App.saveSetting('general', { [el.dataset.k]: el.value }); },
    ovAsOf: (el) => { App.saveSetting('general', { balanceAsOf: el.value }); },
    ovAsOfClear: () => { App.saveSetting('general', { balanceAsOf: '' }); },
    reconcile: (el) => {
      const m = App.state.model; const name = el.dataset.acc;
      const r = m.overview.balances.cashRows.concat(m.overview.balances.debtRows).find((x) => x.name === name);
      const acc = App.rows('Accounts').find((a) => a.name === name);
      if (!r || !acc) return;
      App.formSheet({
        title: name,
        fields: [{ k: 'bank_balance', label: 'Số dư theo app ngân hàng', type: 'money', hint: 'Để trống nếu chưa đối chiếu' }],
        values: { bank_balance: acc.bank_balance },
        extra: `<div class="card" style="margin-top:12px"><div class="kv"><div class="k">Đầu kỳ</div><div class="v">${money(r.opening)}</div><div class="k">Phát sinh</div><div class="v">${money(r.movement)}</div><div class="k">Hiện tại theo sổ</div><div class="v">${money(r.current)}</div>${r.bank !== '' ? `<div class="k">Chênh lệch</div><div class="v ${sgnCls(r.diff)}">${money(r.diff)}</div>` : ''}</div></div>
          <button type="button" class="btn sm" style="margin-top:10px" data-fill="${Math.round(r.current)}" data-fill-field="bank_balance">Dùng số theo sổ</button>`,
        saveLabel: 'Lưu đối chiếu',
        onSave: (d) => { App.save('Accounts', Object.assign({}, acc, { bank_balance: d.bank_balance })); },
      });
    },
  });
})();
