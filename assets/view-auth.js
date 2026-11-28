/* view-auth.js – đăng nhập, đăng ký, khởi tạo dữ liệu */
(function () {
  const App = window.App; const esc = App.esc;
  let mode = 'login';          // login | register | forgot
  let notice = '';             // thông báo xanh trên form đăng nhập (sau khi gửi mã)
  let prefill = '';            // email điền sẵn
  App.resetAuth = () => { mode = 'login'; notice = ''; };
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const pwField = (name, label, ac) => `<label class="field"><span>${label}</span><input class="input" name="${name}" type="password" autocomplete="${ac}" minlength="6" required></label>`;

  App.views.auth = () => {
    const reg = mode === 'register'; const fg = mode === 'forgot';
    const title = reg ? 'Tạo tài khoản' : fg ? 'Quên mật khẩu' : 'Đăng nhập';
    const lead = reg ? 'Mỗi tài khoản có dữ liệu riêng, chỉ bạn xem được.' : fg ? 'Nhập email đã đăng ký. Chúng tôi sẽ gửi một mã đăng nhập tạm thời.' : 'Tiếp tục với email đã đăng ký.';
    return `<div class="auth">
      <div class="brand">${App.logo}<div><b>Kế hoạch tài chính</b><span>Ngân sách, dòng tiền và tài sản của bạn</span></div></div>
      <h2>${title}</h2>
      <p class="lead">${lead}</p>
      ${notice && !reg && !fg ? `<div class="info-box" id="authNotice">${esc(notice)}</div>` : ''}
      <form id="authForm" novalidate>
        ${reg ? App.fieldHtml({ k: 'name', label: 'Tên hiển thị', placeholder: 'Ví dụ: Minh Anh' }) : ''}
        <label class="field"><span>Email</span><input class="input" name="email" type="email" autocomplete="email" inputmode="email" value="${esc(prefill)}" required></label>
        ${fg ? '' : pwField('password', notice && !reg ? 'Mật khẩu hoặc mã trong email' : 'Mật khẩu', reg ? 'new-password' : 'current-password')}
        ${reg ? pwField('password2', 'Nhập lại mật khẩu', 'new-password') : ''}
        <div class="err-box hidden" id="authErr"></div>
        <div class="btns"><button class="btn pri block" type="submit" id="authBtn">${reg ? 'Tạo tài khoản' : fg ? 'Gửi mã qua email' : 'Đăng nhập'}</button></div>
      </form>
      ${!reg && !fg ? '<div class="switchlink"><button type="button" id="authForgot">Quên mật khẩu?</button></div>' : ''}
      <div class="switchlink">${fg ? '<button type="button" id="authBack">Quay lại đăng nhập</button>' : `${reg ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'} <button type="button" id="authSwitch">${reg ? 'Đăng nhập' : 'Đăng ký'}</button>`}</div>
      ${API.getConn().mode === 'local' ? '<div class="conn-line"><span>Chế độ phát triển: lưu trên trình duyệt</span></div>' : ''}
    </div>`;
  };
  App.bindAuth = (root) => {
    const go = (m) => { const em = root.querySelector('input[name=email]'); if (em && em.value) prefill = em.value; mode = m; if (m !== 'login') notice = ''; App.render(); };
    const sw = root.querySelector('#authSwitch'); if (sw) sw.addEventListener('click', () => go(mode === 'login' ? 'register' : 'login'));
    const fgb = root.querySelector('#authForgot'); if (fgb) fgb.addEventListener('click', () => go('forgot'));
    const bk = root.querySelector('#authBack'); if (bk) bk.addEventListener('click', () => go('login'));
    const form = root.querySelector('#authForm');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form).entries());
      const err = root.querySelector('#authErr'); const btn = root.querySelector('#authBtn');
      const show = (m) => { err.textContent = m; err.classList.remove('hidden'); };
      const label = btn.textContent;
      err.classList.add('hidden');
      f.email = String(f.email || '').trim();
      if (!EMAIL_RE.test(f.email)) return show('Email chưa đúng định dạng');
      if (mode === 'forgot') {
        btn.disabled = true; btn.textContent = 'Đang gửi…';
        try {
          const r = await API.forgotPassword(f.email);
          prefill = f.email; mode = 'login';
          notice = (r.message || 'Nếu email đã đăng ký, mã tạm đã được gửi.') + ' Nhập mã vào ô mật khẩu để đăng nhập, sau đó đặt mật khẩu mới.';
          App.render();
        } catch (ex) { show(ex.message); btn.disabled = false; btn.textContent = label; }
        return;
      }
      if ((f.password || '').length < 6) return show('Mật khẩu cần tối thiểu 6 ký tự');
      if (mode === 'register' && f.password !== f.password2) return show('Hai mật khẩu chưa khớp');
      btn.disabled = true; btn.textContent = 'Đang xử lý…';
      try {
        if (mode === 'register') await API.register(f.email, f.password, f.name);
        else await API.login(f.email, f.password);
        App.state.session = API.session(); notice = ''; prefill = '';
        location.hash = '#/overview';
        if (App.state.session.mustChange) App.render(); else App.loadData();
      } catch (ex) {
        show(ex.message);
        btn.disabled = false; btn.textContent = label;
      }
    });
  };

  // ---- Bắt buộc đặt mật khẩu mới (sau khi đăng nhập bằng mã tạm trong email)
  App.views.mustChange = () => {
    const s = App.state.session;
    return `<div class="auth">
      <div class="brand">${App.logo}<div><b>Kế hoạch tài chính</b><span>${esc((s.user && s.user.email) || '')}</span></div></div>
      <h2>Đặt mật khẩu mới</h2>
      <p class="lead">Bạn vừa đăng nhập bằng mã tạm. Hãy đặt mật khẩu mới để tiếp tục sử dụng.</p>
      <form id="mcForm" novalidate>
        ${pwField('pw1', 'Mật khẩu mới (tối thiểu 6 ký tự)', 'new-password')}
        ${pwField('pw2', 'Nhập lại mật khẩu mới', 'new-password')}
        <div class="err-box hidden" id="mcErr"></div>
        <div class="btns"><button class="btn pri block" type="submit" id="mcBtn">Lưu mật khẩu mới</button></div>
      </form>
      <div class="switchlink"><button type="button" data-act="logout">Đăng xuất</button></div>
    </div>`;
  };
  App.bindMustChange = (root) => {
    const form = root.querySelector('#mcForm');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form).entries());
      const err = root.querySelector('#mcErr'); const btn = root.querySelector('#mcBtn');
      const show = (m) => { err.textContent = m; err.classList.remove('hidden'); };
      err.classList.add('hidden');
      if ((f.pw1 || '').length < 6) return show('Mật khẩu cần tối thiểu 6 ký tự');
      if (f.pw1 !== f.pw2) return show('Hai mật khẩu chưa khớp');
      btn.disabled = true; btn.textContent = 'Đang lưu…';
      try {
        await API.setNewPassword(f.pw1);
        App.state.session = API.session();
        App.toast('Đã lưu mật khẩu mới');
        location.hash = '#/overview';
        App.loadData();
      } catch (ex) {
        if (ex.code === 'AUTH') { App.logout(true); App.toast(ex.message, true); return; }
        show(ex.message); btn.disabled = false; btn.textContent = 'Lưu mật khẩu mới';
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
