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

Sheet mặc định: [3G - Telesale](https://docs.google.com/spreadsheets/d/1oLpX5lIZm5io0GCDDOqIpH1zlz01o5B7_xwKHY3piZ0/edit?gid=629261745#gid=629261745)

- Spreadsheet ID: `1oLpX5lIZm5io0GCDDOqIpH1zlz01o5B7_xwKHY3piZ0`
- Tab: `Thông tin sản phẩm ` (có khoảng trắng ở cuối)
- gid: `629261745`

Ứng dụng tải tab mặc định bằng `gid=629261745` để vẫn đúng tab nếu tên bị cắt khoảng trắng hoặc đổi tên. Trong **Đổi Sheet** vẫn có thể nhập tên tab hoặc gid.

Cột hàng 1:

1. `Sản phẩm`
2. `Nhóm tình huống`
3. `Câu hỏi / Tình huống khách`
4. `Câu trả lời mẫu`
5. `Ghi chú / Từ khóa`

Để dữ liệu tự đồng bộ, mở Sheet → **Chia sẻ** → **Bất kỳ ai có đường liên kết** → **Người xem**.

Nếu Sheet chưa công khai, ứng dụng dùng 10 câu hỏi mẫu và hiện hướng dẫn mở quyền xem.

API: `GET /api/qa?sheetId=...&gid=...` hoặc `GET /api/qa?sheetId=...&sheet=...`  
Thêm `refresh=1` để bỏ cache và tải lại Sheet ngay.

## Tìm kiếm nhanh khi đang nghe máy

- Gõ mã sản phẩm như `tq85 bình nào` hoặc `tq87 sang` để kết quả đúng sản phẩm lên đầu.
- Có thể gõ câu tự nhiên, viết tắt và lời nói trên hotline: `đuôi đèn`, `tq87 bao nhiêu`, `ship hà nội mấy ngày`, `khách sợ lừa`, `ck vib`, `hủy đơn`.
- Tìm kiếm chuẩn hóa `wi-fi`/`wi fi` thành `wifi`, hiểu cụm như `sợ lừa` khác `có số`, và vẫn trả kết quả khi câu có từ đệm như `đi`, `kêu`, `nhé`.
- Chip tìm nhanh nằm ngay dưới ô tìm kiếm. Kết quả số 1 được gắn nhãn **#1 Khớp nhất**.
- Trên điện thoại, ô tìm kiếm dính trên cùng, bộ lọc tình huống thu gọn, và nút copy câu trả lời rộng để bấm một tay khi đang nghe máy.

## Phím tắt

- `/` : focus ô tìm kiếm
- `Esc` : xóa từ khóa tìm kiếm
