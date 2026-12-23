// Ghi nhớ emoji hay dùng và màu da đã chọn cho từng emoji (giống iPhone).
const { readJson, writeJson } = require("./storage");

// Cố định: icon rộng 18% bề ngang khung, nằm giữa, dài 2 giây. Muốn chỉnh thì chỉnh trong Premiere.
const INSERT_SIZE_PERCENT = 18;
const INSERT_DURATION_SEC = 2;
const RECENT_LIMIT = 36;

let usage = {}; // id -> { count, last }
let skins = {}; // id -> mã màu da, ví dụ "1F3FD"; không có = vàng mặc định

async function load() {
  usage = await readJson("usage.json", {});
  skins = await readJson("skins.json", {});
}

async function recordUse(id) {
  const u = usage[id] || { count: 0, last: 0 };
  usage[id] = { count: u.count + 1, last: Date.now() };
  await writeJson("usage.json", usage);
}

const getSkin = (id) => skins[id] || "";

async function setSkin(id, tone) {
  if (tone) skins[id] = tone;
  else delete skins[id];
  await writeJson("skins.json", skins);
}

// Dùng nhiều đứng trước, bằng nhau thì cái mới dùng đứng trước.
function frequentIds() {
  return Object.entries(usage)
    .sort((a, b) => b[1].count - a[1].count || b[1].last - a[1].last)
    .slice(0, RECENT_LIMIT)
    .map(([id]) => id);
}

module.exports = {
  INSERT_SIZE_PERCENT,
  INSERT_DURATION_SEC,
  load,
  recordUse,
  getSkin,
  setSkin,
  frequentIds,
};
