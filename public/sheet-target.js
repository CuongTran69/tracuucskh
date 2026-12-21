import {
  DEFAULT_SHEET_GID,
  DEFAULT_SHEET_ID,
  DEFAULT_SHEET_NAME,
  DEFAULT_SHEET_URL,
} from "./fallback.js";

export function isValidSheetId(sheetId) {
  return typeof sheetId === "string" && /^[a-zA-Z0-9-_]{20,128}$/.test(sheetId);
}

export function isValidGid(gid) {
  return typeof gid === "string" && /^\d{1,20}$/.test(gid);
}

export function parseGid(raw) {
  const value = String(raw ?? "").trim();
  const match = value.match(/^(?:gid=)?(\d{1,20})$/i);
  return match ? match[1] : "";
}

export function parseGidFromUrl(raw) {
  const value = String(raw ?? "");
  const match = value.match(/[?&#]gid=(\d{1,20})/);
  return match ? match[1] : "";
}

export function parseSheetIdFromInput(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  const fromUrl = value.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (fromUrl) return fromUrl[1];
  if (isValidSheetId(value)) return value;
  return null;
}

export function sheetEditUrl(sheetId, gid = "") {
  if (sheetId === DEFAULT_SHEET_ID && String(gid) === DEFAULT_SHEET_GID) {
    return DEFAULT_SHEET_URL;
  }
  const base = `https://docs.google.com/spreadsheets/d/${sheetId}/edit`;
  if (isValidGid(String(gid || ""))) {
    return `${base}?gid=${gid}#gid=${gid}`;
  }
  return base;
}

export function csvExportUrl(sheetId, { gid = "", sheetName = "" } = {}) {
  const base = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv`;
  if (isValidGid(String(gid || ""))) {
    return `${base}&gid=${encodeURIComponent(gid)}`;
  }
  if (sheetName) {
    return `${base}&sheet=${encodeURIComponent(sheetName)}`;
  }
  return base;
}

function isDefaultTabName(sheetName) {
  const raw = sheetName == null ? "" : String(sheetName);
  if (!raw) return false;
  return raw === DEFAULT_SHEET_NAME || raw.trim() === DEFAULT_SHEET_NAME.trim();
}

export function resolveSheetTarget({ sheetId, sheetName, gid } = {}) {
  const resolvedId = isValidSheetId(sheetId) ? sheetId : DEFAULT_SHEET_ID;
  const resolvedGid =
    parseGid(gid) || parseGid(sheetName) || parseGidFromUrl(sheetName) || parseGidFromUrl(gid);
  if (resolvedGid) {
    return { sheetId: resolvedId, gid: resolvedGid, sheetName: "" };
  }

  const rawName = sheetName == null ? "" : String(sheetName);
  if (resolvedId === DEFAULT_SHEET_ID && (!rawName.trim() || isDefaultTabName(rawName))) {
    return {
      sheetId: resolvedId,
      gid: DEFAULT_SHEET_GID,
      sheetName: DEFAULT_SHEET_NAME,
    };
  }

  if (rawName.trim()) {
    return { sheetId: resolvedId, gid: "", sheetName: rawName };
  }

  return { sheetId: resolvedId, gid: "", sheetName: "" };
}
