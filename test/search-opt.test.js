import test from "node:test";
import assert from "node:assert/strict";
import { loadQaData } from "../lib/sheets.js";
import { highlightHtml, productGroup, searchItems } from "../public/search.js";

test("optimized search handles shorthand, ambiguous stopwords, and natural hotline queries", async () => {
  const payload = await loadQaData({ bypassCache: true });
  assert.equal(payload.source, "sheet");
  const { items } = payload;

  const cases = [
    ["cho xem anh", /ảnh thật \/ video/i],
    ["cho xem anh den", /ảnh thật \/ video/i],
    ["video den long", /ảnh thật \/ video/i],
    ["tq 87 gia", /Giá & phí ship đèn lồng/i],
    ["nham hop cai bo", /nhầm "1 hộp/i],
    ["ban 1 chai ko", /Giá xịt phục hồi/i],
    ["xit nhua 200 ml", /Giá xịt phục hồi/i],
    ["ship ha noi", /Bao lâu nhận hàng/i],
    ["ship hn", /Bao lâu nhận hàng/i],
    ["check hang", /Bao lâu nhận hàng/i],
    ["cho xem hang", /kiểm hàng/i],
    ["bh bao lau", /Chính sách đổi trả/i],
    ["so tai khoan", /chuyển khoản/i],
    ["xin qua", /giảm giá \/ freeship \/ quà/i],
    ["mua 1 cai co mien ship", /Mua 1 cái có được miễn ship/i],
    ["doi ngay nhan", /hẹn lại ngày nhận/i],
    ["gui zl", /Zalo/i],
    ["sao biet so", /sao có số/i],
    ["tai sao co so", /sao có số/i],
    ["vo nghe may", /Người nhà nghe máy/i],
    ["ko nghe may", /đơn tồn|chưa nghe máy/i],
    ["doi dc", /đổi địa chỉ/i],
    ["het tien", /chưa có lương/i],
    ["ib", /nhắn chấm|quan tâm/i],
    [".", /nhắn chấm|quan tâm/i],
    ["chi gui sdt", /chỉ gửi mỗi SĐT/i],
    ["thieu sdt", /chỉ gửi địa chỉ/i],
    ["xac nhan don", /xác nhận chốt đơn/i],
    ["tq87 doi tra", /Chính sách đổi trả/i],
    ["tq85 bao lau nhan", /Bao lâu nhận hàng/i],
    ["tq13 kiem hang", /Bao lâu nhận hàng/i],
    ["tq56 stk", /chuyển khoản/i],
    ["tq81 mua 1 cai co mien ship", /Giá miếng dán/i],
  ];

  for (const [query, expected] of cases) {
    const ranked = searchItems(items, query);
    assert.ok(ranked.length > 0, `"${query}" returned 0 results`);
    assert.match(
      ranked[0].question,
      expected,
      `"${query}" ranked "${ranked[0].product} | ${ranked[0].question}"`,
    );
  }
});

test("photo search highlights 'ảnh' without highlighting 'anh/chị'", () => {
  const html = highlightHtml("Dạ em gửi ảnh thật, anh/chị xem nhé", "cho xem anh");
  assert.match(html, /<mark>ảnh thật<\/mark>/);
  assert.doesNotMatch(html, /<mark>anh<\/mark>\/chị/);
});

test("synonym highlights do not create false fuzzy highlights or false product matches", async () => {
  const payload = await loadQaData({ bypassCache: true });
  const tq87Only = payload.items.filter((item) => item.product.startsWith("TQ87"));
  assert.equal(searchItems(tq87Only, "sao co so").length, 0);

  const phoneHtml = highlightHtml("em gọi báo lại thôi ạ", "sao biet so");
  assert.doesNotMatch(phoneHtml, /<mark>thôi<\/mark>/);

  const cancelHtml = highlightHtml("nhỏ hơn nhé", "Hủy đơn");
  assert.doesNotMatch(cancelHtml, /<mark>hơn<\/mark>/);

  const checkHtml = highlightHtml("kiểm tra trước khi trả tiền", "check hang");
  assert.match(checkHtml, /<mark>kiểm tra<\/mark>/);
  assert.doesNotMatch(checkHtml, /<mark>trả<\/mark>/);
});

test("productGroup detects new product codes dynamically", () => {
  assert.equal(productGroup("TQ99 - Đèn ngủ"), "tq99");
  assert.equal(productGroup("TQ87 - Đèn lồng LED"), "tq87");
  assert.equal(productGroup("Kịch bản Telesale"), "telesale");
  assert.equal(productGroup("Quy định chung"), "chung");
});
