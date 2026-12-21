import test from "node:test";
import assert from "node:assert/strict";
import { loadQaData } from "../lib/sheets.js";
import { searchItems } from "../public/search.js";

const HOTLINE_CASES = [
  ["den long co duoi ko", /TQ87/i, /đui/i],
  ["duoi den", /TQ87/i, /đui/i],
  ["tq87 bao nhieu", /TQ87/i, /giá/i],
  ["den long co chinh sang dc ko", /TQ87/i, /xoay|sáng/i],
  ["tau dong nang bn", /TQ13/i, /cân nặng|nặng/i],
  ["zippo", /TQ13/i, /Zippo/i],
  ["kich song wifi dc k", /TQ81/i, /Wi-Fi|full sóng/i],
  ["song yeu co full ko", /TQ81/i, /Wi-Fi|full sóng/i],
  ["binh mieng nho", /TQ85/i, /bình nào/i],
  ["luoi cam hoa co tang binh ko", /TQ85/i, /bình nào|kèm lọ/i],
  ["xit nhua gia", /TQ56/i, /giá/i],
  ["tq56", /TQ56/i, /giá|xịt/i],
  ["ship bn ngay", /chung/i, /bao lâu nhận hàng/i],
  ["ship ha noi may ngay", /chung/i, /bao lâu nhận hàng/i],
  ["dc kiem hang ko", /chung/i, /bao lâu nhận hàng|kiểm hàng/i],
  ["doi tra may ngay", /chung/i, /đổi trả|bảo hành/i],
  ["giam ship di", /chung/i, /giảm phí ship|miễn/i],
  ["bot ship", /chung/i, /giảm phí ship|miễn/i],
  ["stk", /chung/i, /chuyển khoản|STK/i],
  ["khach keu lua dao", /chung|Telesale/i, /sợ lừa|quảng cáo sai|không hiệu quả/i],
  ["hang bi vo", /chung/i, /báo lỗi/i],
  ["giao sai dia chi", /chung/i, /giao nhầm|địa chỉ/i],
  ["hen giao lai", /chung/i, /hẹn lại/i],
  ["don cu dau roi", /chung/i, /đơn cũ/i],
  ["khach dang ban", /Telesale/i, /đang bận/i],
  ["khach ko co nhu cau", /Telesale/i, /không có nhu cầu/i],
  ["hoi vo da", /Telesale/i, /vợ/i],
  ["hoi chong", /Telesale/i, /chồng/i],
  ["de suy nghi", /Telesale/i, /suy nghĩ/i],
  ["ben kia re hon", /Telesale/i, /bên kia|rẻ hơn/i],
  ["sao co so dt", /Telesale/i, /có số/i],
  ["khach so lua", /Telesale|chung/i, /sợ lừa|không hiệu quả/i],
  ["giao cham qua", /Telesale/i, /giao chậm/i],
  ["khach huy don", /Telesale/i, /hủy đơn|bom hàng/i],
  ["mua 2 cai fs ko", /TQ87|TQ81|Telesale|chung/i, /giá|miễn ship|freeship|giảm/i],
  ["den lg gia", /TQ87/i, /giá/i],
  ["chuyen khoang", /chung/i, /chuyển khoản/i],
  ["khach che mac", /Telesale/i, /chê giá|đắt/i],
  ["kich sog", /TQ81/i, /kích sóng|Wi-Fi|dán/i],
];

test("live hotline stress queries rank the intended card first", async () => {
  const payload = await loadQaData({ bypassCache: true });
  assert.equal(payload.source, "sheet");
  assert.ok(payload.items.length >= 59);

  let passed = 0;
  for (const [query, productRe, questionRe] of HOTLINE_CASES) {
    const ranked = searchItems(payload.items, query);
    assert.ok(ranked.length > 0, `${query} returned 0 results`);
    const top = ranked[0];
    assert.match(top.product, productRe, `${query} ranked ${top.product} | ${top.question}`);
    assert.match(top.question, questionRe, `${query} ranked ${top.product} | ${top.question}`);
    if (query === "khach so lua" || query === "khach keu lua dao") {
      assert.doesNotMatch(top.question, /có số/i, `${query} must not rank the phone-number card first`);
    }
    passed += 1;
  }

  assert.equal(passed, 39);
  assert.equal(HOTLINE_CASES.length, 39);
});

test("new live Sheet scenarios rank the intended card first", async () => {
  const payload = await loadQaData({ bypassCache: true });
  assert.equal(payload.source, "sheet");
  assert.ok(payload.items.length >= 59);

  const top = (query) => searchItems(payload.items, query)[0];
  assert.match(top("mua si").question, /mua sỉ/i);
  assert.match(top("thieu hang").question, /thiếu món/i);
  assert.match(top("nham so").question, /nhầm số/i);
  assert.match(top("tha like").question, /Like/i);
  assert.match(top("dia chi shop").question, /địa chỉ shop/i);
});
