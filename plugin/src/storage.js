// Lưu trữ trong thư mục dữ liệu riêng của plugin (plugin-data:/).
// Thư mục này giữ nguyên khi cập nhật plugin, chỉ bị xoá khi gỡ plugin.
const uxp = require("uxp");
const lfs = uxp.storage.localFileSystem;
const formats = uxp.storage.formats;

let folderPromise = null;
function getDataFolder() {
  if (!folderPromise) {
    folderPromise = (async () => {
      try {
        return await lfs.getEntryWithUrl("plugin-data:/");
      } catch (e) {
        return await lfs.getDataFolder();
      }
    })();
  }
  return folderPromise;
}

async function getEntry(folder, name) {
  try {
    return await folder.getEntry(name);
  } catch (e) {
    return null;
  }
}

async function getSubfolder(name) {
  const root = await getDataFolder();
  return (await getEntry(root, name)) || (await root.createFolder(name));
}

async function readJson(name, fallback = null) {
  const root = await getDataFolder();
  const entry = await getEntry(root, name);
  if (!entry) return fallback;
  try {
    return JSON.parse(await entry.read({ format: formats.utf8 }));
  } catch (e) {
    return fallback;
  }
}

async function writeJson(name, value) {
  const root = await getDataFolder();
  const file = await root.createFile(name, { overwrite: true });
  await file.write(JSON.stringify(value), { format: formats.utf8 });
}

// Đọc chiều rộng/cao từ header PNG (IHDR nằm ở byte 16..23).
function pngSize(buffer) {
  const view = new DataView(buffer);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

// ---- Cache ảnh emoji độ phân giải cao ----
const IMAGE_DIR = "emoji-160";
const cachedPaths = new Map(); // tên file -> đường dẫn trên máy (dùng đồng bộ khi kéo thả)
const cachedSizes = new Map(); // tên file -> { width, height }
const pending = new Map();

async function findCachedImage(fileName) {
  const dir = await getSubfolder(IMAGE_DIR);
  const entry = await getEntry(dir, fileName);
  if (!entry) return null;
  if (!cachedSizes.has(fileName)) {
    const buf = await entry.read({ format: formats.binary });
    cachedSizes.set(fileName, pngSize(buf));
  }
  cachedPaths.set(fileName, entry.nativePath);
  return { path: entry.nativePath, size: cachedSizes.get(fileName) };
}

// Trả về { path, size }. Tải về nếu chưa có; nhiều lời gọi cùng lúc chỉ tải một lần.
function cacheImage(fileName, url) {
  if (pending.has(fileName)) return pending.get(fileName);
  const job = (async () => {
    const existing = await findCachedImage(fileName);
    if (existing) return existing;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Không tải được ảnh (${res.status})`);
    const buf = await res.arrayBuffer();
    const dir = await getSubfolder(IMAGE_DIR);
    const file = await dir.createFile(fileName, { overwrite: true });
    await file.write(buf, { format: formats.binary });
    const size = pngSize(buf);
    cachedSizes.set(fileName, size);
    cachedPaths.set(fileName, file.nativePath);
    return { path: file.nativePath, size };
  })();
  pending.set(fileName, job);
  job.finally(() => pending.delete(fileName));
  return job;
}

module.exports = {
  readJson,
  writeJson,
  cacheImage,
  findCachedImage,
  cachedPaths,
};
