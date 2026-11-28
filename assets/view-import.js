/* view-import.js – Nhập giao dịch hàng loạt từ file Excel: tải template (có danh sách chọn tài khoản / hạng mục
 * và sheet Hướng dẫn), tải file đã điền lên, kiểm tra từng dòng, báo lỗi cụ thể hoặc thêm vào dữ liệu. */
(function () {
  'use strict';
  const App = window.App, E = window.Engine, X = window.XLSX;
  const { esc, money, mLabel } = App;
  const MAX_LINES = 2000; const DATA_ROWS = 1000;
  const SHEET = 'Giao dịch', GUIDE = 'Hướng dẫn', LISTS = 'Danh mục';
  const TYPES = { Chi: 'out', Thu: 'in', 'Chuyển khoản': 'tr' };
  const COLS = [
    ['date', 'Ngày'], ['type', 'Loại'], ['account', 'Tài khoản'], ['to', 'Đến tài khoản'], ['item', 'Hạng mục'],
    ['group', 'Nhóm (tự hiện)'], ['amount', 'Số tiền'], ['content', 'Nội dung'], ['cp', 'Đối tượng'], ['note', 'Ghi chú'],
  ];
  const norm = (s) => String(s === undefined || s === null ? '' : s).normalize('NFC').trim().replace(/\s+/g, ' ');
  const key = (s) => norm(s).toLowerCase();
  const typeLabel = (dir) => (dir === 'Cash In' ? 'Thu' : dir === 'Cash Out' ? 'Chi' : 'Thu, Chi hoặc Chuyển khoản');

  // ------------------------------------------------------------------ danh mục của người dùng
  function lists() {
    const m = App.state.model;
    const accounts = m.accounts.map((a) => a.name);
    const order = { 'Cash Out': 0, 'Cash In': 1, Both: 2 };
    const cats = m.categories.filter((c) => c.item && c.group).slice()
      .sort((a, b) => (order[a.direction] - order[b.direction]) || m.groupOrder.indexOf(a.group) - m.groupOrder.indexOf(b.group));
    return { accounts, cats };
  }

  // ------------------------------------------------------------------ TEMPLATE
  App.buildTemplate = () => {
    const { accounts, cats } = lists();
    const user = (App.state.session && App.state.session.user) || {};
    const H = (t) => ({ v: t, s: 1 });
    // Sheet 1: nhập giao dịch
    const rows = [COLS.map((c) => H(c[1]))];
    for (let r = 2; r <= DATA_ROWS + 1; r++) {
      rows.push([{ s: 2 }, '', '', '', '', { f: `IF(E${r}="","",IFERROR(VLOOKUP(E${r},DM_Bang,2,FALSE),"Không có hạng mục này"))`, s: 4 }, { s: 3 }]);
    }
    const last = DATA_ROWS + 1;
    const sheet1 = {
      name: SHEET, active: true, freeze: 1, tab: 'FF15233F', rows, heights: { 0: 30 },
      widths: [13, 15, 26, 26, 30, 26, 16, 36, 20, 24],
      validations: [
        { type: 'date', operator: 'between', f1: '36526', f2: '73050', sqref: `A2:A${last}`, error: 'Nhập ngày dạng dd/mm/yyyy, ví dụ 05/11/2026.', prompt: 'dd/mm/yyyy', promptTitle: 'Ngày giao dịch' },
        { type: 'list', f1: '"Chi,Thu,Chuyển khoản"', sqref: `B2:B${last}`, error: 'Chọn Chi, Thu hoặc Chuyển khoản trong danh sách.' },
        { type: 'list', f1: 'DM_TaiKhoan', sqref: `C2:D${last}`, error: 'Chọn tài khoản trong danh sách (sheet Danh mục).' },
        { type: 'list', f1: 'DM_HangMuc', sqref: `E2:E${last}`, error: 'Chọn hạng mục trong danh sách (sheet Danh mục).' },
        { type: 'decimal', operator: 'greaterThan', f1: '0', sqref: `G2:G${last}`, error: 'Số tiền phải là số lớn hơn 0, không ghi dấu trừ.' },
      ],
    };
    // Sheet 2: hướng dẫn
    const g = []; const B = (t) => ({ v: t, s: 7 }); const W = (t) => ({ v: t, s: 6 });
    g.push([{ v: 'Hướng dẫn nhập giao dịch', s: 5 }]);
    g.push([{ v: `Template dành cho ${user.name || user.email || 'tài khoản của bạn'}, tạo ngày ${App.dLabel(E.todayStr())}. Danh sách tài khoản và hạng mục lấy từ app tại thời điểm tải về.`, s: 0 }]);
    g.push([]);
    g.push([B('Các bước')]);
    [
      '1. Mở sheet "Giao dịch", mỗi dòng là một giao dịch. Bắt đầu từ dòng 2, không sửa dòng tiêu đề.',
      '2. Cột Loại, Tài khoản, Đến tài khoản, Hạng mục: bấm vào ô và chọn trong danh sách để tránh gõ sai.',
      '3. Lưu file (giữ định dạng .xlsx), quay lại app: Giao dịch → nút Nhập từ Excel → Tải file lên.',
      '4. App kiểm tra từng dòng. Nếu có lỗi, app báo số dòng và cách sửa, chưa thêm dòng nào. Sửa xong tải lên lại.',
      '5. Tải lên lại cùng một file không bị nhân đôi: giao dịch đã có sẽ được bỏ qua.',
    ].forEach((t) => g.push([t]));
    g.push([]);
    g.push([H('Cột'), H('Bắt buộc'), H('Cách điền')]);
    [
      ['Ngày', 'Có', 'Ngày phát sinh, dạng dd/mm/yyyy (ví dụ 05/11/2026).'],
      ['Loại', 'Có', 'Chi: tiền ra khỏi tài khoản. Thu: tiền vào tài khoản. Chuyển khoản: chuyển giữa 2 tài khoản của bạn.'],
      ['Tài khoản', 'Có', 'Tài khoản tiền đi ra (Chi, Chuyển khoản) hoặc nhận tiền (Thu).'],
      ['Đến tài khoản', 'Khi chuyển khoản', 'Tài khoản nhận tiền. Chỉ điền khi Loại là Chuyển khoản, phải khác Tài khoản.'],
      ['Hạng mục', 'Có', 'Chọn trong danh sách. Hạng mục phải khớp Loại (xem cột "Dùng cho loại" ở sheet Danh mục). Chuyển khoản để trống sẽ ghi là "Chuyển giữa các tài khoản".'],
      ['Nhóm (tự hiện)', 'Không', 'Tự hiện theo hạng mục để bạn kiểm tra, không cần điền. Hiện "Không có hạng mục này" nghĩa là hạng mục gõ sai.'],
      ['Số tiền', 'Có', 'Số dương, đơn vị đồng, không ghi dấu trừ. Ví dụ 150000 hoặc 150.000.'],
      ['Nội dung', 'Không', 'Mô tả ngắn, ví dụ "Ăn trưa với đồng nghiệp".'],
      ['Đối tượng', 'Không', 'Người mượn, người được chi hộ… dùng để theo dõi công nợ. Để trống nếu không liên quan.'],
      ['Ghi chú', 'Không', 'Ghi chú thêm.'],
    ].forEach((r) => g.push(r.map(W)));
    g.push([]);
    g.push([B('Ví dụ (chỉ để tham khảo, không nhập ở sheet này)')]);
    g.push(COLS.map((c) => H(c[1])));
    const ex = (d, t, a, to, it) => { const c = cats.find((x) => x.item === it) || {}; return [d, t, a, to, it, c.group || '']; };
    const out1 = cats.find((c) => c.direction === 'Cash Out'), in1 = cats.find((c) => c.direction === 'Cash In');
    const trI = cats.find((c) => c.direction === 'Both' && /chuyển giữa/i.test(c.item)) || cats.find((c) => c.direction === 'Both');
    const a0 = accounts[0] || 'Tài khoản chi tiêu', a1 = accounts[1] || a0;
    const today = E.todayStr(); const s0 = X.isoToSerial(today);
    const exRows = [];
    if (out1) exRows.push(ex(s0, 'Chi', a0, '', out1.item).concat([150000, 'Ăn trưa với đồng nghiệp', '', '']));
    if (in1) exRows.push(ex(s0, 'Thu', a1, '', in1.item).concat([2000000, 'Tiền thưởng dự án', '', '']));
    if (trI && accounts.length > 1) exRows.push(ex(s0, 'Chuyển khoản', a1, a0, trI.item).concat([5000000, 'Chuyển tiền tiêu tháng', '', '']));
    exRows.forEach((r) => g.push(r.map((v, i) => (i === 0 ? { v, s: 9 } : i === 6 ? { v, s: 10 } : { v, s: 8 }))));
    const sheet2 = { name: GUIDE, rows: g, widths: [18, 18, 70, 22, 30, 26, 14, 30, 16, 16], noGrid: true, tab: 'FFB5862A' };
    // Sheet 3: danh mục (nguồn cho danh sách chọn)
    const L = [[H('Tài khoản'), '', H('Hạng mục'), H('Nhóm'), H('Dùng cho loại')]];
    const n = Math.max(accounts.length, cats.length);
    for (let i = 0; i < n; i++) L.push([accounts[i] || '', '', cats[i] ? cats[i].item : '', cats[i] ? cats[i].group : '', cats[i] ? typeLabel(cats[i].direction) : '']);
    const sheet3 = { name: LISTS, rows: L, widths: [30, 3, 32, 28, 26], freeze: 1 };
    const q = `'${LISTS}'`;
    return X.write({
      sheets: [sheet1, sheet2, sheet3],
      names: [
        { name: 'DM_TaiKhoan', ref: `${q}!$A$2:$A$${Math.max(2, accounts.length + 1)}` },
        { name: 'DM_HangMuc', ref: `${q}!$C$2:$C$${Math.max(2, cats.length + 1)}` },
        { name: 'DM_Bang', ref: `${q}!$C$2:$E$${Math.max(2, cats.length + 1)}` },
      ],
    });
  };
  App.downloadTemplate = () => {
    const blob = App.buildTemplate();
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'mau-nhap-giao-dich.xlsx';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };

  // ------------------------------------------------------------------ ĐỌC & KIỂM TRA
  const pad = (n) => String(n).padStart(2, '0');
  const validISO = (y, mo, d) => { const dt = new Date(Date.UTC(y, mo - 1, d)); return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d && y >= 2000 && y <= 2099 ? `${y}-${pad(mo)}-${pad(d)}` : ''; };
  const parseDate = (v) => {
    if (typeof v === 'number' && isFinite(v)) return v > 36000 && v < 73051 ? X.serialToISO(v) : '';
    const s = norm(v); let m;
    if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s))) return validISO(+m[3], +m[2], +m[1]);
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/.exec(s))) return validISO(+m[1], +m[2], +m[3]);
    if (/^\d{5}(\.\d+)?$/.test(s)) return parseDate(+s);
    return '';
  };
  const hash = (s) => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); };

  // trả về { errors: [...], rows: [giao dịch], lines: số dòng hợp lệ, months }
  App.parseImport = (book) => {
    const fail = (msg) => ({ errors: [msg], fatal: true, rows: [], lines: 0 });
    const want = (r) => r && r.some((c) => key(c) === 'ngày') && r.some((c) => ['loại', 'tài khoản', 'số tiền'].includes(key(c)));
    const sh = book.sheets.find((s) => key(s.name) === key(SHEET) && s.rows[0] && s.rows[0].length) || book.sheets.find((s) => want(s.rows[0]));
    if (!sh) return fail('Không tìm thấy sheet "Giao dịch" có dòng tiêu đề (Ngày, Loại, Tài khoản, Hạng mục, Số tiền…). Hãy tải template mới và điền vào sheet "Giao dịch".');
    const head = sh.rows[0].map((c) => key(c).replace(/\s*\(.*\)\s*$/, ''));
    const col = {}; COLS.forEach(([k, label]) => { const i = head.indexOf(key(label).replace(/\s*\(.*\)\s*$/, '')); if (i >= 0) col[k] = i; });
    const miss = ['date', 'type', 'account', 'item', 'amount'].filter((k) => col[k] === undefined).map((k) => COLS.find((c) => c[0] === k)[1]);
    if (miss.length) return fail(`File thiếu cột: ${miss.join(', ')}. Không đổi tên hoặc xoá cột tiêu đề; hãy dùng template mới tải về.`);

    const { accounts, cats } = lists();
    const accBy = {}; accounts.forEach((a) => { accBy[key(a)] = a; });
    const catBy = {}; cats.forEach((c) => { catBy[key(c.item)] = c; });
    const trDefault = cats.find((c) => c.direction === 'Both' && /chuyển giữa/i.test(c.item)) || cats.find((c) => c.direction === 'Both');
    const errors = []; const out = []; let lines = 0; const seen = {}; const months = new Set();
    const get = (r, k) => (col[k] === undefined ? '' : r[col[k]]);
    for (let ri = 1; ri < sh.rows.length; ri++) {
      const r = sh.rows[ri] || []; const line = ri + 1;
      const f = {}; ['date', 'type', 'account', 'to', 'item', 'amount', 'content', 'cp', 'note'].forEach((k) => { f[k] = get(r, k); });
      if (['date', 'type', 'account', 'to', 'item', 'amount', 'content', 'cp', 'note'].every((k) => norm(f[k]) === '')) continue;
      lines++;
      if (lines > MAX_LINES) { errors.push(`File có hơn ${money(MAX_LINES)} dòng giao dịch. Hãy chia thành nhiều file, mỗi file tối đa ${money(MAX_LINES)} dòng.`); break; }
      const e = []; const bad = (msg) => e.push(msg);
      const date = parseDate(f.date);
      if (norm(f.date) === '') bad('thiếu Ngày'); else if (!date) bad(`Ngày "${norm(f.date)}" không hợp lệ, cần dạng dd/mm/yyyy`);
      const tk = Object.keys(TYPES).find((t) => key(t) === key(f.type) || (t === 'Chuyển khoản' && /^chuy[eể]n/.test(key(f.type))));
      const type = tk ? TYPES[tk] : '';
      if (!norm(f.type)) bad('thiếu Loại (Chi, Thu hoặc Chuyển khoản)'); else if (!type) bad(`Loại "${norm(f.type)}" không hợp lệ, chọn Chi, Thu hoặc Chuyển khoản`);
      const acc = accBy[key(f.account)];
      if (!norm(f.account)) bad('thiếu Tài khoản'); else if (!acc) bad(`Tài khoản "${norm(f.account)}" không có trong app`);
      let to = '';
      if (type === 'tr') {
        to = accBy[key(f.to)];
        if (!norm(f.to)) bad('Chuyển khoản cần điền Đến tài khoản'); else if (!to) bad(`Đến tài khoản "${norm(f.to)}" không có trong app`); else if (acc && to === acc) bad('Tài khoản và Đến tài khoản phải khác nhau');
      } else if (norm(f.to)) bad('Cột Đến tài khoản chỉ điền khi Loại là Chuyển khoản');
      let cat = catBy[key(f.item)];
      if (!norm(f.item)) { if (type === 'tr' && trDefault) cat = trDefault; else bad('thiếu Hạng mục'); }
      else if (!cat) bad(`Hạng mục "${norm(f.item)}" không có trong app`);
      if (cat && type) {
        const ok = cat.direction === 'Both' || (type === 'in' && cat.direction === 'Cash In') || (type === 'out' && cat.direction === 'Cash Out');
        if (!ok) bad(`Hạng mục "${cat.item}" chỉ dùng cho loại ${typeLabel(cat.direction)}, không dùng cho ${tk}`);
        else if (type === 'tr' && cat.direction !== 'Both') bad(`Chuyển khoản cần hạng mục nhóm chuyển tiền nội bộ`);
      }
      let amount = typeof f.amount === 'number' ? f.amount : norm(f.amount) === '' ? NaN : App.parseMoney(norm(f.amount).replace(/đ|vnd|vnđ/gi, ''));
      if (norm(f.amount) === '') bad('thiếu Số tiền');
      else if (!isFinite(amount)) bad(`Số tiền "${norm(f.amount)}" không phải là số`);
      else if (amount <= 0) bad('Số tiền phải lớn hơn 0 (không ghi dấu trừ; chọn Loại để biết thu hay chi)');
      else if (amount > 1e13) bad('Số tiền quá lớn, kiểm tra lại');
      const content = norm(f.content), cp = norm(f.cp), note = norm(f.note);
      if (content.length > 500 || note.length > 500 || cp.length > 120) bad('Nội dung, Đối tượng hoặc Ghi chú quá dài (tối đa 500 ký tự)');
      if (e.length) { errors.push({ line, msg: e.join('; ') }); continue; }
      amount = Math.round(amount * 100) / 100;
      const sig = [date, type, acc, to, cat.item, amount, content, cp, note].join('|');
      seen[sig] = (seen[sig] || 0) + 1;
      const id = 'im' + hash(sig + '#' + seen[sig]);
      const base = { date, group: cat.group, item: cat.item, content, note, line };
      months.add(date.slice(0, 7));
      if (type === 'tr') {
        out.push(Object.assign({}, base, { id: id + 'a', account: acc, direction: 'Cash Out', counterparty: '', amount, content: content || 'Chuyển sang ' + to }));
        out.push(Object.assign({}, base, { id: id + 'b', account: to, direction: 'Cash In', counterparty: '', amount, content: content || 'Nhận từ ' + acc }));
      } else out.push(Object.assign({}, base, { id, account: acc, direction: type === 'in' ? 'Cash In' : 'Cash Out', counterparty: cp, amount }));
    }
    if (!errors.length && !lines) return fail('Sheet "Giao dịch" chưa có dòng nào. Điền giao dịch từ dòng 2 rồi tải lên lại.');
    return { errors, rows: out, lines, months: Array.from(months).sort() };
  };

  App.readImportFile = async (file) => {
    const name = (file.name || '').toLowerCase();
    if (file.size > 8 * 1024 * 1024) throw new Error('File lớn hơn 8 MB. Hãy chia nhỏ hoặc xoá các sheet không cần thiết.');
    if (name.endsWith('.csv')) return X.readCsv(await file.text());
    if (name.endsWith('.xls')) throw new Error('File .xls (Excel cũ) chưa được hỗ trợ. Mở file và chọn Lưu thành → Excel Workbook (.xlsx), rồi tải lên lại.');
    try { return await X.read(await file.arrayBuffer()); } catch (e) {
      if (e.message === 'OLD_BROWSER') throw new Error('Trình duyệt quá cũ để đọc file Excel. Hãy cập nhật trình duyệt hoặc lưu file dạng .csv rồi tải lên.');
      throw new Error('Không đọc được file. Hãy chọn đúng file Excel (.xlsx) đã tải từ template, hoặc file .csv.');
    }
  };

  // ------------------------------------------------------------------ GIAO DIỆN
  const waitSync = (ms) => new Promise((resolve) => {
    const t0 = Date.now();
    const tick = () => {
      const s = App.state;
      if (!s.queue.length && !s.syncing) return resolve({ ok: !s.syncErr, err: s.syncErr });
      if (s.syncErr && !s.syncing) return resolve({ ok: false, err: s.syncErr });
      if (Date.now() - t0 > ms) return resolve({ ok: false, err: 'Máy chủ phản hồi chậm, dữ liệu vẫn đang được lưu ở nền' });
      setTimeout(tick, 300);
    };
    tick();
  });
  App.actions.txImport = () => {
    App.sheet(`<h3>Nhập giao dịch từ Excel<button class="icon-btn" data-close aria-label="Đóng">${App.icon('x')}</button></h3>
      <div class="imp-steps">
        <div class="imp-step"><b>1</b><div class="grow"><div class="t">Tải template</div><div class="d">File Excel có sẵn danh sách tài khoản và hạng mục của bạn để chọn, kèm sheet Hướng dẫn.</div>
          <button type="button" class="btn sm" data-tpl>${App.icon('download')}Tải template (.xlsx)</button></div></div>
        <div class="imp-step"><b>2</b><div class="grow"><div class="t">Điền giao dịch</div><div class="d">Mỗi dòng một giao dịch ở sheet "Giao dịch". Chọn Loại, Tài khoản, Hạng mục trong danh sách để không bị sai.</div></div></div>
        <div class="imp-step"><b>3</b><div class="grow"><div class="t">Tải file lên</div><div class="d">App kiểm tra từng dòng trước khi thêm. Tối đa ${money(MAX_LINES)} dòng mỗi lần.</div>
          <button type="button" class="btn sm pri" data-up>${App.icon('upload')}Tải file lên</button><input type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden data-file></div></div>
      </div>
      <div id="impResult" aria-live="polite"></div>`, (sh) => {
      sh.querySelector('[data-close]').onclick = () => App.closeSheet();
      sh.querySelector('[data-tpl]').onclick = () => { try { App.downloadTemplate(); App.toast('Đã tải template về máy'); } catch (e) { App.toast('Không tạo được template: ' + e.message, true); } };
      const inp = sh.querySelector('[data-file]'); const box = sh.querySelector('#impResult'); const upBtn = sh.querySelector('[data-up]');
      upBtn.onclick = () => inp.click();
      inp.onchange = async () => {
        const file = inp.files && inp.files[0]; inp.value = ''; if (!file) return;
        upBtn.disabled = true;
        box.innerHTML = `<div class="info-box">Đang đọc file ${esc(file.name)}…</div>`;
        try { await App.importFile(file, box); } finally { upBtn.disabled = false; }
      };
    });
  };
  App.importFile = async (file, box) => {
    const show = (html) => { if (box) box.innerHTML = html; };
    let book;
    try { book = await App.readImportFile(file); } catch (e) { show(`<div class="imp-res err"><b>Chưa tải lên được</b><p>${esc(e.message)}</p></div>`); return { ok: false, error: e.message }; }
    const res = App.parseImport(book);
    if (res.errors.length) {
      const list = res.errors.slice(0, 40).map((x) => (typeof x === 'string' ? `<li>${esc(x)}</li>` : `<li><b>Dòng ${x.line}:</b> ${esc(x.msg)}</li>`)).join('');
      const more = res.errors.length > 40 ? `<li>…và ${res.errors.length - 40} dòng lỗi khác</li>` : '';
      const nErr = res.errors.filter((x) => typeof x !== 'string').length;
      show(`<div class="imp-res err"><b>Chưa tải dữ liệu vào${nErr ? `: ${nErr} dòng cần sửa` : ''}</b>
        <p>Chưa có giao dịch nào được thêm. Sửa các dòng dưới đây trong file (số dòng theo Excel) rồi tải lên lại.</p><ul>${list}${more}</ul></div>`);
      return { ok: false, errors: res.errors };
    }
    const have = new Set(App.rows('Transactions').map((t) => String(t.id)));
    const fresh = res.rows.filter((t) => !have.has(t.id));
    const nTx = new Set(fresh.map((t) => t.line)).size; const dup = res.lines - nTx;
    if (!fresh.length) { show(`<div class="imp-res ok"><b>Không có giao dịch mới</b><p>Tất cả ${money(res.lines)} dòng trong file đã có trong app (file này đã được tải lên trước đó).</p></div>`); return { ok: true, added: 0, dup }; }
    const seq0 = Date.now();
    const rows = fresh.map((t, i) => { const o = Object.assign({}, t, { seq: seq0 + i }); delete o.line; return o; });
    const ops = []; for (let i = 0; i < rows.length; i += 1000) ops.push({ op: 'save', table: 'Transactions', rows: rows.slice(i, i + 1000) });
    App.commit(ops, { render: false });
    const span = res.months.length ? (res.months.length > 1 ? `${mLabel(res.months[0])} – ${mLabel(res.months[res.months.length - 1])}` : mLabel(res.months[0])) : '';
    show(`<div class="imp-res ok"><b>Đang lưu ${money(nTx)} giao dịch…</b></div>`);
    const s = await waitSync(60000);
    App.render();
    const summary = `${money(nTx)} giao dịch mới${span ? `, kỳ ${span}` : ''}${dup ? `. Bỏ qua ${money(dup)} giao dịch đã có` : ''}.`;
    if (s.ok) {
      show(`<div class="imp-res ok"><b>Đã tải dữ liệu mới vào thành công</b><p>${summary}</p><p class="muted">Báo cáo, ngân sách và dòng tiền đã cập nhật theo dữ liệu mới.</p></div>`);
      App.toast('Đã tải dữ liệu mới vào thành công');
    } else {
      show(`<div class="imp-res warn"><b>Đã thêm vào app, chưa lưu xong lên máy chủ</b><p>${summary}</p><p>Lý do: ${esc(s.err)}. App sẽ tự thử lại; bạn cũng có thể chạm chấm trạng thái ở góc trên để thử lại. Không cần tải file lên lần nữa.</p></div>`);
    }
    return { ok: true, added: nTx, dup, synced: s.ok };
  };
})();
