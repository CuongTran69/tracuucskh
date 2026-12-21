export const SPEC_SLOTS = [
  { key: "info", label: "Thông tin & Chất liệu", shortLabel: "Chất liệu & TT", order: 1 },
  { key: "size", label: "Kích thước", shortLabel: "Kích thước", order: 2 },
  { key: "style", label: "Màu sắc / Mẫu mã", shortLabel: "Màu / Mẫu", order: 3 },
  { key: "features", label: "Chế độ / Tính năng", shortLabel: "Chế độ & Tính năng", order: 4 },
  { key: "usage", label: "Công năng & Phạm vi", shortLabel: "Công năng", order: 5 },
  { key: "howto", label: "Cách dùng & Bảo quản", shortLabel: "Cách dùng", order: 6 },
  { key: "package", label: "Bộ SP & Phụ kiện", shortLabel: "Bộ SP & Phụ kiện", order: 7 },
  { key: "price", label: "Giá & Combo", shortLabel: "Giá & Combo", order: 8 },
  { key: "warnings", label: "Lưu ý & Điểm cấm", shortLabel: "Lưu ý & Cấm", order: 9 },
];

const SLOT_BY_KEY = new Map(SPEC_SLOTS.map((slot) => [slot.key, slot]));

function foldVi(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim();
}

export function isGeneralTopic(productName) {
  const norm = foldVi(productName);
  if (!norm) return true;
  return (
    norm === "chung" ||
    norm === "khac" ||
    norm.startsWith("quy dinh") ||
    norm.startsWith("kich ban") ||
    norm.startsWith("telesale")
  );
}

export function parseProductIdentity(productName) {
  const raw = String(productName ?? "").trim();
  const match = raw.match(/^([A-Za-z0-9_]+)\s*[-–—:]\s*(.+)$/);
  const code = match ? match[1].trim() : "";
  const name = match ? match[2].trim() : raw;
  const aliases = [];

  if (code) {
    aliases.push(code);
    const baseCode = code.split(/[_\s-]/)[0];
    if (baseCode && baseCode !== code) aliases.push(baseCode);
  }

  const modelMatches = name.match(/\b[A-Za-z]{1,4}\d{2,5}[A-Za-z0-9]*\b/g) || [];
  for (const model of modelMatches) {
    if (!aliases.includes(model)) aliases.push(model);
  }

  return {
    product: raw,
    code,
    name,
    aliases: [...new Set(aliases)],
  };
}

function classifyNumberedSlot(question) {
  const match = String(question ?? "").match(/^\s*([1-9])\s*\./);
  if (!match) return "";
  const index = Number(match[1]) - 1;
  return SPEC_SLOTS[index]?.key || "";
}

function classifyLegacySlot(item) {
  const q = foldVi(item.question);
  const cat = foldVi(item.category);
  if (/gia|combo|upsale|zippo|nham.*hop/.test(q) || cat.includes("gia")) return "price";
  if (/anh that|video/.test(q) || cat.includes("anh")) return "style";
  if (/kich thuoc/.test(q)) return "size";
  if (/chat lieu|can nang/.test(q)) return "info";
  if (/tu xoay|chinh sang|doi mau/.test(q)) return "features";
  if (/cach dan|ve sinh/.test(q)) return "howto";
  if (/wifi|dung cho may|binh nao/.test(q)) return "usage";
  if (/kem/.test(q)) return "package";
  if (cat.includes("luu y")) return "warnings";
  return "info";
}

function stripConversationalFluff(text) {
  let out = String(text ?? "").trim();
  if (!out) return "";

  // Drop closing customer-order CTAs
  out = out
    .replace(
      /(?:^|[.\n])\s*(?:Lấy từ [^.\n]*?\.\s*)?Anh\/chị\s+(?:đặt hàng|lấy|ưng|chọn|muốn|cần)[^.\n]*(?:lên đơn|gửi sớm|nhắn em|báo em|nhé|ạ)[.!?]?/gi,
      "",
    )
    .replace(/(?:^|[.\n])\s*Để lại sđt[^.\n]*[.!?]?/gi, "")
    .replace(/,?\s*em bỏ kèm vào đơn cho anh\/chị luôn nhé\??/gi, "")
    .replace(/\s*Anh\/chị lấy[^.\n]*$/gi, "");

  // Strip polite opening prefixes cleanly
  out = out
    .replace(
      /^(?:Dạ\s+(?:vâng\s+)?(?:tiện đơn[^,]*,\s*)?(?:đây là\s+|hiện\s+|với\s+|cách lắp rất đơn giản:\s*|khi dùng\s+)?)?(?:anh\/chị\s+)?/i,
      "",
    )
    .replace(/^bên em\s+(?:đang\s+)?(?:bán|chạy|có)\s+(?:theo\s+)?/i, "")
    .replace(/^(?:mỗi sản phẩm|sản phẩm|bộ sản phẩm|đây)\s+(?:là\s+|làm bằng\s+)?/i, (m) =>
      m.toLowerCase().includes("làm bằng") ? "Làm bằng " : "",
    );

  // Replace conversational pronouns & polite sentence particles (Unicode-safe boundaries, not \b)
  out = out
    .replace(/\bbên em\b/gi, "shop")
    .replace(/\bnhà mình\b/gi, "gia đình")
    .replace(/\banh\/chị\s+(?:cứ\s+|nhớ\s+|giúp\s+em\s+|vui lòng\s+)?/gi, "")
    .replace(/(?:,\s*)?\banh\/chị\s+nhé(?=[.!?,;)\s]|$)/gi, "")
    .replace(/(?<=\s)(?:được\s+ạ|rồi\s+ạ|luôn\s+ạ|ngay\s+ạ|thôi\s+ạ|nhé|nha|ạ)(?=[.!?,;)\s]|$)/gi, "")
    .replace(/\bshop\s+sẽ kiểm lại khi hàng về kho\b/gi, "chờ kiểm mẫu thật khi về kho")
    .replace(/\bhiện đang chờ đo mẫu thật khi hàng về kho\b/gi, "chờ đo mẫu thật khi về kho")
    .replace(/\bchưa rõ nên shop chưa (?:hứa|cam kết)\b/gi, "chưa rõ — không hứa")
    .replace(/\bchưa rõ nên chưa cam kết\b/gi, "chưa rõ — không cam kết")
    .replace(/\bshop hiện chưa rõ\b/gi, "chưa rõ")
    .replace(/\bshop không\b/gi, "không")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/,\s*([.!?])/g, "$1")
    .trim();

  if (out) {
    out = out[0].toUpperCase() + out.slice(1);
  }
  return out;
}

function splitCleanLines(text) {
  const raw = String(text ?? "").trim();
  if (!raw) return [];

  const lines = [];
  for (const block of raw.split(/\r?\n+/)) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("•") || trimmed.startsWith("-")) {
      lines.push(trimmed.replace(/^[•-]\s*/, "").trim());
      continue;
    }
    const parts = trimmed
      .split(/(?<=[.!?])\s+(?=[A-ZĐÂĂÊÔƠƯ0-9⚠️])/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length) lines.push(...parts);
    else lines.push(trimmed);
  }
  return lines;
}

function extractExclusions(text, bucket) {
  const source = String(text ?? "");
  const match = source.match(/Loại trừ(?:\s*:|\s+)(?!là\b)([^.\n]+(?:\.[^.\n]*)?)/i);
  if (match) {
    const items = match[1]
      .replace(/\.$/, "")
      .split(/[,;]|(?:\s+và\s+)/i)
      .map((part) =>
        cleanLineEnd(
          part
            .replace(/(?:,\s*)?(?:^|\s)anh\/chị(?:\s+(?:nhé|ạ))?(?=[.!?,;)\s]|$)/gi, "")
            .replace(/(?<=\s)(?:nhé|nha|ạ)(?=[.!?,;)\s]|$)/gi, ""),
        ),
      )
      .filter(Boolean);
    for (const item of items) {
      if (!bucket.some((existing) => foldVi(existing) === foldVi(item))) {
        bucket.push(item);
      }
    }
  }
  return source.replace(/\s*Loại trừ(?:\s*:|\s+)[^.\n]+\.?/gi, "").trim();
}

function cleanLineEnd(line) {
  return String(line ?? "")
    .replace(/\s*[.;]+\s*$/, "")
    .trim();
}

function lineTokens(text) {
  return new Set(
    foldVi(text)
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !["va", "la", "co", "cho", "khi", "cua", "de", "nhung", "cac", "roi", "duoc", "rat", "nhe"].includes(t)),
  );
}

function extractNumbers(text) {
  return (String(text ?? "").match(/\d+(?:[.,]\d+)?/g) || []).join("|");
}

function isRedundantLine(candidate, existingLines, slotKey = "") {
  const candNorm = foldVi(candidate).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!candNorm) return true;

  const candNums = extractNumbers(candNorm);
  const candTokens = lineTokens(candidate);
  for (const existing of existingLines) {
    const exNorm = foldVi(existing).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    if (exNorm === candNorm) return true;
    // Never fuzzy-dedup lines with different numbers (e.g. price tiers 2 đèn 179k vs 3 đèn 239k)
    if (slotKey === "price" || candNums !== extractNumbers(exNorm)) continue;
    if (exNorm.length >= 14 && candNorm.length >= 14) {
      if (exNorm.includes(candNorm) || candNorm.includes(exNorm)) return true;
    }
    if (candTokens.size >= 4) {
      const exTokens = lineTokens(existing);
      if (exTokens.size >= 4) {
        let overlap = 0;
        for (const t of candTokens) {
          if (exTokens.has(t)) overlap += 1;
        }
        const minSize = Math.min(candTokens.size, exTokens.size);
        if (overlap / minSize >= 0.75) return true;
      }
    }
  }
  return false;
}

function extractNoteBullets(notes, slotKey) {
  if (!notes) return [];
  const raw = String(notes ?? "").trim();
  const segments = raw
    .split(/\s*\|\s*|(?<=[.!?])\s+(?=[A-ZĐÂĂÊÔƠƯ⚠️])/)
    .map((s) => cleanLineEnd(s))
    .filter(Boolean);

  return segments.filter((seg) => {
    const f = foldVi(seg);
    if (!f) return false;
    if (f.startsWith("khong tu bia")) return false;
    if (slotKey === "price" && f.startsWith("tuyet doi khong tu bia gia")) return false;
    return true;
  });
}

function buildRowBullets(item, slotKey, exclusionsBucket) {
  const rawNotes = extractExclusions(item.notes || "", exclusionsBucket);
  const rawAnswer = extractExclusions(item.answer || "", exclusionsBucket);

  const noteLines = extractNoteBullets(rawNotes, slotKey);
  const answerLines = splitCleanLines(rawAnswer)
    .map((line) => cleanLineEnd(stripConversationalFluff(line)))
    .filter((line) => {
      if (!line) return false;
      const f = foldVi(line);
      // Drop pure conversational upsale pitch on row 9 when notes already carry concrete rules
      if (slotKey === "warnings" && /^(?:tien don|bo kem vào don|uu dai mua kem)/.test(f) && noteLines.length > 0) {
        return false;
      }
      if (/^(?:gia|combo|ban theo combo|co gia|co \d+ combo):?$/.test(f)) return false;
      if (slotKey === "price" && /(?:shop (?:co|ban)|co \d+ combo|co gia):?$/.test(f)) return false;
      if (/^(?:hien đang cho|cho đo mau that|dang cho đo mau that)/.test(f) && noteLines.length > 0) return false;
      return true;
    });

  // For slot 9 (Lưu ý & Điểm cấm), prioritize notes (which hold crisp rules/warnings)
  // For slot 8 (Giá & Combo), keep price bullets first, then notes
  // For slots 1-7, merge concise answer facts + extra unique facts from notes
  const ordered =
    slotKey === "warnings"
      ? [...noteLines, ...answerLines]
      : [...answerLines, ...noteLines];

  const merged = [];
  for (const line of ordered) {
    if (isRedundantLine(line, merged, slotKey)) continue;
    merged.push(line);
  }
  return merged;
}

function buildLegacyProductRows(items, exclusionsBucket) {
  const slotLines = new Map();
  const addLine = (slotKey, line) => {
    const clean = cleanLineEnd(line);
    if (!clean) return;
    if (!slotLines.has(slotKey)) slotLines.set(slotKey, []);
    const list = slotLines.get(slotKey);
    if (!isRedundantLine(clean, list, slotKey)) list.push(clean);
  };

  for (const item of items) {
    const slotKey = classifyLegacySlot(item);
    const lines = buildRowBullets(item, slotKey, exclusionsBucket);
    for (const line of lines) {
      const f = foldVi(line);
      if (slotKey === "style" && /^em gui anh va video/.test(f)) {
        continue;
      }
      if (slotKey === "style" && /lap thu sang moi tra tien/.test(f)) {
        addLine("style", "Cho kiểm tra & lắp thử sáng mới thanh toán");
        continue;
      }
      if (/(?:nhua pvc|dong thau|silicon deo|sticker mong)/.test(f)) {
        if (/nhua pvc/.test(f)) addLine("info", "Nhựa PVC");
        if (/dong thau/.test(f) && /110g/.test(f)) addLine("info", "Đồng thau nguyên chất, nặng ~110g");
        if (/silicon/.test(f) && /8x8x2/.test(f)) addLine("info", "Silicon dẻo, rửa sạch dùng lại nhiều lần");
      }
      if (/2 lop loc/.test(f)) {
        addLine("features", "Có 2 lớp lọc dễ tháo rửa");
      }
      if (/20\s*cm.*10\s*cm|size 20x10|11[.,]5x12|8x8x2/.test(f)) {
        const sizeMatch = line.match(/(?:cao\s*\d+[^,.]*|\d+(?:[.,]\d+)?\s*[×x]\s*\d+(?:[.,]\d+)?(?:\s*[×x]\s*\d+(?:[.,]\d+)?)?\s*cm)/i);
        if (sizeMatch) addLine("size", sizeMatch[0]);
        if (/dui xoáy e27|dui xoáy|e27|khong kem dui/.test(f)) {
          addLine("package", "Lắp đui xoáy E27 thông dụng; chỉ bán bóng, không kèm đui dây");
        }
        if (/hop binh mieng loe/.test(f)) {
          addLine("usage", "Hợp bình miệng loe & bình trụ (không vừa bình miệng chum bé)");
          addLine("package", "Chỉ bán lưới, không kèm lọ hoa");
        }
        continue;
      }
      if (/dui xoáy e27|dui xoáy|e27|khong kem dui/.test(f)) {
        addLine("package", "Lắp đui xoáy E27 thông dụng; chỉ bán bóng, không kèm đui dây");
        continue;
      }
      if (/hop binh mieng loe/.test(f)) {
        addLine("usage", "Hợp bình miệng loe & bình trụ (không vừa bình miệng chum bé)");
        addLine("package", "Chỉ bán lưới, không kèm lọ hoa");
        continue;
      }
      if (/sticker|pin sac/.test(f)) {
        addLine("info", "Dạng sticker mỏng, không cần pin sạc");
        addLine("howto", "Bóc dán sau lưng điện thoại, dùng bền đến khi tự bóc");
        addLine("usage", "Dùng cho máy 4G và 5G");
        continue;
      }
      if (/chi ho tro kich song sim/.test(f)) {
        addLine("usage", "Chỉ hỗ trợ sóng SIM — không kích Wi-Fi; nơi mất sóng hẳn không tự có sóng");
        continue;
      }
      if (/khong hua|luu y:|khuyen|chi moi|khach hay nham|ban tu \d+ chai|tren pancake/i.test(f)) {
        addLine("warnings", line);
        continue;
      }
      if (/^(?:cao 20cm|trong luong chuan)/.test(f)) continue;
      addLine(slotKey, line);
    }
  }

  return SPEC_SLOTS.filter((slot) => slotLines.has(slot.key)).map((slot) => ({
    key: slot.key,
    label: slot.label,
    shortLabel: slot.shortLabel,
    order: slot.order,
    lines: slotLines.get(slot.key),
    rawQuestions: items.map((it) => it.question),
    pending: slotLines.get(slot.key).some((l) => /chua ro|cho bo sung|cho do|check mau/i.test(foldVi(l))),
    hasWarning:
      slot.key === "warnings" ||
      slotLines.get(slot.key).some((l) => /(?:khong |tuyet doi|canh bao|⚠️|cam ket)/i.test(foldVi(l))),
  }));
}

function buildNumberedProductRows(items, exclusionsBucket) {
  const slotMap = new Map();

  for (const item of items) {
    const slotKey = classifyNumberedSlot(item.question) || classifyLegacySlot(item);
    const lines = buildRowBullets(item, slotKey, exclusionsBucket);
    if (!lines.length) continue;

    if (!slotMap.has(slotKey)) {
      slotMap.set(slotKey, {
        lines: [],
        rawQuestions: [],
      });
    }
    const entry = slotMap.get(slotKey);
    entry.rawQuestions.push(item.question);
    for (const line of lines) {
      if (!isRedundantLine(line, entry.lines, slotKey)) {
        entry.lines.push(line);
      }
    }
  }

  return SPEC_SLOTS.filter((slot) => slotMap.has(slot.key)).map((slot) => {
    const entry = slotMap.get(slot.key);
    return {
      key: slot.key,
      label: slot.label,
      shortLabel: slot.shortLabel,
      order: slot.order,
      lines: entry.lines,
      rawQuestions: entry.rawQuestions,
      pending: entry.lines.some((l) => /chua ro|cho bo sung|cho do|check mau|chua do/i.test(foldVi(l))),
      hasWarning:
        slot.key === "warnings" ||
        entry.lines.some((l) => /(?:tuyet doi|canh bao|⚠️|khong ban|khong dung|khong hua|bat buoc)/i.test(foldVi(l))),
    };
  });
}

function extractHighlightsAndBadges(rows, isUpdatedSchema) {
  const allText = rows.flatMap((row) => row.lines).join(" · ");
  const folded = foldVi(allText);
  const badges = [];
  const highlights = [];

  if (!isUpdatedSchema) {
    badges.push({ text: "Mẫu cũ", tone: "muted" });
  }

  const priceRow = rows.find((row) => row.key === "price");
  if (priceRow) {
    const priceText = priceRow.lines.join(" | ");
    if (/cho bo sung gia/i.test(foldVi(priceText))) {
      badges.push({ text: "Chờ chốt giá", tone: "warn" });
    } else {
      const firstPrice = priceRow.lines.find((line) => /\d+k/i.test(line));
      if (firstPrice) {
        const compactPrice = firstPrice.replace(/\s*\(miễn ship\)/gi, " FS").replace(/\s*\(tổng [^)]+\)/gi, "");
        highlights.push({ label: "Giá", value: compactPrice });
      }
    }
  }

  const sizeRow = rows.find((row) => row.key === "size");
  if (sizeRow) {
    const sizeText = sizeRow.lines.join(" ");
    const dim = sizeText.match(/(?:cao(?:\s+tổng\s+thể)?(?:\s+khoảng)?\s*~?\s*\d+(?:[.,]\d+)?\s*cm|\d+(?:[.,]\d+)?\s*[×x]\s*\d+(?:[.,]\d+)?(?:\s*[×x]\s*\d+(?:[.,]\d+)?)?\s*cm)/i);
    if (dim) {
      highlights.push({
        label: "KT",
        value: dim[0].replace(/\s*x\s*/gi, "×").replace(/^cao(?:\s+tổng\s+thể)?(?:\s+khoảng)?/i, "Cao").replace(/\s{2,}/g, " "),
      });
    } else if (/chua ro|cho do/i.test(foldVi(sizeText))) {
      highlights.push({ label: "KT", value: "Chờ đo mẫu thật" });
    }
  }

  const weightMatch = allText.match(/(?<![A-Za-z0-9])~?\d+(?:[.,–-]\d+)?\s*(?:gam|gram|kg|g(?![A-Za-z0-9]))(?:\/(?:cái|bộ))?/);
  if (weightMatch) {
    highlights.push({ label: "Nặng", value: weightMatch[0] });
  }

  if (/18 tuoi/i.test(folded)) {
    badges.push({ text: "Chỉ bán 18+", tone: "danger" });
  }
  if (/j&t|pin lithium/i.test(folded)) {
    badges.push({ text: "Pin · Tránh J&T", tone: "danger" });
  }
  if (/12v.*24v|24v.*12v/i.test(folded)) {
    badges.push({ text: "Hỏi xe 12V/24V", tone: "warn" });
  }
  if (/dau cam dc|dau dc/i.test(folded)) {
    badges.push({ text: "Hỏi cỡ đầu DC", tone: "warn" });
  }
  if (/khong van nguoc/i.test(folded)) {
    badges.push({ text: "Cấm vặn ngược", tone: "warn" });
  }
  if (/dau nong|dau soi/i.test(folded)) {
    badges.push({ text: "Cấm dầu nóng", tone: "warn" });
  }

  return { badges, highlights };
}

export function buildProductSpecs(items = []) {
  const grouped = new Map();
  for (const item of items) {
    const product = String(item?.product ?? "").trim();
    if (!product || isGeneralTopic(product)) continue;
    if (!grouped.has(product)) grouped.set(product, []);
    grouped.get(product).push(item);
  }

  const specs = [];
  for (const [product, productItems] of grouped.entries()) {
    const identity = parseProductIdentity(product);
    const numberedCount = productItems.filter((item) => classifyNumberedSlot(item.question)).length;
    const isUpdatedSchema = numberedCount >= 5;
    const exclusions = [];

    const rows = isUpdatedSchema
      ? buildNumberedProductRows(productItems, exclusions)
      : buildLegacyProductRows(productItems, exclusions);

    const { badges, highlights } = extractHighlightsAndBadges(rows, isUpdatedSchema);

    specs.push({
      id: `spec-${identity.code || identity.name}`,
      product,
      code: identity.code,
      name: identity.name,
      aliases: identity.aliases,
      isUpdatedSchema,
      rowCount: productItems.length,
      rows,
      exclusions,
      badges,
      highlights,
      sourceItems: productItems,
    });
  }

  // Sort updated products first (or keep Sheet order? Wait: keeping updated 9-row products first makes them immediately front and center!)
  specs.sort((a, b) => Number(b.isUpdatedSchema) - Number(a.isUpdatedSchema));
  return specs;
}

export function formatSpecPlainText(spec) {
  const header = spec.code ? `[${spec.code}] ${spec.name}` : spec.product;
  const lines = [header];
  for (const row of spec.rows) {
    lines.push(`• ${row.shortLabel}: ${row.lines.join(" | ")}`);
  }
  if (spec.exclusions.length) {
    lines.push(`• Loại trừ (không phải): ${spec.exclusions.join(", ")}`);
  }
  return lines.join("\n");
}
