/* config.js – cấu hình phía trình duyệt.
 * API_URL : đường dẫn hàm proxy trên Vercel (giữ nguyên '/api/gas').
 * GAS_URL : (tùy chọn) link Web App Google Apps Script. Thường KHÔNG cần điền ở đây –
 *           hãy khai báo biến môi trường GAS_URL trên Vercel, hoặc dán link trong màn hình "Cấu hình kết nối" của app.
 */
window.APP_CONFIG = {
  API_URL: '/api/gas',
  GAS_URL: '',
};
