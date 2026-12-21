import { parseCsv, rowsToItems, looksLikeHtml, looksLikeCsv } from "./csv.js";
import { FALLBACK_ITEMS, PRIVATE_SHEET_WARNING } from "./fallback.js";
import {
  csvExportUrl,
  isValidSheetId,
  resolveSheetTarget,
  sheetEditUrl,
} from "./sheet-target.js";

const CACHE_TTL_MS = 30_000;
const FETCH_TIMEOUT_MS = 12_000;
const cache = new Map();

export {
  csvExportUrl,
  isValidGid,
  isValidSheetId,
  parseGid,
  parseGidFromUrl,
  parseSheetIdFromInput,
  resolveSheetTarget,
  sheetEditUrl,
} from "./sheet-target.js";

function cacheKey(target) {
  return `${target.sheetId}::${target.gid || ""}::${target.sheetName || ""}`;
}

function fallbackPayload(target, warning) {
  return {
    source: "fallback",
    updatedAt: new Date().toISOString(),
    items: FALLBACK_ITEMS,
    sheetUrl: sheetEditUrl(target.sheetId, target.gid),
    warning,
  };
}

async function fetchCsv(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        Accept: "text/csv,text/plain;q=0.9,*/*;q=0.8",
        "User-Agent": "KhoTraCuuCSKH/1.0",
      },
    });
    const text = await response.text();
    return {
      ok: response.ok,
      status: response.status,
      contentType: response.headers.get("content-type") || "",
      text,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function loadQaData({ sheetId, sheetName, gid, bypassCache = false } = {}) {
  const target = resolveSheetTarget({ sheetId, sheetName, gid });
  const key = cacheKey(target);

  if (!bypassCache) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
      return hit.payload;
    }
  }

  let payload;
  try {
    const result = await fetchCsv(csvExportUrl(target.sheetId, target));
    const contentType = result.contentType.toLowerCase();
    const htmlResponse =
      looksLikeHtml(result.text) ||
      contentType.includes("text/html") ||
      result.status === 401 ||
      result.status === 403;

    if (!result.ok || htmlResponse || !looksLikeCsv(result.text)) {
      payload = fallbackPayload(target, PRIVATE_SHEET_WARNING);
    } else {
      const items = rowsToItems(parseCsv(result.text));
      if (!items.length) {
        payload = fallbackPayload(
          target,
          "Google Sheet đang trống hoặc không đọc được các cột hỏi đáp. Ứng dụng đang dùng 10 câu hỏi mẫu. Kiểm tra tab “Thông tin sản phẩm” rồi bấm Làm mới.",
        );
      } else {
        payload = {
          source: "sheet",
          updatedAt: new Date().toISOString(),
          items,
          sheetUrl: sheetEditUrl(target.sheetId, target.gid),
        };
      }
    }
  } catch {
    payload = fallbackPayload(
      target,
      "Không kết nối được Google Sheet lúc này. Ứng dụng đang dùng 10 câu hỏi mẫu. Bấm Làm mới để thử lại.",
    );
  }

  cache.set(key, { at: Date.now(), payload });
  return payload;
}
