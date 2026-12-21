export function normalizeVi(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

export function normalizeSearchText(value) {
  const raw = String(value ?? "").trim();
  if (/^\.{1,3}$/.test(raw)) return "cham";
  return normalizeVi(raw)
    .replace(/\bwi[\s-]*fi\b/g, "wifi")
    .replace(/wi[\s-]*fi/g, "wifi")
    .replace(/\btq[\s-]*(\d{2,4})\b/g, "tq$1")
    .replace(/(\d+)\s*ml\b/g, "$1ml")
    .replace(/\be\s*27\b/g, "e27")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function queryWords(query) {
  return normalizeVi(query)
    .split(/\s+/)
    .map((word) => word.trim())
    .filter(Boolean);
}

// Pure Vietnamese conversational fillers that rarely distinguish Q&A entries.
const PURE_STOPWORDS = new Set([
  "khach",
  "keu",
  "di",
  "nhe",
  "a",
  "da",
  "oi",
  "lam",
  "the",
  "vay",
  "thi",
  "roi",
  "gi",
  "luon",
  "nay",
  "kia",
  "em",
  "shop",
  "minh",
  "ko",
  "k",
  "hok",
  "khong",
  "dk",
  "duoc",
  "la",
  "nao",
  "voi",
  "bi",
  "cai",
]);

// Words that are fillers in some sentences ("dat qua", "anh oi", "nha ban")
// but essential content in others ("xin qua", "xem anh", "nguoi nha", "dia chi", "ha noi").
const AMBIGUOUS_STOPWORDS = new Set([
  "anh",
  "chi",
  "nha",
  "qua",
  "ma",
  "cho",
  "noi",
  "ha",
  "co",
  "sao",
  "xem",
  "thu",
  "dc",
]);

const STOPWORDS = new Set([...PURE_STOPWORDS, ...AMBIGUOUS_STOPWORDS]);

const KEEP_WITH_NEIGHBOR = [
  ["bao", "nhieu"],
  ["don", "cu"],
  ["may", "ngay"],
  ["bn", "ngay"],
  ["ha", "noi"],
  ["nguoi", "nha"],
  ["bat", "ma"],
  ["dia", "chi"],
  ["ma", "van"],
  ["van", "don"],
  ["cho", "khac"],
  ["cho", "xem"],
  ["cho", "kiem"],
  ["xem", "anh"],
  ["anh", "that"],
  ["gui", "anh"],
  ["chup", "anh"],
  ["xem", "hang"],
  ["xem", "truoc"],
  ["dung", "thu"],
  ["thu", "hang"],
  ["lap", "thu"],
  ["xin", "qua"],
  ["tang", "qua"],
  ["gui", "qua"],
  ["chi", "gui"],
  ["chi", "nhan"],
  ["chi", "co"],
  ["sao", "co"],
  ["sao", "biet"],
  ["tai", "sao"],
  ["co", "so"],
  ["chua", "co"],
  ["dang", "noi"],
  ["chua", "noi"],
  ["noi", "xau"],
  ["ko", "nghe"],
  ["khong", "nghe"],
  ["chua", "nghe"],
];

const PRESERVED_PHRASES = [
  "khong co nhu cau",
  "ko co nhu cau",
  "khong nhan",
  "ko nhan",
  "khong hieu qua",
  "ko hieu qua",
  "khong cho kiem",
  "ko cho kiem",
  "khong cho xem",
  "ko cho xem",
  "khong xuat",
  "khong bat may",
  "khong nghe may",
  "ko nghe may",
];

const ADDRESS_DC_CONTEXT = new Set([
  "doi",
  "sua",
  "sai",
  "nham",
  "thieu",
  "gui",
  "shop",
  "viet",
  "khac",
  "xin",
  "chi",
]);

const SYNONYM_GROUPS = [
  ["ck", "stk", "vib", "chuyen khoan", "chuyen khoang", "so tai khoan", "tai khoan", "ngan hang", "bank"],
  ["fs", "freeship", "free ship", "mien ship", "mien phi ship", "phi ship", "giam ship", "bot ship", "ho tro ship", "xin ship"],
  ["sdt", "dt", "so dien thoai", "dien thoai"],
  ["bom", "hoan don", "huy don", "khong nhan", "tu choi nhan", "bom hang"],
  ["mac", "dat", "gia cao", "che mac", "che dat"],
  ["den long", "den lg", "phuc loc tho", "tq87"],
  ["tau", "bat ma", "ma dao", "tq13", "tau dong"],
  ["kich song", "kic song", "kic", "kich sog", "mieng dan", "tq81"],
  ["luoi", "cam hoa", "tq85", "luoi cam hoa"],
  ["xit", "nhua", "phuc hoi nhua", "200ml", "tq56", "xit phuc hoi nhua"],
  ["duoi", "dui", "dui den", "duoi den"],
  ["bn", "bao nhieu"],
  ["sai", "nham"],
  ["vo", "be", "nut", "meo", "hu", "hong", "hang loi", "bao loi", "bi loi", "hang hong"],
  ["tang", "kem"],
  ["nho", "hep", "chum", "mieng chum", "mieng hep", "mieng nho"],
  ["giam", "bot", "ho tro", "uu dai"],
  ["nang", "gam", "gram", "kg", "can nang", "110g"],
  ["full", "song yeu", "mat song", "wifi", "full song"],
  ["lua dao", "so lua", "so bi lua", "so lua dao", "khong hieu qua"],
  ["bao lau", "may ngay", "bn ngay", "bao nhieu ngay"],
  ["kiem", "kiem tra", "check", "dong kiem"],
  ["zalo", "zl"],
  ["so luong", "sl"],
  ["bao hanh", "bh", "doi tra"],
  ["kich thuoc", "size", "sz"],
  ["ib", "inbox", "cham", "nhan cham", "quan tam", "qt"],
  ["cuoi thang", "chua co luong", "het tien", "chua co tien", "doi luong"],
  ["hoa don", "vat", "xuat hoa don"],
  ["buu ta", "shipper"],
];

const KNOWN_PRODUCT_ALIASES = [
  { code: "tq87", phrases: ["den lg", "den long", "phuc loc tho"] },
  { code: "tq13", phrases: ["tau dong", "bat ma", "ma dao", "zippo"] },
  { code: "tq81", phrases: ["kich song", "kic song", "kich sog", "mieng dan"] },
  { code: "tq85", phrases: ["luoi", "cam hoa"] },
  { code: "tq56", phrases: ["xit phuc hoi", "phuc hoi nhua", "200ml", "chai xit", "1 chai", "2 chai", "4 chai"] },
];

const GENERIC_TOKENS = new Set(["hang", "ngay", "gia", "ship", "giao", "don", "den", "binh", "song", "gui", "nhan"]);

const TYPO_ALIASES = new Map([
  ["sog", "song"],
  ["song", "sog"],
  ["khoang", "khoan"],
  ["khoan", "khoang"],
]);

const PRODUCT_CODE_RE = /^tq\d{2,4}$/;
const itemIndexCache = new WeakMap();
const preparedQueryCache = new Map();

export function itemHaystack(item) {
  return [item.product, item.category, item.question, item.answer, item.notes]
    .map((part) => String(part ?? ""))
    .join(" ");
}

export function productGroup(product) {
  const value = normalizeSearchText(product);
  const codeMatch = value.match(/\btq\d{2,4}\b/);
  if (codeMatch) return codeMatch[0];
  if (value.includes("telesale")) return "telesale";
  if (value.includes("chung")) return "chung";
  return "other";
}

function tokenizeNormalized(norm) {
  const tokens = [];
  let start = -1;
  for (let i = 0; i <= norm.length; i += 1) {
    const isWord = i < norm.length && /[a-z0-9]/.test(norm[i]);
    if (isWord && start === -1) start = i;
    if (!isWord && start !== -1) {
      tokens.push({ text: norm.slice(start, i), start, end: i });
      start = -1;
    }
  }
  return tokens;
}

function isProductCode(value) {
  return PRODUCT_CODE_RE.test(value);
}

function getIndexedField(text) {
  const norm = normalizeSearchText(text);
  return {
    norm,
    tokens: tokenizeNormalized(norm).map((token) => token.text),
  };
}

function getIndexedItem(item) {
  if (!item || typeof item !== "object") {
    return {
      group: productGroup(item?.product),
      product: getIndexedField(item?.product),
      category: getIndexedField(item?.category),
      question: getIndexedField(item?.question),
      notes: getIndexedField(item?.notes),
      answer: getIndexedField(item?.answer),
    };
  }
  const cached = itemIndexCache.get(item);
  if (
    cached &&
    cached.rawProduct === item.product &&
    cached.rawCategory === item.category &&
    cached.rawQuestion === item.question &&
    cached.rawNotes === item.notes &&
    cached.rawAnswer === item.answer
  ) {
    return cached.indexed;
  }

  const product = getIndexedField(item.product);
  const category = getIndexedField(item.category);
  const question = getIndexedField(item.question);
  const notes = getIndexedField(item.notes);
  const answer = getIndexedField(item.answer);
  const indexed = {
    group: productGroup(item.product),
    product,
    category,
    question,
    notes,
    answer,
    primaryFields: [product, category, question, notes],
    allFields: [product, category, question, notes, answer],
    primaryText: `${question.norm} ${notes.norm} ${category.norm}`,
    fullText: `${question.norm} ${notes.norm} ${category.norm} ${answer.norm}`,
  };
  itemIndexCache.set(item, {
    rawProduct: item.product,
    rawCategory: item.category,
    rawQuestion: item.question,
    rawNotes: item.notes,
    rawAnswer: item.answer,
    indexed,
  });
  return indexed;
}

function editDistanceAtMost1(a, b) {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;

  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (la > lb) i += 1;
    else if (lb > la) j += 1;
    else {
      i += 1;
      j += 1;
    }
  }
  if (i < la || j < lb) edits += 1;
  return edits <= 1;
}

function isAdjacentTransposition(a, b) {
  if (a.length !== b.length || a.length < 4) return false;
  let diffs = [];
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) diffs.push(i);
    if (diffs.length > 2) return false;
  }
  return diffs.length === 2 && diffs[1] === diffs[0] + 1 && a[diffs[0]] === b[diffs[1]] && a[diffs[1]] === b[diffs[0]];
}

function wordMatchesToken(token, word) {
  if (!token || !word) return false;
  if (token === word) return true;
  if (TYPO_ALIASES.get(word) === token || TYPO_ALIASES.get(token) === word) return true;
  if (isProductCode(word) || isProductCode(token)) return token === word;
  if (word.length >= 4 && token.startsWith(word) && !STOPWORDS.has(token)) return true;

  const minLen = Math.min(word.length, token.length);
  const maxLen = Math.max(word.length, token.length);
  if (maxLen < 4 || minLen < 3) return false;
  if (word[0] !== token[0]) return false;
  if (STOPWORDS.has(token) || STOPWORDS.has(word)) return false;

  if (maxLen - minLen === 0) {
    if (minLen >= 5 && isAdjacentTransposition(token, word)) return true;
    return minLen >= 5 && word[word.length - 1] === token[token.length - 1] && editDistanceAtMost1(token, word);
  }
  if (maxLen - minLen !== 1) return false;
  if (word[word.length - 1] !== token[token.length - 1]) return false;

  const shorter = word.length < token.length ? word : token;
  const longer = word.length < token.length ? token : word;
  let prefix = 0;
  while (prefix < shorter.length && shorter[prefix] === longer[prefix]) prefix += 1;
  if (prefix < 2) return false;
  return editDistanceAtMost1(token, word);
}

function hasAny(text, patterns) {
  return patterns.some((pattern) => text.includes(pattern));
}

function detectIntents(normQuery) {
  const text = ` ${normQuery} `;
  const intents = [];

  const scam = hasAny(text, [
    " so lua ",
    " so bi lua ",
    " so lua dao ",
    " lua dao ",
    " so mua ",
    " boc phot ",
  ]);
  if (scam) intents.push("scam");

  const missingPhone = hasAny(text, [
    " thieu sdt ",
    " chua gui sdt ",
    " chua co sdt ",
    " khong co sdt ",
    " ko co sdt ",
    " chi gui dia chi ",
    " gui moi dia chi ",
    " moi dia chi ",
  ]);
  if (missingPhone) intents.push("missing_phone");

  const missingAddress = hasAny(text, [
    " thieu dia chi ",
    " chua gui dia chi ",
    " chua co dia chi ",
    " khong co dia chi ",
    " ko co dia chi ",
    " chi gui sdt ",
    " gui moi sdt ",
    " moi sdt ",
  ]);
  if (missingAddress) intents.push("missing_address");

  const editOrder = hasAny(text, [
    " doi dia chi ",
    " sua dia chi ",
    " doi sdt ",
    " sua sdt ",
    " doi so luong ",
    " sua so luong ",
    " doi combo ",
    " sua don ",
    " sau khi dat ",
  ]);
  if (editOrder) intents.push("edit_order");

  const wrongNumber = text.includes(" nham so ");
  if (wrongNumber) intents.push("wrong_number");

  const phoneSource =
    !scam &&
    !missingPhone &&
    !missingAddress &&
    !editOrder &&
    !wrongNumber &&
    hasAny(text, [
      " sao co so ",
      " sao biet so ",
      " tai sao co so ",
      " tai sao biet so ",
      " lay so o dau ",
      " o dau co so ",
      " sao co sdt ",
      " tai sao co sdt ",
      " lay so ",
      " co so cua ",
      " so dt ",
      " co so ",
      " so dien thoai ",
      " sdt ",
    ]);
  if (phoneSource) intents.push("phone");

  const returnTime = hasAny(text, [" doi tra ", " bao hanh ", " bh "]);
  if (returnTime) intents.push("return");

  const expressShip = hasAny(text, [" hoa toc ", " giao gap ", " ship gap ", " can gap ", " trong ngay "]);
  if (expressShip) intents.push("express_ship");

  const reschedule = hasAny(text, [
    " hen lai ",
    " hen giao ",
    " doi ngay nhan ",
    " doi ngay giao ",
    " doi lich ",
    " hom khac giao ",
    " ngay khac giao ",
  ]);
  if (reschedule) intents.push("reschedule");

  const oneItemShip =
    hasAny(text, [" 1 cai ", " 1 chiec ", " 1 bo ", " 1 mieng ", " 1 chai ", " 1 den ", " mua 1 ", " le 1 "]) &&
    hasAny(text, [" ship ", " mien ship ", " free ship ", " freeship ", " fs "]);
  if (oneItemShip) intents.push("one_item_ship");

  const shipFee =
    !oneItemShip &&
    hasAny(text, [" giam ship ", " bot ship ", " ho tro ship ", " xin ship ", " giam phi ship ", " xin mien ", " mien ship "]);
  if (shipFee) intents.push("ship_fee");

  const giftDiscount = hasAny(text, [" giam gia ", " xin qua ", " tang qua ", " khuyen mai ", " uu dai ", " bot gia "]);
  if (giftDiscount) intents.push("gift_discount");

  const shipTime =
    !returnTime &&
    !shipFee &&
    !expressShip &&
    !reschedule &&
    !oneItemShip &&
    (hasAny(text, [" may ngay ", " bn ngay ", " bao lau ", " ship bn ", " ha noi ", " hn ", " sai gon ", " hcm ", " mien bac ", " mien nam ", " mien trung ", " mien tay ", " gui tinh "]) ||
      (text.includes(" ship ") && (text.includes(" ngay ") || text.includes(" bn ")))) &&
    hasAny(text, [" ship ", " giao ", " ha noi ", " hn ", " sai gon ", " hcm ", " mien bac ", " mien nam ", " tinh ", " ngay ", " bao lau ", " nhan "]);
  if (shipTime) intents.push("ship_time");

  const price =
    !shipTime &&
    !returnTime &&
    !oneItemShip &&
    !text.includes(" bao lau ") &&
    hasAny(text, [" gia ", " bao nhieu ", " bao gia ", " bn "]) &&
    !hasAny(text, [" nang ", " ngay ", " ship "]);
  if (price) intents.push("price");

  if (hasAny(text, [" nang ", " gam ", " gram ", " kg ", " can nang "])) intents.push("weight");
  if (hasAny(text, [" duoi ", " dui "])) intents.push("socket");

  const familyPickup = hasAny(text, [
    " nguoi nha ",
    " nghe may ho ",
    " nghe ho ",
    " vo nghe ",
    " chong nghe ",
    " con nghe ",
    " vo bat may ",
    " chong bat may ",
  ]);
  if (familyPickup) intents.push("family_pickup");

  const askSpouse =
    !familyPickup &&
    hasAny(text, [" hoi vo ", " hoi chong ", " vo chong ", " y kien vo ", " ban voi vo ", " xin y kien "]);
  if (askSpouse) intents.push("spouse");

  const defect =
    !askSpouse &&
    !familyPickup &&
    hasAny(text, [
      " hang bi vo ",
      " bi vo ",
      " hang vo ",
      " hong ",
      " bao loi ",
      " hang loi ",
      " bi loi ",
      " khac quang cao ",
    ]) ||
    (!askSpouse && !familyPickup && text.includes(" vo ") && hasAny(text, [" hang ", " be ", " nut ", " meo ", " giao "]));
  if (defect) intents.push("defect");

  if (hasAny(text, [" wifi ", " full ", " song yeu ", " mat song "])) intents.push("signal");

  if (hasAny(text, [" chuyen khoan ", " chuyen khoang ", " stk ", " ck ", " so tai khoan ", " tai khoan ", " ngan hang ", " bank "])) {
    intents.push("transfer");
  }
  if (hasAny(text, [" mua si ", " ban si ", " so luong lon ", " chiet khau "])) intents.push("wholesale");
  if (hasAny(text, [" thieu hang ", " thieu mon ", " sai mau ", " sai combo "])) intents.push("missing_item");

  const likeConfirm = hasAny(text, [" tha like ", " like ", " bam like "]);
  if (likeConfirm) intents.push("like_confirm");
  if (!likeConfirm && hasAny(text, [" xac nhan don ", " chot don ", " gui tin chot ", " du sdt dia chi "])) {
    intents.push("confirm_order");
  }

  if (hasAny(text, [" dia chi shop ", " mua truc tiep ", " cua hang ", " kho o dau "])) intents.push("shop_address");
  if (hasAny(text, [" viet tat ", " kho doc ", " khong dau "]) && text.includes(" dia chi ")) intents.push("address_typo");
  if (
    !editOrder &&
    !missingAddress &&
    !shopAddressLike(text) &&
    hasAny(text, [" sai dia chi ", " nham dia chi ", " tu choi nhan "])
  ) {
    intents.push("wrong_address");
  }
  if (text.includes(" don cu ") || (text.includes(" don ") && text.includes(" dau "))) intents.push("old_order");
  if (text.includes(" nho ") && (text.includes(" binh ") || text.includes(" mieng "))) intents.push("narrow_mouth");
  if (hasAny(text, [" tang ", " kem ", " co kem ", " ban kem "]) && hasAny(text, [" binh ", " lo "])) {
    intents.push("include_bottle");
  }

  const photo =
    !defect &&
    !hasAny(text, [" thieu ", " loi ", " chup "]) &&
    hasAny(text, [" anh that ", " xem anh ", " cho xem anh ", " gui anh ", " video ", " xem video ", " hinh anh "]);
  if (photo) intents.push("photo");

  const inspection = hasAny(text, [
    " kiem hang ",
    " kiem tra hang ",
    " check hang ",
    " dong kiem ",
    " xem hang ",
    " cho xem hang ",
    " thu hang ",
    " shipper ",
    " buu ta ",
  ]);
  if (inspection) intents.push("inspection");

  if (hasAny(text, [" dang ban ", " khach ban ", " ban lam ", " dang lam viec "])) {
    intents.push("busy");
  }
  if (hasAny(text, [" chua nghe may ", " khong nghe may ", " ko nghe may ", " don ton ", " khong bat may ", " thue bao "])) {
    intents.push("unanswered");
  }
  if (hasAny(text, [" cup may ", " tat may ", " ngang may "])) intents.push("hang_up");
  if (hasAny(text, [" chua co luong ", " het tien ", " chua co tien ", " cuoi thang ", " doi luong "])) {
    intents.push("payday");
  }
  if (hasAny(text, [" nhan cham ", " cham ", " quan tam ", " ib ", " inbox ", " qt "])) intents.push("ping_only");
  if (hasAny(text, [" hoa don ", " vat ", " xuat hoa don "])) intents.push("vat");
  if (hasAny(text, [" nham hop ", " hop cai bo ", " 1 hop 1 cai ", " 1 hop may ", " hop may mieng "])) {
    intents.push("unit_confusion");
  }
  if (text.includes(" chua noi ") && text.includes(" so luong ")) intents.push("ask_quantity");

  return intents;
}

function shopAddressLike(text) {
  return hasAny(text, [" dia chi shop ", " mua truc tiep ", " cua hang ", " kho o dau "]);
}

function keepStopword(word, rawWords, index, phrase) {
  if (PRESERVED_PHRASES.some((item) => phrase.includes(item) && item.split(" ").includes(word))) {
    return true;
  }
  if (word === "qua" && rawWords[index - 1] && ["dat", "mac", "cham", "nhieu", "cao", "lau", "be", "nho", "xa"].includes(rawWords[index - 1])) {
    return false;
  }
  if (word === "anh" && rawWords[index + 1] === "chi") return false;
  if (word === "chi" && rawWords[index - 1] === "anh") return false;
  if (word === "dc" && rawWords.some((token) => ADDRESS_DC_CONTEXT.has(token))) return true;
  for (const [left, right] of KEEP_WITH_NEIGHBOR) {
    if (word === right && rawWords[index - 1] === left) return true;
    if (word === left && rawWords[index + 1] === right) return true;
  }
  if (word === "nhieu" && phrase.includes("bao nhieu")) return true;
  if (word === "cu" && phrase.includes("don cu")) return true;
  return false;
}

function applyShorthandNormalization(words) {
  const expanded = [];
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    if (word === "zl") {
      expanded.push("zalo");
      continue;
    }
    if (word === "sl") {
      expanded.push("so", "luong");
      continue;
    }
    if (word === "sz") {
      expanded.push("size");
      continue;
    }
    if (word === "hn") {
      expanded.push("ha", "noi");
      continue;
    }
    if (word === "dc" && words.some((token) => ADDRESS_DC_CONTEXT.has(token))) {
      expanded.push("dia", "chi");
      continue;
    }
    expanded.push(word);
  }
  return expanded;
}

export function prepareQuery(query) {
  const rawKey = String(query ?? "");
  const cached = preparedQueryCache.get(rawKey);
  if (cached) return cached;

  const phrase = normalizeSearchText(rawKey);
  const rawWords = applyShorthandNormalization(phrase ? phrase.split(" ") : []);
  const normalizedPhrase = rawWords.join(" ");
  const intents = detectIntents(normalizedPhrase);
  const onlyFiller = rawWords.length > 0 && rawWords.every((word) => STOPWORDS.has(word));

  let contentWords = onlyFiller
    ? [...rawWords]
    : rawWords.filter((word, index) => !STOPWORDS.has(word) || keepStopword(word, rawWords, index, normalizedPhrase));

  if (intents.includes("scam")) {
    contentWords = contentWords.filter((word) => word !== "so");
    if (!contentWords.includes("lua")) contentWords.push("lua");
    if (!contentWords.includes("dao") && normalizedPhrase.includes("lua dao")) contentWords.push("dao");
  }
  if (intents.includes("spouse")) {
    contentWords = contentWords.filter((word) => word !== "vo" || normalizedPhrase.includes("hoi vo") || normalizedPhrase.includes("vo chong"));
  }
  if (intents.includes("family_pickup")) {
    contentWords = contentWords.filter((word) => word !== "vo" || normalizedPhrase.includes("vo nghe") || normalizedPhrase.includes("vo bat"));
  }
  if (intents.includes("phone") && !contentWords.includes("so")) contentWords.push("so");
  if (intents.includes("photo")) {
    contentWords = contentWords.filter((word) => word !== "cho");
  }
  if (intents.includes("ship_fee") || intents.includes("gift_discount") || intents.includes("one_item_ship")) {
    // Allow "xin qua" / "giam gia" without matching random "cho" or filler
  }

  const expansions = new Set(contentWords);
  const productCodes = new Set(contentWords.filter((word) => isProductCode(word)));

  for (const group of SYNONYM_GROUPS) {
    const hit = group.some((term) =>
      term.includes(" ") ? normalizedPhrase.includes(term) : rawWords.includes(term) || contentWords.includes(term),
    );
    if (!hit) continue;
    if (group.includes("so dien thoai") && intents.includes("scam")) continue;
    if (group.includes("lua dao") && intents.includes("phone")) continue;
    if (group.includes("hang loi") && (intents.includes("spouse") || intents.includes("family_pickup"))) continue;
    for (const term of group) {
      expansions.add(term);
      if (isProductCode(term)) productCodes.add(term);
    }
  }

  for (const { code, phrases } of KNOWN_PRODUCT_ALIASES) {
    if (phrases.some((item) => normalizedPhrase.includes(item))) {
      productCodes.add(code);
      expansions.add(code);
    }
  }
  if (normalizedPhrase.includes("den lg") || normalizedPhrase.includes("den long") || normalizedPhrase.includes("phuc loc tho")) {
    expansions.add("den long");
  }
  if (normalizedPhrase.includes("xit") && normalizedPhrase.includes("nhua")) {
    productCodes.add("tq56");
  }
  for (const word of contentWords) {
    if (isProductCode(word)) productCodes.add(word);
  }

  if (intents.includes("scam")) {
    expansions.add("lua dao");
    expansions.add("so lua");
    expansions.add("khong hieu qua");
  }
  if (intents.includes("phone")) {
    expansions.add("so dien thoai");
    expansions.add("co so");
  }
  if (intents.includes("ship_time")) {
    expansions.add("bao lau");
    expansions.add("nhan hang");
  }
  if (intents.includes("return")) {
    expansions.add("doi tra");
    expansions.add("bao hanh");
  }
  if (intents.includes("ship_fee")) {
    expansions.add("giam ship");
    expansions.add("phi ship");
    expansions.add("mien ship");
  }
  if (intents.includes("price")) expansions.add("gia");
  if (intents.includes("weight")) {
    expansions.add("nang");
    expansions.add("110g");
  }
  if (intents.includes("socket")) expansions.add("dui");
  if (intents.includes("defect")) {
    expansions.add("loi");
    expansions.add("hong");
  }
  if (intents.includes("photo")) {
    expansions.add("anh that");
    expansions.add("video");
  }
  if (intents.includes("inspection")) {
    expansions.add("kiem hang");
    expansions.add("dong kiem");
  }
  if (intents.includes("transfer")) {
    expansions.add("chuyen khoan");
    expansions.add("stk");
  }
  if (intents.includes("ping_only")) {
    expansions.add("quan tam");
    expansions.add("cham");
  }

  const nonProductWords = contentWords.filter(
    (word) =>
      !productCodes.has(word) &&
      !KNOWN_PRODUCT_ALIASES.some((entry) => productCodes.has(entry.code) && entry.phrases.some((p) => p.split(" ").includes(word))),
  );

  const highlightFuzzyWords = [...new Set([...rawWords, ...contentWords, ...productCodes])]
    .filter(
      (term) =>
        term &&
        !term.includes(" ") &&
        (!STOPWORDS.has(term) ||
          term === "nhieu" ||
          term === "cu" ||
          term === "chi" ||
          term === "qua" ||
          term === "ma" ||
          (intents.includes("photo") && term === "anh")),
    );

  const highlightExactWords = [];
  const highlightPhrases = [];
  for (const term of expansions) {
    if (!term || contentWords.includes(term)) continue;
    if (term.includes(" ")) {
      highlightPhrases.push(term.split(" ").filter(Boolean));
    } else if (!STOPWORDS.has(term)) {
      highlightExactWords.push(term);
    }
  }

  const highlightTerms = [...new Set([...highlightFuzzyWords, ...highlightExactWords])];

  const prepared = {
    phrase: normalizedPhrase,
    rawWords,
    contentWords,
    nonProductWords,
    onlyFiller,
    intents,
    expansions: [...expansions],
    productCodes: [...productCodes],
    highlightTerms,
    highlightFuzzyWords,
    highlightExactWords: [...new Set(highlightExactWords)],
    highlightPhrases,
    contentPhrase: contentWords.join(" "),
  };

  if (preparedQueryCache.size > 64) preparedQueryCache.clear();
  preparedQueryCache.set(rawKey, prepared);
  return prepared;
}

function termMatchesFieldObj(term, fieldObj, allowFuzzy = true) {
  if (!term || !fieldObj.norm) return false;
  if (term.includes(" ")) return fieldObj.norm.includes(term);
  if (!allowFuzzy) return fieldObj.tokens.includes(term);
  return fieldObj.tokens.some((token) => wordMatchesToken(token, term));
}

function groupsForWord(word) {
  return SYNONYM_GROUPS.filter((group) => group.includes(word));
}

function wordIsProductAlias(word, group) {
  return SYNONYM_GROUPS.some((terms) => terms.includes(group) && terms.includes(word));
}

function conceptMatchesIndexedFields(word, fields, itemGroup, prepared) {
  if (prepared.intents.includes("scam") && (word === "so" || word === "dt")) return false;
  if (prepared.intents.includes("phone") && (word === "co" || word === "so")) {
    return fields.some((field) => /so dien thoai|sdt|sao co so|co so/.test(field.norm));
  }
  if (
    prepared.intents.includes("scam") &&
    (word === "lua" || word === "dao") &&
    fields.some((field) => /so lua|khong hieu qua|quang cao sai|lua dao/.test(field.norm))
  ) {
    return true;
  }
  if (fields.some((field) => termMatchesFieldObj(word, field))) return true;

  const fieldText = fields.map((field) => field.norm).join(" ");
  if (prepared.intents.includes("signal") && ["song", "yeu", "full"].includes(word) && /wifi|full song|mat song/.test(fieldText)) {
    return true;
  }
  if (
    prepared.intents.includes("ship_time") &&
    ["ship", "bn", "ngay", "may", "lau", "bao", "ha", "noi", "hcm", "sai", "gon", "tinh", "bac", "nam"].includes(word) &&
    /bao lau|nhan hang|mien bac/.test(fieldText)
  ) {
    return true;
  }
  if (prepared.intents.includes("old_order") && ["don", "cu", "dau"].includes(word) && /don cu/.test(fieldText)) {
    return true;
  }
  if (prepared.intents.includes("return") && ["bh", "bao", "lau", "han", "ngay"].includes(word) && /doi tra|bao hanh|7 ngay/.test(fieldText)) {
    return true;
  }
  if (prepared.intents.includes("price") && ["bao", "nhieu", "bn", "gia"].includes(word) && /\bgia\b|phi ship|combo/.test(fieldText)) {
    return true;
  }
  if (prepared.intents.includes("transfer") && ["chuyen", "khoang", "khoan", "so", "tai", "ngan", "hang", "bank"].includes(word) && /chuyen khoan|stk|vib/.test(fieldText)) {
    return true;
  }
  if (prepared.intents.includes("photo") && ["anh", "that", "xem", "video", "hinh"].includes(word) && /anh that|video/.test(fieldText)) {
    return true;
  }
  if (prepared.intents.includes("ping_only") && ["ib", "inbox", "cham", "qt", "quan", "tam"].includes(word) && /nhan cham|quan tam/.test(fieldText)) {
    return true;
  }

  for (const group of groupsForWord(word)) {
    if (group.includes("so dien thoai") && prepared.intents.includes("scam")) continue;
    if (group.includes("hang loi") && (prepared.intents.includes("spouse") || prepared.intents.includes("family_pickup"))) continue;
    if (group.some((term) => term !== word && fields.some((field) => termMatchesFieldObj(term, field, false)))) {
      return true;
    }
  }

  if (prepared.productCodes.includes(itemGroup) && wordIsProductAlias(word, itemGroup)) return true;
  return false;
}

function matchedContentWords(indexed, prepared, primaryOnly = false, words = prepared.contentWords) {
  const fields = primaryOnly ? indexed.primaryFields : indexed.allFields;
  return words.filter((word) => conceptMatchesIndexedFields(word, fields, indexed.group, prepared));
}

function intentScore(indexed, prepared) {
  const question = indexed.question.norm;
  const primary = indexed.primaryText;
  const haystack = indexed.fullText;
  let score = 0;

  const boost = (cond, amount) => {
    if (cond) score += amount;
  };

  if (prepared.intents.includes("scam")) {
    boost(/so lua|khong hieu qua|quang cao sai|so mua/.test(question), 320);
    boost(/so lua|khong hieu qua|quang cao sai|lua dao/.test(primary), 120);
    boost(/co so dien thoai|sao co so|co so cua/.test(question), -360);
  }
  if (prepared.intents.includes("phone")) {
    boost(/sao co so|co so dien thoai/.test(question), 380);
    boost(/so dien thoai/.test(primary), 140);
    boost(/so lua|khong hieu qua|nham so|chi gui|thieu/.test(question), -220);
  }
  if (prepared.intents.includes("missing_phone")) {
    boost(/chua gui sdt|chi gui dia chi/.test(question), 460);
    boost(/chua gui dia chi|chi gui moi sdt/.test(question), -260);
  }
  if (prepared.intents.includes("missing_address")) {
    boost(/chua gui dia chi|chi gui moi sdt/.test(question), 460);
    boost(/chua gui sdt|chi gui dia chi/.test(question), -260);
  }
  if (prepared.intents.includes("edit_order")) {
    boost(/sau khi dat|doi dia chi \/ sdt|doi dia chi/.test(question), 440);
    boost(/khong nhan hang|bao giao nham/.test(question), -120);
  }
  if (prepared.intents.includes("return")) {
    boost(/doi tra|bao hanh/.test(primary), 420);
    boost(/7 ngay/.test(haystack), 60);
    boost(/bao lau nhan|nhan hang/.test(question), -80);
  }
  if (prepared.intents.includes("express_ship")) {
    boost(/giao gap|hoa toc/.test(question), 460);
  }
  if (prepared.intents.includes("reschedule")) {
    boost(/hen lai ngay nhan|hen lai/.test(question), 460);
  }
  if (prepared.intents.includes("ship_time")) {
    boost(/bao lau nhan hang|bao lau/.test(question), 420);
    boost(/nhan hang|kiem hang/.test(question), 80);
    boost(/shipper khong cho|giao gap|hoa toc|dat them|mua gop/.test(question), -220);
    boost(/doi tra|bao hanh/.test(primary), -80);
  }
  if (prepared.intents.includes("one_item_ship")) {
    boost(/mua 1 cai co duoc mien ship/.test(question), 460);
    boost(/gia & phi ship|ban le 1 mieng|2 chai tro len/.test(primary), 220);
    boost(/xin mien \/ giam phi ship/.test(question), -120);
  }
  if (prepared.intents.includes("ship_fee")) {
    boost(/xin mien|giam phi ship/.test(question), 420);
    boost(/giam phi ship|mien ship|phi ship|xin mien/.test(primary), 120);
  }
  if (prepared.intents.includes("gift_discount")) {
    boost(/giam gia \/ freeship \/ qua/.test(question), 460);
    boost(/xin mien \/ giam phi ship/.test(question), -120);
  }
  if (prepared.intents.includes("transfer")) {
    boost(/chuyen khoan|stk/.test(question), 440);
    boost(/mua si/.test(question), -200);
  }
  if (prepared.intents.includes("wholesale")) {
    boost(/mua si|so luong lon/.test(question), 420);
  }
  if (prepared.intents.includes("missing_item")) {
    boost(/thieu mon|sai mau|sai combo/.test(question), 420);
  }
  if (prepared.intents.includes("wrong_number")) {
    boost(/nham so/.test(question), 420);
  }
  if (prepared.intents.includes("like_confirm")) {
    boost(/tha like|like/.test(question), 420);
  }
  if (prepared.intents.includes("confirm_order")) {
    boost(/xac nhan chot don|gui tin xac nhan/.test(question), 440);
    boost(/tha like/.test(question), -120);
  }
  if (prepared.intents.includes("shop_address")) {
    boost(/dia chi shop|mua truc tiep/.test(question), 440);
  }
  if (prepared.intents.includes("address_typo")) {
    boost(/viet tat|kho doc/.test(question), 440);
  }
  if (prepared.intents.includes("price")) {
    boost(/\bgia\b|phi ship/.test(question), 180);
    boost(/kich thuoc|can nang|dui|binh nao/.test(question), -40);
  }
  if (prepared.intents.includes("weight")) {
    boost(/can nang|nang|110g|thong so|chat lieu/.test(haystack), 220);
    boost(/\bgia\b/.test(question), -60);
  }
  if (prepared.intents.includes("socket")) {
    boost(/dui/.test(primary), 260);
    boost(/\bgia\b/.test(question), -40);
  }
  if (prepared.intents.includes("defect")) {
    boost(/\bbao loi\b|\bhong\b|\bloi\b|\bkhac quang cao\b/.test(primary), 280);
    boost(/\bkiem hang\b|\bbao lau\b/.test(question) && !/\bloi\b/.test(question), -80);
  }
  if (prepared.intents.includes("signal")) {
    boost(/wifi|full song|kich duoc wi/.test(question), 420);
    boost(/wifi|full song|kich duoc wi/.test(primary), 120);
    boost(/cup may|ngat may/.test(question), -240);
  }
  if (prepared.intents.includes("old_order")) {
    boost(/don cu|chua thay giao/.test(question), 420);
    boost(/tung mua|cho khac/.test(question), -180);
  }
  if (prepared.intents.includes("wrong_address")) {
    boost(/tu choi nhan hang|khong nhan hang|giao nham|dia chi/.test(primary), 240);
    if (prepared.phrase.includes("tu choi")) {
      boost(/tu choi nhan hang/.test(question), 260);
    }
  }
  if (prepared.intents.includes("narrow_mouth") || prepared.intents.includes("include_bottle")) {
    boost(/binh nao|kem lo|mieng chum|mieng hep/.test(primary), 240);
  }
  if (prepared.intents.includes("family_pickup")) {
    boost(/nguoi nha nghe may/.test(question), 460);
  }
  if (prepared.intents.includes("spouse")) {
    boost(/hoi vo|vo chong|chong|nguoi than/.test(primary), 260);
    boost(/co so dien thoai|sao co so/.test(primary), -120);
  }
  if (prepared.intents.includes("photo")) {
    boost(/anh that|video den|cho xem anh/.test(question), 480);
    boost(/shipper khong cho/.test(question), -260);
  }
  if (prepared.intents.includes("inspection")) {
    if (prepared.phrase.includes("shipper") || prepared.phrase.includes("buu ta") || prepared.phrase.includes("khong cho")) {
      boost(/shipper khong cho/.test(question), 440);
    } else {
      boost(/duoc kiem hang|bao lau nhan hang/.test(question), 360);
    }
  }
  if (prepared.intents.includes("busy")) {
    boost(/dang ban/.test(question), 480);
    boost(!/dang ban|goi lai/.test(primary), -180);
  }
  if (prepared.intents.includes("unanswered")) {
    boost(/chua nghe may|don ton/.test(question), 460);
    boost(/nguoi nha nghe may/.test(question), -160);
  }
  if (prepared.intents.includes("hang_up")) {
    boost(/cup may|dang noi thi tat/.test(question), 460);
  }
  if (prepared.intents.includes("payday")) {
    boost(/chua co luong|cuoi thang/.test(question), 460);
  }
  if (prepared.intents.includes("ping_only")) {
    boost(/nhan cham|quan tam/.test(question), 460);
  }
  if (prepared.intents.includes("vat")) {
    boost(/hoa don vat/.test(question), 460);
  }
  if (prepared.intents.includes("unit_confusion")) {
    boost(/nham 1 hop|1 hop 1 cai 1 bo/.test(question), 480);
  }
  if (prepared.intents.includes("ask_quantity")) {
    boost(/chua noi ro lay so luong/.test(question), 440);
  }

  return score;
}

function fieldScore(fieldObj, prepared, weights) {
  const value = fieldObj.norm;
  if (!value) return 0;
  let score = 0;
  if (prepared.phrase && value.includes(prepared.phrase)) score += weights.phrase;
  if (prepared.contentPhrase && prepared.contentPhrase !== prepared.phrase && value.includes(prepared.contentPhrase)) {
    score += Math.round(weights.phrase * 0.85);
  }

  const tokens = fieldObj.tokens;
  for (const word of prepared.contentWords) {
    const exact = tokens.includes(word);
    const fuzzy = !exact && tokens.some((token) => wordMatchesToken(token, word));
    if (exact) score += weights.word;
    else if (fuzzy) score += Math.max(1, Math.round(weights.word * 0.7));
  }

  for (const expansion of prepared.expansions) {
    if (prepared.contentWords.includes(expansion)) continue;
    if (termMatchesFieldObj(expansion, fieldObj, false)) score += Math.round(weights.word * 0.55);
  }

  const words = prepared.contentWords;
  for (let i = 0; i < words.length - 1; i += 1) {
    if (value.includes(`${words[i]} ${words[i + 1]}`)) score += weights.phrase * 0.35;
  }
  return score;
}

function scorePrepared(item, prepared) {
  if (!prepared.rawWords.length) return 0;

  const indexed = getIndexedItem(item);
  let score = 0;
  if (prepared.productCodes.includes(indexed.group)) score += 5000;

  const matched = matchedContentWords(indexed, prepared);
  const matchedPrimary = matchedContentWords(indexed, prepared, true);
  const total = Math.max(prepared.contentWords.length, 1);
  if (matched.length === prepared.contentWords.length && prepared.contentWords.length) score += 260;
  score += Math.round((matched.length / total) * 140);
  score += matchedPrimary.length * 24;

  const phraseAt = prepared.contentPhrase ? indexed.question.norm.indexOf(prepared.contentPhrase) : -1;
  const earlyPhraseBonus = phraseAt === -1 ? 0 : Math.max(0, 28 - phraseAt);

  score += fieldScore(indexed.question, prepared, { phrase: 96, word: 24 });
  score += fieldScore(indexed.notes, prepared, { phrase: 80, word: 18 });
  score += fieldScore(indexed.product, prepared, { phrase: 36, word: 10 });
  score += fieldScore(indexed.category, prepared, { phrase: 16, word: 4 });
  score += fieldScore(indexed.answer, prepared, { phrase: 6, word: 1 });
  score += earlyPhraseBonus;
  score += intentScore(indexed, prepared);
  return score;
}

export function scoreItem(item, query) {
  return scorePrepared(item, prepareQuery(query));
}

function distinctiveMatches(matched) {
  return matched.filter((word) => word.length >= 3 && !GENERIC_TOKENS.has(word));
}

function isRelevant(indexed, prepared) {
  if (!prepared.contentWords.length) return prepared.rawWords.length > 0;
  const matched = matchedContentWords(indexed, prepared);
  const matchedPrimary = matchedContentWords(indexed, prepared, true);

  if (matched.length === prepared.contentWords.length && prepared.contentWords.length) return true;
  if (
    prepared.productCodes.includes(indexed.group) &&
    (matched.length >= 1 ||
      prepared.contentWords.every((word) => isProductCode(word) || wordIsProductAlias(word, indexed.group)))
  ) {
    return true;
  }
  if (prepared.intents.length && intentScore(indexed, prepared) >= 160) return true;

  const distinctive = distinctiveMatches(matchedPrimary.length ? matchedPrimary : matched);
  if (distinctive.length >= 1 && matched.length / prepared.contentWords.length >= 0.34) return true;
  const nonAmbiguousPrimary = matchedPrimary.filter((word) => !AMBIGUOUS_STOPWORDS.has(word));
  if (nonAmbiguousPrimary.length >= 2) return true;
  return false;
}

function matchesPrepared(indexed, prepared) {
  if (!prepared.rawWords.length) return true;
  if (!prepared.contentWords.length) return isRelevant(indexed, prepared);
  return prepared.contentWords.every((word) =>
    conceptMatchesIndexedFields(word, indexed.allFields, indexed.group, prepared),
  );
}

export function matchesQuery(item, query) {
  return matchesPrepared(getIndexedItem(item), prepareQuery(query));
}

export function searchItems(items, query) {
  if (!String(query ?? "").trim()) return items;
  const prepared = prepareQuery(query);
  const phrasePrepared = prepared.phrase === String(query) ? prepared : prepareQuery(prepared.phrase);

  let pool = items.filter((item) => {
    const indexed = getIndexedItem(item);
    return isRelevant(indexed, prepared) || matchesPrepared(indexed, phrasePrepared);
  });

  if (prepared.productCodes.length) {
    const locked = pool.filter((item) => prepared.productCodes.includes(getIndexedItem(item).group));
    const hasNonProductQuery = prepared.nonProductWords.length > 0;
    const lockedAnswersPolicy =
      !hasNonProductQuery ||
      locked.some((item) => {
        const indexed = getIndexedItem(item);
        const matchedCount = matchedContentWords(indexed, prepared, false, prepared.nonProductWords).length;
        return (
          matchedCount === prepared.nonProductWords.length ||
          (prepared.intents.length && intentScore(indexed, prepared) >= 120)
        );
      });
    const policyOutsideLock =
      hasNonProductQuery &&
      !lockedAnswersPolicy &&
      pool.some((item) => {
        const indexed = getIndexedItem(item);
        if (prepared.productCodes.includes(indexed.group)) return false;
        const matchedNonProd = matchedContentWords(indexed, prepared, false, prepared.nonProductWords);
        return matchedNonProd.length === prepared.nonProductWords.length;
      });

    if (locked.length && !policyOutsideLock) {
      pool = locked;
    } else if (policyOutsideLock) {
      pool = pool.filter((item) => {
        const indexed = getIndexedItem(item);
        if (prepared.productCodes.includes(indexed.group)) return false;
        const matchedNonProd = matchedContentWords(indexed, prepared, false, prepared.nonProductWords);
        return matchedNonProd.length === prepared.nonProductWords.length;
      });
    }
  }

  if (prepared.intents.includes("scam")) {
    const scamCards = pool.filter((item) => {
      const indexed = getIndexedItem(item);
      return (
        /so lua|khong hieu qua|quang cao sai|lua dao/.test(indexed.primaryText) &&
        !/co so dien thoai|sao co so/.test(indexed.question.norm)
      );
    });
    if (scamCards.length) pool = scamCards;
  }

  const full = pool.filter((item) => matchesPrepared(getIndexedItem(item), prepared));
  const intentHits = pool.filter((item) => prepared.intents.length && intentScore(getIndexedItem(item), prepared) >= 200);
  if (full.length) {
    const primaryFull = full.filter((item) => {
      const matchedPrimary = matchedContentWords(getIndexedItem(item), prepared, true);
      return matchedPrimary.length === prepared.contentWords.length;
    });
    const preferred = primaryFull.length ? primaryFull : full;
    const merged = [...preferred];
    for (const item of intentHits) {
      if (!merged.includes(item)) merged.push(item);
    }
    pool = merged;
  }

  const scored = pool.map((item, order) => ({
    item,
    order,
    score: scorePrepared(item, prepared),
  }));
  scored.sort((a, b) => b.score - a.score || a.order - b.order);
  if (!scored.length) return [];

  const top = scored[0].score;
  const floor = Math.max(40, top - 420);
  return scored
    .filter((entry, index) => index === 0 || entry.score >= floor)
    .map((entry) => entry.item);
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeWithMap(input) {
  const source = String(input ?? "");
  let norm = "";
  const map = [];

  for (let i = 0; i < source.length; i += 1) {
    let piece = source[i].normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    piece = piece.replace(/[đĐ]/g, "d").toLowerCase();
    for (let j = 0; j < piece.length; j += 1) {
      norm += piece[j];
      map.push(i);
    }
  }

  return { norm, map };
}

function mergeRanges(ranges) {
  if (!ranges.length) return [];
  const sorted = [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged = [sorted[0]];
  for (let i = 1; i < sorted.length; i += 1) {
    const current = sorted[i];
    const last = merged[merged.length - 1];
    if (current[0] <= last[1]) last[1] = Math.max(last[1], current[1]);
    else merged.push(current);
  }
  return merged;
}

export function highlightHtml(text, query) {
  const source = String(text ?? "");
  const prepared = prepareQuery(query);
  if (!source) return "";
  if (!prepared.highlightTerms.length && !prepared.highlightPhrases.length) return escapeHtml(source);

  const { norm, map } = normalizeWithMap(source);
  const ranges = [];
  const photoQuery = prepared.intents.includes("photo");
  const tokens = tokenizeNormalized(norm);

  for (const token of tokens) {
    const matchedFuzzy = prepared.highlightFuzzyWords.some((word) => {
      if (photoQuery && word === "anh") {
        const rawSlice = source.slice(map[token.start], map[token.end - 1] + 1);
        return /^ảnh$/i.test(rawSlice);
      }
      return wordMatchesToken(token.text, word);
    });
    const matchedExact = !matchedFuzzy && prepared.highlightExactWords.includes(token.text);
    if (!matchedFuzzy && !matchedExact) continue;
    ranges.push([map[token.start], map[token.end - 1] + 1]);
  }

  for (const phraseWords of prepared.highlightPhrases) {
    const len = phraseWords.length;
    if (!len || tokens.length < len) continue;
    for (let i = 0; i <= tokens.length - len; i += 1) {
      let ok = true;
      for (let j = 0; j < len; j += 1) {
        if (tokens[i + j].text !== phraseWords[j]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        ranges.push([map[tokens[i].start], map[tokens[i + len - 1].end - 1] + 1]);
      }
    }
  }

  if (prepared.highlightTerms.includes("wifi") || prepared.rawWords.includes("wifi")) {
    for (const match of source.matchAll(/wi[\s-]*fi/gi)) {
      ranges.push([match.index, match.index + match[0].length]);
    }
  }

  const merged = mergeRanges(ranges).reduce((acc, range) => {
    const last = acc[acc.length - 1];
    if (last && source.slice(last[1], range[0]).trim() === "") {
      last[1] = range[1];
      return acc;
    }
    acc.push([...range]);
    return acc;
  }, []);
  if (!merged.length) return escapeHtml(source);

  let html = "";
  let cursor = 0;
  for (const [start, end] of merged) {
    html += escapeHtml(source.slice(cursor, start));
    html += `<mark>${escapeHtml(source.slice(start, end))}</mark>`;
    cursor = end;
  }
  html += escapeHtml(source.slice(cursor));
  return html;
}

export function uniqueValues(items, key) {
  const seen = new Set();
  const values = [];
  for (const item of items) {
    const value = String(item[key] ?? "").trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    values.push(value);
  }
  return values;
}

export function countBy(items, key) {
  const counts = new Map();
  for (const item of items) {
    const value = String(item[key] ?? "").trim();
    if (!value) continue;
    counts.set(value, (counts.get(value) || 0) + 1);
  }
  return counts;
}
