import { DEFAULT_SHEET_GID, DEFAULT_SHEET_ID } from "./fallback.js";
import { pickNewest } from "../public/saved-data.js";
import { fallbackPayload, payloadFromCsv } from "../public/sheet-payload.js";
import { csvExportUrl, resolveSheetTarget } from "./sheet-target.js";

const CACHE_TTL_MS = 30_000;
const FETCH_TIMEOUT_MS = 12_000;
const MAX_CACHED_SHEETS = 20;
const cache = new Map();
let lastGood = null;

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

function isDefaultTarget(target) {
  return target.sheetId === DEFAULT_SHEET_ID && target.gid === DEFAULT_SHEET_GID;
}

// `store` ({ get, put }) optionally outlives this process; memory alone is lost when a Worker recycles.
async function rememberLastGood(payload, store) {
  lastGood = payload;
  try {
    await store?.put(payload);
  } catch {
    // Losing the backup copy must not fail a good response
  }
}

async function recallLastGood(store) {
  let stored = null;
  try {
    stored = await store?.get();
  } catch {
    // Memory may still have a copy
  }
  // Another Worker instance may have stored a newer copy than the one in this memory
  return pickNewest([lastGood, stored]);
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

export async function loadQaData({ sheetId, sheetName, gid, bypassCache = false, store } = {}) {
  const target = resolveSheetTarget({ sheetId, sheetName, gid });
  const key = cacheKey(target);

  if (!bypassCache) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
      return hit.payload;
    }
  }

  const startedAt = performance.now();
  let payload;
  try {
    payload = payloadFromCsv(await fetchCsv(csvExportUrl(target.sheetId, target)), target);
  } catch {
    payload = fallbackPayload(target, "network");
  }

  // A slow request must not overwrite the result of one that started after it
  const newer = cache.get(key);
  if (newer && newer.startedAt > startedAt) return newer.payload;

  if (isDefaultTarget(target)) {
    if (payload.source === "sheet") {
      await rememberLastGood(payload, store);
    } else {
      const saved = await recallLastGood(store);
      if (saved) {
        payload = { ...saved, source: "cached", reason: payload.reason, warning: payload.warning };
      }
    }
  }

  if (!cache.has(key) && cache.size >= MAX_CACHED_SHEETS) cache.delete(cache.keys().next().value);
  cache.set(key, { at: Date.now(), startedAt, payload });
  return payload;
}
