const { CATEGORIES, loadEmojiList, imageFor, thumbUrl, fullUrl } = require("./src/emoji-data");
const { searchEmojis } = require("./src/search");
const { cacheImage, findCachedImage, cachedPaths } = require("./src/storage");
const usage = require("./src/usage");
const premiere = require("./src/premiere");

const $ = (id) => document.getElementById(id);
const els = {
  search: $("search"),
  categories: $("categories"),
  skinBar: $("skinBar"),
  skinOptions: $("skinOptions"),
  sectionTitle: $("sectionTitle"),
  grid: $("grid"),
  status: $("status"),
};

const SKIN_TONES = ["", "1F3FB", "1F3FC", "1F3FD", "1F3FE", "1F3FF"];

const state = {
  list: [],
  byId: new Map(),
  category: "smileys",
  selected: null, // emoji đang chọn
  selectedCell: null, // ô của emoji đó trên lưới
  lastClick: { key: null, time: 0 },
};

function setStatus(text, isError = false) {
  els.status.textContent = text;
  els.status.className = isError ? "status error" : "status";
}

const displayName = (emoji) => emoji.shortNames[0].replace(/_/g, " ");
const currentImage = (emoji) => imageFor(emoji, usage.getSkin(emoji.id));

// Double-click tự đếm, vì không chắc panel UXP có sự kiện dblclick.
function isDoubleClick(key) {
  const now = Date.now();
  const double = state.lastClick.key === key && now - state.lastClick.time < 400;
  state.lastClick = { key: double ? null : key, time: now };
  return double;
}

// ---------- Kéo thả ----------

function prefetch(image) {
  cacheImage(image, fullUrl(image)).catch(() => {});
}

function attachDrag(node, emoji, getImage) {
  node.setAttribute("draggable", "true");
  node.addEventListener("mouseenter", () => prefetch(getImage()));
  node.addEventListener("dragstart", (event) => {
    const image = getImage();
    const path = cachedPaths.get(image);
    if (!path) {
      event.preventDefault();
      prefetch(image);
      setStatus("Đang tải ảnh nét, kéo lại sau một giây nhé.");
      return;
    }
    const uri = "file://" + encodeURI(path.startsWith("/") ? path : "/" + path.replace(/\\/g, "/"));
    event.dataTransfer.setData(
      "text/plain",
      JSON.stringify({ version: "1.0.0", items: [{ name: image, content_type: "image/png", uri }] })
    );
    event.dataTransfer.effectAllowed = "copyMove";
    event.dataTransfer.dropEffect = "copy";
    usage.recordUse(emoji.id);
    setStatus('Thả xong thì bấm "Chỉnh cỡ clip đang chọn" để về đúng cỡ.');
  });
}

// ---------- Vẽ giao diện ----------

function renderCategories() {
  els.categories.innerHTML = "";
  for (const cat of CATEGORIES) {
    const btn = document.createElement("div");
    btn.className = "cat" + (cat.id === state.category && !els.search.value ? " active" : "");
    btn.title = cat.label;
    const img = document.createElement("img");
    img.src = thumbUrl(cat.icon);
    btn.appendChild(img);
    btn.addEventListener("click", () => {
      els.search.value = "";
      state.category = cat.id;
      render();
    });
    els.categories.appendChild(btn);
  }
}

function makeCell(emoji) {
  const cell = document.createElement("div");
  const isSelected = state.selected && state.selected.id === emoji.id;
  cell.className = "cell" + (isSelected ? " selected" : "");
  if (isSelected) state.selectedCell = cell;
  cell.title = displayName(emoji);
  const img = document.createElement("img");
  img.src = thumbUrl(currentImage(emoji));
  cell.appendChild(img);
  cell.addEventListener("click", () => onCellClick(emoji, cell));
  attachDrag(cell, emoji, () => currentImage(emoji));
  return cell;
}

function render() {
  renderCategories();
  els.grid.innerHTML = "";
  state.selectedCell = null;

  let title;
  let emojis;
  const query = els.search.value.trim();
  if (query) {
    emojis = searchEmojis(state.list, query);
    title = `Kết quả cho "${query}" (${emojis.length})`;
    if (!emojis.length) setStatus("Không tìm thấy. Thử từ khác, tiếng Anh hoặc tiếng Việt.");
  } else if (state.category === "recent") {
    emojis = usage.frequentIds().map((id) => state.byId.get(id)).filter(Boolean);
    title = "Hay dùng";
    if (!emojis.length) setStatus("Chưa có emoji hay dùng. Chèn vài cái là chúng hiện ở đây.");
  } else {
    const cat = CATEGORIES.find((c) => c.id === state.category);
    emojis = state.list.filter((e) => e.category === state.category);
    title = cat.label;
  }
  els.sectionTitle.textContent = title;
  for (const emoji of emojis) els.grid.appendChild(makeCell(emoji));
}

// ---------- Chọn màu da ----------

function hideSkinBar() {
  els.skinBar.className = "skin-bar hidden";
}

function showSkinBar(emoji) {
  els.skinOptions.innerHTML = "";
  const chosen = usage.getSkin(emoji.id);
  for (const tone of SKIN_TONES) {
    if (tone && !emoji.skins[tone]) continue;
    const opt = document.createElement("div");
    opt.className = "cell" + (tone === chosen ? " selected" : "");
    const img = document.createElement("img");
    img.src = thumbUrl(imageFor(emoji, tone));
    opt.appendChild(img);
    opt.addEventListener("mouseenter", () => prefetch(imageFor(emoji, tone)));
    opt.addEventListener("click", async () => {
      const double = isDoubleClick("skin:" + emoji.id + tone);
      await usage.setSkin(emoji.id, tone);
      if (state.selectedCell) state.selectedCell.firstChild.src = thumbUrl(imageFor(emoji, tone));
      showSkinBar(emoji);
      if (double) insertSelected();
    });
    attachDrag(opt, emoji, () => imageFor(emoji, tone));
    els.skinOptions.appendChild(opt);
  }
  els.skinBar.className = "skin-bar";
}

// ---------- Tương tác ----------

function onCellClick(emoji, cell) {
  const double = isDoubleClick(emoji.id);
  if (state.selectedCell) state.selectedCell.className = "cell";
  cell.className = "cell selected";
  state.selected = emoji;
  state.selectedCell = cell;

  if (emoji.skins) showSkinBar(emoji);
  else hideSkinBar();
  setStatus(`${displayName(emoji)}: double-click, bấm Enter hoặc kéo vào timeline`);

  if (double) insertSelected();
}

async function insertSelected() {
  const emoji = state.selected;
  if (!emoji) return setStatus("Chọn một emoji trước đã.", true);
  const image = currentImage(emoji);
  try {
    setStatus("Đang chèn…");
    const file = await cacheImage(image, fullUrl(image));
    const result = await premiere.insertEmoji({
      filePath: file.path,
      fileName: image,
      imageWidth: file.size.width,
      sizePercent: usage.INSERT_SIZE_PERCENT,
      durationSec: usage.INSERT_DURATION_SEC,
    });
    await usage.recordUse(emoji.id);
    setStatus(result.warning || `Đã chèn ${displayName(emoji)} lên V${result.trackIndex + 1}.`, !!result.warning);
  } catch (e) {
    setStatus(e.message, true);
  }
}

async function resizeSelectedClips() {
  try {
    const getWidth = async (name) => {
      const found = await findCachedImage(name);
      return found ? found.size.width : null;
    };
    const n = await premiere.resizeSelected(getWidth, usage.INSERT_SIZE_PERCENT);
    setStatus(n ? `Đã chỉnh cỡ ${n} clip.` : "Chưa chọn clip emoji nào trên timeline.", !n);
  } catch (e) {
    setStatus(e.message, true);
  }
}

// ---------- Khởi động ----------

async function init() {
  await usage.load();
  if (usage.frequentIds().length) state.category = "recent";

  let searchTimer = null;
  els.search.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      hideSkinBar();
      render();
    }, 150);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && state.selected) insertSelected();
  });
  $("insertBtn").addEventListener("click", insertSelected);
  $("resizeBtn").addEventListener("click", resizeSelectedClips);

  try {
    setStatus("Đang tải danh sách emoji…");
    state.list = await loadEmojiList();
    state.byId = new Map(state.list.map((e) => [e.id, e]));
    setStatus(`${state.list.length} emoji sẵn sàng.`);
    render();
  } catch (e) {
    setStatus(e.message, true);
  }
}

init();
