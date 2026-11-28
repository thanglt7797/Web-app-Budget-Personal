/* view-auth.js – đăng nhập, đăng ký, cấu hình kết nối Google Sheet, khởi tạo dữ liệu */
(function () {
  const App = window.App; const esc = App.esc;
  let mode = 'login';
  const connText = () => {
    const c = API.getConn();
    if (c.mode === 'local') return 'Dùng thử: dữ liệu lưu trên trình duyệt này';
    return c.gasUrl ? 'Lưu trên Google Sheet (link tự cấu hình)' : 'Lưu trên Google Sheet';
  };
  App.resetAuth = () => { mode = 'login'; };
  App.views.auth = () => {
    const reg = mode === 'register';
    return `<div class="auth">
      <div class="brand">${App.logo}<div><b>Kế hoạch tài chính</b><span>Ngân sách, dòng tiền và tài sản của bạn</span></div></div>
      <h2>${reg ? 'Tạo tài khoản' : 'Đăng nhập'}</h2>
      <p class="lead">${reg ? 'Mỗi tài khoản có dữ liệu riêng, chỉ bạn xem được.' : 'Tiếp tục với email đã đăng ký.'}</p>
      <form id="authForm" novalidate>
        ${reg ? App.fieldHtml({ k: 'name', label: 'Tên hiển thị', placeholder: 'Ví dụ: Minh Anh' }) : ''}
        <label class="field"><span>Email</span><input class="input" name="email" type="email" autocomplete="email" inputmode="email" required></label>
        <label class="field"><span>Mật khẩu</span><input class="input" name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" minlength="6" required></label>
        ${reg ? '<label class="field"><span>Nhập lại mật khẩu</span><input class="input" name="password2" type="password" autocomplete="new-password" required></label>' : ''}
        <div class="err-box hidden" id="authErr"></div>
        <div class="btns"><button class="btn pri block" type="submit" id="authBtn">${reg ? 'Tạo tài khoản' : 'Đăng nhập'}</button></div>
      </form>
      <div class="switchlink">${reg ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'} <button type="button" id="authSwitch">${reg ? 'Đăng nhập' : 'Đăng ký'}</button></div>
      <div class="conn-line"><span class="sync"></span><span>${esc(connText())}</span><button type="button" data-act="connConfig">Cấu hình kết nối</button></div>
    </div>`;
  };
  App.bindAuth = (root) => {
    root.querySelector('#authSwitch').addEventListener('click', () => { mode = mode === 'login' ? 'register' : 'login'; App.render(); });
    const form = root.querySelector('#authForm');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form).entries());
      const err = root.querySelector('#authErr'); const btn = root.querySelector('#authBtn');
      const show = (m) => { err.textContent = m; err.classList.remove('hidden'); };
      err.classList.add('hidden');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email || '')) return show('Email chưa đúng định dạng');
      if ((f.password || '').length < 6) return show('Mật khẩu cần tối thiểu 6 ký tự');
      if (mode === 'register' && f.password !== f.password2) return show('Hai mật khẩu chưa khớp');
      btn.disabled = true; btn.textContent = 'Đang xử lý…';
      try {
        if (mode === 'register') await API.register(f.email, f.password, f.name);
        else await API.login(f.email, f.password);
        App.state.session = API.session();
        location.hash = '#/overview';
        App.loadData();
      } catch (ex) {
        show(ex.message);
        btn.disabled = false; btn.textContent = mode === 'register' ? 'Tạo tài khoản' : 'Đăng nhập';
      }
    });
  };

  App.actions.connConfig = () => {
    const c = API.getConn();
    App.sheet(`<h3>Cấu hình kết nối<button class="icon-btn" data-close>${App.icon('x')}</button></h3>
      <div class="seg" id="cm"><button type="button" data-m="remote" class="${c.mode !== 'local' ? 'on' : ''}">Google Sheet</button><button type="button" data-m="local" class="${c.mode === 'local' ? 'on' : ''}">Dùng thử trên máy</button></div>
      <div id="remoteBox" class="${c.mode === 'local' ? 'hidden' : ''}">
        <label class="field"><span>Link Google Apps Script (Web App)</span><input class="input" id="gasUrl" value="${esc(c.gasUrl)}" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"></label>
        <div class="hint">Để trống nếu đã khai báo biến môi trường <b>GAS_URL</b> trên Vercel. Link này lưu trên thiết bị hiện tại.</div>
      </div>
      <div id="localBox" class="info-box ${c.mode === 'local' ? '' : 'hidden'}">Dữ liệu chỉ nằm trong trình duyệt này, không đồng bộ sang máy khác. Phù hợp để xem thử ứng dụng.</div>
      <div id="connRes" class="hint"></div>
      <div class="btns"><button class="btn" id="connTest" type="button">Kiểm tra</button><button class="btn pri" id="connSave" type="button">Lưu cấu hình</button></div>`, (sh) => {
      let m = c.mode === 'local' ? 'local' : 'remote';
      sh.querySelector('[data-close]').onclick = () => App.closeSheet();
      sh.querySelectorAll('#cm button').forEach((b) => b.addEventListener('click', () => {
        m = b.dataset.m; sh.querySelectorAll('#cm button').forEach((x) => x.classList.toggle('on', x === b));
        sh.querySelector('#remoteBox').classList.toggle('hidden', m === 'local'); sh.querySelector('#localBox').classList.toggle('hidden', m !== 'local');
      }));
      const apply = () => API.setConn({ mode: m, gasUrl: sh.querySelector('#gasUrl').value.trim() });
      sh.querySelector('#connTest').onclick = async () => {
        const res = sh.querySelector('#connRes'); const old = API.getConn(); apply(); res.textContent = 'Đang kiểm tra…';
        try { const r = await API.ping(); res.innerHTML = '<b class="pos">Kết nối tốt.</b> ' + (r.local ? 'Chế độ dùng thử.' : 'Google Sheet: ' + esc(r.sheet || '') + ' (v' + esc(r.version || '') + ')'); }
        catch (e) { res.innerHTML = '<b class="neg">Chưa kết nối được.</b> ' + esc(e.message); }
        API.setConn(old);
      };
      sh.querySelector('#connSave').onclick = () => {
        const prev = API.getConn().mode; apply(); App.closeSheet();
        if (prev !== m && App.state.session) { App.toast('Đã đổi nơi lưu – vui lòng đăng nhập lại'); App.logout(true); } else App.render();
      };
    });
  };

  App.views.onboarding = () => {
    const name = (App.state.session.user && App.state.session.user.name) || '';
    const now = new Date(); const mk = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
    return `<div class="auth">
      <div class="brand">${App.logo}<div><b>Chào ${esc(name)}</b><span>Tài khoản mới, chưa có dữ liệu</span></div></div>
      <h2>Bắt đầu thế nào?</h2>
      <p class="lead">Bạn có thể đổi mọi thứ sau trong Thiết lập.</p>
      <div class="card stack">
        <b>Dữ liệu trống với danh mục chuẩn</b>
        <div class="hint" style="margin:0">76 hạng mục thu chi, 9 tài khoản mẫu, biểu thuế TNCN và bảo hiểm như file Excel gốc.</div>
        <label class="field"><span>Tháng bắt đầu kế hoạch (16 tháng)</span><input class="input" type="month" id="obStart" value="${mk}"></label>
        <button class="btn pri block" data-act="obSeed">Bắt đầu</button>
      </div>
      <div class="card stack">
        <b>Nạp dữ liệu mẫu từ file Excel</b>
        <div class="hint" style="margin:0">866 giao dịch, ngân sách 16 tháng, kế hoạch lương thuế, đầu tư… để xem app hoạt động với số liệu thật của file.</div>
        <button class="btn block" data-act="obDemo">Nạp dữ liệu mẫu</button>
      </div>
      <div class="conn-line"><button data-act="logout">Đăng xuất</button></div>
    </div>`;
  };
  App.actions.obSeed = () => {
    const v = document.getElementById('obStart').value || new Date().toISOString().slice(0, 7);
    App.commit(App.seedOps(v));
    App.toast('Đã tạo dữ liệu khởi đầu');
  };
  App.actions.obDemo = async (el) => {
    el.disabled = true; el.textContent = 'Đang nạp…';
    try { await App.loadDemo(); App.toast('Đã nạp dữ liệu mẫu'); } catch (e) { App.toast('Không nạp được: ' + e.message, true); el.disabled = false; }
  };
})();
