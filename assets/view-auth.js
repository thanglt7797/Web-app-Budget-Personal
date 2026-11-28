/* view-auth.js – đăng nhập, đăng ký, khởi tạo dữ liệu */
(function () {
  const App = window.App; const esc = App.esc;
  let mode = 'login';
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
      <div class="conn-line"><span class="sync"></span><span>${API.getConn().mode === 'local' ? 'Chế độ phát triển: lưu trên trình duyệt' : 'Dữ liệu lưu trên Google Sheet'}</span></div>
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
