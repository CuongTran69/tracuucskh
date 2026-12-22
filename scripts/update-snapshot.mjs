// Refresh public/snapshot.json, the bundled backup shown when the Sheet is down on a new device.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { loadQaData } from "../lib/sheets.js";

const SCRIPT = fileURLToPath(import.meta.url);
const FILE = fileURLToPath(new URL("../public/snapshot.json", import.meta.url));
const MIN_KEEP_RATIO = 0.8;
// The file lands in git history for good, so account and phone numbers stay in the Sheet only
const LONG_NUMBER_RE = /\d(?:[ .-]?\d){8,}/;

const PRIVATE_NOTICE =
  "[Bản lưu không có số tài khoản/điện thoại] Hỏi quản lý để lấy số đúng, không gửi câu này cho khách.";

// Replace the whole text, since names next to the number are private too. The row stays searchable.
function hidePrivateNumbers(item) {
  return Object.fromEntries(
    Object.entries(item).map(([key, value]) => [key, LONG_NUMBER_RE.test(String(value)) ? PRIVATE_NOTICE : value]),
  );
}

/** Returns `{ items, hidden }`, or `{ error }` when the Sheet must not replace the current backup. */
export function buildSnapshot(payload, previousCount, force = false) {
  if (payload.source !== "sheet") return { error: payload.warning };
  const items = payload.items.map(hidePrivateNumbers);
  if (items.length < previousCount * MIN_KEEP_RATIO && !force) {
    return { error: `Sheet chỉ còn ${items.length} dòng, bản cũ có ${previousCount}. Thêm --force nếu đúng ý.` };
  }
  const hidden = items.filter((item, n) => JSON.stringify(item) !== JSON.stringify(payload.items[n])).length;
  return { items, hidden };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === SCRIPT) {
  const payload = await loadQaData({ bypassCache: true });
  const previousCount = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")).items.length : 0;
  const { items, hidden, error } = buildSnapshot(payload, previousCount, process.argv.includes("--force"));
  if (error) {
    console.error(`Không cập nhật: ${error}`);
    process.exit(1);
  }
  const rows = items.map((item) => `    ${JSON.stringify(item)}`).join(",\n");
  fs.writeFileSync(FILE, `{\n  "updatedAt": ${JSON.stringify(payload.updatedAt)},\n  "items": [\n${rows}\n  ]\n}\n`);
  console.log(`Đã lưu ${items.length} dòng vào public/snapshot.json, ẩn số tài khoản/điện thoại ở ${hidden} dòng`);
}
