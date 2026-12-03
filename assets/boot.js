/* boot.js – khởi động app (tách khỏi index.html để áp dụng Content-Security-Policy không cho phép script nội tuyến) */
(function () {
  App.applyTheme();
  App.state.session = API.session();
  if (App.state.session && App.state.session.mode && App.state.session.mode !== API.getConn().mode) { API.setSession(null); App.state.session = null; }
  // mở lại app sau hơn 45 phút không dùng: đăng xuất trước khi hiện dữ liệu
  if (App.state.session && App.idleExpired()) { App.render(); App.checkIdle(); return; }
  if (App.state.session) App.loadData(); else App.render();
})();
