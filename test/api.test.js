import test from "node:test";
import assert from "node:assert/strict";
import { loadQaData } from "../lib/sheets.js";
import { csvExportUrl, resolveSheetTarget } from "../lib/sheet-target.js";

const NEW_SHEET_ID = "1oLpX5lIZm5io0GCDDOqIpH1zlz01o5B7_xwKHY3piZ0";
const NEW_SHEET_GID = "629261745";

test("default Google Sheet fetch uses gid and returns synced Q&A rows", async () => {
  const target = resolveSheetTarget({});
  assert.equal(target.sheetId, NEW_SHEET_ID);
  assert.equal(target.gid, NEW_SHEET_GID);
  assert.match(csvExportUrl(target.sheetId, target), /gid=629261745/);

  const payload = await loadQaData({ bypassCache: true });

  assert.equal(payload.source, "sheet");
  assert.ok(payload.items.length >= 59);
  assert.equal(payload.items[0].product, "TQ87 - Đèn lồng LED");
  assert.match(payload.sheetUrl, /1oLpX5lIZm5io0GCDDOqIpH1zlz01o5B7_xwKHY3piZ0/);
  assert.match(payload.sheetUrl, /gid=629261745/);
});

test("default tab name with or without trailing space still resolves to gid", () => {
  const withSpace = resolveSheetTarget({
    sheetId: NEW_SHEET_ID,
    sheetName: "Thông tin sản phẩm ",
  });
  const trimmed = resolveSheetTarget({
    sheetId: NEW_SHEET_ID,
    sheetName: "Thông tin sản phẩm",
  });
  assert.equal(withSpace.gid, NEW_SHEET_GID);
  assert.equal(trimmed.gid, NEW_SHEET_GID);
});

test("Đổi Sheet still accepts a tab name or gid", () => {
  const byGid = resolveSheetTarget({
    sheetId: NEW_SHEET_ID,
    sheetName: "629261745",
  });
  const byName = resolveSheetTarget({
    sheetId: NEW_SHEET_ID,
    sheetName: "KỲ CÔNG THÁNG",
  });
  assert.equal(byGid.gid, NEW_SHEET_GID);
  assert.equal(byName.gid, "");
  assert.equal(byName.sheetName, "KỲ CÔNG THÁNG");
  assert.match(csvExportUrl(byName.sheetId, byName), /sheet=/);
});

test("unreadable Google Sheet falls back to sample Q&A with a warning", async () => {
  const payload = await loadQaData({
    sheetId: "1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    gid: NEW_SHEET_GID,
    bypassCache: true,
  });

  assert.equal(payload.source, "fallback");
  assert.equal(payload.items.length, 10);
  assert.match(payload.warning, /Bất kỳ ai có đường liên kết|Không kết nối được Google Sheet|Google Sheet/);
  assert.match(payload.sheetUrl, /1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/);
});
