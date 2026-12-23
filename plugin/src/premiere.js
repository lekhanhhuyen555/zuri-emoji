// Mọi thao tác với Premiere Pro: import vào bin, đặt lên timeline, chỉnh Scale.
// Mọi thay đổi đi qua lockedAccess + executeTransaction nên bấm Ctrl+Z là hoàn tác được.
const ppro = require("premierepro");

const BIN_NAME = "Emoji";
const MOTION_MATCH = "Motion";
const SCALE_NAMES = ["Scale", "Tỷ lệ"];
const EPS = 0.001;

const call = async (obj, method, ...args) =>
  typeof obj[method] === "function" ? await obj[method](...args) : undefined;

async function getContext() {
  const project = await ppro.Project.getActiveProject();
  if (!project) throw new Error("Chưa mở project nào.");
  const sequence = await project.getActiveSequence();
  if (!sequence) throw new Error("Chưa mở sequence nào trên timeline.");
  return { project, sequence };
}

function runActions(project, label, buildActions) {
  let ok = false;
  project.lockedAccess(() => {
    ok = project.executeTransaction((compound) => {
      for (const action of [].concat(buildActions())) {
        if (action) compound.addAction(action);
      }
    }, label);
  });
  return ok;
}

async function findChild(folder, name) {
  const items = await folder.getItems();
  return items.find((i) => i.name === name) || null;
}

async function ensureBin(project) {
  const root = await project.getRootItem();
  let bin = await findChild(root, BIN_NAME);
  if (!bin) {
    runActions(project, "Tạo bin Emoji", () => root.createBinAction(BIN_NAME, true));
    bin = await findChild(root, BIN_NAME);
  }
  return { root, bin: bin ? ppro.FolderItem.cast(bin) : root };
}

// Dùng lại file đã import trong bin Emoji; nếu chưa có thì import.
async function importIntoBin(project, filePath, fileName) {
  const { root, bin } = await ensureBin(project);
  let item = await findChild(bin, fileName);
  if (item) return item;

  await project.importFiles([filePath], true, bin, false);
  item = await findChild(bin, fileName);
  if (item) return item;

  // Một số bản Premiere bỏ qua bin đích: tìm ở gốc rồi chuyển vào bin.
  item = await findChild(root, fileName);
  if (!item) throw new Error("Import ảnh vào project thất bại.");
  if (bin !== root) runActions(project, "Chuyển emoji vào bin", () => root.createMoveItemAction(item, bin));
  return item;
}

async function getPlayhead(sequence) {
  const pos = await call(sequence, "getPlayerPosition");
  return pos || ppro.TickTime.TIME_ZERO;
}

async function clipsOn(track) {
  return (await track.getTrackItems(ppro.Constants.TrackItemType.CLIP, false)) || [];
}

async function overlaps(track, startSec, endSec) {
  for (const clip of await clipsOn(track)) {
    const s = (await clip.getStartTime()).seconds;
    const e = (await clip.getEndTime()).seconds;
    if (s < endSec - EPS && e > startSec + EPS) return true;
  }
  return false;
}

// Track trống đầu tiên từ V2 trở lên (V1 để dành cho footage). Hết chỗ thì dùng track mới phía trên.
async function pickFreeTrack(sequence, startSec, endSec) {
  const count = await sequence.getVideoTrackCount();
  for (let i = 1; i < count; i++) {
    if (!(await overlaps(await sequence.getVideoTrack(i), startSec, endSec))) return i;
  }
  return Math.max(count, 1);
}

async function clipStartingAt(sequence, trackIndex, startSec) {
  const track = await sequence.getVideoTrack(trackIndex);
  if (!track) return null;
  for (const clip of await clipsOn(track)) {
    if (Math.abs((await clip.getStartTime()).seconds - startSec) < 0.02) return clip;
  }
  return null;
}

async function findScaleParam(clip) {
  const chain = await clip.getComponentChain();
  const count = await chain.getComponentCount();
  for (let i = 0; i < count; i++) {
    const comp = await chain.getComponentAtIndex(i);
    const match = (await call(comp, "getMatchName")) || "";
    const display = (await call(comp, "getDisplayName")) || "";
    if (!match.includes(MOTION_MATCH) && !display.includes(MOTION_MATCH) && display !== "Chuyển động") continue;
    const paramCount = await comp.getParamCount();
    for (let p = 0; p < paramCount; p++) {
      const param = await comp.getParam(p);
      if (SCALE_NAMES.includes(param.displayName)) return param;
    }
  }
  return null;
}

// sizePercent = % bề ngang khung hình. Đổi ra % Scale theo độ phân giải ảnh gốc.
async function applySize(project, sequence, clip, imageWidth, sizePercent) {
  const settings = await sequence.getSettings();
  const frame = await settings.getVideoFrameRect();
  const scale = ((frame.width * sizePercent) / 100 / imageWidth) * 100;
  const param = await findScaleParam(clip);
  if (!param) throw new Error("Không tìm thấy thông số Scale của clip.");
  const keyframe = param.createKeyframe(Math.round(scale * 10) / 10);
  runActions(project, "Chỉnh cỡ emoji", () => [
    param.createSetTimeVaryingAction ? param.createSetTimeVaryingAction(false) : null,
    param.createSetValueAction(keyframe, true),
  ]);
  return scale;
}

async function insertEmoji({ filePath, fileName, imageWidth, sizePercent, durationSec }) {
  const { project, sequence } = await getContext();
  const item = await importIntoBin(project, filePath, fileName);

  const start = await getPlayhead(sequence);
  const end = start.add(ppro.TickTime.createWithSeconds(durationSec));
  const trackIndex = await pickFreeTrack(sequence, start.seconds, end.seconds);

  const editor = ppro.SequenceEditor.getEditor(sequence);
  const ok = runActions(project, "Chèn emoji", () =>
    editor.createOverwriteItemAction(item, start, trackIndex, 0)
  );
  if (!ok) throw new Error("Premiere từ chối thao tác chèn clip.");

  const clip = await clipStartingAt(sequence, trackIndex, start.seconds);
  if (!clip) return { trackIndex, warning: "Đã chèn nhưng không tìm thấy clip để chỉnh cỡ." };

  runActions(project, "Đặt thời lượng emoji", () => clip.createSetEndAction(end));
  await applySize(project, sequence, clip, imageWidth, sizePercent);
  return { trackIndex };
}

// Dùng sau khi kéo thả: chỉnh cỡ các clip đang chọn trên timeline.
// getImageWidth(tênFile) trả về độ rộng ảnh gốc, hoặc null nếu không phải emoji của plugin.
async function resizeSelected(getImageWidth, sizePercent) {
  const { project, sequence } = await getContext();
  const selection = await sequence.getSelection();
  const clips = selection ? await selection.getTrackItems() : [];
  let done = 0;
  for (const clip of clips) {
    const projectItem = await call(clip, "getProjectItem");
    const width = projectItem ? await getImageWidth(projectItem.name) : null;
    if (!width) continue;
    await applySize(project, sequence, clip, width, sizePercent);
    done++;
  }
  return done;
}

module.exports = { insertEmoji, resizeSelected };
