import { looksLikeCsv, looksLikeHtml, parseCsv, rowsToItems } from "./csv.js";
import { FALLBACK_ITEMS, PRIVATE_SHEET_WARNING } from "./fallback.js";
import { csvExportUrl, resolveSheetTarget, sheetEditUrl } from "./sheet-target.js";

export { isValidSheetId, parseSheetIdFromInput, sheetEditUrl } from "./sheet-target.js";

function fallbackPayload(target, warning) {
  return {
    source: "fallback",
    updatedAt: new Date().toISOString(),
    items: FALLBACK_ITEMS,
    sheetUrl: sheetEditUrl(target.sheetId, target.gid),
    warning,
  };
}

export async function loadQaFromGoogleSheet({ sheetId, sheetName, gid } = {}) {
  const target = resolveSheetTarget({ sheetId, sheetName, gid });

  try {
    const response = await fetch(csvExportUrl(target.sheetId, target), {
      method: "GET",
      cache: "no-store",
      redirect: "follow",
    });
    const text = await response.text();
    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    const htmlResponse =
      looksLikeHtml(text) ||
      contentType.includes("text/html") ||
      response.status === 401 ||
      response.status === 403;

    if (!response.ok || htmlResponse || !looksLikeCsv(text)) {
      return fallbackPayload(target, PRIVATE_SHEET_WARNING);
    }

    const items = rowsToItems(parseCsv(text));
    if (!items.length) {
      return fallbackPayload(
        target,
        "Google Sheet đang trống hoặc không đọc được các cột hỏi đáp. Ứng dụng đang dùng 10 câu hỏi mẫu. Kiểm tra tab “Thông tin sản phẩm” rồi bấm Làm mới.",
      );
    }

    return {
      source: "sheet",
      updatedAt: new Date().toISOString(),
      items,
      sheetUrl: sheetEditUrl(target.sheetId, target.gid),
    };
  } catch {
    return fallbackPayload(
      target,
      "Không kết nối được Google Sheet lúc này. Ứng dụng đang dùng 10 câu hỏi mẫu. Bấm Làm mới để thử lại.",
    );
  }
}
