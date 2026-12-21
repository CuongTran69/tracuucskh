import { DEFAULT_SHEET_ID } from "../../lib/fallback.js";
import { isValidSheetId, loadQaData } from "../../lib/sheets.js";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const sheetId = url.searchParams.get("sheetId") || DEFAULT_SHEET_ID;
  const sheetName = url.searchParams.has("sheet") ? url.searchParams.get("sheet") : undefined;
  const gid = url.searchParams.get("gid") || undefined;
  const bypassCache =
    url.searchParams.get("refresh") === "1" || url.searchParams.get("nocache") === "1";

  if (!isValidSheetId(sheetId)) {
    return json({ source: "fallback", error: "Sheet ID không hợp lệ" }, 400);
  }

  const payload = await loadQaData({ sheetId, sheetName, gid, bypassCache });
  return json(payload);
}
