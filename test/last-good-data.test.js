import test from "node:test";
import assert from "node:assert/strict";
import { loadQaData } from "../lib/sheets.js";
import { onRequestGet } from "../functions/api/qa.js";
import {
  loadSnapshot,
  pickNewest,
  readSavedData,
  safeStorage,
  withLastGoodData,
  writeSavedData,
} from "../public/saved-data.js";
import { buildSnapshot } from "../scripts/update-snapshot.mjs";
import { REF_ERROR_CSV, SHEET_CSV, SNAPSHOT, csvResponse, stubFetch } from "../test-support/sheet.js";

const TARGET = { sheetId: "sheet-a", gid: "0" };
const ITEMS = [{ id: "row-1", product: "TQ87", category: "", question: "Giá?", answer: "89k", notes: "" }];

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
}

// Runs first: the loader has no copy in memory yet, so only the persistent store can answer
test("a recycled server recovers the last good data from its store", async (t) => {
  stubFetch(t, () => csvResponse(REF_ERROR_CSV));
  const saved = { source: "sheet", items: ITEMS, updatedAt: "2026-12-20T00:00:00.000Z" };
  const payload = await loadQaData({ bypassCache: true, store: { get: async () => saved, put() {} } });
  assert.equal(payload.source, "cached");
  assert.deepEqual(payload.items, ITEMS);
  assert.equal(payload.updatedAt, saved.updatedAt);
});

test("a failing store never breaks the response", async (t) => {
  const store = {
    get: async () => { throw new Error("store down"); },
    put: async () => { throw new Error("store down"); },
  };
  stubFetch(t, () => csvResponse(REF_ERROR_CSV));
  const broken = await loadQaData({ bypassCache: true, store });
  assert.equal(broken.source, "fallback");
  assert.equal(broken.reason, "broken");
  assert.match(broken.warning, /#REF!/);
});

test("server keeps serving the last good rows when the Sheet breaks, then recovers", async (t) => {
  let reply = () => csvResponse(SHEET_CSV);
  stubFetch(t, () => reply());
  const good = await loadQaData({ bypassCache: true });
  assert.equal(good.source, "sheet");

  const failures = {
    broken: () => csvResponse(REF_ERROR_CSV),
    private: () => new Response("<!doctype html><html></html>", { status: 401 }),
    network: () => { throw new Error("offline"); },
  };
  for (const [reason, failure] of Object.entries(failures)) {
    reply = failure;
    const payload = await loadQaData({ bypassCache: true });
    assert.equal(payload.source, "cached", reason);
    assert.equal(payload.reason, reason);
    assert.equal(payload.items.length, SNAPSHOT.items.length);
    assert.equal(payload.updatedAt, good.updatedAt);
  }

  reply = () => csvResponse(SHEET_CSV);
  assert.equal((await loadQaData({ bypassCache: true })).source, "sheet");
});

test("a Sheet whose rows are mostly errors is rejected, one bad cell is not", async (t) => {
  const header = "Sản phẩm,Nhóm tình huống,Câu hỏi / Tình huống khách,Câu trả lời mẫu,Ghi chú / Từ khóa";
  const good = (n) => `TQ87,Giá,Câu ${n},Trả lời ${n},`;
  const bad = "#N/A,#N/A,#N/A,#N/A,#N/A";
  let csv = [header, bad, bad, good(1)].join("\n");
  stubFetch(t, () => csvResponse(csv));
  assert.equal((await loadQaData({ bypassCache: true })).reason, "broken");
  csv = [header, ...Array.from({ length: 9 }, (_, i) => good(i)), "TQ87,Giá,Câu lỗi,#REF!,"].join("\n");
  const oneBad = await loadQaData({ bypassCache: true });
  assert.equal(oneBad.source, "sheet");
  assert.equal(oneBad.items.length, 9, "the broken row is never shown to staff");
});

test("a Sheet that lost its answers or shows another tab is not accepted as good data", async (t) => {
  let csv = "";
  stubFetch(t, () => csvResponse(csv));
  const withBadAnswers = (count, value) => {
    const rows = SNAPSHOT.items.map((i, n) => [i.product, i.category, i.question, n < count ? value : i.answer, i.notes]);
    const quoted = rows.map((row) => row.map((v) => `"${v.replace(/"/g, '""')}"`).join(","));
    return [SHEET_CSV.split("\n", 1)[0], ...quoted].join("\n");
  };
  for (const [name, bad] of Object.entries({
    "26 formula errors": withBadAnswers(26, "#REF!"),
    "blank answers": withBadAnswers(SNAPSHOT.items.length, ""),
    "another tab": "Ngày,Doanh thu,Ghi chú\n1/12,100,a\n2/12,200,b\n3/12,300,c",
  })) {
    csv = bad;
    assert.notEqual((await loadQaData({ bypassCache: true })).source, "sheet", name);
  }
});

test("Google outages are not reported as a permission problem", async (t) => {
  const page = "<!doctype html><html></html>";
  for (const [status, reason] of [[429, "network"], [500, "network"], [403, "private"], [200, "private"]]) {
    stubFetch(t, () => new Response(page, { status, headers: { "Content-Type": "text/html" } }));
    assert.equal((await loadQaData({ bypassCache: true })).reason, reason, String(status));
    t.mock.restoreAll();
  }
});

test("the newer copy wins when another Worker instance stored one", async (t) => {
  stubFetch(t, () => csvResponse(SHEET_CSV));
  await loadQaData({ bypassCache: true });
  t.mock.restoreAll();
  stubFetch(t, () => csvResponse(REF_ERROR_CSV));
  const stored = { source: "sheet", items: ITEMS, updatedAt: new Date(Date.now() + 60_000).toISOString() };
  const payload = await loadQaData({ bypassCache: true, store: { get: async () => stored, put() {} } });
  assert.deepEqual(payload.items, ITEMS);
  assert.equal(payload.source, "cached");
});

test("a slow request does not overwrite the result of a later one", async (t) => {
  const releases = [];
  stubFetch(t, () => new Promise((resolve) => releases.push(resolve)));
  const slow = loadQaData({ bypassCache: true });
  const fast = loadQaData({ bypassCache: true });
  releases[1](csvResponse(SHEET_CSV));
  const newest = await fast;
  releases[0](csvResponse(REF_ERROR_CSV));
  assert.equal(await slow, newest);
  assert.equal(await loadQaData(), newest);
});

test("the Cloudflare function stores good data in the edge cache", async (t) => {
  const puts = [];
  globalThis.caches = { default: { match: async () => undefined, put: async (key, res) => puts.push([key.url, await res.json()]) } };
  t.after(() => { delete globalThis.caches; });
  stubFetch(t, () => csvResponse(SHEET_CSV));
  await onRequestGet({ request: new Request("https://example.dev/api/qa?refresh=1") });
  assert.equal(puts.length, 1);
  assert.equal(puts[0][0], "https://example.dev/__last-good-qa");
  assert.equal(puts[0][1].items.length, SNAPSHOT.items.length);
});

test("the Cloudflare function reads the edge cache back when the Sheet is down", async (t) => {
  const stored = { source: "sheet", items: ITEMS, updatedAt: new Date(Date.now() + 120_000).toISOString() };
  globalThis.caches = {
    default: {
      match: async (key) => (key.url.endsWith("/__last-good-qa") ? Response.json(stored) : undefined),
      put: async () => assert.fail("a failed sync must not be stored"),
    },
  };
  t.after(() => { delete globalThis.caches; });
  stubFetch(t, () => csvResponse(REF_ERROR_CSV));
  const response = await onRequestGet({ request: new Request("https://example.dev/api/qa?refresh=1") });
  const payload = await response.json();
  assert.equal(payload.source, "cached");
  assert.deepEqual(payload.items, ITEMS);
});

test("sample or cached data never replaces the browser copy", () => {
  const storage = memoryStorage();
  writeSavedData(storage, TARGET, { source: "sheet", items: ITEMS, updatedAt: "2026-12-21T00:00:00.000Z" });
  for (const source of ["fallback", "cached"]) {
    writeSavedData(storage, TARGET, { source, items: [{ id: "x" }], updatedAt: "2026-12-22T00:00:00.000Z" });
    assert.deepEqual(readSavedData(storage, TARGET).items, ITEMS, source);
  }
});

test("a failed sync falls back to the newest copy and keeps the reason", () => {
  const failed = { source: "fallback", reason: "broken", warning: "lỗi", items: [{ id: "sample" }], updatedAt: "2026-12-22T00:00:00.000Z" };
  const local = { items: ITEMS, updatedAt: "2026-12-20T00:00:00.000Z" };
  const snapshot = { items: SNAPSHOT.items, updatedAt: "2026-12-21T00:00:00.000Z" };
  assert.deepEqual(withLastGoodData(failed, [null, local, snapshot]), {
    source: "cached", reason: "broken", warning: "lỗi", ...snapshot,
  });
  assert.equal(withLastGoodData(failed, [null, null]), failed);
  const live = { source: "sheet", items: ITEMS, updatedAt: "2026-12-01T00:00:00.000Z" };
  assert.equal(withLastGoodData(live, [snapshot]), live);
});

test("blocked browser storage never throws and lasts for the visit", (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() { throw new Error("SecurityError"); },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  assert.equal(safeStorage.getItem("k"), null);
  safeStorage.setItem("k", "v");
  assert.equal(safeStorage.getItem("k"), "v");
  safeStorage.removeItem("k");
  assert.equal(safeStorage.getItem("k"), null);
});

test("the snapshot refuses bad Sheets and hides account numbers", () => {
  const row = (n, answer = "89k") => ({ id: `row-${n}`, product: "TQ87", category: "", question: "Giá?", answer, notes: "" });
  const rows = Array.from({ length: 10 }, (_, n) => row(n));
  assert.equal(buildSnapshot({ source: "cached", warning: "lỗi", items: rows }, 0, true).error, "lỗi");
  assert.ok(buildSnapshot({ source: "sheet", items: rows.slice(0, 7) }, 10).error);
  assert.equal(buildSnapshot({ source: "sheet", items: rows.slice(0, 7) }, 10, true).items.length, 7);
  const result = buildSnapshot({ source: "sheet", items: [...rows, row(11, "STK 0123 456 789")] }, 10);
  assert.equal(result.items.length, 11);
  assert.equal(result.hidden, 1);
  assert.doesNotMatch(JSON.stringify(result.items), /0123/);
  assert.equal(buildSnapshot({ source: "sheet", items: SNAPSHOT.items }, 0).hidden, 0, "the committed file is clean");
});

test("browser copy round-trips per Sheet and ignores damaged storage", () => {
  const storage = memoryStorage();
  assert.equal(readSavedData(storage, TARGET), null);
  writeSavedData(storage, TARGET, { source: "sheet", items: ITEMS, updatedAt: "2026-12-21T00:00:00.000Z" });
  assert.deepEqual(readSavedData(storage, TARGET).items, ITEMS);
  assert.equal(readSavedData(storage, { ...TARGET, sheetId: "sheet-b" }), null);
  assert.equal(readSavedData({ getItem: () => "{oops" }, TARGET), null);
  storage.setItem("cskh.savedData.v1", JSON.stringify({ target: "sheet-a::0", items: [null], updatedAt: "2026-12-21T00:00:00.000Z" }));
  assert.equal(readSavedData(storage, TARGET), null);
  assert.doesNotThrow(() =>
    writeSavedData({ setItem() { throw new Error("quota"); } }, TARGET, { source: "sheet", items: ITEMS, updatedAt: "" }),
  );
});

test("the newest usable copy wins", () => {
  const older = { items: ITEMS, updatedAt: "2026-12-20T00:00:00.000Z" };
  const newer = { items: ITEMS, updatedAt: "2026-12-21T00:00:00.000Z" };
  assert.equal(pickNewest([older, null, newer, { items: [], updatedAt: "2026-12-22T00:00:00.000Z" }]), newer);
  assert.equal(pickNewest([null, { items: [], updatedAt: "" }]), null);
});

test("a stalled snapshot request gives up instead of blocking later syncs", async (t) => {
  t.mock.method(AbortSignal, "timeout", () => AbortSignal.abort());
  t.mock.method(globalThis, "fetch", (_url, { signal } = {}) =>
    signal?.aborted ? Promise.reject(signal.reason) : new Promise(() => {}),
  );
  const outcome = await Promise.race([loadSnapshot(), new Promise((r) => setTimeout(r, 200, "stalled"))]);
  assert.equal(outcome, null);
});

test("the bundled snapshot is real shop data and loads without a Sheet", async (t) => {
  stubFetch(t, () => Response.json(SNAPSHOT));
  const snapshot = await loadSnapshot();
  assert.ok(snapshot.items.length >= 100);
  assert.ok(!Number.isNaN(Date.parse(snapshot.updatedAt)));
  assert.ok(snapshot.items.every((item) => !/#REF!|#N\/A/.test(item.answer)));
});
