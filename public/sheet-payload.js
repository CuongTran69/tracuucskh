import { looksLikeCsv, looksLikeHtml, parseCsv, rowsToItems } from "./csv.js";
import { FALLBACK_ITEMS, PRIVATE_SHEET_WARNING } from "./fallback.js";
import { sheetEditUrl } from "./sheet-target.js";

// Shared by the server/Worker loader and the browser loader so both judge a Sheet the same way.
const WARNINGS = {
  private: PRIVATE_SHEET_WARNING,
  broken: "Google Sheet đang lỗi công thức (như #REF!).",
  empty: "Google Sheet đang trống hoặc không đọc được các cột hỏi đáp.",
  network: "Không kết nối được Google Sheet lúc này.",
};

const SHEET_ERROR_RE = /^(?:#(?:REF!|N\/A|VALUE!|ERROR!|NAME\?|NULL!|NUM!|DIV\/0!)|Loading\.\.\.)$/i;
// Rows with formula errors are dropped; past a few of them the whole Sheet is treated as broken
const MAX_ERROR_RATIO = 0.05;
const MAX_BLANK_ANSWER_RATIO = 0.2;

export function fallbackPayload(target, reason) {
  return {
    source: "fallback",
    reason,
    updatedAt: new Date().toISOString(),
    items: FALLBACK_ITEMS,
    sheetUrl: sheetEditUrl(target.sheetId, target.gid),
    warning: WARNINGS[reason],
  };
}

function isErrorCell(value) {
  return SHEET_ERROR_RE.test(String(value ?? "").trim());
}

function hasErrorCell(item) {
  return [item.product, item.question, item.answer].some(isErrorCell);
}

export function payloadFromCsv({ ok, status, contentType = "", text }, target) {
  // Google's own error pages are HTML too, so check the status before calling it a permission problem
  if (status === 429 || status >= 500) return fallbackPayload(target, "network");
  const isHtml = looksLikeHtml(text) || contentType.toLowerCase().includes("text/html");
  if (isHtml || status === 401 || status === 403) return fallbackPayload(target, "private");
  if (!ok) return fallbackPayload(target, "network");

  const rows = parseCsv(text);
  if (isErrorCell(rows[0]?.[0])) return fallbackPayload(target, "broken");
  if (!looksLikeCsv(text)) return fallbackPayload(target, "empty");

  const allItems = rowsToItems(rows);
  const items = allItems.filter((item) => !hasErrorCell(item));
  const errorCount = allItems.length - items.length;
  const isBroken = errorCount > Math.max(1, allItems.length * MAX_ERROR_RATIO) || (errorCount && !items.length);
  if (isBroken) return fallbackPayload(target, "broken");

  const blankAnswers = items.filter((item) => !item.answer).length;
  if (!items.length || blankAnswers / items.length > MAX_BLANK_ANSWER_RATIO) {
    return fallbackPayload(target, "empty");
  }

  return {
    source: "sheet",
    updatedAt: new Date().toISOString(),
    items,
    sheetUrl: sheetEditUrl(target.sheetId, target.gid),
  };
}
