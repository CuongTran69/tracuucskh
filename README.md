# Kho Tra Cứu CSKH Nhanh

Ứng dụng nội bộ giúp đội CSKH tìm câu trả lời mẫu ngay khi đang nghe máy hoặc chat. Tìm kiếm tiếng Việt không phân biệt dấu, hiểu từ đệm / viết tắt / lỗi gõ nhẹ, xếp hạng theo độ khớp, lọc theo sản phẩm / nhóm tình huống, và copy câu trả lời bằng một lần bấm.

## Chạy local

```bash
npm start
```

Mở [http://127.0.0.1:3000](http://127.0.0.1:3000).

## Deploy Cloudflare Workers & Pages

Không cần server riêng.

### Cách 1: Cloudflare Workers (Workers Builds — mặc định khi Import Git trên Workers & Pages)

1. Đưa repo lên GitHub, vào Cloudflare Dashboard → **Workers & Pages** → **Create** → **Import a repository**.
2. Cấu hình:
   - **Project name:** `tracuucskh` (khớp `name` trong `wrangler.toml`)
   - **Build command:** để trống
   - **Deploy command:** `npx wrangler deploy`
3. Deploy. Cloudflare dùng `wrangler.toml` để phục vụ static assets từ `public/` và chạy `worker.js` cho `/api/qa` và `/api/health`.

Chạy thử Workers local:

```bash
npm run cf:dev
```

### Cách 2: Cloudflare Pages (classic Pages)

1. Vào **Workers & Pages** → chọn mục **Pages** → **Connect to Git**.
2. Cấu hình:
   - **Build command:** để trống (hoặc `exit 0`)
   - **Build output directory:** `public`
3. Deploy. Cloudflare Pages sẽ chạy `functions/api/qa.js` tại `/api/qa`.

Nếu host chỉ phục vụ file tĩnh, trình duyệt sẽ tự tải CSV Google Sheet công khai.

## Đồng bộ Google Sheet

Sheet mặc định: [CSKH - Public](https://docs.google.com/spreadsheets/d/1tO8PTzZNT3m_O0NSeQmn97a64wXV2dPrkMSa4Y5bLXo/edit?gid=0#gid=0)

- Spreadsheet ID: `1tO8PTzZNT3m_O0NSeQmn97a64wXV2dPrkMSa4Y5bLXo`
- gid: `0`

Ứng dụng tải tab mặc định bằng `gid=0` để vẫn đúng tab nếu đổi tên tab. Cấu hình Sheet mặc định nằm trong `public/fallback.js`.

Cột hàng 1:

1. `Sản phẩm`
2. `Nhóm tình huống`
3. `Câu hỏi / Tình huống khách`
4. `Câu trả lời mẫu`
5. `Ghi chú / Từ khóa`

Để dữ liệu tự đồng bộ, mở Sheet → **Chia sẻ** → **Bất kỳ ai có đường liên kết** → **Người xem**.

### Khi Sheet lỗi hoặc mất mạng

Ứng dụng không thay dữ liệu thật bằng câu mẫu. Nó so giờ của các bản sau, dùng bản mới nhất và ghi rõ giờ của bản lưu:

1. Bản tốt gần nhất ở máy chủ (bộ nhớ và cache của Cloudflare). Cache của Cloudflare chỉ hoạt động trên tên miền riêng hoặc Pages, không hoạt động trên địa chỉ `*.workers.dev`.
2. Bản lưu trong trình duyệt của nhân viên (`localStorage`).
3. `public/snapshot.json` đi kèm ứng dụng.

10 câu mẫu trong `public/fallback.js` chỉ hiện khi không có bản nào ở trên. Ứng dụng tự thử lại mỗi phút và khi có mạng trở lại.

Cập nhật bản đi kèm khi Sheet đang chạy tốt, rồi commit file:

```bash
npm run snapshot
```

Lệnh này không ghi đè nếu Sheet đang lỗi hoặc mất hơn 20% số dòng. Câu nào có số tài khoản hoặc số điện thoại được thay bằng lời nhắc hỏi quản lý, vì file này nằm trong lịch sử git.

Sheet bị coi là lỗi khi hơn 5% số dòng có ô lỗi công thức hoặc hơn 20% số dòng thiếu câu trả lời. Dưới mức đó, ứng dụng chỉ ẩn các dòng có ô lỗi.

API: `GET /api/qa?sheetId=...&gid=...` hoặc `GET /api/qa?sheetId=...&sheet=...`  
Thêm `refresh=1` để bỏ cache và tải lại Sheet ngay.

## Tìm kiếm nhanh khi đang nghe máy

- Có 3 chế độ tra cứu: **Thông số SP** (tóm tắt gạch đầu dòng 9 mục theo từng mã, lọc bỏ câu văn rườm rà để sale đọc nhanh khi nghe máy), **Kịch bản CSKH** (câu trả lời mẫu để copy gửi khách), và **Tất cả**.
- Hỗ trợ mọi mã sản phẩm trên Sheet (`TQ90–TQ96`, `TTHL_89K`, `TQ87`, `TQ13`, `TQ81`, `TQ85`, `TQ56`, cũng như mã mới tự động thêm sau này).
- Có thể gõ câu tự nhiên, mã model, viết tắt và lỗi gõ nhẹ: `tq93 pin`, `k6607`, `tthl`, `j&t`, `sac type c`, `van nguoc`, `dau nong`, `day reset wifi`, `khach sợ lừa`, `ck vib`, `hủy đơn`.
- Khi tra thuộc tính trong **Thông số SP** (như `tq93 j&t`, `tq87 nhua gi`, `12v 24v`), các mục khớp sẽ tự nổi bật và đẩy lên đầu thẻ; các mục **Loại trừ** được tách riêng để tránh tư vấn nhầm.
- Chip tìm nhanh nằm ngay dưới ô tìm kiếm. Kết quả số 1 được gắn nhãn **#1 Khớp nhất**.
- Trên điện thoại, ô tìm kiếm dính trên cùng, bộ lọc thu gọn, và nút copy rộng để bấm một tay khi đang nghe máy.

## Phím tắt

- `/` : focus ô tìm kiếm
- `Esc` : xóa từ khóa tìm kiếm
