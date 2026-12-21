import test from "node:test";
import assert from "node:assert/strict";
import { loadQaData } from "../lib/sheets.js";
import { searchItems } from "../public/search.js";

function rank(items, query) {
  return searchItems(items, query);
}

test("smart search ranks live CSKH questions for hotline queries", async () => {
  const payload = await loadQaData({ bypassCache: true });
  assert.equal(payload.source, "sheet");
  assert.ok(payload.items.length >= 59);

  const products = payload.items.map((item) => item.product);
  for (const needle of ["TQ87", "TQ13", "TQ81", "TQ85", "TQ56", "chung", "Telesale"]) {
    assert.equal(
      products.some((product) => product.toLowerCase().includes(needle.toLowerCase())),
      true,
    );
  }

  const top = (query) => rank(payload.items, query)[0];

  assert.match(top("tq85 binh nao").question, /bình nào/i);
  assert.equal(top("tq85 binh nao").product.startsWith("TQ85"), true);
  assert.equal(
    rank(payload.items, "tq85").every((item) => item.product.startsWith("TQ85")),
    true,
  );
  assert.equal(
    rank(payload.items, "tq85 gia").every((item) => item.product.startsWith("TQ85")),
    true,
  );

  assert.match(top("tq85 gia").question, /giá/i);
  assert.equal(top("tq85 gia").product.startsWith("TQ85"), true);

  assert.match(top("tq87 sang").question, /độ sáng|tự xoay|chỉnh sáng/i);
  assert.equal(top("tq87 sang").product.startsWith("TQ87"), true);

  assert.match(top("khach che dat qua").question, /chê giá|đắt/i);
  assert.match(top("ck vib").question, /chuyển khoản/i);
  assert.match(top("den long co tu xoay ko").question, /tự xoay/i);
  assert.match(top("gui zalo").question, /Zalo/i);
  assert.match(top("huy don").question, /hủy đơn/i);
  assert.match(top("bom hang").question, /hủy đơn|bom hàng/i);

  assert.match(top("freesip").notes + top("freesip").question, /freeship|miễn ship|phí ship/i);
  assert.match(top("zallo").question, /Zalo/i);
  assert.equal(top("luoi cam hoa dung binh nao").product.startsWith("TQ85"), true);
});
