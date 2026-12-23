// Danh sách emoji lấy từ bộ dữ liệu mở iamcal/emoji-data (MIT) qua jsDelivr.
// Plugin tự tải bản mới nhất khi danh sách đã cũ hơn 7 ngày, nên emoji mới
// của Apple sẽ tự xuất hiện khi bộ dữ liệu nguồn được cập nhật.
// Lưu ý: hình emoji của Apple thuộc bản quyền Apple Inc. Repo này không chứa ảnh;
// ảnh chỉ được tải về máy người dùng khi dùng.
const { readJson, writeJson } = require("./storage");

const BASE = "https://cdn.jsdelivr.net/gh/iamcal/emoji-data@master/";
const DATA_URL = BASE + "emoji.json";
const CACHE_FILE = "emoji-list.json";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const CATEGORIES = [
  { id: "recent", label: "Hay dùng", icon: "1f552.png" },
  { id: "smileys", label: "Mặt cười & người", src: ["Smileys & Emotion", "People & Body"], icon: "1f600.png" },
  { id: "animals", label: "Động vật & thiên nhiên", src: ["Animals & Nature"], icon: "1f43b.png" },
  { id: "food", label: "Đồ ăn & uống", src: ["Food & Drink"], icon: "1f354.png" },
  { id: "activities", label: "Hoạt động", src: ["Activities"], icon: "26bd.png" },
  { id: "travel", label: "Du lịch & địa điểm", src: ["Travel & Places"], icon: "1f697.png" },
  { id: "objects", label: "Đồ vật", src: ["Objects"], icon: "1f4a1.png" },
  { id: "symbols", label: "Ký hiệu", src: ["Symbols"], icon: "2764-fe0f.png" },
  { id: "flags", label: "Cờ", src: ["Flags"], icon: "1f3c1.png" },
];

function categoryIdFor(sourceCategory) {
  const cat = CATEGORIES.find((c) => c.src && c.src.includes(sourceCategory));
  return cat ? cat.id : null;
}

function normalize(raw) {
  return raw
    .filter((e) => e.has_img_apple && !e.obsoleted_by && categoryIdFor(e.category))
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((e) => {
      const skins = {};
      if (e.skin_variations) {
        for (const [tone, v] of Object.entries(e.skin_variations)) {
          if (v.has_img_apple && !tone.includes("-")) skins[tone] = v.image;
        }
      }
      return {
        id: e.unified,
        name: (e.name || e.short_name || "").toLowerCase(),
        shortNames: e.short_names || [e.short_name],
        category: categoryIdFor(e.category),
        image: e.image,
        skins: Object.keys(skins).length ? skins : null,
      };
    });
}

async function loadEmojiList({ force = false } = {}) {
  const cached = await readJson(CACHE_FILE);
  if (!force && cached && Date.now() - cached.fetchedAt < MAX_AGE_MS) {
    return cached.list;
  }
  try {
    const res = await fetch(DATA_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = normalize(await res.json());
    await writeJson(CACHE_FILE, { fetchedAt: Date.now(), list });
    return list;
  } catch (e) {
    if (cached) return cached.list; // mất mạng thì dùng bản đã lưu
    throw new Error("Không tải được danh sách emoji. Kiểm tra kết nối mạng. (" + e.message + ")");
  }
}

function imageFor(emoji, skinTone) {
  return (skinTone && emoji.skins && emoji.skins[skinTone]) || emoji.image;
}
const thumbUrl = (image) => BASE + "img-apple-64/" + image;
const fullUrl = (image) => BASE + "img-apple-160/" + image;

module.exports = { CATEGORIES, loadEmojiList, imageFor, thumbUrl, fullUrl };
