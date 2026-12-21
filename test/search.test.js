import test from "node:test";
import assert from "node:assert/strict";
import { FALLBACK_ITEMS } from "../lib/fallback.js";
import { highlightHtml, matchesQuery, normalizeVi, queryWords, scoreItem } from "../public/search.js";

test("normalizes Vietnamese diacritics and đ", () => {
  assert.equal(normalizeVi("Độ sáng TQ87"), "do sang tq87");
  assert.equal(normalizeVi("kiểm hàng"), "kiem hang");
  assert.equal(normalizeVi("lừa đảo"), "lua dao");
});

test("accent-insensitive multi-word AND search matches fallback rows", () => {
  const hitsFor = (query) => FALLBACK_ITEMS.filter((item) => matchesQuery(item, query));

  assert.equal(hitsFor("tq87 do sang").length, 1);
  assert.equal(hitsFor("tq87 do sang")[0].notes.includes("do sang"), true);
  assert.equal(matchesQuery(FALLBACK_ITEMS[3], "do sang"), false);
  assert.equal(hitsFor("kich song").length, 2);
  assert.equal(hitsFor("kic song").length, 2);
  assert.equal(
    hitsFor("tq81").every((item) => item.product.startsWith("TQ81")),
    true,
  );
  assert.equal(hitsFor("lua dao").length, 1);
  assert.equal(hitsFor("lua dao")[0].notes.includes("lua dao"), true);
  assert.equal(hitsFor("bom hang").length, 0);
  assert.equal(
    hitsFor("tq87").every((item) => item.product.startsWith("TQ87")),
    true,
  );
  assert.equal(
    hitsFor("kiem hang").some((item) => item.notes.includes("kiem hang")),
    true,
  );
});

test("every typed word must match somewhere in the entry", () => {
  const item = FALLBACK_ITEMS[2];
  assert.equal(matchesQuery(item, "tq87 do sang"), true);
  assert.equal(matchesQuery(item, "tq87 wifi"), false);
});

test("ranks the most relevant live-call answer first", () => {
  const rank = (query) =>
    FALLBACK_ITEMS.filter((item) => matchesQuery(item, query)).sort(
      (a, b) => scoreItem(b, query) - scoreItem(a, query),
    );

  assert.match(rank("tq87 sang")[0].question, /độ sáng/);
  assert.match(rank("bao lau")[0].question, /bao lâu thì nhận/);
  assert.match(rank("kiem hang")[0].question, /kiểm tra hàng/);
  assert.match(rank("wifi")[0].question, /Wi-Fi/);
  assert.match(rank("lua dao")[0].notes, /lua dao/);
});

test("highlights original accented text for unaccented queries", () => {
  const html = highlightHtml("Có tăng giảm độ sáng được không?", "do sang");
  assert.match(html, /<mark>độ sáng<\/mark>/);
  assert.equal(highlightHtml("lên đơn sớm nhất", "do sang").includes("<mark>"), false);
  assert.equal(highlightHtml("bình luận chê sản phẩm", "lua dao").includes("<mark>"), false);
  assert.match(highlightHtml("nói lừa đảo", "lua dao"), /<mark>lừa đảo<\/mark>/);
  assert.equal(queryWords("  TQ87   do sang ").join("|"), "tq87|do|sang");
});
