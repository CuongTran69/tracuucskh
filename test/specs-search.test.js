import test from "node:test";
import assert from "node:assert/strict";
import { loadQaData } from "../lib/sheets.js";
import { buildProductSpecs, formatSpecPlainText } from "../lib/specs.js";
import { highlightHtml, productGroup, searchItems, searchSpecs } from "../public/search.js";

test("buildProductSpecs extracts all new 9-row products and legacy products cleanly", async () => {
  const payload = await loadQaData({ bypassCache: true });
  assert.equal(payload.source, "sheet");

  const specs = buildProductSpecs(payload.items);
  assert.ok(specs.length >= 13);

  const byCode = new Map(specs.map((s) => [s.code, s]));
  for (const code of ["TQ90", "TQ91", "TQ92", "TQ93", "TQ94", "TQ95", "TQ96", "TTHL_89K"]) {
    const spec = byCode.get(code);
    assert.ok(spec, `Missing spec for ${code}`);
    assert.equal(spec.isUpdatedSchema, true);
    assert.equal(spec.rows.length, 9);
    const plain = formatSpecPlainText(spec);
    assert.doesNotMatch(plain, /^Dạ\s/m);
    assert.doesNotMatch(plain, /để lại sđt/i);
  }

  // Legacy TQ87 keeps all 4 price tiers and does not match 4G as weight on TQ81
  const tq87 = byCode.get("TQ87");
  assert.ok(tq87);
  assert.equal(tq87.isUpdatedSchema, false);
  const tq87Price = tq87.rows.find((r) => r.key === "price")?.lines.join(" ") || "";
  assert.match(tq87Price, /89k/);
  assert.match(tq87Price, /179k/);
  assert.match(tq87Price, /239k/);
  assert.match(tq87Price, /420k/);

  const tq81 = byCode.get("TQ81");
  assert.ok(tq81);
  assert.equal(
    tq81.highlights.some((h) => h.label === "Nặng" && h.value === "4G"),
    false,
  );

  // TTHL_89K extracts exclusions cleanly (no colon edge case on TQ93 as well)
  const tq93 = byCode.get("TQ93");
  assert.ok(tq93.exclusions.some((e) => /đèn đội đầu/i.test(e)));
  assert.equal(
    tq93.exclusions.some((e) => /anh\/chị|nhé/i.test(e)),
    false,
  );
  assert.ok(tq93.badges.some((b) => /J&T/i.test(b.text)));

  const tthl = byCode.get("TTHL_89K");
  assert.ok(tthl.badges.some((b) => /18\+/.test(b.text)));
  assert.ok(tthl.highlights.some((h) => h.label === "KT" && /9\s*cm/i.test(h.value)));
});

test("searchSpecs ranks new and legacy product queries accurately and flags matched slots", async () => {
  const payload = await loadQaData({ bypassCache: true });
  const specs = buildProductSpecs(payload.items);

  const cases = [
    ["tq90", "TQ90", []],
    ["sua kinh", "TQ90", []],
    ["dem mui kinh can", "TQ90", ["info", "usage"]],
    ["tq91", "TQ91", []],
    ["khuon sui cao", "TQ91", []],
    ["ep banh bot loc", "TQ91", []],
    ["dau nong", "TQ91", ["howto", "warnings"]],
    ["tq92", "TQ92", []],
    ["dong ho hen gio", "TQ92", []],
    ["van nguoc", "TQ92", ["howto", "warnings"]],
    ["nam cham", "TQ92", ["features"]],
    ["tq93", "TQ93", []],
    ["k6607", "TQ93", []],
    ["den pin laze", "TQ93", []],
    ["tq93 pin", "TQ93", ["info", "features"]],
    ["j&t", "TQ93", ["warnings"]],
    ["sac type c", "TQ93", ["info", "howto"]],
    ["tq94", "TQ94", []],
    ["day reset wifi", "TQ94", []],
    ["router treo mang", "TQ94", []],
    ["dau dc 12v", "TQ94", ["info", "usage"]],
    ["tq95", "TQ95", []],
    ["vong nhay co chan", "TQ95", []],
    ["nguoi lon choi dc ko", "TQ95", ["usage", "warnings"]],
    ["tq96", "TQ96", []],
    ["den xe tai 70 bong", "TQ96", []],
    ["12v 24v", "TQ96", ["info", "features", "warnings"]],
    ["tthl", "TTHL_89K", []],
    ["tthl_89k", "TTHL_89K", []],
    ["tau ho lo", "TTHL_89K", []],
    ["18 tuoi", "TTHL_89K", ["usage", "warnings"]],
    ["tui da", "TTHL_89K", ["package", "warnings"]],
    ["khong pin", "TQ92", ["features"]],
    ["dien thoai", "TQ81", ["howto"]],
    ["tq87 nhua gi", "TQ87", ["info"]],
    ["tq87 co kem dui ko", "TQ87", ["package"]],
  ];

  for (const [query, expectedCode, expectedSlots] of cases) {
    const results = searchSpecs(specs, query);
    assert.ok(results.length > 0, `searchSpecs("${query}") returned 0 results`);
    assert.equal(
      results[0].spec.code,
      expectedCode,
      `searchSpecs("${query}") ranked ${results[0].spec.code} instead of ${expectedCode}`,
    );
    if (expectedSlots.length === 0) {
      assert.equal(
        results[0].matchedSlotKeys.length,
        0,
        `searchSpecs("${query}") should keep natural 1..9 order without highlighting all slots`,
      );
    } else {
      for (const slot of expectedSlots) {
        assert.ok(
          results[0].matchedSlotKeys.includes(slot),
          `searchSpecs("${query}") expected matchedSlotKeys to include "${slot}", got [${results[0].matchedSlotKeys}]`,
        );
      }
    }
  }

  // Exclusion-only queries are flagged
  const excl1 = searchSpecs(specs, "o cam 220v");
  assert.equal(excl1[0].spec.code, "TQ94");
  assert.equal(excl1[0].matchedInExclusion, true);

  const excl2 = searchSpecs(specs, "tua vit sua dien thoai");
  assert.equal(excl2[0].spec.code, "TQ90");
  assert.equal(excl2[0].matchedInExclusion, true);
});

test("dynamic SKU detection works for future products added to the Sheet", () => {
  const futureItems = [
    {
      id: "f-1",
      product: "TQ99 - Máy bơm mini X200",
      category: "Thông số & Cách dùng",
      question: "1. Thông tin & Chất liệu sản phẩm?",
      answer: "Dạ máy vỏ nhựa ABS, công suất 35W, sạc Type-C ạ.",
      notes: "Nhựa ABS, 35W, USB Type-C.",
    },
    {
      id: "f-2",
      product: "TQ99 - Máy bơm mini X200",
      category: "Giá & Combo",
      question: "8. Giá bán, combo & phí ship?",
      answer: "1 máy 149k miễn ship.",
      notes: "149k FS",
    },
  ];
  assert.equal(productGroup("TQ99 - Máy bơm mini X200"), "tq99");
  assert.equal(productGroup("TTHL_89K - Tẩu hồ lô đồng thau"), "tthl89k");

  const specs = buildProductSpecs(futureItems);
  assert.equal(specs.length, 1);
  assert.equal(searchSpecs(specs, "tq99")[0].spec.code, "TQ99");
  assert.equal(searchSpecs(specs, "x200")[0].spec.code, "TQ99");
  assert.equal(searchSpecs(specs, "type c")[0].spec.code, "TQ99");
  assert.equal(searchItems(futureItems, "x200").length, 2);

  assert.match(highlightHtml("Hỗ trợ sạc USB Type-C và J&T", "typec j&t"), /<mark>Type-C<\/mark>.*<mark>J&amp;T<\/mark>/);
});

function specLines(product, question, answer, notes = "", category = "Thông số & Cách dùng") {
  const [spec] = buildProductSpecs([{ id: "t-1", product, category, question, answer, notes }]);
  return { rows: spec.rows, text: spec.rows.flatMap((row) => row.lines).join(" | ") };
}

test("spec cleanup drops redundant lines without losing facts", () => {
  const upsale = specLines("TQ99 - Máy bơm", "9. Lưu ý & Điểm cấm?", "Bỏ kèm vào đơn cho anh/chị luôn nhé.", "Không ngâm nước", "Lưu ý bán hàng");
  assert.equal(upsale.text, "Không ngâm nước");

  const size = "2. Kích thước sản phẩm?";
  const measured = specLines("TQ99 - Máy bơm", size, "Dạ hiện đang chờ đo mẫu thật khi hàng về kho ạ.", "Chưa đo mẫu thật");
  assert.equal(measured.rows[0].pending, true);

  const pending = specLines("TQ99 - Máy bơm", size, "Dạ hiện đang chờ đo mẫu thật khi hàng về kho ạ.", "Không tự hứa số đo");
  assert.equal(pending.rows[0].pending, true);

  const mixed = specLines("TQ99 - Máy bơm", size, "Dạ hiện đang chờ đo mẫu thật, hộp ngoài 20x10 cm ạ.", "Chưa đo mẫu thật");
  assert.match(mixed.text, /20x10 cm/);
});

test("legacy socket lines are only reported as E27 when the Sheet says E27", () => {
  const question = "Đèn lắp đui nào?";
  assert.match(specLines("TQ98 - Đèn bàn", question, "Đèn lắp đui xoáy E27.").text, /E27/);
  const e14 = specLines("TQ98 - Đèn bàn", question, "Đèn lắp đui xoáy E14.").text;
  assert.match(e14, /E14/);
  assert.doesNotMatch(e14, /E27/);
});
