// Tests read the bundled snapshot instead of Google, so a broken Sheet never breaks the suite.
import fs from "node:fs";

export const SNAPSHOT = JSON.parse(
  fs.readFileSync(new URL("../public/snapshot.json", import.meta.url), "utf8"),
);

const HEADERS = ["Sản phẩm", "Nhóm tình huống", "Câu hỏi / Tình huống khách", "Câu trả lời mẫu", "Ghi chú / Từ khóa"];
const quote = (value) => `"${String(value).replace(/"/g, '""')}"`;

export const SHEET_CSV = [
  HEADERS,
  ...SNAPSHOT.items.map((i) => [i.product, i.category, i.question, i.answer, i.notes]),
]
  .map((row) => row.map(quote).join(","))
  .join("\n");

export const REF_ERROR_CSV = '"#REF!","","","",""\n';

export function csvResponse(text) {
  return new Response(text, { headers: { "Content-Type": "text/csv; charset=utf-8" } });
}

/** Replace global fetch for one test; `reply(url)` returns a Response or throws. */
export function stubFetch(t, reply) {
  t.mock.method(globalThis, "fetch", async (url) => reply(String(url)));
}
