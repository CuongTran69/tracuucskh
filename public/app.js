import {
  countBy,
  highlightHtml,
  productGroup,
  searchItems,
  uniqueValues,
} from "./search.js";
import {
  DEFAULT_SHEET_GID,
  DEFAULT_SHEET_ID,
  DEFAULT_SHEET_NAME,
  FALLBACK_ITEMS,
  PRIVATE_SHEET_WARNING,
} from "./fallback.js";
import { loadQaFromGoogleSheet } from "./sheet-client.js";

const STORAGE_BANNER = "cskh.bannerDismissed";

const state = {
  items: [],
  visibleItems: [],
  dataSignature: "",
  source: "fallback",
  query: "",
  product: "Tất cả",
  category: "Tất cả",
  sheetId: DEFAULT_SHEET_ID,
  sheetName: DEFAULT_SHEET_NAME,
  sheetGid: DEFAULT_SHEET_GID,
  warning: "",
  updatedAt: "",
  loading: false,
  manualRefreshing: false,
};

const els = {
  statusPill: document.getElementById("statusPill"),
  refreshBtn: document.getElementById("refreshBtn"),
  shareBanner: document.getElementById("shareBanner"),
  shareBannerText: document.getElementById("shareBannerText"),
  dismissBannerBtn: document.getElementById("dismissBannerBtn"),
  searchBox: document.getElementById("searchBox"),
  searchInput: document.getElementById("searchInput"),
  clearSearchBtn: document.getElementById("clearSearchBtn"),
  resultCount: document.getElementById("resultCount"),
  updatedAt: document.getElementById("updatedAt"),
  hotSearches: document.getElementById("hotSearches"),
  filtersSection: document.getElementById("filtersSection"),
  productSelect: document.getElementById("productSelect"),
  categorySelect: document.getElementById("categorySelect"),
  clearFiltersBtn: document.getElementById("clearFiltersBtn"),
  results: document.getElementById("results"),
  toast: document.getElementById("toast"),
};

let toastTimer = 0;
let copiedTimer = 0;
let pointerStart = null;

function isDesktopPointer() {
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

function isMobileLayout() {
  return window.matchMedia("(max-width: 640px)").matches;
}

function focusSearch({ preventScroll = true } = {}) {
  els.searchInput.focus({ preventScroll });
}

function dismissKeyboard() {
  if (document.activeElement === els.searchInput) {
    els.searchInput.blur();
  }
}

function formatTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `Cập nhật ${date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
}

function showToast(message) {
  els.toast.hidden = false;
  els.toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 1800);
}

function visibleItems() {
  const items = state.items.filter((item) => {
    if (state.product !== "Tất cả" && item.product !== state.product) return false;
    if (state.category !== "Tất cả" && item.category !== state.category) return false;
    return true;
  });
  return searchItems(items, state.query);
}

function renderStatus() {
  els.statusPill.classList.remove("is-loading", "is-live", "is-fallback");
  const mobile = isMobileLayout();
  if (state.loading && !state.items.length) {
    els.statusPill.classList.add("is-loading");
    els.statusPill.textContent = mobile ? "Tải…" : "Đang tải dữ liệu…";
    els.statusPill.setAttribute("aria-label", "Đang tải dữ liệu");
  } else if (state.source === "sheet") {
    els.statusPill.classList.add("is-live");
    els.statusPill.textContent = mobile ? "Live" : "Đã đồng bộ Google Sheet";
    els.statusPill.setAttribute("aria-label", "Đã đồng bộ Google Sheet");
  } else {
    els.statusPill.classList.add("is-fallback");
    els.statusPill.textContent = mobile ? "Mẫu" : "Đang dùng dữ liệu mẫu";
    els.statusPill.setAttribute("aria-label", "Đang dùng dữ liệu mẫu");
  }

  if (els.refreshBtn) {
    els.refreshBtn.disabled = state.manualRefreshing;
    const full = els.refreshBtn.querySelector(".label-full");
    const short = els.refreshBtn.querySelector(".label-short");
    if (full) full.textContent = state.manualRefreshing ? "Đang tải…" : "Làm mới";
    if (short) short.textContent = state.manualRefreshing ? "…" : "Mới";
  }

  const dismissed = localStorage.getItem(STORAGE_BANNER) === "1";
  const showBanner = state.source === "fallback" && state.warning && !dismissed;
  els.shareBanner.hidden = !showBanner;
  els.shareBannerText.textContent = state.warning || "";
  els.updatedAt.textContent = formatTime(state.updatedAt);
}

function renderFilterOptions(selectEl, items, selectedValue) {
  selectEl.innerHTML = items
    .map(
      (item) =>
        `<option value="${escapeAttr(item.label)}"${item.label === selectedValue ? " selected" : ""}>${escapeHtml(item.label)} (${item.count})</option>`,
    )
    .join("");
  selectEl.value = selectedValue;
  selectEl.classList.toggle("is-filtered", selectedValue !== "Tất cả");
}

function renderFilters() {
  const productCounts = countBy(state.items, "product");
  const products = uniqueValues(state.items, "product");
  if (state.product !== "Tất cả" && !products.includes(state.product)) {
    state.product = "Tất cả";
  }
  const productItems = [
    { label: "Tất cả", count: state.items.length },
    ...products.map((label) => ({
      label,
      count: productCounts.get(label) || 0,
    })),
  ];

  const scoped =
    state.product === "Tất cả"
      ? state.items
      : state.items.filter((item) => item.product === state.product);
  const categoryCounts = countBy(scoped, "category");
  const categories = uniqueValues(scoped, "category");
  if (state.category !== "Tất cả" && !categories.includes(state.category)) {
    state.category = "Tất cả";
  }
  const categoryItems = [
    { label: "Tất cả", count: scoped.length },
    ...categories.map((label) => ({
      label,
      count: categoryCounts.get(label) || 0,
    })),
  ];

  renderFilterOptions(els.productSelect, productItems, state.product);
  renderFilterOptions(els.categorySelect, categoryItems, state.category);

  const hasActiveFilter = state.product !== "Tất cả" || state.category !== "Tất cả";
  els.clearFiltersBtn.hidden = !hasActiveFilter;
  els.filtersSection?.classList.toggle("has-active-filter", hasActiveFilter);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/'/g, "&#39;");
}

function normalizeHotQuery(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function applyHotSearch(query) {
  state.product = "Tất cả";
  state.category = "Tất cả";
  state.query = query;
  els.searchInput.value = query;
  render();
  if (isDesktopPointer()) {
    focusSearch();
  } else {
    dismissKeyboard();
  }
}

function renderResults() {
  const items = visibleItems();
  state.visibleItems = items;
  const searching = Boolean(state.query.trim());
  document.body.classList.toggle("is-searching", searching);
  els.resultCount.textContent = searching
    ? `${items.length} kết quả khớp`
    : `${items.length} câu hỏi`;
  els.clearSearchBtn.hidden = !state.query;
  if (els.hotSearches) {
    els.hotSearches.querySelectorAll("[data-query]").forEach((button) => {
      const active = normalizeHotQuery(button.getAttribute("data-query")) === normalizeHotQuery(state.query);
      button.classList.toggle("is-active", active);
    });
  }

  if (state.loading && !state.items.length) {
    els.results.innerHTML = `<div class="loading">Đang tải kho hỏi đáp…</div>`;
    return;
  }

  if (!items.length) {
    const filtered = state.product !== "Tất cả" || state.category !== "Tất cả";
    const globalCount = filtered && searching ? searchItems(state.items, state.query).length : 0;
    if (globalCount > 0) {
      els.results.innerHTML = `<div class="empty">Không có kết quả trong bộ lọc hiện tại, nhưng có <strong>${globalCount}</strong> kết quả ở Tất cả.<div class="empty-actions"><button type="button" class="btn btn-primary" data-reset-filters>Xem trong Tất cả (${globalCount})</button></div></div>`;
    } else {
      els.results.innerHTML = `<div class="empty">Không tìm thấy câu hỏi phù hợp. Thử từ khóa khác hoặc bấm <strong>Xóa tìm kiếm</strong>.</div>`;
    }
    return;
  }

  els.results.innerHTML = items
    .map((item, index) => {
      const group = productGroup(item.product);
      const notes = item.notes
        ? `<aside class="notes"><div class="notes-label">Ghi chú / Từ khóa</div><div class="notes-body">${highlightHtml(item.notes, state.query)}</div></aside>`
        : "";
      const best = searching && index === 0 ? `<span class="best-match">#1 Khớp nhất</span>` : "";
      return `
        <article class="card card-${group}${searching && index === 0 ? " is-best" : ""}" data-index="${index}">
          <div class="card-pills">
            ${best}
            <span class="pill pill-product pill-${group}">${highlightHtml(item.product || "Chung", state.query)}</span>
            <span class="pill pill-category">${highlightHtml(item.category || "Khác", state.query)}</span>
          </div>
          <section class="qa-block question-block">
            <div class="qa-label">Khách hỏi</div>
            <h2 class="question">${highlightHtml(item.question, state.query)}</h2>
          </section>
          <section class="qa-block answer-block">
            <div class="answer-head">
              <div class="qa-label">
                <span class="label-full">Câu trả lời mẫu · đọc hoặc copy</span>
                <span class="label-short">Câu trả lời mẫu</span>
              </div>
              <button type="button" class="copy-btn" data-copy="${index}">Copy câu trả lời</button>
            </div>
            <p class="answer">${highlightHtml(item.answer, state.query)}</p>
          </section>
          ${notes}
        </article>
      `;
    })
    .join("");
}

function render() {
  renderStatus();
  renderFilters();
  renderResults();
}

function computeSignature(source, warning, items) {
  return `${source}::${warning || ""}::${JSON.stringify(items)}`;
}

function applyPayload(data) {
  const nextItems = Array.isArray(data.items) ? data.items : [];
  const nextSource = data.source === "sheet" ? "sheet" : "fallback";
  const nextWarning = data.warning || "";
  const nextSig = computeSignature(nextSource, nextWarning, nextItems);
  const changed = nextSig !== state.dataSignature;

  state.items = nextItems;
  state.source = nextSource;
  state.warning = nextWarning;
  state.dataSignature = nextSig;
  state.updatedAt = data.updatedAt || new Date().toISOString();
  if (state.source === "sheet") {
    localStorage.removeItem(STORAGE_BANNER);
  }
  return changed;
}

async function loadFromApi(refresh) {
  const params = new URLSearchParams({
    sheetId: state.sheetId,
  });
  if (state.sheetGid) params.set("gid", state.sheetGid);
  else if (state.sheetName) params.set("sheet", state.sheetName);
  if (refresh) params.set("refresh", "1");
  const response = await fetch(`/api/qa?${params.toString()}`, { cache: "no-store" });
  const contentType = response.headers.get("content-type") || "";
  if (!response.ok || !contentType.includes("application/json")) {
    throw new Error("api-unavailable");
  }
  const data = await response.json();
  if (!data || !Array.isArray(data.items)) {
    throw new Error("api-invalid");
  }
  return data;
}

async function loadData({ refresh = false, silent = false } = {}) {
  if (!silent) {
    state.loading = true;
    if (refresh) state.manualRefreshing = true;
    renderStatus();
    if (!state.items.length) renderResults();
  }

  let changed = true;
  try {
    changed = applyPayload(await loadFromApi(refresh));
  } catch {
    try {
      changed = applyPayload(
        await loadQaFromGoogleSheet({
          sheetId: state.sheetId,
          sheetName: state.sheetName,
          gid: state.sheetGid,
        }),
      );
    } catch {
      changed = applyPayload({
        source: "fallback",
        items: FALLBACK_ITEMS,
        warning: PRIVATE_SHEET_WARNING,
        updatedAt: new Date().toISOString(),
      });
    }
  } finally {
    state.loading = false;
    state.manualRefreshing = false;
    if (changed || !silent) render();
    else renderStatus();
  }
}

async function copyAnswer(answer, button) {
  dismissKeyboard();
  try {
    await navigator.clipboard.writeText(answer);
  } catch {
    const area = document.createElement("textarea");
    area.value = answer;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }

  document.querySelectorAll(".copy-btn.is-copied").forEach((btn) => {
    btn.classList.remove("is-copied");
    btn.textContent = "Copy câu trả lời";
  });
  button.classList.add("is-copied");
  button.textContent = "✓ Đã copy";
  showToast("✓ Đã copy");
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    button.classList.remove("is-copied");
    button.textContent = "Copy câu trả lời";
  }, 1600);
}

// Tapping anywhere in the search box (icon/padding) focuses the input to summon keyboard reliably.
els.searchBox.addEventListener("click", (event) => {
  if (event.target.closest("#clearSearchBtn")) return;
  if (document.activeElement !== els.searchInput) {
    focusSearch({ preventScroll: false });
  }
});

els.searchInput.addEventListener("input", () => {
  state.query = els.searchInput.value;
  renderResults();
});

els.searchInput.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  if (event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  dismissKeyboard();
});

els.clearSearchBtn.addEventListener("click", () => {
  state.query = "";
  els.searchInput.value = "";
  renderResults();
  if (isDesktopPointer()) {
    focusSearch();
  } else {
    dismissKeyboard();
  }
});

els.hotSearches?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-query]");
  if (!button) return;
  applyHotSearch(button.getAttribute("data-query") || "");
});

els.refreshBtn.addEventListener("click", () => {
  loadData({ refresh: true });
});

els.dismissBannerBtn.addEventListener("click", () => {
  localStorage.setItem(STORAGE_BANNER, "1");
  els.shareBanner.hidden = true;
});

els.productSelect.addEventListener("change", () => {
  state.product = els.productSelect.value || "Tất cả";
  state.category = "Tất cả";
  render();
});

els.categorySelect.addEventListener("change", () => {
  state.category = els.categorySelect.value || "Tất cả";
  render();
});

els.clearFiltersBtn.addEventListener("click", () => {
  state.product = "Tất cả";
  state.category = "Tất cả";
  render();
});

els.results.addEventListener("click", (event) => {
  if (event.target.closest("[data-reset-filters]")) {
    state.product = "Tất cả";
    state.category = "Tất cả";
    render();
    if (isDesktopPointer()) focusSearch();
    return;
  }
  const button = event.target.closest("[data-copy]");
  if (!button) return;
  const item = state.visibleItems[Number(button.getAttribute("data-copy"))];
  if (!item) return;
  copyAnswer(item.answer, button);
});

// Tap outside the search box dismisses the mobile/app virtual keyboard without breaking scroll gestures.
document.addEventListener(
  "pointerdown",
  (event) => {
    if (document.activeElement !== els.searchInput) {
      pointerStart = null;
      return;
    }
    if (event.target.closest("#searchBox")) {
      pointerStart = null;
      return;
    }
    pointerStart = { x: event.clientX, y: event.clientY };
  },
  { passive: true },
);

document.addEventListener(
  "pointerup",
  (event) => {
    if (!pointerStart) return;
    const dx = event.clientX - pointerStart.x;
    const dy = event.clientY - pointerStart.y;
    pointerStart = null;
    if (Math.hypot(dx, dy) >= 10) return;
    if (document.activeElement !== els.searchInput) return;
    if (event.target.closest("#searchBox")) return;
    dismissKeyboard();
  },
  { passive: true },
);

document.addEventListener("keydown", (event) => {
  const tag = (event.target && event.target.tagName) || "";
  const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

  if (event.key === "Escape") {
    if (state.query) {
      state.query = "";
      els.searchInput.value = "";
      render();
    }
    dismissKeyboard();
    return;
  }

  if (event.key === "/" && !typing) {
    event.preventDefault();
    focusSearch();
    els.searchInput.select();
  }
});

window.matchMedia("(max-width: 640px)").addEventListener("change", () => {
  renderStatus();
});

if (isDesktopPointer()) {
  focusSearch();
}
loadData().finally(() => {
  if (isDesktopPointer() && document.activeElement !== els.searchInput) {
    focusSearch();
  }
});
setInterval(() => {
  if (document.visibilityState === "visible") loadData({ silent: true });
}, 60_000);
