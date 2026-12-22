import test from "node:test";
import assert from "node:assert/strict";
import { SNAPSHOT } from "../test-support/sheet.js";
import { buildProductSpecs } from "../lib/specs.js";
import { productGroup, searchItems, searchSpecs } from "../public/search.js";

const GENERAL = new Set(["chung", "telesale", "other"]);

const row = (id, product, category, question, answer, notes = "") => ({ id, product, category, question, answer, notes });
const ITEMS = [
  row("lamp-size", "TQ87 - Đèn lồng LED", "Thông số & Cách dùng", "Kích thước, loại đui & có kèm đui không?", "Dạ đèn nhựa PVC cao 20cm, lắp đui xoáy E27 ạ."),
  row("lamp-price", "TQ87 - Đèn lồng LED", "Giá & Combo", "Giá & phí ship đèn lồng LED?", "1 đèn: 89k + 30k ship. 2 đèn: 179k (miễn ship)."),
  row("lamp-photo", "TQ87 - Đèn lồng LED", "Ảnh / Video thật", "Xin xem ảnh thật / video đèn", "Dạ em gửi ảnh ạ. Nhận hàng anh/chị cứ mở ra kiểm tra.", "Gõ /tq87anhthat"),
  row("laser", "TQ93 - Đèn pin laser zoom K6607", "Giá & Combo", "8. Giá bán, combo & phí ship?", "K6607 giá 139k."),
  row("kit-info", "TQ90 - Bộ sửa kính mắt mini", "Thông số & Cách dùng", "1. Thông tin & Chất liệu sản phẩm?", "Đệm mũi silicon/nhựa, nặng khoảng 90g/bộ.", "Chất liệu: silicon."),
  row("kit-use", "TQ90 - Bộ sửa kính mắt mini", "Thông số & Cách dùng", "5. Công năng & trường hợp dùng được / không dùng được?", "Dùng thay ốc kính."),
  row("truck", "TQ96 - Đèn LED viền xe tải 70 bóng", "Thông số & Cách dùng", "5. Công năng & trường hợp dùng được / không dùng được?", "Gắn viền xe tải."),
  row("timer", "TQ92 - Đồng hồ hẹn giờ cơ 60p", "Thông số & Cách dùng", "4. Chế độ / Tính năng nổi bật?", "Hẹn giờ tối đa 60 phút, không cần pin."),
  row("pipe", "TTHL_89K - Tẩu hồ lô đồng thau", "Thông số & Cách dùng", "3. Màu sắc / Mẫu mã sản phẩm?", "Màu đồng, chạm khắc hoa văn."),
  row("truck-info", "TQ96 - Đèn LED viền xe tải 70 bóng", "Thông số & Cách dùng", "1. Thông tin & Chất liệu sản phẩm?", "Nhựa dẻo, nặng khoảng 140g."),
  row("ping", "Quy định chung", "Xử lý & Giữ đơn", "Khách chỉ nhắn chấm / quan tâm", "Dạ anh/chị cần tư vấn mẫu nào ạ?"),
  row("ship", "Quy định chung", "Giao hàng & Kiểm hàng", "Bao lâu nhận hàng? Có được kiểm hàng không?", "Miền Bắc 1–2 ngày."),
  row("ship-fee", "Quy định chung", "Giá & Phí ship", "Khách xin miễn / giảm phí ship", "Dạ phí ship 30k ạ."),
  row("pricey", "Kịch bản Telesale", "Phản đối về giá", "Khách chê giá đắt / cao", "Dạ giá đã gồm kiểm hàng ạ."),
  row("return", "Quy định chung", "Đổi trả & Thanh toán", "Chính sách đổi trả & bảo hành?", "Đổi trả trong 7 ngày."),
];
const ids = (query) => searchItems(ITEMS, query).map((item) => item.id);

test("a typed product code never returns another product", () => {
  assert.equal(ids("tq87 chat lieu")[0], "lamp-size");
  for (const query of ["tq87 chat lieu", "TQ87 chất liệu", "tq87 pin", "tq87 xe tai", "den long chat lieu"]) {
    const found = searchItems(ITEMS, query);
    assert.ok(found.length > 0, query);
    assert.ok(found.every((item) => item.product.startsWith("TQ87")), `${query}: ${ids(query)}`);
  }
  assert.deepEqual(searchSpecs(buildProductSpecs(ITEMS), "tq90 xe tai").map((r) => r.spec.code), ["TQ90"]);
});

test("a code missing from the Sheet returns no product, only shared policy rows", () => {
  for (const query of ["tq89", "tq89 chat lieu", "tq89 xe tai"]) {
    assert.deepEqual(ids(query), [], query);
    assert.deepEqual(searchSpecs(buildProductSpecs(ITEMS), query), [], query);
  }
  assert.equal(ids("tq89 doi tra")[0], "return");
});

test("policy questions with a product code reach the shared answer", () => {
  assert.equal(ids("tq87 ship may ngay")[0], "ship");
  assert.equal(ids("tq87 bao lau nhan")[0], "ship");
  assert.equal(ids("tq87 kiem hang")[0], "ship");
  assert.equal(ids("tq87 che dat")[0], "pricey");
  assert.equal(ids("tq87 mien ship")[0], "lamp-price");
  assert.equal(ids("tq90 nang bao nhieu")[0], "kit-info");
});

test("loose policy keywords never hide the product's own answer", () => {
  assert.equal(ids("tq92 hẹn được bao lâu")[0], "timer");
  assert.equal(ids("tthl chạm khắc gì")[0], "pipe");
  assert.equal(ids("tq96 chuc nang")[0], "truck");
});

test("sloppy or partial codes never fall through to other products", () => {
  for (const query of ["tq87chat lieu", "tq.87 chat lieu", "tq:87 chat lieu", "tq/87 chat lieu", "t q87 chat lieu"]) {
    assert.equal(ids(query)[0], "lamp-size", query);
    assert.ok(searchItems(ITEMS, query).every((item) => item.product.startsWith("TQ87")), query);
  }
  for (const query of ["tq9 chat lieu", "tq87a chat lieu", "tq12345 gia", "tq89 mau gi", "tq89 kich thuoc"]) {
    assert.deepEqual(ids(query), [], query);
  }
  assert.equal(ids("tq89 bao hanh may thang")[0], "return");
});

test("a filtered list still resolves codes against the full catalog", () => {
  const policies = ITEMS.filter((item) => item.category === "Đổi trả & Thanh toán");
  assert.deepEqual(searchItems(policies, "tq90 bao hanh may thang", ITEMS).map((i) => i.id), ["return"]);
  const lamps = ITEMS.filter((item) => item.product.startsWith("TQ87"));
  assert.deepEqual(searchItems(lamps, "tq90 chat lieu", ITEMS), []);
});

test("a filter hiding the product does not turn its model number into free text", () => {
  const objections = ITEMS.filter((item) => item.category === "Phản đối về giá");
  assert.deepEqual(searchItems(objections, "k6607 gia", ITEMS), []);
});

test("price asked together with a policy returns both answers, price first", () => {
  assert.deepEqual(ids("tq87 gia bao nhieu ship may ngay"), ["lamp-price", "ship"]);
  assert.deepEqual(ids("tq87 gia bao nhieu bao hanh may thang"), ["lamp-price", "return"]);
  assert.deepEqual(ids("tq87 ship may ngay"), ["ship"]);
});

test("shortcuts, shipping cost of unknown codes and \"tq\" as plain text", () => {
  assert.deepEqual(ids("/tq87anhthat"), ["lamp-photo"]);
  assert.equal(ids("tq89 phi ship bao nhieu")[0], "ship-fee");
  assert.deepEqual(ids("tq89 gia bao nhieu"), []);
  for (const query of ["tq89 ship bn", "tq89 gia ship", "tq89 tien ship", "tq89 gia va phi ship", "tq89 phi ship ha noi"]) {
    assert.equal(ids(query)[0], "ship-fee", query);
  }
  for (const query of ["tq 9 gia", "gia tq 9", "chat lieu tq 9"]) assert.deepEqual(ids(query), [], query);
  assert.ok(ids("sua kinh tq 1 bo").includes("kit-info"));
});

test("every product code stays locked across common attributes", () => {
  const { items } = SNAPSHOT;
  const specs = buildProductSpecs(items);
  const attributes = [
    "", "chat lieu", "nhua gi", "kich thuoc", "size", "nang bao nhieu", "mau gi", "pin", "sac type c", "chong nuoc",
    "cach dung", "ve sinh", "bao quan", "phu kien", "co kem gi", "gia", "combo", "luu y", "bao hanh", "ship may ngay",
    "mien ship", "kiem hang", "chuyen khoan", "so lua", "che dat", "huy don", "anh that", "video", "wifi", "xe tai",
  ];
  for (const spec of specs.filter((entry) => entry.code)) {
    const group = productGroup(spec.product);
    for (const attribute of attributes) {
      const query = `${spec.code} ${attribute}`.trim();
      const found = searchItems(items, query);
      assert.ok(found.length > 0, `"${query}" returned 0 results`);
      const wrong = found.find((item) => productGroup(item.product) !== group && !GENERAL.has(productGroup(item.product)));
      assert.equal(wrong, undefined, `"${query}" returned ${wrong?.product}`);
      assert.deepEqual(searchSpecs(specs, query).map((r) => r.spec.code), [spec.code], query);
    }
  }
});
