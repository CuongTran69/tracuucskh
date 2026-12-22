import { requestTimeout } from "./request-timeout.js";

// Last good Sheet data kept in the browser, so a broken Sheet or lost network never empties the app.
const STORAGE_KEY = "cskh.savedData.v1";
const SNAPSHOT_URL = "/snapshot.json";

// localStorage can throw on any access (blocked site data) or on write (full), so nothing else touches
// it directly. Values that cannot be stored are kept for this visit only.
const visitOnly = new Map();
export const safeStorage = {
  getItem(key) {
    if (visitOnly.has(key)) return visitOnly.get(key);
    try {
      return globalThis.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      globalThis.localStorage.setItem(key, value);
      visitOnly.delete(key);
    } catch {
      visitOnly.set(key, String(value));
    }
  },
  removeItem(key) {
    visitOnly.delete(key);
    try {
      globalThis.localStorage.removeItem(key);
    } catch {
      // Nothing stored to remove
    }
  },
};

function isUsable(data) {
  return (
    Boolean(data) &&
    Array.isArray(data.items) &&
    data.items.length > 0 &&
    data.items.every((item) => item && typeof item === "object") &&
    !Number.isNaN(Date.parse(data.updatedAt))
  );
}

function targetKey({ sheetId = "", gid = "", sheetName = "" }) {
  return `${sheetId}::${gid || sheetName}`;
}

export function readSavedData(storage, target) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    return isUsable(saved) && saved.target === targetKey(target)
      ? { items: saved.items, updatedAt: saved.updatedAt }
      : null;
  } catch {
    return null;
  }
}

/** Only data that came straight from the Sheet may replace the saved copy. */
export function writeSavedData(storage, target, { source, items, updatedAt }) {
  if (source !== "sheet") return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ target: targetKey(target), items, updatedAt }));
  } catch {
    // Storage can be full or blocked; the bundled snapshot still covers this device
  }
}

export async function loadSnapshot() {
  try {
    const response = await fetch(SNAPSHOT_URL, { signal: requestTimeout() });
    const data = response.ok ? await response.json() : null;
    return isUsable(data) ? data : null;
  } catch {
    return null;
  }
}

export function pickNewest(candidates) {
  return (
    candidates
      .filter(isUsable)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0] || null
  );
}

/** A failed sync never replaces real data: fall back to the newest good copy among `copies`. */
export function withLastGoodData(data, copies) {
  if (data.source === "sheet") return data;
  const best = pickNewest([data.source === "cached" ? data : null, ...copies]);
  if (!best) return data;
  return {
    source: "cached",
    items: best.items,
    updatedAt: best.updatedAt,
    warning: data.warning,
    reason: data.reason,
  };
}
