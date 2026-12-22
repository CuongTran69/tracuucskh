import { fallbackPayload, payloadFromCsv } from "./sheet-payload.js";
import { requestTimeout } from "./request-timeout.js";
import { csvExportUrl, resolveSheetTarget } from "./sheet-target.js";

export { isValidSheetId, parseSheetIdFromInput, sheetEditUrl } from "./sheet-target.js";

export async function loadQaFromGoogleSheet({ sheetId, sheetName, gid } = {}) {
  const target = resolveSheetTarget({ sheetId, sheetName, gid });

  try {
    const response = await fetch(csvExportUrl(target.sheetId, target), {
      method: "GET",
      cache: "no-store",
      redirect: "follow",
      signal: requestTimeout(),
    });
    return payloadFromCsv(
      {
        ok: response.ok,
        status: response.status,
        contentType: response.headers.get("content-type") || "",
        text: await response.text(),
      },
      target,
    );
  } catch {
    return fallbackPayload(target, "network");
  }
}
