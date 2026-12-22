import {
  countBy,
  highlightHtml,
  productGroup,
  searchItems,
  searchSpecs,
  uniqueValues,
} from "./search.js";
import {
  DEFAULT_SHEET_GID,
  DEFAULT_SHEET_ID,
  DEFAULT_SHEET_NAME,
} from "./fallback.js";
import { requestTimeout } from "./request-timeout.js";
import { loadSnapshot, readSavedData, safeStorage, withLastGoodData, writeSavedData } from "./saved-data.js";
import { loadQaFromGoogleSheet } from "./sheet-client.js";
import { buildProductSpecs, formatSpecPlainText, SPEC_SLOTS } from "./specs.js";

const STORAGE_BANNER = "cskh.bannerDismissed";
const STORAGE_MODE = "cskh.viewMode";
const REFRESH_EVERY_MS = 60_000;
const MIN_REFRESH_GAP_MS = 50_000;
const VALID_MODES = new Set(["specs", "scripts", "all"]);
const SCRIPT_HOT_QUERIES = [
  "Chuyển khoản",
  "Ship mấy ngày",
  "Chê đắt",
  "Gửi Zalo",
  "Sợ lừa",
  "Hủy đơn",
  "Chốt đơn",
  "Chưa nghe máy",
];

function loadSavedMode() {
  const saved = safeStorage.getItem(STORAGE_MODE);
  return VALID_MODES.has(saved) ? saved : "specs";
}

const state = {
  mode: loadSavedMode(),
  items: [],
  specs: [],
  visibleItems: [],
  visibleSpecs: [],
  dataSignature: "",
  source: "fallback",
  query: "",
  product: "Tất cả",
  category: "Tất cả",
  sheetId: DEFAULT_SHEET_ID,
  sheetName: DEFAULT_SHEET_NAME,
  sheetGid: DEFAULT_SHEET_GID,
  warning: "",
  reason: "",
  updatedAt: "",
  loading: false,
  manualRefreshing: false,
};

const els = {
  statusPill: document.getElementById("statusPill"),
  refreshBtn: document.getElementById("refreshBtn"),
  shareBanner: document.getElementById("shareBanner"),
  shareBannerTitle: document.getElementById("shareBannerTitle"),
  retryBtn: document.getElementById("retryBtn"),
  shareBannerText: document.getElementById("shareBannerText"),
  dismissBannerBtn: document.getElementById("dismissBannerBtn"),
  modeTablist: document.getElementById("modeTablist"),
  countSpecs: document.getElementById("countSpecs"),
  countScripts: document.getElementById("countScripts"),
  searchBox: document.getElementById("searchBox"),
  searchInput: document.getElementById("searchInput"),
  clearSearchBtn: document.getElementById("clearSearchBtn"),
  resultCount: document.getElementById("resultCount"),
  updatedAt: document.getElementById("updatedAt"),
  hotSearches: document.getElementById("hotSearches"),
  filtersSection: document.getElementById("filtersSection"),
  productFilterLabel: document.getElementById("productFilterLabel"),
  categoryFilterLabel: document.getElementById("categoryFilterLabel"),
  productSelect: document.getElementById("productSelect"),
  categorySelect: document.getElementById("categorySelect"),
  clearFiltersBtn: document.getElementById("clearFiltersBtn"),
  results: document.getElementById("results"),
  toast: document.getElementById("toast"),
};

let toastTimer = 0;
let copiedTimer = 0;
let pointerStart = null;
let activeLoads = 0;
let visibleLoads = 0;
let loadOrder = 0;
let appliedOrder = 0;
let lastLoadAt = 0;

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

function formatDataTime(iso) {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return "";
  const time = date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  if (date.toDateString() === new Date().toDateString()) return time;
  const [day, month] = [date.getDate(), date.getMonth() + 1].map((n) => String(n).padStart(2, "0"));
  return `${time} ${day}/${month}`;
}

function showToast(message) {
  els.toast.hidden = false;
  els.toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 1800);
}

function normalizeHotQuery(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function getSpecSlotKeysSet() {
  return new Set(SPEC_SLOTS.map((s) => s.key));
}

function shortChipTitle(name) {
  const words = String(name ?? "").trim().split(/\s+/);
  let out = "";
  for (const word of words) {
    const next = out ? `${out} ${word}` : word;
    if (out && next.length > 21) break;
    out = next;
  }
  return out || words[0] || "";
}

function setMode(nextMode, { focusTab = false, preserveProduct = false } = {}) {
  if (!VALID_MODES.has(nextMode) || state.mode === nextMode) return;
  state.mode = nextMode;
  safeStorage.setItem(STORAGE_MODE, nextMode);

  if (!preserveProduct && (state.product === "__new__" || state.product === "__old__")) {
    state.product = "Tất cả";
  }
  const slotKeys = getSpecSlotKeysSet();
  if (nextMode === "specs" && state.category !== "Tất cả" && !slotKeys.has(state.category)) {
    state.category = "Tất cả";
  } else if (nextMode !== "specs" && slotKeys.has(state.category)) {
    state.category = "Tất cả";
  }

  render();

  if (focusTab && els.modeTablist) {
    const activeTab = els.modeTablist.querySelector(`[data-mode="${nextMode}"]`);
    if (activeTab) {
      activeTab.focus({ preventScroll: true });
      activeTab.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }
}

function renderModeTabs() {
  if (!els.modeTablist) return;
  if (els.countSpecs) els.countSpecs.textContent = String(state.specs.length);
  if (els.countScripts) els.countScripts.textContent = String(state.items.length);

  const tabs = [...els.modeTablist.querySelectorAll('[role="tab"]')];
  let activeId = "tab-specs";
  for (const tab of tabs) {
    const selected = tab.getAttribute("data-mode") === state.mode;
    tab.setAttribute("aria-selected", selected ? "true" : "false");
    tab.setAttribute("tabindex", selected ? "0" : "-1");
    if (selected) activeId = tab.id;
  }
  els.results.setAttribute("aria-labelledby", activeId);

  if (state.mode === "specs") {
    els.searchInput.placeholder = "Tra mã SP hoặc thông số: tq93, tthl, pin 18650, kích thước…";
  } else if (state.mode === "scripts") {
    els.searchInput.placeholder = "Tìm kịch bản: khách chê đắt, ck vib, ship hà nội, hủy đơn…";
  } else {
    els.searchInput.placeholder = "Tìm mã SP, thông số hoặc kịch bản CSKH…";
  }
}

const STATUS_LABELS = {
  loading: { full: "Đang tải dữ liệu…", short: "Tải…" },
  live: { full: "Đã đồng bộ Google Sheet", short: "Live" },
  cached: { full: "Đang dùng bản lưu", short: "Bản lưu" },
  fallback: { full: "Chỉ có câu mẫu", short: "Mẫu" },
};

function currentStatus() {
  if (state.source === "sheet") return "live";
  if (state.loading) return "loading";
  return state.source === "cached" ? "cached" : "fallback";
}

// One id per kind of incident per day, so a dismissed notice comes back for a new problem
function incidentId() {
  return `${state.source}:${state.reason}:${new Date().toDateString()}`;
}

function renderDataNotice() {
  const isCached = state.source === "cached";
  const dismissed = isCached && safeStorage.getItem(STORAGE_BANNER) === incidentId();
  els.shareBanner.hidden = state.source === "sheet" || !state.warning || dismissed;
  els.shareBanner.classList.toggle("is-danger", !isCached);
  // Sample answers are not real shop data, so that notice must stay visible
  els.dismissBannerBtn.hidden = !isCached;
  els.shareBannerTitle.textContent = isCached
    ? `Đang dùng bản lưu ${formatDataTime(state.updatedAt)}`
    : "Chưa có dữ liệu thật, chỉ có câu mẫu";
  els.shareBannerText.textContent = `${state.warning} ${
    isCached ? "Giá có thể đã đổi, kiểm tra lại trước khi báo khách." : "Không dùng các câu này để báo khách."
  }`;
  els.retryBtn.disabled = state.manualRefreshing;
  els.retryBtn.textContent = state.manualRefreshing ? "Đang thử…" : "Thử lại";

  els.updatedAt.classList.toggle("is-stale", isCached);
  const time = formatDataTime(state.updatedAt);
  if (!time || state.source === "fallback") els.updatedAt.textContent = "";
  else els.updatedAt.textContent = isCached ? `Bản lưu ${time}` : `Cập nhật ${time}`;
}

function renderStatus() {
  const status = currentStatus();
  const label = STATUS_LABELS[status];
  els.statusPill.className = `status-pill is-${status}`;
  els.statusPill.textContent = isMobileLayout() ? label.short : label.full;
  els.statusPill.setAttribute("aria-label", label.full);

  if (els.refreshBtn) {
    els.refreshBtn.disabled = state.manualRefreshing;
    const full = els.refreshBtn.querySelector(".label-full");
    const short = els.refreshBtn.querySelector(".label-short");
    if (full) full.textContent = state.manualRefreshing ? "Đang tải…" : "Làm mới";
    if (short) short.textContent = state.manualRefreshing ? "…" : "Mới";
  }

  renderDataNotice();
}

function renderFilterOptions(selectEl, items, selectedValue) {
  selectEl.innerHTML = items
    .map(
      (item) =>
        `<option value="${escapeAttr(item.value)}"${item.value === selectedValue ? " selected" : ""}>${escapeHtml(item.label)} (${item.count})</option>`,
    )
    .join("");
  selectEl.value = selectedValue;
  selectEl.classList.toggle("is-filtered", selectedValue !== "Tất cả");
}

function renderFilters() {
  if (state.mode === "specs") {
    if (els.productFilterLabel) els.productFilterLabel.textContent = "Sản phẩm";
    if (els.categoryFilterLabel) els.categoryFilterLabel.textContent = "Mục thông số";

    const newCount = state.specs.filter((s) => s.isUpdatedSchema).length;
    const oldCount = state.specs.length - newCount;
    const validProducts = new Set(["Tất cả", "__new__", "__old__", ...state.specs.map((s) => s.product)]);
    if (!validProducts.has(state.product)) state.product = "Tất cả";

    const productOptions = [{ value: "Tất cả", label: "Tất cả SP", count: state.specs.length }];
    if (newCount > 0) productOptions.push({ value: "__new__", label: "SP mới (9 mục)", count: newCount });
    if (oldCount > 0) productOptions.push({ value: "__old__", label: "SP cũ (chưa gộp)", count: oldCount });
    for (const spec of state.specs) {
      productOptions.push({
        value: spec.product,
        label: spec.product,
        count: spec.rows.length,
      });
    }
    renderFilterOptions(els.productSelect, productOptions, state.product);

    const scopedSpecs = scopeSpecsByProduct(state.specs);
    const slotKeys = getSpecSlotKeysSet();
    if (state.category !== "Tất cả" && !slotKeys.has(state.category)) {
      state.category = "Tất cả";
    }
    const slotOptions = [{ value: "Tất cả", label: "Đủ mọi mục", count: scopedSpecs.length }];
    for (const slot of SPEC_SLOTS) {
      const count = scopedSpecs.filter((spec) => spec.rows.some((r) => r.key === slot.key)).length;
      if (count > 0) {
        slotOptions.push({ value: slot.key, label: slot.label, count });
      }
    }
    renderFilterOptions(els.categorySelect, slotOptions, state.category);
  } else {
    if (els.productFilterLabel) els.productFilterLabel.textContent = "Sản phẩm / Chủ đề";
    if (els.categoryFilterLabel) els.categoryFilterLabel.textContent = "Tình huống";

    const productCounts = countBy(state.items, "product");
    const products = uniqueValues(state.items, "product");
    if (state.product !== "Tất cả" && !products.includes(state.product)) {
      state.product = "Tất cả";
    }
    const productOptions = [
      { value: "Tất cả", label: "Tất cả", count: state.items.length },
      ...products.map((label) => ({
        value: label,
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
    const categoryOptions = [
      { value: "Tất cả", label: "Tất cả", count: scoped.length },
      ...categories.map((label) => ({
        value: label,
        label,
        count: categoryCounts.get(label) || 0,
      })),
    ];

    renderFilterOptions(els.productSelect, productOptions, state.product);
    renderFilterOptions(els.categorySelect, categoryOptions, state.category);
  }

  const hasActiveFilter = state.product !== "Tất cả" || state.category !== "Tất cả";
  els.clearFiltersBtn.hidden = !hasActiveFilter;
  els.filtersSection?.classList.toggle("has-active-filter", hasActiveFilter);
}

function renderHotSearches() {
  if (!els.hotSearches) return;
  if (state.mode === "scripts") {
    els.hotSearches.innerHTML = SCRIPT_HOT_QUERIES.map((q) => {
      const active = normalizeHotQuery(q) === normalizeHotQuery(state.query);
      return `<button type="button" class="hot-chip${active ? " is-active" : ""}" data-query="${escapeAttr(q)}">${escapeHtml(q)}</button>`;
    }).join("");
    return;
  }

  els.hotSearches.innerHTML = state.specs
    .map((spec) => {
      const chipQuery = spec.code || spec.name;
      const active =
        normalizeHotQuery(state.query) === normalizeHotQuery(chipQuery) ||
        state.product === spec.product;
      const codeHtml = spec.code ? `<span class="chip-sku">${escapeHtml(spec.code)}</span>` : "";
      return `<button type="button" class="hot-chip hot-chip-sku${active ? " is-active" : ""}" data-query="${escapeAttr(chipQuery)}">${codeHtml}<span>${escapeHtml(shortChipTitle(spec.name))}</span></button>`;
    })
    .join("");
}

function scopeSpecsByProduct(specs) {
  return specs.filter((spec) => {
    if (state.product === "__new__") return spec.isUpdatedSchema;
    if (state.product === "__old__") return !spec.isUpdatedSchema;
    if (state.product !== "Tất cả" && spec.product !== state.product) return false;
    return true;
  });
}

function computeVisibleSpecs() {
  const scoped = scopeSpecsByProduct(state.specs).filter((spec) => {
    if (state.category === "Tất cả") return true;
    return spec.rows.some((r) => r.key === state.category);
  });
  return searchSpecs(scoped, state.query);
}

function computeVisibleItems() {
  const scoped = state.items.filter((item) => {
    if (state.product !== "Tất cả" && state.product !== "__new__" && state.product !== "__old__") {
      if (item.product !== state.product) return false;
    }
    if (state.category !== "Tất cả" && !getSpecSlotKeysSet().has(state.category)) {
      if (item.category !== state.category) return false;
    }
    return true;
  });
  return searchItems(scoped, state.query, state.items);
}

function renderSpecCard(entry, index, searching) {
  const { spec, matchedSlotKeys, matchedInExclusion } = entry;
  const group = productGroup(spec.product);
  const matchedSet = new Set(matchedSlotKeys);
  const slotFilter = getSpecSlotKeysSet().has(state.category) ? state.category : "";

  let rowsToRender = slotFilter ? spec.rows.filter((r) => r.key === slotFilter) : [...spec.rows];
  if (!slotFilter && matchedSlotKeys.length) {
    const rankMap = new Map(matchedSlotKeys.map((k, idx) => [k, idx]));
    rowsToRender.sort((a, b) => {
      const aMatched = rankMap.has(a.key);
      const bMatched = rankMap.has(b.key);
      if (aMatched && bMatched) return rankMap.get(a.key) - rankMap.get(b.key);
      if (aMatched) return -1;
      if (bMatched) return 1;
      return a.order - b.order;
    });
  }

  const badgesHtml = spec.badges
    .map((badge) => `<span class="spec-badge spec-badge-${escapeAttr(badge.tone)}">${escapeHtml(badge.text)}</span>`)
    .join("");

  const exclusionBadge = matchedInExclusion
    ? `<span class="spec-badge spec-badge-danger">⛔ Khớp ở mục Loại trừ</span>`
    : "";

  const best = searching && index === 0 ? `<span class="best-match">#1 Khớp nhất</span>` : "";

  const highlightsHtml = spec.highlights.length
    ? spec.highlights
        .map(
          (item) =>
            `<span class="spec-stat"><strong>${escapeHtml(item.label)}:</strong> ${highlightHtml(item.value, state.query)}</span>`,
        )
        .join("")
    : "";

  const exclusionsHtml = spec.exclusions.length
    ? `<div class="spec-exclusion"><strong>⛔ Loại trừ (không phải):</strong> ${highlightHtml(spec.exclusions.join(", "), state.query)}</div>`
    : "";

  const rowsHtml = rowsToRender
    .map((row) => {
      const isMatched = matchedSet.has(row.key);
      const isWarning = row.key === "warnings";
      const cls = [
        "spec-row",
        isMatched ? "is-matched-row" : "",
        isWarning ? "spec-row-warning" : "",
      ]
        .filter(Boolean)
        .join(" ");
      const rowTags = [
        isMatched ? `<span class="spec-row-tag is-hit">Khớp</span>` : "",
        row.pending ? `<span class="spec-row-tag is-pending">Chờ kiểm / giá</span>` : "",
      ]
        .filter(Boolean)
        .join("");
      const rowStatus = rowTags ? `<div class="spec-row-tags">${rowTags}</div>` : "";
      const bullets = row.lines
        .map((line) => `<li>${highlightHtml(line, state.query)}</li>`)
        .join("");
      return `
        <section class="${cls}" data-slot="${escapeAttr(row.key)}">
          <div class="spec-row-head">
            <h3 class="spec-row-label">${escapeHtml(row.shortLabel)}</h3>
            ${rowStatus}
          </div>
          <ul class="spec-bullets">${bullets}</ul>
        </section>
      `;
    })
    .join("");

  return `
    <article class="card spec-card card-${group}${searching && index === 0 ? " is-best" : ""}" data-spec-id="${escapeAttr(spec.id)}">
      <header class="spec-head">
        <div class="spec-title-wrap">
          <div class="card-pills">
            ${best}
            ${spec.code ? `<span class="pill pill-product pill-${group}">${highlightHtml(spec.code, state.query)}</span>` : ""}
            ${badgesHtml}
            ${exclusionBadge}
          </div>
          <h2 class="spec-title">${highlightHtml(spec.name, state.query)}</h2>
        </div>
        <div class="spec-actions">
          <button type="button" class="copy-btn copy-spec-btn" data-copy-spec="${escapeAttr(spec.id)}">Copy ý chính</button>
          <button type="button" class="btn btn-secondary spec-scripts-btn" data-open-scripts="${escapeAttr(spec.product)}">Kịch bản (${spec.rowCount})</button>
        </div>
      </header>
      ${highlightsHtml || exclusionsHtml ? `<div class="spec-strip">${highlightsHtml}${exclusionsHtml}</div>` : ""}
      <div class="spec-grid">${rowsHtml}</div>
    </article>
  `;
}

function renderQaCard(item, index, searching, showBestBadge = true) {
  const group = productGroup(item.product);
  const notes = item.notes
    ? `<aside class="notes"><div class="notes-label">Ghi chú / Từ khóa</div><div class="notes-body">${highlightHtml(item.notes, state.query)}</div></aside>`
    : "";
  const best = searching && showBestBadge && index === 0 ? `<span class="best-match">#1 Khớp nhất</span>` : "";
  return `
    <article class="card card-${group}${searching && showBestBadge && index === 0 ? " is-best" : ""}" data-index="${index}">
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
}

function renderCrossModeHintForScripts(specHits) {
  if (!specHits.length) return "";
  const buttons = specHits
    .slice(0, 3)
    .map(
      ({ spec }) =>
        `<button type="button" class="cross-chip" data-open-spec="${escapeAttr(spec.product)}">${escapeHtml(spec.code || spec.name)} · Thông số →</button>`,
    )
    .join("");
  return `<div class="cross-banner"><span class="cross-label">Phiếu thông số nhanh:</span><div class="cross-actions">${buttons}</div></div>`;
}

function renderResults() {
  const searching = Boolean(state.query.trim());
  document.body.classList.toggle("is-searching", searching);
  els.clearSearchBtn.hidden = !state.query;

  if (state.loading && !state.items.length) {
    els.resultCount.textContent = "Đang tải…";
    els.results.innerHTML = `<div class="loading">Đang tải kho tra cứu…</div>`;
    return;
  }

  const specResults = computeVisibleSpecs();
  const qaResults = computeVisibleItems();

  if (state.mode === "specs") {
    state.visibleSpecs = specResults;
    const crossQa = searching ? searchItems(state.items, state.query) : [];
    state.visibleItems = specResults.length === 0 ? crossQa.slice(0, 6) : [];

    els.resultCount.textContent = searching
      ? `${specResults.length} sản phẩm khớp`
      : `${specResults.length} sản phẩm`;

    if (specResults.length) {
      const policyHits = searching
        ? crossQa.filter((it) => ["Quy định chung", "Kịch bản Telesale"].includes(it.product))
        : [];
      const policyBanner = policyHits.length
        ? `<div class="cross-banner"><span class="cross-label">Có <strong>${policyHits.length}</strong> kịch bản / quy định chung khớp từ khóa này</span><button type="button" class="btn btn-secondary cross-btn" data-switch-mode="scripts">Xem Kịch bản CSKH →</button></div>`
        : "";
      els.results.innerHTML =
        specResults.map((entry, idx) => renderSpecCard(entry, idx, searching)).join("") + policyBanner;
      return;
    }

    // Smart cross-mode recovery: user typed a CSKH/Telesale query while on Thông số SP tab
    if (searching && crossQa.length) {
      const preview = state.visibleItems
        .map((item, idx) => renderQaCard(item, idx, searching, true))
        .join("");
      els.results.innerHTML = `
        <div class="cross-banner is-prominent">
          <div class="cross-label">Không có sản phẩm khớp — tìm thấy <strong>${crossQa.length}</strong> kịch bản bên <strong>Kịch bản CSKH</strong></div>
          <button type="button" class="btn btn-primary cross-btn" data-switch-mode="scripts">Mở Kịch bản CSKH (${crossQa.length})</button>
        </div>
        ${preview}
      `;
      return;
    }

    const filtered = state.product !== "Tất cả" || state.category !== "Tất cả";
    const globalSpecs = filtered && searching ? searchSpecs(state.specs, state.query).length : 0;
    if (globalSpecs > 0) {
      els.results.innerHTML = `<div class="empty">Không có sản phẩm trong bộ lọc hiện tại, nhưng có <strong>${globalSpecs}</strong> sản phẩm ở Tất cả.<div class="empty-actions"><button type="button" class="btn btn-primary" data-reset-filters>Xem trong Tất cả (${globalSpecs})</button></div></div>`;
    } else {
      els.results.innerHTML = `<div class="empty">Không tìm thấy sản phẩm phù hợp. Thử gõ mã như <strong>TQ90–TQ96</strong>, <strong>TTHL</strong>, <strong>TQ87</strong> hoặc bấm <strong>Xóa tìm kiếm</strong>.</div>`;
    }
    return;
  }

  if (state.mode === "scripts") {
    state.visibleItems = qaResults;
    state.visibleSpecs = [];
    els.resultCount.textContent = searching
      ? `${qaResults.length} kịch bản khớp`
      : `${qaResults.length} câu hỏi`;

    if (!qaResults.length) {
      const filtered = state.product !== "Tất cả" || state.category !== "Tất cả";
      const globalCount = filtered && searching ? searchItems(state.items, state.query).length : 0;
      if (globalCount > 0) {
        els.results.innerHTML = `<div class="empty">Không có kết quả trong bộ lọc hiện tại, nhưng có <strong>${globalCount}</strong> kết quả ở Tất cả.<div class="empty-actions"><button type="button" class="btn btn-primary" data-reset-filters>Xem trong Tất cả (${globalCount})</button></div></div>`;
      } else {
        els.results.innerHTML = `<div class="empty">Không tìm thấy câu hỏi phù hợp. Thử từ khóa khác hoặc bấm <strong>Xóa tìm kiếm</strong>.</div>`;
      }
      return;
    }

    const specHints = searching ? searchSpecs(state.specs, state.query) : [];
    const hintBar = searching ? renderCrossModeHintForScripts(specHints) : "";
    els.results.innerHTML =
      hintBar + qaResults.map((item, idx) => renderQaCard(item, idx, searching, true)).join("");
    return;
  }

  // mode === "all"
  state.visibleSpecs = specResults;
  state.visibleItems = qaResults;
  els.resultCount.textContent = searching
    ? `${specResults.length} SP · ${qaResults.length} kịch bản khớp`
    : `${specResults.length} SP · ${qaResults.length} câu hỏi`;

  if (!specResults.length && !qaResults.length) {
    const filtered = state.product !== "Tất cả" || state.category !== "Tất cả";
    const globalSpecs = filtered && searching ? searchSpecs(state.specs, state.query).length : 0;
    const globalQa = filtered && searching ? searchItems(state.items, state.query).length : 0;
    if (globalSpecs + globalQa > 0) {
      els.results.innerHTML = `<div class="empty">Không có kết quả trong bộ lọc hiện tại, nhưng có <strong>${globalSpecs}</strong> SP và <strong>${globalQa}</strong> kịch bản ở Tất cả.<div class="empty-actions"><button type="button" class="btn btn-primary" data-reset-filters>Xem trong Tất cả</button></div></div>`;
    } else {
      els.results.innerHTML = `<div class="empty">Không tìm thấy thông số hoặc kịch bản phù hợp. Thử từ khóa khác hoặc bấm <strong>Xóa tìm kiếm</strong>.</div>`;
    }
    return;
  }

  const sections = [];
  if (specResults.length) {
    sections.push(`<div class="section-divider">Thông số sản phẩm (${specResults.length})</div>`);
    sections.push(specResults.map((entry, idx) => renderSpecCard(entry, idx, searching)).join(""));
  }
  if (qaResults.length) {
    sections.push(`<div class="section-divider">Kịch bản &amp; Câu trả lời (${qaResults.length})</div>`);
    sections.push(qaResults.map((item, idx) => renderQaCard(item, idx, searching, specResults.length === 0)).join(""));
  }
  els.results.innerHTML = sections.join("");
}

function render() {
  renderModeTabs();
  renderStatus();
  renderFilters();
  renderHotSearches();
  renderResults();
}

// Only the rows matter here: a status change alone must not rebuild the list someone is reading
function computeSignature(items) {
  return JSON.stringify(items);
}

function applyPayload(data) {
  const nextItems = Array.isArray(data.items) ? data.items : [];
  const nextSource = ["sheet", "cached"].includes(data.source) ? data.source : "fallback";
  const nextWarning = data.warning || "";
  const nextSig = computeSignature(nextItems);
  const changed = nextSig !== state.dataSignature;

  if (changed) {
    state.items = nextItems;
    state.specs = buildProductSpecs(nextItems);
  }
  state.source = nextSource;
  state.warning = nextWarning;
  state.reason = data.reason || "";
  state.dataSignature = nextSig;
  state.updatedAt = data.updatedAt || new Date().toISOString();
  if (state.source === "sheet") {
    safeStorage.removeItem(STORAGE_BANNER);
    writeSavedData(safeStorage, sheetTarget(), state);
  }
  return changed;
}

function sheetTarget() {
  return { sheetId: state.sheetId, gid: state.sheetGid, sheetName: state.sheetName };
}

async function resolveData(data) {
  if (data.source === "sheet") return data;
  const isDefaultSheet = state.sheetId === DEFAULT_SHEET_ID && state.sheetGid === DEFAULT_SHEET_GID;
  const snapshot = isDefaultSheet ? await loadSnapshot() : null;
  return withLastGoodData(data, [
    state.source === "fallback" ? null : state,
    readSavedData(safeStorage, sheetTarget()),
    snapshot,
  ]);
}

async function loadFromApi(refresh) {
  const params = new URLSearchParams({
    sheetId: state.sheetId,
  });
  if (state.sheetGid) params.set("gid", state.sheetGid);
  else if (state.sheetName) params.set("sheet", state.sheetName);
  if (refresh) params.set("refresh", "1");
  const response = await fetch(`/api/qa?${params.toString()}`, {
    cache: "no-store",
    signal: requestTimeout(),
  });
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

async function fetchLatest(refresh) {
  try {
    return await loadFromApi(refresh);
  } catch {
    return loadQaFromGoogleSheet(sheetTarget());
  }
}

function announceRefresh() {
  if (state.source === "sheet") showToast(`✓ Đã cập nhật ${state.items.length} dòng từ Sheet`);
  else if (state.source === "cached") showToast("Sheet vẫn lỗi, tiếp tục dùng bản lưu");
  else showToast("Chưa tải được dữ liệu thật");
}

async function loadData({ refresh = false, silent = false } = {}) {
  if (silent && activeLoads > 0) return;
  loadOrder += 1;
  const order = loadOrder;
  activeLoads += 1;
  if (!silent) visibleLoads += 1;
  lastLoadAt = Date.now();
  if (!silent) {
    state.loading = true;
    if (refresh) state.manualRefreshing = true;
    renderStatus();
    if (!state.items.length) renderResults();
  }

  let changed = false;
  try {
    const data = await resolveData(await fetchLatest(refresh));
    // A slow answer must not overwrite the result of a load that started after it
    if (order > appliedOrder) {
      appliedOrder = order;
      changed = applyPayload(data);
    }
  } finally {
    activeLoads -= 1;
    if (!silent) visibleLoads -= 1;
    state.loading = visibleLoads > 0;
    if (!visibleLoads) state.manualRefreshing = false;
    if (changed) render();
    else renderStatus();
    if (refresh) announceRefresh();
  }
}

function showSavedDataFirst() {
  const saved = readSavedData(safeStorage, sheetTarget());
  if (!saved) return;
  applyPayload({ ...saved, source: "cached" });
  state.loading = true;
  render();
}

function refreshIfStale() {
  if (document.visibilityState === "visible" && Date.now() - lastLoadAt >= MIN_REFRESH_GAP_MS) {
    loadData({ silent: true });
  }
}

async function copyText(text, button, defaultLabel) {
  dismissKeyboard();
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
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
    btn.textContent = btn.hasAttribute("data-copy-spec") ? "Copy ý chính" : "Copy câu trả lời";
  });
  button.classList.add("is-copied");
  button.textContent = "✓ Đã copy";
  showToast(state.source === "sheet" ? "✓ Đã copy" : "✓ Đã copy · Dữ liệu cũ, kiểm tra lại giá");
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    button.classList.remove("is-copied");
    button.textContent = defaultLabel;
  }, 1600);
}

function applyHotSearch(query) {
  const sameQuery = normalizeHotQuery(state.query) === normalizeHotQuery(query);
  state.product = "Tất cả";
  state.category = "Tất cả";
  state.query = sameQuery ? "" : query;
  els.searchInput.value = state.query;
  render();
  if (isDesktopPointer()) {
    focusSearch();
  } else {
    dismissKeyboard();
  }
}

els.modeTablist?.addEventListener("click", (event) => {
  const tab = event.target.closest('[role="tab"]');
  if (!tab) return;
  const nextMode = tab.getAttribute("data-mode");
  if (nextMode) setMode(nextMode);
});

els.modeTablist?.addEventListener("keydown", (event) => {
  const tabs = [...els.modeTablist.querySelectorAll('[role="tab"]')];
  const currentIndex = tabs.indexOf(document.activeElement);
  if (currentIndex === -1) return;

  let nextIndex = -1;
  if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
  else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
  else if (event.key === "Home") nextIndex = 0;
  else if (event.key === "End") nextIndex = tabs.length - 1;

  if (nextIndex !== -1) {
    event.preventDefault();
    const nextMode = tabs[nextIndex].getAttribute("data-mode");
    if (nextMode) setMode(nextMode, { focusTab: true });
  }
});

// Tapping anywhere in the search box (icon/padding) focuses the input to summon keyboard reliably.
els.searchBox.addEventListener("click", (event) => {
  if (event.target.closest("#clearSearchBtn")) return;
  if (document.activeElement !== els.searchInput) {
    focusSearch({ preventScroll: false });
  }
});

els.searchInput.addEventListener("input", () => {
  state.query = els.searchInput.value;
  renderHotSearches();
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
  renderHotSearches();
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

els.retryBtn.addEventListener("click", () => {
  loadData({ refresh: true });
});

els.dismissBannerBtn.addEventListener("click", () => {
  safeStorage.setItem(STORAGE_BANNER, incidentId());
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

  const switchBtn = event.target.closest("[data-switch-mode]");
  if (switchBtn) {
    setMode(switchBtn.getAttribute("data-switch-mode"));
    return;
  }

  const openScriptsBtn = event.target.closest("[data-open-scripts]");
  if (openScriptsBtn) {
    state.product = openScriptsBtn.getAttribute("data-open-scripts") || "Tất cả";
    state.category = "Tất cả";
    state.query = "";
    els.searchInput.value = "";
    setMode("scripts", { preserveProduct: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }

  const openSpecBtn = event.target.closest("[data-open-spec]");
  if (openSpecBtn) {
    state.product = openSpecBtn.getAttribute("data-open-spec") || "Tất cả";
    state.category = "Tất cả";
    state.query = "";
    els.searchInput.value = "";
    setMode("specs", { preserveProduct: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }

  const copySpecBtn = event.target.closest("[data-copy-spec]");
  if (copySpecBtn) {
    const specId = copySpecBtn.getAttribute("data-copy-spec");
    const spec = state.specs.find((s) => s.id === specId);
    if (!spec) return;
    copyText(formatSpecPlainText(spec), copySpecBtn, "Copy ý chính");
    return;
  }

  const button = event.target.closest("[data-copy]");
  if (!button) return;
  const item = state.visibleItems[Number(button.getAttribute("data-copy"))];
  if (!item) return;
  copyText(item.answer, button, "Copy câu trả lời");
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

renderModeTabs();
showSavedDataFirst();
if (isDesktopPointer()) {
  focusSearch();
}
loadData().finally(() => {
  // Saved data is usable before the load ends, so never pull focus away from what is being used
  if (isDesktopPointer() && document.activeElement === document.body) {
    focusSearch();
  }
});
setInterval(refreshIfStale, REFRESH_EVERY_MS);
document.addEventListener("visibilitychange", refreshIfStale);
window.addEventListener("online", () => loadData({ silent: true }));
