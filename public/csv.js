/**
 * RFC 4180-style CSV parser that handles quoted fields, commas,
 * escaped quotes, CRLF, and multiline cells.
 */
export function parseCsv(text) {
  const input = String(text ?? "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];

    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      continue;
    }

    if (char === ",") {
      row.push(field);
      field = "";
      continue;
    }

    if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      continue;
    }

    if (char === "\r") {
      continue;
    }

    field += char;
  }

  if (inQuotes || field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((cells) => cells.some((cell) => String(cell).trim() !== ""));
}

const HEADER_ALIASES = {
  product: ["sản phẩm / chủ đề", "sản phẩm/chủ đề", "sản phẩm", "san pham / chu de", "san pham", "product"],
  category: ["nhóm câu hỏi", "nhom cau hoi", "nhóm tình huống", "nhom tinh huong", "category", "nhóm"],
  question: [
    "khách hỏi gì / gặp tình huống gì?",
    "khách hỏi gì / gặp tình huống gì",
    "khách hỏi gì",
    "khach hoi gi / gap tinh huong gi",
    "câu hỏi / tình huống khách",
    "câu hỏi/tình huống khách",
    "câu hỏi",
    "cau hoi / tinh huong khach",
    "question",
  ],
  answer: [
    "câu trả lời mẫu (đọc hoặc copy gửi khách)",
    "câu trả lời mẫu",
    "câu trả lời",
    "cau tra loi mau",
    "answer",
  ],
  notes: [
    "lưu ý cho nhân viên",
    "luu y cho nhan vien",
    "ghi chú / từ khóa",
    "ghi chú/từ khóa",
    "ghi chú",
    "ghi chu / tu khoa",
    "lưu ý",
    "notes",
    "keywords",
  ],
};

function normalizeHeader(value) {
  return String(value ?? "")
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function findColumnIndex(headers, aliases) {
  const normalized = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const index = normalized.indexOf(alias);
    if (index !== -1) return index;
  }
  for (const alias of aliases) {
    if (alias.length < 6) continue;
    const index = normalized.findIndex((header) => header.includes(alias) || alias.includes(header));
    if (index !== -1) return index;
  }
  return -1;
}

function looksLikeHeaderRow(product, category, question, answer, notes) {
  const values = [product, category, question, answer, notes].map(normalizeHeader);
  const headerHits = values.filter((value) =>
    Object.values(HEADER_ALIASES).some((aliases) => aliases.includes(value)),
  ).length;
  return (
    headerHits >= 2 ||
    values[0] === "sản phẩm / chủ đề" ||
    values[0] === "san pham / chu de" ||
    values[2].includes("khách hỏi gì") ||
    values[2].includes("khach hoi gi")
  );
}

function cell(row, index) {
  if (index < 0 || index >= row.length) return "";
  return String(row[index] ?? "").trim();
}

export function rowsToItems(rows) {
  if (!rows.length) return [];

  const headers = rows[0];
  let productIdx = findColumnIndex(headers, HEADER_ALIASES.product);
  let categoryIdx = findColumnIndex(headers, HEADER_ALIASES.category);
  let questionIdx = findColumnIndex(headers, HEADER_ALIASES.question);
  let answerIdx = findColumnIndex(headers, HEADER_ALIASES.answer);
  let notesIdx = findColumnIndex(headers, HEADER_ALIASES.notes);

  const headerMatched = [productIdx, categoryIdx, questionIdx, answerIdx].every((idx) => idx !== -1);

  let dataRows = rows.slice(1);
  if (!headerMatched) {
    productIdx = 0;
    categoryIdx = 1;
    questionIdx = 2;
    answerIdx = 3;
    notesIdx = 4;
    const firstLooksLikeHeader =
      HEADER_ALIASES.product.includes(normalizeHeader(headers[0])) ||
      normalizeHeader(headers[0]).includes("sản phẩm") ||
      normalizeHeader(headers[0]).includes("san pham");
    dataRows = firstLooksLikeHeader ? rows.slice(1) : rows;
  }

  const items = [];
  dataRows.forEach((row, index) => {
    const product = cell(row, productIdx);
    const category = cell(row, categoryIdx);
    const question = cell(row, questionIdx);
    const answer = cell(row, answerIdx);
    const notes = cell(row, notesIdx);
    if (!product && !category && !question && !answer && !notes) return;
    if (looksLikeHeaderRow(product, category, question, answer, notes)) return;
    items.push({
      id: `row-${index + 1}`,
      product,
      category,
      question,
      answer,
      notes,
    });
  });

  return items;
}

export function looksLikeHtml(text) {
  const sample = String(text ?? "")
    .trim()
    .slice(0, 200)
    .toLowerCase();
  return (
    sample.startsWith("<!doctype html") ||
    sample.startsWith("<html") ||
    sample.includes("<head") ||
    sample.includes("accounts.google.com") ||
    sample.includes("sign in")
  );
}

export function looksLikeCsv(text) {
  const value = String(text ?? "").trim();
  if (!value || looksLikeHtml(value)) return false;
  const firstLine = value.split(/\r?\n/, 1)[0] ?? "";
  return firstLine.includes(",") || firstLine.includes(";") || /sản phẩm|san pham|câu hỏi/i.test(value);
}
