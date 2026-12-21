import test from "node:test";
import assert from "node:assert/strict";
import { onRequestGet } from "../functions/api/qa.js";
import { loadQaFromGoogleSheet } from "../public/sheet-client.js";

test("Cloudflare Pages Function returns live Q&A JSON from the default gid", async () => {
  const request = new Request("https://example.pages.dev/api/qa?refresh=1");
  const response = await onRequestGet({ request });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.source, "sheet");
  assert.ok(data.items.length >= 59);
  assert.equal(data.items[0].product, "TQ87 - Đèn lồng LED");
  assert.match(data.sheetUrl, /1oLpX5lIZm5io0GCDDOqIpH1zlz01o5B7_xwKHY3piZ0/);
  assert.match(data.sheetUrl, /gid=629261745/);
});

test("Cloudflare Pages Function accepts gid query param", async () => {
  const request = new Request(
    "https://example.pages.dev/api/qa?sheetId=1oLpX5lIZm5io0GCDDOqIpH1zlz01o5B7_xwKHY3piZ0&gid=629261745&refresh=1",
  );
  const response = await onRequestGet({ request });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.source, "sheet");
  assert.ok(data.items.length >= 59);
});

test("browser Google Sheet loader parses public CSV by gid", async () => {
  const data = await loadQaFromGoogleSheet({
    sheetId: "1oLpX5lIZm5io0GCDDOqIpH1zlz01o5B7_xwKHY3piZ0",
    gid: "629261745",
  });
  assert.equal(data.source, "sheet");
  assert.equal(data.items[0].product, "TQ87 - Đèn lồng LED");
  assert.match(data.sheetUrl, /gid=629261745/);
});

test("browser Google Sheet loader falls back when the sheet is unreadable", async () => {
  const data = await loadQaFromGoogleSheet({
    sheetId: "1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    gid: "629261745",
  });
  assert.equal(data.source, "fallback");
  assert.equal(data.items.length, 10);
});
