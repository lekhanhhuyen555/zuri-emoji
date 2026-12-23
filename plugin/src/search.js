const viKeywords = require("./vi-keywords");

const MAX_RESULTS = 150;

// Bỏ dấu tiếng Việt và viết thường: "Cười" -> "cuoi"
function fold(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/_/g, " ")
    .trim();
}

// Biến chuỗi người dùng gõ thành một truy vấn:
//   text:  chuỗi đã bỏ dấu, ví dụ "cuoi"
//   words: các từ tiếng Anh tương ứng lấy từ vi-keywords, ví dụ ["joy", "grin", ...]
function buildQuery(input) {
  const text = fold(input);
  const words = [];
  for (const [vi, en] of Object.entries(viKeywords)) {
    if (vi === text || (text.length >= 2 && vi.startsWith(text))) words.push(...en);
  }
  return { text, words };
}

// Chấm điểm một emoji cho truy vấn. Trả về 0 nếu không khớp, điểm càng cao càng lên đầu.
//   emoji.name       : tên đầy đủ, viết thường, ví dụ "face with tears of joy"
//   emoji.shortNames : tên ngắn, ví dụ ["joy"], ["+1", "thumbsup"]
//   query.text       : chuỗi người dùng gõ (đã bỏ dấu, viết thường)
//   query.words      : từ tiếng Anh dịch từ tiếng Việt (có thể rỗng)
function scoreEmoji(emoji, query) {
  const shorts = emoji.shortNames.map(fold);
  const name = emoji.name;
  let score = 0;
  // Gõ trực tiếp (tiếng Anh hoặc tên ngắn)
  if (shorts.includes(query.text)) score += 100;
  else if (shorts.some((s) => s.startsWith(query.text))) score += 60;
  if (name.startsWith(query.text)) score += 50;
  else if (name.split(" ").some((w) => w.startsWith(query.text))) score += 30;
  else if (query.text.length >= 3 && name.includes(query.text)) score += 10;
  // Từ dịch từ tiếng Việt: từ đứng trước trong danh sách được ưu tiên hơn
  query.words.forEach((word, i) => {
    const bonus = Math.max(40 - i * 5, 10);
    if (shorts.includes(word)) score += bonus + 20;
    else if (name.split(" ").includes(word) || name.includes(word + " ")) score += bonus;
  });
  return score;
}

function searchEmojis(list, input) {
  const query = buildQuery(input);
  if (!query.text) return [];
  const scored = [];
  list.forEach((emoji, index) => {
    const score = scoreEmoji(emoji, query);
    if (score > 0) scored.push({ emoji, score, index });
  });
  // Điểm bằng nhau thì giữ thứ tự gốc của bàn phím emoji
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.slice(0, MAX_RESULTS).map((s) => s.emoji);
}

module.exports = { searchEmojis, fold };
