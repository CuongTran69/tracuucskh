import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv, rowsToItems, looksLikeHtml, looksLikeCsv } from "../lib/csv.js";
import { FALLBACK_ITEMS } from "../lib/fallback.js";

test("parses quoted commas, escaped quotes, and multiline cells", () => {
  const csv = [
    'Sản phẩm,Nhóm tình huống,Câu hỏi / Tình huống khách,Câu trả lời mẫu,Ghi chú / Từ khóa',
    '"TQ87 - Đèn lồng LED","Báo giá & Combo","Giá bao nhiêu?","Dạ 1 đèn 89k, 2 đèn 179k ạ.","gia, combo"',
    '"Chung","Giao hàng","Hỏi nhiều dòng","Dòng 1\nDòng 2 với ""ngoặc""","ghi chu"',
  ].join("\n");

  const rows = parseCsv(csv);
  assert.equal(rows.length, 3);
  assert.equal(rows[1][3], "Dạ 1 đèn 89k, 2 đèn 179k ạ.");
  assert.equal(rows[2][3], 'Dòng 1\nDòng 2 với "ngoặc"');

  const items = rowsToItems(rows);
  assert.equal(items.length, 2);
  assert.equal(items[0].notes, "gia, combo");
  assert.match(items[1].answer, /Dòng 2/);
});

test("detects Google sign-in HTML instead of CSV", () => {
  const html = "<!DOCTYPE html><html><body>Sign in accounts.google.com</body></html>";
  assert.equal(looksLikeHtml(html), true);
  assert.equal(looksLikeCsv(html), false);
});

test("maps the current Sheet headers and skips the header row", () => {
  const csv = [
    "Sản phẩm / Chủ đề,Nhóm câu hỏi,Khách hỏi gì / Gặp tình huống gì?,Câu trả lời mẫu (đọc hoặc copy gửi khách),Lưu ý cho nhân viên",
    "TQ85 - Lưới cắm hoa,Thông số & Cách dùng,Dùng bình nào?,Dạ hợp bình miệng loe ạ.,binh mieng loe",
  ].join("\n");
  const items = rowsToItems(parseCsv(csv));
  assert.equal(items.length, 1);
  assert.equal(items[0].product, "TQ85 - Lưới cắm hoa");
  assert.equal(items[0].question, "Dùng bình nào?");
  assert.equal(items[0].notes, "binh mieng loe");
});

test("fallback sample has exactly 10 rows", () => {
  assert.equal(FALLBACK_ITEMS.length, 10);
  assert.equal(FALLBACK_ITEMS[0].product, "TQ87 - Đèn lồng LED");
  assert.equal(FALLBACK_ITEMS[9].notes, "sai dia chi, giao lai, shipper, that lac");
});
