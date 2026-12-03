# Kế hoạch tài chính cá nhân – Web app mobile

Phiên bản web app (tối ưu cho điện thoại) của file Excel **My Budget Planning** – bản 1.1: thêm tài sản USD, giá USD chợ đen / vàng / cổ phiếu tự cập nhật mỗi ngày, lệnh mua bán tự ghi vào tài sản. Toàn bộ 7 sheet và công thức của file được chuyển thành ứng dụng; dữ liệu của từng người dùng lưu trên **Google Sheet**, mã nguồn để trên **GitHub**, chạy trên **Vercel**.

```
Điện thoại / trình duyệt ──► Vercel (web tĩnh + hàm /api/gas) ──► Google Apps Script ──► Google Sheet
```

- Không cần cài thư viện, không cần build: Vercel phục vụ thẳng các file tĩnh và 1 hàm Node (`api/gas.js`).
- Mọi phép tính (ngân sách, dự báo LE, dòng tiền, thuế, BHXH…) chạy trên máy người dùng bằng `assets/engine.js`, nên app phản hồi tức thì; Google Sheet chỉ là nơi lưu.
- Có đăng ký / đăng nhập; mỗi dòng dữ liệu gắn `user_id`, người này không xem được dữ liệu người khác.

---

## 1. Cấu trúc thư mục

| Đường dẫn | Nội dung |
|---|---|
| `index.html`, `manifest.webmanifest` | Trang app, cài được lên màn hình chính điện thoại (PWA) |
| `assets/engine.js` | Bộ máy tính toán thay cho công thức Excel |
| `assets/view-*.js` | Các màn hình: Tổng quan, Giao dịch, Ngân sách, Dòng tiền, Kế hoạch, Tài sản & nợ, Thiết lập |
| `assets/core.js`, `assets/api.js` | Trạng thái, đồng bộ dữ liệu, kết nối máy chủ |
| `assets/config.js` | Cấu hình phía trình duyệt (thường không cần sửa) |
| `api/gas.js` | Hàm Vercel chuyển tiếp yêu cầu tới Google Apps Script (đọc biến `GAS_URL`) |
| `apps-script/Code.gs` | Mã backend dán vào Google Apps Script của file Google Sheet |
| `data-template/Budget_Data_Template.xlsx` | File mẫu để tạo Google Sheet lưu dữ liệu |
| `tests/` | Kiểm thử: đối chiếu số liệu với Excel, kiểm thử backend |

---

## 2. Triển khai (khoảng 15 phút)

### Bước 1 – Tạo Google Sheet lưu dữ liệu
1. Tải `data-template/Budget_Data_Template.xlsx` lên Google Drive.
2. Mở bằng Google Sheets → **Tệp → Lưu dưới dạng Google Trang tính**. Dùng bản Google Trang tính này từ đây về sau.

### Bước 2 – Gắn Apps Script (đường dẫn kết nối)
1. Trong file Google Sheet: **Tiện ích mở rộng → Apps Script**.
2. Xóa mã mặc định, dán toàn bộ nội dung `apps-script/Code.gs` → **Lưu**.
3. (Tùy chọn) Bánh răng *Cài đặt dự án* → bật “Hiển thị tệp kê khai appsscript.json” và dán nội dung `apps-script/appsscript.json`.
4. Chọn hàm **setup** → **Chạy** → cấp quyền cho tài khoản Google của bạn (Google sẽ hỏi quyền sửa bảng tính, kết nối dịch vụ bên ngoài để lấy giá, và chạy theo lịch). Hàm này tạo đủ các sheet, **cài lịch cập nhật giá mỗi ngày lúc ~9h và ~16h** và lấy giá lần đầu.
   - Kiểm tra nguồn giá: chọn hàm **testMarketSources** → Chạy → xem *Nhật ký thực thi* (phải thấy giá USD chợ đen, SJC, FPT…).
5. **Triển khai → Tùy chọn triển khai mới → Loại: Ứng dụng web**
   - Thực thi với tư cách: **Tôi**
   - Người có quyền truy cập: **Bất kỳ ai**
6. Bấm Triển khai, copy **URL ứng dụng web** dạng `https://script.google.com/macros/s/XXXX/exec`. Đây là đường dẫn cần cấu hình cho web app.

> Kiểm tra nhanh: mở URL đó trên trình duyệt, thấy `{"ok":true,"app":"My Budget Planning API",…}` là được.

### Bước 3 – Đưa mã lên GitHub
Giải nén file zip, rồi:
```bash
cd my-budget-webapp
git init && git add . && git commit -m "Web app kế hoạch tài chính"
git branch -M main
git remote add origin https://github.com/<tài-khoản>/<tên-repo>.git
git push -u origin main
```
(Hoặc trên github.com: tạo repo mới → *Add file → Upload files* → kéo toàn bộ nội dung thư mục vào.)

### Bước 4 – Deploy trên Vercel
1. vercel.com → **Add New → Project** → chọn repo vừa tạo.
2. Framework Preset: **Other**. Build Command / Output Directory: để trống.
3. **Environment Variables**: thêm `GAS_URL` = URL `/exec` ở Bước 2.
4. **Deploy**. Mở link `https://<tên>.vercel.app` → Đăng ký → **Thiết lập nhanh** 6 bước (kỳ kế hoạch, tài khoản & số dư, thu nhập, chi tiêu mỗi tháng, tiết kiệm & đầu tư) hoặc bỏ qua để dùng mặc định. Chạy lại bất cứ lúc nào: *Thiết lập → Thiết lập nhanh từng bước*.
5. Trên điện thoại: Safari → Chia sẻ → *Thêm vào MH chính* (iPhone) hoặc Chrome → *Cài đặt ứng dụng* (Android).

**Link Google Apps Script chỉ nằm trong biến môi trường `GAS_URL` trên Vercel** – không có trong mã nguồn và không hiện trên giao diện; trình duyệt chỉ gọi `/api/gas`. Đổi sang Google Sheet khác: tạo Google Sheet mới theo Bước 1–2, sửa `GAS_URL` (Settings → Environment Variables) rồi **Redeploy**. Link dạng `.../macros/u/0/s/.../exec` hay có `?…` ở cuối được tự chuẩn hoá; link `/dev` hoặc link Google Sheet sẽ bị từ chối.

**Khi sửa `Code.gs`:** Triển khai → Quản lý các bản triển khai → bút chì → Phiên bản: *Phiên bản mới* → Triển khai (giữ nguyên URL).

### Nâng cấp từ bản 1.0 (đã deploy trước đó)
1. Ghi đè toàn bộ thư mục mã trên GitHub bằng bản mới → Vercel tự deploy lại.
2. Trong Apps Script: dán đè `Code.gs` mới → Lưu → chạy **setup** một lần (cấp thêm quyền lấy giá, cài lịch chạy; dữ liệu cũ giữ nguyên, các cột mới tự được thêm).
3. Triển khai → Quản lý các bản triển khai → bút chì → *Phiên bản mới* → Triển khai. URL `/exec` không đổi nên không cần sửa Vercel.

### Chạy thử khi phát triển
Chạy cục bộ: `python3 -m http.server 8000`, mở `http://localhost:8000`, trong Console gõ `localStorage.setItem('mbp_dev_local','1')` rồi tải lại trang: dữ liệu lưu trong trình duyệt (chế độ này không hiện trên giao diện người dùng).

---

**Giao diện:** điện thoại dùng thanh điều hướng dưới; iPad dọc giao diện rộng hơn, bảng nhập liệu hiện dạng hộp thoại giữa màn hình; máy tính và iPad ngang có thanh điều hướng bên trái, bố cục 2 cột (phím Esc đóng hộp thoại).

## 3. Tính năng – đối chiếu với file Excel

| Sheet Excel | Trong app | Ghi chú |
|---|---|---|
| **Tổng quan** | Tab *Tổng quan* | 6 chỉ số đầu trang; số dư theo tài khoản đến ngày bất kỳ + đối chiếu với app ngân hàng (Khớp/Lệch); bảng 16 tháng dự báo vs ngân sách + biểu đồ; cầu nối tiền đầu kỳ → cuối kỳ; tài sản ròng, thẻ tín dụng, ai đang nợ mình; chi tiết thu chi theo hạng mục với chọn Từ tháng / Đến tháng, % chênh và đánh giá Tốt hơn / Kém hơn |
| **Nhật ký giao dịch** | Tab *Giao dịch* + nút **+** | Đủ các cột tính: năm/tháng, kỳ tính lương (lương về cuối tháng tính cho tháng sau), thứ, phân loại, dòng tiền ±, tính vào thu/chi, số dư lũy kế từng tài khoản, loại tài sản. Lọc theo tháng, tài khoản, nhóm, chiều; tìm kiếm; tổng như SUBTOTAL; xuất CSV; chuyển khoản nội bộ tạo 2 bút toán; ô số tiền nhận phép tính (120k*21, 1,5tr) |
| **Ngân sách** | Tab *Ngân sách* | A. Ngân sách 16 tháng (nhập số hoặc phép tính, chép cho các tháng sau); hạng mục tự động: lương, thưởng, hoàn thuế từ Kế hoạch, tiền lãi = số dư tiết kiệm × lãi suất/12, gửi tiết kiệm % tháng lẻ/chẵn, mua vàng %. B. Dự báo LE = thực tế + phần còn lại, cho phép nhập tay dự báo; quy tắc tháng hiện tại: thu hết công nợ, trả hết thẻ, ví trả sau, lịch trả góp. Phân bổ theo tài khoản, mua mới bằng thẻ, rút tiết kiệm, số dư cuối tháng theo ngân sách và theo dự báo |
| **Dòng tiền** | Thêm → *Dòng tiền* | Cột tháng gốc + 16 tháng; số dư đầu/cuối từng tài khoản; thu chi theo nhóm/hạng mục (mở rộng được); so với ngân sách; lũy kế đến tháng báo cáo và cả kỳ; hạn mức thẻ đã dùng; tài sản ròng theo lớp; các dòng kiểm tra “phải bằng 0”; khối số thực tế |
| **Kế hoạch** | Thêm → *Kế hoạch* | Lương & thuế TNCN theo tháng (lũy tiến/cố định 10%, BHXH-BHYT-BHTN có trần, giảm trừ gia cảnh, thưởng, việc phụ), quyết toán năm và hoàn thuế, bình quân tháng; BHXH một lần (hệ số trượt giá, quy đổi năm trước/sau 2014); mục tiêu tài chính dài hạn 15 năm |
| **Tài sản & nợ** | Thêm → *Tài sản & nợ* | Thẻ tín dụng: hạn mức, trả góp (+1 kỳ đã trả), cần trả kỳ này; công nợ từng người + chi tiết giao dịch + ghi nhanh khoản thu lại; **Đầu tư & USD**: giá thị trường hôm nay, nút Mua / Bán, danh mục với giá vốn bình quân, lãi/lỗ chưa bán và đã chốt, giá cuối tháng (tự động + nhập tay), số lượng nắm giữ, giá trị – vốn – lãi lỗ theo lớp tài sản |
| **Thiết lập** | Thêm → *Thiết lập* | Tài khoản & ví (vai trò, hạn mức, lãi suất), danh mục thu chi (đổi tên tự cập nhật giao dịch), kỳ kế hoạch & tháng báo cáo, thuế TNCN + biểu thuế, bảo hiểm, kỳ tính lương, tỷ lệ để dành, hệ số trượt giá; thiết lập nhanh từng bước; sao lưu / khôi phục JSON |

**Độ chính xác:** với bộ dữ liệu trích từ file Excel gốc (`tests/fixtures/excel-sample.json`, chỉ dùng để kiểm thử, không đưa lên website), bộ máy tính toán được đối chiếu với **12.305 ô** của file Excel (Ngân sách, Dòng tiền, Kế hoạch, Tài sản & nợ, Tổng quan, Nhật ký) – tất cả khớp. Chạy `node tests/engine.test.js` để kiểm tra lại các chỉ tiêu chính.

### USD và giá tự động mỗi ngày (bản 1.1)
- **Lớp tài sản mới “Ngoại tệ”** và tài khoản *Tài khoản ngoại tệ (USD)*. USD được định giá theo **giá chợ đen mua vào** (số tiền nhận được nếu bán ngay); vàng theo giá mua vào; cổ phiếu/ETF theo giá đóng cửa gần nhất.
- **Apps Script tự lấy giá mỗi ngày ~9h và ~16h** và ghi vào sheet `MarketPrices` (giá mới nhất) và `MarketHistory` (mỗi mã 1 dòng / ngày):
  - USD chợ đen mua vào / bán ra, vàng miếng SJC, vàng nhẫn: nguồn chính *tygiausd.org*, dự phòng *chogia.vn* (USD) và *sjc.com.vn* (SJC).
  - Cổ phiếu / ETF có trong danh mục của bất kỳ người dùng nào (bật “Tự động cập nhật giá”): nguồn *KBS*, dự phòng *Vietcap*, *VNDirect*. Giá lệch bất thường (> 3 lần so với lần trước) bị bỏ qua.
  - Trong app: Tài sản & nợ → Đầu tư & USD → **Cập nhật ngay** (giới hạn 5 phút/lần). App cũng tự yêu cầu cập nhật khi mở nếu giá đã cũ hơn 20 giờ.
- **Mua / bán tự ghi vào tài sản:** khi nhập lệnh Mua hoặc Bán và chọn *Tài khoản tiền*, app tự ghi 2 giao dịch “Chuyển tiền nội bộ / Mua / bán tài sản” vào Nhật ký (tiền ra khỏi tài khoản thanh toán, vào tài khoản USD/vàng/chứng khoán, hoặc ngược lại khi bán). Số dư tiền, giá vốn, số lượng nắm giữ, giá trị thị trường, tài sản ròng và các dòng kiểm tra đều cập nhật ngay. Sửa / xóa lệnh thì 2 giao dịch đi kèm được sửa / xóa theo; chạm vào giao dịch tự động trong Nhật ký sẽ mở lệnh gốc. Bán quá số đang giữ bị chặn.
- **Giá cuối tháng:** mã bật tự động lấy giá cuối mỗi tháng từ lịch sử hằng ngày; giá nhập tay luôn được ưu tiên (xóa giá nhập tay để quay về giá tự động).
- Các nguồn giá là trang công khai, không phải API chính thức – nếu một trang đổi giao diện, app báo lỗi ở mã đó (không ghi giá sai) và vẫn dùng giá gần nhất; có thể nhập giá tay trong lúc chờ sửa nguồn trong `Code.gs` (các hàm `fetchFxGold_`, `fetchStock_`).

### Trả góp (bản 1.5 – cần Apps Script 1.5.0)
- Hình thức: **thẻ tín dụng** (chuyển đổi trả góp, chiếm hạn mức thẻ), **công ty tài chính / ví điện tử / mua trước trả sau**, **ngân hàng**.
- Thông tin: ngân hàng/công ty/ví, thẻ hoặc tài khoản trả tiền, số tiền trả góp, trả trước, kỳ hạn, số kỳ đã trả, ngày trả kỳ đầu, lãi suất năm, cách tính lãi (lãi phẳng / dư nợ giảm dần gốc đều / trả đều mỗi kỳ), phí chuyển đổi % (một lần), phí cố định một lần (hồ sơ, bảo hiểm), phí hằng kỳ, phí tất toán trước hạn.
- App tính lịch từng kỳ (gốc, lãi, phí), tổng lãi, tổng phí, tổng phải trả, **lãi suất thực tế gồm phí** (IRR quy năm), kỳ tới và kỳ quá hạn, ước tính tất toán trước hạn. Lịch trả đưa vào dự báo hạng mục "Trả góp".
- Khoản trả góp cũ (không có hình thức, lãi, phí) giữ nguyên cách tính như file Excel.

### Tự đăng xuất
- Sau 45 phút không chạm, gõ phím hay cuộn, app tự lưu nốt thay đổi đang chờ rồi đăng xuất (thu hồi phiên trên máy chủ). Mở lại app sau hơn 45 phút cũng phải đăng nhập lại trước khi thấy dữ liệu.

### Sổ tiết kiệm ngân hàng (bản 1.4 – cần Apps Script 1.4.0)
- Tài sản & nợ → **Tiết kiệm**: từng sổ với ngân hàng, tiền gốc, ngày gửi, kỳ hạn, lãi suất, cách nhận lãi (cuối kỳ / hằng tháng), khi đáo hạn (tái tục gốc + lãi / tái tục gốc, rút lãi / tất toán), tài khoản giữ sổ và tài khoản nhận tiền, lãi rút trước hạn.
- Lãi = gốc × lãi suất năm × số ngày thực tế / 365. App hiện lãi dự thu đến hôm nay, ngày đáo hạn, lịch nhận lãi và gốc 12 tháng tới.
- Hạng mục **Tiền lãi** (quy tắc tự động) lấy theo lịch đáo hạn thật của các sổ, cộng phần số dư không kỳ hạn × lãi suất của tài khoản tiết kiệm. Dự báo số dư tài khoản tính cả lãi nhập gốc và tiền tất toán chuyển về.
- Khi đến hạn, Tổng quan và tab Tiết kiệm hiện nhắc; bấm **Xác nhận** để app ghi giao dịch tiền lãi và chuyển tiền tất toán (mã giao dịch cố định, không ghi trùng), cập nhật sổ (tái tục hoặc đóng). Tất toán trước hạn gợi ý lãi không kỳ hạn, sửa được theo số ngân hàng trả.
- Dữ liệu ở sheet `Deposits` (tự tạo khi Apps Script 1.4.0 chạy lần đầu). Với Apps Script cũ, tab Tiết kiệm báo chưa hỗ trợ.

### Các điểm khác với file Excel (có chủ đích)
1. **Khoản đầu tư bị trừ hai lần trong file gốc.** Dòng “Tổng thay đổi số dư” của sheet Ngân sách cộng lại các khoản chuyển nội bộ (gửi tiết kiệm, trả thẻ, trả góp, ví trả sau) nhưng quên khoản *Đầu tư (vàng, cổ phiếu)*, trong khi tài khoản vàng vẫn được cộng khoản này → tài khoản chính bị trừ 2 lần (≈ 29,8 tr ngân sách và 26,5 tr dự báo trên 16 tháng của dữ liệu mẫu). App mặc định đã sửa; muốn ra đúng số Excel gốc: Thiết lập → *Cách phân bổ khoản đầu tư* → tắt.
2. **Trả góp** nhập theo *số kỳ đã trả* thay cho lưới đánh dấu từng kỳ; số còn lại, trả góp tháng này và lịch dự báo tính như Excel.
3. Các ô Excel được nhập tay riêng cho tháng hiện tại (thu hết công nợ, trả hết thẻ…) thành **quy tắc dự báo** của hạng mục, tự chạy theo tháng báo cáo mỗi tháng.
4. Kỳ kế hoạch, số tháng, tài khoản, danh mục đều cấu hình được (Excel cố định 16 tháng từ T9/2026).

---

## 4. Dữ liệu trên Google Sheet

Mỗi bảng là một sheet; dòng 1 là tên cột (không đổi tên), cột `user_id` và `updated_at` do app ghi. Sheet **Hướng dẫn** trong file mẫu mô tả từng cột kèm ví dụ.

| Sheet | Nội dung |
|---|---|
| Users, Sessions | Tài khoản đăng nhập (mật khẩu băm SHA-256 + salt), phiên 30 ngày |
| Accounts, Categories, Settings, InflationCoef | Thiết lập |
| Transactions | Nhật ký giao dịch |
| Budget, Forecast | Ngân sách và dự báo LE nhập tay |
| IncomePlan, PlanMonthly, InsuranceHistory, LongTerm | Kế hoạch |
| Deposits | Sổ tiết kiệm |
| Installments, Instruments, Prices, Trades | Tài sản & nợ (Instruments có thêm `kind`, `auto_price`; Trades có thêm `cash_account`) |
| MarketPrices, MarketHistory | Giá thị trường dùng chung (Apps Script tự ghi mỗi ngày) |

Ghi dữ liệu: app cập nhật ngay trên máy rồi đồng bộ lên Google Sheet ở nền (chấm tròn góc phải: xanh = đã lưu, vàng = đang lưu, đỏ = lỗi, chạm để thử lại). Nếu mất mạng, thay đổi được giữ lại và gửi khi có mạng. Nếu máy chủ từ chối cùng một thay đổi 3 lần, app bỏ qua thay đổi đó (có thông báo) và tải lại dữ liệu để không chặn các thay đổi khác. Mở lại app sau hơn 5 phút sẽ tự tải dữ liệu mới (khi dùng trên nhiều thiết bị). Đăng xuất sẽ xóa dữ liệu lưu tạm trên máy.

**Bảo mật:** chỉ chia sẻ link web app; không chia sẻ file Google Sheet. Web App chạy với quyền của bạn nên người dùng không cần tài khoản Google. Đăng nhập sai 10 lần bị khóa 15 phút.

---

## 5. Bảo mật

**Các lớp bảo vệ có sẵn**

| Mối đe dọa | Cách chặn |
|---|---|
| Biết link Apps Script rồi gọi thẳng | Link chỉ nằm trong biến `GAS_URL` trên Vercel; thêm khoá `GAS_KEY` (Vercel) = `API_KEY` (Script Properties) – thiếu khoá Apps Script trả `FORBIDDEN` |
| Chèn công thức vào Google Sheet (`=IMPORTXML(...)`, `=Users!D2`…) để lấy trộm dữ liệu | Mọi chữ người dùng nhập được lưu dạng văn bản thuần (thêm dấu `'`), kể cả khi Sheet ghi lại dòng của người khác |
| Đọc/sửa dữ liệu của tài khoản khác | Mỗi dòng gắn `user_id` lấy từ phiên đăng nhập phía máy chủ, không tin dữ liệu trình duyệt gửi; không ghi được bảng Users/Sessions/MarketPrices |
| Lộ file Sheet | Phiên đăng nhập chỉ lưu mã băm SHA-256; mật khẩu băm HMAC-SHA256 1.000 vòng với khoá `PEPPER` chỉ nằm trong Script Properties |
| Dò mật khẩu | Khoá 15 phút sau 10 lần sai / email; tối đa 20 lần đăng nhập-đăng ký / 10 phút / IP; tối đa 10 tài khoản mới / giờ |
| Làm đầy Sheet / quá tải | Yêu cầu ≤ 3 MB, ≤ 40 thao tác, ≤ 5.000 dòng / lần, ≤ 30.000 dòng / bảng / người, ô chữ ≤ 2.000 ký tự |
| Mã độc chèn vào trang (XSS), nhúng trang vào web khác | Mọi dữ liệu hiển thị đều được escape; Content-Security-Policy chỉ cho chạy script của chính trang; chặn iframe; proxy chỉ nhận Origin của trang |
| Đổi mật khẩu khi nghi lộ | Đổi mật khẩu sẽ đăng xuất mọi thiết bị khác |
| Quên mật khẩu bị lợi dụng để dò email / spam | Trả lời giống nhau với mọi email; giới hạn tần suất; mã băm, 30 phút, 5 lần thử, dùng 1 lần |

**Quên mật khẩu**
- Màn hình Đăng nhập → *Quên mật khẩu?* → nhập email → Apps Script gửi **mã tạm 10 ký tự** (hiệu lực 30 phút, dùng 1 lần) từ Gmail của chủ Google Sheet (giới hạn Gmail thường: 100 email/ngày).
- Nhập mã vào ô mật khẩu để đăng nhập → app **bắt buộc đặt mật khẩu mới** (chưa đặt thì không đọc/ghi được dữ liệu, kể cả tải lại trang) → mật khẩu mới được lưu, mật khẩu cũ và mã tạm hết hiệu lực, các thiết bị khác bị đăng xuất.
- Chống lạm dụng: luôn trả lời giống nhau dù email có đăng ký hay không; mỗi email cách nhau ≥ 1 phút, tối đa 5 mã/giờ, toàn hệ thống 50 mã/giờ; đoán sai mã 5 lần là mã bị huỷ; mã chỉ lưu dạng băm trong bộ nhớ đệm của Apps Script.
- Lần đầu cập nhật lên bản 1.3: chạy lại hàm `setup` để cấp quyền **gửi email**.

**Việc chủ ứng dụng cần làm**
1. Google Sheet: **Chia sẻ → Quyền truy cập chung → Bị hạn chế**. Không chia sẻ link Sheet/Apps Script cho ai.
2. Apps Script → ⚙️ Cài đặt dự án → **Thuộc tính tập lệnh**: thêm `API_KEY` = giá trị `GAS_KEY` trên Vercel. Sau khi tạo xong tài khoản cho người dùng, thêm `ALLOW_REGISTER` = `false` để đóng đăng ký.
3. Bật xác minh 2 bước cho Google, GitHub, Vercel, Cloudflare, Hostinger.
4. Định kỳ **Thêm → Thiết lập → Xuất sao lưu**; Google Sheet còn có *Lịch sử phiên bản* để khôi phục.
5. Xoá các bản triển khai Apps Script cũ không dùng (Triển khai → Quản lý các bản triển khai → Lưu trữ).

## 6. Kiểm thử
```bash
node tests/engine.test.js   # đối chiếu số liệu với Excel
node tests/gas.test.js      # backend Code.gs trên Google Sheet giả lập: đăng ký, đăng nhập, phân quyền theo user, lưu/xóa,
                            # lấy giá USD/vàng/cổ phiếu (dữ liệu giả lập), nguồn dự phòng, chống ghi trùng, giới hạn tần suất,
                            # bảo mật: chèn công thức, khoá API, băm phiên/mật khẩu, giới hạn, xoá tài khoản
node tests/proxy.test.js    # proxy Vercel: ẩn link, Origin, hành động hợp lệ, kích thước, giới hạn tần suất
```
Yêu cầu Node 18 trở lên. Không có thư viện phụ thuộc.
